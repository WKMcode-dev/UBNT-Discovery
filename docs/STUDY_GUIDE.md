# Guia de estudo — v1.0.2

Uma ordem recomendada para entender o projeto:

1. `frontend/src/App.tsx` e `components/Sidebar` — navegação.
2. `frontend/src/services/tauri.ts` — contrato React ↔ Rust.
3. `backend/src/commands/mod.rs` — fronteira IPC e autorização.
4. `backend/src/discovery/scanner.rs` — UDP real.
5. `backend/src/protocol/parser.rs` — v0/v1/TLV.
6. `backend/src/persistence/database.rs` — schema/migrações/upsert.
7. `frontend/src/pages/Análise/AnálisePage.tsx` — consumo de snapshots/audit.
8. `frontend/src/utils/insights.ts` — heurísticas puras e testáveis.
9. `scripts/security-check.mjs` — invariantes estáticos.
10. `frontend/tests` + testes `#[cfg(test)]` em Rust.

## Exercícios

- crie um insight novo sem tocar no scanner;
- adicione um campo a snapshot criando schema v4 em vez de editar migrations antigas;
- escreva primeiro o teste para um conflito de inventário antes de implementar a heurística;
- explique por que “stale” não é sinônimo de “offline”.
