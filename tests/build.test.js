import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build, check } from '../build.js'

const HERE = new URL('.', import.meta.url).pathname
const entry = (manifest) => ({ manifest: { name: 'x', api: 1, ...manifest } })

test('the build puts everything in one folder', () => {
    const out = join(mkdtempSync(join(tmpdir(), 'planar-')), 'dist')
    const { base, modules } = build(join(HERE, 'planar.json'), out)
    assert.deepEqual(modules, ['heat', 'crash', 'units', 'filler'])
    const page = readFileSync(join(out, 'index.html'), 'utf8')
    for (const [, path] of page.matchAll(/(?:href|src)="(\/[^"]+)"/g)) assert.ok(existsSync(join(out, path)), path)
    assert.ok(existsSync(join(out, base, 'core/app.js.gz')))
    assert.match(readFileSync(join(out, base, 'modules/heat/style.css'), 'utf8'), /^@scope \(\.m-heat\)/)
    assert.doesNotMatch(page, /modulepreload[^>]*units/, 'a module with needs is not fetched ahead')
    build(join(HERE, 'planar.json'), out)
})

test('it does not empty a folder that is not a build', () => {
    const out = mkdtempSync(join(tmpdir(), 'planar-'))
    writeFileSync(join(out, 'mine.txt'), 'keep')
    assert.throws(() => build(join(HERE, 'planar.json'), out), /not a build/)
    assert.ok(existsSync(join(out, 'mine.txt')))
})

test('text in the settings cannot end the script it is in', () => {
    const dir = mkdtempSync(join(tmpdir(), 'planar-'))
    mkdirSync(join(dir, 'x'))
    writeFileSync(join(dir, 'c.json'), JSON.stringify({ modules: [], printers: [{ name: '</script><b>$&', url: '/' }] }))
    build(join(dir, 'c.json'), join(dir, 'out'))
    assert.equal(readFileSync(join(dir, 'out/index.html'), 'utf8').match(/<\/script>/g).length, 3)
})

for (const [what, modules, config, error] of [
    ['another api', { a: entry({ api: 2 }) }, {}, /api 2/],
    ['an unknown field', { a: entry({ panel: {} }) }, {}, /"panel"/],
    ['a size off the grid', { a: entry({ panels: { p: { sizes: [[4, 4]] } } }) }, {}, /4x4/],
    ['a slot nobody opens', { a: entry({ fills: { s: 'f' } }) }, {}, /slot s/],
    ['a panel that is not there', {}, { layouts: { wide: [{ id: 'a.p', x: 1, y: 1, w: 3, h: 3 }] } }, /no panel a\.p/],
    ['panels on top of each other', { a: entry({ panels: { p: { sizes: [[3, 3]] }, q: { sizes: [[3, 3]] } } }) }, { layouts: { wide: [{ id: 'a.p', x: 1, y: 1, w: 3, h: 3 }, { id: 'a.q', x: 2, y: 2, w: 3, h: 3 }] } }, /on top/],
    ['the layout of one printer', {}, { printers: [{ name: 'one', layouts: { phone: ['a.p'] } }] }, /one layout phone/],
]) test('the check finds ' + what, () => assert.match(check(modules, config).join('\n'), error))
