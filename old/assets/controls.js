// The panels under the first screen: move, tools and filament, fans and outputs, spool, limits, a short console.
import { P, S, busy, button, call, fail, gcode, h, hasMacro, number, on, panel, put, quote, save, saved, setting, title, watch } from './core.js'
import { consoleBox } from './console.js'

export function controls(root, middle, scope) {
    root.append(...[movePanel(scope), toolPanel(scope), outputPanel(scope), limitPanel(scope)].filter(Boolean))
    middle.append(panel('Console', {}, consoleBox(scope, 60)))
    if (S.components.includes('spoolman')) spoolPanel(scope).then((p) => !scope.signal.aborted && root.children[1].after(p)).catch(fail)
}

const choice = (key, values, fallback, unit) => {
    let value = saved(key, fallback)
    const buttons = values.map((v) => h('button', { type: 'button', ariaPressed: String(v === value), onclick: () => {
        value = v
        save(key, v)
        buttons.forEach((b, i) => (b.ariaPressed = String(values[i] === v)))
    } }, String(v)))
    return { element: h('.choice', buttons, h('span.unit', unit)), get value() { return value } }
}

// ---- Move

function movePanel(scope) {
    const kin = () => setting('printer')
    const step = choice('move.step', [0.1, 1, 10, 25, 50], 10, 'mm')
    const jog = (axis, sign) => {
        const speed = axis === 'Z' ? Math.min(15, kin().max_z_velocity ?? 10) : 100
        return button(`${axis}${sign > 0 ? '+' : '−'}`, () => gcode(`SAVE_GCODE_STATE NAME=_ui_move\nG91\nG1 ${axis}${sign * step.value} F${speed * 60}\nRESTORE_GCODE_STATE NAME=_ui_move`), { ariaLabel: `Move ${axis} by ${sign > 0 ? '+' : '−'}` })
    }
    const pad = h('.jog',
        jog('Y', 1), jog('X', -1), button('Home', () => gcode('G28'), { kind: 'primary' }), jog('X', 1), jog('Y', -1), jog('Z', 1), jog('Z', -1))
    ;['y+', 'x-', 'home', 'x+', 'y-', 'z+', 'z-'].forEach((a, i) => (pad.children[i].style.gridArea = { 'y+': 'yp', 'x-': 'xm', home: 'ho', 'x+': 'xp', 'y-': 'ym', 'z+': 'zp', 'z-': 'zm' }[a]))

    const axes = ['X', 'Y', 'Z'].map((name, i) => {
        const input = h('input', { type: 'number', step: 'any', inputMode: 'decimal', ariaLabel: `${name} position` })
        input.onkeydown = (e) => e.key === 'Enter' && input.blur()
        input.onchange = () => gcode(`SAVE_GCODE_STATE NAME=_ui_move\nG90\nG1 ${name}${+input.value} F${(name === 'Z' ? 10 : 100) * 60}\nRESTORE_GCODE_STATE NAME=_ui_move`).catch(fail)
        const home = button('Home ' + name, () => gcode('G28 ' + name))
        return { name, i, input, home, element: h('label.axis', h('span', name), input) }
    })
    const offset = h('b')
    const baby = (d) => button((d > 0 ? '+' : '−') + Math.abs(d), () => gcode(`SET_GCODE_OFFSET Z_ADJUST=${d}${P.toolhead.homed_axes.includes('z') ? ' MOVE=1' : ''}`))
    const saves = h('span.row')
    const extra = h('.row')
    const locked = h('p.note', 'Moving is off while a print runs.')
    const body = h('div', h('.axes', axes.map((a) => a.element)), h('.jog-box', step.element, pad), h('.row', axes.map((a) => a.home), button('Motors off', () => gcode('M84'))), extra)
    const speed = number('Speed', { unit: '%', step: 5, min: 1, max: 500, send: (v) => gcode('M220 S' + v) })
    const box = panel('Move', {}, locked, body,
        h('h3', 'Nozzle height ', offset),
        h('.row', [-0.05, -0.01, -0.005, 0.005, 0.01, 0.05].map(baby), button('Reset', () => gcode(`SET_GCODE_OFFSET Z=0${P.toolhead.homed_axes.includes('z') ? ' MOVE=1' : ''}`)), saves),
        h('.numbers', speed))

    const late = () => {
        extra.replaceChildren(...Object.entries({ QUAD_GANTRY_LEVEL: 'Level the gantry', Z_TILT_ADJUST: 'Tilt adjust', BED_SCREWS_ADJUST: 'Bed screws', SCREWS_TILT_CALCULATE: 'Screw turns', DELTA_CALIBRATE: 'Delta calibrate' })
            .filter(([c]) => c in S.commands).map(([c, t]) => button(t, () => gcode(c))))
        saves.replaceChildren(...['Z_OFFSET_APPLY_PROBE', 'Z_OFFSET_APPLY_ENDSTOP'].filter((c) => c in S.commands)
            .slice(0, 1).map((c) => button('Keep', () => gcode(c), { title: 'Make this the new Z offset' })))
    }
    late()
    on('settings', late, scope)
    watch(['toolhead', 'gcode_move', 'print_stats'], () => {
        const printing = P.print_stats?.state === 'printing'
        locked.hidden = !printing
        body.hidden = printing
        const homed = P.toolhead.homed_axes
        for (const { name, i, input, home } of axes) {
            const ok = homed.includes(name.toLowerCase())
            if (document.activeElement !== input) input.value = P.gcode_move.gcode_position[i].toFixed(2)
            input.disabled = !ok
            home.dataset.on = ok
        }
        const z = P.gcode_move.homing_origin[2]
        put(offset, (z > 0 ? '+' : '') + z.toFixed(3) + ' mm')
        saves.hidden = z === 0 || printing
        speed.set(Math.round(P.gcode_move.speed_factor * 100))
    }, scope)
    return box
}

// ---- Tools and filament

function toolPanel(scope) {
    const extruders = S.objects.filter((o) => /^extruder\d*$/.test(o))
    if (!extruders.length) return null
    const tools = S.objects.filter((o) => /^gcode_macro T\d+$/i.test(o)).map((o) => o.slice(12)).sort((a, b) => a.slice(1) - b.slice(1))
    const sensors = S.objects.filter((o) => /^filament_(switch|motion)_sensor /.test(o))
    const toolOf = (t) => S.objects.find((o) => /^tool /.test(o) && P[o]?.tool_number === +t.slice(1))
    const length = number('Length', { unit: 'mm', step: 5, min: 0.1, send: (v) => save('extrude.length', v) })
    const speed = number('Speed', { unit: 'mm/s', step: 1, min: 0.1, send: (v) => save('extrude.speed', v) })
    length.set(saved('extrude.length', 25))
    speed.set(saved('extrude.speed', 5))
    const push = (sign) => gcode(`SAVE_GCODE_STATE NAME=_ui_e\nM83\nG1 E${sign * saved('extrude.length', 25)} F${saved('extrude.speed', 5) * 60}\nRESTORE_GCODE_STATE NAME=_ui_e`)
    const extrude = button('Extrude', () => push(1), { kind: 'primary' })
    const retract = button('Retract', () => push(-1))
    const cold = h('p.note')
    const filament = ['LOAD_FILAMENT', 'UNLOAD_FILAMENT', 'M600'].filter(hasMacro).map((m) => button({ LOAD_FILAMENT: 'Load filament', UNLOAD_FILAMENT: 'Unload filament', M600: 'Change filament' }[m], () => gcode(m)))
    const flow = number('Flow', { unit: '%', step: 1, min: 1, max: 300, send: (v) => gcode('M221 S' + v) })
    const active = () => P.toolhead.extruder
    const advance = number('Pressure advance', { step: 0.005, min: 0, send: (v) => gcode(`SET_PRESSURE_ADVANCE EXTRUDER=${active()} ADVANCE=${v}`) })
    const smooth = number('Smooth time', { unit: 's', step: 0.005, min: 0, max: 0.2, send: (v) => gcode(`SET_PRESSURE_ADVANCE EXTRUDER=${active()} SMOOTH_TIME=${v}`) })
    const retraction = P.firmware_retraction && Object.entries({ retract_length: ['Retract', 'mm', 0.05], retract_speed: ['Retract speed', 'mm/s', 5], unretract_extra_length: ['Extra prime', 'mm', 0.05], unretract_speed: ['Prime speed', 'mm/s', 5] })
        .map(([k, [label, unit, step]]) => ({ k, e: number(label, { unit, step, min: 0, send: (v) => gcode(`SET_RETRACTION ${k.toUpperCase()}=${v}`) }) }))

    const chips = tools.map((t) => {
        const swatch = h('i')
        const temp = h('small')
        const b = button([swatch, t, temp], () => gcode(t), { kind: 'tool' })
        return { t, b, swatch, temp }
    })
    const switches = sensors.map((o) => {
        const state = h('span')
        const box = h('input', { type: 'checkbox', role: 'switch' })
        box.onchange = () => gcode(`SET_FILAMENT_SENSOR SENSOR=${quote(o.split(' ')[1])} ENABLE=${+box.checked}`).catch(fail)
        return { o, state, box, row: h('label.line', h('span', title(o)), state, box) }
    })
    const box = panel(tools.length ? 'Tools and filament' : 'Filament', {},
        tools.length > 0 && h('.tools', chips.map((c) => c.b)),
        h('.numbers', length, speed), cold, h('.row', extrude, retract, filament),
        h('.numbers', flow, advance, smooth),
        retraction && h('details.more', h('summary', 'Firmware retraction'), h('.numbers', retraction.map((r) => r.e))),
        sensors.length > 0 && h('details.more', { open: sensors.length < 3 }, h('summary', 'Filament sensors ', h('b')), switches.map((s) => s.row)))
    const count = box.querySelector('.more:last-child summary b')

    watch(['toolhead', 'gcode_move', 'print_stats', 'toolchanger', 'firmware_retraction', 'gcode_macro ', 'filament_switch_sensor ', 'filament_motion_sensor ', ...extruders], () => {
        const printing = P.print_stats?.state === 'printing'
        const e = P[active()] ?? {}
        const hot = e.can_extrude
        extrude.disabled = retract.disabled = !hot || printing
        cold.hidden = hot
        put(cold, `The nozzle is at ${Math.round(e.temperature ?? 0)}°. Klipper extrudes from ${setting(active()).min_extrude_temp ?? 170}°.`)
        for (const f of filament) f.disabled = printing
        for (const { t, b, swatch, temp } of chips) {
            const macro = P[S.objects.find((o) => o.toLowerCase() === 'gcode_macro ' + t.toLowerCase())] ?? {}
            const own = P[toolOf(t)]
            const current = P.toolchanger ? P.toolchanger.tool_number === +t.slice(1) : !!macro.active || (tools.length === extruders.length && active() === (t === 'T0' ? 'extruder' : 'extruder' + t.slice(1)))
            b.ariaPressed = String(current)
            b.disabled = printing || P.toolchanger?.status === 'changing'
            swatch.style.background = /^[0-9a-f]{6}$/i.test(macro.color ?? '') ? '#' + macro.color : 'transparent'
            const ex = P[own?.extruder ?? (tools.length === extruders.length ? 'extruder' + (+t.slice(1) || '') : active())]
            put(temp, ex ? Math.round(ex.temperature) + '°' : '')
        }
        flow.set(Math.round(P.gcode_move.extrude_factor * 100))
        advance.set(e.pressure_advance)
        smooth.set(e.smooth_time)
        retraction?.forEach(({ k, e: field }) => field.set(P.firmware_retraction[k]))
        for (const { o, state, box: b } of switches) {
            put(state, !P[o].enabled ? 'Off' : P[o].filament_detected ? 'Filament' : 'Empty')
            state.dataset.state = P[o].enabled && !P[o].filament_detected ? 'bad' : ''
            b.checked = P[o].enabled
        }
        const empty = switches.filter(({ o }) => P[o].enabled && !P[o].filament_detected).map(({ o }) => title(o))
        if (count) put(count, empty.length ? 'empty: ' + empty.join(', ') : 'all have filament')
    }, scope)
    return box
}

// ---- Fans, lights, pins and power

const slider = (label, send) => {
    const value = h('output')
    const input = h('input', { type: 'range', min: 0, max: 100, ariaLabel: label })
    input.oninput = () => put(value, input.value + '%')
    input.onchange = () => send(input.value / 100).catch(fail)
    const e = h('label.slider', h('span', label), input, value)
    e.set = (v) => { if (!input.matches(':active')) { input.value = Math.round(v * 100); put(value, Math.round(v * 100) + '%') } }
    return e
}

const toggle = (label, send) => {
    const box = h('input', { type: 'checkbox', role: 'switch' })
    box.onchange = () => send(box.checked).catch(fail)
    const e = h('label.line', h('span', label), box)
    e.set = (v) => (box.checked = v)
    return e
}

const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')

function outputPanel(scope) {
    const rows = []
    const add = (o, element, update) => rows.push({ o, element, update })
    for (const o of S.objects) {
        const [kind, name = ''] = o.split(' ')
        if (name.startsWith('_') || !P[o]) continue
        const q = quote(name)
        if (kind === 'fan' || kind === 'fan_generic') {
            const s = slider(kind === 'fan' ? 'Part fan' : title(o), (v) => gcode(kind === 'fan' ? `M106 S${Math.round(v * 255)}` : `SET_FAN_SPEED FAN=${q} SPEED=${v}`))
            add(o, s, (v) => s.set(v.speed))
        } else if (kind === 'output_pin' || kind === 'pwm_tool' || kind === 'pwm_cycle_time') {
            const box = h('div')
            let control
            // Whether a pin dims is in the config, which comes later.
            const build = () => {
                const c = setting(o)
                const scale = c.scale ?? 1
                control = c.pwm || kind !== 'output_pin' ? slider(title(o), (v) => gcode(`SET_PIN PIN=${q} VALUE=${+(v * scale).toFixed(4)}`)) : toggle(title(o), (v) => gcode(`SET_PIN PIN=${q} VALUE=${+v}`))
                box.replaceChildren(control)
                control.set(control.matches('.slider') ? P[o].value : P[o].value > 0)
            }
            build()
            on('settings', build, scope)
            add(o, box, (v) => control.set(control.matches('.slider') ? v.value : v.value > 0))
        } else if (['led', 'neopixel', 'dotstar', 'pca9533', 'pca9632'].includes(kind)) {
            const input = h('input', { type: 'color', ariaLabel: title(o) + ' color' })
            const set = (r, g, b) => gcode(`SET_LED LED=${q} RED=${r} GREEN=${g} BLUE=${b}`)
            input.onchange = () => set(...[1, 3, 5].map((i) => +(parseInt(input.value.slice(i, i + 2), 16) / 255).toFixed(3))).catch(fail)
            add(o, h('.line', h('span', title(o)), button('Off', () => set(0, 0, 0)), input), (v) => { if (document.activeElement !== input && v.color_data?.[0]) input.value = hex(v.color_data[0]) })
        } else if (kind === 'led_effect') {
            const t = toggle(title(o), (v) => gcode(`SET_LED_EFFECT EFFECT=${q}${v ? '' : ' STOP=1'}`))
            add(o, t, (v) => t.set(v.enabled))
        } else if (kind === 'servo') {
            const n = number(title(o), { unit: '°', step: 5, min: 0, max: 360, send: (v) => gcode(`SET_SERVO SERVO=${q} ANGLE=${v}`) })
            add(o, n, () => {})
        } else if (['heater_fan', 'controller_fan', 'temperature_fan'].includes(kind)) {
            const v = h('span.num')
            add(o, h('.line.dim', h('span', title(o)), v), (s) => put(v, Math.round((s.speed ?? 0) * 100) + '%' + (s.rpm ? ` · ${Math.round(s.rpm)} rpm` : '')))
        }
    }
    const order = ['fan', 'fan_generic', 'output_pin', 'led', 'neopixel']
    const place = (o) => (order.indexOf(o.split(' ')[0]) + order.length + 1) % (order.length + 1) + (/^(heater_fan|controller_fan|temperature_fan)/.test(o) ? 10 : 0)
    rows.sort((a, b) => place(a.o) - place(b.o))
    const automatic = rows.filter((r) => /^(heater_fan|controller_fan|temperature_fan)/.test(r.o))
    const manual = rows.filter((r) => !automatic.includes(r))
    const power = h('div')
    const sensors = h('div')
    if (!rows.length && !S.components.includes('power')) return null
    const box = panel('Fans and outputs', {}, manual.map((r) => r.element), power, sensors, automatic.length > 0 && h('details.more', h('summary', 'Automatic fans'), automatic.map((r) => r.element)))
    watch(rows.map((r) => r.o), () => rows.forEach((r) => r.update(P[r.o])), scope)

    if (S.components.includes('power')) {
        const load = async () => {
            const { devices } = await call('machine.device_power.devices')
            power.replaceChildren(...devices.map((d) => {
                const t = toggle(title(d.device), (v) => call('machine.device_power.post_device', { device: d.device, action: v ? 'on' : 'off' }))
                t.set(d.status === 'on')
                t.querySelector('input').disabled = d.status === 'error' || (d.locked_while_printing && busy())
                return t
            }))
        }
        load().catch(fail)
        on('notify_power_changed', () => load().catch(fail), scope)
    }
    if (S.components.includes('sensor')) {
        const values = {}
        const load = async () => {
            const { sensors: list } = await call('server.sensors.list')
            sensors.replaceChildren(...Object.values(list).map((s) => h('.line', h('span', s.friendly_name ?? s.id), values[s.id] = h('span.num'))))
            for (const s of Object.values(list)) show({ [s.id]: s.values })
        }
        const show = (d) => { for (const [id, v] of Object.entries(d)) if (values[id]) put(values[id], Object.entries(v).map(([k, x]) => `${k} ${typeof x === 'number' ? +x.toFixed(2) : x}`).join(', ')) }
        load().catch(fail)
        on('notify_sensor_update', show, scope)
    }
    return box
}

// ---- Limits

function limitPanel(scope) {
    const set = (k) => (v) => gcode(`SET_VELOCITY_LIMIT ${k}=${v}`)
    const f = {
        max_velocity: number('Velocity', { unit: 'mm/s', step: 10, min: 1, send: set('VELOCITY') }),
        max_accel: number('Acceleration', { unit: 'mm/s²', step: 100, min: 1, send: set('ACCEL') }),
        square_corner_velocity: number('Corner velocity', { unit: 'mm/s', step: 1, min: 0, send: set('SQUARE_CORNER_VELOCITY') }),
        minimum_cruise_ratio: number('Cruise ratio', { step: 0.05, min: 0, max: 0.99, send: set('MINIMUM_CRUISE_RATIO') }),
    }
    const box = panel('Limits', {}, h('.numbers', Object.values(f)), h('p.note', 'These last until Klipper restarts. Lasting values belong in the config repo.'))
    watch(['toolhead'], () => { for (const [k, e] of Object.entries(f)) e.set(P.toolhead[k]) }, scope)
    return box
}

// ---- Spoolman

export const spoolman = (path, method = 'GET', body) => call('server.spoolman.proxy', { request_method: method, path, body, use_v2_response: true })
    .then((r) => { if (r.error) throw new Error(r.error.message ?? 'Spoolman did not answer'); return r.response })
export const spoolName = (s) => [s.filament.vendor?.name, s.filament.name, s.filament.material && `(${s.filament.material})`].filter(Boolean).join(' ')
export const spoolRow = (s, ...actions) => h('.line', h('i.swatch', { style: `background:#${/^[0-9a-f]{6}/i.exec(s.filament.color_hex ?? '')?.[0] ?? '888888'}` }), h('span', `#${s.id} ${spoolName(s)}`), h('span.num', s.remaining_weight == null ? '' : Math.round(s.remaining_weight) + ' g left'), actions)

async function spoolPanel(scope) {
    const body = h('div')
    const load = async () => {
        const { spool_id: id } = await call('server.spoolman.get_spool_id')
        const spool = id ? await spoolman('/v1/spool/' + id).catch(() => null) : null
        body.replaceChildren(spool ? spoolRow(spool) : h('p.empty', id ? `Spool #${id} is not in Spoolman.` : 'No spool is selected, so the filament a print uses is not counted.'),
            h('.row', button('Choose a spool', chooseSpool), id && button('No spool', () => call('server.spoolman.post_spool_id', { spool_id: null }))))
    }
    await load()
    for (const e of ['notify_active_spool_set', 'notify_spoolman_status_changed']) on(e, () => load().catch(fail), scope)
    return panel('Spool', {}, body)
}

export async function chooseSpool() {
    const { dialog } = await import('./core.js')
    const spools = (await spoolman('/v1/spool')).filter((s) => !s.archived)
    const list = h('div')
    const draw = (text = '') => list.replaceChildren(...spools.filter((s) => `#${s.id} ${spoolName(s)}`.toLowerCase().includes(text.toLowerCase()))
        .map((s) => spoolRow(s, button('Use', async () => { await call('server.spoolman.post_spool_id', { spool_id: s.id }); d.close() }))))
    draw()
    const d = dialog('Choose a spool', [h('input', { type: 'search', placeholder: 'Search', oninput: (e) => draw(e.target.value) }), list], [h('button.quiet', { value: '' }, 'Back')])
}
