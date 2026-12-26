// What each printer did today, does now, and has waiting: a block for each print, in the colour of its filament.
export function day(fleet, planar, tell) {
    const { h, put, clock, color } = planar.ui
    const hours = h('.hours'), rows = fleet.map((p) => { const track = h('.track'); return { p, track, jobs: [], queue: [], e: h('.lane', h('span.ell', p.printer), track) } }), now = h('i.now')
    const root = h('.card.day', rows.map((r) => r.e), h('.lane', h('span'), hours))
    const midnight = () => new Date().setHours(0, 0, 0, 0) / 1000
    const name = (f) => f.replace(/^.*\//, '').replace(/\.gcode$/i, ''), ink = (meta) => color(planar.ui.filaments(meta)[0]?.color) ?? 'var(--accent)'
    async function load(r) {
        if (r.p.state === 'connecting') return
        const [list, queue] = await Promise.all([
            r.p.has('history') ? r.p.call('server.history.list', { since: midnight(), limit: 50, order: 'desc' }).catch(() => null) : null,
            r.p.has('job_queue') ? r.p.call('server.job_queue.status').catch(() => null) : null,
        ])
        r.jobs = (list?.jobs ?? []).filter((j) => j.end_time)
        r.queue = await Promise.all((queue?.queued_jobs ?? []).slice(0, 6).map(async (q) => ({ file: q.filename, meta: await r.p.call('server.files.metadata', { filename: q.filename }).catch(() => ({})) })))
        if (!planar.signal.aborted) draw()
    }
    function draw() {
        const t = Date.now() / 1000, all = rows.map((r) => {
            const l = r.jobs.map((j) => ({ from: Math.max(midnight(), j.start_time), to: j.end_time, kind: j.status === 'completed' ? '' : 'bad', file: j.filename, c: ink(j.metadata), j }))
            const { print_stats: s } = r.p.status, job = r.p.printing && r.job
            let free = t
            if (job) {
                const rest = job.remaining() ?? 0, c = ink(job.meta)
                l.push({ from: Math.max(midnight(), t - Math.max(s.total_duration ?? 0, s.print_duration ?? 0)), to: t, kind: '', file: s.filename, c }, { from: t, to: t + rest, kind: 'todo', file: '', c })
                free = t + rest
            }
            for (const q of r.queue) { const to = free + (q.meta.estimated_time ?? 1800); l.push({ from: free, to, kind: 'waits', file: q.file, c: ink(q.meta) }); free = to }
            return l
        })
        const flat = all.flat(), start = Math.floor(Math.min(t - 7200, ...flat.map((b) => b.from)) / 3600) * 3600, end = Math.min(start + 129600, Math.max(t + 14400, ...flat.map((b) => b.to))), at = (x) => (x - start) / (end - start) * 100
        rows.forEach((r, i) => r.track.replaceChildren(...all[i].filter((b) => b.from < end).map((b) => h('i.block' + (b.kind && '.' + b.kind), { title: b.file ? `${name(b.file)}, ${clock(b.from * 1000)} to ${clock(b.to * 1000)}${b.kind === 'bad' ? ', ' + b.j.status : b.kind === 'waits' ? ', waits in the queue' : ''}` : '', style: `left:${at(b.from)}%;width:${Math.max(0.3, at(Math.min(end, b.to)) - at(b.from))}%;--c:${b.c}` }, b.file && at(b.to) - at(b.from) > 5 ? name(b.file) : '')), h('i.now', { style: `left:${at(t)}%` })))
        const near = Math.max(5, 3400 / (hours.clientWidth || 600)), step = [1, 2, 3, 4, 6].find((s) => (end - start) / 3600 / s <= (hours.clientWidth < 400 ? 6 : 9)) ?? 6, marks = []
        for (let d = new Date(start * 1000); d / 1000 < end; d = new Date(+d + 3600000)) if (d.getHours() % step === 0 && Math.abs(at(d / 1000) - at(t)) > near && at(d / 1000) < 97) marks.push(h('span', { style: `left:${at(d / 1000)}%` }, String(d.getHours()).padStart(2, '0')))
        hours.replaceChildren(...marks, h('b', { style: `left:${at(t)}%` }, clock(t * 1000)))
        const jobs = rows.flatMap((r) => r.jobs), sum = (f) => jobs.reduce((a, j) => a + (f(j) || 0), 0)
        tell({ done: jobs.filter((j) => j.status === 'completed').length, bad: jobs.filter((j) => j.status !== 'completed').length, hours: sum((j) => j.print_duration) / 3600,
            // By the slicer's weight, and as far as it got.
            grams: sum((j) => (j.metadata?.filament_weight_total && j.metadata.filament_total ? j.metadata.filament_weight_total * Math.min(1, j.filament_used / j.metadata.filament_total) : j.filament_used * 0.00298)) })
    }
    for (const r of rows) {
        r.job = r.p.job()
        r.job.on(draw)
        const quiet = () => load(r).catch(() => {})
        quiet()
        r.p.on('state', (s) => s !== 'connecting' && quiet())
        for (const n of ['notify_history_changed', 'notify_job_queue_changed']) r.p.on(n, quiet)
        r.p.on('printing', quiet)
    }
    draw()
    const timer = setInterval(draw, 30000)
    const size = new ResizeObserver(draw)
    size.observe(hours)
    planar.onClose(() => { clearInterval(timer); size.disconnect() })
    return root
}
