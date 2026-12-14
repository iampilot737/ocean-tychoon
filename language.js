import touchHints from './touchHints.json' with { type: 'json' }
let touchMode = false
export function setTouchMode(value) {
  touchMode = value
}
import translations from './translations.json' with { type: 'json' }
const locales = ['zh-Hans', 'ms', 'en-GB']
export let language = 'en-GB'
try {
  const saved = localStorage.getItem('ocean-language')
  if (locales.includes(saved)) language = saved
} catch {}
export function setLanguage(code) {
  if (!locales.includes(code)) return
  language = code
  try {
    localStorage.setItem('ocean-language', code)
  } catch {}
}
export function t(key, value) {
  if (touchMode) key = touchHints[key] ?? key
  const text = translations[key]?.[locales.indexOf(language)] ?? key
  return value === undefined ? text : text.replace('{0}', String(value))
}
