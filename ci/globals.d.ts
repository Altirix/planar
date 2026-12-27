// What the page adds to `window`, for the type check.
interface Window {
    /** Opened by index.html before the scripts are here. */
    earlySocket?: WebSocket
    /** For the browser's console. */
    planar: { readonly link: any, readonly modules: any }
}
