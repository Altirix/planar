import test from 'node:test'
import assert from 'node:assert/strict'
import { add, clean, inside, overlaps, place, sizesFor } from '../core/grid.js'

const SIZES = { a: [[6, 6], [9, 8], [12, 8]], b: [[3, 4], [6, 4], [9, 4]], c: [[3, 3], [3, 6], [6, 3]], d: [[3, 2], [6, 2]], e: [[3, 3], [3, 5], [6, 6]], f: [[3, 5], [6, 5]] }
const legal = (l, sizes) => l.every(inside) && l.every((a, i) => l.slice(0, i).every((b) => !overlaps(a, b))) && l.every((o) => sizes(o.id).some(([w, h]) => w === o.w && h === o.h))

for (const kind of ['wide', 'narrow']) test(`3000 random changes stay legal, ${kind}`, () => {
    const sizes = (id) => sizesFor(SIZES[id], kind), ids = Object.keys(SIZES)
    let seed = 7, list = [], done = 0
    const r = (n) => (seed = (seed * 16807) % 2147483647) % n
    for (let i = 0; i < 3000; i++) {
        const id = ids[r(ids.length)], there = list.some((o) => o.id === id)
        let next
        if (!there) next = add(list, id, sizes)
        else if (r(6) === 0) next = list.filter((o) => o.id !== id)
        else { const [w, h] = sizes(id)[r(sizes(id).length)]; next = place(list, { id, x: 1 + r(12), y: 1 + r(12), w, h }, sizes) }
        if (!next) continue
        assert.ok(legal(next, sizes), JSON.stringify(next))
        if (there && r(6) !== 0) assert.ok(next.length >= list.length - 1)
        list = next
        done++
    }
    assert.ok(done > 500)
})

test('a panel that fits is not moved by another one', () => {
    const sizes = (id) => SIZES[id], a = { id: 'a', x: 1, y: 1, w: 6, h: 6 }
    assert.deepEqual(place([a], { id: 'd', x: 7, y: 1, w: 3, h: 2 }, sizes).find((o) => o.id === 'a'), a)
})

test('a saved layout loses what is gone, wrong or on top', () => {
    const ok = { id: 'a', x: 1, y: 1, w: 6, h: 6 }
    const l = [ok, { id: 'gone', x: 1, y: 1, w: 3, h: 3 }, { id: 'b', x: 1, y: 1, w: 3, h: 4 }, { id: 'c', x: 11, y: 1, w: 3, h: 3 }, { id: 'd', x: 7, y: 1, w: 4, h: 2 }, null]
    assert.deepEqual(clean(l, (id) => id in SIZES, (id) => SIZES[id] ?? []), [ok])
    assert.deepEqual(clean('rubbish', () => true, () => []), [])
})
