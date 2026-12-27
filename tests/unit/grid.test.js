// The layout's arithmetic by example, core/grid.js. tests/grid.test.js throws random changes at the same functions.
import test from 'node:test'
import assert from 'node:assert/strict'
import { add, clean, inside, overlaps, place, sizesFor } from '../../core/grid.js'

const at = (id, x, y, w, h) => ({ id, x, y, w, h })
const by = (list) => list && Object.fromEntries(list.map((o) => [o.id, [o.x, o.y, o.w, o.h]]))
// Every panel may be as it is now, and what is listed here.
const sizes = (more) => (id) => more[id] ?? []

test('sizes: thirds stay in a wide window, a narrow one has steps of 4 columns, each size once', () => {
    const all = [[3, 3], [6, 3], [9, 3], [12, 3], [6, 5]]
    assert.equal(sizesFor(all, 'wide'), all)
    assert.deepEqual(sizesFor(all, 'narrow'), [[4, 3], [8, 3], [12, 3], [8, 5]])
})

test('inside: up to each edge and not over it', () => {
    assert.ok(inside(at('a', 1, 1, 12, 12)))
    assert.ok(inside(at('a', 10, 10, 3, 3)))
    for (const r of [[0, 1, 3, 3], [1, 0, 3, 3], [11, 1, 3, 3], [1, 11, 3, 3]]) assert.ok(!inside(at('a', ...r)), String(r))
})

test('overlaps: next to each other is not on top', () => {
    const a = at('a', 4, 4, 3, 3)
    for (const r of [[1, 4, 3, 3], [7, 4, 3, 3], [4, 1, 3, 3], [4, 7, 3, 3]]) assert.ok(!overlaps(a, at('b', ...r)) && !overlaps(at('b', ...r), a), String(r))
    for (const r of [[2, 4, 3, 3], [6, 4, 3, 3], [4, 2, 3, 3], [4, 6, 3, 3], [5, 5, 1, 1]]) assert.ok(overlaps(a, at('b', ...r)) && overlaps(at('b', ...r), a), String(r))
})

test('place: outside of the grid is refused', () => assert.equal(place([], at('a', 11, 1, 3, 3), sizes({})), null))

test('place: the panel itself moves, and is not in its own way', () => {
    assert.deepEqual(by(place([at('a', 1, 1, 6, 6)], at('a', 3, 1, 6, 6), sizes({}))), { a: [3, 1, 6, 6] })
})

test('place: what is in the way goes to the nearest free place, the rest stays', () => {
    const list = [at('a', 1, 1, 3, 3), at('b', 4, 1, 3, 3), at('c', 10, 10, 3, 3)]
    assert.deepEqual(by(place(list, at('a', 4, 1, 3, 3), sizes({}))), { a: [4, 1, 3, 3], b: [1, 1, 3, 3], c: [10, 10, 3, 3] })
    assert.deepEqual(by(place(list, at('n', 1, 1, 3, 3), sizes({}))), { n: [1, 1, 3, 3], a: [1, 4, 3, 3], b: [4, 1, 3, 3], c: [10, 10, 3, 3] }, 'down is nearer than behind b')
    assert.deepEqual(by(place([at('a', 10, 10, 3, 3)], at('n', 10, 10, 3, 3), sizes({}))).a, [10, 7, 3, 3], 'and up at the edge')
})

test('place: one that moves does not push others that are not in the way', () => {
    const list = [at('a', 1, 1, 6, 3), at('b', 1, 4, 6, 3)]
    assert.deepEqual(by(place(list, at('n', 1, 1, 6, 3), sizes({}))), { n: [1, 1, 6, 3], a: [7, 1, 6, 3], b: [1, 4, 6, 3] })
})

test('place: when there is no room for that, all may move before one shrinks', () => {
    // Below n there are 2 free rows, c, and 3 more. b needs 4, so c goes down.
    const list = [at('b', 1, 1, 12, 4), at('c', 1, 7, 12, 3)], can = sizes({ b: [[12, 4], [12, 2]], c: [[12, 3], [12, 2]] })
    assert.deepEqual(by(place(list, at('n', 1, 1, 12, 4), can)), { n: [1, 1, 12, 4], b: [1, 5, 12, 4], c: [1, 9, 12, 3] })
})

test('place: it shrinks as little as it must, and "whole" allows none of it', () => {
    const list = [at('b', 1, 1, 12, 8)], can = sizes({ b: [[12, 2], [12, 8], [12, 4], [12, 6]] }), me = at('n', 1, 1, 12, 6)
    assert.deepEqual(by(place(list, me, can)), { n: [1, 1, 12, 6], b: [1, 7, 12, 6] })
    assert.equal(place(list, me, can, true), null)
    assert.equal(place(list, me, sizes({ b: [[12, 8]] })), null, 'no size fits')
    assert.equal(place(list, me, sizes({ b: [[12, 8], [12, 9]] })), null, 'it never grows')
})

test('add: free space first, the smallest size, from the right and the top', () => {
    const can = sizes({ n: [[6, 6], [3, 3], [3, 4]] })
    assert.deepEqual(by(add([], 'n', can)), { n: [10, 1, 3, 3] })
    assert.deepEqual(by(add([at('a', 10, 1, 3, 9)], 'n', can)), { n: [10, 10, 3, 3], a: [10, 1, 3, 9] })
    assert.deepEqual(by(add([at('a', 10, 1, 3, 12)], 'n', can)), { n: [7, 1, 3, 3], a: [10, 1, 3, 12] })
    assert.deepEqual(by(add([at('a', 4, 1, 9, 12)], 'n', can)), { n: [1, 1, 3, 3], a: [4, 1, 9, 12] })
})

test('add: a full grid makes room, or says that it can\'t', () => {
    const full = [at('a', 1, 1, 12, 12)]
    assert.deepEqual(by(add(full, 'n', sizes({ n: [[3, 3]], a: [[12, 12], [9, 12]] }))), { n: [10, 1, 3, 3], a: [1, 1, 9, 12] })
    assert.equal(add(full, 'n', sizes({ n: [[3, 3]], a: [[12, 12]] })), null)
})

test('clean: a saved layout keeps what is still right', () => {
    const known = (id) => id !== 'gone', can = () => [[3, 3], [3, 4]]
    const check = (list) => clean(list, known, can).map((o) => o.id + o.x)
    assert.deepEqual(check([at('a', 1, 1, 3, 3), at('b', 4, 1, 3, 4)]), ['a1', 'b4'])
    assert.deepEqual(check([at('a', 1, 1, 3, 3), at('a', 7, 7, 3, 3)]), ['a1'], 'each once')
    assert.deepEqual(check([at('gone', 1, 1, 3, 3), at('a', 1, 1, 3, 3)]), ['a1'], 'what is gone is in nobody\'s way')
    assert.deepEqual(check([at('a', 1, 1, 3, 3), at('b', 2, 2, 3, 3)]), ['a1'])
    assert.deepEqual(check([at('a', 1, 1, 3, 5), at('b', 1, 1, 4, 3)]), [], 'sizes that are gone')
    assert.deepEqual(check([at('a', 1, 1, 3, 5), at('b', 1, 1, 3, 3)]), ['b1'], 'what is dropped is in nobody\'s way either')
    assert.deepEqual(check([at('a', 1, 1, 3, 3), at('b', 2, 2, 3, 3), at('c', 5, 1, 3, 3)]), ['a1', 'c5'])
    assert.deepEqual(check([null, at('a', 0, 1, 3, 3), at('b', 4, 1, 3, 3)]), ['b4'])
    assert.deepEqual(check(null), [])
})
