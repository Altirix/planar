// A line chart: axes, areas, a mark, and the values under the pointer.
export const S = ['--s1', '--s2', '--s3', '--s4']

// Canvas does not know light-dark(), an element does.
export function ink(el, value) {
    el.style.outlineColor = value.startsWith('--') ? `var(${value})` : value
    const c = getComputedStyle(el).outlineColor
    el.style.outlineColor = ''
    return c
}

export function chart(planar, { unit = '', y: yText } = {}) {
    const { h } = planar.ui
    const canvas = h('canvas'), tip = h('.tip', { hidden: true }), key = h('.key'), plot = h('.plot', canvas, tip), el = h('.chart', key, plot)
    let data, at = null
    const at_ = (l, x) => { // the value of a line at x, between its points
        let a = 0, b = l.x.length - 1
        if (x < l.x[0] || x > l.x[b]) return null
        while (b - a > 1) { const m = (a + b) >> 1; l.x[m] > x ? b = m : a = m }
        return l.x[b] === l.x[a] ? l.y[a] : l.y[a] + (l.y[b] - l.y[a]) * (x - l.x[a]) / (l.x[b] - l.x[a])
    }
    function draw() {
        const w = plot.clientWidth, H = plot.clientHeight, r = devicePixelRatio || 1
        if (!data || !w || !H) return
        canvas.width = w * r
        canvas.height = H * r
        const c = canvas.getContext('2d'), { lines, x: [x0, x1], y: [y0, y1], bands = [], mark } = data
        c.scale(r, r)
        const L = yText ? 44 : 6, R = w - 14, T = 8, B = H - 24, X = (v) => L + (R - L) * (v - x0) / (x1 - x0), Y = (v) => B - (B - T) * (v - y0) / (y1 - y0)
        const rule = ink(plot, '--rule'), muted = ink(plot, '--muted'), text = ink(plot, '--text')
        c.font = `12px ${getComputedStyle(plot).fontFamily}`
        for (const [a, b] of bands) { c.fillStyle = ink(plot, 'color-mix(in srgb,var(--s3) 18%,transparent)'); c.fillRect(X(a), T, X(b) - X(a), B - T) }
        const steps = (a, b, n) => { const raw = (b - a) / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find((k) => k * p >= raw) * p; return Array.from({ length: Math.floor(b / s + 1e-6) - Math.ceil(a / s - 1e-6) + 1 }, (_, i) => +((Math.ceil(a / s - 1e-6) + i) * s).toFixed(6)) }
        c.lineWidth = 1
        c.strokeStyle = rule
        c.fillStyle = muted
        c.textAlign = 'center'
        for (const v of steps(x0, x1, Math.max(2, Math.min(8, w / 90)))) { const x = Math.round(X(v)) + 0.5; c.beginPath(); c.moveTo(x, T); c.lineTo(x, B); c.stroke(); c.fillText(v, Math.min(x, R - 8), H - 7) }
        c.textAlign = 'right'
        for (const v of steps(y0, y1, Math.max(2, Math.min(5, H / 60)))) { const y = Math.round(Y(v)) + 0.5; c.beginPath(); c.moveTo(L, y); c.lineTo(R, y); c.stroke(); if (yText) c.fillText(yText(v), L - 6, y + 4) }
        c.lineJoin = 'round'
        for (const l of lines) {
            c.beginPath()
            let pen = false
            for (let i = 0; i < l.x.length; i++) { if (l.y[i] == null || l.x[i] < x0 || l.x[i] > x1) { pen = false; continue } pen ? c.lineTo(X(l.x[i]), Y(l.y[i])) : c.moveTo(X(l.x[i]), Y(l.y[i])); pen = true }
            c.strokeStyle = ink(plot, l.color)
            c.lineWidth = 2
            c.setLineDash(l.dash ? [4, 4] : [])
            c.stroke()
            c.setLineDash([])
            if (l.fill) { c.lineTo(X(Math.min(x1, l.x.at(-1))), B); c.lineTo(X(Math.max(x0, l.x[0])), B); c.globalAlpha = 0.14; c.fillStyle = ink(plot, l.color); c.fill(); c.globalAlpha = 1 }
        }
        if (mark) {
            const x = X(mark.x), right = x > R - 120
            c.setLineDash([2, 3]); c.strokeStyle = text; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, T); c.lineTo(x, B); c.stroke(); c.setLineDash([])
            c.fillStyle = text; c.font = `700 13px ${getComputedStyle(plot).fontFamily}`; c.textAlign = right ? 'right' : 'left'; c.fillText(mark.text, x + (right ? -7 : 7), T + 12)
        }
        tip.hidden = at == null || at < L || at > R
        if (tip.hidden) return
        const v = x0 + (x1 - x0) * (at - L) / (R - L)
        c.strokeStyle = text; c.lineWidth = 1; c.beginPath(); c.moveTo(at, T); c.lineTo(at, B); c.stroke()
        const show = data.show ?? ((n) => (Math.abs(n) >= 1000 ? n.toExponential(1) : +n.toPrecision(3)))
        tip.replaceChildren(h('b', `${+v.toFixed(1)} ${unit}`), ...lines.map((l) => { const n = at_(l, v); return n == null ? '' : h('span', h('i', { style: `--c:var(${l.color})` }), `${l.name} ${show(n)}`) }))
        tip.style.left = Math.min(w - tip.offsetWidth - 4, Math.max(4, at > w / 2 ? at - tip.offsetWidth - 12 : at + 12)) + 'px'
    }
    plot.onpointermove = plot.onpointerdown = (e) => { at = e.clientX - plot.getBoundingClientRect().left; draw() }
    plot.onpointerleave = () => { at = null; draw() }
    const size = new ResizeObserver(draw)
    size.observe(plot)
    const theme = matchMedia('(prefers-color-scheme: dark)')
    theme.addEventListener('change', draw, { signal: planar.signal })
    planar.onClose(() => size.disconnect())
    return {
        el,
        // { lines: [{ name, x, y, color, fill, dash }], x: [from, to], y: [from, to], bands: [[from, to]], mark: { x, text } }
        set(d) { data = d; key.replaceChildren(...d.lines.map((l) => h('span', h('i' + (l.dash ? '.dash' : ''), { style: `--c:var(${l.color})` }), l.name)), ...(d.bandName ? [h('span', h('i', { style: '--c:var(--s3)' }), d.bandName)] : [])); draw() },
    }
}

// Rows of values as a picture, dark to bright on a log scale. `cells[row][column]`, the first row at the bottom.
export function heat(canvas, cells) {
    const rows = cells.length, cols = cells[0]?.length ?? 0
    if (!cols) return
    canvas.width = cols
    canvas.height = rows
    const c = canvas.getContext('2d'), img = c.createImageData(cols, rows), logs = cells.map((r) => r.map((v) => Math.log10(Math.max(v, 1e-9)))), all = logs.flat().sort((a, b) => a - b)
    const low = all[Math.floor(all.length * 0.3)], high = all.at(-1), stops = [[11, 12, 9], [22, 74, 84], [51, 140, 237], [236, 237, 231]]
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const v = Math.max(0, Math.min(0.9999, (logs[y][x] - low) / (high - low || 1))) * 3, i = Math.floor(v), f = v - i, p = ((rows - 1 - y) * cols + x) * 4
        for (let k = 0; k < 3; k++) img.data[p + k] = stops[i][k] + (stops[i + 1][k] - stops[i][k]) * f
        img.data[p + 3] = 255
    }
    c.putImageData(img, 0, 0)
}
