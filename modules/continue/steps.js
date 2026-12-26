// Four steps: where, heat, place, go. The nozzle may be stuck in the print, so nothing moves before it is warm,
// and the height is the person's: the bed can't be probed with a print on it.
const STEPS = ['Where', 'Heat', 'Place', 'Go']

export function steps(planar) {
    const { h, svg, icon, button, dialog, ask, put, day, clock, filename, toast } = planar.ui, { standby } = planar.settings, run = planar.run
    const was = planar.status.print_progress.interrupted, bar = h('ol.steps', STEPS.map((s) => h('li', s))), body = h('.step'), foot = h('.foot')
    let at = 0, layer = null, lift = 10, placed = false, live = () => {}, prime = true, slow = true
    const plan = () => planar.status.print_progress?.continue
    const d = dialog('Continue the print', [bar, body], [foot], { icon: 'play', width: 640 })
    const back = () => button('Back', () => show(at - 1))
    const picks = (list, on, pick) => h('.picks', list.map(([v, name]) => { const b = button(name, () => { pick(v); show() }, { small: true }); b.ariaPressed = String(on === v); return b }))
    const toggle = (name, i, on, set) => { const b = button(name, () => { set(!on); show() }, { icon: i }); b.ariaPressed = String(on); return b }
    const warn = (text) => h('p.care', icon('warn'), h('span', text))

    // The bed from above: where the nozzle has to go, and where it is.
    function map() {
        const t = planar.status.toolhead ?? {}, [x0, y0] = t.axis_minimum ?? [0, 0], [x1, y1] = t.axis_maximum ?? [200, 200], u = Math.max(x1 - x0, y1 - y0) / 60, Y = (y) => y0 + y1 - y, [x, y] = plan().touch
        const nozzle = svg('circle', { class: 'nozzle', r: u })
        const e = svg('svg', { class: 'bed equip', viewBox: `${x0 - u} ${y0 - u} ${x1 - x0 + 2 * u} ${y1 - y0 + 2 * u}`, role: 'img', 'aria-label': `The place is at ${Math.round(x)}, ${Math.round(y)}` },
            svg('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }), svg('path', { d: `M${x} ${y0}V${y1}M${x0} ${Y(y)}H${x1}` }), svg('circle', { class: 'touch', cx: x, cy: Y(y), r: 3 * u }), nozzle)
        return { e, live(s) { const p = s.motion_report?.live_position, on = placed && p; nozzle.style.display = on ? '' : 'none'; if (on) { nozzle.setAttribute('cx', p[0]); nozzle.setAttribute('cy', Y(p[1])) } } }
    }

    const draw = [
        function where() {
            const next = button('Next', async () => {
                await run('CONTINUE_AT' + (layer == null ? '' : ` LAYER=${layer}`))
                // It reads the whole file up to there, which takes a while.
                await new Promise((ok, no) => {
                    const end = new AbortController(), look = () => { const c = plan(); if (c?.state === 'ready') ok(); else if (c?.state === 'error') no(new Error(c.message || 'The file can\'t be read')); else return; end.abort() }
                    d.signal.addEventListener('abort', () => { end.abort(); ok() }, { once: true, signal: end.signal })
                    planar.watch({ print_progress: null }, look, end.signal)
                })
                if (!d.signal.aborted) show(1)
            }, { kind: 'primary' })
            const step = (n) => { layer = Math.max(1, Math.min(was.total_layer ?? 1e5, layer + n)); put(num, layer) }, num = h('b.big1', layer ?? was.layer ?? '–')
            return [[h('.name', h('b', filename(was.file)), h('small', `Stopped ${day(was.time)} ${clock(was.time * 1000)}`)),
                h('.num', layer != null && button('−', () => step(-1), { name: 'One layer lower' }), h('span', h('small', 'Layer'), num, was.total_layer && h('small', '/ ' + was.total_layer)), layer != null && button('+', () => step(1), { name: 'One layer higher' })),
                picks([[false, 'Right where it stopped'], [true, 'After a whole layer']], layer != null, (v) => { layer = v ? Math.max(1, (was.layer ?? 2) - 1) : null }),
                h('p.muted', layer == null ? 'Compare it with the print. If it is off, pick the last good layer yourself.' : 'The last layer that looks good on the print. It goes on with the one after it.')],
            [next, button('Forget this print', async () => { if (await ask('Forget this print?', { text: 'It can\'t be continued after that.', ok: 'Forget', danger: true })) { await run('CLEAR_INTERRUPTED_PRINT'); d.close() } })]]
        },
        function heat() {
            const c = plan(), bed = c.heaters?.heater_bed ?? 0, nozzle = c.extruder, warm = Math.min(standby, c.heaters?.[nozzle] || standby)
            const list = [bed > 0 && ['heater_bed', 'Bed', bed], [nozzle, c.tool == null ? 'Nozzle' : `Nozzle ${c.tool}`, warm]].filter(Boolean)
            const cells = list.map(([o, name, to]) => { const b = h('b.big1'); return { o, to, b, e: h('.cell', h('small', name), b, h('small', `to ${Math.round(to)}°`)) } })
            const cold = (s) => cells.some((x) => !((s[x.o]?.temperature ?? 0) >= x.to - 3)), sets = (s) => cells.every((x) => (s[x.o]?.target ?? 0) >= x.to)
            const go = button('Heat', () => run(cells.map((x) => `SET_HEATER_TEMPERATURE HEATER=${x.o} TARGET=${x.to}`).join('\n')), { icon: 'heat', kind: 'primary' }), next = button('Next', () => show(2), { kind: 'primary' })
            const from = planar.status.heater_bed?.temperature ?? 0, care = warn(bed - from > 15 ? `The bed cooled to ${Math.round(from)}°. Check that the parts still hold.` : 'The nozzle may stick to the print. It stays where it is until it is warm.')
            live = (s) => { for (const x of cells) put(x.b, Math.round(s[x.o]?.temperature ?? 0) + '°'); const set = sets(s); go.hidden = set; next.hidden = !set; next.lock(cold(s) ? 'Not warm yet' : null) }
            return [[h('.cells', cells.map((x) => x.e)), care], [go, next, back()]]
        },
        function place() {
            const c = plan(), m = map()
            if (!placed) {
                live = m.live
                const home = button('Home X and Y', async () => { await run(`CONTINUE_PLACE LIFT=${lift}`); placed = true; if (!d.signal.aborted) show() }, { icon: 'home', kind: 'primary' })
                return [[h('.two', m.e, h('.say', h('p', `It lifts the nozzle ${lift} mm, homes X and Y, and goes above the ring.`), h('small', 'Lift by'), picks([[10, '10'], [25, '25'], [50, '50']], lift, (v) => { lift = v }), warn('Is a part taller than that above the nozzle? Lift more.')))], [home, back()]]
            }
            const z = h('b.big1'), move = (v) => { const b = button((v > 0 ? '+' : '−') + String(Math.abs(v)).replace(/^0/, ''), () => run(`SAVE_GCODE_STATE NAME=planar\nG91\nG1 Z${v} F300\nRESTORE_GCODE_STATE NAME=planar`), { name: v > 0 ? `Up ${v} mm` : `Down ${-v} mm` }); b.step = v; return b }
            const moves = [-10, -1, -0.1, -0.01, 10, 1, 0.1, 0.01].map(move)
            // The height is a guess that can be a millimetre off, so a big step stops well above it.
            live = (s) => {
                m.live(s)
                const left = (s.gcode_move?.gcode_position?.[2] ?? 0) - c.touch[2]
                put(z, left.toFixed(2))
                for (const b of moves) b.lock(b.step <= -1 && left + b.step < 2 - 1e-6 ? 'Too close for this step' : null)
            }
            return [[h('.two', m.e, h('.say', h('p', 'Clean the nozzle, and the print under it. Then lower it until paper just drags.'), h('span', z, h('small', ' mm left, about')), h('.jogs', moves), h('small', 'That is a guess. It can be a millimetre off, or more.')))],
                [button('It is there', () => show(3), { icon: 'ok', kind: 'primary' }), button('Again', () => { placed = false; show() }, { name: 'Home X and Y again' }), back()]]
        },
        function go() {
            const c = plan(), line = (i, name, v) => h('.rw', h('span', icon(i), name), h('b', v)), fan = Object.values(c.fans ?? {}).find((v) => v > 0)
            return [[h('.sum', line('nozzle', c.tool == null ? 'Nozzle' : `Tool ${c.tool}`, `${Math.round(c.heaters?.[c.extruder] ?? 0)}°`), c.heaters?.heater_bed > 0 && line('bed', 'Bed', `${Math.round(c.heaters.heater_bed)}°`), fan && line('fan', 'Part fan', `${Math.round(fan * 100)}%`), c.mesh && line('mesh', 'Bed mesh', c.mesh), line('layers', 'From', `layer ${layer == null ? c.layer : c.layer + 1}, ${c.start[2].toFixed(2)} mm`)),
                h('.picks', toggle('Prime first', 'flow', prime, (v) => { prime = v }), toggle('First layer slow', 'speed', slow, (v) => { slow = v })), warn(prime ? 'It pushes out filament at the park position first. Take that away, and stay for the first layer.' : 'Stay with it for the first layer.')],
            [button('Continue', async () => { await run(`CONTINUE_PRINT PRIME=${+prime} SLOW=${+slow}`); d.close(); planar.go() }, { icon: 'play', kind: 'primary' }), back()]]
        },
    ]
    function show(n = at) {
        at = n
        live = () => {}
        const [what, buttons] = draw[at]()
        ;[...bar.children].forEach((e, i) => { e.className = i < at ? 'done' : ''; e.ariaCurrent = i === at ? 'step' : null })
        body.replaceChildren(...what.filter(Boolean))
        foot.replaceChildren(...buttons.filter(Boolean))
        live(planar.status)
        if (!d.el.contains(document.activeElement)) d.el.focus()
    }
    planar.watch({ print_progress: null, 'extruder*': ['temperature', 'target'], heater_bed: ['temperature', 'target'], toolhead: ['axis_minimum', 'axis_maximum'], motion_report: ['live_position'], gcode_move: ['gcode_position'] }, (s) => {
        // Something homed, or the motors went off: the height is not known any more.
        if (placed && at >= 2 && plan()?.placed === false) { placed = false; toast('The nozzle lost its place. Home X and Y again.', 'bad'); show(2) }
        live(s)
    }, d.signal)
    // After a crash in the middle of it everything starts over.
    planar.on('state', () => { if (planar.state !== 'ready') d.close() })
    show(0)
}
