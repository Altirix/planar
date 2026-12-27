// Where the nozzle of each tool is, against tool 0.
import { homed } from './run.js'

const mm = (v) => (v < -0.0005 ? '−' : '') + Math.abs(v).toFixed(3).replace(/^0/, '')
const AXES = ['x', 'y', 'z']

export async function show(el, planar) {
    const { h, svg, button, ask, put, toast } = planar.ui
    const all = await planar.commands().catch(() => ({}))
    if (planar.signal.aborted) return
    let on = 1, key = ''
    const pic = svg('svg', { class: 'aim', viewBox: '-110 -110 220 220', role: 'img', 'aria-label': 'Where each nozzle is, from above' }), far = h('b'), rows = h('.list')
    // The command alone says nothing: without a nozzle sensor in the config it stops halfway, with a tool picked up.
    const auto = planar.has('tools_calibrate') && ['CALIBRATE_ALL_OFFSETS', 'CALIBRATE_TOOL_OFFSETS', 'TOOL_CALIBRATE_ALL', 'CALIBRATE_ALL_Z_OFFSETS'].find((c) => c in all)
    const level = [['quad_gantry_level', 'QUAD_GANTRY_LEVEL'], ['z_tilt', 'Z_TILT_ADJUST']]
    const measure = async () => {
        if (!await ask('Measure all tools?', { text: 'Each tool is picked up, heated, and touches the nozzle sensor. The nozzles have to be clean, and the sensor in its place.', ok: 'Measure', icon: 'nozzle' })) return
        // It neither homes nor levels itself.
        const first = level.filter(([o]) => planar.has(o) && !planar.status[o]?.applied).map(([, c]) => c)
        await homed(planar, [...first, auto].join('\n'))
    }
    const save = button('Save', async () => { if (await planar.save('')) toast('Saved') }, { icon: 'save', kind: 'primary', name: 'Save the measured offsets' })
    el.append(h('.two', h('.acts.bar', auto && button('Measure tools', measure, { icon: 'nozzle', kind: 'primary', idle: true }), save, button('Change…', change, { icon: 'edit', idle: true })),
        h('.both1', h('.equip.graph.center', pic)), h('.side', h('.card.in.head', h('.huge', far, h('span.muted', 'mm, the furthest'))), h('.card', h('.ph', h('h2', 'Offsets'), h('span.muted', 'x, y, z')), rows))))
    const tools = () => Object.keys(planar.status).filter((o) => /^tool /.test(o)).map((o) => ({ n: planar.status[o].tool_number, at: AXES.map((a) => planar.status[o][`gcode_${a}_offset`] ?? 0) })).filter((t) => t.n >= 0).sort((a, b) => a.n - b.n)
    async function change() {
        const t = tools().find((x) => x.n === on)
        if (!t) return
        const v = await ask(`Offsets of tool ${t.n}`, { ok: 'Save', icon: 'save', fields: AXES.map((a, i) => ({ name: a, label: a.toUpperCase() + ', mm', type: 'number', value: t.at[i], required: true })) })
        if (!v) return
        const now = AXES.filter((a, i) => +v[a] !== t.at[i])
        if (now.length && await planar.save(now.flatMap((a) => [`SET_TOOL_PARAMETER T=${t.n} PARAMETER=gcode_${a}_offset VALUE=${+v[a]}`, `SAVE_TOOL_PARAMETER T=${t.n} PARAMETER=gcode_${a}_offset`]).join('\n'))) toast('Saved')
    }
    planar.watch({ configfile: ['save_config_pending_items'], quad_gantry_level: ['applied'], z_tilt: ['applied'] }, (s) => { save.hidden = !Object.keys(s.configfile?.save_config_pending_items ?? {}).some((k) => /^tool /.test(k)) })
    planar.watch({ 'tool *': ['tool_number', 'gcode_x_offset', 'gcode_y_offset', 'gcode_z_offset'] }, () => draw())
    function draw() {
        const l = tools(), k = JSON.stringify([l, on])
        if (k === key) return
        key = k
        if (!l.some((t) => t.n === on)) on = l.at(-1)?.n
        const d = l.map((t) => Math.hypot(t.at[0], t.at[1])), most = Math.max(0.05, ...d), step = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20].find((s) => s * 3 >= most) ?? most / 3, s = 100 / (step * 3)
        put(far, mm(Math.max(0, ...d)))
        pic.replaceChildren(...[1, 2, 3].flatMap((i) => [svg('circle', { r: i * step * s, class: 'ring' }), svg('text', { x: 2, y: -i * step * s - 1.5 }, `${+(i * step).toFixed(2)} mm`)]), svg('path', { class: 'ring', d: 'M-108 0H108M0-108V108' }), svg('circle', { r: 2.5, class: 'zero' }),
            ...l.filter((t) => t.n > 0).map((t) => svg('g', { transform: `translate(${t.at[0] * s} ${-t.at[1] * s})` }, svg('circle', { r: t.n === on ? 5.5 : 4.3, class: 'nozzle' }), svg('text', { class: 'n', 'text-anchor': 'middle', y: 1.7 }, String(t.n)))))
        rows.replaceChildren(...l.map((t) => h('button.rw.four', { type: 'button', ariaPressed: String(t.n === on), onclick: () => { on = t.n; draw() } }, h('b', String(t.n)), t.at.map((v) => h('span.r', mm(v))))))
    }
}
