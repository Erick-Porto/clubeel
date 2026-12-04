Como rodar o site do clube no computador, quais variáveis de ambiente ele precisa (só os nomes e onde fica cada valor), como gerar o build, onde ele está hospedado e como publicar ou voltar uma versão em produção e na homologação.

## Rodar no computador

Pré-requisitos: Node.js e npm, Git e acesso ao repositório `clubeel`.

> [!NOTA]
> A confirmar: o `README.md` do repositório pede "Node.js 18+", mas não há `engines` no `package.json`. Confira a versão instalada no servidor (`node -v`) e use a mesma.

```bash
git clone <endereço do repositório clubeel>
cd clubeel
npm ci
# crie o .env.local com as variáveis da tabela abaixo
npm run dev
# abre em http://localhost:3000
```

> [!ATENCAO]
> O `README.md` manda copiar um `.env.example`, mas esse arquivo **não existe** no repositório. Monte o `.env.local` com os nomes da tabela abaixo e peça os valores à TI.

Para o computador alcançar o Lara, ele precisa estar na rede interna (ou em VPN) e com o endereço do Lara em `INTERNAL_LARA_API_URL`. Sem isso, as telas carregam mas toda leitura falha ("Falha de conexão com a API").

Comandos do `package.json`:

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento (Turbopack) |
| `npm run build` | Build de produção |
| `npm run start` | Sobe o build (`next start`) |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Checagem de tipos |
| `npm run test` | Testes unitários (Vitest), só da assinatura remota |
| `npm run test:e2e` | Testes de ponta a ponta (Playwright) da assinatura remota, contra uma Lara falsa local. Na primeira vez: `npx playwright install chromium` |

## Variáveis de ambiente

Os valores ficam no `.env` de cada instalação, no servidor (permissão `600`), e **nunca** entram no Git. Produção e homologação têm valores diferentes para os tokens e para o `NEXTAUTH_SECRET`.

> [!PERIGO]
> Nunca copie o `.env` para chamados, e-mails, conversas ou documentação. Ao trocar um token, troque só o valor no servidor e reinicie o serviço.

### Só no servidor

| Variável | Para que serve | Onde fica o valor |
|---|---|---|
| `INTERNAL_LARA_API_URL` | Endereço interno do Lara (sem `/api` no fim) | `.env` do servidor |
| `INTERNAL_LARA_API_TOKEN` | Token da instalação para o Lara, escopo `site` | Gerado no Lara em **Administração › Integrações**; o valor fica no cofre de senhas da TI |
| `LARA_SIGNATURE_API_TOKEN` | Token da assinatura remota, escopo `assinatura-remota` | Gerado no Lara em **Administração › Integrações**; cofre de senhas da TI |
| `NEXTAUTH_URL` | Endereço público do NextAuth (`<site>/api/auth`) | `.env` do servidor |
| `NEXTAUTH_SECRET` | Chave que assina o cookie de sessão do sócio | Cofre de senhas da TI (um por instalação) |
| `INTERNAL_EREDE_CLIENT_ID` | Credencial da eRede | Portal da eRede; cofre de senhas da TI |
| `INTERNAL_EREDE_SECRET_ID` | Credencial da eRede | Portal da eRede; cofre de senhas da TI |
| `INTERNAL_EREDE_API_URL` | Endereço da API de transações da eRede | `.env` do servidor |
| `INTERNAL_EREDE_AUTH_URL` | Endereço do OAuth da eRede | `.env` do servidor |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Token que a Poli Digital manda no header `x-webhook-verify-token`. Sem ele o webhook responde 503 | Configurado na Poli Digital; cofre de senhas da TI |
| `WHATSAPP_WEBHOOK_SIGNING_SECRET` | Assinatura HMAC do webhook (opcional; vazio desliga) | Cofre de senhas da TI |

### Fixadas no build (vão para o navegador)

As `NEXT_PUBLIC_*` são lidas **no momento do `npm run build`**. Mudou o valor, precisa gerar o build de novo.

| Variável | Para que serve |
|---|---|
| `NEXT_PUBLIC_BASE_PATH` | Vazio em produção; `/homolog` na homologação |
| `NEXT_PUBLIC_APP_URL` | Endereço público do site, usado para validar o retorno depois do login |
| `NEXT_PUBLIC_REPLAY_MEDIA_MODE` | `proxy` (padrão: vídeos passam pelo servidor do site) ou `direct` |
| `NEXT_PUBLIC_MODULOS_EXTRAS` | `1` mostra os módulos ainda ocultos fora da homologação (só para desenvolvimento) |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Usada por um componente de mapa que hoje não aparece em nenhuma tela |

> [!ATENCAO]
> Nenhum segredo pode ter o prefixo `NEXT_PUBLIC_`: ele iria para o JavaScript que o navegador baixa.

## Onde está hospedado

| Item | Produção | Homologação |
|---|---|---|
| Endereço | `https://espacos.clubedosfuncionarios.com.br` | `https://espacos.clubedosfuncionarios.com.br/homolog` |
| Branch | `master` | `homolog` |
| Serviço systemd | `espacos` (padrão do `deploy.sh`) | `espacos-homolog` |
| Script de publicação | `deploy.sh` | `deploy-homolog.sh` |
| Escuta em | porta do serviço de produção | `127.0.0.1`, porta do serviço de homologação |
| Pasta | a confirmar (comentário no script: `/home/administrator/clubeel`) | exemplo no modelo: `/home/administrator/clubeel-homolog` |

O servidor é Linux, na DMZ, com nginx na frente (proxy reverso no 443). O nginx manda `/homolog/*` para a instância de homologação e o resto para a de produção.

> [!NOTA]
> A confirmar: o nome do servidor, a pasta da produção, as portas reais das duas instâncias e o arquivo de configuração do nginx. O modelo `deploy/espacos-homolog.service` usa a porta `3001` e o usuário `administrator` só como exemplo.

> [!PERIGO]
> A homologação usa **o mesmo Lara e a mesma eRede da produção**. Reserva, pagamento, luz e aprovação feitos em `/homolog` são reais.

### O que o nginx precisa ter

- `proxy_set_header X-Real-IP $remote_addr;` e `X-Forwarded-For $proxy_add_x_forwarded_for;` (o rate limit e o IP de quem assina documentos usam esses headers).
- Na homologação, `location /homolog` **sem** tirar o prefixo (o Next espera recebê-lo).
- `client_max_body_size 11m` só na rota `/(homolog/)?assinar/api/anexos`, senão anexos acima de 1 MB param no nginx com erro 413.

```nginx
location ~ ^/(homolog/)?assinar/api/anexos$ {
    client_max_body_size 11m;
    proxy_pass http://127.0.0.1:<porta da instância>;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

> [!NOTA]
> A confirmar com a TI: se essas linhas já estão no nginx da produção e da homologação, e se há outro proxy na frente do nginx.

## Publicar em produção

O que está em `master` vai para produção no próximo deploy. No servidor, na pasta da produção:

```bash
./deploy.sh
# ou, se o serviço tiver outro nome:
SERVICO=<nome do serviço> ./deploy.sh
```

O `deploy.sh` faz, nesta ordem:

1. Confere se o serviço systemd existe; se não, para sem mexer em nada.
2. `git reset --hard` e `git clean -df`: **apaga qualquer alteração feita à mão no servidor** (o `.env` fica, porque está no `.gitignore`).
3. `git pull origin master`.
4. `npm ci --include=dev` e `npm run build`.
5. `sudo systemctl restart <serviço>` e confere se ficou ativo. Se não subiu, mostra o comando do log.
6. Ajusta permissões: pastas `755`, arquivos `644`, `.env` `600`. Nunca use `777`.

> [!ATENCAO]
> O reinício derruba por alguns segundos quem estiver usando o site. Pagamentos que estiverem no meio do caminho são conferidos de novo pelo servidor (ver [Integração com o Lara](03-integracao-com-o-lara.md#cache-novas-tentativas-e-estado-em-memória)), mas evite publicar em horário de pico de reservas.

## Publicar na homologação

Na pasta da homologação:

```bash
./deploy-homolog.sh
```

O script só roda se o `.env` da pasta tiver `NEXT_PUBLIC_BASE_PATH=/homolog` (trava contra rodar na pasta da produção). Ele busca `origin/homolog`, faz o build e reinicia `espacos-homolog`.

O `.env` da homologação é uma cópia do da produção com estas diferenças: `NEXT_PUBLIC_BASE_PATH=/homolog`, `NEXTAUTH_URL` e `NEXT_PUBLIC_APP_URL` com `/homolog`, outro `NEXTAUTH_SECRET` e tokens do Lara próprios da homologação.

## Voltar uma versão

Não há script de volta. Como o `deploy.sh` sempre publica o `master`, o caminho seguro é desfazer no `master` e publicar de novo:

```bash
# no computador
git checkout master
git pull
git revert <commit que quebrou>
git push origin master
# no servidor, na pasta da produção
./deploy.sh
```

> [!NOTA]
> A confirmar: um procedimento de emergência direto no servidor (fazer `git checkout <commit anterior>`, `npm ci --include=dev`, `npm run build` e reiniciar o serviço). Ele funciona, mas deixa a pasta fora do `master`, e o próximo `deploy.sh` volta ao `master`. Use só se o `revert` não puder esperar, e avise quem cuida do código.

## Ver se está no ar

```bash
systemctl status espacos
journalctl -u espacos -n 100 --no-pager
journalctl -u espacos -f   # acompanhar ao vivo
```

Na homologação, troque `espacos` por `espacos-homolog`. O que procurar nos logs está em [Solução de problemas](13-solucao-de-problemas.md).
