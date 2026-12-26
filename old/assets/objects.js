// Skip one object of a print that goes on.
import { P, ask, dialog, gcode, h, quote, watch } from './core.js'

export function show() {
    const bed = P.toolhead
    const [x0, y0] = bed.axis_minimum
    const [x1, y1] = bed.axis_maximum
    const ns = 'http://www.w3.org/2000/svg'
    const map = document.createElementNS(ns, 'svg')
    // SVG counts down, a bed counts away from the front.
    map.setAttribute('viewBox', `${x0} ${-y1} ${x1 - x0} ${y1 - y0}`)
    map.classList.add('bed')
    const list = h('div')
    const skip = async (name) => {
        if (await ask('Skip this object?', { text: `${name}. It can't be added again.`, ok: 'Skip it', danger: true })) await gcode(`EXCLUDE_OBJECT NAME=${quote(name)}`)
    }
    const end = new AbortController()
    const d = dialog('Skip an object', [map, list], [h('button.quiet', { value: '' }, 'Close')], { className: 'wide' })
    d.addEventListener('close', () => end.abort())
    watch(['exclude_object'], () => {
        const { objects = [], excluded_objects: gone = [], current_object: now } = P.exclude_object
        map.replaceChildren(...objects.filter((o) => o.polygon || o.center).map((o) => {
            const e = document.createElementNS(ns, o.polygon ? 'polygon' : 'circle')
            if (o.polygon) e.setAttribute('points', o.polygon.map(([x, y]) => `${x},${-y}`).join(' '))
            else for (const [k, v] of Object.entries({ cx: o.center[0], cy: -o.center[1], r: 8 })) e.setAttribute(k, v)
            e.setAttribute('class', gone.includes(o.name) ? 'gone' : o.name === now ? 'now' : '')
            e.addEventListener('click', () => gone.includes(o.name) || skip(o.name))
            e.append(Object.assign(document.createElementNS(ns, 'title'), { textContent: o.name }))
            return e
        }))
        list.replaceChildren(...objects.map((o) => h('.line', h('span', o.name),
            gone.includes(o.name) ? h('span.dim', 'Skipped') : [o.name === now && h('span.dim', 'Printing now'), h('button', { type: 'button', onclick: () => skip(o.name) }, 'Skip')])))
    }, end)
}
