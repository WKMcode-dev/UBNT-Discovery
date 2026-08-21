import type { ReactNode } from 'react'
import type { AppPage } from '../Sidebar/Sidebar'
import { Header } from '../Header/Header'
import { Sidebar } from '../Sidebar/Sidebar'

interface AppShellProps {
  children: ReactNode
  page: AppPage
  onPageChange: (page: AppPage) => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
}

export function AppShell({ children, page, onPageChange, theme, onToggleTheme }: AppShellProps) {
  return (
    <div className="app-shell">
      <Sidebar page={page} onPageChange={onPageChange} />
      <main className="main-content">
        <Header page={page} theme={theme} onToggleTheme={onToggleTheme} />
        {children}
      </main>
    </div>
  )
}
