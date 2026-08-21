import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AppSettingsProvider } from './context/AppSettingsContext'
import './styles/global.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppSettingsProvider>
      <App />
    </AppSettingsProvider>
  </StrictMode>,
)
