// The cameras that Moonraker knows, as pictures next to the print. Remembered, so the picture need not wait for the list.
export function views(planar, set) {
    const { h, button } = planar.ui, own = (list) => set('camera', list.map((c) => ({ id: 'camera-' + c.name, name: c.name[0].toUpperCase() + c.name.slice(1), show: (el) => show(planar, el, c) })))
    let known = planar.store.get('list', [])
    if (known.length) own(known)
    const load = async () => {
        const { webcams } = await planar.call('server.webcams.list')
        // A path on the printer's own web server, seen from another printer's page.
        const list = webcams.filter((c) => c.enabled).map((c) => ({ ...c, stream: new URL(c.stream_url, planar.url).href, snapshot: new URL(c.snapshot_url, planar.url).href }))
        if (JSON.stringify(list) === JSON.stringify(known)) return
        known = list
        planar.store.set('list', list)
        own(list)
    }
    const quiet = () => load().catch(() => {})
    if (planar.state !== 'connecting') quiet()
    planar.on('state', (s) => s !== 'connecting' && quiet())
    planar.on('notify_webcams_changed', quiet)

    function show(planar, el, c) {
        const turn = [c.rotation && `rotate(${c.rotation}deg)`, c.flip_horizontal && 'scaleX(-1)', c.flip_vertical && 'scaleY(-1)'].filter(Boolean).join(' ')
        const note = h('p.camnote', { hidden: true })
        const box = h('.m-camera.cam', note)
        el.append(box)
        let running = true, timer, good = 0
        const say = (text) => { note.hidden = !text; note.replaceChildren(text ?? '') }
        const picture = (tag, props) => { const e = h(tag, { ...props, style: turn ? 'transform:' + turn : '' }); box.prepend(e); return e }
        const lost = () => { say(good ? `No new picture since ${planar.ui.clock(good, true)}` : 'The camera does not answer'); box.classList.add('lost') }
        const fine = () => { good = Date.now(); if (!note.hidden) say(); box.classList.remove('lost') }

        // A picture that nobody sees costs the printer time.
        const hidden = () => (document.hidden ? halt() : go())
        document.addEventListener('visibilitychange', hidden)
        let halt = () => {}, go = () => {}

        if (c.service === 'mjpegstreamer-adaptive') {
            // One after the other, as fast as they come and no faster than asked. A slow phone never falls behind.
            const img = picture('img', { alt: 'Camera ' + c.name })
            const next = () => {
                if (!running) return
                const began = performance.now(), wait = setTimeout(lost, 5000)
                const again = (ms) => { clearTimeout(wait); clearTimeout(timer); timer = setTimeout(next, ms) }
                img.onload = () => { fine(); again(Math.max(0, 1000 / (c.target_fps || 15) - (performance.now() - began))) }
                img.onerror = () => { lost(); again(3000) }
                img.src = c.snapshot + (c.snapshot.includes('?') ? '&' : '?') + 't=' + Date.now()
            }
            halt = () => { running = false; clearTimeout(timer) }
            go = () => { if (running && img.src) return; running = true; next() }
            go()
        } else if (['mjpegstreamer', 'uv4l-mjpeg'].includes(c.service)) {
            const img = picture('img', { alt: 'Camera ' + c.name })
            go = () => { clearTimeout(timer); img.src = c.stream + (c.stream.includes('?') ? '&' : '?') + 't=' + Date.now() }
            img.onload = fine
            img.onerror = () => { if (!img.src.startsWith('data:')) { lost(); timer = setTimeout(go, 5000) } }
            // Taking the element away does not end the download, another address does.
            halt = () => { clearTimeout(timer); img.src = 'data:,' }
            go()
        } else if (['ipstream', 'hlsstream'].includes(c.service)) {
            const video = picture('video', { autoplay: true, muted: true, playsInline: true })
            video.onplaying = fine
            video.onerror = () => { if (video.src) { lost(); timer = setTimeout(go, 5000) } }
            go = () => { video.src = c.stream }
            halt = () => { clearTimeout(timer); video.removeAttribute('src'); video.load() }
            go()
        } else if (c.service === 'webrtc-camerastreamer') {
            const video = picture('video', { autoplay: true, muted: true, playsInline: true })
            let peer
            go = async () => {
                if (peer) return
                try {
                    const post = (body) => fetch(c.stream, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json())
                    const offer = await post({ type: 'request', res: null, iceServers: [] })
                    const mine = peer = new RTCPeerConnection({ iceServers: offer.iceServers ?? [] })
                    peer.ontrack = (e) => { video.srcObject = e.streams[0] }
                    peer.onconnectionstatechange = () => { if (peer === mine && ['failed', 'disconnected'].includes(mine.connectionState)) { lost(); halt(); timer = setTimeout(go, 3000) } }
                    await peer.setRemoteDescription(offer)
                    await peer.setLocalDescription(await peer.createAnswer())
                    await new Promise((done) => { if (mine.iceGatheringState === 'complete') done(); else { mine.onicegatheringstatechange = () => mine.iceGatheringState === 'complete' && done(); setTimeout(done, 2000) } })
                    const { type, sdp } = mine.localDescription
                    await post({ type, id: offer.id, sdp })
                } catch { peer = null; lost(); timer = setTimeout(go, 5000) }
            }
            halt = () => { clearTimeout(timer); peer?.close(); peer = null }
            video.onplaying = fine
            go()
        } else if (c.service === 'iframe') {
            const frame = picture('iframe', { src: c.stream, title: 'Camera ' + c.name })
            halt = () => { frame.src = 'about:blank' }
            go = () => { frame.src = c.stream }
        } else {
            box.append(h('.empty', h('p', `This page can't show "${c.service}" cameras yet.`), button('Open the stream', () => { open(c.stream, '_blank', 'noopener') })))
        }
        return () => { document.removeEventListener('visibilitychange', hidden); running = false; halt(); box.remove() }
    }
}
