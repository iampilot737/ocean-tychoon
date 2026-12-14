// Build the link from the game path alone so unrelated query parameters
// and fragments never travel with a room invitation.
export function inviteLink(href, code) {
  if (!/^[A-Z2-9]{6}$/.test(code)) throw Error('Invalid room')
  const url = new URL(href)
  url.search = '?room=' + code
  url.hash = ''
  return url.href
}

export function readInvite(href) {
  const url = new URL(href)
  const rooms = url.searchParams.getAll('room')
  if (!rooms.length) return null
  const code = rooms[0].toUpperCase()
  url.searchParams.delete('room')
  return {
    code: rooms.length === 1 && /^[A-Z2-9]{6}$/.test(code) ? code : '',
    cleanURL: url.href,
  }
}
