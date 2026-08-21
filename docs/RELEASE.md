# Guia de publicação — v1.0.3

## 1. Validação local

No Windows, na raiz do repositório:

```powershell
npm install
npm run verify:full
```

Depois:

```powershell
npm run build
```

O bundle principal da release Windows é o instalador NSIS:

```text
backend\target\release\bundle\nsis\*-setup.exe
```

## 2. GitHub Actions

- `ci.yml`: valida e compila em `windows-latest`.
- `release.yml`: em tags `v*`, valida, compila e publica o instalador na GitHub Release.

Fluxo sugerido:

```powershell
git add -A
git commit -m "release: v1.0.3"
git push origin main
git tag v1.0.3
git push origin v1.0.3
```

## 3. Assinatura de código

O workflow não inventa um certificado. Para distribuição pública profissional, configure posteriormente um certificado de code signing e proteja seus segredos no provedor de CI.

Nunca coloque chaves privadas no repositório.

## 4. Auto-update

O updater não está ativo na v1.0.3. Antes de ativá-lo, configure:

1. chave privada de assinatura mantida fora do repositório;
2. chave pública correspondente no aplicativo;
3. endpoint HTTPS real para os metadados de atualização;
4. geração e publicação dos artefatos assinados;
5. testes de upgrade e rollback.

Não utilize uma chave ou URL fictícia apenas para “ligar” o recurso.

## 5. Checklist antes de publicar

- [ ] `npm run verify:full` passa no Windows;
- [ ] uma antena de bancada é descoberta com Wi-Fi desligado;
- [ ] um dispositivo em rede normal também é descoberto;
- [ ] iniciar e cancelar scan funciona;
- [ ] inventário/histórico persistem após reiniciar o app;
- [ ] HTTP/HTTPS probe continua limitado ao último discovery;
- [ ] tema claro/escuro e principais larguras foram inspecionados;
- [ ] instalador foi testado em uma máquina limpa;
- [ ] README e screenshots não contêm IPs/MACs internos sensíveis;
- [ ] versão do tag, npm, Cargo e Tauri coincidem.
