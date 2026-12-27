// The newest files, on a free printer. One press asks before it prints.
import { startDialog } from './start.js'
import { isGcode } from './upload.js'

export function recent(planar, el) {
    const { h, filename, duration, fail } = planar.ui, end = new AbortController(), MOST = 4
    const box = h('.m-files.recent')
    let files = [], room = 0, round = 0, timer
    el.append(box)

    const one = (f) => {
        const src = planar.thumbnail(f.path, f.meta, 40)
        return h('button', { type: 'button', title: f.path, onclick: () => startDialog(planar, f.path, f.meta).catch(fail) }, src ? h('img.th', { src, alt: '' }) : h('span.th'),
            h('span', filename(f.path), h('small', f.meta.estimated_time ? duration(f.meta.estimated_time) : '')))
    }
    const draw = () => box.replaceChildren(...files.slice(0, room).map(one))
    async function load() {
        const mine = ++round, all = await planar.call('server.files.list', { root: 'gcodes' })
        const newest = all.filter((f) => isGcode(f.path)).sort((a, b) => b.modified - a.modified).slice(0, MOST)
        const got = await Promise.all(newest.map(async (f) => ({ path: f.path, meta: await planar.call('server.files.metadata', { filename: f.path }).catch(() => ({})) })))
        if (mine !== round || end.signal.aborted) return
        files = got
        draw()
    }
    const quiet = () => load().catch(() => {})
    const size = new ResizeObserver(() => { const n = Math.max(1, Math.min(MOST, Math.floor(box.clientWidth / 190))); if (n !== room) { room = n; draw() } })
    size.observe(box)
    // A slicer's upload says so several times.
    planar.on('notify_filelist_changed', (e) => { if (!end.signal.aborted && e?.item?.root === 'gcodes') { clearTimeout(timer); timer = setTimeout(quiet, 500) } })
    quiet()
    return () => { end.abort(); clearTimeout(timer); size.disconnect(); box.remove() }
}
