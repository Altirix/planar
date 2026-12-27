// The tools of a toolchanger: what is in them, how warm they are, and which one is in use.
export function toolDock(planar, job) {
    const { button, dialog, h, number, put, quote, svg } = planar.ui
    const dock = h('.dock', { hidden: true })
    let tools = [], key = ''
    const extruder = (t) => {
        const own = planar.status[Object.keys(planar.status).find((o) => /^tool /.test(o) && planar.status[o].tool_number === t)]?.extruder
        return own || (t ? 'extruder' + t : 'extruder')
    }
    planar.watch({ 'tool *': ['tool_number', 'extruder'], toolchanger: ['tool_number', 'status', 'tool_numbers'], tool_filament: null, ...Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['extruder' + (i || ''), ['temperature', 'target']])), 'gcode_macro *': ['color', 'material', 'spool_id'], 'filament_switch_sensor *': ['enabled', 'filament_detected'], print_stats: ['filename'] }, draw)
    job.on(() => draw(planar.status))
    function draw(s) {
        const numbers = [...new Set(Object.keys(s).filter((o) => /^tool /.test(o)).map((o) => s[o].tool_number))].filter((n) => n >= 0).sort((a, b) => a - b)
        if (numbers.join() !== key) {
            key = numbers.join()
            tools = numbers.map((n) => {
                const ring = svg('circle', { class: 'ring', cx: 22, cy: 22, r: 16 }), tip = svg('path', { class: 'tip', d: 'M16 45h12l-6 7z' }), temp = h('b'), what = h('small')
                const e = h('button.tool', { type: 'button', ariaLabel: 'Tool ' + n, onclick: () => open(n) }, svg('svg', { viewBox: '0 0 44 52', 'aria-hidden': 'true' }, ring, svg('text', { x: 22, y: 27, 'text-anchor': 'middle' }, String(n)), tip), h('span', temp, what))
                return { n, e, ring, tip, temp, what }
            })
            dock.replaceChildren(...tools.map((t) => t.e))
            dock.hidden = tools.length < 2
            dock.style.setProperty('--n', tools.length)
        }
        const now = s.toolchanger?.tool_number
        for (const t of tools) {
            const x = s[extruder(t.n)] ?? {}, f = job.filament(t.n), sensor = s[`filament_switch_sensor filament_T${t.n}`]
            const empty = sensor?.enabled && !sensor.filament_detected
            t.e.ariaPressed = String(t.n === now)
            t.e.classList.toggle('hot', x.target > 0)
            t.ring.style.stroke = empty ? '#2e3029' : f.color ?? '#5c5e56'
            put(t.temp, x.temperature == null ? '–' : Math.round(x.temperature) + '°')
            put(t.what, empty ? 'empty' : f.material || (x.target > 0 ? 'to ' + Math.round(x.target) + '°' : ''))
            t.what.className = empty ? 'warn' : ''
        }
    }

    function open(n) {
        const x = extruder(n), target = number(`Target of tool ${n}`, (v) => planar.run(`SET_HEATER_TEMPERATURE HEATER=${quote(x)} TARGET=${v}`), { min: 0, step: 5, unit: '°C' })
        const temp = h('b'), dot = h('i.dot'), what = h('b'), change = button('Change…', () => asks?.(n), { small: true }), row = h('.rw', { hidden: true, style: '--c:minmax(0,1fr) auto auto' }, h('span', 'Filament'), h('span.what', dot, what), change)
        let asks
        planar.slot('filament').then((l) => { asks = l.find((x) => x.value)?.value; row.hidden = !asks })
        const pick = button('Pick it up', () => planar.run('T' + n).then(() => d.close()), { icon: 'load', kind: 'primary', idle: true })
        const d = dialog(`Tool ${n}`, h('div', h('.rw', { style: '--c:minmax(0,1fr) auto 90px' }, h('span', 'Nozzle'), temp, target), row), [pick, button('Heater off', () => planar.run(`SET_HEATER_TEMPERATURE HEATER=${quote(x)} TARGET=0`), { idle: n === planar.status.toolchanger?.tool_number })], { width: 420 })
        const draw = (s) => {
            put(temp, (s[x]?.temperature ?? 0).toFixed(1) + '°')
            const has = planar.holds(n)
            put(what, has.material || 'not known')
            dot.style.setProperty('--c', has.color ?? 'transparent')
            target.set(Math.round(s[x]?.target ?? 0))
            pick.lock(s.toolchanger?.tool_number === n ? 'It is in use' : null)
        }
        planar.watch({ [x]: ['temperature', 'target'], toolchanger: ['tool_number'], tool_filament: null }, draw, d.signal)
        draw(planar.status)
    }
    return dock
}
