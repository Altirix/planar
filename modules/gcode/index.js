// What a file prints, line by line: a tab next to the camera, and a page. The code comes when one of them is opened.
export function tab(planar, set) {
    set('gcode', [{ id: 'gcode', name: 'G-code', late: true, show(el) {
        const end = new AbortController()
        import('./page.js').then((m) => { if (!end.signal.aborted && !planar.signal.aborted) m.small(planar, el, end.signal) }, planar.ui.fail)
        return () => end.abort()
    } }])
}
export const all = async (el, planar) => { const m = await import('./page.js'); if (!planar.signal.aborted) m.page(planar, el) }
// In the menu of a file.
export const menu = (planar, path) => ({ name: 'See the G-code', icon: 'layers', run() { planar.store.set('file', path); planar.go('gcode.all') } })
