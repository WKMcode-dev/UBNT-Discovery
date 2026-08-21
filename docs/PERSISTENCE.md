# Persistência local — v1.0.2

## Local

O banco `SQLite` é aberto no `app_data_dir()` do Tauri. O backend configura `foreign_keys`, `busy_timeout`, WAL e `synchronous=NORMAL`.

## Schema v3

### `devices`
Estado mais recente + anotações locais.

### `device_addresses`
Histórico de endereços observados por dispositivo/MAC.

### `device_events`
Mudanças de identidade/rede detectadas entre discoveries.

### `monitoring_samples`
Resultados bounded de diagnóstico TCP 80/443.

### `inventory_snapshots`
Metadados do snapshot: nome, momento, contagem.

### `snapshot_devices`
Cópia técnica imutável dos dispositivos no snapshot. `ON DELETE CASCADE` remove os itens quando o snapshot é excluído.

### `audit_log`
Operações locais do aplicativo.

## Migrações

```text
v0 → schema v1: inventory/history
v1 → schema v2: monitoring_samples
v2 → schema v3: snapshots + audit
```

Se `PRAGMA user_version` for maior que o suportado, o aplicativo recusa downgrade silencioso.

## Segurança de dados

- parâmetros SQL usam `rusqlite::params!`;
- anotações, nomes de snapshot, IDs e detalhes de auditoria são bounded/sanitizados;
- ações de auditoria pertencem a uma allow-list Rust;
- não há tabela de credenciais;
- snapshots não copiam senha/token porque esses dados não existem no schema.

## Limites de crescimento

- snapshots: máximo de 200;
- auditoria: retém os 5.000 registros mais recentes.

Esses limites também reduzem abuso acidental/automatizado dos comandos IPC locais.
