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
            if (method === 'server.database.post_item') { (m.db ??= {})[params.key.split('.')[1]] = params.value; return ok({ value: params.value }) }
            if (method === 'server.database.delete_item') { delete m.db?.[params.key.split('.')[1]]; return ok({}) }
            if (method === 'server.database.get_item') return m.db ? ok({ value: m.db }) : no('Key not found')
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
    const m = moonraker(s, {
        'server.temperature_store': store, 'server.webcams.list': { webcams: d.webcams }, 'server.files.metadata': { ...d.metadata, estimated_time: 11000 }, 'printer.gcode.help': d.help,
        'server.gcode_store': { gcode_store: [['SELECT_TOOL T=2', 'command'], ['// Selected tool 2 (tool T2)', 'response'], ['M104 T3 S150', 'command']].map(([message, type], i) => ({ message, type, time: now - 60 + i * 9 })) },
    })
    m.components = d.components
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
        if (path === '/webcam/') return camera ? r.fulfill({ body: camera, contentType: 'image/jpeg' }) : r.fulfill({ status: 502 })
        return existsSync(file) ? r.fulfill({ body: readFileSync(file), contentType: TYPE[file.split('.').pop()] }) : r.fulfill({ status: 404 })
    })
    await page.goto('http://one.test/' + hash)
    return page
}
export const text = (page, sel, want) => page.waitForFunction(([s, w]) => document.querySelector(s)?.textContent.includes(w), [sel, want], { timeout: 5000 })
