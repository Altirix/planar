import { connect, saves, status } from './git.js'
import { warnings } from './warnings.js'

const gb = (kb) => (kb / 1e6).toFixed(1)

export function show(el, planar) {
    const { h, icon, button, ask, dialog, put, tabs, title, toast, bytes, day } = planar.ui
    const { names } = planar.settings
    const card = (name, part, ...body) => h(`section.card.g-${part}`, name && h('.ph', h('h2', name)), body)
    const live = () => planar.state === 'ready'

    // ---- The line on top
    const sure = (name, text, fn, options) => button(name, async () => { if (await ask(`${name}?`, { text, ok: name, danger: true })) await fn() }, { idle: true, ...options })
    const LOST = 'Homing, levelling and the temperatures are lost.'
    const bar = h('.acts.bar', sure('Restart Klipper', LOST, () => planar.call('printer.restart'), { icon: 'again' }), sure('Restart boards', LOST, () => planar.call('printer.firmware_restart'), { icon: 'chip', name: 'Restart Klipper and its boards' }), h('span.push'),
        button('Logs', () => logs(), { icon: 'load' }), sure('Reboot', 'The whole host starts again. That takes a minute or two.', () => planar.call('machine.reboot'), { icon: 'again' }), sure('Shut down', 'Someone has to switch the printer on again by hand.', () => planar.call('machine.shutdown'), { icon: 'power' }))

    // ---- The host
    const meter = (name) => { const v = h('b', '–'), i = h('i'), e = h('div', h('span.t', name, v), h('.bar1', i)); return { e, set(text, part) { put(v, text); i.style.width = Math.max(0, Math.min(1, part || 0)) * 100 + '%'; e.classList.toggle('high', part > 0.9) } } }
    const cpu = meter('CPU'), memory = meter('Memory'), disk = meter('Disk'), heat = meter('Host')
    heat.e.hidden = true
    const host = (p) => {
        cpu.set(Math.round(p.system_cpu_usage?.cpu ?? 0) + '%', (p.system_cpu_usage?.cpu ?? 0) / 100)
        const m = p.system_memory
        if (m) memory.set(`${gb(m.used)} / ${gb(m.total)} GB`, m.used / m.total)
        heat.e.hidden = p.cpu_temp == null
        if (p.cpu_temp != null) heat.set(Math.round(p.cpu_temp) + '°', p.cpu_temp / 100)
    }
    planar.on('notify_proc_stat_update', host)

    // ---- Boards: how busy, how warm, which firmware
    const boards = h('.list'), rows = new Map()
    const warmth = {} // board: its thermometer
    const board = (o) => names[o.slice(4)] ?? (o === 'mcu' ? 'Main board' : /^mcu e(bb)?t?_?(\d)$/i.test(o) ? `Tool ${o.at(-1)}` : title(o))
    const row = (o) => { const i = h('i'), load = h('span.r'), t = h('span.r'), v = h('span.r.muted.ell.v'), bad = h('span.warn'); return { e: h('.rw.boards', icon('chip'), h('b.ell', board(o), ' ', bad), h('.bar1', i), load, t, v), i, load, t, v, bad } }
    // ---- Motors
    const motors = h('.motors'), motorCard = card('Motors', 'motors', motors)
    const motor = (n) => (/^stepper_/.test(n) ? n.slice(8).toUpperCase() : /^extruder\d*$/.test(n) ? 'E' + (n.slice(8) || (planar.has('extruder1') ? '0' : '')) : title(n))
    let drawn = ''
    const FLAGS = { ot: 'too hot, switched off', otpw: 'getting too hot', s2ga: 'short to ground', s2gb: 'short to ground', ola: 'no coil found', olb: 'no coil found', uv_cp: 'too little voltage', reset: 'was reset' }
    planar.watch({ mcu: ['last_stats', 'mcu_version'], 'mcu *': ['last_stats', 'mcu_version'], stepper_enable: null, 'temperature_sensor *': ['temperature'], 'temperature_fan *': ['temperature'],
        ...Object.fromEntries(['2130', '2208', '2209', '2240', '2660', '5160'].map((n) => [`tmc${n} *`, ['run_current', 'temperature', 'drv_status']])) }, (s) => {
        const all = Object.keys(s).filter((o) => /^mcu( |$)/.test(o)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        if (all.length !== boards.children.length) { rows.clear(); boards.replaceChildren(...all.map((o) => { rows.set(o, row(o)); return rows.get(o).e })) }
        for (const o of all) {
            const r = rows.get(o), l = s[o].last_stats ?? {}, t = s[warmth[o]]?.temperature
            // As Klipper judges it: a task may take 2.5 ms before the board falls behind.
            const busy = Math.min(1, ((l.mcu_task_avg ?? 0) + 3 * (l.mcu_task_stddev ?? 0)) / 0.0025)
            put(r.load, Math.round(busy * 100) + '%'); r.i.style.width = busy * 100 + '%'
            put(r.t, t == null ? '' : Math.round(t) + '°')
            const v = String(s[o].mcu_version ?? '').replace(/-\d{8}_.*$/, '')
            put(r.v, v === '?' ? '' : v); r.v.title = s[o].mcu_version ?? ''
            // Lost messages were sent again. A few are normal, many mean a bad cable.
            const lost = l.bytes_retransmit > 1000 && l.bytes_retransmit / Math.max(1, l.bytes_write) > 0.001
            put(r.bad, lost ? '!' : ''); r.bad.title = lost ? `${bytes(l.bytes_retransmit)} sent twice. Check the cable` : ''
        }
        const on = s.stepper_enable?.steppers ?? {}, list = Object.keys(on).map((n) => {
            const d = s[Object.keys(s).find((o) => /^tmc/.test(o) && o.slice(o.indexOf(' ') + 1) === n)], flag = Object.keys(d?.drv_status ?? {}).find((k) => FLAGS[k] && d.drv_status[k])
            return { n, on: on[n], text: d?.temperature != null ? Math.round(d.temperature) + '°' : d?.run_current ? d.run_current.toFixed(2) + ' A' : on[n] ? 'on' : 'off', why: flag && FLAGS[flag] }
        })
        motorCard.hidden = !list.length
        if (drawn === (drawn = JSON.stringify(list))) return
        motors.replaceChildren(...list.map((m) => h('div' + (m.why ? '.warn' : m.on ? '.on' : ''), { title: `${title(m.n)}: ${m.why ?? (m.on ? 'powered' : 'free to move')}` }, h('span', motor(m.n)), h('b', m.why ? '! ' : '', m.text))))
    })

    // ---- Config: warnings, values that are not saved, the way to git
    let list = [], git = null, pending = {}
    const warn = button('', () => problems(), { icon: 'warn', name: 'Warnings' }), keep = button('', () => unsaved(), { icon: 'save', name: 'Values that are not saved' }), count = h('span'), left = h('span')
    warn.append(count); keep.append(left)
    warn.classList.remove('sq'); keep.classList.remove('sq')
    const gitText = h('span', 'git'), gitButton = h('button.gitline', { type: 'button', onclick: () => (git ? saves(planar, load) : connect(planar, load)) }, icon('git'), gitText), restart = h('p.note', { hidden: true })
    const again = warnings(planar, (l) => { list = l; put(count, l.length); warn.hidden = !l.length })
    async function load() {
        git = await status(planar)
        const wait = git?.saves?.filter((s) => !s.commit).length ?? 0, last = git?.saves?.find((s) => s.commit)
        put(gitText, !git ? 'connect to git' : wait ? `${wait} waiting` : git.incoming?.length ? 'new values in git' : last ? last.commit.slice(0, 7) : 'nothing saved yet')
        gitButton.className = 'gitline ' + (!git ? '' : git.error || wait || git.incoming?.length ? 'warn' : last ? 'ok' : '')
        gitButton.title = !git ? 'Saved values stay on this printer. Connect it to git' : 'Saved values in git'
        return git
    }
    planar.watch({ configfile: ['save_config_pending_items'], live_calibration: null }, ({ configfile: c, live_calibration: l }) => {
        pending = c?.save_config_pending_items ?? {}
        const n = Object.keys(pending).length, need = Object.keys(l?.restart_needed ?? {})
        keep.hidden = !n; put(left, `${n} not saved`)
        restart.hidden = !need.length; put(restart, `Used after a restart: ${need.join(', ')}`)
    })
    const config = card(null, 'host', h('.ph', h('h2', 'Config'), gitButton), h('.in.acts', warn, keep, button('Find boards', () => find(), { icon: 'search', name: 'Find boards and cameras' })), restart)

    function problems() {
        const d = dialog(list.length === 1 ? '1 warning' : `${list.length} warnings`, list.length ? list.map((w) => h('.rw.warning', icon(w.icon), h('div', h('b', w.text), w.sub && h('small', w.sub)),
            w.dismiss ? button('', async () => { await w.dismiss(); d.close(); if (list.length) problems() }, { icon: 'x', name: 'Dismiss', small: true }) : w.link ? h('a.btn.small', { href: w.link, target: '_blank', rel: 'noopener' }, 'Read') : h('span'))) : h('p', 'All is well.'),
        [list.some((w) => w.solve && /CONFIRM_CALIBRATION/.test(w.text)) && button('The heights are still right', async () => {
            if (await ask('Are the saved heights still right?', { text: 'A wrong height lets the nozzle hit the bed. Measure again if you are not sure.', ok: 'They are right', danger: true })) { await planar.run('CONFIRM_CALIBRATION'); d.close() }
        }, { idle: true }), button('Close', () => d.close(), { kind: 'primary' })].filter(Boolean), { icon: 'warn', width: 560 })
    }
    function unsaved() {
        const say = (k, v) => (String(v).length > 24 ? `${title(k)}: new` : `${title(k)}: ${v}`)
        const d = dialog('Not saved yet', Object.entries(pending).map(([o, v]) => h('.rw.warning', icon('save'), h('div', h('b', title(o)), h('small', v ? Object.entries(v).map(([k, x]) => say(k, x)).join(', ') : 'deleted')))), [button('Save', async () => { if (await planar.save('')) { toast('Saved'); d.close(); setTimeout(load, 1500) } }, { icon: 'save', kind: 'primary' }), button('Close', () => d.close())], { icon: 'save', width: 520 })
    }

    // ---- Services, power, switches
    const services = h('.list'), serviceCard = card('Services', 'services', services)
    let state = {}
    const drawServices = () => {
        const l = Object.entries(state)
        serviceCard.hidden = !l.length
        services.replaceChildren(...l.map(([n, s]) => { const up = s.active_state === 'active'
            return h('.rw.svc', h('span.' + (up ? 'ok' : 'bad'), { title: s.active_state }, icon(up ? 'ok' : 'x')), h('span.ell', n), !up && h('small.bad', s.active_state), button('', async () => { if (await ask(`Restart ${n}?`, { ok: 'Restart', text: n === 'moonraker' ? 'This page connects again by itself.' : '' })) await planar.call('machine.services.restart', { service: n }) }, { icon: 'again', name: `Restart ${n}`, small: true, idle: /^klipper/.test(n) })) }))
    }
    planar.on('notify_service_state_changed', (c) => { state = { ...state, ...c }; drawServices() })

    const power = h('.in.acts'), powerCard = card('Power', 'services', power)
    powerCard.hidden = true
    let devices = []
    const drawPower = () => {
        powerCard.hidden = !devices.length
        power.replaceChildren(...devices.map((d) => {
            const on = d.status === 'on', b = button(title(d.device), async () => {
                if (on && !await ask(`Switch off ${title(d.device)}?`, { ok: 'Switch off', danger: true, text: planar.printing ? 'A print is running.' : '' })) return
                const r = await planar.call('machine.device_power.post_device', { device: d.device, action: on ? 'off' : 'on' })
                d.status = r[d.device] ?? d.status
                drawPower()
            }, { icon: 'power', idle: d.locked_while_printing, name: `${title(d.device)}: ${d.status}` })
            b.ariaPressed = String(on)
            return b
        }))
    }
    planar.on('notify_power_changed', (d) => { const o = devices.find((x) => x.device === d.device); if (o) { Object.assign(o, d); drawPower() } })

    const ends = h('.pills'), sensors = h('.pills'), check = button('Check', () => endstops(), { small: true, idle: true, icon: 'again', name: 'Read the endstops' }), switches = card(null, 'services', h('.ph', h('h2', 'Switches'), check), ends, sensors)
    const pill = (name, hit, words) => h('span.pill' + (hit ? '.hit' : ''), { title: hit ? words[0] : words[1] }, h('i'), name)
    async function endstops() {
        const r = await planar.call('printer.query_endstops.status')
        ends.replaceChildren(...Object.entries(r).map(([n, v]) => pill(motor(n), v === 'TRIGGERED', ['pressed', 'open'])))
    }
    // Reading them waits for all moves, so never by itself during a print. Whether one runs is not known at first.
    let read = false
    planar.watch({ print_stats: ['state'] }, ({ print_stats: p }) => {
        if (read || !p?.state) return
        read = true
        if (!planar.printing && planar.has('query_endstops')) endstops().catch(() => {})
    })
    let seen = ''
    planar.watch({ 'filament_switch_sensor *': null, 'filament_motion_sensor *': null, 'gcode_button *': ['state'] }, (s) => {
        const l = Object.entries(s).filter(([o]) => /^(filament_(switch|motion)_sensor|gcode_button) /.test(o))
        if (seen === (seen = JSON.stringify(l))) return
        sensors.replaceChildren(...l.map(([o, v]) => {
            const name = title(o).replace(/^filament (?=.)/i, '')
            if (o.startsWith('gcode_button')) return pill(name, v.state === 'PRESSED', ['pressed', 'open'])
            const b = h('button.pill' + (v.filament_detected ? '.hit' : '') + (v.enabled ? '' : '.off'), { type: 'button', ariaPressed: String(!!v.enabled), title: `${v.filament_detected ? 'Filament' : 'No filament'}, ${v.enabled ? 'pauses a print when it runs out' : 'ignored'}` }, h('i'), name)
            b.onclick = () => planar.run(`SET_FILAMENT_SENSOR SENSOR=${planar.ui.quote(o.slice(o.indexOf(' ') + 1))} ENABLE=${v.enabled ? 0 : 1}`).catch(planar.ui.fail)
            return b
        }))
    })

    // ---- Dialogs
    async function logs() {
        const { ...all } = await planar.call('server.files.list', { root: 'logs' }), l = Object.values(all).sort((a, b) => b.modified - a.modified)
        dialog('Logs', l.map((f) => h('.rw.log', h('b.ell', f.path), h('small', day(f.modified)), h('span.r.muted', bytes(f.size)), h('a.btn.small.sq', { href: `${planar.url}/server/files/logs/${f.path.split('/').map(encodeURIComponent).join('/')}`, download: f.path.split('/').at(-1), ariaLabel: `Download ${f.path}` }, icon('load')))),
            [button('Start new logs', async () => { await planar.call('server.logs.rollover'); toast('New logs started') }, { icon: 'again', idle: true })], { icon: 'load', width: 560 })
    }
    async function find() {
        const get = (kind) => planar.call('machine.peripherals.' + kind).catch(() => ({})), can = Object.keys((await planar.call('machine.system_info').catch(() => null))?.system_info?.canbus ?? {})
        const [serial, video, ...buses] = await Promise.all([get('serial'), get('video'), ...can.map((i) => planar.call('machine.peripherals.canbus', { interface: i }).then((r) => (r.can_uuids ?? []).map((c) => ({ name: `${i}, ${c.application}`, id: c.uuid })), () => []))])
        const found = [...(serial.serial_devices ?? []).filter((s) => s.device_type !== 'hardware_uart').map((s) => ({ name: s.device_name, id: s.path_by_id ?? s.path_by_hardware ?? s.device_path })), ...buses.flat(), ...(video.v4l2_devices ?? []).map((v) => ({ name: v.camera_name, id: v.path_by_id ?? v.device_path })), ...(video.libcamera_devices ?? []).map((v) => ({ name: v.model, id: v.libcamera_id }))]
        dialog('Boards and cameras', [h('p.muted', 'For the config in git. A CAN board that Klipper uses already does not answer.'), ...found.map((f) => h('.found', h('b', f.name), h('code', f.id))), !found.length && h('p', 'Nothing found.')], [], { icon: 'search', width: 640 })
    }

    // ---- Together. On a phone the cards share the place, behind tabs.
    const hostCard = h('section.card.host.g-host', cpu.e, memory.e, disk.e, heat.e)
    const root = h('.machine', { data: { tab: 'host' } }, bar, tabs('Parts', [{ id: 'host', name: 'Host' }, { id: 'motors', name: 'Motors' }, { id: 'services', name: 'Services' }], (t) => { root.dataset.tab = t }, 'host'),
        h('.main', hostCard, card(null, 'host', boards), motorCard), h('.side', config, serviceCard, powerCard, switches))
    root.querySelector('.main').children[1].classList.add('boardlist')
    el.append(root)

    let started
    async function start() {
        if (planar.state === 'connecting') return
        load()
        planar.call('machine.system_info').then((r) => { state = r.system_info?.service_state ?? {}; drawServices() }).catch(() => {})
        planar.call('machine.proc_stats').then(host).catch(() => {})
        planar.call('server.files.get_directory', { path: 'gcodes' }).then((r) => { const u = r.disk_usage; if (u) disk.set(`${Math.round((u.total - u.free) / 1e9)} / ${Math.round(u.total / 1e9)} GB`, 1 - u.free / u.total) }).catch(() => {})
        if (planar.has('power')) planar.call('machine.device_power.devices').then((r) => { devices = r.devices; drawPower() }).catch(() => {})
        if (!live() || started) return
        started = true
        planar.config().then((c) => {
            for (const [n, v] of Object.entries(c)) if (v?.sensor_type === 'temperature_mcu') { const o = planar.objects.find((x) => x.toLowerCase() === n); warmth[!v.sensor_mcu || v.sensor_mcu === 'mcu' ? 'mcu' : 'mcu ' + v.sensor_mcu] = o }
        }).catch(() => {})
    }
    check.hidden = !planar.has('query_endstops')
    start(); again()
    planar.on('state', (s) => { started = false; start(); if (s === 'ready') again() })
    const timer = setInterval(() => planar.state !== 'connecting' && !document.hidden && load(), 15000)
    planar.onClose(() => clearInterval(timer))
}
