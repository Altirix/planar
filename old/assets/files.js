// Print files: find, upload, print, queue, tidy up.
import { P, S, ask, busy, button, bytes, call, clock, dialog, duration, fail, fileUrl, h, metres, on, saved, save, thumbnail, toast, when } from './core.js'

const isGcode = (n) => /\.(gcode|gco|g|ufp|nc)$/i.test(n)
const plain = (n) => n.replace(/\.gcode$/i, '')

export async function confirmPrint(path) {
    const meta = await call('server.files.metadata', { filename: path }).catch(() => ({}))
    const src = thumbnail(path, meta)
    const facts = [
        ['Print time', meta.estimated_time && `${duration(meta.estimated_time)}, done at ${clock(Date.now() + meta.estimated_time * 1000)}`],
        ['Filament', meta.filament_total && [metres(meta.filament_total), meta.filament_weight_total && Math.round(meta.filament_weight_total) + ' g', [...new Set((meta.filament_type ?? '').split(';'))].join(', ')].filter(Boolean).join(', ')],
        ['First layer', meta.first_layer_extr_temp && `${meta.first_layer_extr_temp}° nozzle, ${meta.first_layer_bed_temp ?? 0}° bed`],
        ['Layer height', meta.layer_height && meta.layer_height + ' mm'],
    ].filter(([, v]) => v)
    const spool = h('div')
    if (S.components.includes('spoolman')) import('./controls.js').then(async ({ spoolman, spoolRow, chooseSpool }) => {
        const { spool_id: id } = await call('server.spoolman.get_spool_id')
        const s = id && await spoolman('/v1/spool/' + id)
        spool.replaceChildren(s ? spoolRow(s, button('Change', chooseSpool)) : h('.line', h('span', 'No spool is selected'), button('Choose', chooseSpool)))
        if (s && meta.filament_weight_total > s.remaining_weight) spool.append(h('p.warn', `The spool has ${Math.round(s.remaining_weight)} g left, the print needs ${Math.round(meta.filament_weight_total)} g.`))
    }).catch(fail)
    const ok = await ask('Start this print?', { ok: 'Print', body: h('div', src && h('img.preview', { src, alt: '' }), h('p.file', plain(path)), h('dl.facts', facts.map(([k, v]) => h('div', h('dt', k), h('dd', v)))), spool) })
    if (!ok) return
    await call('printer.print.start', { filename: path })
    location.hash = '#/'
}

export async function upload(files, folder, print, root = 'gcodes') {
    for (const file of files) {
        const bar = h('progress', { max: 1, value: 0 })
        const text = h('span', file.name)
        const request = new XMLHttpRequest()
        const row = h('.toast', h('div', text, bar), h('button.quiet', { ariaLabel: 'Stop the upload', onclick: () => request.abort() }, '×'))
        document.getElementById('toasts').append(row)
        const form = new FormData()
        form.append('root', root)
        if (folder) form.append('path', folder)
        if (print) form.append('print', 'true')
        form.append('file', file)
        try {
            await new Promise((resolve, reject) => {
                request.upload.onprogress = (e) => (bar.value = e.loaded / e.total)
                request.onload = () => (request.status < 300 ? resolve() : reject(new Error(`${file.name}: ${JSON.parse(request.responseText || '{}').error?.message ?? 'the upload was refused'}`)))
                request.onerror = () => reject(new Error(`${file.name}: the connection was lost`))
                request.onabort = () => reject(new Error(`${file.name}: stopped`))
                request.open('POST', '/server/files/upload')
                request.send(form)
            })
            toast(file.name + ' is uploaded')
        } catch (e) { fail(e) }
        row.remove()
    }
}

export function show(root, scope, path) {
    let folder = path
    let data = { dirs: [], files: [] }
    const picked = new Set()
    const search = h('input', { type: 'search', placeholder: 'Search this folder', oninput: () => draw() })
    const sort = h('select', { ariaLabel: 'Sort by', onchange: () => { save('files.sort', sort.value); draw() } },
        Object.entries({ modified: 'Newest first', filename: 'Name', size: 'Largest first', estimated_time: 'Longest first', print_start_time: 'Last printed' }).map(([v, t]) => h('option', { value: v }, t)))
    sort.value = saved('files.sort', 'modified')
    const crumbs = h('.crumbs')
    const list = h('.files')
    const bulk = h('.row.bulk', { hidden: true })
    const space = h('p.note')
    const file = h('input', { type: 'file', multiple: true, hidden: true, accept: '.gcode,.g,.gco,.ufp,.nc' })
    const printToo = h('input', { type: 'checkbox' })
    file.onchange = () => { upload([...file.files], folder, printToo.checked).catch(fail); file.value = '' }
    const full = (n) => (folder ? folder + '/' : '') + n

    const queueBox = h('div')
    const box = h('.panel.fill.drop',
        h('.row', crumbs, h('.grow'), search, sort),
        h('.row', button('Upload', () => file.click(), { kind: 'primary' }), h('label.check', printToo, 'Print it right away'), h('.grow'),
            button('New folder', async () => {
                const v = await ask('New folder', { fields: [{ name: 'name', label: 'Name', required: true }], ok: 'Create' })
                if (v?.name) await call('server.files.post_directory', { path: 'gcodes/' + full(v.name) })
            })),
        file, bulk, list, space)
    root.append(box, queueBox)

    box.ondragover = (e) => { e.preventDefault(); box.classList.add('over') }
    box.ondragleave = (e) => box.contains(e.relatedTarget) || box.classList.remove('over')
    box.ondrop = (e) => {
        e.preventDefault()
        box.classList.remove('over')
        upload([...e.dataTransfer.files].filter((f) => isGcode(f.name)), folder, printToo.checked).catch(fail)
    }

    const remove = async (names, dirs = []) => {
        const n = names.length + dirs.length
        if (!await ask(n === 1 ? `Delete ${names[0] ?? dirs[0]}?` : `Delete ${n} files?`, { text: dirs.length ? 'Everything in the folder goes too.' : 'This can\'t be undone.', ok: 'Delete', danger: true })) return
        for (const d of dirs) await call('server.files.delete_directory', { path: 'gcodes/' + full(d), force: true })
        for (const f of names) await call('server.files.delete_file', { path: 'gcodes/' + full(f) })
        picked.clear()
    }
    const rename = async (name) => {
        const v = await ask('Rename or move', { fields: [{ name: 'to', label: 'Folder and name', value: full(name), required: true }], ok: 'Move' })
        if (!v?.to || v.to === full(name)) return
        // Moonraker would replace the other file without a word.
        const { files } = await call('server.files.get_directory', { path: ['gcodes', ...v.to.split('/').slice(0, -1)].join('/') })
        if (files.some((f) => f.filename === v.to.split('/').pop())) throw new Error('A file with this name is already there.')
        await call('server.files.move', { source: 'gcodes/' + full(name), dest: 'gcodes/' + v.to })
    }
    const enqueue = (names) => call('server.job_queue.post_job', { filenames: names.map(full) }).then(() => toast(names.length === 1 ? 'Added to the queue' : `${names.length} files added to the queue`))

    function details(f) {
        const src = thumbnail(full(f.filename), f)
        const d = dialog(plain(f.filename), [
            src && h('img.preview', { src, alt: '' }),
            h('dl.facts', [
                ['Size', bytes(f.size)], ['Uploaded', when(f.modified)], ['Print time', f.estimated_time && duration(f.estimated_time)],
                ['Last printed', f.print_start_time && when(f.print_start_time)], ['Slicer', f.slicer && `${f.slicer} ${f.slicer_version ?? ''}`],
                ['Filament', f.filament_total && metres(f.filament_total) + (f.filament_weight_total ? `, ${Math.round(f.filament_weight_total)} g` : '')],
                ['Material', f.filament_type && [...new Set(f.filament_type.split(';'))].join(', ')], ['Profile', f.filament_name && [...new Set(String(f.filament_name).split(';'))].join(', ')],
                ['Nozzle', f.nozzle_diameter && f.nozzle_diameter + ' mm'], ['Layer height', f.layer_height && f.layer_height + ' mm'], ['Height', f.object_height && f.object_height + ' mm'],
            ].filter(([, v]) => v).map(([k, v]) => h('div', h('dt', k), h('dd', v)))),
            h('.row', isGcode(f.filename) && [
                h('a.button', { href: '#/viewer/' + encodeURIComponent(full(f.filename)), onclick: () => d.close() }, 'Look inside'),
                button('Preheat', async () => {
                    const { setTarget } = await import('./dashboard.js')
                    if (!f.first_layer_extr_temp && !f.first_layer_bed_temp) throw new Error('The slicer left no temperatures in this file.')
                    if (f.first_layer_bed_temp) await setTarget('heater_bed', f.first_layer_bed_temp)
                    if (f.first_layer_extr_temp) await setTarget(P.toolhead.extruder, f.first_layer_extr_temp)
                }, { disabled: busy() }),
                S.components.includes('job_queue') && button('Add to queue', () => enqueue([f.filename])),
                button('Read it again', async () => { await call('server.files.metascan', { filename: full(f.filename) }); d.close(); await load() }, { title: 'Reads time, filament and pictures from the file again' }),
            ],
            h('a.button', { href: fileUrl('gcodes/' + full(f.filename)), download: f.filename }, 'Download'),
            button('Copy', async () => {
                const dot = f.filename.lastIndexOf('.')
                await call('server.files.copy', { source: 'gcodes/' + full(f.filename), dest: 'gcodes/' + full(`${f.filename.slice(0, dot)} copy${f.filename.slice(dot)}`) })
                d.close()
            }),
            button('Rename or move', () => { d.close(); return rename(f.filename) }),
            button('Delete', () => { d.close(); return remove([f.filename]) }, { kind: 'danger' })),
        ], [h('button.quiet', { value: '' }, 'Close'), isGcode(f.filename) && button('Print', () => { d.close(); return confirmPrint(full(f.filename)) }, { kind: 'primary', disabled: busy() })].filter(Boolean), { className: 'wide' })
    }

    function draw() {
        const parts = folder ? folder.split('/') : []
        crumbs.replaceChildren(h('a', { href: '#/files' }, 'Files'), ...parts.flatMap((p, i) => [' / ', h('a', { href: '#/files/' + encodeURIComponent(parts.slice(0, i + 1).join('/')) }, p)]))
        const text = search.value.toLowerCase()
        const by = sort.value
        const files = data.files.filter((f) => isGcode(f.filename) && f.filename.toLowerCase().includes(text))
            .sort((a, b) => (by === 'filename' ? a.filename.localeCompare(b.filename, undefined, { numeric: true }) : (b[by] ?? 0) - (a[by] ?? 0)))
        const dirs = data.dirs.filter((d) => !d.dirname.startsWith('.') && d.dirname.toLowerCase().includes(text)).sort((a, b) => a.dirname.localeCompare(b.dirname))
        list.replaceChildren(
            ...dirs.map((d) => h('.file-row', h('span'), h('a.pic.folder', { href: '#/files/' + encodeURIComponent(full(d.dirname)), tabIndex: -1 }), h('a.name', { href: '#/files/' + encodeURIComponent(full(d.dirname)) }, d.dirname), h('span.dim', 'Folder'),
                h('span.row', button('Rename', () => rename(d.dirname)), button('Delete', () => remove([], [d.dirname]))))),
            // A long list is drawn as far as it is read.
            ...files.slice(0, 200).map((f) => {
                const src = thumbnail(full(f.filename), f, 64)
                const check = h('input', { type: 'checkbox', checked: picked.has(f.filename), ariaLabel: 'Select ' + f.filename, onchange: () => { check.checked ? picked.add(f.filename) : picked.delete(f.filename); drawBulk() } })
                return h('.file-row', check, src ? h('img.pic', { src, alt: '', loading: 'lazy' }) : h('span.pic'),
                    h('button.name', { type: 'button', onclick: () => details(f) }, plain(f.filename)),
                    h('span.dim', [f.estimated_time && duration(f.estimated_time), f.filament_weight_total && Math.round(f.filament_weight_total) + ' g', bytes(f.size), by === 'print_start_time' ? (f.print_start_time ? 'printed ' + when(f.print_start_time) : 'never printed') : when(f.modified)].filter(Boolean).join(' · ')),
                    h('span.row', button('Print', () => confirmPrint(full(f.filename)), { disabled: busy() })))
            }))
        if (files.length > 200) list.append(h('p.note', `${files.length - 200} more. Search to find them.`))
        if (!files.length && !dirs.length) list.append(h('p.empty', text ? 'Nothing matches.' : 'Nothing here yet. Drop G-code files on this page, or let the slicer send them.'))
        drawBulk()
    }
    function drawBulk() {
        bulk.hidden = !picked.size
        const names = [...picked]
        bulk.replaceChildren(h('span', `${names.length} selected`), ...[
            S.components.includes('job_queue') && button('Add to queue', async () => { await enqueue(names); picked.clear(); draw() }),
            button('Move', async () => {
                const v = await ask('Move to a folder', { fields: [{ name: 'to', label: 'Folder, empty for the top', value: folder }], ok: 'Move' })
                if (!v) return
                const dest = ['gcodes', v.to].filter(Boolean).join('/')
                const there = (await call('server.files.get_directory', { path: dest })).files.map((f) => f.filename)
                const clash = names.find((n) => there.includes(n))
                if (clash) throw new Error(`${clash} is already in that folder.`)
                for (const n of names) await call('server.files.move', { source: 'gcodes/' + full(n), dest: `${dest}/${n}` })
                picked.clear()
            }),
            button('Delete', () => remove(names), { kind: 'danger' }),
            button('Clear', () => { picked.clear(); draw() }),
        ].filter(Boolean))
    }
    async function load() {
        data = await call('server.files.get_directory', { path: ['gcodes', folder].filter(Boolean).join('/'), extended: true })
        for (const n of picked) if (!data.files.some((f) => f.filename === n)) picked.delete(n)
        space.textContent = `${bytes(data.disk_usage.free)} free of ${bytes(data.disk_usage.total)}`
        draw()
    }
    // Deleting many files sends an event for each.
    let timer
    const later = () => { clearTimeout(timer); timer = setTimeout(() => load().catch(fail), 150) }
    if (S.connected) load().catch(fail)
    on('connected', later, scope)
    on('notify_filelist_changed', later, scope)
    on('notify_metadata_update', later, scope)
    if (S.components.includes('job_queue')) queue(queueBox, scope)
}

function queue(root, scope) {
    const draw = ({ queued_jobs: jobs, queue_state: state }) => root.replaceChildren(h('.panel',
        h('h2', 'Queue'),
        jobs.length ? jobs.map((j, i) => h('.line', h('span', `${i + 1}. ${plain(j.filename)}`),
            i > 0 && button('Up', async () => {
                // Moonraker has no command to reorder, so the queue is written again.
                const names = jobs.map((x) => x.filename)
                names.splice(i - 1, 0, ...names.splice(i, 1))
                await call('server.job_queue.post_job', { filenames: names, reset: true })
            }),
            button('Remove', () => call('server.job_queue.delete_job', { job_ids: [j.job_id] })))) : h('p.empty', 'Add files to print them one after the other.'),
        jobs.length > 0 && [
            h('p.note', { paused: 'The queue is paused.', ready: 'The next one starts when the current print ends. Clear the bed in between.', loading: 'Loading the next one.', starting: 'Starting the next one.' }[state]),
            h('.row', state === 'paused' ? button('Start queue', () => call('server.job_queue.start'), { kind: 'primary' }) : button('Pause queue', () => call('server.job_queue.pause')),
                button('Empty queue', async () => (await ask('Empty the queue?', { ok: 'Empty it', danger: true })) && call('server.job_queue.delete_job', { all: true })))]))
    const load = () => call('server.job_queue.status').then(draw)
    load().catch(fail)
    on('notify_job_queue_changed', () => load().catch(fail), scope)
}
