// G-code in, Klipper's answers out.
const NOISE = /^(ok )?(T\d*|B\d*|C):-?[\d.]+ ?\/|^ok$/

function terminal(planar, limit) {
    const { h, clock, fail } = planar.ui
    const out = h('.log', { role: 'log', tabIndex: 0, ariaLabel: 'Messages' })
    const input = h('input', { type: 'text', placeholder: 'G-code', ariaLabel: 'G-code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, enterKeyHint: 'send' })
    const hints = h('.hints'), past = planar.store.get('history', [])
    let at = past.length, commands = {}, seen = 0
    const wanted = (t) => !NOISE.test(t.trim()) && !t.startsWith('// action:')
    const line = (text, type, time) => {
        const bad = type === 'response' && text.startsWith('!!'), e = h('div' + (type === 'command' ? '.sent' : bad ? '.bad' : ''), h('span', clock(time, true)), ' ', text.replace(/^(\/\/|!!) ?/gm, ''))
        if (type === 'command') e.onclick = () => { input.value = text; input.focus() }
        return e
    }
    const add = (text, type) => {
        if (!wanted(text)) return
        // Someone who scrolled up is reading.
        const follow = out.scrollHeight - out.scrollTop - out.clientHeight < 40
        out.append(line(text, type, Date.now()))
        while (out.children.length > limit) out.firstChild.remove()
        if (follow) out.scrollTop = out.scrollHeight
    }
    const load = async () => {
        const mine = ++seen, { gcode_store: lines } = await planar.call('server.gcode_store', { count: Math.min(1000, limit * 2) })
        if (mine !== seen) return
        out.replaceChildren(...lines.filter((l) => wanted(l.message)).slice(-limit).map((l) => line(l.message, l.type, l.time * 1000)))
        out.scrollTop = out.scrollHeight
        commands = await planar.commands().catch(() => ({}))
    }
    const quiet = () => load().catch(() => {})
    if (planar.state !== 'connecting') quiet()
    planar.on('state', (s) => s !== 'connecting' && quiet())
    planar.on('notify_gcode_response', (t) => add(t, 'response'))
    planar.on('command', (t) => add(t, 'command'))

    const matches = () => {
        const w = input.value.trim().toUpperCase()
        return w.length > 1 && !/\s/.test(w) ? Object.keys(commands).filter((c) => c.startsWith(w) && c !== w && !c.startsWith('_')).sort().slice(0, 6) : []
    }
    const suggest = () => hints.replaceChildren(...matches().map((c) => h('button', { type: 'button', title: commands[c], onclick: () => { input.value = c + ' '; input.focus(); suggest() } }, c)))
    const send = () => {
        const text = input.value.trim()
        if (!text) return
        if (past.at(-1) !== text) past.push(text)
        planar.store.set('history', past.slice(-100))
        at = past.length
        input.value = ''
        suggest()
        // Klipper's error is in the log already, as an answer. A lost connection is not.
        planar.run(text).catch((e) => planar.state === 'connecting' && fail(e))
    }
    input.oninput = suggest
    input.onkeydown = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); send() }
        else if (e.key === 'Tab' && matches().length) { e.preventDefault(); input.value = matches()[0] + ' '; suggest() }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); at = Math.max(0, Math.min(past.length, at + (e.key === 'ArrowUp' ? -1 : 1))); input.value = past[at] ?? '' }
    }
    const size = new ResizeObserver(() => { out.scrollTop = out.scrollHeight })
    size.observe(out)
    planar.onClose(() => size.disconnect())
    const box = h('.equip.con', out, hints, h('label.ask', h('span', '>'), input))
    return { box, input, get commands() { return commands } }
}

export const main = (el, planar) => { el.append(terminal(planar, 100).box) }

export function all(el, planar) {
    const { h } = planar.ui, t = terminal(planar, 1000), list = h('dl'), search = h('input.field', { type: 'search', placeholder: 'Find a command', ariaLabel: 'Find a command' })
    el.append(h('.both', t.box, h('.card.help', search, list)))
    let commands = {}
    const draw = () => {
        const w = search.value.toLowerCase()
        list.replaceChildren(...Object.entries(commands).filter(([c, d]) => !c.startsWith('_') && (c + d).toLowerCase().includes(w)).sort().map(([c, d]) => h('button', { type: 'button', onclick: () => { t.input.value = c + ' '; t.input.focus() } }, h('b', c), h('small', d))))
    }
    const load = () => planar.commands().then((c) => { commands = c; draw() }).catch(() => {})
    search.oninput = draw
    if (planar.state === 'ready') load()
    planar.on('state', (s) => s === 'ready' && load())
}
