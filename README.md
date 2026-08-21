# 📡 UBNT Discovery 2026

> **v1.0.3 — versão estável** · Tauri + Rust + React + TypeScript + Vite

Aplicação desktop independente para **descoberta, inventário, diagnóstico e acompanhamento de dispositivos Ubiquiti/UBNT compatíveis na rede local**, criada a partir de uma necessidade real de bancada: encontrar equipamentos cujo IPv4 não é conhecido antes da configuração.

> **Projeto não oficial.** Não é afiliado, mantido ou endossado pela Ubiquiti Inc. Ubiquiti, UBNT e nomes de produtos pertencem aos respectivos titulares.

## ✨ O que a 1.0 entrega

- 📡 discovery UDP real na porta `10001`, sem mocks ou dispositivos de demonstração;
- ⚡ equipamentos aparecem **em tempo real** durante o scan;
- ⏹️ cancelamento cooperativo da busca;
- 🖧 sockets por interface IPv4 + socket wildcard `0.0.0.0`;
- 🌐 broadcast limitado, broadcast dirigido e multicast legado;
- 🔗 suporte a APIPA/link-local (`169.254.0.0/16`) para bancada;
- 🧬 parser de respostas legadas v0 e TLV v1;
- 🧹 deduplicação por identidade/MAC e seleção de IPv4 principal;
- 🗃️ inventário e histórico local em SQLite;
- 🔄 detecção de mudança de IP, firmware, hostname, ESSID, produto e plataforma;
- ⭐ favoritos, apelidos, tags e observações;
- 📸 snapshots e comparação de inventário;
- 🧠 Análise do inventário e alertas locais;
- 🧰 diagnóstico de interface e probes controlados HTTP/HTTPS (`80/443`);
- 🔔 notificações nativas opcionais para eventos relevantes;
- 📊 Visão geral, Descoberta, Dispositivos, Histórico, Diagnóstico, Análise e Configurações;
- 🎨 tema claro/escuro e paletas discretas e configuráveis;
- ✨ animações GSAP configuráveis e suporte a reduced motion;
- 📱 sistema responsivo validado por matriz combinatória;
- 🛡️ CSP, capabilities mínimas, allow-lists de sessão e validação redundante no Rust;
- 📦 instalador Windows NSIS (`-setup.exe`);
- 🤖 CI e workflow de release para GitHub.

## 🧱 Arquitetura

```text
UBNT-DISCOVERY-2026/
├── frontend/                 React + TypeScript + Vite
│   └── src/
│       ├── components/
│       ├── config/
│       ├── hooks/
│       ├── motion/
│       ├── pages/
│       ├── services/
│       ├── styles/
│       ├── types/
│       └── utils/
│
├── backend/                  Tauri + Rust
│   └── src/
│       ├── commands/
│       ├── device/
│       ├── discovery/
│       ├── network/
│       ├── persistence/
│       └── protocol/
│
├── backend/tests/fixtures/   pacotes binários determinísticos
├── docs/
├── scripts/
└── .github/workflows/
```

A regra principal é simples:

```text
React/UI
   ↓ invoke + events
Tauri commands
   ↓
Rust
   ├── discovery UDP
   ├── parser binário
   ├── políticas de segurança
   ├── diagnóstico
   └── SQLite
```

O renderer **não recebe acesso genérico ao sistema operacional ou à rede**.

## 📡 Compatibilidade da descoberta preservada

O núcleo mantém os invariantes observados e posteriormente validados em equipamentos reais:

```text
UDP port        10001
request         01 00 00 00
multicast       233.89.188.1:10001
broadcast       255.255.255.255:10001
+ broadcast dirigido por interface
+ wildcard 0.0.0.0
+ sockets vinculados às interfaces IPv4
+ protocolo legado v0
+ protocolo v1/TLV
```

A implementação atual foi escrita de forma independente em Rust. Código decompilado de terceiros **não é distribuído neste repositório**.

## ⚡ Descoberta em tempo real

Durante a busca, o backend publica eventos conforme os pacotes são interpretados:

```text
UDP response
   ↓
parser
   ↓
normalização/deduplicação
   ↓
discovery-device event
   ↓
React atualiza a tabela imediatamente
```

O botão de busca muda para **Parar busca** e utiliza um token atômico de cancelamento no Rust. Pacotes já recebidos são preservados.

## 🗃️ Persistência

O SQLite é uma camada auxiliar e **fail-soft**: uma falha de histórico não deve impedir o discovery real.

São armazenados apenas dados técnicos e anotações locais, como MAC, IP, modelo, firmware, timestamps, snapshots e auditoria. **Credenciais, senhas SSH e tokens não são armazenados.**

## 🛡️ Segurança

Entre os controles principais:

- CSP restritiva;
- `freezePrototype` no Tauri;
- capabilities mínimas;
- sem `eval` ou `dangerouslySetInnerHTML`;
- sem executor genérico de shell/PowerShell/CMD;
- abertura de painel limitada a HTTP/HTTPS e a IPs retornados pelo último discovery real;
- probe limitado às portas `80` e `443`;
- parâmetros do scanner limitados novamente no Rust;
- queries SQLite parametrizadas;
- limites de snapshots/auditoria/retenção;
- texto de notificações sanitizado e limitado;
- testes estáticos contra regressões de segurança.

Veja [`docs/SECURITY.md`](docs/SECURITY.md).

## 🧪 Testes e critérios de qualidade

Na raiz:

```powershell
npm install
npm run verify:full
npm run audit:runtime
```

O fluxo verifica frontend, segurança, contrato visual e backend Rust. `audit:runtime` verifica separadamente dependências que podem chegar ao bundle/runtime, sem misturar ferramentas de desenvolvimento. Também existem fixtures binárias para regressão do parser em `backend/tests/fixtures/`.

Para desenvolvimento:

```powershell
npm run dev
```

> `npm run frontend:dev` serve apenas para trabalhar no renderer; discovery de rede exige a aplicação Tauri.

## 🩺 Solução de problemas e recuperação

Antes de `npm run dev`, a v1.0.3 executa automaticamente um **project doctor**. Ele valida versões, capability de eventos e detecta cache Rust/Tauri copiado de outra pasta.

Comandos úteis:

```powershell
npm run doctor
npm run clean
```

Se você tiver executado por engano:

```powershell
npm install update
```

**não use `npm audit fix --force` para tentar corrigir essa árvore.** `update` é o nome de um pacote npm legado e não faz parte deste projeto. Recupere a pasta com:

```powershell
npm run repair
npm install
npm run doctor
npm run dev
```

Se o Tauri mostrar caminhos de uma versão/pasta anterior dentro de `backend\target`, execute:

```powershell
npm run clean
npm run dev
```

O `predev` também limpa automaticamente um `backend/target` sem marcador ou que pertença a outro caminho.

> Para atualizar dependências npm intencionalmente, o comando é `npm update` — **não** `npm install update`. Para uma release estável, prefira manter as versões fixadas e atualizar somente após os quality gates.

## 📦 Compilação para Windows

```powershell
npm run build
```

O instalador NSIS é gerado em:

```text
backend\target\release\bundle\nsis\*-setup.exe
```

O computador de destino não precisa instalar Node.js ou Rust para executar a aplicação instalada.

## 🤖 Integração contínua e publicações

`.github/workflows/ci.yml` executa os quality gates e gera o instalador no Windows.

`.github/workflows/release.yml` pode publicar o instalador em uma GitHub Release quando uma tag `v*` é enviada.

Exemplo:

```powershell
git tag v1.0.3
git push origin v1.0.3
```

Consulte [`docs/RELEASE.md`](docs/RELEASE.md) antes de uma distribuição pública.

## 🔄 Atualizador

A arquitetura está pronta para receber o updater do Tauri, mas **ele não é ativado nesta release**. Uma atualização automática segura exige uma chave pública de assinatura e endpoints reais de release. Não existem placeholders inseguros no binário 1.0.3.

## 🚫 Fora do escopo da 1.0

Por decisão de segurança, a primeira release estável **não implementa**:

- execução de comandos SSH;
- armazenamento de credenciais;
- reboot remoto;
- alteração remota de IP/configuração;
- shell arbitrário;
- updater sem assinatura configurada.

Essas ações são mais sensíveis do que discovery/diagnóstico e exigem validação física por família de equipamento antes de serem consideradas.

## 📚 Documentação

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- [`docs/PROTOCOL.md`](docs/PROTOCOL.md)
- [`docs/LEGACY_COMPATIBILITY.md`](docs/LEGACY_COMPATIBILITY.md)
- [`docs/PERSISTENCE.md`](docs/PERSISTENCE.md)
- [`docs/NETWORK_DIAGNOSTICS.md`](docs/NETWORK_DIAGNOSTICS.md)
- [`docs/NETWORK_INSIGHTS.md`](docs/NETWORK_INSIGHTS.md)
- [`docs/SECURITY.md`](docs/SECURITY.md)
- [`docs/TEST_MATRIX.md`](docs/TEST_MATRIX.md)
- [`docs/UI_STABILITY_MATRIX.md`](docs/UI_STABILITY_MATRIX.md)
- [`docs/RELEASE.md`](docs/RELEASE.md)
- [`docs/FINAL_SCOPE.md`](docs/FINAL_SCOPE.md)
- [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md)
- [`docs/HOTFIX_1.0.1.md`](docs/HOTFIX_1.0.1.md)
- [`docs/HOTFIX_1.0.3.md`](docs/HOTFIX_1.0.3.md)

## 📄 Licença

Consulte [`LICENSE`](LICENSE).

---

**UBNT Discovery 2026** é um projeto independente de interoperabilidade, diagnóstico e engenharia de redes desenvolvido por **WKMcode-dev**.
