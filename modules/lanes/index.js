// Filament units like an AMS, ERCF or Box Turtle: what is in each lane, which one is in use, and how far it is.
import { WANT, read } from './model.js'

const dialogs = () => import('./dialogs.js')

export function main(el, planar) {
    const { h, icon, svg, button, put } = planar.ui
    const name = h('h2'), changes = h('span.info', { title: 'Filament changes' }, icon('past'), h('span')), air = h('span.info'), more = button('', () => dialogs().then((d) => d.unit(planar)), { icon: 'dots', small: true, name: 'More about the unit' })
    const rows = h('.units'), fix = button('Fix…', () => dialogs().then((d) => d.problem(planar)), { small: true }), alarm = h('.alarm', { hidden: true }, icon('warn'), h('b.ell'), fix)
    el.append(h('.equip.lanes', h('.ph', name, changes, air, more), alarm, rows))
    let key = '', cells = new Map(), buses = []
    function draw(s) {
        const m = read(s)
        if (!m) return
        const now = JSON.stringify(m.units.map((u) => u.lanes.map((l) => l.id)))
        if (now !== key) {
            key = now
            cells = new Map()
            buses = m.units.map((u) => {
                const run = h('i.run'), hub = h('i.dot1.hub'), head = h('i.dot1.head')
                return { u: u.id, run, hub, head, e: h('.unit', { style: `--n:${u.lanes.length}` }, h('.row', u.lanes.map((l) => {
                    const ring = svg('circle', { class: 'ring', cx: 22, cy: 22, r: 16, pathLength: 100 }), no = svg('text', { x: 22, y: 27, 'text-anchor': 'middle' }), what = h('b.ell'), left = h('small.ell')
                    const e = h('button.lane', { type: 'button', onclick: () => dialogs().then((d) => d.lane(planar, l.id)).catch(planar.ui.fail) }, svg('svg', { viewBox: '0 0 44 44', 'aria-hidden': 'true' }, svg('circle', { class: 'under', cx: 22, cy: 22, r: 16 }), ring, no), h('span', what, left), h('i.drop'))
                    cells.set(l.id, { e, ring, no, what, left })
                    return e
                })), h('.bus', run, hub, head, icon('nozzle'))) }
            })
            rows.replaceChildren(...buses.map((b) => b.e))
        }
        const at = m.lanes.find((l) => l.id === m.active)
        put(name, !m.on ? `${m.name} is off` : m.action ? (at ? `${m.action}, ${at.name}` : m.action) : m.bypass ? 'Bypass' : at && m.loaded ? at.name : 'Nothing loaded')
        changes.hidden = !m.changes
        if (m.changes) put(changes.lastChild, m.changes.join(' / '))
        const wet = m.units.map((u) => u.air && s[u.air]).find(Boolean), dries = m.units.some((u) => u.dry?.on)
        air.hidden = !wet && !dries
        const damp = [wet?.humidity != null && Math.round(wet.humidity) + '%', wet?.temperature != null && Math.round(wet.temperature) + '°'].filter(Boolean).join(' ')
        if (air.dataset.k !== damp + dries) { air.dataset.k = damp + dries; air.replaceChildren(icon(dries ? 'heat' : 'flow'), h('span', damp || 'drying')); air.title = dries ? 'Drying' : 'The air in the unit' }
        alarm.hidden = !m.problem
        put(alarm.children[1], m.problem)
        for (const l of m.lanes) {
            const c = cells.get(l.id), on = l.id === m.active, empty = l.state === 'empty', part = l.weight && l.full ? Math.min(1, l.weight / l.full) : 1
            c.e.ariaPressed = String(on)
            c.e.ariaLabel = `${l.name}: ${empty ? 'empty' : l.material || 'filament'}`
            c.e.classList.toggle('empty', empty)
            c.e.style.setProperty('--c', empty ? '#44473d' : l.color ?? '#a3a599')
            c.ring.setAttribute('stroke-dasharray', empty ? '0 200' : `${part * 100} 200`)
            // The tool that a sliced file calls it.
            c.no.textContent = l.tools.length ? l.tools[0] + (l.tools.length > 1 ? '+' : '') : '–'
            put(c.what, empty ? 'empty' : l.material || (l.state === 'unknown' ? '?' : 'loaded'))
            put(c.left, !empty && l.weight ? Math.round(l.weight) + ' g' : l.name)
        }
        m.units.forEach((u, i) => {
            const b = buses[i], k = u.lanes.findIndex((l) => l.id === m.active), n = u.lanes.length, start = k < 0 ? 0 : (k + 0.5) / n
            b.e.classList.toggle('used', k >= 0 && m.reach > 0)
            // The lanes end at 78 % of the line, the rest is the way to the nozzle.
            const from = start * 78, to = Math.max(from, [[0, from], [0.3, 82], [0.8, 90], [1, 100]].reduce((v, [r, x], j, all) => { const p = all[j - 1]; return p && m.reach > p[0] ? p[1] + (x - p[1]) * Math.min(1, (m.reach - p[0]) / (r - p[0])) : v }, from))
            b.run.style.left = from + '%'; b.run.style.width = to - from + '%'; b.run.style.background = u.lanes[k]?.color ?? '#a3a599'
            const mine = k >= 0 || m.active == null
            for (const [d, v] of [[b.hub, m.sensors[0]], [b.head, m.sensors[1]]]) { d.hidden = v == null || !mine; d.classList.toggle('hit', mine && !!v) }
        })
    }
    planar.watch({ ...WANT, 'temperature_sensor *': null, 'heater_generic *': null }, draw)
}

// For the question before a print: what each tool of a file gets. A list of lanes, and the G-code that gives a tool to one.
export const map = async (planar) => {
    // On a page without the panel nobody asked for the lanes yet.
    await new Promise((done) => planar.watch(WANT, done))
    const m = read(planar.status)
    return m?.on ? { lanes: m.lanes, assign: (tool, id) => m.setTool(id, tool), want: WANT, read: () => read(planar.status) } : null
}
