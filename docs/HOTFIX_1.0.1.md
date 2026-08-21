# Correção 1.0.1

## Problemas corrigidos

### 1. `npm install update`

Esse comando instala um pacote npm chamado `update`; não equivale a `npm update`. A árvore desse pacote contém dependências antigas e vulneráveis que não pertencem ao UBNT Discovery.

A v1.0.1:

- não declara `update` em nenhuma dependência;
- fixa as versões JS conhecidas da release;
- adiciona `npm run doctor` para rejeitar a contaminação;
- adiciona `npm run repair` para remover a dependência acidental, locks e caches associados.

### 2. Cargo/Tauri procurando permissions em uma pasta `v0.6.1`

`backend/target` contém artefatos incrementais e metadados com caminhos absolutos. Copiar ou reaproveitar esse diretório depois de mover/renomear o projeto pode fazer o build tentar ler `OUT_DIR`/permissions em uma pasta antiga.

A v1.0.1 cria um marcador de raiz dentro de `backend/target` antes do build. Se o target não possuir marcador ou o marcador apontar para outro diretório, o cache é apagado automaticamente antes do Tauri iniciar.

### 3. Capability de eventos

O renderer recebe `discovery-device` usando `@tauri-apps/api/event`. A capability principal agora libera somente:

```json
"permissions": ["core:event:default"]
```

Nenhuma permissão de shell, filesystem, process, HTTP genérico ou updater foi adicionada.

## Fluxo recomendado

```powershell
npm install
npm run doctor
npm run verify:full
npm run audit:runtime
npm run dev
```

Se a pasta vier de uma versão anterior:

```powershell
npm run clean
npm run dev
```
