// The other printers. The browser asks each one itself, there is no server in the middle. A printer that is off only
// leaves its own card empty.
import { P, S, clock, config, duration, h, on, put, watch } from './core.js'
import { camera } from './dashboard.js'

const here = (p) => new URL(p.url, location).host === location.host
const fleet = config.printers.map((p) => ({ ...p, url: p.url.replace(/\/$/, ''), state: 'wait', job: {}, heat: {}, listeners: new Set() }))
const changed = (p) => p.listeners.forEach((fn) => fn())

// A small connection with only what the overview shows.
function follow(p) {
    let id = 0
    const waits = new Map()
    const ws = new WebSocket(p.url.replace(/^http/, 'ws') + '/websocket')
    const ask = (method, params = {}) => new Promise((ok, no) => { waits.set(++id, [ok, no]); ws.send(JSON.stringify({ jsonrpc: '2.0', method, params, id })) })
    // A host that is switched off answers nothing at all, and a browser waits a minute for it.
    const patience = setTimeout(() => ws.readyState === 0 && ws.close(), 5000)
    const take = (status) => {
        for (const [o, v] of Object.entries(status)) p.heat[o] = { ...p.heat[o], ...v }
        p.job = { ...p.job, ...status.print_stats }
        p.progress = p.heat.virtual_sdcard?.progress ?? 0
        p.state = p.heat.webhooks?.state === 'ready' ? p.job.state : 'bad'
        p.message = p.heat.webhooks?.state_message
        changed(p)
    }
    const load = async () => {
        const { klippy_state: klippy } = await ask('server.info')
        if (klippy !== 'ready') { p.state = 'bad'; p.message = 'Klipper: ' + klippy; return changed(p) }
        const objects = Object.fromEntries(['webhooks', 'print_stats', 'virtual_sdcard', 'extruder', 'heater_bed', 'toolhead', ...Array.from({ length: 9 }, (_, i) => 'extruder' + (i + 1))].map((o) => [o, { webhooks: null, print_stats: null, virtual_sdcard: ['progress'], toolhead: ['extruder'] }[o] ?? ['temperature', 'target']]))
        take((await ask('printer.objects.subscribe', { objects })).status)
        p.cameras ??= (await ask('server.webcams.list')).webcams.filter((c) => c.enabled)
        if (p.job.filename) p.estimate = (await ask('server.files.metadata', { filename: p.job.filename }).catch(() => ({}))).estimated_time
        changed(p)
    }
    ws.onopen = () => { clearTimeout(patience); load().catch(() => {}) }
    ws.onmessage = ({ data }) => {
        const m = JSON.parse(data)
        if (m.id != null) { const w = waits.get(m.id); waits.delete(m.id); m.error ? w?.[1](m.error) : w?.[0](m.result) }
        else if (m.method === 'notify_status_update') take(m.params[0])
        else if (m.method === 'notify_klippy_ready') load().catch(() => {})
        else if (/^notify_klippy_(shutdown|disconnected)/.test(m.method)) { p.state = 'bad'; p.message = 'Klipper has stopped'; changed(p) }
    }
    ws.onclose = () => {
        clearTimeout(patience)
        p.state = 'off'
        changed(p)
        setTimeout(() => follow(p), 15000)
    }
}

let started = false
function begin() {
    if (started) return
    started = true
    for (const p of fleet) {
        if (!here(p)) { follow(p); continue }
        // This one is known already.
        const take = () => {
            p.job = P.print_stats ?? {}
            p.heat = P
            p.progress = P.virtual_sdcard?.progress ?? 0
            p.state = !S.connected ? 'off' : S.klippy !== 'ready' ? 'bad' : p.job.state
            p.message = S.message
            changed(p)
        }
        watch(['print_stats', 'virtual_sdcard', 'heater_bed', 'extruder', 'toolhead'], take)
        on('klippy', take)
    }
}

const words = { standby: 'Ready', printing: 'Printing', paused: 'Paused', complete: 'Finished', cancelled: 'Cancelled', error: 'Print failed', bad: 'Needs attention', off: 'Not reachable', wait: 'Connecting' }
const running = (p) => ['printing', 'paused'].includes(p.state)
const percent = (p) => Math.floor(100 * p.progress) + '%'

// The names in the header, with a dot for the state.
export function chips() {
    begin()
    for (const p of fleet) {
        const draw = () => {
            const a = [...document.querySelectorAll('.printer')].find((x) => x.dataset.url.replace(/\/$/, '') === p.url)
            if (!a) return
            a.dataset.state = p.state ?? ''
            a.title = words[p.state] ?? ''
            put(a.lastChild, running(p) ? percent(p) : '')
        }
        p.listeners.add(draw)
        draw()
    }
}

export function show(root, scope) {
    begin()
    root.append(h('.cards', fleet.map((p) => {
        const state = h('b')
        const file = h('p.file')
        const bar = h('progress', { max: 1, ariaLabel: 'Progress' })
        const time = h('p.dim')
        const heat = h('p.num')
        const picture = h('.picture')
        const card = h('a.panel.card', { href: p.url + '/#/' }, picture, h('h2', p.name, ' ', state), file, bar, time, heat)
        const draw = () => {
            card.dataset.state = p.state ?? ''
            put(state, words[p.state] ?? p.state)
            put(file, ['bad'].includes(p.state) ? p.message ?? '' : running(p) || p.state === 'complete' ? p.job.filename.replace(/\.gcode$/i, '') : '')
            bar.hidden = !running(p)
            bar.value = p.progress ?? 0
            const spent = p.job.print_duration ?? 0
            const guesses = [p.progress > 0.02 && spent / p.progress - spent, p.estimate && p.estimate * (1 - p.progress)].filter(Boolean)
            const left = guesses.reduce((a, b) => a + b, 0) / guesses.length
            put(time, running(p) ? `${percent(p)}${guesses.length ? `, ${duration(left)} left, done at ${clock(Date.now() + left * 1000)}` : ''}` : '')
            const e = p.heat[p.heat.toolhead?.extruder ?? 'extruder']
            const one = (label, v) => v && `${label} ${Math.round(v.temperature)}°${v.target ? ' / ' + Math.round(v.target) + '°' : ''}`
            put(heat, ['off', 'wait'].includes(p.state) ? '' : [one('Nozzle', e), one('Bed', p.heat.heater_bed)].filter(Boolean).join('   '))
            const c = p.cameras?.[0]
            if (c && !picture.firstChild) {
                // One picture every two seconds is enough for an overview, and easy on the boards.
                const view = camera({ ...c, base: p.url, service: 'mjpegstreamer-adaptive', target_fps: 0.5 })
                picture.append(view.element)
                scope.signal.addEventListener('abort', view.stop)
            }
        }
        p.listeners.add(draw)
        scope.signal.addEventListener('abort', () => p.listeners.delete(draw))
        if (here(p) && !p.cameras) import('./core.js').then(({ call }) => call('server.webcams.list')).then((r) => { p.cameras = r.webcams.filter((c) => c.enabled); draw() }).catch(() => {})
        draw()
        return card
    })))
}
