// The layout: 12 by 12 cells, every panel in one of its own sizes, nothing on top of anything else. Only arithmetic.

export const COLS = 12, ROWS = 12

// Panels name their sizes for a wide window, in thirds of 3 columns. A narrow one has steps of 4 columns.
export function sizesFor(sizes, kind) {
    if (kind.startsWith('wide')) return sizes
    const seen = new Set()
    return sizes.map(([w, h]) => [w > 9 ? 12 : w > 3 ? 8 : 4, h]).filter((s) => !seen.has(String(s)) && seen.add(String(s)))
}

export const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
export const inside = (r) => r.x >= 1 && r.y >= 1 && r.x + r.w - 1 <= COLS && r.y + r.h - 1 <= ROWS

// Puts one panel where it is asked for. The others stay if they can, else they move, else they shrink.
// No room for one of them: null. `sizes(id)` gives the allowed sizes of a panel, `whole` allows no shrinking.
export function place(list, me, sizes, whole) {
    if (!inside(me)) return null
    // Only those in the way move, or else all may move up. Rather a few more that move than one that shrinks.
    return room(list, me, sizes, true, true) ?? room(list, me, sizes, true, false)
        ?? (whole ? null : room(list, me, sizes, false, true) ?? room(list, me, sizes, false, false))
}
function room(list, me, sizes, whole, few) {
    const done = [me]
    for (const o of list.filter((i) => i.id !== me.id).sort((a, b) => a.y - b.y || a.x - b.x)) {
        if (!done.some((d) => overlaps(d, o))) { done.push(o); continue }
        const area = o.w * o.h
        const tries = [[o.w, o.h], ...(whole ? [] : sizes(o.id).filter((s) => s[0] * s[1] < area).sort((a, b) => b[0] * b[1] - a[0] * a[1]))]
        const waiting = few ? list.filter((k) => k.id !== o.id && k.id !== me.id && !done.some((d) => d.id === k.id) && !overlaps(k, me)) : []
        let best = null
        for (const [w, h] of tries) {
            for (let y = 1; y <= ROWS - h + 1; y++) for (let x = 1; x <= COLS - w + 1; x++) {
                const r = { id: o.id, x, y, w, h }, far = Math.abs(x - o.x) + Math.abs(y - o.y)
                if (best && far >= best.far) continue
                if (!done.some((d) => overlaps(d, r)) && !waiting.some((k) => overlaps(k, r))) best = { r, far }
            }
            if (best) break
        }
        if (!best) return null
        done.push(best.r)
    }
    return done
}

// Adds a panel: free space first, in its smallest size, from the right. Else the others make room.
export function add(list, id, sizes) {
    const own = [...sizes(id)].sort((a, b) => a[0] * a[1] - b[0] * b[1])
    for (const free of [true, false]) for (const [w, h] of own) for (let x = COLS - w + 1; x >= 1; x--) for (let y = 1; y <= ROWS - h + 1; y++) {
        const me = { id, x, y, w, h }
        if (free && list.some((o) => overlaps(o, me))) continue
        const r = place(list, me, sizes)
        if (r) return r
    }
    return null
}

// A saved layout can name panels that are gone, or sizes that changed. Those go, the rest stays.
export function clean(list, known, sizes) {
    const kept = []
    for (const o of Array.isArray(list) ? list : []) {
        if (!o || !known(o.id) || !inside(o) || !sizes(o.id).some(([w, h]) => w === o.w && h === o.h)) continue
        // Only what stays can be in the way.
        if (!kept.some((k) => k.id === o.id || overlaps(k, o))) kept.push(o)
    }
    return kept
}
