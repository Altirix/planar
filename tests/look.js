// Pictures of the page with the six-tool printer: node tests/look.js <folder> [light|dark] [idle] [#hash] 1440x810 390x844 ...
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../build.js'
import { toolchanger, visit } from './moonraker.js'

const { [process.env.BROWSER ?? 'chromium']: chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const [folder, ...args] = process.argv.slice(2), HERE = new URL('..', import.meta.url).pathname
const out = join(mkdtempSync(join(tmpdir(), 'planar-')), 'dist'), camera = readFileSync(join(HERE, 'tests/cam.jpg'))
build(join(HERE, 'planar.json'), out)
const browser = await chromium.launch()
for (const size of args.filter((a) => /^\d+x\d+$/.test(a))) {
    const [width, height] = size.split('x').map(Number)
    const page = await visit(browser, out, toolchanger({ printing: !args.includes('idle') }), { width, height, camera, scheme: args.includes('dark') ? 'dark' : 'light', hash: args.find((a) => a[0] === '#') ?? '' })
    await page.waitForTimeout(900)
    await page.screenshot({ path: join(folder, size + '.png') })
    if (page.errors.length + page.logs.length) console.log(size, page.errors, page.logs)
    await page.context().close()
}
await browser.close()
