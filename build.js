// Puts the core, the chosen modules and the settings into one folder that any web server can serve. Needs only Node.
//   node build.js planar.json dist
// A mistake in a manifest or a layout stops the build, so it never reaches a printer.
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { sizesFor, inside, overlaps } from './core/grid.js'
import { API } from './core/modules.js'

const HOME = dirname(fileURLToPath(import.meta.url))
// Opened by the core: `header` is next to the title, the filler gets an element.
// `start` asks before a print, the filler gets the path of the file. Any module calls it with `planar.slot('start', path)`.
const SLOTS = ['header', 'start']
const FIELDS = ['name', 'api', 'icon', 'script', 'style', 'needs', 'panels', 'pages', 'slots', 'fills', 'settings']

const KINDS = ['wide', 'narrow', 'wide-free', 'narrow-free', 'phone']

export function check(modules, config) {
    const errors = [], slots = new Set([...SLOTS, ...Object.values(modules).flatMap((m) => Object.keys(m.manifest.slots ?? {}))])
    for (const [id, { manifest: m }] of Object.entries(modules)) {
        const bad = (t) => errors.push(`${id}: ${t}`)
        if (!/^[a-z][a-z0-9-]*$/.test(id)) bad('the folder name may have small letters, digits and dashes')
        if (!m.name) bad('has no name')
        if (m.api !== API) bad(`is for api ${m.api}, this core has ${API}`)
        for (const k of Object.keys(m)) if (!FIELDS.includes(k)) bad(`does not know "${k}"`)
        for (const [n, p] of Object.entries(m.panels ?? {})) {
            if (!p.sizes?.length) bad(`panel ${n} has no sizes`)
            for (const [w, h] of p.sizes ?? []) if (![3, 6, 9, 12].includes(w) || !(Number.isInteger(h) && h > 0 && h <= 12)) bad(`panel ${n} has the size ${w}x${h}. Widths are 3, 6, 9 and 12, heights 1 to 12`)
        }
        for (const s of Object.keys(m.fills ?? {})) if (!slots.has(s)) bad(`fills the slot ${s}, which no chosen module opens`)
    }
    const all = [['', config], ...(config.printers ?? []).map((p) => [p.name + ' ', p])]
    for (const [who, c] of all) for (const [k, list] of Object.entries(c.layouts ?? {})) {
        const bad = (t) => errors.push(`${who}layout ${k}: ${t}`)
        const sizes = (id) => { const [m, p] = id.split('.'); return modules[m]?.manifest.panels?.[p]?.sizes }
        if (!KINDS.includes(k)) { bad(`is not one of ${KINDS.join(', ')}`); continue }
        if (k === 'phone') { for (const id of list) if (!sizes(id)) bad(`there is no panel ${id}`); continue }
        list.forEach((o, i) => {
            if (!sizes(o.id)) return bad(`there is no panel ${o.id}`)
            if (!inside(o)) bad(`${o.id} is outside of the grid`)
            if (!sizesFor(sizes(o.id), k).some(([w, h]) => w === o.w && h === o.h)) bad(`${o.id} has no size ${o.w}x${o.h}`)
            for (const b of list.slice(0, i)) if (overlaps(o, b)) bad(`${o.id} is on top of ${b.id}`)
        })
    }
    return errors
}

const files = (dir) => readdirSync(dir).sort().flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : [p] })

export function build(configFile, out) {
    const config = JSON.parse(readFileSync(configFile, 'utf8'))
    // A module is a name of one that comes with Planar, or a path to a folder, from the config file.
    const dirs = (config.modules ?? []).map((m) => (m.includes('/') ? resolve(dirname(configFile), m) : join(HOME, 'modules', m)))
    const modules = {}
    for (const dir of dirs) {
        const file = join(dir, 'module.json')
        if (!existsSync(file)) throw new Error(`No module.json in ${dir}`)
        if (modules[basename(dir)]) throw new Error(`Two modules are called ${basename(dir)}`)
        modules[basename(dir)] = { dir, manifest: JSON.parse(readFileSync(file, 'utf8')) }
    }
    const errors = check(modules, config)
    for (const [id, { dir, manifest: m }] of Object.entries(modules)) for (const f of [m.script ?? 'index.js', m.style]) if (f && !existsSync(join(dir, f))) errors.push(`${id}: ${f} is missing`)
    if (errors.length) throw new Error(errors.join('\n'))

    // Everything but index.html sits in a folder named after its content, so a browser may keep it for good.
    const hash = createHash('sha256')
    for (const dir of [join(HOME, 'core'), ...dirs]) for (const f of files(dir)) hash.update(f.slice(dir.length)).update(readFileSync(f))
    const base = 'assets/' + hash.digest('hex').slice(0, 12)
    if (existsSync(out) && !existsSync(join(out, 'index.html')) && readdirSync(out).length) throw new Error(`${out} is not empty and not a build`)
    rmSync(out, { recursive: true, force: true })
    mkdirSync(join(out, base, 'core'), { recursive: true })
    for (const f of ['app.js', 'link.js', 'modules.js', 'grid.js', 'ui.js', 'edit.js', 'job.js', 'core.css', 'fonts']) cpSync(join(HOME, 'core', f), join(out, base, 'core', f), { recursive: true })
    const entries = {}
    for (const [id, { dir, manifest: m }] of Object.entries(modules)) {
        cpSync(dir, join(out, base, 'modules', id), { recursive: true })
        entries[id] = { manifest: m, src: `/${base}/modules/${id}/${m.script ?? 'index.js'}` }
        if (m.style) {
            const css = join(out, base, 'modules', id, m.style)
            writeFileSync(css, `@scope (.m-${id}) {\n${readFileSync(css, 'utf8')}\n}\n`)
            entries[id].style = `/${base}/modules/${id}/${m.style}`
        }
    }
    // Only what every start layout shows is fetched ahead, those of a free printer counted on their own. A module that
    // this printer cannot use would be a waste.
    const inAll = (kinds) => {
        const lists = [config, ...(config.printers ?? [])].flatMap((c) => kinds.map((k) => c.layouts?.[k])).filter(Boolean).map((l) => new Set(l.map((o) => o.id.split('.')[0])))
        return (id) => lists.length > 0 && lists.every((s) => s.has(id))
    }
    const prints = inAll(['wide', 'narrow']), rests = inAll(['wide-free', 'narrow-free'])
    const first = Object.keys(modules).filter((id) => (prints(id) || rests(id)) && !modules[id].manifest.needs)
    const head = [`<link rel="stylesheet" href="/${base}/core/core.css">`,
        ...[400, 700].map((w) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="/${base}/core/fonts/pragmasevka-${w}.woff2">`),
        ...['link', 'modules', 'job', 'grid', 'ui'].map((f) => `<link rel="modulepreload" href="/${base}/core/${f}.js">`),
        ...first.flatMap((id) => [`<link rel="modulepreload" href="${entries[id].src}">`, entries[id].style && `<link rel="stylesheet" data-module="${id}" href="${entries[id].style}">`]),
        `<script type="module" src="/${base}/core/app.js"></script>`].filter(Boolean).join('\n')
    const page = { ...config, modules: entries }
    // The page opens the socket to its own printer, unless the address names another one.
    const urls = Object.fromEntries((config.printers ?? []).map((p) => [encodeURIComponent(p.name), p.url]))
    const early = `{const u=${JSON.stringify(urls)}[location.hash.split('/')[1]];if(!u||new URL(u,location).origin===location.origin)window.earlySocket=new WebSocket(location.origin.replace(/^http/,'ws')+'/websocket')}`
    writeFileSync(join(out, 'index.html'), readFileSync(join(HOME, 'core/index.html'), 'utf8')
        .replace('/* EARLY */', () => early.replaceAll('<', '\\x3c')).replace('/* CONFIG */', () => JSON.stringify(page).replaceAll('<', '\\u003c')).replace('<!-- HEAD -->', () => head))
    for (const f of files(out)) if (/\.(js|css|html|json|svg)$/.test(f)) writeFileSync(f + '.gz', gzipSync(readFileSync(f), { level: 9 }))
    return { modules: Object.keys(modules), base }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const [config, out = 'dist'] = process.argv.slice(2)
    if (!config) { console.error('node build.js <config.json> [folder]'); process.exit(2) }
    try { console.log(`${out}: ${build(config, out).modules.join(', ') || 'no modules'}`) } catch (e) { console.error(e.message); process.exit(1) }
}
