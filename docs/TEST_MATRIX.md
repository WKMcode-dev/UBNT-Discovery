# Matriz de testes — v1.0.3

A estratégia combina testes determinísticos, matrizes combinatórias e checks estáticos de segurança. O objetivo não é afirmar cobertura matemática de todos os estados possíveis, mas aumentar sistematicamente as combinações relevantes sem depender apenas do caminho feliz.

## UI / responsividade — v1.0.3

A validação geométrica usa um harness sintético com as 9 superfícies principais:

```text
9 superfícies × 8 larguras × 2 temas × 2 densidades de texto = 288 estados
```

Larguras: `320`, `360`, `390`, `480`, `720`, `960`, `1180`, `1440 px`.

Contratos: overflow global, bounds dos painéis, recuos de texto, quebra de conteúdo extenso, geometria circular, centralização do SVG e gutter principal. Resultado: **288/288**.

A cor é testada em uma matriz independente:

```text
9 paletas × 2 temas = 18 estados
```

Todos os controles primários mantêm contraste mínimo **4.5:1**.

`npm run style:check` complementa a matriz com cobertura de **147 classes React estáticas**, separação entre ícone/rótulo da navegação e proibição de glifos dependentes de fonte para ícones funcionais.

## Frontend — testes executáveis com Node

### Configurações

- tema válido/inválido;
- 9 paletas + entrada inválida;
- scan window em limites e fora deles;
- offline window em limites e fora deles;
- números negativos, zero, `Infinity` e valores enormes;
- configurações de Análise bounded;
- política de reduced motion.

Matriz principal existente:

```text
4 temas × 10 accents × 5 scan windows × 5 offline windows = 1.000 casos
```

### Anotações

```text
5 aliases × 5 notes × 5 tag counts = 125 casos
```

Valida limites, deduplicação e remoção de controles.

### Análise — baseline v0.6.0 preservada na v1.0.3

Cobertura direta:

- IPv4 duplicado;
- hostname duplicado;
- stale inventory;
- link-local/APIPA;
- firmware não identificado;
- ordenação por severidade;
- agrupamento lógico por interface;
- prioridade de favoritos;
- escaping de relatório Markdown;
- sanitização de nome de snapshot.

Matriz de opções:

```text
2 link-local × 2 unknown firmware × 2 duplicate hostname × 5 stale windows = 40 casos
```

### Diagnóstico

- APIPA ganha recomendação de bancada sobre LAN comum;
- discovery recente tem precedência sobre falha de porta Web;
- probes mistos + discovery antigo → instável;
- múltiplas falhas + discovery antigo → offline;
- evidência insuficiente → unknown.

### Real-time discovery — v1.0.3

- upsert do dispositivo recebido por evento adiciona a primeira ocorrência e substitui a mesma identidade/MAC;
- cancelamento usa token atômico e não altera o pacote UDP;
- scanner pré-cancelado termina de forma cooperativa;
- fixtures binárias regressivas cobrem NanoStation loco M5 v1, multi-IP/APIPA e formato legado v0;
- texto de notificação é limitado e remove caracteres de controle.

## Rust

### Discovery/parser

A suíte preservada testa parâmetros bounded, respostas v0/v1, TLVs malformados/truncados e políticas de IP. O `security:check` também trata como invariantes:

- `[0x01, 0x00, 0x00, 0x00]`;
- `233.89.188.1`;
- `255.255.255.255`;
- wildcard `0.0.0.0`.

### SQLite

- criação/migração até schema v3;
- rejeição de schema futuro;
- upsert de discovery e geração de eventos;
- bounds de anotações;
- monitoring samples;
- snapshot antes/depois;
- diff de `primaryIp` e firmware;
- allow-list de ações de auditoria;
- bounds de detalhes de auditoria.

### Administração segura

- protocolo de painel: somente `http`/`https`;
- IPv4 permitido: privado/link-local;
- loopback, multicast, unspecified, broadcast e IP público rejeitados;
- probes vinculados ao `deviceId ↔ IP` da última sessão real.

## Check estático

`scripts/security-check.mjs` falha se encontrar regressões como:

- CSP ausente/relaxada com `unsafe-eval`;
- capabilities genéricas perigosas;
- `Command::new`, PowerShell ou shell;
- `eval`, `new Function`, `dangerouslySetInnerHTML`;
- `DEMO_DEVICES`;
- perda dos invariantes do discovery;
- SQL construído com `format!` para SELECT/INSERT/UPDATE;
- ausência de WAL/foreign keys;
- ausência do schema v3/snapshots/audit;
- ausência de allow-list do painel/probe/auditoria;
- campos persistentes óbvios de credencial.

## Comandos

```powershell
npm run test:frontend
npm run security:check
npm run frontend:lint
npm run frontend:typecheck
npm run test:rust
npm run check:rust
npm run verify:full
```
