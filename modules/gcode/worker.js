import { parser } from './parse.js'

onmessage = async ({ data: url }) => {
    try {
        const r = await fetch(url), total = +r.headers.get('content-length') || 0
        if (!r.ok) throw new Error(r.status === 404 ? 'The file is gone' : `The printer answered ${r.status}`)
        const p = parser(), reader = r.body.getReader()
        let got = 0, told = 0
        for (let v; !(v = await reader.read()).done;) {
            p.push(v.value)
            got += v.value.length
            if (performance.now() - told > 150) { told = performance.now(); postMessage({ part: total ? got / total : 0 }) }
        }
        const model = p.end()
        if (!model.layers.length) throw new Error('No layers in this file')
        postMessage({ model }, Object.values(model.points).map((a) => a.buffer))
    } catch (e) { postMessage({ error: e.message }) }
}
