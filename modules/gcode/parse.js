// Reads a G-code file piece by piece into flat lists, a point for each move. Runs in a worker, and in Node for the tests.
export const KINDS = ['Walls', 'Infill', 'Top', 'Support', 'Other', 'Travel']
const WALL = 0, INFILL = 1, TOP = 2, SUPPORT = 3, OTHER = 4, TRAVEL = 5
const kindOf = (t) => (/support/i.test(t) ? SUPPORT : /top|bottom|ironing|skin/i.test(t) ? TOP : /infill|fill/i.test(t) ? INFILL : /wall|perimeter/i.test(t) ? WALL : OTHER)
const AREA = Math.PI * (1.75 / 2) ** 2

export function parser() {
    let size = 1 << 16, n = 0
    // Where a move ends, how fast (mm/s), how much filament (0.25 mm³/s), what for, with which tool, and which byte of the file.
    const P = { x: new Float32Array(size), y: new Float32Array(size), speed: new Uint16Array(size), flow: new Uint8Array(size), kind: new Uint8Array(size), tool: new Uint8Array(size), byte: new Uint32Array(size) }
    const layers = [] // { z, from, to, mm, tools }
    let x = 0, y = 0, z = 0, e = 0, f = 1500, relative = false, relativeE = false, kind = OTHER, tool = 0, marked = false, open = false, layer = null, at = 0, rest = new Uint8Array(0), box = [Infinity, Infinity, -Infinity, -Infinity]

    function point(nx, ny, k, flow) {
        if (n === size) { size *= 2; for (const key in P) { const bigger = new P[key].constructor(size); bigger.set(P[key]); P[key] = bigger } }
        P.x[n] = nx; P.y[n] = ny; P.speed[n] = Math.min(65535, f / 60); P.flow[n] = Math.min(255, flow * 4); P.kind[n] = k; P.tool[n] = tool; P.byte[n] = at
        n++
    }
    function begin() {
        if (layer) layer.to = n
        // The first point is where the last layer ended.
        layer = { z, from: n, to: n, mm: 0, tool }
        point(x, y, TRAVEL, 0)
        layers.push(layer)
        open = false
    }
    function move(nx, ny, nz, de) {
        const d = Math.hypot(nx - x, ny - y), pushes = de > 0 && d > 0
        z = nz
        // Slicers mark their layers. Without marks, a new height that gets filament is one.
        if (pushes && (!layer || open || (!marked && Math.abs(z - layer.z) > 0.04))) begin()
        if (layer && d > 0) {
            if (pushes) { if (layer.mm === 0) { layer.z = z; layer.tool = tool } layer.mm += d; box = [Math.min(box[0], nx), Math.min(box[1], ny), Math.max(box[2], nx), Math.max(box[3], ny)] }
            point(nx, ny, pushes ? kind : TRAVEL, pushes ? (de * AREA) / (d / (f / 60)) : 0)
        }
        x = nx; y = ny
    }
    const num = (s, c) => { const i = s.indexOf(c); if (i < 0) return NaN; return parseFloat(s.slice(i + 1)) }
    function line(text) {
        let s = text.trim()
        if (!s) return
        if (s[0] === ';') {
            const t = /^; ?(?:TYPE|FEATURE): ?(.*)/.exec(s)
            if (t) kind = kindOf(t[1])
            else if (/^; ?(LAYER_CHANGE|CHANGE_LAYER)\b|^;LAYER:-?\d/.test(s)) { marked = true; open = true }
            return
        }
        const c = s.indexOf(';')
        if (c >= 0) s = s.slice(0, c)
        const g = /^([GMT])(\d+)(?!\.)\b/i.exec(s)
        if (!g) { const t = /^(?:SELECT_TOOL|ACTIVATE_EXTRUDER)\b.*?(?:\bT=|EXTRUDER=extruder)(\d*)/i.exec(s); if (t) tool = +t[1] || 0; return }
        const code = g[1].toUpperCase() + +g[2]
        if (code === 'G1' || code === 'G0' || code === 'G2' || code === 'G3') {
            s = s.toUpperCase()
            const X = num(s, 'X'), Y = num(s, 'Y'), Z = num(s, 'Z'), E = num(s, 'E'), F = num(s, 'F')
            if (F > 0) f = F
            const nx = X === X ? (relative ? x + X : X) : x, ny = Y === Y ? (relative ? y + Y : Y) : y, nz = Z === Z ? (relative ? z + Z : Z) : z
            let de = 0
            if (E === E) { de = relativeE || relative ? E : E - e; e = relativeE || relative ? e + E : E }
            const I = num(s, 'I'), J = num(s, 'J')
            if (code < 'G2' || !(I === I || J === J)) return move(nx, ny, nz, de)
            const cx = x + (I || 0), cy = y + (J || 0), r = Math.hypot(x - cx, y - cy), a = Math.atan2(y - cy, x - cx)
            let turn = Math.atan2(ny - cy, nx - cx) - a
            if (code === 'G2' ? turn >= -1e-9 : turn <= 1e-9) turn += code === 'G2' ? -2 * Math.PI : 2 * Math.PI
            const steps = Math.max(1, Math.min(90, Math.ceil(Math.abs(turn) * r / 0.8))), z0 = z
            for (let i = 1; i <= steps; i++) i === steps ? move(nx, ny, nz, de / steps) : move(cx + r * Math.cos(a + turn * i / steps), cy + r * Math.sin(a + turn * i / steps), z0 + (nz - z0) * i / steps, de / steps)
        } else if (code === 'G90') relative = false
        else if (code === 'G91') relative = true
        else if (code === 'M82') relativeE = false
        else if (code === 'M83') relativeE = true
        else if (code === 'G92') { const E = num(s.toUpperCase(), 'E'); if (E === E) e = E } else if (code[0] === 'T') tool = +g[2]
    }
    const text = new TextDecoder('latin1')
    return {
        // Any piece of the file, in order.
        push(bytes) {
            const all = new Uint8Array(rest.length + bytes.length)
            all.set(rest); all.set(bytes, rest.length)
            let from = 0
            for (let i; (i = all.indexOf(10, from)) >= 0; from = i + 1) { line(text.decode(all.subarray(from, i))); at += i + 1 - from }
            rest = all.slice(from)
        },
        end() {
            if (rest.length) line(text.decode(rest))
            if (layer) layer.to = n
            // A mark at the end of a file, or a wipe, is no layer.
            const real = layers.filter((l) => l.mm > 0)
            for (const k in P) P[k] = P[k].slice(0, n)
            return { points: P, layers: real, box, count: n }
        },
    }
}
