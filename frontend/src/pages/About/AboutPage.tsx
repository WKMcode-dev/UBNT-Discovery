import { useGsapPageMotion } from '../../motion/useGsapPageMotion'
import { Icon } from '../../components/Icon/Icon'

export function AboutPage() {
  const pageRef = useGsapPageMotion()

  return (
    <div className="page-stack" ref={pageRef}>
      <section className="hero-panel compact surface-panel" data-gsap="reveal">
        <div>
          <p className="eyebrow">Versão estável</p>
          <h2>UBNT Discovery 2026 · v1.0.3</h2>
          <p>
            Aplicação desktop independente para descoberta, inventário, histórico e diagnóstico local de equipamentos compatíveis com o protocolo UBNT legado.
          </p>
          <div className="hero-meta">
            <span>Tauri + Rust</span>
            <span>React + TypeScript</span>
            <span>SQLite</span>
            <span>MIT</span>
          </div>
        </div>
        <div className="hero-radar" aria-hidden="true"><Icon name="info" size={38} /></div>
      </section>

      <section className="settings-section" data-gsap="reveal">
        <div className="settings-section-heading">
          <div><p className="eyebrow">Escopo da versão</p><h3>Recursos incluídos</h3></div>
          <span>Processamento local</span>
        </div>
        <div className="security-summary">
          <span><Icon name="check" size={13} />Descoberta UDP em tempo real</span>
          <span><Icon name="check" size={13} />Cancelamento de busca</span>
          <span><Icon name="check" size={13} />Compatibilidade v0 + v1/TLV</span>
          <span><Icon name="check" size={13} />Inventário SQLite e histórico</span>
          <span><Icon name="check" size={13} />Diagnóstico HTTP/HTTPS controlado</span>
          <span><Icon name="check" size={13} />Snapshots e comparação</span>
          <span><Icon name="check" size={13} />Análise local do inventário</span>
          <span><Icon name="check" size={13} />Notificações opcionais</span>
          <span><Icon name="check" size={13} />Interface responsiva + GSAP</span>
          <span><Icon name="check" size={13} />Instalador Windows via NSIS</span>
        </div>
      </section>

      <section className="content-card" data-gsap="reveal">
        <div className="section-heading"><div><span>Segurança</span><strong>Somente leitura</strong></div></div>
        <p>
          A v1.0.3 não executa shell remoto, SSH, reinicialização nem alteração de configuração. A abertura do painel e os testes de serviço são restritos aos endereços privados ou link-local observados na última descoberta.
        </p>
      </section>

      <section className="bench-tip" data-gsap="reveal">
        <strong>Projeto independente:</strong>
        <span>não é um produto oficial nem afiliado à Ubiquiti Inc. Marcas pertencem aos respectivos titulares.</span>
      </section>
    </div>
  )
}
