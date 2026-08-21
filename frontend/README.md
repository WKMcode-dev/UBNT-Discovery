# Frontend — UBNT Discovery 2026 v1.0.3

Interface React + TypeScript + Vite responsável por apresentação, filtros, configurações, animações GSAP, relatórios e visualização da análise do inventário.

O frontend **não implementa UDP**, não contém dispositivos simulados e não recebe acesso arbitrário a shell ou filesystem. A comunicação com o backend ocorre somente pelas funções explícitas de `src/services/tauri.ts`.

## Páginas

- Visão geral
- Descoberta
- Dispositivos
- Histórico
- Diagnóstico
- Análise
- Configurações
- Sobre

## Comandos

```powershell
npm run dev
npm run test
npm run typecheck
npm run lint
npm run build
```

Para executar a descoberta real, inicie a aplicação pela raiz com `npm run dev` para carregar Tauri + Rust. O Vite isolado não executa a camada de rede.
