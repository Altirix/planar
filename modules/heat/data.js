// The last 20 minutes of every thermometer: from Moonraker once, then from what Klipper reports. One list for the page.
const KEEP = 1200
const lists = new Map()

export const HEATS = /^(extruder\d*|heater_bed|heater_generic .+|temperature_fan .+)$/
export const THERMOMETER = /^(extruder\d*|heater_bed|heater_generic .+|temperature_fan .+|temperature_sensor .+)$/
export const thermometers = (status) => Object.keys(status).filter((o) => THERMOMETER.test(o) && status[o].temperature !== undefined && !/ _/.test(o))
export const FIELDS = { 'heater_generic *': ['temperature', 'target', 'power'], 'temperature_fan *': ['temperature', 'target', 'speed'], 'temperature_sensor *': ['temperature'], heater_bed: ['temperature', 'target', 'power'], ...Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['extruder' + (i || ''), ['temperature', 'target', 'power']])) }

export function history(planar, changed) {
    if (!lists.has(planar.url)) lists.set(planar.url, {})
    const all = lists.get(planar.url)
    const load = async () => {
        const store = await planar.call('server.temperature_store')
        for (const [o, s] of Object.entries(store)) all[o] = { t: (s.temperatures ?? []).slice(-KEEP), goal: (s.targets ?? []).slice(-KEEP) }
        changed()
    }
    const quiet = () => load().catch(() => {})
    if (planar.state !== 'connecting') quiet()
    planar.on('state', (s) => s === 'ready' && quiet())
    const timer = setInterval(() => {
        if (planar.state !== 'ready') return
        for (const o of thermometers(planar.status)) {
            const s = all[o] ??= { t: [], goal: [] }
            s.t.push(planar.status[o].temperature)
            s.goal.push(planar.status[o].target ?? null)
            if (s.t.length > KEEP) { s.t.shift(); s.goal.shift() }
        }
        changed()
    }, 1000)
    planar.onClose(() => clearInterval(timer))
    return all
}
export function setTarget(planar, o, value) {
    const q = planar.ui.quote
    return planar.run(o.startsWith('temperature_fan ') ? `SET_TEMPERATURE_FAN_TARGET TEMPERATURE_FAN=${q(o.slice(16))} TARGET=${value}` : `SET_HEATER_TEMPERATURE HEATER=${q(o.replace(/^heater_generic /, ''))} TARGET=${value}`)
}
export function names(planar, list) {
    const nozzles = list.filter((o) => /^extruder/.test(o)).length
    return (o) => (/^extruder/.test(o) ? (nozzles > 1 ? 'T' + (o.slice(8) || 0) : 'Nozzle') : planar.ui.title(o))
}
