// What the panel and the page both know about macros: names, groups, what they ask for, and what they run.
export const same = (list, m) => list.some((x) => x.toUpperCase() === m.toUpperCase())

export function macros(planar) {
    const { groups, names, hidden, whilePrinting } = planar.settings, { ask, title, quote } = planar.ui
    let config = {}
    const t = {
        load: () => planar.config().then((c) => { config = c }),
        every: () => planar.objects.filter((o) => o.startsWith('gcode_macro ')).map((o) => o.slice(12)),
        // Tools and what starts with "_" are not for people.
        list: () => t.every().filter((m) => !m.startsWith('_') && !/^T\d+$/i.test(m) && !same(hidden, m)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
        section: (m) => config['gcode_macro ' + m.toLowerCase()],
        text(m) { const d = t.section(m)?.description; return d && d !== 'G-Code macro' ? d : '' },
        name: (m) => names[m] ?? names[m.toUpperCase()] ?? title(m),
        // What a macro reads, from its own text: params.TEMP|default(200).
        parameters(m) {
            const found = new Map()
            for (const k of (t.section(m)?.gcode ?? '').matchAll(/params\.(\w+)(?:\s*\|\s*default\(\s*(?:'([^']*)'|"([^"]*)"|([^'",)\s]*)))?/gi)) {
                const p = k[1].toUpperCase()
                if (!found.get(p)) found.set(p, k[2] ?? k[3] ?? k[4] ?? '')
            }
            return found
        },
        // The macros that a macro calls: a command at the start of a line, or after a Jinja tag.
        calls(m) {
            const all = new Map(t.every().map((x) => [x.toUpperCase(), x])), found = new Set()
            for (const line of (t.section(m)?.gcode ?? '').split('\n')) { const k = /^\s*(?:\{%.*?%\}\s*)*([A-Za-z_]\w*)/.exec(line)?.[1], x = all.get(k?.toUpperCase()); if (x && x !== m) found.add(x) }
            return [...found]
        },
        pins: () => planar.store.get('pins', []).filter((p) => same(t.list(), p)),
        // The groups of git, in their order. `rest`: what is in none.
        sets() {
            const list = t.list(), sets = groups.map((g) => ({ id: g.name, name: g.name, list: g.macros.map((x) => list.find((m) => m.toUpperCase() === x.toUpperCase())).filter(Boolean) })).filter((g) => g.list.length)
            const pins = t.pins(), rest = list.filter((m) => !sets.some((g) => g.list.includes(m)))
            return { pins: pins.length ? { id: 'Pinned', name: 'Pinned', list: pins } : null, sets, rest, list }
        },
        line: (m, values) => [m, ...Object.entries(values).filter(([, x]) => x !== '').map(([k, x]) => `${k}=${quote(x)}`)].join(' '),
        disturbs: (m) => planar.printing && !same(whilePrinting, m),
        // Asks for what is missing, then runs it.
        async run(m, values) {
            const params = values ? new Map() : t.parameters(m), needs = t.disturbs(m)
            if (params.size || needs) {
                const say = [t.text(m), needs ? 'A print is running, and this macro can disturb it.' : ''].filter(Boolean).join('\n')
                const v = await ask(t.name(m), { text: say, ok: needs ? 'Run it anyway' : 'Run', icon: 'play', danger: needs, fields: [...params].map(([p, d]) => ({ name: p, label: title(p.toLowerCase()), placeholder: d })) })
                if (!v) return
                values ??= v
            }
            await planar.run(t.line(m, values ?? {}))
        },
    }
    return t
}
