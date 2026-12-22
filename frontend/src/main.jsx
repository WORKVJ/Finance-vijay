import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App.jsx'
import './fonts.css'
import './styles.css'
import { applyTheme } from './theme.js'

// Installs the offline app. When a new version is published, it takes over
// and the page reloads by itself, so nobody is left on an old version.
registerSW({ immediate: true })
applyTheme()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
