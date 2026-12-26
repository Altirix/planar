// The macros as buttons, in the groups that git gives them. Tools and what starts with "_" are not for people.
export function main(el, planar) {
    const { ask, button, h, tabs, title } = planar.ui, { groups, names, hidden, whilePrinting } = planar.settings
    const same = (list, m) => list.some((x) => x.toUpperCase() === m.toUpperCase())
    const grid = h('.mgrid'), root = h('.card.macp')
    el.append(root)
    let config = {}, macros = [], group = planar.store.get('group'), key

    async function run(m) {
        const params = parameters(m), text = section(m)?.description
        const needs = planar.printing && !same(whilePrinting, m)
        const say = [text && text !== 'G-Code macro' ? text : '', needs ? 'A print is running, and this macro can disturb it.' : ''].filter(Boolean).join('\n')
        let line = m
        if (params.size || needs) {
            const v = await ask(name(m), { text: say, ok: needs ? 'Run it anyway' : 'Run', icon: 'play', danger: needs, fields: [...params].map(([p, d]) => ({ name: p, label: title(p.toLowerCase()), placeholder: d })) })
            if (!v) return
            line = [m, ...Object.entries(v).filter(([, x]) => x !== '').map(([k, x]) => `${k}=${planar.ui.quote(x)}`)].join(' ')
        }
        await planar.run(line)
    }
    const section = (m) => config['gcode_macro ' + m.toLowerCase()]
    // What a macro reads, from its own text: params.TEMP|default(200).
    function parameters(m) {
        const found = new Map()
        for (const k of (section(m)?.gcode ?? '').matchAll(/params\.(\w+)(?:\s*\|\s*default\(\s*(?:'([^']*)'|"([^"]*)"|([^'",)\s]*)))?/gi)) {
            const p = k[1].toUpperCase()
            if (!found.get(p)) found.set(p, k[2] ?? k[3] ?? k[4] ?? '')
        }
        return found
    }
    const name = (m) => names[m] ?? names[m.toUpperCase()] ?? title(m)

    function draw() {
        const sets = groups.map((g) => ({ id: g.name, name: g.name, list: g.macros.map((x) => macros.find((m) => m.toUpperCase() === x.toUpperCase())).filter(Boolean) })).filter((g) => g.list.length)
        sets.push({ id: 'All', name: 'All', list: macros })
        const on = sets.find((g) => g.id === group) ?? sets[0]
        const show = (id) => {
            const g = sets.find((x) => x.id === id)
            grid.replaceChildren(...g.list.map((m) => button(name(m) + (parameters(m).size ? '…' : ''), () => run(m), { name: section(m)?.description && section(m).description !== 'G-Code macro' ? section(m).description : null })))
            if (!g.list.length) grid.replaceChildren(h('p.muted', 'No macros'))
        }
        root.replaceChildren(tabs('Macro groups', sets, (id) => { group = id; planar.store.set('group', id); show(id) }, on.id), grid)
        show(on.id)
    }
    const list = () => {
        const now = planar.objects.filter((o) => o.startsWith('gcode_macro ')).map((o) => o.slice(12)).filter((m) => !m.startsWith('_') && !/^T\d+$/i.test(m) && !same(hidden, m)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        if (now.join() === key) return
        key = now.join()
        macros = now
        draw()
    }
    const load = () => planar.config().then((c) => { config = c; draw() }).catch(() => {})
    list()
    planar.on('objects', list)
    if (planar.state === 'ready') load()
    planar.on('state', (s) => s === 'ready' && load())
}
