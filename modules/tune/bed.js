// The bed: how flat it is, saved meshes by name, levelling, and its screws.
import { homed } from './run.js'
import { surface } from './surface.js'

const mm = (v, n = 2) => (v < -0.5 / 10 ** n ? '−' : '') + Math.abs(v).toFixed(n).replace(/^0/, '')
const rgb = (t) => { // -1 to 1: blue, gray, orange. The middle is no color, so a flat bed looks calm.
    const a = [70, 80, 72], b = t < 0 ? [51, 140, 237] : [231, 102, 36], f = Math.abs(t) ** 0.8
    return a.map((v, i) => Math.round(v + (b[i] - v) * f))
}

export async function show(el, planar) {
    const { h, icon, button, ask, dialog, put, toast } = planar.ui
    let sel = null, drawn = ''
    const has = (o) => planar.has(o), level = has('quad_gantry_level') ? ['Gantry', 'QUAD_GANTRY_LEVEL'] : has('z_tilt') || has('z_tilt_ng') ? ['Level', 'Z_TILT_ADJUST'] : null
    const cells = h('canvas.cells', { role: 'img' }), iso = h('canvas.iso', { role: 'img', ariaLabel: 'The bed from the side, heights exaggerated' }), view = h('.equip.meshes', cells, iso), none = h('.equip.meshes', { hidden: true }, h('.empty', has('bed_mesh') ? 'No mesh yet. Measure the bed.' : 'This printer has no bed mesh. The screws are on the right.'))
    const name = h('h2.ell'), state = h('span.ok', icon('ok'), ' in use'), span = h('b'), lo = h('span'), mid = h('span'), hi = h('span')
    const load = button('Use', () => planar.run(`BED_MESH_PROFILE LOAD=${planar.ui.quote(sel)}`), { idle: true })
    const rename = button('Rename…', async () => {
        const from = sel, v = await naming('Rename the mesh', from, 'Rename')
        if (!v || v === from) return
        const q = planar.ui.quote
        if (await planar.save(`BED_MESH_PROFILE LOAD=${q(from)}\nBED_MESH_PROFILE SAVE=${q(v)}\nBED_MESH_PROFILE REMOVE=${q(from)}`)) sel = v
    }, { idle: true })
    const off = button('', async () => {
        if (await ask(`Delete the mesh ${sel}?`, { ok: 'Delete', danger: true, icon: 'bin' }) && await planar.save(`BED_MESH_PROFILE REMOVE=${planar.ui.quote(sel)}`)) sel = null
    }, { icon: 'bin', name: 'Delete this mesh', idle: true })
    const save = button('Save as…', async () => { const v = await naming('Save this mesh', '', 'Save'); if (v && await planar.save(`BED_MESH_PROFILE SAVE=${planar.ui.quote(v)}`)) { sel = v; toast('Saved') } }, { icon: 'save' })
    const acts = h('.acts', load, rename, off, save), one = h('.card.in.head', h('.line', name, state), h('.huge', span, h('span.muted', 'highest to lowest, mm')), h('.scale'), h('.ends', lo, mid, hi), acts)
    const saved = h('.list'), profiles = h('.card.past', h('.ph', h('h2', 'Saved')), saved), screws = h('.card', { hidden: true })

    // The name of a filament makes the print dialog pick the mesh by itself. PRINT_START takes no spaces or quotes.
    function naming(title, value, ok) {
        const input = h('input.field', { name: 'name', value, required: true, pattern: '[^\\s"\']+', title: 'No spaces or quotes', autocomplete: 'off' })
        const chips = h('.acts', planar.settings.materials.map((m) => button(m.toUpperCase(), () => { input.value = m; input.focus() }, { small: true })))
        return ask(title, { text: chips, ok, icon: 'mesh', fields: [{ name: 'name', label: 'Name. A filament\'s name is picked by itself for its prints', input }] }).then((v) => v && input.value.trim())
    }
    const measure = button('Measure bed', async () => {
        const v = await naming('Measure the bed', sel ?? planar.settings.materials[0], 'Measure')
        if (!v) return
        await homed(planar, `BED_MESH_CALIBRATE PROFILE=${v}`)
        sel = v
        if (await planar.save('')) toast(`Saved as ${v}`)
    }, { icon: 'mesh', kind: 'primary', idle: true })
    const bar = [has('bed_mesh') && measure, level && button(level[0], () => homed(planar, level[1]), { icon: 'move', idle: true }),
        has('screws_tilt_adjust') && button('Screws', () => homed(planar, 'SCREWS_TILT_CALCULATE'), { icon: 'height', idle: true }), has('bed_screws') && button('Screws by hand', () => homed(planar, 'BED_SCREWS_ADJUST'), { icon: 'height', idle: true }),
        has('bed_mesh') && h('span.push', button('Clear', () => planar.run('BED_MESH_CLEAR'), { icon: 'x', name: 'Print without a mesh', idle: true }))]
    el.append(h('.two', h('.acts.bar', bar), h('.both1', view, none), h('.side', one, profiles, screws)))

    const flat = (p) => p.points.flat(), reach = (l) => Math.max(...l) - Math.min(...l)
    function draw() {
        const m = planar.status.bed_mesh ?? {}, all = m.profiles ?? {}, names = Object.keys(all).sort()
        const live = m.probed_matrix?.[0]?.length ? m.probed_matrix : null
        if (sel != null && !(sel in all)) sel = null
        const at = sel ?? (m.profile_name in all ? m.profile_name : live ? null : names[0] ?? null), loaded = live && (at == null || at === m.profile_name)
        const points = at != null ? all[at].points : live, area = at != null ? all[at].mesh_params : { min_x: m.mesh_min?.[0], max_x: m.mesh_max?.[0], min_y: m.mesh_min?.[1], max_y: m.mesh_max?.[1] }
        view.hidden = one.hidden = !points
        none.hidden = !!points
        profiles.hidden = !names.length
        const key = JSON.stringify([at, points, names, m.profile_name, view.clientWidth, view.clientHeight])
        if (key === drawn) return
        drawn = key
        saved.replaceChildren(...names.map((n) => h('button.rw', { type: 'button', ariaPressed: String(n === at), onclick: () => { sel = n; draw() } }, h('b.ell', h('span.' + (n === m.profile_name && live ? 'ok' : 'gone'), '● '), n), h('span.r.muted', mm(reach(flat(all[n])), 3)))))
        if (!points) return
        const l = points.flat(), low = Math.min(...l), high = Math.max(...l), c = (low + high) / 2, half = Math.max((high - low) / 2, 0.02)
        put(name, at ?? 'Not saved'); state.hidden = !loaded; put(span, mm(high - low, 3)); put(lo, mm(low)); put(mid, mm(c)); put(hi, mm(high))
        load.hidden = rename.hidden = off.hidden = at == null
        save.hidden = at != null
        load.lock(loaded ? 'In use already' : null)
        grid(points, c, half, area)
        surface(iso, points, c, half, rgb, area)
    }
    function grid(points, c, half, area) {
        const W = cells.clientWidth, H = cells.clientHeight, r = devicePixelRatio || 1, rows = points.length, cols = points[0].length
        if (!W || !H) return
        const wide = (area.max_x - area.min_x) / (area.max_y - area.min_y) || 1, s = Math.min(W / wide, H), w = s * wide / cols, t = s / rows, x0 = (W - w * cols) / 2, y0 = (H - t * rows) / 2
        cells.width = W * r
        cells.height = H * r
        const g = cells.getContext('2d')
        g.scale(r, r)
        g.textAlign = 'center'
        const px = Math.min(18, w / 3.1, t / 1.6)
        g.font = `${px}px ${getComputedStyle(view).fontFamily}`
        for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
            const v = points[i][j], k = rgb(Math.max(-1, Math.min(1, (v - c) / half))), x = x0 + j * w, y = y0 + (rows - 1 - i) * t // the front row is at the bottom, as one looks at it
            g.fillStyle = `rgb(${k})`
            g.fillRect(x + 1, y + 1, w - 2, t - 2)
            if (px < 9) continue
            g.fillStyle = k[0] * 0.3 + k[1] * 0.59 + k[2] * 0.11 > 125 ? '#0b0c09' : '#ecede7'
            g.fillText(mm(v), x + w / 2, y + t / 2 + px * 0.35)
        }
        cells.ariaLabel = `${rows} by ${cols} points, from ${mm(c - half, 3)} to ${mm(c + half, 3)} mm`
    }

    // Turns are "hours:minutes" of a clock face: 00:15 is a quarter turn.
    const names = Object.values((await planar.config().catch(() => ({}))).screws_tilt_adjust ?? {}).length ? (await planar.config()).screws_tilt_adjust : {}
    function turns() {
        const res = planar.status.screws_tilt_adjust?.results ?? {}, list = Object.entries(res)
        screws.hidden = !list.length
        if (!list.length) return
        screws.replaceChildren(h('.ph', h('h2', 'Screws'), h('span.muted', 'turns')), h('.screws', list.map(([k, s]) => {
            const [a, b] = s.adjust.split(':').map(Number), n = a + b / 60, fine = s.is_base || n < 0.05
            return h('.screw', h('span.muted.ell', names[k + '_name'] ?? k.replace('screw', 'Screw ')), h('b' + (fine ? '.ok' : '.warn'), { title: s.is_base ? 'The others are measured against this one' : `${s.sign === 'CW' ? 'Clockwise' : 'Counterclockwise'}, ${s.adjust}` }, s.is_base ? 'reference' : fine ? 'fine' : `${s.sign === 'CW' ? '⟳' : '⟲'} ${n.toFixed(2)}`))
        })))
    }
    if (planar.signal.aborted) return
    planar.watch({ bed_mesh: null, screws_tilt_adjust: ['results', 'error'], toolhead: ['homed_axes'] }, () => { draw(); turns() })
    const size = new ResizeObserver(draw)
    size.observe(view)
    planar.onClose(() => size.disconnect())
}
