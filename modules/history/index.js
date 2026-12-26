// What was printed, a month at a time: how it ended, how much filament, and what is due after so many hours.
const WORDS = { completed: 'Finished', cancelled: 'Cancelled', error: 'Failed', in_progress: 'Printing', klippy_shutdown: 'Klipper shut down', klippy_disconnect: 'Klipper was lost', interrupted: 'Interrupted', server_exit: 'Moonraker stopped' }
const plain = (n) => n.replace(/^.*\//, '').replace(/\.gcode$/i, '')

export function all(el, planar) {
    const { h, icon, put, button, ask, dialog, toast, fail, duration, clock, day, filaments, filename } = planar.ui, { call } = planar
    const month = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    let jobs = [], notes = {}, care = [], totals = {}
    const read = (key, other) => call('server.database.get_item', { namespace: 'planar', key }).then((r) => r.value ?? other, () => other)
    const write = (key, value) => call('server.database.post_item', { namespace: 'planar', key, value })

    const back = button('', () => turn(-1), { icon: 'M13 4L6 10l7 6z', name: 'The month before' }), on = button('', () => turn(1), { icon: 'M7 4l7 6-7 6z', name: 'The month after' }), name = h('h2')
    const sums = h('.sums'), plot = h('.plot'), list = h('.list'), dues = h('.due'), use = h('.use')
    el.append(h('.hist', h('.bar', back, on, name, sums, button('', csv, { icon: 'load', name: 'Save as a table (CSV)' })), h('.card.chart', plot), h('.card.rows', list),
        h('.side', h('.card', h('.ph', h('h2', 'Care'), button('Add', add, { icon: 'add', small: true })), dues), h('.card', h('.ph', h('h2', 'Filament')), use))))

    // The share of the slicer's weight that was used, or else 1.75 mm of something like ABS.
    const grams = (j) => { const m = j.metadata ?? {}, w = m.filament_weight_total ?? m.filament_weights?.reduce((a, b) => a + b, 0); return w && m.filament_total ? w * j.filament_used / m.filament_total : j.filament_used * 0.0025 }
    const kilos = (g) => (g < 1000 ? [Math.round(g), 'g'] : [(g / 1000).toFixed(g < 1e4 ? 2 : 1), 'kg'])
    const bad = (j) => !['completed', 'in_progress'].includes(j.status)
    const main = (j) => filaments(j.metadata).reduce((a, b) => (!a || b.grams > a.grams ? b : a), null)
    const when = (s) => `${day(s)} ${clock(s * 1000)}`

    function draw() {
        put(name, month.toLocaleDateString('en-GB', { month: 'long', ...(month.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) }))
        on.disabled = month.getMonth() === new Date().getMonth() && month.getFullYear() === new Date().getFullYear()
        const done = jobs.filter((j) => j.status !== 'in_progress'), failed = done.filter(bad).length, [w, unit] = kilos(jobs.reduce((a, j) => a + grams(j), 0)), hours = jobs.reduce((a, j) => a + j.print_duration, 0) / 3600
        sums.replaceChildren(...[['ok', done.length - failed, '', 'Finished'], ['x', failed, '', 'Did not finish'], ['clock', hours < 10 ? hours.toFixed(1) : Math.round(hours), 'h', 'Printing'], ['spool', w, unit, 'Filament']].map(([i, v, u, t]) => h('span', { title: t }, icon(i), h('b', String(v)), u && ' ' + u)))
        chart()
        list.replaceChildren(...jobs.map((j) => {
            const src = j.exists && planar.thumbnail(j.filename, j.metadata, 40), f = main(j)
            return h('button.rw', { type: 'button', title: j.filename, onclick: () => open(j) }, h('span.end' + (j.status === 'completed' ? '.ok' : bad(j) ? '.bad' : ''), { title: WORDS[j.status] ?? j.status }, icon(j.status === 'completed' ? 'ok' : bad(j) ? 'x' : 'play')),
                src ? h('img.th', { src, alt: '', loading: 'lazy' }) : h('span.th'), h('span.nm', filename(j.filename), notes[j.job_id] && h('span.warn', { title: notes[j.job_id] }, icon('edit'))),
                h('span.r', duration(j.print_duration)), h('span.r.w.muted', kilos(grams(j)).join(' ')), h('i.dot.w', { style: f?.color ? '--c:' + f.color : '' }), h('span.r.d.muted', when(j.start_time)))
        }))
        if (!jobs.length) list.append(h('.empty', 'Nothing was printed'))
        const per = {}
        for (const j of jobs) { const fs = filaments(j.metadata), all = fs.reduce((a, f) => a + (f.grams || 0), 0); for (const f of fs.length ? fs : [{ type: '' }]) (per[f.type || 'Other'] ??= 0, per[f.type || 'Other'] += grams(j) * (all ? (f.grams || 0) / all : 1 / (fs.length || 1))) }
        const most = Math.max(...Object.values(per)), top = Object.entries(per).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1])
        use.replaceChildren(...top.slice(0, 5).map(([t, v]) => h('.rw', h('b.ell', t), h('.hb', h('i', { style: `width:${100 * v / most}%` })), h('span.r.muted', kilos(v).join(' ')))))
        if (!top.length) use.append(h('.empty', 'None'))
        drawCare()
    }

    // Hours of each day (the list has the same prints for a keyboard), a block for each print in the colour of its filament. Hatched: it did not finish.
    function chart() {
        const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(), cols = Array.from({ length: days }, () => [])
        for (const j of [...jobs].reverse()) cols[new Date(j.start_time * 1000).getDate() - 1].push(j)
        const most = Math.max(1 / 3600, ...cols.map((c) => c.reduce((a, j) => a + j.print_duration, 0) / 3600)), top = [0.5, 1, 2, 4, 8, 12, 16, 24, 48].find((t) => t >= most) ?? Math.ceil(most / 24) * 24
        const label = (v) => (v < 1 ? `${v * 60} min` : `${v} h`)
        plot.replaceChildren(h('span.y', { style: 'top:0' }, label(top)), h('span.y', { style: 'top:50%' }, label(top / 2)), h('.cols', cols.map((c, i) => h('.col', h('.stack', c.map((j) => {
            const f = main(j)
            return h('button.block' + (bad(j) ? '.cut' : ''), { type: 'button', tabIndex: -1, ariaLabel: `${plain(j.filename)}, ${duration(j.print_duration)}, ${WORDS[j.status] ?? j.status}`, title: `${plain(j.filename)}\n${duration(j.print_duration)}, ${(WORDS[j.status] ?? j.status).toLowerCase()}`, style: `height:${100 * j.print_duration / 3600 / top}%;--c:${f?.color ?? 'var(--muted)'}`, onclick: () => open(j) })
        })), h('small', i % 5 ? h('span.odd', String(i + 1)) : String(i + 1))))))
    }

    async function open(j) {
        const m = j.metadata ?? {}, src = j.exists && planar.thumbnail(j.filename, m, 250), f = main(j)
        const rows = [['Ended', WORDS[j.status] ?? j.status], ['From', when(j.start_time)], j.end_time && ['To', when(j.end_time)], ['Printing', duration(j.print_duration)], j.total_duration - j.print_duration > 60 && ['Pauses and heating', duration(j.total_duration - j.print_duration)],
            m.estimated_time && ['The slicer\'s guess', duration(m.estimated_time)], ['Filament', `${kilos(grams(j)).join(' ')}, ${(j.filament_used / 1000).toFixed(1)} m${f?.type ? ' ' + f.type : ''}`], m.layer_height && ['Layers', m.layer_height + ' mm'],
            ...(j.auxiliary_data ?? []).filter((a) => [a.value].flat().length && a.value != null).map((a) => [a.description, `${[a.value].flat().join(', ')} ${a.units ?? ''}`])].filter(Boolean)
        const d = dialog(plain(j.filename), h('.job', src && h('img.th', { src, alt: '' }), h('dl', rows.map(([k, v]) => h('.rw', h('dt.muted', k), h('dd.r', v)))), notes[j.job_id] && h('p.note', notes[j.job_id])), [
            j.exists && button('Print again…', () => { d.close(); return planar.slot('start', j.filename) }, { icon: 'play', kind: 'primary', idle: true }),
            button('Note', async () => {
                const v = await ask('A note', { fields: [{ name: 'text', label: 'What happened, or what to change', value: notes[j.job_id] }], ok: 'Save', icon: 'save' })
                if (!v) return
                // Read again first, as another browser may have written one meanwhile.
                notes = { ...await read('notes', {}), [j.job_id]: v.text }
                if (!v.text) delete notes[j.job_id]
                await write('notes', notes)
                d.close()
                draw()
            }, { icon: 'edit' }),
            button('', async () => { if (await ask('Take it out of the history?', { text: 'The file stays.', ok: 'Take out', danger: true })) { await call('server.history.delete_job', { uid: j.job_id }); d.close(); await load() } }, { icon: 'bin', name: 'Take it out of the history' }),
        ].filter(Boolean), { width: 560 })
    }

    // ---- Care: a name, and after how many hours of printing it is due

    const hours = () => (totals.total_print_time ?? 0) / 3600
    const saveCare = async (change) => { care = change(await read('care', [])); await write('care', care); drawCare() }
    function drawCare() {
        const left = (c) => c.every - (hours() - c.since)
        dues.replaceChildren(...[...care].sort((a, b) => left(a) / a.every - left(b) / b.every).slice(0, 6).map((c) => {
            const l = left(c), late = l <= c.every * 0.1
            return h('button.rw' + (late ? '.late' : ''), { type: 'button', title: `Every ${c.every} hours of printing`, onclick: () => one(c) }, h('span.ell', c.name), h('.hb', h('i', { style: `width:${Math.max(0, Math.min(100, 100 * (1 - l / c.every)))}%` })), h('span.r', l <= 0 ? 'due' : Math.round(l) + ' h'))
        }))
        if (!care.length) dues.append(h('.empty', 'Say, grease the rails every 200 h'))
    }
    function one(c) {
        const same = (x) => x.name === c.name && x.every === c.every
        const d = dialog(c.name, h('p', `Every ${c.every} hours of printing. Last done ${Math.round(hours() - c.since)} hours ago.`), [
            button('Done now', async () => { await saveCare((l) => l.map((x) => (same(x) ? { ...x, since: hours() } : x))); d.close() }, { icon: 'ok', kind: 'primary' }),
            button('Remove', async () => { await saveCare((l) => l.filter((x) => !same(x))); d.close() }, { icon: 'bin' })], { width: 420 })
    }
    async function add() {
        const v = await ask('A new reminder', { ok: 'Add', icon: 'add', fields: [{ name: 'name', label: 'What', placeholder: 'Clean the camera', required: true }, { name: 'every', label: 'Every, hours printed', type: 'number', value: 200, required: true }] })
        if (v?.name && +v.every > 0) await saveCare((l) => [...l, { name: v.name, every: +v.every, since: hours() }])
    }

    function csv() {
        // A spreadsheet would run a cell that starts like a formula.
        const cell = (v) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) && isNaN(s) ? "'" + s : s).replace(/"/g, '""')}"` }, iso = (s) => (s ? new Date(s * 1000).toISOString() : '')
        const rows = [['file', 'result', 'start', 'end', 'print seconds', 'total seconds', 'filament mm', 'grams', 'note'], ...jobs.map((j) => [j.filename, j.status, iso(j.start_time), iso(j.end_time), Math.round(j.print_duration), Math.round(j.total_duration), Math.round(j.filament_used), Math.round(grams(j)), notes[j.job_id]])]
        const a = h('a', { href: URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })), download: `prints-${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}.csv` })
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
        toast(a.download)
    }

    async function load() {
        const from = +month
        const [got, t, n, c] = await Promise.all([call('server.history.list', { limit: 1000, since: from / 1000, before: +new Date(month.getFullYear(), month.getMonth() + 1, 1) / 1000 }), call('server.history.totals'), read('notes', {}), read('care', [])])
        if (from !== +month) return
        jobs = got.jobs
        totals = t.job_totals
        notes = n
        care = c
        draw()
    }
    const turn = (by) => { month.setMonth(month.getMonth() + by); return load() }
    let begun
    const begin = () => { if (planar.state === 'connecting') { begun = false; return } if (begun) return; begun = true; load().catch(fail) }
    begin()
    planar.on('state', begin)
    planar.on('notify_history_changed', () => load().catch(fail))
}
