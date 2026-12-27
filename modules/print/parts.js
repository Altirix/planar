// Skip one part of a print that goes on.
import { shapes } from './bed.js'

export function partsDialog(planar) {
    const { ask, button, dialog, h, svg, quote } = planar.ui
    const map = svg('svg', { class: 'map', role: 'img', 'aria-label': 'The parts on the bed' }), list = h('.partlist')
    const skip = async (name) => {
        const { excluded_objects: gone = [] } = planar.status.exclude_object
        if (!gone.includes(name) && await ask('Skip this part?', { text: `${name}. It can't be added again.`, ok: 'Skip it', danger: true })) await planar.run('EXCLUDE_OBJECT NAME=' + quote(name))
    }
    const d = dialog('Parts', h('.parts', map, list), [], { icon: 'layers', width: 640 })
    const draw = ({ exclude_object: o, toolhead: t }) => {
        if (!t?.axis_maximum) return
        const [x0, y0] = t.axis_minimum, [x1, y1] = t.axis_maximum
        map.setAttribute('viewBox', `${x0} 0 ${x1 - x0} ${y1 - y0}`)
        const { objects = [], excluded_objects: gone = [], current_object: now } = o ?? {}
        map.replaceChildren(svg('rect', { class: 'plate', x: x0, y: 0, width: x1 - x0, height: y1 - y0 }), ...shapes(planar, o, (y) => y1 - y, (x1 - x0) / 100, skip))
        list.replaceChildren(...objects.map((k) => h('.rw', h('span.ell', { title: k.name }, k.name), gone.includes(k.name) ? h('small', 'Skipped') : button(k.name === now ? 'Skip, printing now' : 'Skip', () => skip(k.name), { small: true }))))
        if (!objects.length) list.replaceChildren(h('p.muted', 'The slicer did not name the parts of this print. OrcaSlicer calls it "Exclude objects".'))
    }
    planar.watch({ exclude_object: null, toolhead: ['axis_minimum', 'axis_maximum'] }, draw, d.signal)
    draw(planar.status)
}
