// Moonraker's job queue: what prints next.
const plain = (n) => n.replace(/^.*\//, '').replace(/\.gcode$/i, '')

export const enqueue = (planar, names) => planar.call('server.job_queue.post_job', { filenames: names }).then(() => planar.ui.toast(names.length === 1 ? `${plain(names[0])} is in the queue` : `${names.length} are in the queue`))

export function queueBox(planar) {
    const { h, button, ask, duration, fail, filename } = planar.ui, { call } = planar
    const list = h('.list'), hold = h('span'), el = h('.card.queue', h('.ph', h('h2', 'Queue'), hold), list)
    const metas = new Map()
    const about = (f) => { if (!metas.has(f)) metas.set(f, call('server.files.metadata', { filename: f }).catch(() => ({}))); return metas.get(f) }
    async function draw({ queued_jobs: jobs, queue_state: state }) {
        // The same file several times in a row is one line.
        const groups = []
        for (const j of jobs) groups.at(-1)?.file === j.filename ? groups.at(-1).ids.push(j.job_id) : groups.push({ file: j.filename, ids: [j.job_id] })
        const infos = await Promise.all(groups.slice(0, 30).map((g) => about(g.file)))
        const write = (next) => call('server.job_queue.post_job', { filenames: next.flatMap((g) => g.ids.map(() => g.file)), reset: true }) // it has no command to reorder
        hold.replaceChildren(...(jobs.length ? [state === 'paused'
            ? button('Go on', async () => {
                if (!planar.printing && !await ask(`Print ${plain(jobs[0].filename)} now?`, { text: 'It starts at once. The bed must be free.', ok: 'Print', icon: 'play' })) return
                await call('server.job_queue.start')
            }, { icon: 'play', small: true, name: planar.printing ? 'Print the next one when this print ends' : 'Print the next one' })
            : button('Hold', () => call('server.job_queue.pause'), { icon: 'pause', small: true, name: 'Don\'t start the next one by itself' })] : []))
        list.replaceChildren(...groups.map((g, i) => {
            const m = infos[i] ?? {}, src = planar.thumbnail(g.file, m, 40)
            return h('.rw', src ? h('img.th', { src, alt: '' }) : h('span.th'), h('span.nm', g.ids.length > 1 && h('b', g.ids.length + ' ×'), filename(g.file)), h('span.t.r.muted', m.estimated_time ? duration(m.estimated_time * g.ids.length) : ''),
                h('span.acts', i > 0 && button('', () => write([...groups.slice(0, i - 1), g, groups[i - 1], ...groups.slice(i + 1)]), { icon: 'up', small: true, name: `${plain(g.file)} earlier` }),
                    button('', () => call('server.job_queue.delete_job', { job_ids: [g.ids.at(-1)] }), { icon: 'x', small: true, name: `Take ${plain(g.file)} off the queue` })))
        }))
        if (!jobs.length) list.replaceChildren(h('.empty', 'Nothing waits'))
    }
    const load = () => { if (planar.state !== 'connecting') call('server.job_queue.status').then(draw).catch((e) => planar.has('job_queue') && fail(e)) }
    load()
    planar.on('state', load)
    planar.on('printing', load)
    planar.on('notify_job_queue_changed', load)
    return { el }
}
