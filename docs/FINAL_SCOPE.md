# Escopo final — v1.0.2

A v1.0.2 encerra o escopo inicial do UBNT Discovery 2026 como ferramenta **read-only de discovery, inventário e diagnóstico local**.

## Incluído

- discovery UDP legado compatível e validado em equipamentos reais;
- respostas v0 e v1/TLV;
- scan em tempo real e cancelamento;
- conexão direta/APIPA;
- inventário SQLite e histórico de alterações;
- auto-scan e monitoramento;
- diagnóstico controlado de interfaces e portas Web;
- snapshots e comparação;
- Análise e auditoria;
- notificações locais opcionais;
- interface visual discreto, GSAP e responsividade;
- exportação e documentação;
- testes de protocolo com fixtures;
- CI e geração do instalador NSIS.

## Intencionalmente não incluído

### SSH genérico

Não foi incluído porque um executor SSH genérico aumentaria significativamente a superfície de risco e exigiria política segura para autenticação, host keys, credenciais e autorização por ação.

### Reboot remoto

É uma ação destrutiva/operacional. Diferentes gerações e firmwares podem ter mecanismos diferentes e uma implementação sem validação física poderia interromper equipamentos em produção.

### Alteração remota de rede

Modificar IP/máscara/gateway pode tornar o equipamento inacessível. A 1.0 permanece read-only.

### Credenciais persistidas

A aplicação não armazena senhas, tokens ou credenciais SSH no SQLite.

### Auto-updater ativo

A infraestrutura está preparada para evolução futura, mas o updater requer material criptográfico e endpoint reais. A release estável não contém placeholders inseguros.

## Critério para trabalho futuro

Novas funções administrativas só devem entrar após:

1. documentação do mecanismo específico;
2. teste físico em equipamento autorizado;
3. modelagem de ameaça;
4. confirmação explícita para operações destrutivas;
5. auditoria e testes de regressão.
