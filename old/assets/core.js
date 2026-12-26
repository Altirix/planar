// The connection to Moonraker, what is known about the printer, and the few helpers every page uses.

export const config = JSON.parse(document.getElementById('config').textContent)

// Klipper's objects, as Moonraker reports them: P.toolhead, P['fan_generic nevermore'], ...
export let P = {}
// Everything else.
export const S = {
    connected: false,
    klippy: 'startup', // ready, startup, shutdown, error, disconnected
    message: '',
    hostname: location.hostname,
    objects: [],
    components: [],
    warnings: [],
    settings: null, // the parsed printer.cfg, null until it is here. It is big, so it comes after the first paint.
    commands: {}, // G-code commands with their help, also late
    console: [],
}

// ---- Events

const listeners = new Map()

// Calls fn for each event of this name until the scope ends. A page gets a scope, and leaving the page ends it.
export function on(name, fn, scope) {
    if (!listeners.has(name)) listeners.set(name, new Set())
    listeners.get(name).add(fn)
    scope?.signal.addEventListener('abort', () => listeners.get(name).delete(fn))
}

export const emit = (name, data) => listeners.get(name)?.forEach((fn) => {
    // One broken panel must not stop the others.
    try { fn(data) } catch (e) { console.error(e) }
})

let changed = new Set()

// Runs fn now, and again when one of these objects changed, at most once per frame. A key that ends in a space stands
// for every object that starts with it.
export function watch(keys, fn, scope) {
    const hit = (o) => keys.some((k) => (k.endsWith(' ') ? o.startsWith(k) : o === k))
    fn()
    on('frame', (set) => { for (const o of set) if (hit(o)) return fn() }, scope)
}

function markChanged(names) {
    if (!changed.size) requestAnimationFrame(() => {
        const set = changed
        changed = new Set()
        emit('frame', set)
    })
    names.forEach((n) => changed.add(n))
}

function merge(status) {
    for (const [o, v] of Object.entries(status)) P[o] = { ...P[o], ...v }
    markChanged(Object.keys(status))
}

// ---- Moonraker's JSON-RPC over a WebSocket

let socket
let nextId = 1
let waits = new Map()
let retry = 500
let lastMessage = 0

export function call(method, params = {}) {
    return new Promise((resolve, reject) => {
        if (socket?.readyState !== 1) return reject(new Error('Not connected to the printer'))
        waits.set(nextId, { resolve, reject })
        socket.send(JSON.stringify({ jsonrpc: '2.0', method, params, id: nextId++ }))
    })
}

const rpcError = (e) => {
    // Klipper's errors arrive as a dict in a string.
    const text = String(e.message ?? e)
    return new Error(text.match(/['"]message['"]: (['"])(.*?)\1[,}]/s)?.[2].replace(/\\n/g, '\n') ?? text)
}

function receive({ data }) {
    lastMessage = Date.now()
    const m = JSON.parse(data)
    if (m.id != null) {
        const w = waits.get(m.id)
        waits.delete(m.id)
        if (m.error) w?.reject(rpcError(m.error))
        else w?.resolve(m.result)
        return
    }
    const [data0] = m.params ?? []
    switch (m.method) {
        case 'notify_status_update': return merge(data0)
        case 'notify_gcode_response': return logLine(data0, 'response')
        case 'notify_klippy_ready': return loadPrinter().catch(fail)
        case 'notify_klippy_shutdown': return setKlippy('shutdown', P.webhooks?.state_message)
        case 'notify_klippy_disconnected': return setKlippy('disconnected', '')
        default: emit(m.method, data0)
    }
}

function setKlippy(state, message = '') {
    S.klippy = state
    S.message = message ?? ''
    emit('klippy')
}

function connect(ready) {
    socket = ready ?? new WebSocket(location.origin.replace(/^http/, 'ws') + '/websocket')
    const mine = socket
    socket.onmessage = receive
    socket.onclose = () => {
        if (mine !== socket) return
        S.connected = false
        for (const w of waits.values()) w.reject(new Error('The connection was lost'))
        waits = new Map()
        emit('klippy')
        setTimeout(connect, retry)
        retry = Math.min(retry * 2, 5000)
    }
    const opened = () => {
        S.connected = true
        retry = 500
        loadPrinter().catch(fail)
        emit('connected')
    }
    if (socket.readyState === 1) opened()
    else if (socket.readyState > 1) socket.onclose()
    else socket.onopen = opened
}

export function start() {
    connect(window.earlySocket)
    // A phone that slept can hold a dead socket without knowing it.
    document.addEventListener('visibilitychange', () => {
        if (document.hidden || !S.connected || Date.now() - lastMessage < 4000) return
        const asked = Date.now()
        call('server.info').catch(() => {})
        setTimeout(() => lastMessage < asked && S.connected && reconnect(), 2000)
    })
}

function reconnect() {
    const old = socket
    old.onclose()
    old.close()
}

// What to subscribe to. Everything, except what is big or changes for no reader. The pages that need those ask.
function subscription(objects) {
    const wanted = {}
    for (const o of objects) {
        const kind = o.split(' ')[0]
        if (kind === 'configfile') wanted[o] = ['save_config_pending', 'save_config_pending_items', 'warnings']
        else if (kind === 'gcode_macro') {
            if (/^gcode_macro T\d+$/i.test(o)) wanted[o] = ['active', 'color']
        } else if (kind === 'bed_mesh') wanted[o] = ['profile_name']
        else if (!/^(gcode|mcu|system_stats|query_endstops|tmc\w+|gcode_button|gcode_shell_command|respond)$/.test(kind)) wanted[o] = null
    }
    return wanted
}

let loading

async function loadPrinter() {
    const mine = loading = {}
    const [info, server] = await Promise.all([call('printer.info').catch(() => null), call('server.info')])
    if (mine !== loading) return
    S.components = server.components
    S.warnings = [...server.failed_components.map((c) => `Moonraker could not load ${c}`), ...server.warnings]
    if (info) S.hostname = info.hostname
    if (info?.state !== 'ready') {
        setKlippy(info ? info.state : 'disconnected', info?.state_message)
        // Moonraker announces "ready", but not a new error text while Klipper starts.
        setTimeout(() => mine === loading && S.connected && S.klippy !== 'ready' && loadPrinter().catch(fail), 3000)
        return
    }
    const { objects } = await call('printer.objects.list')
    const { status } = await call('printer.objects.subscribe', { objects: subscription(objects) })
    if (mine !== loading) return
    P = {}
    S.objects = objects
    for (const [o, v] of Object.entries(status)) P[o] = v
    S.klippy = 'ready'
    S.message = ''
    emit('klippy')
    emit('printer')
    // After the panels are drawn: macro parameters, the temperature history and the like need these.
    requestAnimationFrame(() => setTimeout(async () => {
        const [cfg, help] = await Promise.all([
            call('printer.objects.query', { objects: { configfile: ['settings'] } }),
            call('printer.gcode.help'),
        ])
        if (mine !== loading) return
        S.settings = cfg.status.configfile.settings
        S.commands = help
        emit('settings')
    }))
}

// The parsed section of an object. Klipper lowercases the names there.
export const setting = (object) => S.settings?.[object.toLowerCase()] ?? {}
export const hasMacro = (name) => S.objects.some((o) => o.toLowerCase() === 'gcode_macro ' + name.toLowerCase())
export const busy = () => ['printing', 'paused'].includes(P.print_stats?.state)

// ---- G-code

export function logLine(text, type, time = Date.now() / 1000) {
    const line = { text, type, time }
    S.console.push(line)
    if (S.console.length > 2000) S.console.splice(0, 500)
    emit('console', line)
    if (type === 'response' && text.startsWith('!!')) toast(text.slice(2).trim(), 'error')
}

export const gcode = (script) => {
    logLine(script, 'command')
    return call('printer.gcode.script', { script })
}

// A value inside a G-code parameter.
export const quote = (v) => (/[\s"';#*]/.test(v) ? `"${String(v).replace(/["\n]/g, '')}"` : v)

// ---- Elements

// h('button.danger', { onclick }, 'Stop'). Classes go in the tag. Null and false children are left out.
export function h(tag, props, ...kids) {
    const [name, ...classes] = tag.split('.')
    const e = document.createElement(name || 'div')
    if (classes.length) e.className = classes.join(' ')
    if (props && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) kids.unshift(props)
    else for (const [k, v] of Object.entries(props ?? {})) {
        if (v == null) continue
        if (k === 'style') e.style.cssText = v
        else if (k in e && k !== 'list' && k !== 'form') e[k] = v
        else if (v !== false) e.setAttribute(k, v === true ? '' : v)
    }
    e.append(...kids.flat(Infinity).filter((k) => k != null && k !== false))
    return e
}

// A button that stays pressed until its work is done, and shows what went wrong.
export function button(label, action, props = {}) {
    const { kind = '', ...rest } = props
    const b = h('button' + (kind && '.' + kind), { type: 'button', ...rest }, label)
    b.onclick = async (event) => {
        if (b.hasAttribute('aria-busy')) return
        b.setAttribute('aria-busy', 'true')
        try { await action(event) } catch (e) { fail(e) }
        b.removeAttribute('aria-busy')
    }
    return b
}

// Sets a text only if it differs, so an idle page costs no layout.
export const put = (e, text) => { if (e.textContent !== String(text)) e.textContent = text }

// A panel that can be folded, and stays that way on this device.
export function panel(title, props, ...kids) {
    const key = 'panel.' + title
    const p = h('details.panel', { open: saved(key, true), ...props }, h('summary', h('h2', title)), h('.body', ...kids))
    p.addEventListener('toggle', () => save(key, p.open))
    return p
}

// A number with a unit that is sent when it was changed, and follows the printer when nobody types in it.
export function number(label, { unit = '', step = 1, min, max, send }) {
    const input = h('input', { type: 'number', step: 'any', min, max, inputMode: 'decimal' })
    const commit = async (v) => {
        if (min != null) v = Math.max(min, v)
        if (max != null) v = Math.min(max, v)
        v = +v.toFixed(4)
        input.value = v
        try { await send(v) } catch (e) { fail(e) }
    }
    input.onchange = () => input.value !== '' && commit(+input.value)
    input.onkeydown = (e) => { if (e.key === 'Enter') input.blur() }
    const nudge = (d) => h('button.quiet', { type: 'button', ariaLabel: `${label} ${d > 0 ? 'up' : 'down'}`, onclick: () => commit(+input.value + d * step) }, d > 0 ? '+' : '−')
    const e = h('label.number', h('span', label), h('.field', nudge(-1), input, h('span.unit', unit), nudge(1)))
    e.set = (v) => { if (document.activeElement !== input && v != null) input.value = +(+v).toFixed(4) }
    return e
}

// ---- Messages and questions

let lastToast = ''

export function toast(text, type = 'info') {
    if (text === lastToast) return
    lastToast = text
    setTimeout(() => (lastToast = ''), 1500)
    const t = h('.toast.' + type, h('p', text), h('button.quiet', { ariaLabel: 'Dismiss', onclick: () => t.remove() }, '×'))
    document.getElementById('toasts').append(t)
    setTimeout(() => t.remove(), type === 'error' ? 12000 : 4000)
}

export const fail = (e) => {
    console.warn(e)
    toast(e.message ?? String(e), 'error')
}

export function dialog(title, body, buttons = [], props = {}) {
    const d = h('dialog', props, h('form', { method: 'dialog' }, h('h2', title), h('.dialog-body', body), h('.row.end', ...buttons)))
    d.addEventListener('close', () => d.remove())
    document.body.append(d)
    d.showModal()
    return d
}

// Resolves to the form's values, or to null when it was closed.
export function ask(title, { text, fields = [], ok = 'OK', danger = false, body } = {}) {
    return new Promise((resolve) => {
        const inputs = fields.map((f) => f.options
            ? h('select', { name: f.name }, f.options.map(([v, t]) => h('option', { value: v, selected: v === f.value }, t)))
            : h('input', { name: f.name, type: f.type ?? 'text', value: f.value ?? '', placeholder: f.placeholder ?? '', step: 'any', required: f.required ?? false, autocomplete: 'off' }))
        const d = dialog(title, [
            text && h('p', text), body,
            ...inputs.map((i, n) => h('label.stack', h('span', fields[n].label ?? fields[n].name), i)),
        ], [
            h('button.quiet', { type: 'submit', value: '', formNoValidate: true }, 'Back'),
            h('button.' + (danger ? 'danger' : 'primary'), { type: 'submit', value: 'ok' }, ok),
        ])
        if (inputs[0]) inputs[0].select?.()
        // Enter submits with the first submit button, which is Back.
        d.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return
            e.preventDefault()
            d.querySelector('button[value=ok]').click()
        })
        d.addEventListener('close', () => resolve(d.returnValue === 'ok' ? Object.fromEntries(inputs.map((i) => [i.name, i.value])) : null))
    })
}

// ---- Settings of this device only. What belongs to the printer is in git.

export function saved(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}
export const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* private window */ } }

// ---- Words and numbers

export const title = (object) => {
    const name = object.replace(/^(gcode_macro|heater_generic|temperature_\w+|fan_generic|heater_fan|controller_fan|output_pin|filament_\w+_sensor|neopixel|dotstar|led|servo) /, '').replace(/_/g, ' ').trim()
    return name[0].toUpperCase() + name.slice(1)
}
export function duration(s) {
    if (s == null || !isFinite(s)) return '–'
    s = Math.max(0, Math.round(s))
    const [d, hr, m] = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60]
    if (d) return `${d} d ${hr} h`
    return hr ? `${hr} h ${m} min` : m ? `${m} min` : `${s} s`
}
export const bytes = (b) => (b < 1000 ? b + ' B' : b < 1e6 ? (b / 1e3).toFixed(0) + ' kB' : b < 1e9 ? (b / 1e6).toFixed(1) + ' MB' : (b / 1e9).toFixed(1) + ' GB')
export const when = (t) => new Date(t * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
export const clock = (t) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
export const metres = (mm) => (mm >= 1000 ? (mm / 1000).toFixed(1) + ' m' : Math.round(mm || 0) + ' mm')
export const fileUrl = (path) => '/server/files/' + path.split('/').map(encodeURIComponent).join('/')
export const thumbnail = (file, meta, size = 300) => {
    const best = [...(meta?.thumbnails ?? [])].sort((a, b) => Math.abs(a.width - size) - Math.abs(b.width - size))[0]
    return best && fileUrl('gcodes/' + [...file.split('/').slice(0, -1), best.relative_path].join('/')) + '?t=' + Math.round(meta.modified ?? 0)
}
