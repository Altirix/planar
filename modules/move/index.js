// Homing and moving by hand, off while a print runs. In a pause the head can move, but homing could hit the print.
const LEVEL = { QUAD_GANTRY_LEVEL: 'Level the gantry', Z_TILT_ADJUST: 'Tilt the bed level', SCREWS_TILT_CALCULATE: 'Turn the bed screws', DELTA_CALIBRATE: 'Calibrate the delta' }

export function main(el, planar) {
    const { button, dialog, h, icon, number, put, tabs } = planar.ui, { steps, speed } = planar.settings
    let step = planar.store.get('step', 10), zMax = 10
    if (!steps.includes(step)) step = steps.at(-1)
    planar.config().then((c) => { zMax = c.printer?.max_z_velocity ?? zMax }).catch(() => {})
    const saved = (g) => `SAVE_GCODE_STATE NAME=_planar_move\n${g}\nRESTORE_GCODE_STATE NAME=_planar_move`
    const rate = (a) => (a === 'Z' ? Math.min(speed, zMax) : speed) * 60
    const jog = (a, sign, text) => { const b = button(a + (sign > 0 ? '+' : '−'), () => planar.run(saved(`G91\nG1 ${a}${sign * step} F${rate(a)}`)), { name: text, idle: 'pause' }); b.axis = a.toLowerCase(); b.style.gridArea = a.toLowerCase() + (sign > 0 ? 'p' : 'm'); return b }
    const jogs = [jog('Y', 1, 'Back'), jog('X', -1, 'Left'), jog('X', 1, 'Right'), jog('Y', -1, 'Front'), jog('Z', 1, 'Up'), jog('Z', -1, 'Down')]
    const home = button('', () => planar.run('G28'), { icon: 'home', name: 'Home all', kind: 'primary', idle: true }), homeZ = button('Z', () => planar.run('G28 Z'), { icon: 'home', name: 'Home Z', idle: true })
    home.style.gridArea = 'h'
    homeZ.style.gridArea = 'hz'
    const pos = h('button.pos', { type: 'button', title: 'Go to a position, motors, levelling', onclick: () => more() })
    const size = h('.even', steps.map((s) => button(String(s).replace(/^0/, ''), () => { step = s; planar.store.set('step', s); mark() }, { name: `${s} mm a step` })))
    const mark = () => [...size.children].forEach((b, i) => { b.ariaPressed = String(steps[i] === step) })
    mark()
    el.append(h('.card.movep', h('.ph', h('h2', 'Move'), pos), h('.in', h('.pad', jogs, home, homeZ), size)))
    planar.watch({ toolhead: ['homed_axes'], gcode_move: ['gcode_position'] }, (s) => {
        const homed = s.toolhead?.homed_axes ?? '', p = s.gcode_move?.gcode_position
        if (!s.toolhead) return
        for (const b of jogs) b.lock(homed.includes(b.axis) ? null : `Home ${b.axis.toUpperCase()} first`)
        put(pos, homed ? 'xyz'.split('').map((a, i) => (homed.includes(a) && p ? p[i].toFixed(a === 'z' ? 2 : 0) : '?')).join(' ') : 'not homed')
        pos.classList.toggle('warn', homed.length < 3)
    })

    function more() {
        const go = ['X', 'Y', 'Z'].map((a, i) => ({ a, i, input: number(a + ' position', (v) => planar.run(saved(`G90\nG1 ${a}${v} F${rate(a)}`)), { unit: 'mm' }), home: button('', () => planar.run('G28 ' + a), { icon: 'home', name: 'Home ' + a, idle: true }) }))
        const level = h('.acts')
        const d = dialog('Position', [h('.axes', go.map((g) => h('label.axis', h('b', g.a), g.input, g.home))), level, h('.acts', button('Motors off', () => planar.run('M84'), { icon: 'power', idle: true }))], [], { icon: 'move', width: 420 })
        planar.commands().then((all) => level.replaceChildren(...Object.entries(LEVEL).filter(([c]) => c in all).map(([c, t]) => button(t, () => planar.run(c), { idle: true })))).catch(() => {})
        planar.watch({ toolhead: ['homed_axes'], gcode_move: ['gcode_position'] }, (s) => {
            for (const { a, i, input } of go) { input.disabled = planar.running || !s.toolhead?.homed_axes?.includes(a.toLowerCase()); input.set(s.gcode_move?.gcode_position?.[i]?.toFixed(2)) }
        }, d.signal)
    }
}
