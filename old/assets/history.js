// What was printed, how it ended, and what is due after so many hours.
import { ask, button, call, dialog, duration, fail, h, metres, on, panel, thumbnail, toast, when } from './core.js'
import { confirmPrint } from './files.js'

const words = { completed: 'Finished', cancelled: 'Cancelled', error: 'Failed', in_progress: 'Printing', klippy_shutdown: 'Klipper stopped', klippy_disconnect: 'Klipper was lost', interrupted: 'Interrupted', server_exit: 'Moonraker stopped' }
const good = (s) => (s === 'completed' ? 'good' : ['cancelled', 'in_progress'].includes(s) ? '' : 'bad')
const NAMESPACE = 'printer_ui'
const read = (key, fallback) => call('server.database.get_item', { namespace: NAMESPACE, key }).then((r) => r.value).catch(() => fallback)
const write = (key, value) => call('server.database.post_item', { namespace: NAMESPACE, key, value })

export function show(root, scope) {
    const tiles = h('.tiles')
    const bars = h('.bars')
    const list = h('.files')
    const search = h('input', { type: 'search', placeholder: 'Search', oninput: () => draw() })
    const filter = h('select', { ariaLabel: 'Show', onchange: () => draw() }, [['', 'All prints'], ['completed', 'Finished'], ['cancelled', 'Cancelled'], ['bad', 'Failed']].map(([v, t]) => h('option', { value: v }, t)))
    const due = h('div')
    let jobs = []
    let notes = {}
    let totals = {}
    let limit = 50

    const matching = () => jobs.filter((j) => j.filename.toLowerCase().includes(search.value.toLowerCase()) && (!filter.value || (filter.value === 'bad' ? good(j.status) === 'bad' : j.status === filter.value)))

    function draw() {
        const shown = matching()
        list.replaceChildren(...shown.slice(0, limit).map((j) => {
            const src = thumbnail(j.filename, j.metadata, 64)
            return h('.file-row.no-check', src && j.exists ? h('img.pic', { src, alt: '', loading: 'lazy' }) : h('span.pic'),
                h('button.name', { type: 'button', onclick: () => details(j) }, j.filename.replace(/\.gcode$/i, '')),
                h('span.dim', h('b.status', { 'data-state': good(j.status) }, words[j.status] ?? j.status), ` · ${when(j.start_time)} · ${duration(j.print_duration)} · ${metres(j.filament_used)}`, notes[j.job_id] && ` · ${notes[j.job_id]}`),
                h('span.row', j.exists && button('Print again', () => confirmPrint(j.filename))))
        }))
        if (shown.length > limit) list.append(button(`Show ${Math.min(50, shown.length - limit)} more`, () => { limit += 50; draw() }))
        if (!shown.length) list.append(h('p.empty', jobs.length ? 'Nothing matches.' : 'Nothing was printed yet.'))
    }

    function details(j) {
        const m = j.metadata ?? {}
        const d = dialog(j.filename, [
            h('dl.facts', [
                ['Result', words[j.status] ?? j.status], ['Started', when(j.start_time)], ['Ended', j.end_time && when(j.end_time)], ['Printing', duration(j.print_duration)],
                ['With pauses', duration(j.total_duration)], ['Slicer\'s guess', m.estimated_time && duration(m.estimated_time)], ['Filament', metres(j.filament_used)], ['Material', m.filament_type && [...new Set(m.filament_type.split(';'))].join(', ')],
                ['Layer height', m.layer_height && m.layer_height + ' mm'], ...(j.auxiliary_data ?? []).map((a) => [a.description, `${Array.isArray(a.value) ? a.value.join(', ') : a.value} ${a.units ?? ''}`]),
            ].filter(([, v]) => v).map(([k, v]) => h('div', h('dt', k), h('dd', v)))),
            notes[j.job_id] && h('p', notes[j.job_id]),
        ], [h('button.quiet', { value: '' }, 'Close'),
            button('Delete', async () => {
                if (!await ask('Delete this entry?', { text: 'The file stays.', ok: 'Delete', danger: true })) return
                await call('server.history.delete_job', { uid: j.job_id }); d.close(); await load()
            }),
            button('Note', async () => {
                const v = await ask('Note', { fields: [{ name: 'text', label: 'Text', value: notes[j.job_id] }], ok: 'Save' })
                if (!v) return
                notes = { ...notes, [j.job_id]: v.text || undefined }
                await write('notes', notes); d.close(); draw()
            })], { className: 'wide' })
    }

    function drawTotals() {
        const done = jobs.filter((j) => j.status !== 'in_progress')
        const ok = done.filter((j) => j.status === 'completed').length
        tiles.replaceChildren(...[
            ['Prints', totals.total_jobs], ['Time printing', duration(totals.total_print_time)], ['Filament', metres(totals.total_filament_used)],
            ['Longest print', duration(totals.longest_print)], ['Finished', done.length ? Math.round((100 * ok) / done.length) + '%' : '–'],
        ].map(([k, v]) => h('.tile', h('span', k), h('b', v))))
        // Hours for each of the last 30 days, by the day a print started.
        const days = Array.from({ length: 30 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 29 + i); return { d, h: 0 } })
        for (const j of jobs) {
            const day = new Date(j.start_time * 1000); day.setHours(0, 0, 0, 0)
            const hit = days.find((x) => +x.d === +day)
            if (hit) hit.h += j.print_duration / 3600
        }
        const max = Math.max(...days.map((x) => x.h))
        const day = (d) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
        bars.hidden = !max
        bars.replaceChildren(h('.plot', days.map((x) => h('div', { title: `${day(x.d)}: ${duration(x.h * 3600)}` }, h('i', { style: `height:${x.h ? Math.max(2, (100 * x.h) / max) : 0}%` })))),
            h('.scale', h('span', day(days[0].d)), h('span', `most in a day: ${duration(max * 3600)}`), h('span', 'today')))
    }

    // ---- Maintenance: a name, and after how many hours or metres it is due.

    async function maintenance() {
        const items = await read('maintenance', [])
        const now = { hours: (totals.total_print_time ?? 0) / 3600, metres: (totals.total_filament_used ?? 0) / 1000 }
        const store = async (next) => { await write('maintenance', next); await maintenance() }
        due.replaceChildren(...items.map((m) => {
            const used = now[m.unit] - m.since
            const late = used >= m.every
            return h('.line', h('span', m.name, h('small', ` every ${m.every} ${m.unit}`)), h('span.num', { 'data-state': late ? 'bad' : '' }, late ? `due, ${Math.round(used)} ${m.unit}` : `${Math.round(used)} of ${m.every} ${m.unit}`),
                button('Done', async () => (await ask(`${m.name} is done?`, { text: 'It counts from zero again.', ok: 'Done' })) && store(items.map((x) => (x === m ? { ...m, since: now[m.unit] } : x)))),
                button('Remove', async () => (await ask(`Remove ${m.name}?`, { ok: 'Remove', danger: true })) && store(items.filter((x) => x !== m))))
        }), items.length ? '' : h('p.empty', 'For example: grease the rails every 200 hours.'),
        button('Add', async () => {
            const v = await ask('Add maintenance', { ok: 'Add', fields: [{ name: 'name', label: 'What', required: true }, { name: 'every', label: 'Every', type: 'number', value: 200, required: true }, { name: 'unit', label: 'Counted in', options: [['hours', 'hours of printing'], ['metres', 'metres of filament']], value: 'hours' }] })
            if (v?.name && +v.every > 0) await store([...items, { name: v.name, every: +v.every, unit: v.unit, since: now[v.unit] }])
        }))
    }

    function csv() {
        const cell = (v) => {
            const s = String(v ?? '')
            // A spreadsheet would run a cell that starts like a formula.
            return `"${(/^[=+\-@]/.test(s) && isNaN(s) ? "'" + s : s).replace(/"/g, '""')}"`
        }
        const rows = [['file', 'result', 'start', 'end', 'print seconds', 'total seconds', 'filament mm', 'note'], ...matching().map((j) => [j.filename, j.status, new Date(j.start_time * 1000).toISOString(), j.end_time ? new Date(j.end_time * 1000).toISOString() : '', Math.round(j.print_duration), Math.round(j.total_duration), Math.round(j.filament_used), notes[j.job_id]])]
        const a = h('a', { href: URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })), download: 'prints.csv' })
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
        toast('prints.csv is saved')
    }

    async function load() {
        // The newest thousand. More would only slow the page down.
        const [h1, t, n] = await Promise.all([call('server.history.list', { limit: 1000 }), call('server.history.totals'), read('notes', {})])
        jobs = h1.jobs
        totals = t.job_totals
        notes = n
        draw()
        drawTotals()
        await maintenance()
    }
    root.append(h('.panel.fill', tiles, bars, h('.row', search, filter, h('.grow'), button('Save as CSV', csv)), list), h('.side', panel('Maintenance', {}, due)))
    load().catch(fail)
    on('notify_history_changed', () => load().catch(fail), scope)
}
