// Print files: find, upload, print, queue, tidy up.
import { startDialog } from './start.js'
import { queueBox, enqueue } from './queue.js'
import { upload, isGcode } from './upload.js'

const SORTS = [['modified', 'Newest', 'clock'], ['filename', 'Name', 'folder'], ['estimated_time', 'Longest', 'speed'], ['print_start_time', 'Printed', 'past']]
const plain = (n) => n.replace(/\.gcode$/i, '')
// The last folder and file, so that coming back from another page starts there.
const last = { folder: '', file: '' }

export const start = (planar, path) => startDialog(planar, path)
export const recent = (planar, el) => import('./recent.js').then((m) => m.recent(planar, el))
export function queue(el, planar) { el.append(queueBox(planar).el) }

export function all(el, planar) {
    const { h, icon, put, button, ask, toast, fail, duration, bytes, day, filaments, filename, dialog } = planar.ui, { call } = planar
    let { folder, file: at } = last, data, sort = planar.store.get('sort', 'modified'), ends = new Map(), ticks = null, shown = 0, rows = []
    const full = (n) => (folder ? folder + '/' : '') + n

    const search = h('input.field', { type: 'search', placeholder: 'Find a file', ariaLabel: 'Find a file', oninput: () => draw() })
    const input = h('input', { type: 'file', multiple: true, hidden: true, accept: '.gcode,.g,.gco,.ufp,.nc', onchange: () => { send([...input.files]); input.value = '' } })
    const select = button('Select', () => { ticks = ticks ? null : new Set(); draw() }, { icon: 'ok' })
    const order = button('Newest', () => { sort = SORTS[(SORTS.findIndex(([k]) => k === sort) + 1) % SORTS.length][0]; planar.store.set('sort', sort); draw() })
    const add = button('Folder', async () => {
        const v = await ask('A new folder', { fields: [{ name: 'name', label: 'Name', required: true }], ok: 'Create', icon: 'add' })
        if (v?.name) await call('server.files.post_directory', { path: 'gcodes/' + full(v.name) })
    }, { icon: 'add' })
    const list = h('.list'), more = h('div'), pick = h('.card.pick'), line = planar.has('job_queue') ? queueBox(planar) : null, space = h('small.space')
    const box = h('.files', h('.bar', search, h('span.wide', select), h('span', order), h('span.wide', add), button('Upload', () => input.click(), { icon: 'up', kind: 'primary' }), input),
        h('.card.rows', list), h('.side', pick, line?.el, space))
    el.append(box)

    const send = (files) => upload(planar, files.filter((f) => isGcode(f.name)), folder).then((n) => { if (n) { at = last.file = n; return load() } })
    box.ondragover = (e) => { e.preventDefault(); box.classList.add('over') }
    box.ondragleave = (e) => box.contains(e.relatedTarget) || box.classList.remove('over')
    box.ondrop = (e) => { e.preventDefault(); box.classList.remove('over'); send([...e.dataTransfer.files]) }

    // ---- What can be done with files

    const there = async (dir) => (await call('server.files.get_directory', { path: ['gcodes', dir].filter(Boolean).join('/') })).files.map((f) => f.filename)
    const up = (p) => p.split('/').slice(0, -1).join('/')
    const remove = async (names, dir) => {
        const text = dir ? 'Everything in the folder goes too.' : 'It can\'t be undone.'
        if (!await ask(names.length === 1 ? `Delete ${plain(names[0])}?` : `Delete ${names.length} files?`, { text, ok: 'Delete', danger: true, icon: 'bin' })) return
        for (const n of names) await call(dir ? 'server.files.delete_directory' : 'server.files.delete_file', { path: 'gcodes/' + full(n), ...(dir && { force: true }) })
        ticks = null
    }
    const rename = async (name) => {
        const v = await ask('Rename or move', { fields: [{ name: 'to', label: 'Folder and name', value: full(name), required: true }], ok: 'Move' })
        if (!v?.to || v.to === full(name)) return
        // Moonraker would replace the other file without a word.
        if ((await there(up(v.to))).includes(v.to.split('/').pop())) throw new Error('A file with this name is already there.')
        await call('server.files.move', { source: 'gcodes/' + full(name), dest: 'gcodes/' + v.to })
    }
    const move = async (names) => {
        const v = await ask(`Move ${names.length} files`, { fields: [{ name: 'to', label: 'Folder, empty for the top', value: folder }], ok: 'Move' })
        if (!v || v.to === folder) return
        const clash = (await there(v.to)).find((n) => names.includes(n))
        if (clash) throw new Error(`${clash} is already in that folder.`)
        for (const n of names) await call('server.files.move', { source: 'gcodes/' + full(n), dest: ['gcodes', v.to, n].filter(Boolean).join('/') })
        ticks = null
    }
    const copy = async (name) => {
        const all = await there(folder), dot = name.lastIndexOf('.')
        let i = 1, to
        do to = `${name.slice(0, dot)}_copy${i++ > 1 ? i - 1 : ''}${name.slice(dot)}`; while (all.includes(to))
        await call('server.files.copy', { source: 'gcodes/' + full(name), dest: 'gcodes/' + full(to) })
    }
    const preheat = async (f) => {
        if (!f.first_layer_extr_temp && !f.first_layer_bed_temp) throw new Error('The slicer left no temperatures in this file.')
        const lines = [f.first_layer_bed_temp && `SET_HEATER_TEMPERATURE HEATER=heater_bed TARGET=${f.first_layer_bed_temp}`, f.first_layer_extr_temp && `SET_HEATER_TEMPERATURE HEATER=${planar.status.toolhead?.extruder ?? 'extruder'} TARGET=${f.first_layer_extr_temp}`]
        await planar.run(lines.filter(Boolean).join('\n'))
        toast('Heating')
    }
    const menu = async (f) => {
        const more = (await planar.slot('file', full(f.filename))).map((o) => [o.value.name, o.value.icon, o.value.run])
        const d = dialog(plain(f.filename), h('.menu', [
            ...more,
            ['Preheat for it', 'heat', () => preheat(f), true], ['Rename or move', 'edit', () => rename(f.filename)], ['Copy', 'copy', () => copy(f.filename)],
            ['Read it again', 'again', () => call('server.files.metascan', { filename: full(f.filename) }).then(load)], ['Delete', 'bin', () => remove([f.filename])],
        ].map(([t, i, fn, idle]) => button(t, () => { d.close(); return Promise.resolve(fn()).catch(fail) }, { icon: i, idle })),
        h('a.btn', { href: planar.file(full(f.filename)), download: f.filename }, icon('load'), 'Download')), [], { width: 420 })
    }

    // ---- The list

    const dots = (f) => h('span.dots', [...new Set(filaments(f).map((x) => x.color).filter(Boolean))].slice(0, 6).map((c) => h('i', { style: '--c:' + c })))
    const picture = (f, min) => { const src = planar.thumbnail(full(f.filename), f, min); return src ? h('img.th', { src, alt: '', loading: 'lazy' }) : h('span.th') }
    const how = (f) => {
        const s = ends.get(full(f.filename))
        if (!s && !f.print_start_time) return h('span.d.r.muted', 'new')
        const good = s?.status === 'completed', bad = s && !good && s.status !== 'in_progress'
        return h('span.d.r.muted', s && h(good ? 'span.ok' : 'span.bad', { title: good ? 'Finished' : 'Did not finish' }, (good || bad) && icon(good ? 'ok' : 'x')), day((s?.start_time ?? f.print_start_time)))
    }
    function row(f) {
        const on = ticks ? ticks.has(f.filename) : f.filename === at
        const b = h('button.rw', { type: 'button', ariaPressed: String(on), title: f.filename, data: { file: f.filename } },
            h('span.pic', picture(f, 40), ticks && h('span.tick' + (on ? '.on' : ''), on && icon('ok'))), filename(f.filename), dots(f),
            h('span.r', f.estimated_time ? duration(f.estimated_time) : ''), h('span.w.r.muted', f.grams ? Math.round(f.grams) + ' g' : ''), how(f))
        b.onclick = () => {
            if (ticks) ticks.has(f.filename) ? ticks.delete(f.filename) : ticks.add(f.filename)
            else at = last.file = f.filename
            redraw()
        }
        b.ondblclick = () => { if (!ticks && !planar.printing) startDialog(planar, full(f.filename), f).catch(fail) }
        return b
    }
    const go = (to) => { folder = last.folder = to; at = ''; ticks = null; data = null; search.value = ''; return load() }
    function draw() {
        select.ariaPressed = String(!!ticks)
        const [, name, i] = SORTS.find(([k]) => k === sort)
        order.replaceChildren(icon(i), h('span.txt', name))
        order.title = order.ariaLabel = `Sorted by: ${name}. Press for the next`
        if (!data) return
        const w = search.value.toLowerCase(), fits = (n) => n.toLowerCase().includes(w)
        rows = data.files.filter((f) => isGcode(f.filename) && fits(f.filename)).sort((a, b) => (sort === 'filename' ? a.filename.localeCompare(b.filename, undefined, { numeric: true }) : (b[sort] ?? 0) - (a[sort] ?? 0)))
        const dirs = data.dirs.filter((d) => d.dirname[0] !== '.' && fits(d.dirname)).sort((a, b) => a.dirname.localeCompare(b.dirname))
        if (!rows.some((f) => f.filename === at)) at = rows[0]?.filename
        shown = 0
        list.replaceChildren(...(folder ? [h('button.rw.dir', { type: 'button', onclick: () => go(up(folder)) }, icon('up'), h('b.ell', folder), h('span'))] : []),
            ...dirs.map((d) => h('.rw.dir', icon('folder'), h('button.ell', { type: 'button', onclick: () => go(full(d.dirname)) }, h('b', d.dirname)),
                h('span.acts', button('', () => rename(d.dirname), { icon: 'edit', small: true, name: `Rename ${d.dirname}` }), button('', () => remove([d.dirname], true), { icon: 'bin', small: true, name: `Delete ${d.dirname}` })))),
            more)
        if (!rows.length && !dirs.length) more.replaceChildren(h('.empty', w ? 'Nothing matches.' : 'Drop G-code here, or let the slicer send it.'))
        else more.replaceChildren()
        next()
        drawPick()
    }
    // Thousands of files are drawn as far as someone scrolls.
    function next() { const part = rows.slice(shown, shown + 80); shown += part.length; more.before(...part.map(row)) }
    const seen = new IntersectionObserver((e) => { if (e.at(-1).isIntersecting && shown < rows.length) { next(); seen.unobserve(more); seen.observe(more) } }, { root: list, rootMargin: '400px' })
    seen.observe(more)
    planar.onClose(() => seen.disconnect())
    // Only the marks change, so the list stays where it was scrolled to.
    function redraw() {
        for (const b of list.querySelectorAll('[data-file]')) { const f = rows.find((r) => r.filename === b.dataset.file), on = ticks ? ticks.has(f.filename) : f.filename === at; if ((b.ariaPressed === 'true') !== on) b.replaceWith(row(f)) }
        drawPick()
    }

    function drawPick() {
        const f = rows.find((r) => r.filename === at)
        pick.classList.toggle('many', !!ticks)
        pick.hidden = !ticks && !f
        if (ticks) {
            const names = [...ticks], on = data.files.filter((r) => ticks.has(r.filename)), sum = on.reduce((a, r) => a + (r.grams || 0), 0), time = on.reduce((a, r) => a + (r.estimated_time || 0), 0)
            const acts = [line && button('Queue', async () => { await enqueue(planar, names.map(full)); ticks = null; draw() }, { icon: 'add', kind: 'primary' }), button('Move', () => move(names), { icon: 'folder' }), button('', () => remove(names), { icon: 'bin', name: 'Delete' })].filter(Boolean)
            if (!names.length) acts.forEach((b) => b.lock('Pick files first'))
            pick.replaceChildren(h('.mname', h('h2', `${names.length} selected`)), h('.facts', h('span', icon('clock'), h('b', time ? duration(time) : '–')), h('span', icon('spool'), h('b', sum ? Math.round(sum) + ' g' : '–'))), h('.acts', acts))
            return
        }
        if (!f) return
        const layers = f.layer_count ?? (f.object_height && f.layer_height ? Math.round(f.object_height / f.layer_height) : null)
        const print = button('Print…', () => startDialog(planar, full(f.filename), f), { icon: 'play', kind: 'primary', idle: true })
        pick.replaceChildren(picture(f, 250), h('.mname', h('h2.ell', { title: f.filename }, plain(f.filename)), button('', () => menu(f), { icon: 'dots', small: true, name: 'More' })),
            h('.facts', h('span', icon('clock'), h('b', f.estimated_time ? duration(f.estimated_time) : '–')), h('span', icon('spool'), h('b', f.grams ? Math.round(f.grams) + ' g' : '–')),
                h('span.fx', icon('layers'), h('b', layers ?? '–'), f.layer_height ? `× ${+f.layer_height.toFixed(2)}` : ''), h('span.fx', icon('heat'), h('b', f.first_layer_extr_temp ? f.first_layer_extr_temp + '°' : '–'), f.first_layer_bed_temp ? f.first_layer_bed_temp + '°' : '')),
            h('.acts', print, line && button('Queue', () => enqueue(planar, [full(f.filename)]), { icon: 'add' })))
    }

    async function load() {
        const mine = folder
        const got = await call('server.files.get_directory', { path: ['gcodes', folder].filter(Boolean).join('/'), extended: true })
        if (mine !== folder) return
        for (const f of got.files) f.grams = f.filament_weight_total ?? f.filament_weights?.reduce((a, b) => a + b, 0)
        data = got
        if (ticks) for (const n of [...ticks]) if (!data.files.some((f) => f.filename === n)) ticks.delete(n)
        put(space, `${bytes(data.disk_usage.free)} free`)
        draw()
    }
    async function past() {
        if (!planar.has('history')) return
        const { jobs } = await call('server.history.list', { limit: 500 })
        ends = new Map()
        for (const j of jobs) if (!ends.has(j.filename)) ends.set(j.filename, j) // newest first
        draw()
    }
    // Deleting many files sends an event for each.
    let timer
    const later = () => { clearTimeout(timer); timer = setTimeout(() => load().catch(fail), 150) }
    planar.onClose(() => clearTimeout(timer))
    let begun
    const begin = () => { if (planar.state === 'connecting') { begun = false; return } if (begun) return; begun = true; load().catch(fail); past().catch(() => {}) }
    begin()
    planar.on('state', begin)
    planar.on('notify_filelist_changed', later)
    planar.on('notify_metadata_update', later)
    planar.on('notify_history_changed', () => past().catch(() => {}))
    planar.watch({ toolhead: ['extruder'] }, () => {})
    draw()
}
