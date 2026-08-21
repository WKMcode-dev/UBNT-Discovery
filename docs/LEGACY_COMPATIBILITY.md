# Compatibilidade com o utilitário legado — v1.0.2

O código decompilado do utilitário antigo foi usado apenas para compreender interoperabilidade. Ele **não faz parte do repositório novo**.

## Contrato preservado

- UDP `10001`;
- consulta `01 00 00 00`;
- multicast `233.89.188.1`;
- broadcast `255.255.255.255`;
- sockets por interface e wildcard `0.0.0.0`;
- respostas legacy v0;
- respostas v1/TLV.

A implementação moderna acrescenta broadcast específico por interface, retries, diagnóstico, dedupe, limites e arquitetura separada sem alterar o pacote de consulta compatível.

## Caminhos administrativos antigos

A análise histórica mostrou que o software antigo possuía autenticação/ações administrativas. Esses caminhos **não foram portados na v1.0.2**. O parser de discovery só materializa respostas próprias de discovery, e a aplicação continua read-only para os dispositivos.

## v1.0.2

Snapshots, auditoria e Análise operam somente sobre dados já persistidos. Não adicionam novos comandos ao protocolo da antena.
