# Protocolo de descoberta observado

Este documento descreve somente o comportamento necessário para interoperabilidade do discovery implementado pelo projeto.

## Consulta

Payload de 4 bytes:

```text
01 00 00 00
```

Porta de destino:

```text
10001/UDP
```

Destinos legados observados:

```text
233.89.188.1
255.255.255.255
```

A implementação moderna também envia ao broadcast calculado de cada interface IPv4. Em uma interface `169.254.80.35/16`, por exemplo, o destino adicional é `169.254.255.255`.

## Comportamento dos sockets

A análise do utilitário legado mostrou duas estratégias simultâneas:

1. um socket UDP ligado a cada IPv4 local, em porta efêmera;
2. um socket adicional ligado a `0.0.0.0`, também em porta efêmera.

Todos habilitam broadcast. O projeto v0.2.0 preserva esse comportamento essencial e adiciona retransmissões pequenas e diagnóstico por socket.

## Resposta versão 0

Formato legado:

```text
0               versão
1..6            MAC
7..10           IPv4
11..14          comprimento de string, big-endian
15..            string de identificação/versão
```

## Resposta versão 1

Cabeçalho:

```text
0               versão = 1
1               tipo/comando
2..3            comprimento do payload, big-endian
4..             payload TLV
```

Um TLV possui:

```text
1 byte          tipo
2 bytes         comprimento, big-endian
N bytes         valor
```

Campos reconhecidos na implementação:

| Tipo | Interpretação |
|---:|---|
| 1 | MAC principal (6 bytes) |
| 2 | MAC (6) + IPv4 (4) |
| 3 | firmware/versão |
| 6 | metadata textual; fallback de produto em respostas modernas |
| 10 | uptime |
| 11 | hostname |
| 12 | plataforma |
| 13 | ESSID |
| 14 | wireless mode |
| 20 | produto/modelo observado em airOS mais novo |
| 47 / 50 | variantes modernas que podem iniciar com MAC + IPv4 |

Mensagens v1 cujo byte de comando não é `0` não são tratadas como anúncio de dispositivo.

## Deduplicação

Respostas podem chegar repetidas por sockets e destinos diferentes. O backend usa o MAC como identidade estável e agrega os endereços anunciados.

## Seleção de IP principal

Prioridade:

1. source IPv4 quando também é anunciado e não é link-local;
2. primeiro IPv4 anunciado não link-local;
3. IPv4 anunciado utilizável, inclusive `169.254.x.x`;
4. source IPv4 como fallback.

## Observação

O formato varia entre gerações e firmware. Campos desconhecidos são ignorados, e o painel de diagnóstico informa quando pacotes chegam mas nenhum parser os reconhece.
