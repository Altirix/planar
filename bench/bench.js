// Opens each interface in Chromium with a fresh profile, then again with a warm one, and prints the medians.
//   PLAYWRIGHT=<path to it> node bench.js [rounds] [phone|weak|laptop]
// Both must show the same printer. sim/ serves Planar on port 8000 and Mainsail on 8002.
import { createRequire } from 'node:module'
import fs from 'node:fs'
import ready from './ready.js'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
// Else a sandbox's proxy answers the websocket with 403.
for (const k of ['NO_PROXY', 'no_proxy']) process.env[k] = '127.0.0.1'

const SITES = { mainsail: 'http://127.0.0.1:8002/', planar: 'http://127.0.0.1:8000/' }
// Planar has the macros and the charts of a phone behind a tab, so there only what both show is timed.
const DEVICES = {
    phone: { cpu: 4, latency: 20, down: 2.5e6, viewport: { width: 412, height: 915 }, want: ['temperatures', 'camera'] },
    weak: { cpu: 4, latency: 60, down: 625e3, viewport: { width: 412, height: 915 }, want: ['temperatures', 'camera'] },
    laptop: { cpu: 1, latency: 2, down: 125e5, viewport: { width: 1440, height: 900 }, want: ['temperatures', 'macros', 'camera', 'chart'] },
}
const [rounds = 5, device = 'phone'] = process.argv.slice(2)
const d = DEVICES[device]

async function visit(profile, url) {
    const context = await chromium.launchPersistentContext(profile, { viewport: d.viewport })
    const page = context.pages()[0]
    let bytes = 0
    await page.addInitScript(`window.__want=${JSON.stringify(d.want)};(${ready})()`)
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.enable')
    cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength })
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: d.latency, downloadThroughput: d.down, uploadThroughput: d.down })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: d.cpu })
    await page.goto(url, { waitUntil: 'commit' })
    await page.waitForFunction(() => window.__seen?.all, null, { timeout: 60000, polling: 50 }).catch(async (e) => { throw new Error(`${url} ${JSON.stringify(await page.evaluate(() => window.__seen))}`) })
    const seen = await page.evaluate(() => window.__seen)
    await page.waitForTimeout(1000)
    await context.close()
    return { ...seen, kB: Math.round(bytes / 1000) }
}

const median = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)]
;(async () => {
    // Mainsail hides the webcam on a phone by default.
    const panels = ['webcam', 'toolhead-control', 'extruder-control', 'macros', 'machine-settings', 'miscellaneous', 'temperature']
    await fetch('http://127.0.0.1:8002/server/database/item', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ namespace: 'mainsail', key: 'dashboard.mobileLayout', value: panels.map((name) => ({ name, visible: true })) }) })
    const results = {}
    for (let i = 0; i < rounds; i++) for (const [name, url] of Object.entries(SITES)) {
        const profile = `/tmp/ui-bench-${name}-${device}`
        fs.rmSync(profile, { recursive: true, force: true })
        // The third visit also has the browser's compiled code.
        for (const kind of ['first', 'second', 'repeat']) for (const [k, v] of Object.entries(await visit(profile, url))) ((results[`${name} ${kind}`] ??= {})[k] ??= []).push(v)
    }
    for (const [k, v] of Object.entries(results)) console.log(device, k, Object.entries(v).map(([n, a]) => `${n} ${median(a)}`).join(', '), `(all ${v.all[0]}-${v.all.at(-1)})`)
})().catch((e) => { console.error(e); process.exit(1) })
