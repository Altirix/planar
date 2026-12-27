// What someone should see before a print starts: the file, whether the tools hold what it needs, and the bed mesh.
import { enqueue } from './queue.js'

const same = (a, b) => !a || !b || a.toUpperCase() === b.toUpperCase()
// How far two colours are from each other. Unknown is neither close nor far.
const near = (a, b) => { if (!a || !b) return 200; const v = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), q = v(b); return Math.hypot(...v(a).map((x, i) => x - q[i])) }
const plain = (n) => n.replace(/^.*\//, '').replace(/\.gcode$/i, '')

export async function startDialog(planar, path, meta) {
    const { h, icon, button, duration, clock, filaments } = planar.ui, { call } = planar
    const [m, commands] = await Promise.all([meta ?? call('server.files.metadata', { filename: path }).catch(() => ({})), planar.commands().catch(() => ({}))])
    if (planar.signal.aborted) return
    const src = planar.thumbnail(path, m, 250), needs = filaments(m), grams = m.filament_weight_total ?? m.filament_weights?.reduce((a, b) => a + b, 0)
    let assign = () => '' // what gives the tools of the file their lanes
    let times = 1, mesh // undefined: not chosen yet, null: as sliced, '': measure
    const rows = h('.maps'), count = h('b', '1'), tools = planar.has('toolchanger')
    const box = h('.go', h('.what', src && h('img.th', { src, alt: '' }), h('.facts', h('span', icon('clock'), h('b', m.estimated_time ? duration(m.estimated_time) : '–')), h('span', icon('spool'), h('b', grams ? Math.round(grams) + ' g' : '–')),
        m.estimated_time && h('span', icon('ok'), h('b', clock(Date.now() + m.estimated_time * 1000))))), rows)
    const step = (d) => { times = Math.max(1, Math.min(99, times + d)); planar.ui.put(count, times) }

    const print = button('Print', async () => {
        // Without a name it takes back an earlier choice. PRINT_START measures if there is no mesh of that name.
        if (planar.has('bed_mesh') && 'PRINT_OPTIONS' in commands) await planar.run(mesh === '' ? 'PRINT_OPTIONS MESH=measure_new' : mesh ? `PRINT_OPTIONS MESH=${mesh}` : 'PRINT_OPTIONS')
        const lanes = assign()
        if (lanes) await planar.run(lanes)
        await call('printer.print.start', { filename: path })
        // Not of interest until this one runs, and an error there must not look as if the print had failed.
        if (times > 1) enqueue(planar, Array(times - 1).fill(path)).catch(planar.ui.fail)
        d.close()
        planar.go()
    }, { icon: 'play', kind: 'primary', idle: true })
    const queued = planar.has('job_queue')
    const d = planar.ui.dialog(plain(path), [box], [print, queued && button('Queue', async () => { await enqueue(planar, Array(times).fill(path)); d.close() }, { icon: 'add' }),
        queued && h('span.times', button('', () => step(-1), { icon: 'M4 10h12', name: 'Once less' }), h('span', count, ' ×'), button('', () => step(1), { icon: 'add', name: 'Once more' }))].filter(Boolean), { width: 700 })

    // Right after an upload Moonraker has not read the file yet, or still answers for the one it replaced.
    planar.on('notify_metadata_update', (now) => {
        if (now.filename !== path || d.signal.aborted) return
        d.close()
        return startDialog(planar, path, now)
    })

    // ---- What the file needs, and what is in the tools

    // With a filament unit each colour of the file gets a lane. The best one is chosen already, and nothing is sent before Print.
    const unit = (await planar.slot('lanes')).find((x) => x.value)?.value, chosen = new Map()
    if (d.signal.aborted) return
    const spools = new Map(), asks = (await planar.slot('filament')).find((x) => x.value)?.value
    if (d.signal.aborted) return
    const spool = async (id) => { if (!spools.has(id)) spools.set(id, call('server.spoolman.proxy', { request_method: 'GET', path: `/v1/spool/${id}` }).catch(() => null)); return spools.get(id) }
    const sensors = 'filament_switch_sensor *'
    let drawn
    function drawLanes() {
        const { lanes, share } = unit.read(), used = needs.map((n) => {
            const now = lanes.find((l) => l.tools.includes(n.tool)), taken = [...chosen.values()]
            if (!chosen.has(n.tool)) {
                const fits = lanes.filter((l) => l.state !== 'empty' && same(l.material, n.type) && l.material && (share || !taken.includes(l.id)))
                chosen.set(n.tool, (now && fits.includes(now) && near(now.color, n.color) < 60 ? now : fits.sort((a, b) => near(a.color, n.color) - near(b.color, n.color))[0] ?? now)?.id)
            }
            return { n, now, l: lanes.find((l) => l.id === chosen.get(n.tool)) }
        })
        const twice = (l) => !share && used.filter((u) => u.l === l).length > 1
        const why = ({ n, l }) => !l ? 'no lane' : l.state === 'empty' ? 'empty' : !same(l.material, n.type) ? 'holds ' + l.material : l.weight && n.grams > l.weight ? `only ${Math.round(l.weight)} g left` : twice(l) ? 'chosen twice' : ''
        assign = () => { const u = used.filter((x) => x.l); return u.some((x) => x.l !== x.now) ? u.map((x) => unit.assign(x.n.tool, x.l.id)).join('\n') : '' }
        return used.map((u) => {
            const w = why(u), pick = h('select.field', { ariaLabel: `Lane for ${u.n.type || 'filament'} ${u.n.tool}`, onchange: () => { chosen.set(u.n.tool, lanes[+pick.value].id); drawn = null; draw() } }, !u.l && h('option', { value: '' }, '–'),
                lanes.map((l, i) => h('option', { value: i }, [l.name, l.state === 'empty' ? 'empty' : l.material, l.weight && Math.round(l.weight) + ' g'].filter(Boolean).join(', '))))
            pick.value = u.l ? lanes.indexOf(u.l) : ''
            return { n: u.n, why: w, e: h('span.has.lane' + (w ? '.w' : ''), w ? icon('warn') : dot(u.l.color), pick, w && h('small', w)) }
        })
    }
    // What is in a tool can be put right here, if the printer keeps it.
    const slotOf = (tool, inside, why) => (asks ? h('button.has' + (why ? '.w' : ''), { type: 'button', title: 'What is in it?', onclick: () => asks(tool) }, inside) : h('span.has' + (why ? '.w' : ''), inside))
    const dot = (c) => h('i.dot', { style: c ? '--c:' + c : '' })
    async function draw() {
        const s = planar.status, active = !tools && planar.has('spoolman') ? await (spools.get('active') ?? spools.set('active', call('server.spoolman.get_spool_id').then((r) => r.spool_id, () => null)).get('active')) : null
        const list = unit && needs.length ? drawLanes() : await Promise.all((needs.length ? needs : []).map(async (n) => {
            const tool = tools ? n.tool : 0, has = planar.holds(tool), id = has.spool ?? active, sp = id && planar.has('spoolman') ? await spool(id) : null
            const sensor = tools ? s[`filament_switch_sensor filament_T${n.tool}`] : Object.entries(s).find(([k]) => k.startsWith('filament_switch_sensor '))?.[1]
            const empty = sensor?.enabled && sensor.filament_detected === false, material = has.material || sp?.filament?.material || '', left = sp?.remaining_weight
            const color = has.color ?? (sp?.filament?.color_hex ? '#' + sp.filament.color_hex : null)
            const why = empty ? 'empty' : material && n.type && material.toUpperCase() !== n.type.toUpperCase() ? 'holds ' + material : left != null && n.grams > left ? `only ${Math.round(left)} g left` : ''
            // A slicer's colour is often left as it was, so this is said but does not change the button.
            const other = !why && near(color, n.color) > 120 && !!color && !!n.color ? 'other colour' : ''
            return { n, why, other, color, text: [material || (asks && 'not set'), left != null && Math.round(left) + ' g'].filter(Boolean).join(' '), known: tools || !!sp || !!sensor || !!has.material, tool }
        }))
        if (d.signal.aborted) return
        const key = JSON.stringify([list.map((l) => ({ ...l, e: l.e?.outerHTML, chosen: [...chosen] })), Object.keys(s.bed_mesh?.profiles ?? {})])
        if (key === drawn) return
        drawn = key
        rows.replaceChildren(...list.map(({ n, why, color, text, known, e, tool, other }) => h('.map1', h('span', dot(n.color), n.type || 'Filament', n.grams ? h('small', Math.round(n.grams) + ' g') : ''), icon('play'),
            e ?? slotOf(tool, known ? [why ? icon('warn') : dot(color), tools ? `Tool ${n.tool}` : 'Loaded', h('small' + (other && '.warn'), why || other || text)] : [h('small', 'not known')], why))))
        print.lastChild.data = list.some((l) => l.why) ? 'Print anyway' : 'Print'
        const profiles = Object.keys(s.bed_mesh?.profiles ?? {}).filter((p) => /^[^\s"']+$/.test(p))
        if (planar.has('bed_mesh') && 'PRINT_OPTIONS' in commands) {
            // A mesh is saved under the name of a filament, mostly.
            const type = needs[0]?.type?.toLowerCase()
            const own = type && profiles.find((p) => p.toLowerCase() === type || p.toLowerCase().split(/[-_ ]/).includes(type))
            if (mesh === undefined && own) mesh = own
            const choice = h('select.field', { ariaLabel: 'Bed mesh', onchange: () => { mesh = choice.value === '?' ? null : choice.value } },
                h('option', { value: '?' }, 'As sliced'), h('option', { value: '' }, 'Measure new'), profiles.map((p) => h('option', { value: p }, p)))
            choice.value = mesh ?? '?'
            rows.append(h('.map1', h('span', icon('mesh'), 'Bed mesh'), icon('play'), choice))
        }
    }
    const names = planar.objects.filter((o) => /^gcode_macro T\d+$/i.test(o))
    planar.watch({ [sensors]: ['enabled', 'filament_detected'], bed_mesh: ['profiles'], tool_filament: null, ...Object.fromEntries(names.map((n) => [n, ['color', 'material', 'spool_id']])) }, draw, d.signal)
    if (unit) planar.watch(unit.want, draw, d.signal)
    draw()
}
