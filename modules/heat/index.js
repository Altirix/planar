// The heaters and thermometers that matter now, as many as fit. The rest is one tap away.
import { FIELDS, HEATS, history, names, setTarget, thermometers } from './data.js'

const icons = (o) => (/^extruder/.test(o) ? 'nozzle' : o === 'heater_bed' ? 'bed' : /^temperature_fan/.test(o) ? 'fan' : /chamber|heater_generic/i.test(o) ? 'box' : 'chip')

export function main(el, planar) {
    const { button, h, icon, number, put, svg } = planar.ui
    const rows = new Map(), list = h('.rows')
    let shown = [], room = 4, label = String
    const preset = (p) => button(p.name, () => Promise.all(Object.entries(p.temperatures).map(([o, t]) =>
        // "extruder" in a preset is the tool in use.
        setTarget(planar, o === 'extruder' ? planar.status.toolhead?.extruder || o : o, t))), { idle: true, small: true })
    el.append(h('.card.heat', h('.ph', h('h2', 'Heat'), planar.settings.presets.map(preset), button('Cool', () => planar.run('TURN_OFF_HEATERS'), { icon: 'x', small: true, idle: true })), list))
    const all = history(planar, () => shown.forEach((o) => rows.get(o).line()))
    const open = (o) => import('./chart.js').then((m) => m.chartDialog(planar, all, label, o))

    function row(o) {
        const now = h('b'), heats = HEATS.test(o)
        const goal = heats ? number(label(o) + ' target', (v) => setTarget(planar, o, v), { min: 0, step: 5, unit: '°C' }) : h('span')
        const fill = svg('path', { class: 'fill' }), line = svg('path', { class: 'line' }), aim = svg('path', { class: 'aim' })
        const e = h('.ht', h('button.name', { type: 'button', title: 'Chart', onclick: () => open(o) }, icon(icons(o)), h('span', label(o))), svg('svg', { viewBox: '0 0 300 40', preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Last 20 minutes' }, fill, aim, line), now, goal)
        return {
            e,
            set(v) { put(now, v.temperature == null ? '–' : v.temperature.toFixed(1) + '°'); e.classList.toggle('on', v.target > 0); if (heats) goal.set(Math.round(v.target ?? 0)) },
            line() {
                const s = all[o]
                if (!s?.t.length || !list.clientWidth) return
                const n = s.t.length, step = Math.max(1, Math.floor(n / 150)), t = [], g = []
                for (let i = n - 1; i >= 0; i -= step) { t.unshift(s.t[i]); g.unshift(s.goal[i]) }
                // At least 10 degrees high, so noise does not look like a mountain.
                const known = [...t, ...g.filter((v) => v > 0)].filter((v) => v != null)
                let lo = Math.min(...known), hi = Math.max(...known)
                if (hi - lo < 10) { const mid = (hi + lo) / 2; lo = mid - 5; hi = mid + 5 }
                const X = (i) => (300 - (t.length - 1 - i) * (300 * step) / 1199).toFixed(1), Y = (v) => (37 - (v - lo) / (hi - lo) * 34).toFixed(1)
                const d = t.map((v, i) => (v == null ? '' : `${X(i)} ${Y(v)}`)).filter(Boolean).join('L')
                line.setAttribute('d', 'M' + d)
                fill.setAttribute('d', `M${X(0)} 40L${d}L300 40Z`)
                let up = true
                aim.setAttribute('d', g.map((v, i) => { if (!(v > 0)) { up = true; return '' } const m = up ? 'M' : 'L'; up = false; return `${m}${X(i)} ${Y(v)}` }).join(''))
            },
        }
    }

    function draw(s) {
        const known = thermometers(s), active = s.toolhead?.extruder
        label = names(planar, known)
        const rank = (o) => (o === active ? 0 : /^extruder/.test(o) ? (s[o].target > 0 ? 1 : 6) : o === 'heater_bed' ? 2 : /^heater_generic/.test(o) ? 3 : /chamber/i.test(o) ? 4 : /^temperature_fan/.test(o) ? 5 : 7)
        // What is off and cold makes room, but the order of what stays does not jump with the temperatures.
        const pick = known.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, undefined, { numeric: true })).slice(0, room)
            .sort((a, b) => (/^extruder/.test(b) - /^extruder/.test(a)) || (/^extruder/.test(a) ? a.localeCompare(b, undefined, { numeric: true }) : rank(a) - rank(b)))
        if (pick.join() !== shown.join()) {
            shown = pick
            for (const o of pick) if (!rows.has(o)) rows.set(o, row(o))
            // Not under someone's fingers.
            if (!list.contains(document.activeElement) || !document.activeElement.matches('input')) list.replaceChildren(...pick.map((o) => rows.get(o).e))
            pick.forEach((o) => rows.get(o).line())
        }
        for (const o of shown) rows.get(o).set(s[o])
    }
    planar.watch({ ...FIELDS, toolhead: ['extruder'] }, draw)
    const size = new ResizeObserver(() => {
        const n = Math.max(1, Math.floor(list.clientHeight / 34))
        if (n !== room) { room = n; draw(planar.status) }
        shown.forEach((o) => rows.get(o)?.line())
    })
    size.observe(list)
    planar.onClose(() => size.disconnect())
}
