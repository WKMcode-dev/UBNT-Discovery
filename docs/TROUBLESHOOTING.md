# Solução de problemas — UBNT Discovery 2026 v1.0.2

## `npm install update` gerou dezenas de vulnerabilidades

`npm install update` instala um pacote npm chamado literalmente `update`. Ele não é um comando de atualização do npm e não faz parte deste projeto.

Recuperação:

```powershell
npm run repair
npm install
npm run doctor
npm run verify:full
npm run dev
```

Para atualizar dependências intencionalmente, o comando npm é `npm update`. Em uma release estável, prefira não atualizar a árvore sem rodar os quality gates.

## Tauri/Rust menciona uma pasta antiga dentro de `backend\target`

Artefatos incrementais de Cargo/Tauri podem conter caminhos absolutos e não devem ser copiados entre pastas/versões.

A v1.0.2 executa `npm run doctor` automaticamente antes de `dev`/`build` e apaga um `backend/target` sem marcador ou associado a outro caminho.

Correção manual:

```powershell
npm run clean
npm run dev
```

Se `CARGO_TARGET_DIR` estiver configurado globalmente para outro projeto, remova essa variável ou aponte-a para `backend\target` deste projeto.

## O discovery em tempo real não atualiza a tabela

A v1.0.2 libera apenas `core:event:default` na capability principal. Não remova essa permissão: `@tauri-apps/api/event` precisa dela para receber `discovery-device`.

## Instalação limpa recomendada

Extraia cada release em uma pasta nova. Não copie `node_modules`, `frontend/dist` ou `backend/target` de uma versão anterior.

```powershell
npm install
npm run doctor
npm run verify:full
npm run dev
```
