# Matriz de estabilidade visual — v1.0.3

Esta matriz valida responsividade, recuos de texto, geometria dos ícones e legibilidade sem alterar o núcleo de descoberta.

## Estrutura de estilos

A cascata permanece dividida em camadas com precedência explícita:

```text
legacy < tokens < layout < components < pages < responsive
```

Novas regras responsivas devem permanecer em `responsive.css`. O comando `npm run style:check` verifica esse contrato.

## Matriz geométrica

```text
Superfícies  9  (Visão geral, Descoberta, Dispositivos, Histórico, Diagnóstico, Análise, Configurações, Sobre, Detalhes)
Larguras     8  (320, 360, 390, 480, 720, 960, 1180, 1440 px)
Temas        2  (claro, escuro)
Densidades   2  (conteúdo normal, conteúdo extenso)

9 × 8 × 2 × 2 = 288 estados
```

As paletas são testadas separadamente porque alteram tokens de cor, não dimensões geométricas.

### Contratos verificados em cada estado

- nenhum overflow horizontal global;
- painéis contratuais permanecem dentro da viewport;
- tabelas e navegação compacta mantêm overflow apenas no próprio contêiner;
- recuo esquerdo mínimo de `10 px` nas superfícies de texto monitoradas;
- gutter principal mínimo de `12 px` nas larguras mais estreitas;
- textos longos quebram linha sem sair da viewport;
- contêineres circulares mantêm largura e altura equivalentes;
- `border-radius` dos contêineres circulares permanece compatível com círculo;
- SVG permanece quadrado e centralizado no eixo X/Y;
- ícones não encolhem por pressão de flexbox.

**Resultado:** `288/288` estados aprovados.

## Matriz de cor

```text
9 paletas × 2 temas = 18 estados
```

O frontend calcula automaticamente o texto dos controles primários entre preto e branco. O teste exige contraste mínimo de **4.5:1** para todos os 18 acentos.

**Resultado:** `18/18` estados aprovados.

## Contrato dos ícones

Os ícones funcionais usam `frontend/src/components/Icon/Icon.tsx`. O sistema evita glifos dependentes da fonte para ações e navegação. Os contêineres semânticos usam dimensões quadradas e centralização explícita.

O `style:check` também verifica que `nav-icon` e `nav-label` permanecem independentes e que os componentes React possuem cobertura CSS. Nesta versão foram cobertas **147 classes React estáticas**.

## Breakpoints

| Breakpoint | Responsabilidade |
|---|---|
| 1180 px | grids densos e distribuição de conteúdo |
| 960 px | navegação lateral passa para barra superior com overflow local |
| 720 px | layouts múltiplos passam para uma coluna |
| 520 px | toolbars, ações e configurações compactas |
| 380 px | gutters mínimos e simplificação visual |

## Critério de liberação

Antes de distribuir a aplicação no Windows:

```powershell
npm install
npm run doctor
npm run verify:full
npm run audit:runtime
npm run dev
```

A validação física da descoberta continua dependente do equipamento e da rede reais.
