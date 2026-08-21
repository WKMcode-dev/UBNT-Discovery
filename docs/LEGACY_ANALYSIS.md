# Análise do protocolo legado

This note records behavioral observations used to build an independent implementation. It does not include decompiled source code.

## Behavior preserved

The legacy utility:

- sends the 4-byte query `01 00 00 00`;
- targets `233.89.188.1:10001` and `255.255.255.255:10001`;
- enumerates local IPv4 addresses and opens a UDP socket bound to each address on an ephemeral port;
- enables broadcast on those sockets;
- additionally opens a UDP socket bound to `0.0.0.0` on an ephemeral port;
- sends each discovery request through all active sockets;
- accepts protocol response versions 0 and 1;
- uses v1 TLV records for MAC/IP and metadata;
- deduplicates repeated responses.

## Important gaps found in the first rewrite

The first Rust implementation had two compatibility gaps:

1. it opened only interface-bound sockets and omitted the legacy `0.0.0.0` socket;
2. it rejected every response whose protocol version was not `1`, while the legacy application also supports version `0`.

Both are corrected in v0.2.0.

## Modern additions

The new implementation intentionally adds:

- directed broadcast calculated from IP/netmask;
- APIPA/link-local awareness;
- small retry rounds;
- early completion after a quiet period once valid devices have responded;
- structured diagnostics per socket;
- HEX samples for unrecognized response packets;
- strict separation between Rust networking and React presentation;
- CSV export and a modern desktop UI.
