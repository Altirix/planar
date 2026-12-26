// What is known about the file that prints, and what follows from it.
export function createJob(planar) {
    let file = '', meta = {}
    const seen = planar.store.get('tools', { file: '', at: [] }) // which tool printed which layer, as far as this page saw it
    const heard = []
    const S = () => planar.status
    // OrcaSlicer's list is JSON, that of others is split by semicolons.
    const materials = () => { const v = meta.filament_type ?? ''; try { return [JSON.parse(v)].flat() } catch { return v.split(';') } }
    const job = {
        get meta() { return meta },
        on: (fn) => heard.push(fn),
        last: () => (S().print_stats?.filename ?? '').replace(/^.*\//, '').replace(/\.gcode$/i, ''),
        progress() {
            const c = S().virtual_sdcard ?? {}, { gcode_start_byte: a, gcode_end_byte: b } = meta
            // The pictures in the header are part of the file, but not of the print.
            if (a != null && b > a) return Math.min(1, Math.max(0, (c.file_position - a) / (b - a)))
            return c.progress ?? 0
        },
        // Between the slicer's guess and the pace so far, as neither is good alone.
        remaining() {
            const p = job.progress(), spent = S().print_stats?.print_duration ?? 0, guesses = []
            if (p > 0.02 && spent > 60) guesses.push(spent / p - spent)
            if (meta.estimated_time) guesses.push(meta.estimated_time * (1 - p) / (S().gcode_move?.speed_factor || 1))
            return guesses.length ? guesses.reduce((a, b) => a + b) / guesses.length : null
        },
        layers() {
            const { info = {}, print_duration } = S().print_stats ?? {}, first = meta.first_layer_height ?? meta.layer_height
            const total = info.total_layer ?? meta.layer_count ?? (meta.object_height && meta.layer_height ? Math.max(0, Math.round((meta.object_height - first) / meta.layer_height)) + 1 : null)
            const z = S().gcode_move?.gcode_position?.[2] ?? 0
            const now = info.current_layer ?? (total && print_duration > 0 && meta.layer_height ? Math.min(total, Math.max(0, Math.ceil((z - first) / meta.layer_height + 1))) : null)
            return { now, total }
        },
        tool: () => S().toolchanger?.tool_number ?? +(S().toolhead?.extruder?.slice(8) || 0),
        color(layer) {
            const t = layer == null ? job.tool() : seen.at[layer] ?? job.tool()
            return job.filament(t).color ?? '#4b8df0'
        },
        // The colour and material of a tool: from its macro's variables, else from the file.
        filament(t) {
            const name = Object.keys(S()).find((o) => o.toLowerCase() === 'gcode_macro t' + t), m = S()[name] ?? {}
            const color = m.color || meta.filament_colors?.[t], hex = /^#?([0-9a-f]{6})/i.exec(color ?? '')
            return { color: hex ? '#' + hex[1] : null, material: m.material || materials()[t] || '', spool: m.spool_id ?? null }
        },
    }
    planar.watch({ print_stats: ['filename', 'state', 'info'] }, async (s) => {
        const p = s.print_stats
        if (!p) return
        const { now } = job.layers()
        if (now != null && planar.printing) {
            if (seen.file !== p.filename) Object.assign(seen, { file: p.filename, at: [] })
            if (seen.at[now] !== job.tool()) { seen.at[now] = job.tool(); planar.store.set('tools', seen) }
        }
        if (p.filename === file) return
        file = p.filename
        meta = {}
        if (!file) return
        const got = await planar.call('server.files.metadata', { filename: file }).catch(() => ({}))
        if (file === p.filename) { meta = got; heard.forEach((fn) => fn()) }
    })
    return job
}
