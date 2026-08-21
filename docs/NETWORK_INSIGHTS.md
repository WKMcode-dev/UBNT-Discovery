# Análise do inventário e operações locais — v0.6.0

## Objetivo

A camada de Análise interpreta **somente dados locais já observados**. Ela não envia comandos administrativos ao equipamento e não tenta inferir uma topologia física que o protocolo não fornece.

## Análise atuais

### IPv4 principal duplicado — crítico
Duas identidades MAC distintas aparecem com o mesmo `primaryIp`. É um sinal para investigação; pode ser conflito real ou inventário antigo.

### Hostname repetido — aviso
Pode ser normal em alguns ambientes. É configurável.

### Dispositivo antigo — aviso
`lastSeen` ultrapassou o limite configurado. Isso não equivale a “offline”.

### IPv4 link-local — informativo
`169.254.x.x` é apresentado como contexto de bancada/ausência de DHCP, não como falha automática.

### Firmware não identificado — informativo
O último pacote persistido não forneceu firmware reconhecível.

## Mapa lógico

O mapa agrupa registros por `interfaceName`, que representa a interface local pela qual o discovery foi persistido. Portanto:

```text
Ethernet
├── device A
└── device B

Wi-Fi
└── device C
```

não significa que A/B/C estejam fisicamente conectados daquela forma.

## Snapshots

Um snapshot guarda somente campos técnicos do inventário no momento da criação. A aplicação limita o armazenamento a 200 snapshots locais. Anotações pessoais não são copiadas para o snapshot.

Campos comparados:

- primary IP;
- hostname;
- product;
- platform;
- firmware;
- ESSID;
- interface de discovery.

## Auditoria

A auditoria é local e possui um conjunto fixo de ações aceitas pelo Rust. O renderer não pode escolher arbitrariamente uma nova categoria de operação persistida.

O log registra operações do aplicativo como abrir painel, probe 80/443, alteração de anotação, pruning e operações de snapshot. Não registra senhas.

## Relatórios

Markdown e JSON são gerados localmente no renderer a partir do inventário, insights, snapshots e auditoria já carregados. Não há upload automático nem serviço externo.
