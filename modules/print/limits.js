// Speed and flow in percent, and what Klipper holds the printer to. All of it counts until a restart.
function form(planar, signal) {
    const { h, icon, number, button, dialog, toast } = planar.ui
    const S = () => planar.status, nozzle = () => S().toolhead?.extruder ?? 'extruder'
    const ratio = (i, name, code) => {
        const max = 200, input = h('input', { type: 'range', min: 10, max, step: 1, ariaLabel: name }), field = number(name, (v) => planar.run(`${code} S${v}`), { min: 10, max: 500, step: 1, unit: '%' })
        let held = 0
        const show = (v) => { input.value = v; input.style.setProperty('--v', (Math.min(v, max) - 10) / (max - 10) * 100 + '%') }
        input.oninput = () => { held = Infinity; show(+input.value); field.set(input.value) }
        input.onchange = () => { held = Date.now() + 1500; planar.run(`${code} S${input.value}`).catch(planar.ui.fail) }
        // A speed that is off is the first thing to look for, so one press brings it back.
        const back = button('', () => planar.run(`${code} S100`), { icon: 'again', small: true, name: `${name} back to 100 %` })
        return { e: h('.ratio.slide', { title: name }, icon(i), input, field, back), set(v) { if (v == null) return; const p = Math.round(v * 100); field.set(p); back.style.visibility = p === 100 ? 'hidden' : ''; if (Date.now() > held) show(p) } }
    }
    const speed = ratio('speed', 'Speed', 'M220'), flow = ratio('flow', 'Flow', 'M221')
    // name, unit, value now, command, where it is written in the config
    const LIST = [
        ['Top speed', 'mm/s', () => S().toolhead?.max_velocity, (v) => `SET_VELOCITY_LIMIT VELOCITY=${v}`, ['printer', 'max_velocity'], 1],
        ['Acceleration', 'mm/s²', () => S().toolhead?.max_accel, (v) => `SET_VELOCITY_LIMIT ACCEL=${v}`, ['printer', 'max_accel'], 1],
        ['Corner speed', 'mm/s', () => S().toolhead?.square_corner_velocity, (v) => `SET_VELOCITY_LIMIT SQUARE_CORNER_VELOCITY=${v}`, ['printer', 'square_corner_velocity'], 0],
        ['Cruise ratio', '', () => S().toolhead?.minimum_cruise_ratio, (v) => `SET_VELOCITY_LIMIT MINIMUM_CRUISE_RATIO=${v}`, ['printer', 'minimum_cruise_ratio'], 0, 0.99],
        ['Pressure advance', 's', () => S()[nozzle()]?.pressure_advance, (v) => `SET_PRESSURE_ADVANCE EXTRUDER=${nozzle()} ADVANCE=${v}`, [nozzle, 'pressure_advance'], 0],
        ['Smooth time', 's', () => S()[nozzle()]?.smooth_time, (v) => `SET_PRESSURE_ADVANCE EXTRUDER=${nozzle()} SMOOTH_TIME=${v}`, [nozzle, 'pressure_advance_smooth_time'], 0, 0.2],
        ['Pull back', 'mm', () => S().firmware_retraction?.retract_length, (v) => `SET_RETRACTION RETRACT_LENGTH=${v}`, ['firmware_retraction', 'retract_length'], 0],
        ['Pull speed', 'mm/s', () => S().firmware_retraction?.retract_speed, (v) => `SET_RETRACTION RETRACT_SPEED=${v}`, ['firmware_retraction', 'retract_speed'], 1],
    ].map(([name, unit, get, code, where, min, max]) => { const f = number(name, (v) => planar.run(code(v)), { min, max, unit }); return { name, get, code, where, f, e: h('label.lim', h('span.ell', name), f, h('small', unit)) } })
    const round = (v) => +(+v).toFixed(4), at = (w) => [typeof w[0] === 'function' ? w[0]() : w[0], w[1]]
    let config = {}
    const loadConfig = () => planar.config().then((c) => { config = c; draw() }).catch(() => {})
    const written = (l) => { const [s, o] = at(l.where), v = config[s]?.[o]; return v == null ? null : +v }
    const changed = () => LIST.filter((l) => { const v = l.get(), w = written(l); return v != null && w != null && Math.abs(v - w) > 1e-4 })
    const reset = button('Reset', async () => { for (const l of changed()) await planar.run(l.code(written(l))) }, { icon: 'again', small: true, name: 'Back to what the config says' })
    const git = button('For git…', () => {
        const by = {}
        for (const l of changed()) { const [s, o] = at(l.where); (by[s] ??= []).push(`${o}: ${round(l.get())}`) }
        const t = h('textarea.field', { rows: 8, readOnly: true, value: Object.entries(by).map(([s, l]) => `[${s}]\n${l.join('\n')}`).join('\n\n') })
        t.onfocus = () => t.select()
        dialog('For the config in git', [h('p', 'These count until the next restart. To keep them, put them into the config.'), t], [], { icon: 'git', width: 480 })
    }, { icon: 'git', small: true, name: 'The changed values as text for the config' })
    // Pressure advance is measured on the printer, like a height, so it is saved like one.
    const keep = button('Save advance', async () => { if (await planar.save(`KEEP_PRESSURE_ADVANCE EXTRUDER=${nozzle()}`)) { toast('Saved'); keep.hidden = true } }, { icon: 'save', small: true, name: 'Save pressure advance' })
    let canKeep = false
    planar.commands().then((c) => { canKeep = 'KEEP_PRESSURE_ADVANCE' in c; draw() }).catch(() => {})
    function draw() {
        speed.set(S().gcode_move?.speed_factor); flow.set(S().gcode_move?.extrude_factor)
        for (const l of LIST) { const v = l.get(); l.e.hidden = v == null; if (v != null) l.f.set(round(v)) }
        const c = changed()
        for (const l of LIST) l.e.classList.toggle('changed', c.includes(l))
        reset.hidden = git.hidden = !c.length
        keep.hidden = !canKeep || !c.some((l) => l.name === 'Pressure advance')
    }
    planar.watch({ gcode_move: ['speed_factor', 'extrude_factor'], toolhead: ['max_velocity', 'max_accel', 'square_corner_velocity', 'minimum_cruise_ratio', 'extruder'], firmware_retraction: null, extruder: ['pressure_advance', 'smooth_time'], ...Object.fromEntries(Array.from({ length: 15 }, (_, i) => ['extruder' + (i + 1), ['pressure_advance', 'smooth_time']])) }, draw, signal)
    if (planar.state === 'ready') loadConfig()
    planar.on('state', (s) => s === 'ready' && loadConfig())
    return { ratios: h('.ratios', speed.e, flow.e), list: h('.lims', LIST.map((l) => l.e)), acts: [keep, git, reset] }
}

export function panel(el, planar) {
    const { h } = planar.ui, f = form(planar)
    el.append(h('.card.limits', h('.ph', h('h2', 'Speed and limits'), f.acts), h('.scroll', f.ratios, f.list)))
}
export function dialog(planar) {
    const end = new AbortController(), f = form(planar, end.signal)
    planar.ui.dialog('Speed and limits', [f.ratios, f.list], f.acts, { icon: 'speed', width: 640, onClose: () => end.abort() })
}
