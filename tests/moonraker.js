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
            if (method === 'server.info') return ok({ components: m.components })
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
        'server.history.list': { count: jobs.length, jobs }, 'server.history.totals': { job_totals: { total_print_time: 2.2e6 } }, 'server.job_queue.status': queue, 'printer.gcode.help': d.help,
        'server.gcode_store': { gcode_store: [['SELECT_TOOL T=2', 'command'], ['// Selected tool 2 (tool T2)', 'response'], ['M104 T3 S150', 'command']].map(([message, type], i) => ({ message, type, time: now - 60 + i * 9 })) },
    })
    m.components = d.components
    // What klipper-config adds: Shake&Tune with its results as JSON, and saving without a restart.
    m.answers['printer.gcode.help'] = { ...d.help, ...Object.fromEntries(['AXES_SHAPER_CALIBRATION', 'COMPARE_BELTS_RESPONSES', 'CREATE_VIBRATIONS_PROFILE', 'SAVE_CALIBRATION', 'KEEP_INPUT_SHAPER', 'SET_HEATER_PID', 'PRINT_OPTIONS', 'SAVE_TOOL_PARAMETER'].map((c) => [c, c])) }
    m.files = { 'input_shaper/shaper_20261226_140200_X.json': 'shaper', 'input_shaper/shaper_20261218_101500_X.json': 'shaper', 'belts/belts_20261226_142000.json': 'belts', 'vibrations/vibrations_20261226_150000.json': 'vibrations' }
    m.answers['server.files.list'] = () => Object.keys(m.files).map((f, i) => ({ path: 'ShakeTune_results/' + f, modified: now - i * 86400 * 3, size: 1 }))
    return m
}

// Opens the built page `out` in a browser context, with the made-up printers behind it.
export async function visit(browser, out, m, { hash = '', width = 1440, height = 810, two, init, context, scheme = 'light', camera } = {}) {
    const ctx = context ?? await browser.newContext({ viewport: { width, height }, colorScheme: scheme, deviceScaleFactor: 1 }), page = await ctx.newPage()
    page.fetched = []
    page.errors = []
    page.on('pageerror', (e) => page.errors.push(e.message))
    page.logs = []
    page.on('console', (e) => ['error', 'warning'].includes(e.type()) && !/Failed to load/.test(e.text()) && page.logs.push(e.text()))
    if (init) await page.addInitScript(init)
    await page.routeWebSocket('ws://one.test/websocket', m.connect)
    if (two) await page.routeWebSocket('ws://two.test/websocket', two.connect)
    await page.route('http://one.test/**', (r) => {
        const path = new URL(r.request().url()).pathname, file = join(out, path === '/' ? 'index.html' : path)
        page.fetched.push(path.replace(/^\/assets\/\w+\//, ''))
        if (path === '/printer/emergency_stop') { m.asked.push(['http stop']); return r.fulfill({ body: '{}' }) }
        const st = m.files?.[path.replace('/server/files/config/ShakeTune_results/', '')]
        if (st) return r.fulfill({ body: readFileSync(new URL(`shaketune/${st}.json`, import.meta.url)), contentType: 'application/json' })
        if (path === '/webcam/') return camera ? r.fulfill({ body: camera, contentType: 'image/jpeg' }) : r.fulfill({ status: 502 })
        return existsSync(file) ? r.fulfill({ body: readFileSync(file), contentType: TYPE[file.split('.').pop()] }) : r.fulfill({ status: 404 })
    })
    await page.goto('http://one.test/' + hash)
    return page
}
export const text = (page, sel, want) => page.waitForFunction(([s, w]) => document.querySelector(s)?.textContent.includes(w), [sel, want], { timeout: 5000 })
