export const isGcode = (n) => /\.(gcode|gco|g|ufp|nc)$/i.test(n)

// One after the other, each with its progress. Gives the name of the last one that arrived.
export async function upload(planar, files, folder) {
    const { h, button, fail } = planar.ui
    let done
    if (!files.length) { planar.ui.toast('No G-code in there', 'bad'); return }
    for (const file of files) {
        const request = new XMLHttpRequest(), bar = h('i')
        const row = h('.toast.up', h('span', file.name, h('span', { className: 'hb', style: 'display:block;height:4px;margin-top:6px;background:#2e3029' }, bar)), button('', () => request.abort(), { icon: 'x', name: 'Stop the upload', small: true }))
        bar.style.cssText = 'display:block;height:100%;width:0;background:var(--accent)'
        document.getElementById('toasts').append(row)
        const form = new FormData()
        form.append('root', 'gcodes')
        if (folder) form.append('path', folder)
        form.append('file', file)
        try {
            await new Promise((resolve, reject) => {
                const no = (why) => () => reject(new Error(`${file.name}: ${why}`))
                request.upload.onprogress = (e) => { bar.style.width = (100 * e.loaded) / e.total + '%' }
                request.onload = () => {
                    if (request.status < 300) return resolve()
                    let why = ''
                    try { why = JSON.parse(request.responseText).error.message } catch { /* the web server's own page */ }
                    no(request.status === 413 ? 'too big for the web server' : why || 'refused')()
                }
                request.onerror = no('the connection was lost')
                request.onabort = no('stopped')
                request.open('POST', planar.url + '/server/files/upload')
                request.send(form)
            })
            done = file.name
        } catch (e) { fail(e) }
        row.remove()
    }
    return done
}
