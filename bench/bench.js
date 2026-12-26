// Opens each interface in Chromium with a fresh profile, then again with a warm one, and prints the medians.
// NODE_PATH=<where playwright is> node bench.js [rounds] [phone|weak|laptop] [mainsail page ...]
const { chromium } = require('playwright')
const fs = require('fs')
const ready = require('./ready.js')
// Else a sandbox's proxy answers the websocket with 403.
for (const k of ['NO_PROXY', 'no_proxy']) process.env[k] = [process.env[k], 'printer'].filter(Boolean).join(',')

const SITES = { mainsail: '127.0.1.1', page: '127.0.1.3' }
const DEVICES = {
    phone: { cpu: 4, latency: 20, down: 2.5e6, viewport: { width: 412, height: 915 } },
    weak: { cpu: 4, latency: 60, down: 625e3, viewport: { width: 412, height: 915 } },
    laptop: { cpu: 1, latency: 2, down: 125e5, viewport: { width: 1400, height: 900 } },
}
const [rounds = 5, device = 'phone', ...only] = process.argv.slice(2)
const d = DEVICES[device]

async function visit(profile, ip) {
    const context = await chromium.launchPersistentContext(profile, {
        viewport: d.viewport,
        args: ['--proxy-bypass-list=printer', `--host-resolver-rules=MAP printer ${ip}`],
    })
    const page = context.pages()[0]
    await page.addInitScript(ready)
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: d.latency, downloadThroughput: d.down, uploadThroughput: d.down })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: d.cpu })
    await page.goto('http://printer/', { waitUntil: 'commit' })
    await page.waitForFunction(() => window.__seen?.all, null, { timeout: 60000, polling: 50 })
    const seen = await page.evaluate(() => window.__seen)
    await page.waitForTimeout(1200)
    await context.close()
    return seen
}

const median = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)]
;(async () => {
    // Mainsail hides the webcam on a phone by default.
    const panels = ['webcam', 'toolhead-control', 'extruder-control', 'macros', 'machine-settings', 'miscellaneous', 'temperature']
    await fetch('http://127.0.1.1/server/database/item', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ namespace: 'mainsail', key: 'dashboard.mobileLayout', value: panels.map((name) => ({ name, visible: true })) }),
    })
    const results = {}
    for (let i = 0; i < rounds; i++)
        for (const [name, ip] of Object.entries(SITES).filter(([n]) => !only.length || only.includes(n))) {
            const profile = `/tmp/ui-bench-${name}`
            fs.rmSync(profile, { recursive: true, force: true })
            // The third visit also has the browser's compiled code.
            for (const kind of ['first', 'second', 'repeat']) {
                const seen = await visit(profile, ip)
                for (const k of ['controls', 'all']) ((results[`${name} ${kind}`] ??= {})[k] ??= []).push(seen[k])
            }
        }
    for (const [k, v] of Object.entries(results)) console.log(device, k, `controls ${median(v.controls)} ms, all ${median(v.all)} ms (${v.all[0]}-${v.all.at(-1)})`)
})().catch((e) => {
    console.error(e)
    process.exit(1)
})
