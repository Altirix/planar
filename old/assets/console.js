// G-code in, Klipper's answers out.
import { S, call, clock, fail, gcode, h, on, save, saved } from './core.js'

let filled = null

// What was said before this page was opened.
const past = () => filled ??= call('server.gcode_store', { count: 500 }).then(({ gcode_store: lines }) => {
    S.console.unshift(...lines.filter((l) => l.time < (S.console[0]?.time ?? Infinity) - 0.01).map(({ message, type, time }) => ({ text: message, type, time })))
}).catch((e) => { filled = null; throw e })

const isTemperature = (t) => /^(ok )?(T\d*|B\d*|C):-?[\d.]+ ?\/|^ok$/.test(t.trim())

export function consoleBox(scope, limit = 1000, full = false) {
    const out = h('.log', { role: 'log', tabIndex: 0 })
    const input = h('textarea', { rows: 1, placeholder: 'G-code', ariaLabel: 'G-code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, enterKeyHint: 'send' })
    const hints = h('.hints')
    const history = saved('console.history', [])
    let at = history.length

    const row = ({ text, type, time }) => {
        const error = type === 'response' && text.startsWith('!!')
        const clean = text.replace(/^(\/\/|!!) ?/gm, '')
        const e = h('.entry' + (type === 'command' ? '.sent' : error ? '.error' : ''), full && h('time', clock(time * 1000)), h('span', clean))
        if (type === 'command') e.onclick = () => { input.value = text; input.focus() }
        return e
    }
    const wanted = (l) => !(isTemperature(l.text) || l.text.startsWith('// action:') || (full && saved('console.hidemacros', false) && l.type === 'command' && l.text.startsWith('_')))
    const draw = () => {
        out.replaceChildren(...S.console.filter(wanted).slice(-limit).map(row))
        out.scrollTop = out.scrollHeight
    }
    draw()
    past().then(draw).catch(fail)
    on('console', (line) => {
        if (!wanted(line)) return
        // Someone who scrolled up is reading.
        const follow = out.scrollHeight - out.scrollTop - out.clientHeight < 40
        out.append(row(line))
        while (out.children.length > limit) out.firstChild.remove()
        if (follow) out.scrollTop = out.scrollHeight
    }, scope)

    const send = () => {
        const text = input.value.trim()
        if (!text) return
        if (history.at(-1) !== text) history.push(text)
        save('console.history', history.splice(0, Math.max(0, history.length - 100)) && history)
        at = history.length
        input.value = ''
        size()
        suggest()
        // The error is in the log already, as an answer.
        gcode(text).catch((e) => S.connected || fail(e))
    }
    const size = () => { input.style.height = 'auto'; input.style.height = Math.min(160, input.scrollHeight + 2) + 'px' }
    const matches = () => {
        const word = input.value.trim().toUpperCase()
        return word.length > 1 && !/\s/.test(word) ? Object.entries(S.commands).filter(([c]) => c.startsWith(word) && c !== word && !c.startsWith('_')).slice(0, 8) : []
    }
    const suggest = () => hints.replaceChildren(...matches().map(([c, help]) => h('button.quiet', { type: 'button', title: help, onclick: () => { input.value = c + ' '; input.focus(); suggest() } }, c)))
    input.oninput = () => { size(); suggest() }
    input.onkeydown = (e) => {
        const up = e.key === 'ArrowUp'
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
        else if (e.key === 'Tab' && matches().length) { e.preventDefault(); input.value = matches()[0][0] + ' '; suggest() }
        else if ((up || e.key === 'ArrowDown') && !input.value.includes('\n')) {
            e.preventDefault()
            at = Math.max(0, Math.min(history.length, at + (up ? -1 : 1)))
            input.value = history[at] ?? ''
        }
    }
    return h('.console', out, hints, h('.send', input, h('button.primary', { type: 'button', onclick: send }, 'Send')))
}

export function show(root, scope) {
    const check = h('input', { type: 'checkbox', checked: saved('console.hidemacros', false) })
    const box = h('div')
    const draw = () => box.replaceChildren(consoleBox(scope, 1000, true))
    check.onchange = () => { save('console.hidemacros', check.checked); draw() }
    const search = h('input', { type: 'search', placeholder: 'Search the commands' })
    const list = h('dl.commands')
    const help = () => list.replaceChildren(...Object.entries(S.commands).filter(([c, t]) => !c.startsWith('_') && (c + t).toLowerCase().includes(search.value.toLowerCase())).sort().map(([c, t]) => h('div', h('dt', c), h('dd', t))))
    search.oninput = help
    help()
    on('settings', help, scope)
    draw()
    root.append(h('.panel.fill', box, h('label.check', check, 'Hide commands that start with _')), h('.panel.side', h('h2', 'Commands'), search, list))
}
