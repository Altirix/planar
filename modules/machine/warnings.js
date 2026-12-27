// Everything that needs a person, from all the places that Klipper and Moonraker put it.
import { status } from './git.js'

const plain = (html) => String(html).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()

// Calls fn with [{ icon, text, sub, dismiss }] now and when it changes.
export function warnings(planar, fn) {
    const from = {}
    const tell = () => { if (!planar.signal.aborted) fn(Object.values(from).flat()) }
    const set = (name, list) => { if (JSON.stringify(from[name] ?? []) === JSON.stringify(list)) return; from[name] = list; tell() }
    planar.watch({ configfile: ['warnings'], live_calibration: null }, ({ configfile: c, live_calibration: l }) => {
        set('saved', (l?.problems ?? []).map((text) => ({ icon: 'warn', text, sub: 'No print starts until this is solved', solve: true })))
        set('config', (c?.warnings ?? []).map((w) => ({ icon: 'term', text: plain(w.message), sub: [w.section && `[${w.section}]`, w.option].filter(Boolean).join(' ') })))
    })
    const news = async () => {
        const { entries } = await planar.call('server.announcements.list')
        set('news', entries.filter((e) => !e.dismissed).map((e) => ({ icon: 'dots', text: plain(e.title), sub: plain(e.description), link: /^https:/.test(e.url) ? e.url : null, dismiss: () => planar.call('server.announcements.dismiss', { entry_id: e.entry_id }).then(news) })))
    }
    const load = async () => {
        if (planar.state === 'connecting') return
        await Promise.allSettled([
            planar.call('server.info').then((i) => set('moonraker', [...(i.failed_components ?? []).map((c) => ({ icon: 'chip', text: `Moonraker could not start ${c}`, sub: '' })), ...(i.warnings ?? []).map((w) => ({ icon: 'chip', text: plain(w), sub: 'Moonraker' }))])),
            planar.has('announcements') && news(),
            status(planar).then((s) => set('git', s?.error ? [{ icon: 'git', text: 'Saved values are not in git yet', sub: s.error.message }] : [])),
            planar.call('machine.proc_stats').then((p) => power(p.throttled_state)),
        ])
    }
    // Only a Raspberry Pi tells this. The first word is what counts now, "Previously" is history.
    const power = (t) => set('power', (t?.flags ?? []).filter((f) => f !== '?').map((text) => ({ icon: 'power', text, sub: 'The host' })))
    planar.on('notify_cpu_throttled', power)
    // After the first paint: nobody waits for this.
    const first = setTimeout(load, 1500), timer = setInterval(load, 300000)
    planar.on('state', (s) => s === 'ready' && setTimeout(load, 1500))
    planar.onClose(() => { clearTimeout(first); clearInterval(timer) })
    tell()
    return load
}
