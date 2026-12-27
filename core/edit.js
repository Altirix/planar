// Changing the layout: drag a panel, pick one of its sizes, add or take off. Fetched when the pencil is pressed.
import { COLS, ROWS, add, inside, place } from './grid.js'
import { ask, button, dialog, h, icon, toast } from './ui.js'

// `board` is what core/app.js lends: { view, kind, list(), set(list), sizes(id), panels(), info(id), reset(), json() }.
export function editGrid(board, done) {
    const { view, sizes } = board, end = new AbortController(), on = { signal: end.signal }
    const adds = h('.adds'), bar = h('div', { id: 'editbar' }, h('h1', board.kind.endsWith('-free') ? 'Layout, not printing' : 'Layout, printing'), adds, h('.acts', button('Reset', reset, { icon: 'again' }), button('For git', () => gitDialog(board), { icon: 'git' }), button('Done', stop, { icon: 'ok', kind: 'primary' })))
    document.getElementById('head').prepend(bar)
    view.classList.add('editing')
    let drag, stopped

    async function reset() {
        if (await ask('Back to the layout from git?', { text: 'Your own places and sizes for this window width are forgotten.', ok: 'Reset', icon: 'again' })) { board.reset(); draw() }
    }
    function stop() { if (stopped) return; stopped = true; end.abort(); bar.remove(); view.classList.remove('editing'); view.querySelectorAll('.grab').forEach((g) => g.remove()); done() }
    const set = (list, focus) => { if (!list) return toast('There is no room for that'); board.set(list); draw(); if (focus) view.querySelector(`[data-panel="${focus}"] .grab`)?.focus() }
    const change = (o, to) => set(place(board.list(), { ...o, ...to }, sizes), o.id)

    function draw() {
        const list = board.list(), out = board.panels().filter((p) => !list.some((o) => o.id === p.key))
        adds.replaceChildren(...out.map((p) => button(p.name, () => set(add(board.list(), p.key, sizes), p.key), { icon: 'add', name: `Add ${p.name}` })))
        if (!out.length) adds.replaceChildren(h('span.muted', 'All panels are on the page'))
        for (const o of list) {
            const box = view.querySelector(`[data-panel="${CSS.escape(o.id)}"]`)
            box.querySelector('.grab')?.remove()
            box.append(handle(o))
        }
    }
    function handle(o) {
        const p = board.info(o.id), all = sizes(o.id)
        const g = h('.grab', { tabIndex: 0, role: 'group', ariaLabel: `${p.name}. Arrow keys move it, plus and minus change its size, Delete takes it off.` },
            h('span.lbl', icon(p.icon), p.name),
            h('span.opts', all.map(([w, t]) => h('button', { type: 'button', ariaLabel: `${p.name}, ${w} by ${t}`, title: `${w} × ${t}`, ariaPressed: String(w === o.w && t === o.h), onclick: () => size(o, w, t) }, h('i', { style: `width:${w * 1.7}px;height:${t * 1.9}px` })))),
            button('', () => set(board.list().filter((k) => k.id !== o.id)), { icon: 'x', name: `Take ${p.name} off the page`, small: true, kind: 'off' }),
            h('span.corner', { ariaHidden: 'true' }))
        g.onkeydown = (e) => {
            if (e.target !== g) return
            const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], i = all.findIndex(([w, t]) => w === o.w && t === o.h)
            if (step) {
                // One step often changes nothing, as the others would have to shrink. So on to the next place that works.
                let next
                for (let n = 1; n < 12 && !next; n++) next = place(board.list(), { ...o, x: o.x + step[0] * n, y: o.y + step[1] * n }, sizes, true)
                set(next, o.id)
            } else if (e.key === '+' || e.key === '-') { const s = all[i + (e.key === '+' ? 1 : -1)]; if (s) size(o, ...s) }
            else if (e.key === 'Delete') set(board.list().filter((k) => k.id !== o.id))
            else return
            e.preventDefault()
        }
        g.onpointerdown = (e) => {
            if (e.button || e.target.closest('button')) return
            e.preventDefault()
            g.setPointerCapture(e.pointerId)
            const r = view.getBoundingClientRect(), box = g.parentElement, b = box.getBoundingClientRect(), css = getComputedStyle(view)
            const left = parseFloat(css.paddingLeft), top = parseFloat(css.paddingTop), cw = (r.width - left - parseFloat(css.paddingRight)) / COLS, ch = (r.height - top - parseFloat(css.paddingBottom)) / ROWS
            drag = { o, g, box, from: board.list(), at: '', start: [e.clientX, e.clientY], resize: !!e.target.closest('.corner'), dx: e.clientX - b.left, dy: e.clientY - b.top, r: { x: r.left + left, y: r.top + top, cw, ch }, px: [b.width, b.height] }
            g.classList.add('held')
        }
        g.onpointermove = (e) => {
            if (drag?.g !== g) return
            const { r, from } = drag
            let to
            if (drag.resize) {
                const w = (drag.px[0] + e.clientX - drag.start[0]) / r.cw, t = (drag.px[1] + e.clientY - drag.start[1]) / r.ch
                const [sw, sh] = [...all].sort((a, b) => Math.hypot(a[0] - w, a[1] - t) - Math.hypot(b[0] - w, b[1] - t))[0]
                to = { ...o, w: sw, h: sh, x: Math.min(o.x, COLS - sw + 1), y: Math.min(o.y, ROWS - sh + 1) }
            } else to = { ...o, x: Math.max(1, Math.min(COLS - o.w + 1, 1 + Math.round((e.clientX - drag.dx - r.x) / r.cw))), y: Math.max(1, Math.min(ROWS - o.h + 1, 1 + Math.round((e.clientY - drag.dy - r.y) / r.ch))) }
            const key = [to.x, to.y, to.w, to.h].join()
            if (key === drag.at || !inside(to)) return
            drag.at = key
            // Counted from where the drag began, so the others come back when it moves on.
            const list = place(from, to, sizes)
            g.classList.toggle('no', !list)
            if (list) { drag.list = list; board.set(list, true) }
        }
        g.onpointerup = g.onpointercancel = () => {
            if (drag?.g !== g) return
            const list = drag.list
            drag = null
            g.classList.remove('held', 'no')
            if (list) set(list)
        }
        return g
    }
    function size(o, w, t) { change(o, { w, h: t, x: Math.min(o.x, COLS - w + 1), y: Math.min(o.y, ROWS - t + 1) }) }
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('.veil')) stop() }, on)
    draw()
    return stop
}

// On a phone the first panel has its own place, and the others are tabs: which ones, and in which order.
export function editTabs(board) {
    const list = h('.tablist')
    const draw = () => {
        const on = board.list(), all = [...on, ...board.panels().map((p) => p.key).filter((k) => !on.includes(k))]
        const to = (next) => { board.set(next); draw() }
        list.replaceChildren(...all.map((id) => {
            const i = on.indexOf(id), p = board.info(id)
            return h('.rw', { style: '--c:18px minmax(0,1fr) auto' }, icon(p.icon), h(i < 0 ? 'span.muted' : 'b', p.name, i === 0 && h('small', ' on top')), h('span.acts',
                i > 0 && button('', () => to(on.map((k, n) => (n === i - 1 ? id : n === i ? on[i - 1] : k))), { icon: 'up', name: `${p.name} earlier`, small: true }),
                i < 0 ? button('', () => to([...on, id]), { icon: 'add', name: `Show ${p.name}`, small: true }) : on.length > 1 && button('', () => to(on.filter((k) => k !== id)), { icon: 'x', name: `Hide ${p.name}`, small: true })))
        }))
    }
    draw()
    const d = dialog('Panels on a phone', list, [button('Done', () => d.close(), { icon: 'ok', kind: 'primary' }), button('Reset', () => { board.reset(); draw() }), button('For git', () => gitDialog(board), { icon: 'git' })], { icon: 'edit', width: 420 })
}

function gitDialog(board) {
    const text = JSON.stringify({ layouts: board.json() }, null, 2).replace(/\{\s+"id": ("[^"]+"),\s+"x": (\d+),\s+"y": (\d+),\s+"w": (\d+),\s+"h": (\d+)\s+\}/g, '{ "id": $1, "x": $2, "y": $3, "w": $4, "h": $5 }')
    const area = h('textarea.field', { readOnly: true, rows: 14, value: text, spellcheck: false, ariaLabel: 'The layout as JSON' })
    dialog('The layout for git', [h('p', 'It is saved on the printer already. To make it the start for every new browser and after a new install, put it in planar.json: for all printers, or in one of "printers".'), area], [button('Copy', async () => {
        // Without HTTPS a browser has no clipboard for scripts, only this older way.
        area.select()
        if (navigator.clipboard) await navigator.clipboard.writeText(text)
        else if (!document.execCommand('copy')) throw new Error('This browser does not copy. The text is selected, copy it by hand.')
        toast('Copied')
    }, { icon: 'copy', kind: 'primary' })], { icon: 'git' })
}
