import type { DiscoveryDiagnostics as DiscoveryDiagnosticsData } from '../../types/device'

interface DiscoveryDiagnosticsProps {
  diagnostics: DiscoveryDiagnosticsData
}

export function DiscoveryDiagnostics({ diagnostics }: DiscoveryDiagnosticsProps) {
  return (
    <section className="diagnostics-card">
      <div className="section-heading">
        <div>
          <span>Diagnóstico da busca</span>
          <strong>{diagnostics.packetsReceived}</strong>
        </div>
        <small>{diagnostics.durationMs} ms</small>
      </div>

      <div className="diagnostics-summary">
        <div><span>Sockets</span><strong>{diagnostics.socketsOpened}</strong></div>
        <div><span>Enviados</span><strong>{diagnostics.packetsSent}</strong></div>
        <div><span>Recebidos</span><strong>{diagnostics.packetsReceived}</strong></div>
        <div><span>Processados</span><strong>{diagnostics.parsedPackets}</strong></div>
        <div><span>Descartados</span><strong>{diagnostics.discardedPackets}</strong></div>
      </div>

      {diagnostics.warnings.length > 0 && (
        <div className="diagnostics-warnings">
          {diagnostics.warnings.map((warning) => <p key={warning}>{warning}</p>)}
        </div>
      )}

      <div className="diagnostics-sockets">
        {diagnostics.sockets.map((socket) => (
          <details key={`${socket.label}-${socket.localAddress}`}>
            <summary>
              <span>{socket.label}</span>
              <small>{socket.localAddress} · RX {socket.packetsReceived} · OK {socket.parsedPackets}</small>
            </summary>
            <div className="diagnostics-socket-body">
              <p><strong>Destinos:</strong> {socket.targets.join(', ')}</p>
              <p>
                <strong>Pacotes:</strong> {socket.packetsSent} enviados · {socket.packetsReceived} recebidos · {socket.discardedPackets} descartados
              </p>
              {socket.errors.map((error) => <p className="diagnostics-error" key={error}>{error}</p>)}
              {socket.unknownSamples.map((sample) => (
                <code className="diagnostics-hex" key={sample}>{sample}</code>
              ))}
            </div>
          </details>
        ))}
      </div>
    </section>
  )
}
