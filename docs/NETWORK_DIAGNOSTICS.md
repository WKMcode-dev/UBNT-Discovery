# Diagnóstico de rede — v0.5.0 (preservado nas versões posteriores)

## Escopo

A camada de diagnóstico foi projetada para responder perguntas operacionais simples sem transformar o aplicativo em um scanner genérico ou ferramenta administrativa:

- qual IPv4/máscara/broadcast o notebook possui;
- existe uma interface APIPA adequada para bancada;
- o IP retornado pelo discovery expõe TCP 80 ou 443;
- qual foi o tempo de conexão TCP;
- como o resultado evoluiu nas últimas amostras.

## Modo Bancada

`network/diagnostics.rs` classifica cada IPv4:

| Hint | Critério | Uso |
|---|---|---|
| `bench` | `169.254.0.0/16` | provável conexão direta / ausência de DHCP |
| `lan` | IPv4 privado | rede corporativa/local |
| `other` | demais IPv4 | informativo |
| `ignored` | loopback/unspecified | não recomendado |

A classificação é apenas uma recomendação de UX. O discovery continua usando sua própria enumeração e regras já validadas.

## Probe de serviços

O frontend envia:

```text
deviceId
ip
timeoutMs
```

O Rust exige:

```text
ip privado ou link-local
AND ip presente no último discovery real
AND deviceId presente no último discovery real
AND ip associado ao deviceId naquele scan
```

Somente após essas verificações são realizados:

```text
TCP connect → :80
TCP connect → :443
```

O renderer não envia número de porta.

## Interpretação

Uma porta fechada não significa necessariamente dispositivo offline. Por isso a UI combina a recência do discovery com as últimas amostras.

- `Online`: discovery recente ou evidência positiva suficiente;
- `Instável`: sucessos/falhas alternados com discovery antigo;
- `Offline`: discovery antigo e três falhas recentes;
- `Desconhecido`: evidência insuficiente.

## Persistência

Amostras ficam em `monitoring_samples`. São persistidos somente:

- device ID;
- IP;
- status de serviço;
- booleans 80/443;
- melhor latência disponível;
- timestamp.

Erros textuais de socket não são gravados no banco.

## Limitações intencionais da v0.5.0

- não executa ICMP raw ping;
- não faz TLS handshake/cert validation;
- não autentica HTTP/HTTPS;
- não faz port scan arbitrário;
- não executa shell;
- não executa SSH;
- não reinicia nem configura equipamento.
