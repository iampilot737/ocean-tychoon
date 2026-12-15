const install = document.querySelector('#installGame')
const installed = ['standalone', 'fullscreen'].some(
  (mode) => window.matchMedia?.('(display-mode: ' + mode + ')').matches,
)
let promptEvent

window.addEventListener('beforeinstallprompt', (event) => {
  if (installed) return
  event.preventDefault()
  promptEvent = event
  install.hidden = false
})

function clearPrompt() {
  promptEvent = null
  install.hidden = true
}
window.addEventListener('appinstalled', clearPrompt)
install.onclick = async () => {
  if (!promptEvent) return
  const event = promptEvent
  clearPrompt()
  try {
    await event.prompt()
    await event.userChoice
  } catch (error) {
    console.warn('Installation prompt unavailable', error)
  }
}

if (import.meta.env.PROD && 'serviceWorker' in window.navigator) {
  window.navigator.serviceWorker
    .register('/sw.js', { updateViaCache: 'none' })
    .catch((error) => console.warn('Offline play unavailable', error))
}
