# Modelo de segurança — v1.0.3

## Objetivo

Manter a aplicação útil para administração de rede sem transformar a WebView em shell, scanner arbitrário ou cofre de credenciais.

## Renderer

- CSP de produção restritiva;
- sem `unsafe-eval`;
- sem CDN remota;
- `freezePrototype: true`;
- sem `dangerouslySetInnerHTML`;
- sem `eval` / `new Function`;
- nenhuma lista demo de dispositivos em produção.

## Tauri capabilities

A capability padrão não oferece permissões genéricas de shell, filesystem, HTTP, process ou updater.

## Discovery

O pacote e destinos de compatibilidade são verificados pelo `security:check`. O scanner continua read-only.

## Abrir painel Web

Somente HTTP/HTTPS e IPv4 privado/link-local que tenha aparecido no último discovery real. A URL é aberta pelo plugin opener do backend; não há `cmd.exe`/PowerShell.

## Diagnóstico TCP

- somente 80/443;
- timeout limitado no Rust;
- IP precisa estar na allow-list do último scan;
- o par `deviceId ↔ IP` também precisa pertencer à sessão real.

## SQLite

- queries parametrizadas;
- WAL + foreign keys;
- migração versionada;
- bounds no Rust;
- nenhuma credencial persistente.

## Snapshots

Nome máximo de 80 caracteres após remoção de controles. Snapshots são cópias técnicas locais; não executam tráfego de rede.

## Auditoria

Ação é validada contra allow-list fixa. `detail` é limitado a 500 caracteres. A tabela mantém no máximo 5.000 entradas e a criação de snapshots para em 200 registros até que snapshots antigos sejam removidos. Entradas representam operações locais já permitidas; não fornecem uma API genérica de log controlável pelo renderer.

## Discovery em tempo real e cancelamento

Eventos Tauri carregam somente o modelo normalizado do dispositivo. O cancelamento é cooperativo com `AtomicBool`; não existe comando de processo externo ou thread abortada de maneira insegura. Um novo scan concorrente é rejeitado enquanto houver sessão ativa.

## Notificações nativas

São emitidas pelo backend Rust, com título e corpo limitados e caracteres de controle removidos. O renderer não recebe uma capability genérica de notification. As notificações são best-effort e nunca tornam o discovery dependente do serviço de notificações.

## Release/updater

O bundle estável usa NSIS. O updater não é habilitado sem chave pública de assinatura e endpoint reais; portanto a release não contém endpoint fictício nem chave privada.

## Ações deliberadamente ausentes nesta release

- SSH arbitrário;
- reboot;
- configuração remota;
- execução de processo;
- port scan genérico;
- armazenamento de senha/chave/token.
