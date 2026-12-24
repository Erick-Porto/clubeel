# 18 — Termo de Menores (`/termo-menores`)

Autorização para um menor de idade entrar num evento do clube. Duas áreas:

1. **Link fixo do evento** — `/termo-menores/{codigo}` (ex.: `/termo-menores/k7m2xq9pab`), divulgado pelo clube. O pai ou a mãe, de casa, preenche o termo e assina (pelo login de sócio ou sem login).
2. **Entrada do evento** — `/termo-menores/entrada`. Celular ou tablet da equipe, pareado por QR no Lara, confere os termos na porta e colhe a assinatura do acompanhante.

A assinatura em si acontece na área [`/assinar`](15-assinatura-remota.md), que já existia: o termo gerado leva a pessoa direto para lá.

## Princípios (leia antes de editar)

1. **O front não decide nada.** Idade, quem pode assinar, se o termo está aberto, prazos do código, tentativas, situação do termo, quem pode conferir: tudo vem da Lara. Recusas mostram o `error` dela; o `reason` só escolhe a tela.
2. **Só o servidor do site fala com a Lara.** Navegador → Route Handlers em `/termo-menores/api/*` e `/termo-menores/entrada/api/*` → Lara `/api/termo-menores/*`. Uma rota fixa por endpoint, **fora** da allowlist do proxy de sócio (`pages/api/backend`).
3. **Credencial própria**: `LARA_MINOR_TERMS_API_TOKEN` (escopo `termo-menores`). Não é o `INTERNAL_LARA_API_TOKEN` (`site`) nem o `LARA_SIGNATURE_API_TOKEN` (`assinatura-remota`, que continua sendo o da `/assinar`).
4. **IP e navegador de quem usa** em toda chamada (`X-Signer-Ip`, `X-Signer-User-Agent`, mesma leitura do nginx da assinatura: `ipDeQuemAssina`). Os limites de tentativa da Lara contam por esse IP.
5. **Segredos só em cookie httpOnly**: `verification` (caminho sem login), `sign_token` (vira o cookie do link da `/assinar`), `device_token` (aparelho da entrada). Nunca no corpo que vai ao navegador, na URL, em `localStorage`/`sessionStorage`, em estado de React ou em log.
6. **Nada de dado pessoal na URL, em log, em cache ou em analytics.** Respostas com `Cache-Control: private, max-age=0, no-store`; páginas com `noindex` (metadata + `X-Robots-Tag` no `next.config.ts` + `robots.txt`). A busca da entrada (nome/CPF) vai no **corpo** de um POST ao site; só a chamada servidor → Lara, na rede interna, leva o `q` na query, como o contrato pede.
7. **Fotos e anexos nunca viram arquivo público**: o servidor do site busca na Lara e repassa os bytes na mesma requisição (stream, sem disco, sem cache, `Content-Disposition: inline`, o `Content-Type` que a Lara mandou).

## Arquivos

| Arquivo | Tipo | Papel |
|---|---|---|
| [services/termo-menores-api.ts](../../services/termo-menores-api.ts) | server-only | `chamarLaraTermo`: URL `INTERNAL_LARA_API_URL/api/termo-menores/*`, `Bearer LARA_MINOR_TERMS_API_TOKEN`, IP/UA, `Session` (sócio), `X-Entry-Device` (entrada), `query`. Log só método + caminho com marcadores |
| [app/termo-menores/servidor.ts](../../app/termo-menores/servidor.ts) | servidor | Cookies (verificação, aparelho, retorno), `prepararAssinatura` (grava o cookie da `/assinar` sem o token passar pelo navegador), `normalizarRecusa`, `repassar` (JSON) e `repassarBytes` (foto/anexo), formatos de caminho |
| [app/termo-menores/sessao-socio.ts](../../app/termo-menores/sessao-socio.ts) | servidor | Lê o JWT da Lara do sócio do NextAuth (`getServerSession`) para o header `Session` |
| `app/termo-menores/api/termo-gerado.ts` | servidor | Resposta `201` de termo gerado (sócio ou declarado): tira `sign_token`/`sign_url`, grava os cookies da `/assinar` |
| `app/termo-menores/api/eventos/[codigo]/route.ts` (+ `socio`, `codigo`, `declarado`) | Route Handlers | Link fixo do evento |
| `app/termo-menores/entrada/api/*` | Route Handlers | `parear`, `estado`, `operador`, `buscar`, `retorno`, `termos/[termo]` (+ `foto/[quem]`, `anexos/[id]`, `conferir`, `acompanhante`) |
| `app/termo-menores/layout.tsx` | server | Metadata `noindex`, `referrer: no-referrer` |
| `app/termo-menores/[codigo]/page.tsx` | cliente | Entrada do link: evento, aberto/fechado, "O menor vai com quem?", os dois caminhos |
| `app/termo-menores/[codigo]/socio/page.tsx` | cliente | Caminho do sócio (protegido pelo `middleware.ts`) |
| `app/termo-menores/[codigo]/formulario/page.tsx` | cliente | Caminho declarado (sem login): e-mail → código → formulário |
| `app/termo-menores/componentes/*` | cliente | Casca do evento (visual do site), escolha do tipo e do parentesco, campo com erro |
| `app/termo-menores/entrada/page.tsx` | cliente | Operador, busca, cartão, ociosidade |
| `app/termo-menores/entrada/parear/page.tsx` | cliente | Pareamento por `#` do QR ou por código |
| `app/termo-menores/entrada/componentes/*` | cliente | Casca da entrada, leitor de QR, cartão, visualizador de anexos |
| `app/termo-menores/cliente.ts`, `tipos.ts` | cliente | `chamar`/`baixar` (`no-store`), `errosPorCampo`, datas; contratos |
| [styles/termo-menores.module.css](../../styles/termo-menores.module.css) | CSS | As duas áreas (tokens v4, claro e escuro) |

Fora da pasta: `headers()` em [next.config.ts](../../next.config.ts) (mesmos headers da `/assinar` para `/termo-menores/**`), [app/robots.ts](../../app/robots.ts) (`Disallow: /termo-menores`), [middleware.ts](../../middleware.ts) (`/termo-menores/:codigo/socio`), [casca-do-site.tsx](../../app/components/casca-do-site.tsx) (`areaDaEntrada`: sem provedores de sócio na entrada), e na `/assinar`: cookie `assinatura_aviso` (ver [15](15-assinatura-remota.md#vindo-do-termo-de-menores)).

## Cookies

| Cookie | Path | Validade | Conteúdo |
|---|---|---|---|
| `termo_menores_verificacao` | `/termo-menores` | 1 h | `{codigo}\|{0/1 conferido}\|{verification}` — só vale para o evento do código |
| `termo_menores_aparelho` | `/termo-menores/entrada` | até `device.expires_at` (sem data legível: até fechar o navegador) | `device_token` |
| `termo_menores_retorno` | `/termo-menores/entrada` | 30 min | `receipt_code` a reabrir ao voltar da assinatura do acompanhante; lido uma vez |
| `assinatura_link`, `assinatura_aviso` | `/assinar` | 3 dias | gravados pelo termo gerado / pelo acompanhante (ver 15) |

Todos httpOnly; os três do termo com `SameSite=Strict`; `secure` só em produção (mesmo critério da `/assinar` e da aprovação: em `http://localhost` o navegador descartaria o cookie). Na homologação os paths ganham `/homolog` (`comBase`).

## Link fixo do evento

`/termo-menores/{codigo}` usa a **casca do site** (cabeçalho, menu, rodapé), por decisão do clube; o caminho do sócio precisa do login do site. O `{codigo}` (4–16 letras/números) segue como está; fora do formato, a rota responde 404 sem chamar a Lara.

> `entrada` e `api` são segmentos fixos e vencem o `[codigo]`: um evento com esses códigos não abriria. Os códigos da Lara são aleatórios de 10 caracteres, mas fica o registro.

1. **Página de entrada** — `GET eventos/{codigo}`. `404` → "Link não encontrado". `open: false` → nome do evento e "abre no site em `opens_on`" (se `opens_on` for depois da data de `server_time`) ou "não está mais aberto". Aberto: explica que só o pai ou a mãe preenche; com `companion_available`, pergunta **"O menor vai com quem?"** antes de liberar os botões. A escolha vai para os dois caminhos em `?com=responsavel|acompanhante` (sem dado pessoal); as duas telas repetem a pergunta, para quem chega direto.
2. **Sócio** — `/termo-menores/{codigo}/socio` (no matcher: sem sessão, login com `callbackUrl`). `GET/POST eventos/{codigo}/socio` com o `Session`. Tela: "Nome, você é o pai ou a mãe?" (marca o `relationship` sugerido), filhos (`authorized: true` → "Já autorizado ✓", desabilitado; um único livre já vem marcado), e-mail obrigatório se `missing` tem `email`, RG opcional, CPF/RG do menor escolhido se faltarem, acompanhante (nome e CPF). `403 forbidden` → `error` + "Preencher o formulário sem login". `400/401` → `login_required`: `signOut` e login de novo com retorno para cá.
3. **Declarado (sem login)** — `/termo-menores/{codigo}/formulario`.
   - E-mail → `POST eventos/{codigo}/codigo`. A `verification` fica no cookie; a tela mostra "enviamos um código de 6 números para m***e@…". `429` mostra o `error`.
   - Formulário numa página (pensado no celular): pai/mãe (nome, CPF com máscara e teclado numérico, RG e endereço opcionais, **Sou o pai / Sou a mãe**), menor (nome, nascimento, CPF e RG opcionais), acompanhante (se houver), código, e o aviso dos anexos antes de enviar.
   - `POST eventos/{codigo}/declarado`: a `verification` sai do cookie (a que o navegador mandar é ignorada). `422` → formulário mantido, `error` + erros por campo (`responsible.cpf`, `minor.birth_date`…). `429` → o servidor apaga o cookie e a tela volta ao e-mail. `409` → mostra o `error` (código vencido **ou** menor já autorizado — só a mensagem da Lara diz qual) e oferece "Receber um novo código".
   - **Outro filho**: depois de um `201`, o cookie fica marcado como conferido por mais 1 h; ao voltar ao formulário a tela diz que o e-mail já foi confirmado e envia `code: null`. Os dados da pessoa **não** ficam guardados no navegador: são digitados de novo.
4. **Termo gerado** (`201`, sócio ou declarado): o servidor grava `assinatura_link` com o `sign_token`, apaga a sessão de assinatura anterior e grava `assinatura_aviso` (`termo` ou `termo_acompanhante`, por `companion_signs_at_entry`); devolve à tela só `receipt_code`, `kind`, `minor_name`, `attachments_required` e `companion_signs_at_entry`. A tela abre `/assinar`. O contrato pedia "redirecionar do servidor para `/assinar/{sign_token}`": o efeito é o mesmo (é o que `/assinar/{token}` faz) e o token nunca passa pelo JavaScript da página nem pela barra de endereço. Se o `sign_token` não vier no formato (64 letras/números): `502` com "use o link que enviamos para o seu e-mail".

## Entrada do evento

Casca própria (faixa na cor de Eventos com logo, "Termo de Menores · Entrada", nome do evento e o **relógio do servidor**, a partir de `server_time` + relógio monotônico da aba), letra 17px, botões de 64px, sem cabeçalho/menu/barra do site e **sem provedores de sócio** (`areaDaEntrada` em `casca-do-site.tsx`).

1. **Pareamento** — `/termo-menores/entrada/parear`. O QR do Lara abre `…/parear#LARA-PAIR:v1:…`. A página lê `location.hash`, apaga-o da barra (`history.replaceState`) e manda `{ payload }` ao servidor (POST, corpo). Sem `#`: campo "Código de pareamento" (8 letras/números) → `{ code }`. `422` → `error` + "Gere outro no Lara". O `device_token` vira o cookie do aparelho; a tela recebe só `device`.
2. **Estado** — `GET entrada/estado`. Sem cookie do aparelho a rota nem chama a Lara: `401 device_unpaired`. `operator: null` → "Quem vai conferir?" (nome e CPF → `POST entrada/operador`); o nome fica no topo com **Trocar**. `event: null` → "Não há evento com Termo de Menores hoje".
3. **Busca** — botão **Ler QR do comprovante** (câmera traseira em tela cheia; `BarcodeDetector` quando existe, **jsQR** como reserva — iPhone) e campo "Código, nome ou CPF". O texto lido/digitado segue como está. Um resultado → abre o cartão direto (QR ou digitado). Vários → lista (menor, idade, pai/mãe, acompanhante, `situation`; borda verde = `authorized`, amarela = aguardando). Vazia → "Nenhum termo encontrado hoje".
4. **Cartão** — `GET entrada/termos/{código}`. De cima para baixo: faixa **AUTORIZADO** (verde) ou a `situation` (amarela) + "Conferido por {by} às {hora}"; menor, pai/mãe (`relationship` em código ou rótulo), acompanhante, tipo, origem, código; fotos de quem assinou (`…/foto/responsavel`, `…/foto/acompanhante` se `has_photo`); anexos; ações.
   - **Anexos**: "Anexo x de N", anterior/próximo e deslizar (só sem zoom). Imagem ajustada à tela com zoom por pinça (`react-zoom-pan-pinch`); PDF com o PDF.js da `/assinar`, uma página por vez ("Página x de y"). Tudo só na memória da aba (object URL revogado, documento PDF destruído ao trocar/sair); sem botão de baixar.
   - **Conferido** (só com `can_check`): confirmação "Conferi a foto e os documentos" → `POST …/conferir` → cartão atualizado.
   - **Colher assinatura do acompanhante** (só com `can_collect_companion`): `POST …/acompanhante`; o servidor grava `assinatura_link`, `assinatura_aviso=entrada` e `termo_menores_retorno`, e a tela abre `/assinar` **no próprio aparelho** (o acompanhante digita o CPF, anexa o documento — "Tirar foto" usa a câmera traseira —, lê, assina, selfie). A `/assinar` mostra "Voltar ao cartão do termo" no topo e na tela de sucesso; ao voltar, `GET entrada/api/retorno` devolve o código (e apaga o cookie) e o cartão reabre já **AUTORIZADO**.
   - Termo com acompanhante sem `can_collect_companion`: mostra `companion_block_reason`.
5. **Recusas**: `device_unpaired` (401) em qualquer rota → o servidor apaga o cookie do aparelho e a tela vai para o pareamento; `operator_required` (409) → tela do operador; `no_event` → "não há evento hoje". O resto mostra o `error`.
6. **Privacidade da fila**: nada dos cartões fica guardado além do estado de React da tela atual. "Voltar à busca" descarta cartão, lista e texto buscado; **2 minutos sem toque** num cartão fazem o mesmo.

## Mapeamento de recusas (`servidor.ts` → `normalizarRecusa`)

- Caminho do sócio: `400`/`401` sem `reason: unauthorized` → `401 login_required` (o JWT do sócio venceu).
- `401 device_unpaired` → passa (e apaga o cookie do aparelho).
- `reason: unauthorized`, `401` (fora dos casos acima) ou `403` **sem** `reason` → `502 unauthorized` com mensagem genérica e log para a TI (status e reason, nunca o token): token ausente/errado/sem escopo `termo-menores` ou IP fora da lista. `403` **com** `reason` (`forbidden`) passa como veio.
- `429` sem `reason` → `too_many_attempts`.
- `422` do Laravel → `error` = primeira mensagem de campo; `errors` segue junto; `reason` padrão `invalid`.
- Corpo não-JSON → `server_error`. Lara fora do ar → `503 unavailable`.

## Infraestrutura (TI)

- **`.env` do site** (produção e homologação): `LARA_MINOR_TERMS_API_TOKEN` = token de escopo `termo-menores` gerado em Administração › Integrações do Lara (um por instalação). As outras já existem (`INTERNAL_LARA_API_URL`, `LARA_SIGNATURE_API_TOKEN`).
- **No Lara**: `SIGNATURE_REMOTE_SITE_URL` = endereço público deste site (na homologação, com `/homolog`): é dele que saem o link fixo do evento e o QR de pareamento.
- **nginx**: o `X-Real-IP` da assinatura vale aqui também (limites por IP). Os anexos da `/assinar` continuam precisando do `client_max_body_size` de 11m (ver 15). Nenhuma rota nova recebe corpo grande.

## Testes

- `npm run test` — [tests/unit/termo-menores-rotas.test.ts](../../tests/unit/termo-menores-rotas.test.ts): token, IP/UA, `Session`, `X-Entry-Device`, segredos fora do corpo, cookies (path, Strict, validade), recusas, bytes sem cache, busca POST → GET `?q=`, `device_unpaired` apagando o cookie, e nenhum segredo/CPF/nome em log.
- `npm run test:e2e` — [tests/e2e/termo-menores.spec.ts](../../tests/e2e/termo-menores.spec.ts) contra a Lara falsa ([lara-falsa-termo.mjs](../../tests/e2e/lara-falsa-termo.mjs), no mesmo servidor da assinatura). O caminho do sócio monta o cookie do NextAuth com o `NEXTAUTH_SECRET` de teste do `playwright.config.ts` (lá também ficam tokens falsos, com prioridade sobre o `.env`). Cobre todos os cenários da lista do contrato, menos a leitura do QR pela câmera (o Chromium de teste mostra um padrão fixo, não um QR) — o texto lido segue pelo mesmo `buscar` do digitado, que é testado.

## Fica de fora / a testar em aparelho real

- Leitura do QR pela câmera num Android e num iPhone reais (jsQR no Safari).
- Zoom por pinça e deslizar nos anexos em aparelho real.
- A `/assinar` do acompanhante na entrada é a mesma da assinatura remota: se a Lara pedir foto e o aparelho não tiver câmera frontal, o fluxo trava na entrada (como na assinatura remota).
