# Hotfix 1.0.3

A publicação da tag `v1.0.2` foi interrompida pelo TypeScript durante `frontend:typecheck`.

## Causa

Os componentes `DeviceDetails` e `InventoryDeviceDetails` retornavam diretamente `tween.revert()` no cleanup de `useLayoutEffect`:

```ts
return () => tween.revert()
```

Como `gsap.core.Tween.revert()` retorna o próprio `Tween`, o cleanup passava a ter o tipo `() => Tween`. React 19 exige que o destructor do efeito retorne `void`.

## Correção

O cleanup agora usa um bloco e não retorna o resultado do GSAP:

```ts
return () => {
  tween.revert()
}
```

A animação continua sendo revertida normalmente, mas o destructor passa a retornar `void`.

## Escopo

O hotfix não altera discovery UDP/TLV, parser v0/v1, persistência SQLite, diagnóstico, permissões Tauri ou regras de segurança.

## Publicação

A tag `v1.0.2` permanece como registro da tentativa de release que falhou no CI. A correção deve ser publicada em uma nova tag `v1.0.3`.
