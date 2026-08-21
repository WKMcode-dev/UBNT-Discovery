import { Icon, type IconName } from '../Icon/Icon'

export type AppPage = 'dashboard' | 'discovery' | 'devices' | 'history' | 'diagnostics' | 'insights' | 'settings' | 'about'

interface SidebarProps {
  page: AppPage
  onPageChange: (page: AppPage) => void
}

const items: Array<{ page: AppPage; icon: IconName; label: string }> = [
  { page: 'dashboard', icon: 'dashboard', label: 'Visão geral' },
  { page: 'discovery', icon: 'discovery', label: 'Descoberta' },
  { page: 'devices', icon: 'devices', label: 'Dispositivos' },
  { page: 'history', icon: 'history', label: 'Histórico' },
  { page: 'diagnostics', icon: 'diagnostics', label: 'Diagnóstico' },
  { page: 'insights', icon: 'insights', label: 'Análise' },
  { page: 'settings', icon: 'settings', label: 'Configurações' },
  { page: 'about', icon: 'info', label: 'Sobre' },
]

export function Sidebar({ page, onPageChange }: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">U</div>
        <div>
          <strong>UBNT Discovery</strong>
          <span>2026 · v1.0.2</span>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Navegação principal">
        {items.map((item) => (
          <button
            key={item.page}
            type="button"
            className={page === item.page ? 'active' : ''}
            onClick={() => onPageChange(item.page)}
          >
            <span className="nav-icon" aria-hidden="true"><Icon name={item.icon} size={17} /></span>
            <span className="nav-label">{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <span className="live-dot" />
        <div>
          <strong>Descoberta local</strong>
          <small>UDP 10001 · somente leitura</small>
        </div>
      </div>
    </aside>
  )
}
