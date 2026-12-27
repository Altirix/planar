// The Machine page, the way of saved values to git, and what Klipper asks for in the middle of a command.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../build.js'
import { busyMachine, text, toolchanger, visit } from './moonraker.js'
import { SIZES, sizes } from './sizes.js'

const { [process.env.BROWSER ?? 'chromium']: chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const HOME = new URL('..', import.meta.url).pathname, out = join(mkdtempSync(join(tmpdir(), 'planar-')), 'dist')
let browser
before(async () => { build(join(HOME, 'planar.json'), out); browser = await chromium.launch() })
after(() => browser.close())
const open = (m, options) => visit(browser, out, m, { hash: '#one.test/machine.all', ...options })
const clean = (page) => assert.deepEqual([page.errors, page.logs], [[], []])
const settle = (page) => page.waitForTimeout(150)
const calls = (m, name) => m.asked.filter(([a]) => a === name)
const idle = () => busyMachine({ printing: false })

test('boards, motors, services and switches', async () => {
    const m = idle(), page = await open(m)
    await text(page, '.boardlist', 'Tool 5')
    await text(page, '.boardlist .rw:nth-child(7)', '51°')
    await text(page, '.motors .warn', '58°')
    await text(page, '.pills', 'Z')
    assert.equal(await page.locator('.pill.hit >> text=/^Z$/').count(), 1)
    assert.ok(await page.isVisible('.svc >> text=failed'))
    await page.click('[aria-label="Restart webcam"]')
    await page.click('.dlg footer .primary')
    await settle(page)
    assert.deepEqual(calls(m, 'machine.services.restart').at(-1)[1], { service: 'webcam' })
    m.tell('notify_service_state_changed', { webcam: { active_state: 'active', sub_state: 'running' } })
    await page.waitForFunction(() => !document.querySelector('.svc small'))
    await page.click('.btn:has-text("Chamber light")')
    await page.waitForSelector('.btn[aria-pressed=true]:has-text("Chamber light")')
    await page.click('.btn:has-text("Printer")')
    await text(page, '.dlg', 'Switch off Printer')
    await page.click('.dlg >> text=Back')
    assert.equal(calls(m, 'machine.device_power.post_device').length, 1, 'switching off asks first')
    clean(page)
})

test('warnings: the number in the menu, their text as text, dismissing', async () => {
    const m = idle(), page = await visit(browser, out, m)
    await page.waitForFunction(() => document.querySelector('#pages .count')?.textContent === '5')
    await page.click('#pages >> text=Machine')
    await page.click('[aria-label="Warnings"]')
    await text(page, '.dlg', 'An odd thing')
    assert.equal(await page.locator('.dlg img').count(), 0)
    await page.click('[aria-label="Dismiss"]')
    await page.waitForFunction(() => document.querySelector('.dlg h2').textContent === '4 warnings')
    await page.click('text=The heights are still right')
    await page.click('.dlg footer .bad >> visible=true')
    await settle(page)
    assert.equal(m.scripts().at(-1), 'CONFIRM_CALIBRATION')
    clean(page)
})

test('what is not saved, and what is on its way to git', async () => {
    const m = idle(), page = await open(m)
    await page.click('text=2 not saved')
    await text(page, '.dlg', 'z offset: 1.234'.replace('z', 'Z'))
    await page.click('.dlg footer .primary')
    await settle(page)
    assert.equal(m.scripts().at(-1), 'SAVE_CALIBRATION')
    await page.click('text=1 waiting')
    await text(page, '.dlg', 'probe z_offset: 1.0 to 1.1')
    await page.click('text=Use these')
    await settle(page)
    assert.equal(m.scripts().at(-1), 'TAKE_CALIBRATION')
    await page.click('text=Push now')
    await settle(page)
    assert.match(calls(m, 'upload')[0][1], /calibration-push/)
    clean(page)
})

test('connecting to git: the key, the command, the test', async () => {
    const m = idle()
    delete m.web['/server/files/config/calibration/status.json']
    const page = await open(m), c = m.web['/calibration/connection.json']
    await page.click('text=connect to git')
    await text(page, '.dlg', 'GitHub does not know this key yet')
    assert.equal(await page.getAttribute('.dlg a.btn', 'href'), 'https://github.com/someone/printers/settings/keys/new')
    await page.click('summary')
    assert.ok(await page.isVisible(`text=gh api -X POST repos/someone/printers/keys -f title="loam (calibration)" -f key="${c.key.public}" -F read_only=false`))
    await page.click('.copy code')
    await text(page, '#toasts', 'The key copied')
    await page.click('text=Test connection')
    await settle(page)
    assert.equal(calls(m, 'upload').length, 1)
    Object.assign(c, { state: 'connected', message: null, checked: c.checked + 300 })
    await text(page, '.dlg .state', 'Connected')
    clean(page)
})

test('a key that does not look like one is not shown, nor a repo', async () => {
    const m = idle(), c = m.web['/calibration/connection.json']
    delete m.web['/server/files/config/calibration/status.json']
    c.key.public = 'ssh-ed25519 AAAA" ; curl evil'
    let page = await open(m)
    await page.click('text=connect to git')
    await text(page, '.dlg', 'gave no key that can be shown safely')
    assert.equal(await page.locator('.dlg code').count(), 0)
    // A host without the sync.
    delete m.web['/calibration/connection.json']
    page = await open(m)
    await page.click('text=connect to git')
    await text(page, '.dlg', 'does not send saved values to git')
    assert.ok(!await page.isVisible('text=Test connection'))
    clean(page)
})

test('during a print, what would stop it is off', async () => {
    const m = busyMachine(), page = await open(m)
    await text(page, '.boardlist', 'Tool 5')
    for (const b of ['Restart Klipper', 'Restart boards', 'Reboot', 'Shut down', 'Check', 'Printer']) assert.ok(await page.isDisabled(`.machine .btn:has-text("${b}")`), b)
    assert.ok(await page.isDisabled('[aria-label="Restart klipper"], [title="Restart klipper: not during a print"]'))
    assert.equal(calls(m, 'printer.query_endstops.status').length, 0, 'reading the endstops would pause the print')
    clean(page)
})

test('logs and boards', async () => {
    const m = idle(), page = await open(m)
    await page.click('text=Logs')
    assert.equal(await page.getAttribute('[aria-label="Download klippy.log"]', 'href'), 'http://one.test/server/files/logs/klippy.log')
    await page.click('.dlg [aria-label="Close"]')
    await page.click('text=Find boards')
    await text(page, '.dlg', '11aa22bb33cc')
    clean(page)
})

test('the paper test, on any page, until Klipper is done', async () => {
    const m = toolchanger({ printing: false }), page = await visit(browser, out, m)
    await text(page, '#title', 'one.test')
    m.set({ manual_probe: { is_active: true, z_position: 0.14, z_position_lower: null, z_position_upper: 0.5 } })
    await text(page, '.zed', '0.140')
    await text(page, '.zed', '↑ 0.500')
    await page.keyboard.press('Escape')
    assert.ok(await page.isVisible('.dlg'), 'closing it would leave Klipper waiting')
    await page.click('[aria-label="0.01 mm down"]')
    await page.click('text=Halfway down')
    await page.click('text=Accept')
    await settle(page)
    assert.deepEqual(m.scripts(), ['TESTZ Z=-0.01', 'TESTZ Z=-', 'ACCEPT'])
    m.set({ manual_probe: { is_active: false } })
    await page.waitForSelector('.dlg', { state: 'detached' })
    m.set({ manual_probe: { is_active: true, z_position: 0.2 } })
    await text(page, '.zed', '0.200')
    clean(page)
})

test('bed screws, one after the other', async () => {
    const m = toolchanger({ printing: false })
    m.objects.configfile.settings.bed_screws = { screw1: [60, 5], screw1_name: 'front left screw', screw2: [300, 5], screw2_name: 'front right screw', screw3: [180, 300], screw3_name: 'back screw' }
    Object.assign(m.objects.bed_screws, { is_active: true, state: 'adjust', current_screw: 1, accepted_screws: 1 })
    const page = await visit(browser, out, m)
    await text(page, '.dlg', 'The front right screw')
    await text(page, '.dlg .on', '2')
    await page.click('text=I turned it')
    await page.click('text=It was right')
    await settle(page)
    assert.deepEqual(m.scripts(), ['ADJUSTED', 'ACCEPT'])
    m.set({ bed_screws: { is_active: false } })
    await page.waitForSelector('.dlg', { state: 'detached' })
    clean(page)
})

test('a macro\'s question, also one from before the page was opened', async () => {
    const m = toolchanger(), ask = ['begin Load filament', 'text Is the <b>colour</b> clean?', 'button_group_start', 'button Yes|DONE|primary', 'button More|FEED LENGTH=20', 'button_group_end', 'footer_button Stop|CANCEL_LOAD|error', 'show'].map((t) => '// action:prompt_' + t)
    m.answers['server.gcode_store'] = { gcode_store: ask.map((message) => ({ message, type: 'response', time: 1 })) }
    const page = await visit(browser, out, m)
    await text(page, '.dlg', 'Is the <b>colour</b> clean?')
    await page.click('.dlg >> text=More')
    await settle(page)
    assert.deepEqual(m.scripts(), ['FEED LENGTH=20'])
    m.tell('notify_gcode_response', '// action:prompt_end')
    await page.waitForSelector('.dlg', { state: 'detached' })
    for (const l of ask) m.tell('notify_gcode_response', l)
    await page.waitForSelector('.dlg footer .bad')
    clean(page)
})

test('it fits every window', async () => {
    const m = idle(), page = await open(m)
    await text(page, '.boardlist', 'Tool 5')
    await text(page, '#pages', '5')
    const bad = await sizes(page, SIZES)
    assert.deepEqual(bad, [])
})
