import type { AppPage } from '../Sidebar/Sidebar'
import { Icon } from '../Icon/Icon'

interface HeaderProps {
  page: AppPage
  theme: 'light' | 'dark'
  onToggleTheme: () => void
}

const META: Record<AppPage, { eyebrow: string; title: string }> = {
  dashboard: { eyebrow: 'Resumo do ambiente · v1.0.3', title: 'Visão geral' },
  discovery: { eyebrow: 'Descoberta de dispositivos · v1.0.3', title: 'Descoberta na rede' },
  devices: { eyebrow: 'Inventário local · v1.0.3', title: 'Dispositivos' },
  history: { eyebrow: 'Registro de alterações · v1.0.3', title: 'Histórico' },
  diagnostics: { eyebrow: 'Diagnóstico de rede · v1.0.3', title: 'Diagnóstico' },
  insights: { eyebrow: 'Análise do inventário · v1.0.3', title: 'Análise' },
  settings: { eyebrow: 'Preferências do aplicativo · v1.0.3', title: 'Configurações' },
  about: { eyebrow: 'Informações da aplicação · v1.0.3', title: 'Sobre' },
}

export function Header({ page, theme, onToggleTheme }: HeaderProps) {
  const meta = META[page]
  return (
    <header className="topbar" data-gsap="reveal">
      <div>
        <p className="eyebrow">{meta.eyebrow}</p>
        <h1>{meta.title}</h1>
      </div>

      <div className="topbar-actions">
        <span className="protocol-pill"><span className="status-dot" /> UDP :10001 · somente leitura</span>
        <button className="icon-button" type="button" onClick={onToggleTheme} title="Alternar tema" aria-label="Alternar tema">
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
        </button>
      </div>
    </header>
  )
}
