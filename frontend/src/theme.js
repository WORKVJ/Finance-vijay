import { useEffect, useState } from 'react'

// Light (white) is the default. The choice is kept on this device only.
const KEY = 'theme'
const BAR_COLOR = { light: '#ffffff', dark: '#13161b' }

export function getTheme() {
  return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'
}

export function applyTheme(theme = getTheme()) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLOR[theme])
}

export function setTheme(theme) {
  localStorage.setItem(KEY, theme)
  applyTheme(theme)
  window.dispatchEvent(new Event('theme:change'))
}

/** The current theme and a setter; every user of it updates together. */
export function useTheme() {
  const [theme, setState] = useState(getTheme)
  useEffect(() => {
    const onChange = () => setState(getTheme())
    window.addEventListener('theme:change', onChange)
    return () => window.removeEventListener('theme:change', onChange)
  }, [])
  return [theme, setTheme]
}
