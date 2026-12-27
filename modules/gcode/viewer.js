// The drawing: the print up to a layer as faint walls, and that layer in full. Turned by dragging, no 3D library.
import { KINDS } from './parse.js'

export const COLORS = ['#dc9216', '#e76624', '#12a883', '#8b7bd8', '#4b8df0', '#8b8d82']
const RAMP = ['#3b5bdb', '#2f9ec4', '#3fb765', '#d9b23a', '#e76624', '#e5484d']
const TRAVEL = 5
// The last file stays, so the tab, the page and the next visit share it.
let last = null

// Reads a file. `progress` gets 0 to 1. Asking again for the same file joins the one that runs.
export function load(planar, path, stamp, progress = () => {}) {
    const key = planar.url + path + stamp
    if (last?.key !== key) {
        last?.worker.terminate()
        const worker = new Worker(new URL('worker.js', import.meta.url), { type: 'module' }), mine = last = { key, worker, heard: new Set() }
        mine.done = new Promise((ok, no) => {
            worker.onmessage = ({ data: d }) => { if (d.model) { worker.terminate(); ok(mine.model = d.model) } else if (d.error) no(new Error(d.error)); else for (const f of mine.heard) f(d.part) }
            worker.onerror = () => no(new Error('The file could not be read'))
        })
        worker.postMessage(new URL(planar.file(path), location.href).href)
        mine.done.catch(() => { if (last === mine) last = null })
    }
    last.heard.add(progress)
    return last.done
}
export const known = (planar, path, stamp) => (last?.key === planar.url + path + stamp ? last.model : null)

export function viewer(planar, canvas) {
    const c = canvas.getContext('2d'), under = document.createElement('canvas'), u = under.getContext('2d')
    const v = { model: null, layer: 0, to: Infinity, mode: 'line', yaw: -0.7, pitch: 0.62, zoom: 1, pan: [0, 0], nozzle: false, color: (t) => toolColor(t) }
    let w = 0, h = 0, r = 1, base = '', frame = 0, busy = false
    const job = planar.job(), toolColor = (t) => job.filament(t).color ?? ['#4b8df0', '#dc9216', '#3fb765', '#e5484d', '#8b7bd8', '#a3a599'][t % 6]
    const bed = () => { const t = planar.status.toolhead, b = v.model?.box ?? [0, 0, 200, 200]; return t?.axis_maximum ? [t.axis_minimum[0], t.axis_minimum[1], t.axis_maximum[0], t.axis_maximum[1]] : [Math.min(0, b[0]), Math.min(0, b[1]), Math.max(200, b[2]), Math.max(200, b[3])] }

    // How a place on the bed lands on the canvas.
    function camera() {
        const [a, b, d, e] = v.model.box, top = v.model.layers.at(-1).z, cx = (a + d) / 2, cy = (b + e) / 2, s = Math.sin(v.pitch), k = Math.cos(v.pitch), ca = Math.cos(v.yaw), sa = Math.sin(v.yaw)
        const span = Math.hypot(d - a, e - b) + 10, scale = Math.min(w / span, h / (span * s + top * k)) * 0.94 * v.zoom
        const ox = w / 2 + v.pan[0], oy = h / 2 + v.pan[1] + top * k * scale / 2
        return { scale, X: (x, y) => ox + ((x - cx) * ca - (y - cy) * sa) * scale, Y: (x, y, z) => oy - (((x - cx) * sa + (y - cy) * ca) * s + z * k) * scale }
    }
    function grid(g, m) {
        const [a, b, d, e] = bed(), line = (x0, y0, x1, y1) => { g.moveTo(m.X(x0, y0), m.Y(x0, y0, 0)); g.lineTo(m.X(x1, y1), m.Y(x1, y1, 0)) }, step = Math.max(d - a, e - b) > 160 ? 50 : 20
        g.beginPath()
        for (let x = a; x <= d + 0.1; x += step) line(x, b, x, e)
        for (let y = b; y <= e + 0.1; y += step) line(a, y, d, y)
        line(d, b, d, e); line(a, e, d, e)
        g.strokeStyle = '#2e3029'; g.lineWidth = 1; g.stroke()
    }
    // What is below, only its walls and only as many layers as can be told apart. While it is turned, fewer.
    function below(m) {
        const { points: P, layers } = v.model, room = busy ? 9000 : 90000
        const many = Math.min(v.layer, busy ? 14 : 70), pick = Array.from({ length: many }, (_, i) => Math.floor(i * v.layer / many))
        const each = Math.max(400, room / Math.max(1, many))
        for (const [i, l] of pick.entries()) {
            const { from, to, z, tool } = layers[l]
            u.beginPath()
            let left = each, up = true
            for (let p = from + 1; p < to && left > 0; p++) {
                if (P.kind[p] !== 0) { up = true; continue }
                if (up) u.moveTo(m.X(P.x[p - 1], P.y[p - 1]), m.Y(P.x[p - 1], P.y[p - 1], z))
                up = false
                u.lineTo(m.X(P.x[p], P.y[p]), m.Y(P.x[p], P.y[p], z))
                left--
            }
            u.globalAlpha = 0.16 + 0.34 * (i + 1) / many
            u.strokeStyle = toolColor(tool); u.lineWidth = 1; u.stroke()
        }
        u.globalAlpha = 1
    }
    const color = (P, p) => (P.kind[p] === TRAVEL ? COLORS[TRAVEL] : v.mode === 'line' ? COLORS[P.kind[p]] : v.mode === 'tool' ? toolColor(P.tool[p]) : RAMP[Math.min(5, Math.floor((v.mode === 'speed' ? P.speed[p] / v.most.speed : P.flow[p] / v.most.flow) * 5.999))])
    function draw() {
        frame = 0
        if (!v.model || !w) return
        const m = camera(), { points: P, layers } = v.model, l = layers[v.layer], key = [w, h, r, v.layer, v.yaw, v.pitch, v.zoom, v.pan, busy, bed(), ...new Set(layers.map((x) => toolColor(x.tool)))].join()
        if (key !== base) {
            base = key
            under.width = w * r; under.height = h * r
            u.scale(r, r)
            u.lineJoin = 'round'
            grid(u, m)
            below(m)
        }
        c.setTransform(1, 0, 0, 1, 0, 0)
        c.clearRect(0, 0, canvas.width, canvas.height)
        c.drawImage(under, 0, 0)
        c.scale(r, r)
        const end = Math.min(l.to, Math.max(l.from + 1, v.to)), wide = Math.max(1.2, Math.min(5, 0.42 * m.scale))
        c.lineJoin = c.lineCap = 'round'
        // Lines of one colour in one go, that is what makes it fast.
        const paths = new Map()
        for (let p = l.from + 1; p < end; p++) {
            const k = color(P, p), same = p > l.from + 1 && color(P, p - 1) === k
            let q = paths.get(k)
            if (!q) paths.set(k, q = { path: new Path2D(), travel: P.kind[p] === TRAVEL })
            if (!same) q.path.moveTo(m.X(P.x[p - 1], P.y[p - 1]), m.Y(P.x[p - 1], P.y[p - 1], l.z))
            q.path.lineTo(m.X(P.x[p], P.y[p]), m.Y(P.x[p], P.y[p], l.z))
        }
        for (const [k, q] of [...paths].sort((a, b) => b[1].travel - a[1].travel)) { c.globalAlpha = q.travel ? 0.45 : 1; c.lineWidth = q.travel ? 1 : wide; c.strokeStyle = k; c.stroke(q.path) }
        c.globalAlpha = 1
        if (v.nozzle && end > l.from) {
            const x = m.X(P.x[end - 1], P.y[end - 1]), y = m.Y(P.x[end - 1], P.y[end - 1], l.z)
            c.fillStyle = '#ecede7'
            c.beginPath(); c.moveTo(x, y); c.lineTo(x - 7, y - 12); c.lineTo(x - 7, y - 24); c.lineTo(x + 7, y - 24); c.lineTo(x + 7, y - 12); c.fill()
        }
    }
    v.draw = () => { frame ||= requestAnimationFrame(draw) }
    v.show = (model) => {
        v.model = model
        const P = model.points
        // The fastest hundredth would take the colours from the rest.
        const most = (a, f) => { const s = []; for (let i = 0, step = Math.max(1, a.length >> 14); i < a.length; i += step) if (P.kind[i] !== TRAVEL) s.push(a[i]); s.sort((q, t) => q - t); return Math.max(f, s[Math.floor(s.length * 0.99)] ?? f) }
        v.most = { speed: most(P.speed, 10), flow: most(P.flow, 4) }
        base = ''
        v.draw()
    }
    // The layer and the move that a byte of the file belongs to.
    v.find = (byte) => {
        const { points: P, layers } = v.model
        let a = 0, b = P.byte.length
        while (a < b) { const q = (a + b) >> 1; if (P.byte[q] < byte) a = q + 1; else b = q }
        let l = layers.findIndex((x) => x.to > a)
        if (l < 0) l = layers.length - 1
        return { layer: l, to: a }
    }

    // ---- Turning, moving, zooming
    const down = new Map()
    let settle
    const change = () => { busy = true; clearTimeout(settle); settle = setTimeout(() => { busy = false; v.draw() }, 180); v.draw() }
    canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); down.set(e.pointerId, [e.offsetX, e.offsetY]) }
    canvas.onpointerup = canvas.onpointercancel = (e) => down.delete(e.pointerId)
    canvas.onpointermove = (e) => {
        const p = down.get(e.pointerId)
        if (!p) return
        const dx = e.offsetX - p[0], dy = e.offsetY - p[1]
        if (down.size > 1) {
            const o = [...down].find(([id]) => id !== e.pointerId)[1], before = Math.hypot(p[0] - o[0], p[1] - o[1]), after = Math.hypot(e.offsetX - o[0], e.offsetY - o[1])
            v.zoom = Math.max(0.5, Math.min(40, v.zoom * after / Math.max(1, before)))
            v.pan = [v.pan[0] + dx / 2, v.pan[1] + dy / 2]
        } else if (e.shiftKey || e.buttons & 6) v.pan = [v.pan[0] + dx, v.pan[1] + dy]
        else { v.yaw += dx * 0.008; v.pitch = Math.max(0.1, Math.min(Math.PI / 2, v.pitch + dy * 0.006)) }
        down.set(e.pointerId, [e.offsetX, e.offsetY])
        change()
    }
    canvas.oncontextmenu = (e) => e.preventDefault()
    canvas.addEventListener('wheel', (e) => {
        e.preventDefault()
        const z = Math.max(0.5, Math.min(40, v.zoom * Math.exp(-e.deltaY * 0.0015))), k = z / v.zoom, mx = e.offsetX - w / 2, my = e.offsetY - h / 2
        v.pan = [mx - (mx - v.pan[0]) * k, my - (my - v.pan[1]) * k]
        v.zoom = z
        change()
    }, { passive: false })
    v.reset = (above) => { v.zoom = 1; v.pan = [0, 0]; v.yaw = above ? 0 : -0.7; v.pitch = above ? Math.PI / 2 : 0.62; v.draw() }
    canvas.ondblclick = () => v.reset(v.pitch > 1.5)

    const size = new ResizeObserver(() => {
        w = canvas.clientWidth; h = canvas.clientHeight; r = Math.min(2, devicePixelRatio || 1)
        canvas.width = w * r; canvas.height = h * r
        draw()
    })
    size.observe(canvas)
    job.on(() => { base = ''; v.draw() })
    v.end = () => { size.disconnect(); cancelAnimationFrame(frame); clearTimeout(settle) }
    return v
}
export { KINDS }
