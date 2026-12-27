// Made-up printers, and a browser page that talks to them. Shared by the tests and by look.js.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2' }

// `m.objects` is what it has, `m.state` how Klipper is, `m.asked` every request, `m.answers` replies to other methods.
export function moonraker(objects, answers = {}) {
    const m = { objects: structuredClone(objects), state: 'ready', asked: [], db: null, sockets: [], refuse: false, silent: false, answers, components: ['webcam'] }
    m.connect = (ws) => {
        if (m.refuse) return ws.close()
        m.sockets.push(ws)
        ws.onMessage((text) => {
            const { id, method, params } = JSON.parse(text)
            m.asked.push([method, params])
            if (m.silent) return
            const ok = (result) => ws.send(JSON.stringify({ jsonrpc: '2.0', id, result })), no = (message) => ws.send(JSON.stringify({ jsonrpc: '2.0', id, error: { code: 400, message } }))
            if (method === 'printer.info') return m.state === 'disconnected' ? no('Klippy Host not connected') : ok({ state: m.state, state_message: m.state === 'ready' ? 'Printer is ready' : 'Lost the MCU' })
            if (method === 'server.info') return ok({ components: m.components, ...m.answers[method] })
            if (method === 'printer.objects.list') return m.state === 'disconnected' ? no('Klippy Host not connected') : ok({ objects: Object.keys(m.objects) })
            if (method === 'printer.objects.subscribe' || method === 'printer.objects.query') {
                if (m.state !== 'ready') return no('Klippy Host not connected')
                const status = {}
                // What it does not have comes back as null, field by field, as Klipper does it.
                for (const [o, f] of Object.entries(params.objects)) status[o] = f && !m.objects[o] ? Object.fromEntries(f.map((k) => [k, null])) : Object.fromEntries(Object.entries(m.objects[o] ?? {}).filter(([k]) => !f || f.includes(k)))
                if (method.endsWith('subscribe')) m.subscribed = params.objects
                return ok({ eventtime: 1, status })
            }
            if (method === 'server.database.post_item') { (m.db ??= {})[params.key.split('.').at(-1)] = params.value; return ok({ value: params.value }) }
            if (method === 'server.database.delete_item') { delete m.db?.[params.key.split('.')[1]]; return ok({}) }
            if (method === 'server.database.get_item') { const v = params.key === 'layouts' ? m.db : m.db?.[params.key]; return v ? ok({ value: v }) : no('Key not found') }
            const a = m.answers[method]
            if (a instanceof Error) return no(a.message)
            ok(typeof a === 'function' ? a(params) : a ?? 'ok')
        })
    }
    m.tell = (method, ...params) => m.sockets.at(-1).send(JSON.stringify({ jsonrpc: '2.0', method, params }))
    // A change on the printer. Only what the page subscribed to is sent.
    m.set = (changes) => {
        const sent = {}
        for (const [o, v] of Object.entries(changes)) {
            m.objects[o] = { ...m.objects[o], ...v }
            const f = m.subscribed?.[o]
            if (f !== undefined) sent[o] = Object.fromEntries(Object.entries(v).filter(([k]) => !f || f.includes(k)))
        }
        if (m.sockets.length) m.tell('notify_status_update', sent, 1)
    }
    m.scripts = () => m.asked.filter(([a]) => a === 'printer.gcode.script').map(([, p]) => p.script)
    return m
}

// The six-tool printer, as real Klipper and Moonraker reported it in sim/, in the middle of a print.
export function toolchanger({ printing = true } = {}) {
    const d = JSON.parse(readFileSync(new URL('toolchanger.json', import.meta.url), 'utf8')), s = d.status
    const file = 'dock_brackets_x6_ABS_0.2mm_v12.gcode', heat = (o, temperature, target) => Object.assign(s[o], { temperature, target, power: target ? 0.4 : 0 })
    heat('extruder', 38, 0); heat('extruder1', 41, 0); heat('extruder2', 244.8, 245); heat('extruder3', 150.1, 150); heat('extruder4', 36, 0); heat('extruder5', 35, 0)
    heat('heater_bed', 100, 100)
    s['temperature_sensor chamber'].temperature = 48.2
    s.toolchanger = { ...s.toolchanger, status: 'ready', tool: 'tool T2', tool_number: 2 }
    Object.assign(s.toolhead, { extruder: 'extruder2', homed_axes: 'xyz' })
    Object.assign(s.gcode_move, { gcode_position: [170, 190, 7.2, 0], homing_origin: [0, 0, -0.02, 0], speed_factor: 1 })
    Object.assign(s.motion_report, { live_position: [170, 200, 7.2, 0], live_velocity: 182, live_extruder_velocity: 5.9 })
    Object.assign(s.exclude_object, { excluded_objects: ['PART_2'], current_object: 'PART_4' })
    s['fan_generic T2_partfan'].speed = 0.6
    s['fan_generic nevermore'].speed = 0.8
    s.bed_mesh = { ...s.bed_mesh, profile_name: 'ABS', mesh_min: [20, 20], mesh_max: [330, 330], mesh_matrix: Array.from({ length: 7 }, (_, y) => Array.from({ length: 7 }, (_, x) => 0.06 * Math.sin(x * 0.8) * Math.cos(y * 0.6))) }
    if (printing) {
        Object.assign(s.print_stats, { state: 'printing', filename: file, print_duration: 6840, filament_used: 9000, message: '', info: { total_layer: 120, current_layer: 74 } })
        Object.assign(s.virtual_sdcard, { progress: 0.62, file_position: 806000, is_active: true })
    } else {
        Object.assign(s.print_stats, { state: 'standby', filename: '', print_duration: 0, info: { total_layer: null, current_layer: null } })
        Object.assign(s.motion_report, { live_velocity: 0, live_extruder_velocity: 0 })
        s.exclude_object = { objects: [], excluded_objects: [], current_object: null }
    }
    const curve = (from, to, at) => Array.from({ length: 1200 }, (_, i) => +(to - (to - from) * Math.exp(-Math.max(0, i - at) / 120) + Math.sin(i * 7) * 0.2).toFixed(2))
    const store = { extruder2: { temperatures: curve(38, 245, 300), targets: Array.from({ length: 1200 }, (_, i) => (i < 300 ? 0 : 245)) }, extruder3: { temperatures: curve(245, 150, 500), targets: Array(1200).fill(150) }, heater_bed: { temperatures: curve(100, 100, 0), targets: Array(1200).fill(100) }, 'temperature_sensor chamber': { temperatures: curve(40, 48.2, 0) } }
    const now = Date.now() / 1000
    const G = [['dock_brackets_x6', 11280, 118, ['#4b8df0', '#f0f1f4', '#f0b429'], 'ABS;ASA;PETG', [96, 14, 8]], ['tool_dock', 6480, 46, ['#e5484d'], 'PLA', [46]], ['skirt_panels', 16200, 164, ['#f0f1f4'], 'ABS', [164]], ['a_long_name_that_says_much_about_the_part_and_ends_in_v12', 24000, 212, ['#4b8df0', '#e5484d'], 'ABS;ABS', [150, 62]],
        ...Array.from({ length: 16 }, (_, i) => ['part_' + String(i).padStart(2, '0'), 1800 + i * 700, 12 + i * 9, [['#3fb765', '#f0b429', '#e5484d'][i % 3]], ['PLA', 'PETG', 'ABS'][i % 3], [12 + i * 9]])]
    const files = G.map(([name, estimated_time, filament_weight_total, filament_colors, filament_type, filament_weights], i) => ({ filename: name + '.gcode', size: 4e6 + i * 1e5, modified: now - i * 80000, estimated_time, filament_weight_total, filament_colors, filament_type, filament_weights, filament_total: filament_weight_total * 400, layer_height: 0.2, object_height: 40, first_layer_extr_temp: 215, first_layer_bed_temp: 60, thumbnails: [], print_start_time: null }))
    const month = new Date(new Date().getFullYear(), new Date().getMonth(), 1) / 1000, today = Math.max(1, new Date().getDate())
    const jobs = Array.from({ length: Math.min(40, today * 2) }, (_, i) => { const f = files[i % files.length], status = i % 9 === 4 ? 'cancelled' : 'completed', t = f.estimated_time * (status === 'completed' ? 1 : 0.3), start = Math.min(now - 60, month + (today - 1 - Math.floor(i / 2)) * 86400 + (i % 2 ? 7 : 14) * 3600); return { job_id: String(100 - i), filename: f.filename, status, exists: true, start_time: start, end_time: start + t, print_duration: t, total_duration: t + 400, filament_used: f.filament_total * (status === 'completed' ? 1 : 0.3), metadata: f, auxiliary_data: [] } })
    const queue = { queued_jobs: [1, 1, 2].map((i, k) => ({ filename: files[i].filename, job_id: 'q' + k, time_added: now, time_in_queue: 60 })), queue_state: 'paused' }
    const m = moonraker(s, {
        'server.temperature_store': store, 'server.webcams.list': { webcams: d.webcams }, 'server.files.metadata': (p) => files.find((f) => f.filename === p.filename) ?? { ...d.metadata, estimated_time: 11000 },
        'server.files.get_directory': (p) => (p.path === 'gcodes' ? { dirs: [{ dirname: 'voron_parts', modified: now }, { dirname: '.thumbs', modified: now }], files, disk_usage: { free: 6e10, total: 2.7e11, used: 1 } } : { dirs: [], files: files.slice(5, 7), disk_usage: { free: 6e10 } }),
        'server.history.list': (p) => { const l = jobs.filter((j) => j.start_time >= (p?.since ?? 0)); return { count: l.length, jobs: l } }, 'server.history.totals': { job_totals: { total_print_time: 2.2e6 } }, 'server.job_queue.status': queue, 'printer.gcode.help': d.help,
        'server.gcode_store': { gcode_store: [['SELECT_TOOL T=2', 'command'], ['// Selected tool 2 (tool T2)', 'response'], ['M104 T3 S150', 'command']].map(([message, type], i) => ({ message, type, time: now - 60 + i * 9 })) },
    })
    m.components = d.components
    // What klipper-config adds: Shake&Tune with its results as JSON, and saving without a restart.
    m.answers['printer.gcode.help'] = { ...d.help, ...Object.fromEntries(['AXES_SHAPER_CALIBRATION', 'COMPARE_BELTS_RESPONSES', 'CREATE_VIBRATIONS_PROFILE', 'SAVE_CALIBRATION', 'KEEP_INPUT_SHAPER', 'SET_HEATER_PID', 'PRINT_OPTIONS', 'SAVE_TOOL_PARAMETER'].map((c) => [c, c])) }
    m.files = { 'input_shaper/shaper_20261226_140200_X.json': 'shaper', 'input_shaper/shaper_20261218_101500_X.json': 'shaper', 'belts/belts_20261226_142000.json': 'belts', 'vibrations/vibrations_20261226_150000.json': 'vibrations' }
    m.answers['server.files.list'] = (p) => p?.root === 'gcodes' ? files.map(({ filename: path, modified, size }) => ({ path, modified, size })) : Object.keys(m.files).map((f, i) => ({ path: 'ShakeTune_results/' + f, modified: now - i * 86400 * 3, size: 1 }))
    return m
}

// klipper-config's tool_filament: what is in each tool, and the command that says so.
export function keeps(m, tools) {
    const none = { material: '', color: '', spool_id: null }, before = m.answers['printer.gcode.script']
    m.objects.tool_filament = { tools: tools.map((t) => ({ ...none, ...t })) }
    m.answers['printer.gcode.script'] = (p) => {
        const [, n, rest] = /^SET_TOOL_FILAMENT T=(\d+)(.*)$/.exec(p.script) ?? []
        if (n == null) return typeof before === 'function' ? before(p) : 'ok'
        const v = Object.fromEntries([...rest.matchAll(/(\w+)=("[^"]*"|\S+)/g)].map(([, k, x]) => [k, x.replaceAll('"', '')]))
        const l = structuredClone(m.objects.tool_filament.tools)
        l[n] = { material: v.MATERIAL ?? '', color: v.COLOR ?? '', spool_id: v.SPOOL ? +v.SPOOL : null }
        m.set({ tool_filament: { tools: l } })
        return 'ok'
    }
    return m
}

// Opens the built page `out` in a browser context, with the made-up printers behind it.
export async function visit(browser, out, m, { hash = '', width = 1440, height = 810, two, others, init, context, scheme = 'light', camera } = {}) {
    const ctx = context ?? await browser.newContext({ viewport: { width, height }, colorScheme: scheme, deviceScaleFactor: 1 }), page = await ctx.newPage()
    page.fetched = []
    page.errors = []
    // WebKit reports two things that change nothing: a panel that draws when its size changes, and a module of the print
    // page that was fetched early while another page is open.
    const harmless = /^ResizeObserver loop|preloaded using link preload/
    page.on('pageerror', (e) => harmless.test(e.message) || page.errors.push(e.message))
    page.logs = []
    page.on('console', (e) => ['error', 'warning'].includes(e.type()) && !/Failed to load/.test(e.text()) && !harmless.test(e.text()) && page.logs.push(e.text()))
    if (init) await page.addInitScript(init)
    await page.routeWebSocket('ws://one.test/websocket', m.connect)
    // More printers: { two, three, ... }, each at its own address.
    for (const [n, o] of Object.entries({ ...(two && { two }), ...others })) {
        await page.routeWebSocket(`ws://${n}.test/websocket`, o.connect)
        await page.route(`http://${n}.test/**`, (r) => {
            if (new URL(r.request().url()).pathname === '/printer/emergency_stop') { o.asked.push(['http stop']); return r.fulfill({ json: {} }) }
            return camera && r.request().url().includes('/webcam') ? r.fulfill({ body: camera, contentType: 'image/jpeg' }) : r.fulfill({ status: 404 })
        })
    }
    await page.route('http://one.test/**', (r) => {
        const path = new URL(r.request().url()).pathname, file = join(out, path === '/' ? 'index.html' : path)
        page.fetched.push(path.replace(/^\/assets\/\w+\//, ''))
        if (path === '/printer/emergency_stop') { m.asked.push(['http stop']); return r.fulfill({ body: '{}' }) }
        if (path === '/server/files/upload') { m.asked.push(['upload', r.request().postData()]); return r.fulfill({ json: {} }) }
        // Files that only some hosts have, by their path.
        if (m.web?.[path]) return r.fulfill({ json: m.web[path] })
        const code = m.gcode?.[decodeURIComponent(path.replace('/server/files/gcodes/', ''))]
        if (code) return r.fulfill({ body: code, contentType: 'text/plain' })
        const st = m.files?.[path.replace('/server/files/config/ShakeTune_results/', '')]
        if (st) return r.fulfill({ body: readFileSync(new URL(`shaketune/${st}.json`, import.meta.url)), contentType: 'application/json' })
        if (path === '/webcam/') return camera ? r.fulfill({ body: camera, contentType: 'image/jpeg' }) : r.fulfill({ status: 502 })
        return existsSync(file) ? r.fulfill({ body: readFileSync(file), contentType: TYPE[file.split('.').pop()] }) : r.fulfill({ status: 404 })
    })
    await page.goto('http://one.test/' + hash)
    return page
}
// A limit for a hang, not for speed: WebKit on a CI machine can take ten seconds for a page.
export const text = (page, sel, want) => page.waitForFunction(([s, w]) => document.querySelector(s)?.textContent.includes(w), [sel, want], { timeout: 20000 })

// A printer whose Machine page has something to say: boards, drivers, services, warnings, values on their way to git.
export function busyMachine(options) {
    const m = toolchanger(options), o = m.objects, now = Date.now() / 1000
    const stats = (avg) => ({ mcu_task_avg: avg, mcu_task_stddev: avg / 4, bytes_retransmit: 9, bytes_write: 1e6 })
    Object.assign(o, { mcu: { mcu_version: 'v0.13.0-480-g6e8d4e5', last_stats: stats(5e-4) }, live_calibration: { problems: ['The height of [probe] was measured with another probe, nozzle or frame size. Calibrate it again, or run CONFIRM_CALIBRATION if it is still right.'], restart_needed: { input_shaper: ['shaper_freq_x'] } } })
    for (let i = 0; i < 6; i++) { o[`mcu et${i}`] = { mcu_version: 'v0.13.0-480-g6e8d4e5', last_stats: stats(8e-5 * (i + 1)) }; o[`temperature_sensor et${i}_board`] = { temperature: 36 + i * 3 }; o.configfile.settings[`temperature_sensor et${i}_board`] = { sensor_type: 'temperature_mcu', sensor_mcu: `et${i}` } }
    for (const [n, t] of [['x', 58], ['y', 57], ['z', 46]]) o[`tmc5160 stepper_${n}`] = { run_current: 1.2, temperature: t, drv_status: n === 'x' ? { otpw: 1 } : null }
    o.configfile.warnings = [{ type: 'deprecated_option', message: "Option 'max_accel_to_decel' in section 'printer' is deprecated.", section: 'printer', option: 'max_accel_to_decel' }]
    o.configfile.save_config_pending_items = { probe: { z_offset: '1.234' }, 'bed_mesh abs': { points: '0.1, 0.2, 0.3, 0.4, 0.5, 0.6' } }
    const a = m.answers
    a['printer.gcode.help'] = { ...a['printer.gcode.help'], CONFIRM_CALIBRATION: '', TAKE_CALIBRATION: '' }
    a['server.info'] = { components: m.components, warnings: ['An <b>odd</b><br/>thing <img src=x onerror=alert(1)>'], failed_components: ['mqtt'] }
    a['server.announcements.list'] = { entries: [{ entry_id: 'k/1', title: 'Klipper news', description: 'Something changed', url: 'https://example.com/1', dismissed: false }] }
    a['server.announcements.dismiss'] = (p) => { a['server.announcements.list'].entries = []; return { entry_id: p.entry_id } }
    a['machine.system_info'] = { system_info: { canbus: { can0: {} }, service_state: { klipper: { active_state: 'active' }, moonraker: { active_state: 'active' }, webcam: { active_state: 'failed' }, spoolman: { active_state: 'active' } } } }
    a['machine.proc_stats'] = { system_cpu_usage: { cpu: 23.4 }, system_memory: { total: 8.1e6, used: 1.1e6 }, cpu_temp: 52.1, throttled_state: null }
    a['machine.device_power.devices'] = { devices: [{ device: 'printer', status: 'on', locked_while_printing: true }, { device: 'chamber_light', status: 'off', locked_while_printing: false }] }
    a['machine.device_power.post_device'] = (p) => ({ [p.device]: p.action })
    a['printer.query_endstops.status'] = { stepper_x: 'open', stepper_y: 'open', stepper_z: 'TRIGGERED' }
    a['machine.peripherals.canbus'] = { can_uuids: [{ uuid: '11aa22bb33cc', application: 'Klipper' }] }
    a['machine.peripherals.serial'] = { serial_devices: [{ device_type: 'usb', device_name: 'ttyACM0', path_by_id: '/dev/serial/by-id/usb-Klipper_stm32f446xx_330029000B51303432303035-if00' }] }
    a['server.files.list'] = () => [{ path: 'klippy.log', modified: now, size: 8.6e6 }, { path: 'moonraker.log', modified: now - 90000, size: 2e6 }]
    m.web = {
        '/server/files/config/calibration/status.json': { version: 1, printer: 'v2-4', saves: [{ time: now - 60, commit: null, text: ['probe z_offset: 1.0 to 1.1'] }, { time: now - 90000, commit: '3f2a1c9d11', text: ['bed mesh abs saved'] }], error: null, next_try: now + 600, incoming: ['extruder pid_kp: 24.1 to 25.0'] },
        '/calibration/connection.json': { version: 1, printer: 'v2-4', host: 'loam', repo: 'someone/printers', branch: 'main', file: 'printers/v2-4/calibration.cfg', key: { title: 'loam (calibration)', public: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIMadeUpKeyForTheTestsOnlyNothingReal0000000000 loam', fingerprint: 'SHA256:madeUpFingerprintForTheTests' }, state: 'not_added', message: 'Permission denied (publickey).', checked: now - 300.5 },
    }
    return m
}

// A printer without a toolchanger or a print, to stand next to the others.
export function small({ state = 'standby', cameras = true } = {}) {
    const m = toolchanger({ printing: false }), o = m.objects
    for (const n of Object.keys(o)) if (/^tool |toolchanger|T\d|^extruder\d|chamber/.test(n)) delete o[n]
    Object.assign(o.toolhead, { extruder: 'extruder' }); Object.assign(o.extruder, { temperature: 24, target: 0 }); Object.assign(o.heater_bed, { temperature: 23, target: 0 })
    if (!cameras) m.answers['server.webcams.list'] = { webcams: [] }
    if (state === 'paused') {
        Object.assign(o.print_stats, { state, filename: 'cable_duct_long.gcode', print_duration: 5400, total_duration: 5600, info: { total_layer: 132, current_layer: 41 } }); Object.assign(o.virtual_sdcard, { progress: 0.31, file_position: 400000 })
        Object.assign(o.extruder, { temperature: 210, target: 210 }); Object.assign(o.heater_bed, { temperature: 60, target: 60 }); o['filament_switch_sensor runout'] = { enabled: true, filament_detected: false }
    }
    m.answers['server.job_queue.status'] = { queued_jobs: [], queue_state: 'paused' }
    return m
}

// The same kind of printer with a filament unit: 'mmu' for Happy Hare with two units, 'AFC' for one with four lanes.
export function lanes(kind, { printing = true } = {}) {
    const m = small(), o = m.objects
    if (printing) { Object.assign(o.print_stats, { state: 'printing', filename: 'dock.gcode', print_duration: 5400, info: { total_layer: 132, current_layer: 41 } }); Object.assign(o.virtual_sdcard, { progress: 0.31, file_position: 400000 }) }
    if (kind === 'mmu') {
        const n = 8
        o.mmu = { enabled: true, num_gates: n, print_state: 'printing', is_paused: false, reason_for_pause: '', pause_hint: '', unit: 0, tool: 2, gate: 2, filament: 'Loaded', filament_pos: 10, bowden_progress: -1, action: 'Idle', num_toolchanges: 43, slicer_tool_map: { total_toolchanges: 118 },
            ttg_map: [...Array(n).keys()], endless_spool_enabled: 1, endless_spool_groups: [0, 1, 2, 0, 4, 5, 6, 7], sensors: { mmu_shared_exit: true, toolhead: true, extruder: true, mmu_entry_0: true },
            gate_status: [1, 1, 2, 1, 0, -1, 1, 1], gate_material: ['PLA', 'PETG', 'PLA', 'PLA', '', '', 'ABS', 'TPU'], gate_color: ['4b8df0ff', 'f0b429', 'e5484d', 'f0f1f4', '', '', '222222', 'orange'], gate_color_rgb: [...Array(7).fill([0, 0, 0]), [1, 0.65, 0]],
            gate_spool_id: [3, 4, 5, 6, -1, -1, -1, -1], gate_remaining_weight: [820, 120, 455, 1000, 0, 0, 640, 700], gate_initial_weight: [1000, 1000, 1000, 1000, 0, 0, 1000, 1000], drying_state: [], drying: [null, null] }
        o.mmu_machine = { num_units: 2, unit_0: { name: 'box_a', display_name: 'Box A', num_gates: 4, first_gate: 0, has_bypass: true, environment_sensor: 'temperature_sensor box_a', filament_heater: 'heater_generic box_a' }, unit_1: { name: 'box_b', display_name: 'Box B', num_gates: 4, first_gate: 4, has_bypass: false } }
        o['temperature_sensor box_a'] = { temperature: 31.4, humidity: 18.2 }
    } else {
        o.AFC = { current_load: 'lane2', current_lane: null, next_lane: null, current_state: 'Idle', current_toolchange: 43, number_of_toolchanges: 118, error_state: false, bypass_state: false, units: ['Box_Turtle Turtle_1'], lanes: ['lane1', 'lane2', 'lane3', 'lane4'], maps: ['T0', 'T1', 'T2', 'T3'], extruders: ['extruder'], hubs: ['Turtle_1'], message: { message: '', type: '' }, multiple_tool_mapping: false }
        for (const [i, [material, color, weight]] of [['PLA', '#4b8df0', 820], ['PLA', '#e5484d', 455], ['PETG', '#f0b429', 120], ['', '', 0]].entries())
            o[`AFC_stepper lane${i + 1}`] = { name: `lane${i + 1}`, unit: 'Turtle_1', hub: 'Turtle_1', extruder: 'extruder', map: `T${i}`, load: i < 3, prep: i < 3, tool_loaded: i === 1, material, color, weight, initial_weight: 1000, spool_id: null, runout_lane: i === 0 ? 'lane2' : null, status: 'Loaded' }
        o['AFC_hub Turtle_1'] = { state: true, lanes: [] }
        o['AFC_extruder extruder'] = { tool_start_status: true, tool_end_status: true, lane_loaded: 'lane2' }
    }
    o.spoolman = {}
    m.components = [...m.components, 'spoolman']
    m.answers['server.spoolman.proxy'] = () => ({ response: [[3, 'Ocean', 'PLA', '4b8df0', 820], [5, 'Fire', 'PLA', 'e5484d', 455], [9, 'Night', 'PETG', '222222', 990]].map(([id, name, material, color_hex, remaining_weight]) => ({ id, remaining_weight, initial_weight: 1000, filament: { name, material, color_hex, vendor: { name: 'Maker' } } })), error: null })
    return m
}

// A tool changer after a power cut in the middle of a print. klipper-config's commands answer as they would.
export function interrupted() {
    const m = toolchanger({ printing: false }), o = m.objects, now = Date.now() / 1000
    const heaters = { extruder: 0, extruder1: 0, extruder2: 245, heater_bed: 100 }, file = 'voron/dock_brackets_x6_ABS.gcode'
    o.print_progress = { interrupted: { version: 1, state: 'printing', file, file_size: 1300000, position: 806000, layer: 74, total_layer: 120, tool: 2, extruder: 'extruder2', heaters, time: now - 900 }, continue: null }
    o.heater_bed.temperature = 71; o.heater_bed.target = 0; o.extruder2.temperature = 38; o.extruder2.target = 0
    Object.assign(o.toolhead, { axis_minimum: [0, 0, 0, 0], axis_maximum: [350, 350, 330, 0], homed_axes: '' })
    m.answers['printer.gcode.help'] = { ...m.answers['printer.gcode.help'], CONTINUE_AT: '', CONTINUE_PLACE: '', CONTINUE_PRINT: '' }
    m.answers['printer.gcode.script'] = ({ script }) => {
        const n = /LAYER=(\d+)/.exec(script), pp = (v) => setTimeout(() => m.set({ print_progress: v }), 30)
        if (script.startsWith('CONTINUE_AT')) { m.set({ print_progress: { continue: { state: 'reading' } } }); pp({ continue: m.broken ? { state: 'error', message: 'The file has changed' } : { state: 'ready', layer: n ? +n[1] : 74, total_layer: 120, position: 806000, placed: false, touch: [140, 210, 14.8], start: [150, 212, 14.8], tool: 2, extruder: 'extruder2', heaters, fans: { 'fan_generic T2_partfan': 0.6 }, mesh: 'ABS', file } }) }
        if (/SET_HEATER/.test(script)) m.set({ heater_bed: { target: 100 }, extruder2: { target: 150 } })
        if (script.startsWith('CONTINUE_PLACE')) m.set({ motion_report: { live_position: [140, 210, 24.8, 0] }, gcode_move: { gcode_position: [140, 210, 24.8, 0] }, print_progress: { continue: { ...m.objects.print_progress.continue, placed: true, holding: { tool: 1, extruder: 'extruder1' } } } })
        if (/CONTINUE_PRINT|CLEAR_INT/.test(script)) pp({ interrupted: null })
        return 'ok'
    }
    return m
}

// A box of `layers` layers with walls and infill, in OrcaSlicer's words. Two tools, the second one from halfway.
export function box(layers = 40) {
    const out = ['; generated by OrcaSlicer', 'M83', 'G90', 'T0', 'G1 X5 Y5 Z5 F9000', 'G1 E5 F300']
    for (let i = 0; i < layers; i++) {
        out.push(';LAYER_CHANGE', `;Z:${(0.2 * (i + 1)).toFixed(1)}`, `SET_PRINT_STATS_INFO CURRENT_LAYER=${i + 1}`)
        if (i === layers / 2) out.push('T1')
        out.push(`G1 Z${(0.2 * (i + 1)).toFixed(1)} F600`, 'G1 X100 Y100 F18000', ';TYPE:Outer wall', 'G1 X160 Y100 E2 F7200', 'G1 X160 Y130 E1', 'G3 X150 Y140 I-10 J0 E.6', 'G1 X100 Y140 E1.7', 'G1 X100 Y100 E1.4', ';TYPE:Sparse infill', 'G1 F15000')
        for (let y = 104; y < 138; y += 4) out.push(`G1 X102 Y${y} F18000`, `G1 X156 Y${y} E1.5 F15000`)
    }
    return out.join('\n') + '\n;LAYER_CHANGE\nG1 Z60\nM104 S0\n'
}
