// All thermometers over 20 minutes, with what each was at the pointer.
import { FIELDS, HEATS, setTarget, thermometers } from './data.js'

const COLORS = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6', '--s7', '--s8']

export function chartDialog(planar, all, label, first) {
    const { button, clock, dialog, h, number, put } = planar.ui
    const list = thermometers(planar.status).sort((a, b) => /^temperature_/.test(a) - /^temperature_/.test(b) || a.localeCompare(b, undefined, { numeric: true }))
    // Eight colors can be told apart. More lines than that are gray, and start switched off.
    const on = new Set(planar.store.get('chart') ?? list.filter((o) => planar.status[o].target > 0).slice(0, 5))
    on.add(first)
    const color = (o) => { const i = list.indexOf(o); return i < 8 ? `var(${COLORS[i]})` : 'var(--muted)' }
    const canvas = h('canvas', { role: 'img', ariaLabel: 'Temperatures of the last 20 minutes' }), tip = h('.tip', { hidden: true }), box = h('.plot.equip', canvas, tip)
    const rows = list.map((o) => {
        const now = h('b'), key = h('button.key', { type: 'button', style: `--c:${color(o)}`, title: 'In the chart', ariaPressed: String(on.has(o)), onclick: () => { on.has(o) ? on.delete(o) : on.add(o); key.ariaPressed = String(on.has(o)); planar.store.set('chart', [...on]); draw() } }, h('i'), h('span.ell', label(o)))
        const goal = HEATS.test(o) ? number(label(o) + ' target', (v) => setTarget(planar, o, v), { min: 0, step: 5, unit: '°C' }) : h('span')
        return { o, now, goal, e: h('.srow', key, now, goal) }
    })
    const d = dialog('Temperatures', h('.temps', box, h('.srows', rows.map((r) => r.e))), [], { icon: 'heat', width: 1000 })
    let at = null
    const paint = document.createElement('canvas').getContext('2d')
    function draw() {
        const w = canvas.clientWidth, height = canvas.clientHeight, r = devicePixelRatio || 1
        if (!w) return
        canvas.width = w * r
        canvas.height = height * r
        const c = canvas.getContext('2d'), css = getComputedStyle(box)
        // A canvas does not know light-dark(), an element does.
        const ink = (v) => { box.style.outlineColor = v; const x = getComputedStyle(box).outlineColor; box.style.outlineColor = ''; paint.fillStyle = x; return paint.fillStyle }
        c.scale(r, r)
        const lines = list.filter((o) => on.has(o) && all[o]?.t.length)
        let top = 50
        for (const o of lines) for (let i = 0; i < all[o].t.length; i++) top = Math.max(top, all[o].t[i] ?? 0, all[o].goal[i] ?? 0)
        const step = top > 200 ? 100 : top > 100 ? 50 : 25
        top = Math.ceil(top * 1.05 / step) * step
        const L = 40, B = height - 24, X = (i) => L + (w - L - 8) * i / 1199, Y = (v) => B - (B - 8) * v / top
        c.font = `12px ${css.fontFamily}`
        c.fillStyle = '#a3a599'
        c.strokeStyle = '#2a2c26'
        c.textAlign = 'right'
        for (let v = 0; v <= top; v += step) { c.beginPath(); c.moveTo(L, Math.round(Y(v)) + 0.5); c.lineTo(w - 8, Math.round(Y(v)) + 0.5); c.stroke(); c.fillText(v + '°', L - 6, Y(v) + 4) }
        c.textAlign = 'center'
        for (const m of [15, 10, 5]) c.fillText(`−${m} min`, X(1199 - m * 60), height - 7)
        c.lineJoin = 'round'
        for (const o of lines) {
            const s = all[o], n = s.t.length, every = Math.max(1, Math.floor(1200 / w)), off = 1200 - n
            const line = (v, dash) => {
                c.setLineDash(dash)
                c.beginPath()
                let pen = false
                for (let i = 0; i < n; i += every) { if (v[i] == null || (dash.length && !v[i])) { pen = false; continue } pen ? c.lineTo(X(i + off), Y(v[i])) : c.moveTo(X(i + off), Y(v[i])); pen = true }
                c.stroke()
            }
            c.strokeStyle = ink(color(o))
            c.globalAlpha = 0.6; c.lineWidth = 1; line(s.goal, [5, 4])
            c.globalAlpha = 1; c.lineWidth = 2; line(s.t, [])
        }
        c.setLineDash([])
        tip.hidden = at == null
        if (at == null) return
        const i = Math.max(0, Math.min(1199, Math.round((at - L) / (w - L - 8) * 1199)))
        c.strokeStyle = '#ecede7'; c.globalAlpha = 0.5; c.lineWidth = 1
        c.beginPath(); c.moveTo(X(i), 8); c.lineTo(X(i), B); c.stroke()
        tip.replaceChildren(h('b', clock(Date.now() - (1199 - i) * 1000, true)), ...lines.map((o) => { const v = all[o].t[all[o].t.length - 1200 + i]; return h('span', h('i', { style: `--c:${color(o)}` }), label(o), h('em', v == null ? '–' : v.toFixed(1) + '°')) }))
        tip.style.left = Math.max(4, Math.min(w - tip.offsetWidth - 4, X(i) > w / 2 ? X(i) - tip.offsetWidth - 12 : X(i) + 12)) + 'px'
    }
    canvas.onpointermove = canvas.onpointerdown = (e) => { at = e.offsetX; draw() }
    canvas.onpointerleave = () => { at = null; draw() }
    planar.watch(FIELDS, (s) => rows.forEach(({ o, now, goal }) => { put(now, s[o]?.temperature == null ? '–' : s[o].temperature.toFixed(1) + '°'); goal.set?.(Math.round(s[o]?.target ?? 0)) }), d.signal)
    const timer = setInterval(draw, 1000), size = new ResizeObserver(draw)
    size.observe(canvas)
    d.signal.addEventListener('abort', () => { clearInterval(timer); size.disconnect() })
    draw()
}
