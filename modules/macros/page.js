// All macros at once, and one of them in full: what it asks for, the command, what it runs, and its variables.
import { macros } from './read.js'

export function page(el, planar) {
    const { h, button, tabs, title, toast } = planar.ui, t = macros(planar)
    const search = h('input.field', { type: 'search', placeholder: 'Find a macro', ariaLabel: 'Find a macro' }), bar = h('.groups'), cols = h('.cols'), one = h('.card.one')
    const root = h('.mpage', h('header', search, bar), cols, one)
    el.append(root)
    let group = 'All', chosen = null, variables = []

    function draw() {
        const { pins, sets, rest, list } = t.sets(), words = search.value.toLowerCase().split(/\s+/).filter(Boolean)
        const shown = [pins, ...sets, rest.length && { id: 'Other', name: sets.length || pins ? 'Other' : 'Macros', list: rest }].filter(Boolean)
        if (group !== 'All' && !shown.some((g) => g.id === group)) group = 'All'
        bar.replaceChildren(...(shown.length > 1 ? [tabs('Macro groups', [{ id: 'All', name: 'All' }, ...shown], (id) => { group = id; draw() }, group)] : []))
        const fits = (m) => words.every((w) => `${m} ${t.name(m)} ${t.text(m)}`.toLowerCase().includes(w))
        // A pinned one is in its group as well, so in "All" it would be there twice.
        const cards = shown.filter((g) => (group === 'All' ? g !== pins : g.id === group)).map((g) => ({ ...g, list: g.list.filter(fits) })).filter((g) => g.list.length)
        cols.style.setProperty('--cols', Math.min(3, cards.length || 1))
        cols.replaceChildren(...cards.map((g) => h('section.card.gr', { ariaLabel: g.name }, h('h2', g.name), h('.ms', g.list.map((m) => {
            const p = [...t.parameters(m).keys()]
            const b = h('button.rw', { type: 'button', ariaPressed: String(m === chosen), title: t.text(m) || m, onclick: () => pick(m) }, h('span.ell', t.name(m) + (p.length ? '…' : '')), h('small.ell', p.join(', ').toLowerCase()))
            return b
        })))))
        if (!cards.length) cols.replaceChildren(h('p.muted', list.length ? 'No macro like that.' : 'This printer has no macros.'))
    }

    function pick(m) {
        chosen = m
        root.classList.toggle('picked', !!m)
        for (const b of cols.querySelectorAll('.rw')) b.ariaPressed = 'false'
        draw()
        variables = []
        if (!m) return one.replaceChildren(h('p.muted', 'Pick a macro to see what it does.'))
        const values = {}, code = h('code', m), params = [...t.parameters(m)], calls = tree(m), own = Object.keys(t.section(m) ?? {}).filter((k) => k.startsWith('variable_'))
        const fields = params.map(([p, d]) => h('label.fld', h('span', title(p.toLowerCase())), h('input.field', { placeholder: d, autocomplete: 'off', oninput: (e) => { values[p] = e.target.value.trim(); planar.ui.put(code, t.line(m, values)) } })))
        const pinned = () => t.pins().includes(m), pin = button(pinned() ? 'Unpin' : 'Pin', () => {
            const pins = t.pins()
            planar.store.set('pins', pinned() ? pins.filter((x) => x !== m) : [...pins, m])
            planar.ui.put(pin, pinned() ? 'Unpin' : 'Pin')
            draw()
        }, { name: 'Pinned macros have their own tab, also on the print page' })
        // Its own variables, and those of what it runs.
        const vars = [m, ...calls.map((c) => c.m)].filter((x, i, a) => a.indexOf(x) === i).flatMap((x) => Object.keys(t.section(x) ?? {}).filter((k) => k.startsWith('variable_')).map((k) => [x, k.slice(9)]))
        const form = h('form', { onsubmit: (e) => { e.preventDefault(); run.click() } }, fields.length > 0 && h('.two', fields), h('.equip.cmd', h('span', '> '), code))
        const run = button('Run', () => t.run(m, values), { icon: 'play', kind: 'primary' })
        one.replaceChildren(...[h('.head', h('h2.ell', { title: m }, t.name(m)), button('', () => pick(null), { icon: 'x', small: true, name: 'Close' })), t.text(m) && h('p.muted', t.text(m)), form, h('.acts', run, pin),
            calls.length > 0 && h('.runs', h('small', 'Runs'), ...calls.map((c) => h('button.rw', { type: 'button', style: `padding-left:${c.deep * 16}px`, onclick: () => pick(c.m) }, h('span.ell', '└ ', c.m), h('small.ell', [...t.parameters(c.m).keys()].join(', ').toLowerCase())))),
            vars.length > 0 && h('.vars', h('small', 'Variables, until Klipper restarts'), h('.two', vars.map(([x, k]) => variable(x, k, x === m))))].filter(Boolean))
        show(planar.status)
    }
    function tree(m, deep = 0, seen = new Set([m])) {
        return deep > 2 ? [] : t.calls(m).filter((x) => !seen.has(x)).flatMap((x) => { seen.add(x); return [{ m: x, deep }, ...tree(x, deep + 1, seen)] })
    }
    // Klipper reads a value as Python writes it.
    const python = (v) => (v === true ? 'True' : v === false ? 'False' : v == null ? 'None' : typeof v === 'string' ? v : Array.isArray(v) ? `[${v.map((x) => (typeof x === 'string' ? `'${x}'` : python(x))).join(', ')}]` : typeof v === 'object' ? `{${Object.entries(v).map(([k, x]) => `'${k}': ${typeof x === 'string' ? `'${x}'` : python(x)}`).join(', ')}}` : String(v))
    function variable(m, k, mine) {
        const input = h('input.field', { autocomplete: 'off', ariaLabel: `${m} ${k}` })
        const now = () => { const o = planar.status['gcode_macro ' + m] ?? {}; return o[k] ?? o[k.toLowerCase()] }
        input.onchange = async () => {
            const raw = input.value.trim(), text = typeof now() === 'string'
            try {
                if (/["\\]/.test(raw) || (text && raw.includes("'"))) throw new Error('Quotes can\'t be sent from here. Use the console.')
                await planar.run(`SET_GCODE_VARIABLE MACRO=${m} VARIABLE=${k} VALUE="${text ? `'${raw}'` : raw}"`)
                toast(`${k} is ${raw}`)
            } catch (e) { planar.ui.fail(e); input.value = python(now()) }
        }
        variables.push({ input, now })
        return h('label.fld', h('span.ell', mine ? k : `${m} ${k}`), input)
    }
    function show() { for (const v of variables) if (document.activeElement !== v.input) v.input.value = python(v.now()) }

    search.oninput = draw
    search.onkeydown = (e) => { if (e.key === 'Enter') cols.querySelector('.rw')?.click() }
    const load = () => t.load().then(() => pick(chosen), planar.ui.fail)
    pick(null)
    if (planar.state === 'ready') load()
    planar.on('state', (s) => s === 'ready' && load())
    planar.on('objects', draw)
    planar.watch({ 'gcode_macro *': null }, show)
}
