// Everything that is measured and then kept: the bed, resonances, heaters, tools. A tab is there if the printer can do it.
const page = (file, name = 'show') => (el, planar, ...a) => import(file).then((m) => { if (!planar.signal.aborted && el.isConnected) return m[name](el, planar, ...a) })

export async function all(el, planar) {
    const { h, tabs, fail } = planar.ui
    const bar = h('span'), box = h('.tab'), root = h('.tune', bar, box)
    el.append(root)
    let run, on, key = '', list = []
    // For homed() in run.js, whatever tab is open: what nobody watches is forgotten, and it would home again.
    planar.watch({ toolhead: ['homed_axes'] }, () => {})
    const shake = (what) => (c) => what in c || '_' + what in c
    const own = [
        { id: 'bed', name: 'Bed', fits: () => planar.has('bed_mesh') || planar.has('bed_screws') || planar.has('screws_tilt_adjust'), show: page('./bed.js') },
        { id: 'shapers', name: 'Shapers', fits: shake('AXES_SHAPER_CALIBRATION'), show: page('./shake.js', 'shapers') },
        { id: 'belts', name: 'Belts', fits: shake('COMPARE_BELTS_RESPONSES'), show: page('./shake.js', 'belts') },
        { id: 'speeds', name: 'Speeds', fits: shake('CREATE_VIBRATIONS_PROFILE'), show: page('./shake.js', 'speeds') },
        { id: 'heaters', name: 'Heaters', fits: () => true, show: page('./heaters.js') },
        { id: 'tools', name: 'Tools', fits: () => planar.has('tool *'), show: page('./tools.js') },
    ]
    function open(id) {
        const t = list.find((x) => x.id === id) ?? list[0]
        if (!t || on === t) return
        on = t
        planar.store.set('tab', t.id)
        run?.abort()
        run = new AbortController()
        planar.signal.addEventListener('abort', () => run.abort(), { once: true })
        const mine = run, place = h('.inner')
        box.replaceChildren(place)
        // A tab gets the same as a module, but it ends with the tab.
        const lent = Object.create(planar, {
            signal: { value: mine.signal }, watch: { value: (n, fn, s) => planar.watch(n, fn, s ? AbortSignal.any([s, mine.signal]) : mine.signal) },
            on: { value: (n, fn) => planar.on(n, (...a) => { if (!mine.signal.aborted) fn(...a) }) }, onClose: { value: (fn) => mine.signal.addEventListener('abort', fn, { once: true }) },
        })
        Promise.resolve().then(() => t.show(place, lent)).then((end) => { if (typeof end !== 'function') return; mine.signal.aborted ? end() : lent.onClose(end) }).catch(fail)
    }
    const others = (await planar.slot('tune')).flatMap((o) => o.value ?? [])
    const draw = async () => {
        if (planar.state === 'connecting') return
        const commands = await planar.commands().catch(() => ({}))
        if (planar.signal.aborted) return
        list = [...own.filter((t) => t.fits(commands)), ...others]
        if (key === (key = list.map((t) => t.id).join())) return
        const want = on && list.includes(on) ? on.id : planar.store.get('tab')
        bar.replaceChildren(tabs('Tune', list.map(({ id, name }) => ({ id, name })), open, (list.find((t) => t.id === want) ?? list[0])?.id))
        open(want)
    }
    draw()
    planar.on('state', draw)
    planar.on('objects', draw)
}
