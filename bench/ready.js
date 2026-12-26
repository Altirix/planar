// Runs in the page. `controls`: every macro and temperature is shown. `all`: the camera's picture and the chart too.
// A new interface only has to show the same texts, and its chart must match the selector.
module.exports = () => {
    const seen = (window.__seen = {})
    const look = () => {
        const text = document.body?.innerText ?? ''
        const now = Math.round(performance.now())
        const controls = /macro[ _]14/i.test(text) && (text.match(/42\.0/g) ?? []).length >= 10
        const camera = [...document.images].some((i) => i.naturalWidth === 640 && i.getBoundingClientRect().width > 100)
        const chart = document.querySelector('.temperature-panel svg path[fill="none"], #chart polyline, [data-bench=chart]')
        if (controls) seen.controls ??= now
        if (controls && camera && chart) seen.all = now
        else setTimeout(look, 30)
    }
    look()
}
