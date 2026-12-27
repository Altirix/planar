// The connection to one printer: Moonraker's JSON-RPC over a WebSocket, and one subscription for what all modules need.

// Modules ask for objects by name. "heater_generic *" stands for every object of that kind.
export const matches = (pattern, name) => pattern === name || (pattern.endsWith(' *') && name.startsWith(pattern.slice(0, -1)))

// Klipper's errors arrive as a dict in a string.
export function errorText(message) {
    const text = String(message)
    return text.match(/['"]message['"]: (['"])(.*?)\1[,}]/s)?.[2].replace(/\\n/g, '\n') ?? text
}

/** @param {string} url @param {{ socket?: WebSocket, storage?: Storage }} [options] */
export function createLink(url, { socket: early, storage = globalThis.localStorage } = {}) {
    const key = 'planar.objects.' + url
    const watchers = new Set()
    const listeners = new Map()
    const waits = new Map()
    let socket, id = 1, delay = 500, heard = 0, sent = null, round = 0, planned = false, timer, prune, closed = false
    let changed = null

    const link = {
        url,
        state: 'connecting', // connecting, ready, startup, shutdown, error, disconnected
        message: '',
        // What the last visit found, so that the page need not wait for the list. The real list follows and wins.
        objects: remembered(key) ?? [],
        components: [],
        status: {},
        call, run, watch, on, start, close, config, commands, hold,
        // Paused counts too: the print is still on the bed.
        get printing() { return ['printing', 'paused'].includes(link.status.print_stats?.state) },
        // And this is only while it moves. In a pause, filament can be changed and the head moved out of the way.
        get running() { return link.status.print_stats?.state === 'printing' },
        has: (name) => link.objects.some((o) => matches(name, o)) || link.components.includes(name),
        stop,
    }

    // What the page read last time. Asked for at once, while the modules are still on their way.
    let guess = remembered(key + '.read')

    function remembered(k) {
        try { return JSON.parse(storage?.getItem(k)) } catch { return null }
    }
    function remember(k, value) {
        try { storage?.setItem(k, JSON.stringify(value)) } catch { /* private window */ }
    }

    // ---- Events: state, objects, and every notification of Moonraker by its own name

    function on(name, fn, signal) {
        if (signal?.aborted) return
        if (!listeners.has(name)) listeners.set(name, new Set())
        listeners.get(name).add(fn)
        signal?.addEventListener('abort', () => listeners.get(name).delete(fn), { once: true })
    }
    function emit(name, data) {
        for (const fn of [...listeners.get(name) ?? []]) try { fn(data) } catch (e) { console.error(e) }
    }

    // ---- What the modules read

    // Calls fn(status) once the objects are known, and again when one of them changed, at most once per frame.
    // `wanted` is a list of names, or an object that names the fields: { toolhead: ['position'] }.
    /** @param {any} wanted @param {(status: any) => void} fn @param {{ signal?: AbortSignal, failed?: (e: any) => void }} [options] */
    function watch(wanted, fn, { signal, failed } = {}) {
        if (signal?.aborted) return
        const w = { wanted: Array.isArray(wanted) ? Object.fromEntries(wanted.map((n) => [n, null])) : wanted, fn, failed }
        watchers.add(w)
        signal?.addEventListener('abort', () => watchers.delete(w), { once: true })
        if (Object.keys(link.status).some((o) => wants(w, o))) queueMicrotask(() => { if (watchers.has(w)) tell(w) })
        plan()
    }
    const wants = (w, name) => Object.keys(w.wanted).some((p) => matches(p, name))
    function tell(w) {
        try { w.fn(link.status) } catch (e) {
            // One broken module must not stop the others, and must not break again on every update.
            watchers.delete(w)
            if (w.failed) w.failed(e)
            else console.error(e)
        }
    }

    function subscription() {
        const all = {}
        for (const w of watchers) for (const [pattern, fields] of Object.entries(w.wanted)) {
            const names = link.objects.length ? link.objects.filter((o) => matches(pattern, o)) : pattern.endsWith(' *') ? [] : [pattern]
            for (const n of names) all[n] = fields && all[n] !== null ? [...new Set([...all[n] ?? [], ...fields])] : null
        }
        return all
    }
    // Moonraker replaces the subscription each time, so all wishes of one moment go in one request.
    function plan() {
        if (planned) return
        planned = true
        queueMicrotask(() => { planned = false; subscribe().catch((e) => console.error(e)) })
    }
    let waiting = false, more = false, held = null
    // On a first visit nobody knows yet what the modules will read. Waits for them, but not for long.
    function hold(modules) {
        const mine = held = Promise.race([modules, new Promise((r) => setTimeout(r, 1000))]).catch(() => {}).then(() => { if (held === mine) { held = null; plan() } })
    }
    const covers = (have, want) => Object.entries(want).every(([n, f]) => n in have && (have[n] === null || (f !== null && f.every((k) => have[n].includes(k)))))
    // More than needed is no problem for a moment: panels come and go. After that, ask for exactly what is read.
    async function subscribe(exact = false) {
        if (socket?.readyState !== 1 || (held && !guess)) return
        // Klipper answers one at a time, a quarter of a second apart. So one waits, and takes along what came meanwhile.
        if (waiting) { more = true; return }
        let objects = subscription()
        clearTimeout(prune)
        prune = setTimeout(() => subscribe(true).catch((e) => console.error(e)), 3000)
        if (exact) { remember(key + '.read', objects); guess = null; clearTimeout(prune) }
        else if (guess) objects = join(guess, objects)
        if (sent && covers(sent, objects) && !(exact && !covers(objects, sent))) return
        if (!sent && !Object.keys(objects).length) return
        const asked = sent = objects
        let result
        waiting = true
        try { result = await call('printer.objects.subscribe', { objects }) } catch (e) {
            // Klipper is not up yet. The state check asks again when it is.
            if (sent === asked) sent = null
            if (link.state === 'ready') throw e
            return
        } finally {
            waiting = false
            if (more) { more = false; plan() }
        }
        if (sent !== asked) return
        for (const name of Object.keys(link.status)) if (!(name in objects)) delete link.status[name]
        merge(result.status)
    }
    function join(a, b) {
        const all = { ...a }
        for (const [n, f] of Object.entries(b)) all[n] = !(n in all) ? f : f && all[n] ? [...new Set([...all[n], ...f])] : null
        return all
    }

    function merge(status) {
        // For an object that it does not have, Klipper answers with nothing, or with null in each field.
        const names = Object.keys(status).filter((n) => Object.keys(status[n]).length && (!link.objects.length || link.objects.includes(n)))
        if (!names.length) return
        for (const n of names) link.status[n] = { ...link.status[n], ...status[n] }
        if (changed) { names.forEach((n) => changed.add(n)); return }
        changed = new Set(names)
        requestAnimationFrame(() => {
            const set = [...changed]
            changed = null
            for (const w of [...watchers]) if (watchers.has(w) && set.some((n) => wants(w, n))) tell(w)
        })
    }

    // ---- Requests

    function call(method, params = {}) {
        return new Promise((resolve, reject) => {
            if (socket?.readyState !== 1) return reject(new Error('Not connected to the printer'))
            waits.set(id, { resolve, reject })
            socket.send(JSON.stringify({ jsonrpc: '2.0', method, params, id: id++ }))
        })
    }
    function run(script) {
        emit('command', script)
        return call('printer.gcode.script', { script })
    }
    // The printer's settings, as Klipper reads them. Big, so it is fetched once, and only for who asks.
    let settings, help
    // Every command that this printer knows, with a line on what it does.
    function commands() { return help ??= call('printer.gcode.help').catch((e) => { help = null; throw e }) }
    function config() { return settings ??= call('printer.objects.query', { objects: { configfile: ['settings'] } })
        .then((r) => r.status.configfile?.settings ?? {}, (e) => { settings = null; throw e }) }
    // Stop needs nothing but a network: without a socket it goes over HTTP.
    async function stop() {
        if (socket?.readyState === 1) return call('printer.emergency_stop')
        const r = await fetch(url + '/printer/emergency_stop', { method: 'POST', signal: AbortSignal.timeout(5000) })
        if (!r.ok) throw new Error('The printer answered ' + r.status)
    }

    // ---- The socket

    function receive({ data }) {
        heard = Date.now()
        const m = JSON.parse(data)
        if (m.id != null) {
            const w = waits.get(m.id)
            waits.delete(m.id)
            if (m.error) w?.reject(new Error(errorText(m.error.message)))
            else w?.resolve(m.result)
            return
        }
        const first = m.params?.[0]
        if (m.method === 'notify_status_update') return merge(first)
        if (m.method === 'notify_klippy_ready') { sent = null; settings = help = null; return void check() }
        if (m.method === 'notify_klippy_shutdown') return void check()
        if (m.method === 'notify_klippy_disconnected') { sent = null; round++; return setState('disconnected') }
        emit(m.method, first)
    }
    function setState(state, message = '') {
        if (state === link.state && message === link.message) return
        link.state = state
        link.message = message
        emit('state', state)
    }

    // Whether a print runs decides what may be used, so it is always asked for.
    let printing = false, running = false
    function watchPrint() {
        watch({ print_stats: ['state', 'filename'] }, () => {
            if (link.printing !== printing) { printing = link.printing; emit('printing', printing) }
            if (link.running !== running) { running = link.running; emit('running', running) }
        })
    }

    async function check() {
        clearTimeout(timer)
        const mine = ++round
        const [info, server, list] = await Promise.all([
            call('printer.info').catch(() => null), call('server.info').catch(() => null), call('printer.objects.list').catch(() => null),
            subscribe(),
        ])
        if (mine !== round || closed) return
        const components = server?.components ?? link.components
        const objects = list?.objects ?? link.objects
        const same = objects.length === link.objects.length && objects.every((o) => link.objects.includes(o)) && components.length === link.components.length
        link.objects = objects
        link.components = components
        if (list) remember(key, objects)
        if (!same) emit('objects', objects)
        setState(info?.state ?? 'disconnected', info?.state === 'ready' ? '' : info?.state_message ?? '')
        if (link.state === 'ready') return subscribe()
        // Moonraker announces "ready", but not a new error text while Klipper starts.
        timer = setTimeout(() => socket?.readyState === 1 && check(), 3000)
    }

    function connect(ready) {
        const mine = socket = ready ?? new WebSocket(url.replace(/^http/, 'ws') + '/websocket')
        socket.onmessage = receive
        const lost = () => {
            if (mine !== socket || closed) return
            socket = null
            clearTimeout(timer)
            round++
            sent = null
            for (const w of waits.values()) w.reject(new Error('The connection was lost'))
            waits.clear()
            setState('connecting')
            timer = setTimeout(connect, delay)
            delay = Math.min(delay * 2, 5000)
        }
        const opened = () => { delay = 500; heard = Date.now(); check().catch((e) => console.error(e)) }
        socket.onclose = lost
        if (socket.readyState === 1) opened()
        else if (socket.readyState > 1) lost()
        else socket.onopen = opened
        return lost
    }
    // A phone that slept can hold a dead socket without knowing it.
    function woke() {
        if (document.hidden || socket?.readyState !== 1 || Date.now() - heard < 4000) return
        const asked = Date.now(), mine = socket
        call('server.info').catch(() => {})
        setTimeout(() => { if (mine === socket && heard < asked) { const old = socket; old.onclose(); old.close() } }, 2000)
    }

    function start() {
        watchPrint()
        connect(early)
        early = undefined
        globalThis.document?.addEventListener('visibilitychange', woke)
        return link
    }
    function close() {
        closed = true
        clearTimeout(timer)
        clearTimeout(prune)
        globalThis.document?.removeEventListener('visibilitychange', woke)
        socket?.close()
        for (const w of waits.values()) w.reject(new Error('Closed'))
        waits.clear()
        watchers.clear()
        listeners.clear()
    }
    return link
}
