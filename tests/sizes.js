// What sticks out, is cut off, too small to press or on top of something else, at every size of a window.
export const SIZES = '1200x549 1024x600 1440x600 1920x540 1280x530 800x600 1100x640 1536x700 1180x820 1112x834 3440x1300 600x1000 740x360 932x430 667x375 1024x768 1280x960 1400x1050 1600x1200 1280x720 1366x650 1440x810 1920x950 2560x1300 1280x1024 1080x1920 820x1180 768x1024 700x900 844x390 390x664 390x844 360x640 430x932 320x568'.split(' ')

export async function sizes(page, list = SIZES, wait = 60) {
    const bad = []
    for (const z of list) {
        const [width, height] = z.split('x').map(Number)
        await page.setViewportSize({ width, height })
        await page.waitForFunction(() => !document.querySelector('[aria-busy=true]'))
        await page.waitForTimeout(wait)
        // On a busy machine that time can pass before the page was drawn once.
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r)))))
        for (const t of await page.evaluate(look)) bad.push(`${z}: ${t}`)
    }
    return bad
}

function look() {
    const W = innerWidth, H = innerHeight, out = new Set()
    const name = (e) => `${e.tagName.toLowerCase()}${typeof e.className === 'string' && e.className ? '.' + e.className.replaceAll(' ', '.') : ''} "${(e.ariaLabel || e.textContent).trim().slice(0, 20)}" in ${e.closest('[data-panel]')?.dataset.panel ?? e.closest('[id]')?.id}`
    const ellipsis = (e) => getComputedStyle(e).textOverflow === 'ellipsis'
    if (document.documentElement.scrollHeight > H + 1 || document.documentElement.scrollWidth > W + 1) out.add('the page scrolls')
    const seen = [...document.querySelectorAll('button,input,a,h1,h2,b,small,span,p,svg,output,canvas')].filter((e) => {
        const r = e.getBoundingClientRect(), s = getComputedStyle(e)
        if (s.visibility === 'hidden' || s.opacity === '0' || !r.width || !r.height || e.closest('[inert]') || (!e.matches('button,input,a,svg,canvas') && ![...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim()))) return false
        // What is scrolled away is not lost.
        for (let a = e.parentElement; a; a = a.parentElement) {
            const o = getComputedStyle(a), q = a.getBoundingClientRect()
            if (/auto|scroll/.test(o.overflowX + o.overflowY) && (r.bottom > q.bottom + 1 || r.top < q.top - 1 || r.right > q.right + 1 || r.left < q.left - 1)) return false
        }
        return !e.parentElement.closest('svg')
    })
    const box = seen.map((e) => e.getBoundingClientRect())
    // Firefox adds the padding to what may be scrolled, so the text itself decides.
    const within = (e, r) => { const t = document.createRange(); t.selectNodeContents(e); const q = t.getBoundingClientRect(); return q.left >= r.left - 1 && q.right <= r.right + 1 }
    seen.forEach((e, i) => {
        const r = box[i]
        if (r.bottom > H + 1 || r.top < -1 || r.right > W + 1 || r.left < -1) out.add('off the screen: ' + name(e))
        if (e.clientWidth && !e.matches('svg,input,canvas') && e.scrollWidth > e.clientWidth + 1 && !within(e, r) && !e.closest('.fname') && !(ellipsis(e) && e.clientWidth > 0.55 * e.scrollWidth)) out.add('text is cut: ' + name(e))
        if (e.matches('button:not(.block)') && (r.height < 27 || r.width < 24)) out.add(`small button ${Math.round(r.width)}x${Math.round(r.height)}: ` + name(e))
        for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
            const s = getComputedStyle(a), q = a.getBoundingClientRect()
            if (s.overflowX === 'visible' && s.overflowY === 'visible') continue
            if ((s.overflowY !== 'visible' && (r.bottom > q.bottom + 1.5 || r.top < q.top - 1.5)) || (s.overflowX !== 'visible' && (r.right > q.right + 1.5 || r.left < q.left - 1.5))) out.add('cut off: ' + name(e))
            break
        }
        if (e.matches('h1,h2,b,.btn') && getComputedStyle(e).whiteSpace !== 'nowrap' && !e.closest('.mgrid,.dlg,.log')) {
            const g = document.createRange()
            if ([...e.childNodes].some((c) => { if (c.nodeType !== 3 || !c.data.trim()) return false; g.selectNodeContents(c); return g.getClientRects().length > 1 })) out.add('wraps: ' + name(e))
        }
    })
    for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) {
        const a = box[i], b = box[j], x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (x < 3 || y < 3 || seen[i].contains(seen[j]) || seen[j].contains(seen[i]) || seen[i].closest('.log,.view') || seen[j].closest('.log,.view')) continue
        if (!!seen[i].closest('#dialogs') !== !!seen[j].closest('#dialogs') || seen[i].closest('#toasts') || seen[j].closest('#toasts')) continue
        out.add(`overlap ${Math.round(x)}x${Math.round(y)}: ${name(seen[i])} and ${name(seen[j])}`)
    }
    for (const c of document.querySelectorAll('.view')) { const r = c.getBoundingClientRect(); if (r.width && (r.height < 70 || r.width < 90)) out.add(`the picture is small: ${Math.round(r.width)}x${Math.round(r.height)}`) }
    return [...out]
}
