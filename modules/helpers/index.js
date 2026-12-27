// What Klipper asks for in the middle of a command: the paper test, bed screws, a macro's own questions.
// It fills the header, as that is the one place that is there on every page. The dialogs are fetched when they are needed.
export function watch(planar) {
    const open = {}, from = () => import('./dialogs.js')
    // These answer a running command, so they stay until Klipper is done with them.
    const follow = (name, make) => async (active) => {
        if (!active) { open[name]?.close(); delete open[name]; return }
        if (open[name] && !open[name].signal?.aborted) return
        const mark = open[name] = { close() {} }, d = (await from())[make]
        if (open[name] === mark && !planar.signal.aborted) open[name] = d(planar)
    }
    const probe = follow('probe', 'probe'), screws = follow('screws', 'screws')
    const both = () => {
        const up = planar.state === 'ready', { manual_probe: p, bed_screws: b } = planar.status
        // The screws helper runs the probe helper's commands too, but never both at once.
        for (const w of [probe(up && p?.is_active), screws(up && b?.is_active)]) w.catch(planar.ui.fail)
    }
    planar.watch({ manual_probe: ['is_active'], bed_screws: ['is_active'] }, both)
    planar.on('state', both)

    // "action:prompt_*" lines: https://www.klipper3d.org/G-Codes.html, RESPOND
    let draft = null, shown = null
    const line = (text) => {
        const [, action, rest] = /^\/\/ action:prompt_(\w+) ?(.*)$/s.exec(text) ?? []
        if (!action) return
        if (action === 'begin') draft = { title: rest, lines: [] }
        else if (action === 'end') { shown = draft = null; open.prompt?.close(); delete open.prompt }
        else if (action === 'show') { shown = draft; draft = null } else draft?.lines.push([action, rest])
        return action
    }
    const show = async () => {
        const mine = shown
        if (!mine) return
        const { prompt } = await from()
        if (shown !== mine || planar.signal.aborted) return
        open.prompt?.close()
        open.prompt = prompt(planar, mine)
    }
    planar.on('notify_gcode_response', (t) => { if (line(t) === 'show') show().catch(planar.ui.fail) })
    // A question may have been asked before this page was opened.
    let asked = false
    const before = () => {
        if (asked || planar.state !== 'ready') return
        asked = true
        planar.call('server.gcode_store', { count: 200 }).then(({ gcode_store: all }) => { if (shown || draft) return; for (const l of all) if (l.type === 'response') line(l.message); return show() }).catch(() => {})
    }
    before()
    planar.on('state', before)
}
