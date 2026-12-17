import { serve } from './http.js'

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path === '/api/rooms') {
      return serve(
        request,
        (sql, ...params) =>
          env.DB.prepare(sql)
            .bind(...params)
            .first(),
        env,
      )
    }
    const entry = ASSETS[path === '/' ? '/index.html' : path]
    if (!entry) return new Response('Not found', { status: 404 })
    const [type, data] = entry
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
    return new Response(bytes, {
      headers: {
        'Content-Type': path.endsWith('.webmanifest')
          ? 'application/manifest+json'
          : path.endsWith('.png')
            ? 'image/png'
            : type,
        'Cache-Control': path.startsWith('/assets/')
          ? 'private, max-age=31536000, immutable'
          : 'no-cache',
      },
    })
  },
}
