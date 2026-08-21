import { useState } from 'react'
import { AppShell } from './components/AppShell/AppShell'
import type { AppPage } from './components/Sidebar/Sidebar'
import { useAppSettings } from './context/AppSettingsContext'
import { DashboardPage } from './pages/Dashboard/DashboardPage'
import { DevicesPage } from './pages/Devices/DevicesPage'
import { DiscoveryPage } from './pages/Discovery/DiscoveryPage'
import { HistoryPage } from './pages/History/HistoryPage'
import { DiagnosticsPage } from './pages/Diagnostics/DiagnosticsPage'
import { SettingsPage } from './pages/Settings/SettingsPage'
import { InsightsPage } from './pages/Insights/InsightsPage'
import { AboutPage } from './pages/About/AboutPage'

function App() {
  const [page, setPage] = useState<AppPage>('dashboard')
  const { effectiveTheme, updateSettings } = useAppSettings()

  function toggleTheme() {
    updateSettings((current) => ({
      ...current,
      appearance: {
        ...current.appearance,
        theme: effectiveTheme === 'dark' ? 'light' : 'dark',
      },
    }))
  }

  const content = {
    dashboard: <DashboardPage onNavigate={setPage} />,
    discovery: <DiscoveryPage />,
    devices: <DevicesPage />,
    history: <HistoryPage />,
    diagnostics: <DiagnosticsPage />,
    insights: <InsightsPage />,
    settings: <SettingsPage />,
    about: <AboutPage />,
  }[page]

  return (
    <AppShell page={page} onPageChange={setPage} theme={effectiveTheme} onToggleTheme={toggleTheme}>
      {content}
    </AppShell>
  )
}

export default App
