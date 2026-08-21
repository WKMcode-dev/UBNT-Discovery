# Arquitetura — v1.0.2

## Princípio central

O mecanismo de discovery validado é uma camada de compatibilidade isolada. Persistência, diagnóstico e Análise consomem seus resultados, mas não alteram o protocolo.

```text
Ubiquiti/UBNT device
        │ UDP :10001
        ▼
Rust discovery + parser v0/v1
        │
        ├────► Discovery UI
        │
        ▼
Device model / dedupe
        │
        ▼
SQLite inventory
   │         │
   │         ├────► history / monitoring
   │         └────► snapshots / audit
   │
   ▼
React via explicit Tauri commands
        │
        ├────► Visão geral / Devices / History
        ├────► Diagnostics
        └────► Análise & Operations
```

## Fronteiras

### `backend/src/discovery`
Sockets, interfaces, targets, tempo de scan e compatibilidade de transporte.

### `backend/src/protocol`
Parser binário. Respostas administrativas antigas não viram dispositivos.

### `backend/src/network`
Diagnóstico local e probes TCP bounded para 80/443.

### `backend/src/persistence`
SQLite, migrações, inventário, eventos, amostras, snapshots e auditoria.

### `backend/src/commands`
Fronteira IPC. Revalida dados sensíveis e usa estados de sessão para autorização.

### `frontend`
Apresentação, filtros, estado visual, GSAP e relatórios locais. Não recebe acesso arbitrário ao SO.

## Fail-soft

O discovery não depende semanticamente do SQLite. Se a gravação falhar, o resultado do scan continua sendo devolvido e recebe um warning de persistência.

## v0.6.0

A nova camada não implementa SSH/reboot/configuração. “Operations” significa operações **locais do aplicativo**: snapshot, comparação, relatório e auditoria.
