// The page of all macros.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../build.js'
import { text, toolchanger, visit } from './moonraker.js'
import { SIZES, sizes } from './sizes.js'

const { [process.env.BROWSER ?? 'chromium']: chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const HOME = new URL('..', import.meta.url).pathname, dir = mkdtempSync(join(tmpdir(), 'planar-')), out = join(dir, 'dist')
let browser
before(async () => {
    const c = JSON.parse(readFileSync(join(HOME, 'planar.json')))
    c.modules = c.modules.map((m) => join(HOME, 'modules', m))
    c.settings = { macros: { groups: [{ name: 'Filament', macros: ['LOAD_FILAMENT', 'UNLOAD_FILAMENT', 'PURGE'] }, { name: 'Care', macros: ['CLEAN_NOZZLE'] }], whilePrinting: ['CLEAN_NOZZLE'] } }
    writeFileSync(join(dir, 'planar.json'), JSON.stringify(c))
    build(join(dir, 'planar.json'), out)
    browser = await chromium.launch()
})
after(() => browser.close())
const MACROS = {
    LOAD_FILAMENT: { gcode: "{% set t = params.TEMP|default(240) %}\n_HEAT TEMP={t}\n{% if x %} _PARK LIFT=5{% endif %}\nG1 E{params.LENGTH|default(50)}", description: 'Brings filament to the nozzle' },
    UNLOAD_FILAMENT: { gcode: '_HEAT TEMP=240\nG1 E-50' }, PURGE: { gcode: 'G1 E{params.LENGTH}' }, CLEAN_NOZZLE: { gcode: '_PARK\nG4 P1' }, LEVEL_BED: { gcode: 'G28' },
    _HEAT: { gcode: 'M109 S{params.TEMP}' }, _PARK: { gcode: '_RETRACT\nLOAD_FILAMENT', variable_x: '-1', variable_name: '"front"', variable_on: 'True' }, _RETRACT: { gcode: 'G1 E-1' },
}
const open = async (options, more) => {
    const m = toolchanger(options), o = m.objects
    for (const n of Object.keys(o)) if (/^gcode_macro (?!T\d)/.test(n)) delete o[n]
    for (const [n, c] of Object.entries(MACROS)) { o['gcode_macro ' + n] = n === '_PARK' ? { x: -1, name: 'front', on: true } : {}; o.configfile.settings['gcode_macro ' + n.toLowerCase()] = c }
    const page = await visit(browser, out, m, { hash: '#one.test/macros.all', ...more })
    page.setDefaultTimeout(6000)
    await text(page, '.cols', 'Load filament…')
    return [m, page]
}
const last = async (page, m, want) => { for (let i = 0; i < 40 && m.scripts().at(-1) !== want; i++) await page.waitForTimeout(50); assert.equal(m.scripts().at(-1), want) }
const clean = (page) => assert.deepEqual([page.errors, page.logs], [[], []])

test('groups, finding, and running with values', async () => {
    const [m, page] = await open({ printing: false })
    assert.deepEqual(await page.locator('.gr h2').allTextContents(), ['Filament', 'Care', 'Other'])
    await page.fill('[aria-label="Find a macro"]', 'brings nozzle')
    assert.equal(await page.locator('.ms .rw').count(), 1)
    await page.press('[aria-label="Find a macro"]', 'Enter')
    await page.fill('.one .fld >> nth=0 >> input', '255')
    await text(page, '.cmd code', 'LOAD_FILAMENT TEMP=255')
    await page.click('.one .primary')
    await last(page, m, 'LOAD_FILAMENT TEMP=255')
    clean(page)
})

test('what it runs, and the variables of that', async () => {
    const [m, page] = await open({ printing: false })
    await page.click('text=Load filament…')
    assert.deepEqual((await page.locator('.runs .rw span').allTextContents()), ['└ _HEAT', '└ _PARK', '└ _RETRACT'])
    assert.equal(await page.inputValue('[aria-label="_PARK on"]'), 'True')
    await page.fill('[aria-label="_PARK x"]', '12.5')
    await page.press('[aria-label="_PARK x"]', 'Tab')
    await last(page, m, 'SET_GCODE_VARIABLE MACRO=_PARK VARIABLE=x VALUE="12.5"')
    await page.fill('[aria-label="_PARK name"]', 'back left')
    await page.press('[aria-label="_PARK name"]', 'Tab')
    await last(page, m, 'SET_GCODE_VARIABLE MACRO=_PARK VARIABLE=name VALUE="\'back left\'"')
    await page.fill('[aria-label="_PARK name"]', 'a" X="')
    await page.press('[aria-label="_PARK name"]', 'Tab')
    await text(page, '#toasts', 'Quotes')
    assert.equal(await page.inputValue('[aria-label="_PARK name"]'), 'front')
    m.set({ 'gcode_macro _PARK': { x: 30 } })
    await page.waitForFunction(() => document.querySelector('[aria-label="_PARK x"]').value === '30')
    await page.click('.runs >> text=_PARK')
    await text(page, '.one h2', 'PARK')
    assert.deepEqual(page.errors, [])
})

test('a pin, here and on the print page', async () => {
    const [, page] = await open({ printing: false })
    await page.click('text=Level bed')
    await page.click('.one >> text=Pin')
    await page.waitForSelector('.groups >> text=Pinned')
    await page.click('#pages >> text=Print')
    await page.waitForSelector('.macp .btn >> text=Level bed')
    assert.equal(await page.locator('.macp .btn').count(), 1)
    clean(page)
})

test('during a print it asks, except for what git allows', async () => {
    const [m, page] = await open({})
    await page.click('text=Clean nozzle')
    await page.click('.one .primary')
    await last(page, m, 'CLEAN_NOZZLE')
    await page.click('text=Level bed')
    await page.click('.one .primary')
    await text(page, '.dlg', 'can disturb it')
    await page.click('.dlg footer .bad')
    await last(page, m, 'LEVEL_BED')
    clean(page)
})

for (const part of [0, 1]) test(`every window size, part ${part + 1}`, async () => {
    const [, page] = await open({})
    if (part) await page.click('text=Load filament…')
    if (part && process.env.LOOK) for (const [w, h] of [[1440, 810], [390, 844]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.LOOK}/mac-${w}.png` }) }
    const bad = await sizes(page, SIZES.filter((_, i) => i % 2 === part))
    // On a phone the chosen one lies on the list.
    assert.deepEqual(bad.filter((t) => !(part && /overlap/.test(t) && +t.split('x')[0] <= 700)), [])
    clean(page)
})
