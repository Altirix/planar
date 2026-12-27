// Changing the layout, core/edit.js.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../build.js'
import { text, toolchanger, visit } from './moonraker.js'
import { SIZES, sizes } from './sizes.js'

const { [process.env.BROWSER ?? 'chromium']: chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const HOME = new URL('..', import.meta.url).pathname, out = join(mkdtempSync(join(tmpdir(), 'planar-')), 'dist')
let browser
before(async () => { build(join(HOME, 'planar.json'), out); browser = await chromium.launch() })
after(() => browser.close())

const start = async (m, options) => { const page = await visit(browser, out, m, options); await text(page, '[data-panel="heat.main"]', '100.0°'); return page }
const edit = async (page) => { await page.click('#edit'); await page.waitForSelector('.grab') }
const grab = (id) => `[data-panel="${id}.main"] .grab`
const places = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-panel]')].map((e) => { const s = getComputedStyle(e); return [e.dataset.panel.split('.')[0], [s.gridColumnStart, s.gridRowStart, s.gridColumnEnd, s.gridRowEnd].map((v) => +v.replace('span ', '')).join()] })))
const settle = (page) => page.waitForTimeout(100)
const clean = (page) => assert.deepEqual([page.errors, page.logs], [[], []])
async function drag(page, from, dx, dy, up = true) {
    const b = await page.locator(from).boundingBox(), x = b.x + b.width - 8, y = b.y + (from.endsWith('.corner') ? b.height - 8 : 8)
    const at = from.endsWith('.corner') ? [x, y] : [b.x + 12, b.y + 12]
    await page.mouse.move(...at)
    await page.mouse.down()
    await page.mouse.move(at[0] + dx / 2, at[1] + dy / 2, { steps: 4 })
    await page.mouse.move(at[0] + dx, at[1] + dy, { steps: 4 })
    if (up) await page.mouse.up()
}

test('a panel is dragged, the others make room, and the printer keeps it', async () => {
    const m = toolchanger(), page = await start(m)
    await page.evaluate(() => { document.querySelector('[data-panel="heat.main"]').firstChild.mark = 1 })
    await edit(page)
    const row = await page.evaluate(() => document.getElementById('view').clientHeight / 12)
    assert.equal((await places(page)).macros, '10,1,3,3')
    await drag(page, grab('macros'), 0, row * 2)
    await settle(page)
    const now = await places(page)
    assert.equal(now.macros, '10,3,3,3')
    assert.equal(now.height, '10,1,3,2')
    assert.deepEqual(m.db.wide.find((o) => o.id === 'macros.main'), { id: 'macros.main', x: 10, y: 3, w: 3, h: 3 })
    await page.click('#editbar >> text=Done')
    assert.equal(await page.locator('.grab').count(), 0)
    assert.equal(await page.evaluate(() => document.querySelector('[data-panel="heat.main"]').firstChild.mark), 1, 'panels are not started again')
    // Another browser, the same printer.
    const other = await start(m)
    await settle(other)
    assert.deepEqual(await places(other), now)
    clean(page); clean(other)
})

test('the layout of a free printer is its own', async () => {
    const m = toolchanger({ printing: false }), page = await start(m)
    await edit(page)
    await text(page, '#editbar h1', 'not printing')
    await page.click('[aria-label="Take Filament off the page"]')
    await settle(page)
    assert.deepEqual(Object.keys(m.db), ['wide-free'])
    // A print that starts meanwhile ends the editing.
    m.set({ print_stats: { state: 'printing', filename: 'a.gcode' } })
    await page.waitForFunction(() => !document.querySelector('.grab'))
    assert.equal((await places(page)).height, '10,4,3,2')
    clean(page)
})

test('the corner and the size buttons give only sizes of the panel', async () => {
    const m = toolchanger(), page = await start(m)
    await edit(page)
    const cell = await page.evaluate(() => document.getElementById('view').clientHeight / 12)
    await drag(page, grab('console') + ' .corner', 0, -cell * 1.2)
    await settle(page)
    assert.equal((await places(page)).console, '10,8,3,4')
    await page.click(grab('macros') + ' [aria-label="Macros, 3 by 4"]')
    await settle(page)
    assert.equal((await places(page)).macros, '10,1,3,4')
    assert.equal(await page.locator(grab('macros') + ' [aria-pressed=true]').getAttribute('title'), '3 × 4')
    clean(page)
})

test('taking a panel off, adding another, and back to git', async () => {
    const m = toolchanger(), page = await start(m)
    await edit(page)
    const from = await places(page)
    await page.click(grab('console') + ' .off')
    await page.click('#editbar .adds >> text=Move')
    await settle(page)
    const now = await places(page)
    assert.ok(now.move && !now.console)
    await page.click('#editbar >> text=Reset')
    await page.click('.dlg footer .primary')
    await settle(page)
    assert.deepEqual(await places(page), from)
    assert.ok(m.asked.some(([a]) => a === 'server.database.delete_item'))
    clean(page)
})

test('by keyboard, and Escape ends it', async () => {
    const m = toolchanger(), page = await start(m)
    await edit(page)
    await page.focus(grab('fans'))
    await page.keyboard.press('ArrowUp')
    await settle(page)
    assert.equal((await places(page)).fans, '10,4,3,2')
    assert.ok(await page.evaluate(() => document.activeElement.closest('[data-panel="fans.main"]')), 'it keeps the focus')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.grab').count(), 0)
    clean(page)
})

test('what goes in git can be built', async () => {
    const m = toolchanger(), page = await start(m)
    await edit(page)
    await page.click('#editbar >> text=For git')
    const got = JSON.parse(await page.inputValue('.dlg textarea'))
    assert.equal(got.layouts.wide.length, 6)
    assert.deepEqual(Object.keys(got.layouts.wide[0]), ['id', 'x', 'y', 'w', 'h'])
    clean(page)
})

test('it ends when Klipper goes down', async () => {
    const m = toolchanger(), page = await start(m)
    await edit(page)
    m.state = 'shutdown'
    m.tell('notify_klippy_shutdown')
    await page.waitForSelector('.grab', { state: 'detached' })
    assert.ok(!(await page.isVisible('#edit')))
    clean(page)
})

test('on a phone: which panels, and in which order', async () => {
    const m = toolchanger(), page = await start(m, { width: 390, height: 844 })
    await page.click('#tabs .edit')
    await text(page, '.dlg h2', 'Panels on a phone')
    await page.click('[aria-label="Hide Move"]')
    await page.click('[aria-label="Macros earlier"]')
    await page.click('.dlg footer .primary')
    await settle(page)
    assert.deepEqual(await page.locator('#tabs .tabs button').allTextContents(), ['Macros', 'Heat', 'Filament', 'Height', 'Fans', 'Console'])
    assert.deepEqual(m.db.phone.slice(0, 3), ['print.main', 'macros.main', 'heat.main'])
    clean(page)
})

test('nothing is cut off or overlaps while editing', { timeout: 120000 }, async () => {
    const m = toolchanger(), page = await start(m), bad = []
    for (const z of SIZES) {
        const [width, height] = z.split('x').map(Number)
        await page.setViewportSize({ width, height })
        await settle(page)
        if (await page.isVisible('#edit')) { await edit(page); bad.push(...(await sizes(page, [z])).filter((t) => /grab|editbar|in \w+\.main|page/.test(t) && !/^\S+ overlap.*in \w+\.main and .*in \w+\.main/.test(t))) ; await page.click('#editbar >> text=Done') }
    }
    assert.deepEqual(bad, [])
})
