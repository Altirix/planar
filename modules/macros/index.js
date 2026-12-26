// The macros as buttons, in the groups that git gives them.
import { macros } from './read.js'

export function main(el, planar) {
    const { button, h, tabs } = planar.ui, t = macros(planar), grid = h('.mgrid'), root = h('.card.macp')
    el.append(root)
    let group = planar.store.get('group'), key
    function draw() {
        const { pins, sets, list } = t.sets(), all = [pins, ...sets, { id: 'All', name: 'All', list }].filter(Boolean)
        const on = all.find((g) => g.id === group) ?? all[0]
        const show = (id) => {
            const g = all.find((x) => x.id === id)
            grid.replaceChildren(...g.list.map((m) => button(t.name(m) + (t.parameters(m).size ? '…' : ''), () => t.run(m), { name: t.text(m) || null })))
            if (!g.list.length) grid.replaceChildren(h('p.muted', 'No macros'))
        }
        root.replaceChildren(tabs('Macro groups', all, (id) => { group = id; planar.store.set('group', id); show(id) }, on.id), grid)
        show(on.id)
    }
    const list = () => { const now = t.list().join(); if (now !== key) { key = now; draw() } }
    const load = () => t.load().then(draw, () => {})
    list()
    planar.on('objects', list)
    if (planar.state === 'ready') load()
    planar.on('state', (s) => s === 'ready' && load())
}
export const all = async (el, planar) => { const m = await import('./page.js'); if (!planar.signal.aborted) m.page(el, planar) }
