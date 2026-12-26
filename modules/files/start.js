// What someone should see before a print starts: the file, whether the tools hold what it needs, and the bed mesh.
import { enqueue } from './queue.js'

const plain = (n) => n.replace(/^.*\//, '').replace(/\.gcode$/i, '')

export async function startDialog(planar, path, meta) {
    const { h, icon, button, duration, clock, filaments, tabs } = planar.ui, { call } = planar
    const [m, commands] = await Promise.all([meta ?? call('server.files.metadata', { filename: path }).catch(() => ({})), planar.commands().catch(() => ({}))])
    if (planar.signal.aborted) return
    const src = planar.thumbnail(path, m, 250), needs = filaments(m), grams = m.filament_weight_total ?? m.filament_weights?.reduce((a, b) => a + b, 0)
    let times = 1, mesh // undefined: not chosen yet, null: as sliced, '': measure
    const rows = h('.maps'), count = h('b', '1'), tools = planar.has('toolchanger')
    const box = h('.go', h('.what', src && h('img.th', { src, alt: '' }), h('.facts', h('span', icon('clock'), h('b', m.estimated_time ? duration(m.estimated_time) : '–')), h('span', icon('spool'), h('b', grams ? Math.round(grams) + ' g' : '–')),
        m.estimated_time && h('span', icon('ok'), h('b', clock(Date.now() + m.estimated_time * 1000))))), rows)
    const step = (d) => { times = Math.max(1, Math.min(99, times + d)); planar.ui.put(count, times) }

    const print = button('Print', async () => {
        // Without a name it takes back an earlier choice. PRINT_START measures if there is no mesh of that name.
        if (planar.has('bed_mesh') && 'PRINT_OPTIONS' in commands) await planar.run(mesh === '' ? 'PRINT_OPTIONS MESH=measure_new' : mesh ? `PRINT_OPTIONS MESH=${mesh}` : 'PRINT_OPTIONS')
        await call('printer.print.start', { filename: path })
        // Not of interest until this one runs, and an error there must not look as if the print had failed.
        if (times > 1) enqueue(planar, Array(times - 1).fill(path)).catch(planar.ui.fail)
        d.close()
        planar.go()
    }, { icon: 'play', kind: 'primary', idle: true })
    const queued = planar.has('job_queue')
    const d = planar.ui.dialog(plain(path), [box], [print, queued && button('Queue', async () => { await enqueue(planar, Array(times).fill(path)); d.close() }, { icon: 'add' }),
        queued && h('span.times', button('', () => step(-1), { icon: 'M4 10h12', name: 'Once less' }), h('span', count, ' ×'), button('', () => step(1), { icon: 'add', name: 'Once more' }))].filter(Boolean), { width: 700 })

    // ---- What the file needs, and what is in the tools

    const spools = new Map()
    const spool = async (id) => { if (!spools.has(id)) spools.set(id, call('server.spoolman.proxy', { request_method: 'GET', path: `/v1/spool/${id}` }).catch(() => null)); return spools.get(id) }
    const sensors = 'filament_switch_sensor *'
    let drawn
    async function draw() {
        const s = planar.status, active = !tools && planar.has('spoolman') ? await (spools.get('active') ?? spools.set('active', call('server.spoolman.get_spool_id').then((r) => r.spool_id, () => null)).get('active')) : null
        const list = await Promise.all((needs.length ? needs : []).map(async (n) => {
            const has = planar.holds(n.tool), id = has.spool ?? active, sp = id && planar.has('spoolman') ? await spool(id) : null
            const sensor = tools ? s[`filament_switch_sensor filament_T${n.tool}`] : Object.entries(s).find(([k]) => k.startsWith('filament_switch_sensor '))?.[1]
            const empty = sensor?.enabled && sensor.filament_detected === false, material = has.material || sp?.filament?.material || '', left = sp?.remaining_weight
            const why = empty ? 'empty' : material && n.type && material.toUpperCase() !== n.type.toUpperCase() ? 'holds ' + material : left != null && n.grams > left ? `only ${Math.round(left)} g left` : ''
            return { n, why, color: has.color ?? (sp?.filament?.color_hex ? '#' + sp.filament.color_hex : null), text: [material, left != null && Math.round(left) + ' g'].filter(Boolean).join(' '), known: tools || !!sp || !!sensor }
        }))
        if (d.signal.aborted) return
        const key = JSON.stringify([list, Object.keys(s.bed_mesh?.profiles ?? {})])
        if (key === drawn) return
        drawn = key
        const dot = (c) => h('i.dot', { style: c ? '--c:' + c : '' })
        rows.replaceChildren(...list.map(({ n, why, color, text, known }) => h('.map1', h('span', dot(n.color), n.type || 'Filament', n.grams ? h('small', Math.round(n.grams) + ' g') : ''), icon('play'),
            known ? h('span.has' + (why ? '.w' : ''), why ? icon('warn') : dot(color), tools ? `Tool ${n.tool}` : 'Loaded', h('small', why || text)) : h('span.has', h('small', 'not known')))))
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
    planar.watch({ [sensors]: ['enabled', 'filament_detected'], bed_mesh: ['profiles'], ...Object.fromEntries(names.map((n) => [n, ['color', 'material', 'spool_id']])) }, draw, d.signal)
    draw()
}
