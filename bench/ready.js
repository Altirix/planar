// Runs in the page and notes when each part can be seen: temperatures, a macro, the camera's picture, a chart, Stop.
export default () => {
    const seen = (window.__seen = {})
    const look = () => {
        const text = document.body?.textContent ?? '', now = Math.round(performance.now())
        const shown = (e) => e && e.getBoundingClientRect().width > 100
        const parts = {
            temperatures: (text.match(/\d\.\d ?°/g) ?? []).length >= 4,
            macros: /load[ _]filament/i.test(text),
            camera: [...document.images].some((i) => i.naturalWidth === 1280 && shown(i)),
            chart: [...document.querySelectorAll('.ht path.line[d], .temperature-panel canvas, .temperature-panel svg path[fill="none"]')].some((e) => shown(e)),
        }
        for (const [k, v] of Object.entries(parts)) if (v) seen[k] ??= now
        if (window.__want.every((k) => k in seen)) seen.all = now
        else setTimeout(look, 100) // Rare and without a layout, else the watching itself slows down a big page
    }
    look()
}
