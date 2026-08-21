import { Icon } from '../Icon/Icon'

interface EmptyStateProps {
  hasScanned: boolean
  hasQuery: boolean
  onScan: () => void
}

export function EmptyState({ hasScanned, hasQuery, onScan }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <div className="empty-radar" aria-hidden="true"><Icon name="discovery" size={28} /></div>
      <h3>{hasQuery ? 'Nenhum dispositivo corresponde à busca' : hasScanned ? 'Nenhum dispositivo respondeu' : 'Pronto para iniciar a busca'}</h3>
      <p>
        {hasQuery
          ? 'Tente outro IP, MAC, hostname, plataforma ou ESSID.'
          : 'A busca envia o pacote de descoberta pelas interfaces IPv4 selecionadas e lista apenas respostas reais.'}
      </p>
      {!hasQuery && <button className="primary-button" type="button" onClick={onScan}>Iniciar busca</button>}
    </div>
  )
}
