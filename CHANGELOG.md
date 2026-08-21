# Changelog

## [1.0.3] - 2026-08-21

### Correção de publicação
- Corrige o cleanup das animações GSAP em `DeviceDetails` e `InventoryDeviceDetails`: o destructor de `useLayoutEffect` agora retorna `void`, compatível com React 19/TypeScript 6.
- Elimina os erros `TS2345` que interrompiam `frontend:typecheck` no GitHub Actions.
- Preserva o comportamento visual das animações e não altera discovery, protocolo UDP/TLV, SQLite ou regras de segurança.
- Atualiza a identificação da aplicação e a documentação de release para `v1.0.3`.

## [1.0.2] - 2026-08-20

### Interface
- Padroniza ícones funcionais em um componente SVG único, com `viewBox` fixo e geometria independente da fonte do sistema.
- Garante contêineres circulares com `aspect-ratio: 1 / 1`, `flex-shrink: 0` e centralização explícita.
- Separa contratos de `.nav-icon` e `.nav-label`, eliminando herança de largura/tamanho de regras legadas.
- Reforça recuos mínimos de texto em cards, cabeçalhos, configurações, diagnóstico e painel de detalhes.
- Corrige quebras de linha e larguras mínimas em conteúdo extenso, selects, botões e metadados.
- Substitui glifos usados como ícones por SVGs nos componentes de produção.
- Padroniza a redação visível com títulos diretos, formais e objetivos.
- Remove referências públicas a inspirações visuais externas; a interface passa a documentar apenas seu próprio sistema de tokens e componentes.

### Validação visual
- Matriz geométrica: `9 superfícies × 8 larguras × 2 temas × 2 densidades de texto = 288 estados`.
- Larguras avaliadas: `320`, `360`, `390`, `480`, `720`, `960`, `1180` e `1440 px`.
- Resultado: `288/288` sem overflow global, painel fora da viewport, recuo insuficiente ou falha de geometria/centralização dos ícones contratados.
- Matriz de contraste: `9 paletas × 2 temas = 18 estados`, todos com contraste mínimo de `4.5:1` para o texto dos controles primários.
- Testes frontend: `22/22` aprovados; `security:check`, `style:check` e `project doctor` aprovados.
- Transpilação sintática independente validou os `40` arquivos TypeScript/TSX de `frontend/src`.

### Compatibilidade
- Nenhuma alteração no pacote UDP, parser v0/v1, broadcast/multicast, APIPA, SQLite schema v3 ou regras de segurança da descoberta.

## [1.0.1] - 2026-08-20

### Correções
- Corrige contaminação por cache `backend/target` movido/renomeado entre versões, que podia fazer o Tauri procurar arquivos de permissions em um caminho antigo.
- Adiciona `project-doctor` antes de `npm run dev`/`npm run build`, com limpeza automática de cache Rust/Tauri sem marcador ou pertencente a outro caminho.
- Libera apenas `core:event:default` na capability da janela principal para suportar os eventos de discovery em tempo real.
- Alinha todas as versões para `1.0.1` e fixa versões conhecidas do Tauri/React/tooling para reduzir drift de dependências.
- Adiciona `npm run repair` para recuperar uma pasta contaminada pelo comando acidental `npm install update`.
- Adiciona `npm run clean` e `npm run doctor` para diagnóstico/reparo reproduzível.

### Segurança
- O pacote npm legado `update` é explicitamente rejeitado pelo doctor/security gate.
- Capabilities continuam sem shell, filesystem, process, HTTP genérico ou updater.

## 1.0.1 — Versão estável

### Descoberta e experiência
- discovery passa a publicar dispositivos em tempo real por eventos Tauri;
- adiciona cancelamento cooperativo com `AtomicBool` e botão **Parar busca**;
- preserva integralmente os invariantes UDP/TLV validados nas versões anteriores;
- mantém resultados já recebidos quando um scan é cancelado;
- notificações nativas opcionais para novos dispositivos e mudanças relevantes.

### Empacotamento e publicação
- bundle Windows consolidado em NSIS (`*-setup.exe`);
- adiciona CI em Windows para `verify:full` + build;
- adiciona workflow de GitHub Release para tags `v*`;
- adiciona página **Sobre** e documentação final de release/escopo;
- adiciona fixtures binárias determinísticas para regressão do parser v0/v1 e multi-IP/APIPA.

### Segurança
- sanitização e limites de texto para notificações também no Rust;
- nenhum shell, SSH genérico, reboot ou alteração remota entra na release estável;
- updater permanece desativado até existirem chave de assinatura e endpoint de release reais;
- allow-list de sessão continua sendo a autoridade para abertura de painel e diagnóstico.

### Qualidade
- frontend: 22 testes aprovados no ambiente de validação;
- `security:check`, `style:check`, TypeScript e ESLint aprovados;
- suíte Rust ampliada com fixtures de protocolo, cancelamento e sanitização de notificações;
- `cargo test/check` deve ser executado no Windows pelo `npm run verify:full` antes da distribuição.

## 0.6.1 — Estabilidade visual e responsividade

### Estilos e responsividade
- reorganiza a cascata CSS em camadas explícitas (`legacy`, `tokens`, `layout`, `components`, `pages`, `responsive`);
- centraliza breakpoints em `1180`, `960`, `720`, `520` e `380 px`;
- corrige regressões acumuladas por overrides sucessivos das versões anteriores;
- torna sidebar, navegação, tabelas, cards, Settings, Diagnóstico, Análise, snapshots e painel de detalhes responsivos por contrato;
- mantém overflow horizontal somente nos componentes que realmente precisam dele, como navegação compacta e tabelas;
- reduz a janela mínima Tauri para `680×520`, permitindo que o layout responsivo seja exercitado no desktop;
- amplia áreas clicáveis de ações textuais pequenas;
- corrige `--accent-strong` para derivar da paleta ativa em vez de herdar azul legado;
- adiciona foreground dinâmico preto/branco para botões primários, preservando contraste nas 9 paletas configuráveis em temas claro e escuro.

### Qualidade e regressão
- adiciona `npm run style:check` ao pipeline de `verify`;
- adiciona harness visual estático cobrindo Dashboard, Discovery, Dispositivos, Histórico, Diagnóstico, Insights, Configurações e painel de detalhes;
- matriz visual: `8 telas × 6 larguras × 2 temas × 9 paletas = 864 combinações`;
- resultado da matriz: `864/864` sem overflow global, elementos contratuais fora da viewport ou targets textuais involuntariamente pequenos;
- teste de contraste cobre as 9 paletas nos dois temas;
- cobertura estática verifica 142 classes React literais contra o contrato CSS;
- frontend totaliza 21 testes aprovados nesta release.

### Rust
- remove o import/export não utilizado de `PortProbe`, eliminando o warning `unused import` observado na v0.6.0;
- não altera discovery, parser, protocolo UDP/TLV, SQLite schema v3 ou IPC funcional.

## 0.6.0 — Análise do inventário e operações locais

### Adicionado
- página **Análise** com heurísticas locais de inventário e mapa lógico por interface de discovery;
- detecção de IPv4 principal duplicado, hostname repetido, inventário antigo, link-local/APIPA e firmware não identificado;
- snapshots imutáveis do inventário local para comparação entre momentos;
- comparação de snapshots com dispositivos adicionados, removidos e campos alterados;
- trilha de auditoria local para operações do aplicativo;
- exportação de relatório local em Markdown e JSON;
- configurações de análise com limites e sanitização no frontend;
- SQLite schema v3 (`inventory_snapshots`, `snapshot_devices`, `audit_log`);
- testes combinatórios adicionais para insights, nomes de snapshot e políticas de persistência.

### Segurança e robustez
- snapshots não armazenam senha, segredo, token ou credencial;
- nomes de snapshot e detalhes de auditoria são limitados/sanitizados também no Rust;
- ações de auditoria usam allow-list fixa;
- SQL continua parametrizado;
- nenhuma capacidade de shell/processo foi adicionada;
- painel e diagnóstico continuam restritos à sessão do último discovery real;
- o protocolo UDP/TLV validado permanece inalterado.

## 0.5.0 — Diagnóstico e monitoramento de rede

### Diagnóstico
- Nova página Diagnóstico.
- Modo Bancada com detecção APIPA/link-local.
- Inventário de IPv4, máscara e broadcast por interface.
- Probe TCP somente leitura nas portas 80/443 com timeout limitado.
- Latência de conexão TCP e status de serviço.
- Estado derivado Online/Instável/Offline/Desconhecido combinando recência do discovery e amostras.
- Monitoramento periódico configurável enquanto a página Diagnóstico está aberta.

### Persistência
- Schema SQLite v2.
- Nova tabela `monitoring_samples`.
- Migração automática v1 → v2.
- Retenção independente das amostras.
- `StorageInfo` passa a informar quantidade de amostras.

### Segurança
- Probes continuam presos à allow-list do último discovery real.
- Backend valida também o vínculo `deviceId ↔ IP` na sessão do último discovery antes do probe.
- Portas não são controladas pelo renderer; somente 80/443 existem no backend.
- Timeout é clampado novamente no Rust.
- Nenhum dado de erro operacional é persistido como credencial ou segredo.

### Interface e configurações
- A página Visão geral mostra amostras de diagnóstico.
- Configurações para intervalo, timeout, retenção e recomendações de bancada.
- paleta discreta e GSAP preservados.

### Testes
- 16 testes frontend aprovados.
- Novos testes para APIPA/bench recommendation e health derivation.
- Testes Rust adicionados para interface hints, timeout de probe, schema v2 e vínculo dispositivo/IP.

## 0.4.1 — Rust lifetime hotfix

- Corrige três erros `E0597` em `persistence/database.rs` causados por temporários de `rusqlite::MappedRows` vivendo até o final do bloco.
- `query_map()` agora é materializado em variáveis locais antes do `Statement` sair de escopo.
- Sanitização de `device_id` é concluída antes da consulta parametrizada do histórico.
- Nenhuma alteração no protocolo UDP, parser, discovery, schema SQLite ou comportamento de rede.

## 0.4.0 — Inventário e histórico de dispositivos

### Compatibilidade da descoberta
- Mantém sem alteração o payload `01 00 00 00`, UDP `10001`, multicast `233.89.188.1`, limited broadcast e wildcard `0.0.0.0` validados na v0.2/v0.3.
- Mantém parser v0 + v1/TLV, APIPA, directed broadcast, retries, merge/deduplicação por MAC e diagnóstico por socket.
- Persistência foi adicionada após o scan; erro de SQLite não invalida o resultado de discovery.

### Persistência
- SQLite local via `rusqlite` com feature `bundled`.
- Schema versionado por `PRAGMA user_version`.
- Inventário por MAC/ID com `firstSeen`, `lastSeen` e `seenCount`.
- Histórico dos endereços anunciados.
- Timeline para `new_device`, `ip_changed`, `firmware_changed`, `hostname_changed`, `essid_changed`, `product_changed`, `platform_changed` e `device_returned`.
- Favoritos, apelidos, tags e observações locais.
- Retenção configurável e limpeza manual da timeline.
- Banco com schema futuro é recusado em vez de sofrer downgrade silencioso.

### Interface
- Novas páginas Visão geral, Dispositivos e Histórico.
- Visão geral com inventário, recência, favoritos, mudanças em 24h e distribuição por modelo.
- Inventário com busca, filtros e editor de metadata local.
- Exportação de inventário em CSV e JSON.
- Mudanças detectadas na busca exibidas diretamente na página Descoberta.
- Refinamento das superfícies light/dark na linguagem visual da aplicação.
- GSAP preservado com toggle, intensidade e reduced-motion.

### Configurações
- Janela configurável para considerar um equipamento “visto recentemente”.
- Retenção do histórico entre 1 e 3650 dias.
- Limpeza automática após discovery.
- Toggle para exibir mudanças recém-detectadas.
- Informações do arquivo SQLite na página de configurações.

### Segurança
- Queries SQL parametrizadas.
- Inputs de alias/notas/tags limitados novamente no Rust.
- SQLite no app-data do Tauri, com fallback fail-soft.
- Foreign keys, WAL, `busy_timeout` e `synchronous=NORMAL`.
- Schema não armazena credenciais.
- Security check ampliado para persistência.
- CSP, capability mínima, opener allow-list e política somente leitura preservados.

### Testes
- 12 testes frontend aprovados localmente.
- Matriz de 1.000 combinações de settings.
- Matriz de 125 combinações de annotations no frontend.
- Testes Rust adicionados para persistência, mudanças observáveis, limites de annotations e versionamento de schema.
- Suíte Rust continua disponível por `npm run verify:full`.

## 0.3.0 — Interface responsiva, GSAP, descoberta configurável e segurança

- UI visual discreto, GSAP configurável, busca automática, CSP/capabilities e hardening.
- Preservação do discovery real v0/v1 e invariantes do protocolo legado.

## 0.2.0 — Compatibilidade de descoberta em rede real

- Socket wildcard, protocolo v0, APIPA, diagnóstico real e remoção de mocks.
