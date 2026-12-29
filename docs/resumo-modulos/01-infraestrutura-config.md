# 01 — Infraestrutura, configuração e deploy

## Stack

| Item | Versão / detalhe |
|---|---|
| Next.js | `16.5.3` (Turbopack no dev e no build; exige **Node 20.9+**) — **layout misto**: App Router em `app/` (páginas) + Pages Router em `pages/api/` (só APIs) |
| React | 19.1 (`useActionState` usado na área de aprovação) |
| TypeScript | 5, `strict: true` |
| Auth | `next-auth` 4.24 (JWT, provider Credentials) |
| UI | CSS Modules, FontAwesome (`@fortawesome/*`), `react-toastify`, `react-zoom-pan-pinch` (mapa, hoje desativado) |
| Cripto no cliente | `crypto-js` (SHA-256 da senha antes de enviar) |
| Imagens | `sharp` instalado; `images.unoptimized: true` no `next.config.ts` |
| Runtime de produção | `next start` como serviço **systemd** (nome padrão no script: `espacos`), atrás do **nginx** (proxy reverso); instância única |

Scripts (`package.json`): `dev` (`next dev`), `build`, `start`, `lint` (`eslint .`; o `next lint` acabou no Next 16 e o `next build` não roda mais lint), `test` (Vitest) e `test:e2e` (Playwright). Os testes cobrem só a assinatura remota ([15](15-assinatura-remota.md#testes)); `vitest`, `@playwright/test` são devDependencies e `pdfjs-dist` (leitura do PDF na assinatura) é dependência.

## Arquivos de configuração

### [next.config.ts](../../next.config.ts)
- `reactStrictMode: false`.
- `agentRules: false` e `experimental.agentUpgrade: false`: sem isso o `next dev` escreve um `AGENTS.md` na raiz e `next dev`/`next build` em terminal interativo (deploy) param oferecendo atualizar o Next.
- `images.unoptimized: true`, `dangerouslyAllowSVG: true`, `qualities: [100]`.
- `remotePatterns` liberando: `plus.unsplash.com`, `i.imgur.com`, `www.folhadointerior.com.br`, `lara.clubedosfuncionarios.com.br`, `clubedosfuncionarios.com.br`, `placehold.co`, `http://192.168.100.48:8000` (Lara interna). **Imagem de host novo no `<Image>` exige adicionar aqui.**
- `basePath` lido de `NEXT_PUBLIC_BASE_PATH` (vazio em produção, `/homolog` na homologação — ver [Homologação](#homologação-homolog)).
- Há um bloco de `rewrites` comentado (antiga forma de proxy) — o proxy real é `pages/api/backend/[...path].ts`.

### [tsconfig.json](../../tsconfig.json)
- `moduleResolution: bundler`, `jsx: react-jsx` (exigido pelo Next 16; ele reescreve o arquivo se faltar), `allowJs`.
- `paths` `@/*`, `@/components/*`, `@/services/*` etc. **existem mas não são usados** — o projeto usa imports relativos (decisão registrada no `RELATORIO-CORRECOES.md`). Não reintroduza `@/`.

### [eslint.config.mjs](../../eslint.config.mjs)
- Flat config com `eslint-config-next/core-web-vitals` + `/typescript`. As regras do React Compiler (`react-hooks/set-state-in-effect`, `refs`, `purity`, `immutability`, `static-components`) ficam como **aviso**: o site não usa o compilador e o código é anterior a elas.

### [proxy.ts](../../proxy.ts)
O antigo `middleware.ts`: o Next 16 renomeou a convenção e passou a rodá-la em Node.js (não mais Edge). Nestes docs, "middleware" é este arquivo; "proxy" sozinho é o `/api/backend`.

`withAuth` do NextAuth (`next-auth/middleware`) com `pages.signIn: "/login"` (sem prefixo: o withAuth aplica o basePath sozinho) e, na homologação, o nome próprio do cookie de sessão (`utils/auth-cookies.ts`). Sem sessão, redireciona para `/login?callbackUrl=<rota>` — na homologação `/homolog/login?callbackUrl=%2Fhomolog%2F...`; `safeCallbackUrl` tira o prefixo antes do `router.push`.

`matcher` atual (rotas que **exigem sessão de sócio**):
```
/profile  /checkout  /cart  /places/:path*  /place/:path*  /meus-videos  /luz  /espacos-sociais  /espacos-sociais/:path*  /torneios/inscricoes  /torneios/times/:path*  /ingressos/meus/:path+  /termo-menores/:codigo/socio  /painel  /painel/:path*
```
`/painel` só exige **sessão** aqui; ser administrador quem decide é a Lara, a cada página (ver [19](19-painel.md)).
Ficam **fora de propósito**:
- `/replay` e `/replay/*` — galeria pública por decisão de negócio.
- `/login`, `/forgot-password`.
- `/aprovacao/**` — tem sessão própria (cookie `aprovacao_token`), ver [09](09-aprovacao-compras.md).
- `/` — sem sessão, a raiz mostra a página de boas-vindas (`app/components/Common/public-home.tsx`); com sessão, a home do sócio. Tudo o que a home do sócio carrega exige sessão no proxy.
- `/torneios`, `/torneios/<id>`, `/torneios/<id>/chaveamento/*` — abertos a visitante; `/torneios/equipe` e `/torneios/<id>/equipe` usam o código de lançamento, não o login de sócio (ver [16](16-torneios.md)).
- `/assinar/**` — assinatura remota, cookies próprios do link da assinatura, sem relação com sócio; ver [15](15-assinatura-remota.md). **Não** colocar no matcher: o `withAuth` leria a sessão de sócio.
- `/ingressos`, `/ingressos/<id>`, `/ingressos/<id>/comprar` — o não sócio compra sem login; `/ingressos/pedido/<id>` e `/ingressos/perdi-o-link` — abertos pelo link do e-mail (token do pedido em cookie httpOnly); `/ingressos/meus` — sem login é o "Meus ingressos" do não sócio (CPF + e-mail + código); `/mesas` — "De quem é esta mesa?", aberta pelo QR colado nas mesas; ver [17](17-ingressos.md). Por isso o pedido do sócio entra como `:path+` (`:path*` casaria também com `/ingressos/meus`).
- `/termo-menores/<codigo>` e `/termo-menores/<codigo>/formulario` — link fixo do evento e caminho sem login; `/termo-menores/entrada/**` — aparelho da equipe (cookie próprio, sem provedores de sócio); ver [18](18-termo-menores.md). Só o caminho "Sou sócio" (`/termo-menores/<codigo>/socio`) está no matcher.
- `/api/**` — cada rota faz sua própria checagem.

> `/cart` está no matcher mas **não existe página** `/cart` (o carrinho vive em `/profile?tab=schedules` e `/checkout`).

## Variáveis de ambiente

Arquivos: `.env` (produção/host) e `.env.development.local` (só `NEXTAUTH_URL`). Ambos ignorados pelo git. **Nunca exponha valores.**

| Variável | Onde é usada | Lado |
|---|---|---|
| `INTERNAL_LARA_API_URL` | `api-consume` (server), proxy, `utils/lara`, `aprovacao-api`, rota de mídia do replay | servidor |
| `INTERNAL_LARA_API_TOKEN` | Bearer da aplicação para a Lara (proxy, `api-consume` server, `utils/lara`, `utils/ticket-guest`, `pages/api/ingressos/*`). Desde 17/11/2026 é **um token por instalação** (`lara_` + 48 caracteres), gerado pela TI em Administração › Integrações com escopo `site` e validade: produção e homologação têm tokens **diferentes**, não copie um no outro. Recusa do token → ver [03](03-proxy-backend-seguranca.md#recusa-do-token-da-aplicação) | servidor |
| `LARA_SIGNATURE_API_TOKEN` | Bearer da assinatura remota (`services/assinatura-api.ts`); desde 18/11/2026 é um token por instalação (`lara_` + 48 caracteres) gerado pela TI em Administração › Integrações com escopo `assinatura-remota` — produção e homologação diferentes. **Outro** token: o `site` recebe 403 na assinatura e este recebe 403 no resto | servidor |
| `LARA_MINOR_TERMS_API_TOKEN` | Bearer do Termo de Menores (`services/termo-menores-api.ts`): token por instalação gerado pela TI em Administração › Integrações com escopo `termo-menores`. **Outro** token: nem o `site` nem o `assinatura-remota` servem aqui. Ver [18](18-termo-menores.md#infraestrutura-ti) | servidor |
| `NEXTAUTH_URL`, `NEXTAUTH_SECRET` | NextAuth | servidor |
| `INTERNAL_EREDE_CLIENT_ID`, `INTERNAL_EREDE_SECRET_ID`, `INTERNAL_EREDE_API_URL`, `INTERNAL_EREDE_AUTH_URL` | `utils/erede.ts` | servidor |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | webhook (obrigatório; sem ele → 503) | servidor |
| `WHATSAPP_WEBHOOK_SIGNING_SECRET` | webhook (opcional; vazio = camada HMAC desligada) | servidor |
| `HAL_WEBHOOK_UPSTREAM`, `HAL_WEBHOOK_HOST` | webhook da Meta → HAL (`pages/api/whatsapp/meta.ts`): destino interno do HAL e `Host` enviado a ele. Sem o upstream a rota responde 503. Ver [10](10-webhook-whatsapp.md#webhook-da-meta-whatsapp-cloud-api--hal) | servidor |
| `NEXT_PUBLIC_BASE_PATH` | `next.config.ts` (`basePath`) e `utils/base-path.ts`. Vazio = produção na raiz; `/homolog` = homologação. **Fixado no build.** | cliente + servidor |
| `NEXT_PUBLIC_MODULOS_EXTRAS` | `utils/modulos.ts` — `1` mostra os módulos não liberados fora da homologação (ex.: `npm run dev`). Não usar em produção. **Fixado no build.** | cliente |
| `NEXT_PUBLIC_APP_URL` | `utils/callback-url.ts` (validar origem do callback) | cliente |
| `NEXT_PUBLIC_REPLAY_MEDIA_MODE` | `utils/replay.ts` — `direct` ou (padrão) `proxy` | cliente |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | `Common/location.tsx` (componente não usado) | cliente |
| `NODE_ENV` | `secure` do cookie da aprovação | servidor |

## Layout raiz — [app/layout.tsx](../../app/layout.tsx)

Server component que envolve **todo o app** (inclusive `/aprovacao`):
```
<html lang="pt-br"><body>
  <CascaDoSite>                 app/components/casca-do-site.tsx — em /assinar renderiza só {children}
    <NextAuthProvider>          (SessionProvider)          app/components/provider.tsx
      <CartProvider>            (context/CartContext.tsx)
        <TokenValidator />      (revalida token do sócio a cada 5 min; desligado em /aprovacao, /torneios/equipe e /torneios/<id>/equipe)
        {children}
      </CartProvider>
    </NextAuthProvider>
  </CascaDoSite>
  <ToastContainer position="bottom-right" autoClose=5000 ... />
</body></html>
```
`CascaDoSite` existe para a assinatura remota não ler a sessão de sócio (o `SessionProvider` buscaria `/api/auth/session`, o `CartProvider` buscaria o carrinho). Fora de `/assinar` a árvore é a mesma de antes.

`next.config.ts` também define `headers()` para `/assinar` e `/assinar/:path*` (`X-Robots-Tag`, `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `frame-ancestors 'none'`), e `app/robots.ts` gera o `robots.txt` (`Disallow: /assinar`, `/homolog/assinar`).
Antes do `NextAuthProvider` vem `<HomologBanner />` (`app/components/UI/homolog-banner.tsx`), que só renderiza na homologação; lá o metadata também ganha título `[Homologação] ...` e `robots: noindex, nofollow`.

Também importa `styles/globals.css` e configura FontAwesome (`config.autoAddCss = false` + CSS do core). Metadata: título "Clube dos Funcionários".

## Deploy — `deploy/site.sh`

Um script só, `deploy/site.sh`, para os dois ambientes. **A pasta `deploy/` está no `.gitignore`**: o repositório é público e o script descreve o servidor. Ele existe só no computador de quem publica e no servidor; peça a cópia à TI e guarde um backup. Substituiu os antigos `deploy.sh` e `deploy-homolog.sh` em 2026-12-29. Pastas, portas e usuários estão no topo dele. Nunca escreva segredo nele. Os comandos `producao` e `homolog` rodam no servidor Linux com `sudo`; o `promover` roda no computador de quem desenvolve (ver abaixo).

**Rode sempre de uma cópia que só o root altera, fora das pastas do site.** Dentro delas o usuário da aplicação pode escrever; se o site fosse invadido, o invasor poderia trocar o script e ganhar root no próximo `sudo`. O caminho padrão que o `promover` procura é `/usr/local/sbin/site.sh`. Mudou o script: atualize a cópia no servidor à mão (o deploy não faz isso). Salve sempre com fim de linha LF; com CRLF (Windows) o bash não o roda.

### `promover`: homolog → master → produção

No computador, na pasta do projeto (Git Bash, sem `sudo`): `bash deploy/site.sh promover`.

1. Mostra os commits que vão entrar e os módulos ainda escondidos, e pergunta se tudo foi testado na homologação. Recusa se a `homolog` local tiver commit que não está no GitHub.
2. Junta `origin/homolog` em `origin/master` numa pasta temporária: sua pasta e sua branch atual não mudam. Se houver conflito, para.
3. Roda lint, testes unitários, build e checagem de tipos. O e2e **não** roda aqui.
4. Pede confirmação e envia a `master` (nunca com `--force`).
5. Entra no servidor por SSH e roda `site.sh producao deploy`, com as confirmações dele.

Leva a `homolog` **inteira**: o que não foi aprovado precisa estar em `OCULTOS_EM_PRODUCAO`. Configure uma vez, no git do seu computador (não vai para o repositório): `git config site.ssh usuario@servidor` e, se o script estiver em outro lugar, `git config site.script <caminho>`. Sem isso, ele envia a `master` e mostra o comando para rodar no servidor.

Roda no computador de propósito: no servidor da DMZ, exigiria uma credencial com escrita no GitHub.

### No servidor

```bash
sudo bash site.sh producao status                # o que está no ar e o que há de novo em origin/master
sudo bash site.sh producao deploy                # publica origin/master
sudo REF=<commit> bash site.sh producao deploy   # publica um commit específico
sudo bash site.sh producao rollback              # volta para a versão anterior
sudo bash site.sh homolog deploy                 # publica origin/homolog em /homolog
```

`site.sh producao deploy`:
1. Copia a produção para uma pasta `.novo` (com o mesmo `.env`) e põe lá o commit alvo. Alteração feita à mão no servidor não entra na versão nova.
2. `npm ci --include=dev` e `npm run build` nessa pasta, com limite de memória; o site segue no ar.
3. Recusa o build se houver link absoluto em `.next/node_modules` (ver Turbopack, abaixo). Sobe a versão nova numa porta local de teste e confere `/login` (200 e sem a faixa de homologação).
4. Pede confirmação, para o serviço, troca as pastas e sobe de novo (poucos segundos fora). Se não responder, volta à anterior sozinho.
5. Guarda **uma** versão anterior, usada pelo `rollback`.

`site.sh homolog deploy` builda na própria pasta da homologação e reinicia o serviço; não guarda a versão anterior, mas mostra o comando com `REF=` para voltar.

**Turbopack e a troca de pastas**: o build cria links em `.next/node_modules/`. No Linux eles são relativos (`../../node_modules/...`) e sobrevivem à pasta ser renomeada; no Windows são absolutos e quebram. Não mova a `.next` separada da `node_modules`.

**Memória do build**: medido em ~1,7 GB (Next 16.5.3, máquina de 12 núcleos), para um limite de 2 GB nos scripts (`BUILD_MEMORIA_MAX`). O Turbopack usa memória fora do heap do Node, então `--max-old-space-size` não a limita.

Ou seja: **o que está em `master` vai para produção** no próximo deploy.

## Homologação (`/homolog`)

Segunda instância do **mesmo código**, servida pelo mesmo domínio em `https://cfcsn.com.br/homolog/*`, atrás de uma senha do nginx (`auth_basic`). Não abre porta nova na DMZ: entra pelo mesmo 443 do proxy reverso, e o processo escuta só em `127.0.0.1`.

```
navegador ── cfcsn.com.br (Cloudflare → nginx, 443)
               ├─ /homolog/*  → systemd "espacos-homolog" (127.0.0.1:<porta>, branch homolog)
               └─ /*          → systemd da produção      (porta atual, branch master)
```

- **Branch `homolog`**: o que está em teste. `master` segue indo para a produção. Função aprovada: merge da feature em `master` (ou de `homolog` inteira, com os módulos ainda não aprovados escondidos — ver abaixo).
- **Mesma Lara da produção**: reserva, luz e aprovação feitas na homologação são **reais**. A faixa no topo avisa isso. **Pagamento e webhook do WhatsApp da Poli** vêm desligados por padrão pelo `site.sh homolog instalar` (credenciais vazias no `.env`): não dá para testar cobrança lá. Se alguém preencher as credenciais da eRede, a cobrança é real.
- **Código ciente do prefixo** — [utils/base-path.ts](../../utils/base-path.ts) (`BASE_PATH`, `EM_HOMOLOGACAO`, `comBase`, `semBase`). O Next prefixa `<Link>`, `router.push` e `redirect()`; **todo o resto precisa de `comBase`**: `fetch('/api/...')` no cliente (inclusive `PROXY_API` do `api-consume`), `src="/images/..."` em string, `url(...)` em `style`, URL de mídia do replay, `callbackUrl` do `signOut`, `pages.signIn` do NextAuth, `basePath` do `SessionProvider`, `new URL(..., request.url)` em Route Handler, `path` de cookie. Em CSS Module use caminho relativo (`url('../public/images/x.png')`), que o bundler resolve com o prefixo.
- **Cookies separados** ([utils/auth-cookies.ts](../../utils/auth-cookies.ts)): na homologação os cookies do NextAuth são `*.homolog` com `path=/homolog`, e o `NEXTAUTH_SECRET` é outro; sessão de um ambiente não vale no outro e sair de um não derruba o outro. Em produção ficam os nomes padrão (nenhuma sessão existente é invalidada). O cookie da aprovação usa `COOKIE_PATH = comBase('/aprovacao')`.
- **Rate limit e cache de pagamentos pendentes** são em memória por processo: cada instância tem o seu.

### Módulos não liberados em produção

[utils/modulos.ts](../../utils/modulos.ts) lista os módulos que já estão no código mas ainda não aparecem em produção (hoje só `social`; na liberação de 2026-10-29 eram `social`, `torneios` e `ingressos` — **Eventos**, que junta ingressos e torneios, foi liberado em 2026-11-04, e o `painel` em 2026-12-29). `moduloVisivel(chave)` responde `true` na homologação (`EM_HOMOLOGACAO`) ou com `NEXT_PUBLIC_MODULOS_EXTRAS=1`; em produção, `false` para os da lista. Nenhum `.env` precisa mudar.

O que some: itens do menu (topo, folha "Menu" do celular e menu do usuário), abas e atalhos da home do sócio (as leituras de `social/groups` e da lista de torneios nem são feitas), portas da página pública, dica do link "Voltar ao início" no login, seção "Espaços sociais" e aviso de reserva social no perfil. **As páginas, o middleware e o proxy não mudam**: quem tiver a URL (ex.: link de pedido de ingresso do e-mail) continua entrando — decisão do clube. Para liberar um módulo, tire-o da lista.

### Montar no servidor (uma vez)

O `site.sh homolog` faz tudo: `levantamento` (só leitura), `instalar` (usuário próprio, pasta, `.env`, build e serviço systemd isolado em `127.0.0.1`) e `nginx` (senha de acesso e `location /homolog`, sem tirar o prefixo). `verificar` testa de ponta a ponta e pode ser repetido.

O `.env` parte de uma cópia do da produção, trocando:
- `NEXT_PUBLIC_BASE_PATH=/homolog`
- `NEXTAUTH_URL=https://cfcsn.com.br/homolog/api/auth`
- `NEXT_PUBLIC_APP_URL=https://cfcsn.com.br/homolog`
- `NEXTAUTH_SECRET=<outro valor>`

O arquivo do serviço systemd é gerado pelo próprio `site.sh`.

### Atualizar

`sudo bash site.sh homolog deploy` (ver [Deploy](#deploy--deploysitesh)). O script para sem alterar nada se o `.env` não apontar para `https://cfcsn.com.br/homolog`.

Testar local: `NEXT_PUBLIC_BASE_PATH=/homolog npm run build` e `NEXTAUTH_URL=http://localhost:3005/homolog/api/auth next start -p 3005` (no Git Bash do Windows use `MSYS_NO_PATHCONV=1`, senão `/homolog` vira caminho de disco).

## Outros arquivos na raiz

| Arquivo | Situação |
|---|---|
| `README.md` | Marketing/visão antiga; cita Mercado Pago (já substituído pela eRede). Desatualizado. |
| `RELATORIO-CORRECOES.md` | Relatório da correção de segurança (C1–C4, A1–A2, M1–M4). Útil para contexto; cita caminhos `src/pages/...` e Next 15.2.0 que **não correspondem mais** ao repo atual (`pages/` na raiz, Next 16.5.3). |
| `j3.txt` | Arquivo de cookies do curl (CSRF NextAuth) versionado por engano. Lixo; candidato a remoção. |
| `transferRules.ts` | Vazio. |
| `tsconfig.tsbuildinfo`, `next-env.d.ts` | Gerados (ignorados pelo `.gitignore`). |
