// Files, the dialog before a print, the queue, and the history.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../build.js'
import { keeps, text, toolchanger, visit } from './moonraker.js'
import { SIZES, sizes } from './sizes.js'

const { [process.env.BROWSER ?? 'chromium']: chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const HOME = new URL('..', import.meta.url).pathname, out = join(mkdtempSync(join(tmpdir(), 'planar-')), 'dist')
let browser
before(async () => { build(join(HOME, 'planar.json'), out); browser = await chromium.launch() })
after(() => browser.close())
const idle = () => toolchanger({ printing: false })
const files = async (m, options) => { const p = await visit(browser, out, m, { hash: '#one.test/files.all', ...options }); await text(p, '.rows', 'tool_dock'); return p }
const history = async (m, options) => { const p = await visit(browser, out, m, { hash: '#one.test/history.all', ...options }); await text(p, '.rows', 'dock_brackets'); return p }
const clean = (page) => assert.deepEqual([page.errors, page.logs], [[], []])
const calls = (m, name) => m.asked.filter(([a]) => a === name).map(([, p]) => p)
const settle = (page) => page.waitForTimeout(120)

test('files: find, sort, pick, look into a folder', async () => {
    const m = idle(), page = await files(m)
    await text(page, '.pick', 'dock_brackets_x6')
    await page.click('[data-file="tool_dock.gcode"]')
    await text(page, '.pick', '46 g')
    await page.fill('[aria-label="Find a file"]', 'PART_1')
    assert.equal(await page.locator('.rows [data-file]').count(), 6)
    await page.fill('[aria-label="Find a file"]', '')
    await page.click('text=voron_parts')
    await settle(page)
    assert.equal(calls(m, 'server.files.get_directory').at(-1).path, 'gcodes/voron_parts')
    assert.equal(await page.locator('.rows [data-file]').count(), 2)
    clean(page)
})

test('a print starts with the saved mesh of its filament, and warns about what the tools hold', async () => {
    const m = idle()
    m.objects.bed_mesh.profiles = { PLA: {}, ABS: {}, 'with space': {} }
    m.objects['gcode_macro T0'] = { ...m.objects['gcode_macro T0'], material: 'PETG', color: '#ff0000' }
    m.answers['printer.gcode.help'] = { PRINT_OPTIONS: 'For the next print' }
    const page = await files(m)
    await page.click('[data-file="tool_dock.gcode"]')
    await page.click('.pick >> text=Print…')
    await text(page, '.maps', 'holds PETG')
    await text(page, '.dlg footer .primary', 'Print anyway')
    assert.equal(await page.locator('.maps select').inputValue(), 'PLA')
    assert.deepEqual(await page.locator('.maps option').allTextContents(), ['As sliced', 'Measure new', 'PLA', 'ABS'])
    await page.click('[aria-label="Once more"]')
    await page.click('.dlg footer .primary')
    await settle(page)
    assert.deepEqual(m.scripts(), ['PRINT_OPTIONS MESH=PLA'])
    assert.deepEqual(calls(m, 'printer.print.start'), [{ filename: 'tool_dock.gcode' }])
    assert.deepEqual(calls(m, 'server.job_queue.post_job'), [{ filenames: ['tool_dock.gcode'] }])
    assert.equal(new URL(page.url()).hash, '#/one.test')
    clean(page)
})

test('what is in a tool can be put right before the print', async () => {
    const m = keeps(idle(), [{ material: 'PETG', color: 'e5484d' }, {}, {}, {}, {}, {}]), page = await files(m)
    await page.click('[data-file="tool_dock.gcode"]')
    await page.click('.pick >> text=Print…')
    await text(page, '.maps', 'holds PETG')
    await page.click('.maps button.has')
    await text(page, '.dlg:has(.choose) h2', 'Filament in tool 0')
    await page.click('.choose >> text=PLA')
    await page.click('.dlg >> text=Save')
    await page.waitForFunction(() => document.querySelector('.maps .has:not(.w)')?.textContent.includes('PLA'))
    assert.equal(await page.locator('.dlg footer .primary').textContent(), 'Print')
    clean(page)
})

test('a file that was only just uploaded is checked again once it was read', async () => {
    const m = idle(), full = m.answers['server.files.metadata']({ filename: 'tool_dock.gcode' }), list = m.answers['server.files.get_directory']
    m.answers['server.files.get_directory'] = (p) => { const d = list(p); return { ...d, files: d.files.map(({ filename, size, modified }) => ({ filename, size, modified })) } }
    const page = await files(m)
    await page.click('[data-file="tool_dock.gcode"]')
    await page.click('.pick >> text=Print…')
    await text(page, '.dlg h2', 'tool_dock')
    assert.equal(await page.locator('.maps .has').count(), 0)
    m.tell('notify_metadata_update', { ...full, filename: 'tool_dock.gcode' })
    await page.waitForSelector('.maps .has')
    assert.equal(await page.locator('.dlg').count(), 1)
    clean(page)
})

test('another colour is said, but it does not stand in the way', async () => {
    const m = keeps(idle(), [{ material: 'PLA', color: '4b8df0' }, {}, {}, {}, {}, {}]), page = await files(m)
    await page.click('[data-file="tool_dock.gcode"]')
    await page.click('.pick >> text=Print…')
    await text(page, '.maps', 'other colour')
    assert.equal(await page.locator('.dlg footer .primary').textContent(), 'Print')
    // Close enough is the same.
    m.set({ tool_filament: { tools: [{ material: 'PLA', color: 'd84048', spool_id: null }] } })
    await page.waitForFunction(() => !document.querySelector('.maps').textContent.includes('other colour'))
    clean(page)
})

test('measure new asks for a mesh that is not there, as sliced takes back an earlier choice', async () => {
    for (const [pick, want] of [['', ['PRINT_OPTIONS MESH=measure_new']], ['?', ['PRINT_OPTIONS']]]) {
        const m = idle()
        m.objects.bed_mesh.profiles = { PLA: {} }
        m.answers['printer.gcode.help'] = { PRINT_OPTIONS: 'For the next print' }
        const page = await files(m)
        await page.click('[data-file="tool_dock.gcode"]')
        await page.click('.pick >> text=Print…')
        await page.selectOption('.maps select', pick)
        await page.click('.dlg footer .primary')
        await settle(page)
        assert.deepEqual(m.scripts(), want)
        assert.equal(calls(m, 'printer.print.start').length, 1)
    }
})

test('during a print: no other one starts, the queue still works', async () => {
    const m = toolchanger(), page = await files(m)
    // The list of files can be here before the printer says that it prints.
    await page.waitForSelector('.pick .primary:disabled')
    await page.click('.pick >> text=Queue')
    await settle(page)
    assert.deepEqual(calls(m, 'server.job_queue.post_job'), [{ filenames: ['dock_brackets_x6.gcode'] }])
    await text(page, '.queue', '2 ×tool_dock')
    await page.click('[aria-label="skirt_panels earlier"]')
    await settle(page)
    assert.deepEqual(calls(m, 'server.job_queue.post_job').at(-1), { filenames: ['skirt_panels.gcode', 'tool_dock.gcode', 'tool_dock.gcode'], reset: true })
    await page.click('.queue >> text=Go on')
    await settle(page)
    assert.equal(calls(m, 'server.job_queue.start').length, 1)
    clean(page)
})

test('an idle printer asks before the queue starts it', async () => {
    const m = idle(), page = await files(m)
    await page.click('.queue >> text=Go on')
    await text(page, '.dlg', 'The bed must be free')
    assert.equal(calls(m, 'server.job_queue.start').length, 0)
    await page.click('.dlg footer .primary')
    await settle(page)
    assert.equal(calls(m, 'server.job_queue.start').length, 1)
})

test('several files at once, and nothing is deleted without a question', async () => {
    const m = idle(), page = await files(m)
    await page.click('text=Select')
    await page.click('[data-file="tool_dock.gcode"]')
    await page.click('[data-file="part_03.gcode"]')
    await text(page, '.pick', '2 selected')
    await page.click('.pick [aria-label=Delete]')
    await text(page, '.dlg h2', 'Delete 2 files?')
    assert.equal(calls(m, 'server.files.delete_file').length, 0)
    await page.click('.dlg footer .bad')
    await settle(page)
    assert.deepEqual(calls(m, 'server.files.delete_file').map((p) => p.path), ['gcodes/tool_dock.gcode', 'gcodes/part_03.gcode'])
    clean(page)
})

test('a rename never replaces another file', async () => {
    const m = idle(), page = await files(m)
    await page.click('[aria-label=More]')
    await page.click('.menu >> text=Rename')
    await page.fill('.dlg input', 'tool_dock.gcode')
    await page.click('.dlg footer .primary')
    await text(page, '#toasts', 'already there')
    assert.equal(calls(m, 'server.files.move').length, 0)
})

test('an upload goes to the open folder, and its errors show', async () => {
    const m = idle(), page = await files(m), got = []
    await page.route('**/server/files/upload', (r) => { got.push(r.request().postData()); return got.length > 1 ? r.fulfill({ status: 403, body: '{"error":{"message":"File is in use"}}' }) : r.fulfill({ status: 201, body: '{}' }) })
    await page.click('text=voron_parts')
    await settle(page)
    await page.setInputFiles('input[type=file]', [{ name: 'one.gcode', mimeType: 'text/plain', buffer: Buffer.from('G28') }, { name: 'two.gcode', mimeType: 'text/plain', buffer: Buffer.from('G28') }])
    await text(page, '#toasts', 'two.gcode: File is in use')
    assert.match(got[0], /name="path"\r\n\r\nvoron_parts/)
    assert.match(got[0], /filename="one.gcode"/)
})

test('history: a month, a note, a reminder, print again', async () => {
    const m = idle(), page = await history(m)
    const p = calls(m, 'server.history.list').at(-1)
    assert.equal(new Date(p.since * 1000).getDate(), 1)
    await page.click('.rows .rw:first-child')
    await page.click('.dlg >> text=Note')
    await page.fill('.dlg:last-child input', 'more brim')
    await page.locator('.dlg footer .primary', { hasText: 'Save' }).click()
    await settle(page)
    assert.deepEqual(m.db.notes, { 100: 'more brim' })
    await page.click('text=Add')
    await page.fill('.dlg input[name=name]', 'Grease')
    await page.click('.dlg footer .primary')
    await text(page, '.due', '200 h')
    await page.click('.rows .rw:first-child')
    await page.click('.dlg >> text=Print again')
    await text(page, '.dlg h2', 'dock_brackets_x6')
    await page.waitForSelector('.maps')
    await page.click('.dlg [aria-label=Close]')
    await page.click('[aria-label="The month before"]')
    await settle(page)
    assert.ok(calls(m, 'server.history.list').at(-1).before === p.since)
    clean(page)
})

for (const [name, open] of [['files', files], ['history', history]]) test(`${name}: nothing sticks out, is cut off or overlaps, at any size`, { timeout: 120000 }, async () => {
    const page = await open(toolchanger())
    assert.deepEqual(await sizes(page, SIZES), [])
})
test('the dialog before a print fits at any size', { timeout: 120000 }, async () => {
    const page = await files(idle())
    await page.click('.pick >> text=Print…')
    await page.waitForSelector('.maps .has')
    assert.deepEqual((await sizes(page, SIZES)).filter((t) => /dialogs|page/.test(t)), [])
})
