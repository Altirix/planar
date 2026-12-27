// PID: the values in use and new ones, next to the temperature while it is measured.
import { chart } from './chart.js'

export async function show(el, planar) {
    const { h, button, ask, put, title, toast, tabs } = planar.ui
    const config = await planar.config().catch(() => ({}))
    if (planar.signal.aborted) return
    const section = (o) => config[o.toLowerCase()] ?? config[o] ?? {}
    const heaters = planar.objects.filter((o) => /^(extruder\d*|heater_bed|heater_generic .+)$/.test(o)).filter((o) => section(o).control === 'pid')
    if (!heaters.length) return el.append(h('.empty', 'No heater here is controlled by PID'))
    // An extruder of a toolchanger has the number of its tool.
    const label = (o) => { const t = Object.keys(planar.status).find((k) => k.startsWith('tool ') && planar.status[k].extruder === o); return t ? 'T' + planar.status[t].tool_number : title(o) }
    let on = heaters.find((o) => o === planar.store.get('heater')) ?? heaters[0], past = {}
    const set = {}
    const pad = chart(planar, { unit: 's', y: (v) => v + '°' }), swing = h('b'), text = h('span.muted'), rows = h('.list'), head = h('h2')
    const go = button('Tune', async () => {
        const o = on, now = planar.status[o]?.target, v = await ask(`Tune ${label(o)}`, { text: 'It heats up and swings around this temperature a few times. Pick what you print with.', ok: 'Tune', icon: 'heat', fields: [{ name: 'target', label: 'Temperature, °C', type: 'number', required: true, value: now || planar.settings.heat[/^extruder/.test(o) ? 'extruder' : o] || 60 }] })
        if (!v) return
        await planar.run(`PID_CALIBRATE HEATER=${planar.ui.quote(o.replace(/^heater_generic /, ''))} TARGET=${+v.target}`)
        const p = planar.status.configfile?.save_config_pending_items?.[o] ?? (await planar.call('printer.objects.query', { objects: { configfile: ['save_config_pending_items'] } })).status.configfile?.save_config_pending_items?.[o]
        if (!p) throw new Error('Klipper gave no new values')
        set[o] = { pid_kp: +p.pid_kp, pid_ki: +p.pid_ki, pid_kd: +p.pid_kd }
        draw()
        const all = await planar.commands(), script = 'SET_HEATER_PID' in all ? `SET_HEATER_PID HEATER=${planar.ui.quote(o.replace(/^heater_generic /, ''))} KP=${p.pid_kp} KI=${p.pid_ki} KD=${p.pid_kd}` : ''
        if (await planar.save(script)) toast(`${label(o)} is tuned and saved`)
    }, { icon: 'heat', kind: 'primary', idle: true })
    const pick = tabs('Heater', heaters.map((o) => ({ id: o, name: label(o) })), (o) => { on = o; planar.store.set('heater', o); draw(); line() }, on)
    el.append(h('.two', h('.acts.bar', go, heaters.length > 1 && pick), h('.both1', h('.equip.graph', pad.el)), h('.side', h('.card.in.head', h('.huge', swing, text)), h('.card', h('.ph', head, h('span.muted', 'now, new')), rows))))
    let names = ''
    function draw() {
        // The tools are known a moment later than the heaters.
        const l = heaters.map(label)
        if (names !== (names = l.join())) [...pick.children].forEach((b, i) => { b.textContent = l[i] })
        put(head, label(on))
        const now = section(on), next = set[on] ?? planar.status.configfile?.save_config_pending_items?.[on] ?? {}
        rows.replaceChildren(...['kp', 'ki', 'kd'].map((k) => h('.rw.three.wide', h('span', k[0].toUpperCase() + k[1]), h('span.r.muted', (+now['pid_' + k]).toFixed(3)), h('b.r', next['pid_' + k] ? (+next['pid_' + k]).toFixed(3) : '–'))))
    }
    function line() {
        const s = past[on] ?? { t: [], goal: [] }, n = Math.min(s.t.length, 600), t = s.t.slice(-n), goal = s.goal.slice(-n).map((v) => v || null), all = [...t, ...goal].filter((v) => v != null)
        if (!all.length) return
        const low = Math.min(...all), high = Math.max(...all), room = Math.max(1, (high - low) * 0.1), x = t.map((_, i) => i - n + 1)
        pad.set({ lines: [{ name: 'temperature', x, y: t, color: '--s2' }, { name: 'target', x, y: goal, color: '--muted', dash: true }], x: [-Math.max(60, n - 1), 0], y: [Math.max(0, low - room), high + room], show: (v) => v.toFixed(1) + '°' })
        // How steady it is: the last minute, if it was at its target all the time.
        const last = t.slice(-60), aim = goal.slice(-60), steady = last.length === 60 && aim.every((v) => v && v === aim[0]) && last.every((v, i) => Math.abs(v - aim[i]) < 8), dev = steady ? Math.max(...last.map((v, i) => Math.abs(v - aim[i]))) : null
        put(swing, steady ? `±${dev.toFixed(1)}°` : t.at(-1).toFixed(1) + '°')
        put(text, steady ? 'over the last minute' : aim.at(-1) ? `to ${aim.at(-1)}°` : 'off')
    }
    draw()
    const load = () => planar.call('server.temperature_store').then((r) => { past = Object.fromEntries(Object.entries(r).map(([o, s]) => [o, { t: s.temperatures ?? [], goal: s.targets ?? [] }])); line() }, () => {})
    load()
    planar.watch({ configfile: ['save_config_pending_items'], 'tool *': ['extruder', 'tool_number'], ...Object.fromEntries(heaters.map((o) => [o, ['temperature', 'target']])) }, draw)
    const timer = setInterval(() => {
        if (planar.state !== 'ready') return
        for (const o of heaters) { const v = planar.status[o]; if (v?.temperature != null) { past[o] ??= { t: [], goal: [] }; past[o].t.push(v.temperature); past[o].goal.push(v.target) } }
        line()
    }, 1000)
    planar.onClose(() => clearInterval(timer))
}
