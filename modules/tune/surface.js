// A mesh as a surface, seen from the front right corner. Between the measured points it is smoothed for the eye only.
export function surface(canvas, points, middle, half, color, area) {
    const W = canvas.clientWidth, H = canvas.clientHeight, r = devicePixelRatio || 1
    if (!W || !H) return
    canvas.width = W * r
    canvas.height = H * r
    const c = canvas.getContext('2d'), n = 22, rows = points.length, cols = points[0].length
    c.scale(r, r)
    const smooth = (t) => t * t * (3 - 2 * t)
    const at = (u, v) => { const x = u * (cols - 1), y = v * (rows - 1), i = Math.min(cols - 2, Math.floor(x)), j = Math.min(rows - 2, Math.floor(y)), a = smooth(x - i), b = smooth(y - j), p = points; return cols < 2 || rows < 2 ? p[0][0] : (p[j][i] * (1 - a) + p[j][i + 1] * a) * (1 - b) + (p[j + 1][i] * (1 - a) + p[j + 1][i + 1] * a) * b }
    const wide = Math.max(0.4, Math.min(2.5, (area.max_x - area.min_x) / (area.max_y - area.min_y) || 1)), sx = wide > 1 ? 1 : wide, sy = wide > 1 ? 1 / wide : 1
    const size = Math.min(W / 1.8, H / 1.35), cx = W / 2, cy = H / 2, k = size * 0.22
    const pos = (u, v) => { const x = (u - 0.5) * sx, y = (v - 0.5) * sy, z = (at(u, v) - middle) / half; return [cx + (x + y) * size * 0.86, cy + (x - y) * size * 0.43 - z * k] }
    c.lineWidth = 0.7
    c.strokeStyle = '#0b0c09'
    // From the back to the front, so the front covers it.
    for (let v = n - 1; v >= 0; v--) for (let u = 0; u < n; u++) {
        const p = [[u, v], [u + 1, v], [u + 1, v + 1], [u, v + 1]].map(([a, b]) => pos(a / n, b / n))
        c.beginPath()
        p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.closePath()
        c.fillStyle = `rgb(${color(Math.max(-1, Math.min(1, (at((u + 0.5) / n, (v + 0.5) / n) - middle) / half)))})`
        c.fill()
        c.stroke()
    }
}
