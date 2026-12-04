Todas as chamadas que o site do clube faz ao Lara: por onde passam (proxy, rotas próprias ou páginas de servidor), quais tokens e headers levam, cada rota `/api/...` com o que manda e o que recebe, como o site trata cada erro e o que a tela mostra, como as imagens e os vídeos chegam ao navegador e o que depende de cache ou de nova tentativa.

## Princípio

O navegador do sócio **não alcança o Lara**, que fica na rede interna. Toda chamada sai do servidor do site, em `INTERNAL_LARA_API_URL/api/<rota>`. Há quatro caminhos:

| Caminho | Quem usa | Token |
|---|---|---|
| Proxy `/api/backend/<rota>` (`pages/api/backend/[...path].ts`) | Telas do sócio, do não sócio e da equipe do torneio | `INTERNAL_LARA_API_TOKEN` + `Session` do sócio, quando houver |
| Rotas próprias em `pages/api/*` | Login, pagamento, ingressos do não sócio, webhook | `INTERNAL_LARA_API_TOKEN` |
| Rotas da assinatura `/assinar/api/*` | Quem assina pelo link | `LARA_SIGNATURE_API_TOKEN` |
| Páginas de servidor (Server Components / Server Actions) | Aprovação de compras, painel | JWT do diretor (aprovação) ou `INTERNAL_LARA_API_TOKEN` + `Session` (painel) |

## Tokens e headers

### Token do site (`INTERNAL_LARA_API_TOKEN`)

- **Um por instalação** (produção e homologação têm tokens diferentes), gerado no Lara em **Administração › Integrações** com escopo `site` e validade. Em uso desde 17/11/2026. Começa com `lara_`.
- Vai no header `Authorization: Bearer <token>` em toda chamada do proxy e das rotas próprias.
- Fica na variável `INTERNAL_LARA_API_TOKEN` do `.env` do servidor. O valor fica no cofre de senhas da TI.
- Alcança: `login`, `register`, `check-member`, `change-password`, `send-email`, `verify-token`, `member/*`, `places*`, `place/*`, `schedule*`, `social/*`, `social-showcase*`, `tournaments*`, `tickets*`, `lighting/*`, `dashboard/*`, `replay/places*`, `replay/my-videos`.

> [!ATENCAO]
> O site ainda chama duas rotas que ficam **fora** desse escopo: `webhooks/whatsapp` (webhook) e `image/{id}` (foto do perfil, que já não funcionava). A confirmar com a TI se o escopo `site` cobre o webhook ou se ele precisa de outro token.

### Token da assinatura remota (`LARA_SIGNATURE_API_TOKEN`)

- Token **separado**, também um por instalação, gerado em **Administração › Integrações** com escopo `assinatura-remota`. Em uso desde 18/11/2026.
- Vai em `Authorization: Bearer <token>` só nas chamadas `assinatura/remota/*`.
- O token `site` recebe 403 na assinatura, e o token da assinatura recebe 403 no resto. Não troque um pelo outro.
- No Lara também precisam estar configurados `SIGNATURE_REMOTE_SITE_URL` (endereço público do site; na homologação com `/homolog`) e `SIGNATURE_REMOTE_ALLOWED_IPS` (IP deste servidor).

### Outros headers

| Header | Quando vai | De onde vem |
|---|---|---|
| `Session` | Rotas de sócio (e públicas, quando há sessão) | Token do sócio devolvido pelo `login` do Lara, guardado no cookie de sessão do NextAuth |
| `Tournament-Code` | `tournaments/{id}/staff/*` | Código de lançamento digitado pela equipe (só se casar com `^[A-Za-z0-9 -]{1,20}$`). Nessas rotas o `Session` **não** vai |
| `Ticket-Order-Token` | `tickets/guest-orders/{id}` e pagamento/PDF do não sócio | Cookie httpOnly `ingresso_pedido_<id>`. Nessas rotas o `Session` **não** vai |
| `Ticket-Access-Token` | `tickets/guest-access/orders` | Cookie httpOnly `ingresso_acesso` |
| `X-Signer-Ip`, `X-Signer-User-Agent` | Toda chamada da assinatura | IP (`X-Real-IP` ou último item do `X-Forwarded-For`) e navegador de quem assina |
| `X-Signature-Session` | Chamadas da assinatura com sessão aberta | Cookie httpOnly `assinatura_sessao` |

## Proxy `/api/backend`

Cada chamada do navegador para `/api/backend/<rota>` passa por estes passos:

| Passo | Se falhar |
|---|---|
| 1. Caminho sem `.`, `..`, `/` ou `\` dentro de um segmento | 400 `Path inválido.` |
| 2. Rota na lista de rotas públicas ou autenticadas | 403 `Endpoint não permitido.` |
| 3. Limite por IP em algumas rotas de ingressos (60 s) | 429 `Muitas tentativas. Tente novamente em instantes.` |
| 4. Rota autenticada exige sessão de sócio | 401 `Não autorizado.` |
| 5. Corpo e query sem tentativa de injeção | 400 `Entrada invalida.` |
| 6. Repasse ao Lara com `Authorization`, `Session` e os headers da tabela acima | — |
| 7. Lara recusou o token do site | 503 `Não foi possível falar com o servidor. Tente de novo em instantes.` (`reason: unavailable`) |
| 8. Lara fora do ar ou sem rede | 502 `Proxy Connection Failed` |

Rota nova do Lara que o navegador precise chamar **tem de entrar na lista** do proxy, no código. Fora dela, o proxy responde 403.

### Recusa do token do site

Quando o Lara recusa o `INTERNAL_LARA_API_TOKEN`, o site não repassa o 401/403 ao navegador (o sócio seria deslogado com "sessão expirada"). Ele grava no log do servidor e responde 503 com a mensagem genérica.

| Resposta do Lara | O que significa | O que fazer |
|---|---|---|
| 401 `Invalid API Token` | Token errado, ausente, ou o antigo depois de desligado | Conferir a variável no `.env` |
| 401 `Token revogado, vencido ou de integração desativada` | Venceu ou foi revogado | Gerar outro no Lara e trocar no `.env` |
| 403 `Este token não tem acesso a esta API` | Token sem o escopo `site` (de outro sistema) | Conferir se é o token certo |

Linha no log:

```plaintext
[proxy] A Lara recusou INTERNAL_LARA_API_TOKEN em <rota>: 401 "Token revogado, vencido ou de integração desativada" (token vencido ou revogado — a TI precisa gerar outro)
```

### Limites no próprio site

O site também limita por IP de quem chama, em memória, numa janela de 60 s: login 8, cadastro 5, pagamento 10, webhook 60, pedido de ingresso sem login 10, abrir pedido pelo link 20, `coupon-check` 20, `resend-link` 5, `guest-access/code` 5, `my-title` 30, mapa de lugares 120. Passou do limite: 429 com `Retry-After`.

## Rotas do Lara chamadas pelo site

As rotas abaixo são relativas a `/api`. "Proxy" = chamada pelo navegador via `/api/backend`. "Servidor" = só o servidor do site chama.

### Conta do sócio

| Método e rota | Via | Para que serve | Manda | Recebe |
|---|---|---|---|---|
| `POST login` | Servidor (NextAuth) e proxy (confirmar senha no perfil) | Entrar | `login` (CPF só dígitos), `password` (SHA-256 da senha, calculado no navegador) | `user` (id, nome, CPF, matrícula, telefone, e-mail; `site_role` na homologação), `token` |
| `POST register` | Proxy | Primeiro acesso | `title` (matrícula), `cpf`, `birthDate`, `password` (SHA-256) | Conta criada |
| `POST check-member` | Proxy | Esqueci a senha, passo 1 | `cpf`, `title`, `birth_date` | Confirmação |
| `PUT change-password` | Proxy | Esqueci a senha (passo 2) e troca no perfil | `cpf`, `new_password` (SHA-256); na recuperação também `title` e `birth_date` | Confirmação |
| `GET verify-token` | Proxy | Confere a cada 5 min se a sessão do sócio vale | — | 200 ou 401 |
| `PUT member/update` | Proxy | Alterar e-mail e telefone | `cpf`, `email`, `telephone` | Confirmação |

### Quadras

| Método e rota | Via | Para que serve | Manda | Recebe |
|---|---|---|---|---|
| `GET places/group` | Proxy | Esportes da home | — | Grupos (`name`, `category`, imagens) |
| `POST places/` | Proxy | Quadras de um esporte numa data | `group_id`, `member_id`, `date` | `places` (com `available_slots`), `group` (antecedência), `limit` |
| `GET place/{id}` | Proxy | Dados da quadra | — | `name`, `price`, `image`, `schedule_rules` |
| `POST schedule/time-options` | Proxy | Grade de horários; revalidação antes de pagar | `date`, `place_id`, `member_id` | `options` (cada horário com `colides`, `colided_member`, `excluded_by_rule`), `limit.remaining` |
| `POST schedule` | Proxy | Põe horários no carrinho (pendente, `status_id` 3) | `member_id`, `place_id`, `selected_slots`, `price`, `status_id`, `date` | Agendamento criado |
| `GET schedule/member/{id}/` | Proxy e servidor | Carrinho, histórico e recálculo do valor | — | Agendamentos do sócio |
| `DELETE schedule/delete-pending` | Proxy | Tirar do carrinho | `id` | Confirmação |
| `POST schedule/payment` | Servidor (`/api/success`) | Confirma o pagamento das quadras ou da reserva social | `schedule_ids`, `status_id: 1`, `payment_integration_id` (tid), `payment_method`, `paid_amount`, `paid_at`, `metadata` (final do cartão, autorização, NSU, bandeira, referência) | 200, ou 409 (horário tomado ou já pago) |

### Espaços sociais

Todas pelo proxy, autenticadas. Nenhuma recebe id ou CPF do sócio: o dono é o `Session`.

| Método e rota | Para que serve |
|---|---|
| `GET social/groups`, `GET social/groups/{id}/places` | Vitrine |
| `GET social/availability?place_id=&month=` | Calendário de um espaço |
| `GET social/calendar?month=[&place_group_id=]` | Livres por dia (caminho "pela data") |
| `GET social/availability/day?date=[&place_group_id=]` | Espaços de um dia |
| `GET social/beverages`, `GET social/furniture` | Catálogos de bebidas e de mesas e cadeiras |
| `GET social/limits?place_group_id=` | Limite de reservas do sócio no grupo |
| `POST social/bookings` | Pré-reserva (`place_id`, `date`, horário, evento, extras, `items`, convidados) |
| `GET social/bookings`, `GET social/bookings/{id}` | Minhas reservas e detalhe |
| `PUT social/bookings/{id}` | Editar a pré-reserva |
| `PUT social/bookings/{id}/guests` | Trocar a lista de convidados (inteira) |
| `DELETE social/bookings/{id}` | Desistir antes de pagar |

O servidor também lê `GET social/bookings/{id}` para calcular o valor a cobrar e para conferir se já foi pago. Detalhes e recusas em [Espaços sociais](05-espacos-sociais.md).

### Torneios

| Método e rota | Via |
|---|---|
| `GET tournaments`, `GET tournaments/{id}`, `GET tournaments/{id}/categories/{c}/bracket` | Proxy, público |
| `POST tournaments/{id}/staff/check`, `GET tournaments/{id}/staff/matches`, `PUT tournaments/{id}/staff/matches/{m}/result` | Proxy, público + `Tournament-Code` |
| `GET tournaments/{id}/eligibility`, `POST tournaments/{id}/registrations` | Proxy, sócio |
| `GET tournaments/my-registrations`, `DELETE tournaments/registrations/{id}` | Proxy, sócio |
| `GET tournaments/my-teams`, `POST tournaments/categories/{c}/teams`, `GET tournaments/member-lookup`, `POST tournaments/teams/{t}/invites`, `DELETE tournaments/invites/{i}` | Proxy, sócio |
| `GET tournaments/my-invites`, `POST tournaments/invites/{i}/accept`, `POST tournaments/invites/{i}/decline` | Proxy, sócio |
| `POST tournaments/payment` | Só servidor (`/api/success`): `registration_ids`, `payment_method`, `paid_amount`, `payment_integration_id`, `paid_at` |

Detalhes em [Torneios](06-torneios.md).

### Ingressos

| Método e rota | Via |
|---|---|
| `GET tickets/events`, `GET tickets/events/{id}` | Proxy, público |
| `POST tickets/events/{id}/coupon-check` | Proxy, público |
| `GET tickets/events/{id}/maps/{mapId}?day_id=` | Proxy, público (mapa de lugares) |
| `GET tickets/events/{id}/maps/{mapId}/member?day_id=` | Proxy, sócio (mapa com a mesa cativa do sócio) |
| `POST tickets/guest-orders/resend-link`, `POST tickets/guest-access/code` | Proxy, público |
| `GET` / `DELETE tickets/guest-orders/{id}` | Proxy, público + `Ticket-Order-Token` |
| `GET tickets/my-title?event_id=`, `POST tickets/events/{id}/orders`, `GET tickets/my-orders`, `GET` / `DELETE tickets/orders/{id}` | Proxy, sócio |
| `POST tickets/events/{id}/guest-orders` | Servidor (`/api/ingressos/pedidos`): cria o pedido do não sócio e guarda o `access_token` em cookie |
| `POST tickets/guest-access/verify`, `GET tickets/guest-access/orders` | Servidor (`/api/ingressos/acesso/*`) |
| `GET tickets/orders/{id}/pdf`, `GET tickets/guest-orders/{id}/pdf` | Servidor (`/api/ingressos/pedidos/{id}/pdf`) |
| `POST tickets/orders/{id}/payment`, `POST tickets/guest-orders/{id}/payment` | Só servidor (`/api/success`) |

Detalhes em [Ingressos](07-ingressos.md).

### Replay e luz da quadra

| Método e rota | Via |
|---|---|
| `GET replay/places`, `GET replay/places/{id}/videos?date=&page=` | Proxy, público |
| `GET replay/my-videos` | Proxy, sócio |
| `GET`/`HEAD /storage/replay/videos/<ano>/<mês>/<arquivo>` (fora de `/api`) | Servidor (`/api/replay/media/...`), repassando `Range` |
| `GET lighting/availability`, `GET lighting/groups`, `GET lighting/groups/{id}/places` | Proxy, sócio |
| `POST lighting/places/{id}/activate` (`minutes`), `POST lighting/release` | Proxy, sócio |

Detalhes em [Replay e luz da quadra](11-replay-e-luz-da-quadra.md).

### Assinatura remota

Todas as rotas do Lara em `assinatura/remota/*`, chamadas só pelas rotas `/assinar/api/*` do site, uma por rota, fora do proxy.

| Rota do site | Método | Rota do Lara |
|---|---|---|
| `/assinar/api/link` | POST | `POST assinatura/remota/link` |
| `/assinar/api/abrir` | POST | `POST assinatura/remota/abrir` |
| `/assinar/api/sessao` | GET | `GET assinatura/remota/sessao` |
| `/assinar/api/identidade` | POST | `POST assinatura/remota/identidade` |
| `/assinar/api/respostas` | POST | `POST assinatura/remota/respostas` |
| `/assinar/api/anexos` | GET, POST | `GET`/`POST assinatura/remota/anexos` |
| `/assinar/api/anexos/{id}` | DELETE | `DELETE assinatura/remota/anexos/{id}` |
| `/assinar/api/pdf` | GET | `GET assinatura/remota/pdf` |
| `/assinar/api/visualizado` | POST | `POST assinatura/remota/visualizado` |
| `/assinar/api/assinar` | POST | `POST assinatura/remota/assinar` |
| `/assinar/api/recusar` | POST | `POST assinatura/remota/recusar` |
| `/assinar/api/encerrar` | POST | `POST assinatura/remota/encerrar` |

Detalhes em [Assinatura remota](08-assinatura-remota.md).

### Aprovação de compras

`POST aprovacao/login`, `GET aprovacao/ordens`, `GET aprovacao/ordens/{cd}`, `POST aprovacao/ordens/{cd}/decidir`. Chamadas por páginas de servidor, com `Authorization: Bearer <JWT do diretor>` e **sem** o token do site. Detalhes em [Aprovação de compras](12-aprovacao-de-compras.md).

### Painel (só na homologação)

`GET dashboard/access`, `GET dashboard/tickets/events`, `GET dashboard/tickets/events/{id}/summary|sales-by-day|by-lot|by-channel|by-method`, `GET dashboard/sales/stores`, `GET dashboard/sales?from&to&stores[]`. Chamadas só pelo servidor, com o token do site e o `Session`. Ficam fora da lista do proxy de propósito. Detalhes em [Dashboards](09-dashboards.md).

### Webhook do WhatsApp

A Poli Digital manda cada mensagem do WhatsApp do clube para `POST /api/whatsapp/webhook` no site. O site confere o header `x-webhook-verify-token` (comparado com `WHATSAPP_WEBHOOK_VERIFY_TOKEN`), a assinatura `x-webhook-signature` (só se `WHATSAPP_WEBHOOK_SIGNING_SECRET` estiver definido) e repassa o JSON a `POST webhooks/whatsapp` no Lara.

| Resposta do site | Quando |
|---|---|
| 200 `{received: true}` | Repassado ao Lara |
| 401 | Token da Poli errado |
| 413 | Corpo acima de 1 MB |
| 429 | Mais de 60 chamadas por minuto do mesmo IP |
| 502 | O Lara não aceitou ou não respondeu |
| 503 | `WHATSAPP_WEBHOOK_VERIFY_TOKEN` não configurado, ou o Lara recusou o token do site |

## Como o site trata as respostas

### Telas antigas (quadras, perfil, login)

Usam o cliente `API_CONSUME`:

| Resposta | O que a tela mostra |
|---|---|
| 401 ou 403 | Aviso "Sua sessão expirou. Por favor, faça login novamente." e volta ao login |
| 500 ou mais | Aviso "Erro no Servidor (<status>)" |
| Sem rede | "Falha de conexão com a API." (tratado como 503) |

### Módulos novos (espaços sociais, torneios, ingressos, luz, replay)

Cada resposta de erro vira um tipo (`rule`, `validation`, `throttled`, `unauthorized`, `network`, `server`) mais o `reason` e a mensagem do Lara. A tela:

- mostra a **mensagem do Lara como veio**, com um título escolhido pelo `reason`;
- relê os dados (evento, reserva, inscrição) depois de qualquer recusa;
- só leva ao login num 401 **sem** `reason` (sessão vencida). Um 403 de regra (como `not_captain`) não desloga.

As listas de `reason` e o que cada um quer dizer estão nas documentações de cada fluxo.

## Imagens e vídeos

O navegador do sócio não alcança o Lara. Por isso:

| O quê | Rota do site | O que faz |
|---|---|---|
| Fotos da galeria dos espaços sociais | `/espacos-sociais/fotos/<caminho>` | Busca `INTERNAL_LARA_API_URL/<caminho>` e devolve no domínio do site. Só aceita `images/...` com `.jpg`, `.jpeg`, `.png` ou `.webp`, sem `..`. Exige login de sócio. Cache `private, max-age=31536000, immutable` |
| Capa de um espaço social | mesma rota | Se a capa é do Lara, passa pela rota; se é de outro site (imgur, postimg), vai como veio |
| Vídeos do replay | `/api/replay/media/<ano>/<mês>/<arquivo>` | Busca `/storage/replay/videos/...` no Lara repassando `Range` (o vídeo avança sem baixar tudo). Pública, como a galeria. `?download=1` baixa o arquivo. Cache `private, max-age=300` |
| Imagens de quadras, eventos e torneios | direto (`<img>`) | Usam a URL que o Lara manda. Os hosts aceitos estão em `next.config.ts` (`remotePatterns`), entre eles `lara.clubedosfuncionarios.com.br` e o endereço interno `http://192.168.100.48:8000` |
| Foto do perfil do sócio | — | Não funciona hoje: a tela tenta buscar `image/{id}` direto do navegador, sem token. Mostra as iniciais |

> [!NOTA]
> A confirmar: imagens de quadras, eventos e torneios que o Lara manda com o endereço interno não abrem fora da rede do clube, porque o `<img>` é carregado pelo navegador. Se aparecer imagem quebrada só fora do clube, verifique a URL que o Lara devolve.

Respostas da rota de fotos: 400 `Foto inválida.` (caminho recusado), 404 `Foto inexistente.`, 502 `Não foi possível alcançar a foto.` ou `Não foi possível carregar a foto.` (Lara fora ou resposta que não é imagem). Rota de vídeo: 404 `Vídeo expirado ou inexistente`, 502 sem rede.

## Cache, novas tentativas e estado em memória

- **Sem cache das respostas do Lara.** Toda leitura usa `cache: 'no-store'`. As exceções são as fotos (cache longo no navegador, porque o nome do arquivo não muda) e os vídeos (5 min).
- **Valor de cobrança.** Antes de cobrar, o servidor lê o Lara e calcula o valor (quadras, reserva social, inscrições, pedido). Guarda o valor em memória por 30 min, até a confirmação. Se o serviço reiniciar no meio, a confirmação recalcula pelo Lara.
- **Confirmação de pagamento.** O servidor confere a transação na eRede pelo `tid`, nunca pelo que o navegador mandou. Se o Lara recusar (horário tomado, vaga acabou, ingresso esgotou), o site **estorna** na eRede.
- **Nova tentativa.** Em torneios e ingressos, se o Lara responder 5xx ou não responder na confirmação do pagamento, o site reenvia o **mesmo `tid`** até 3 vezes (o Lara devolve o mesmo pagamento) e depois relê. Se estiver pago, é sucesso, sem estorno. Nas quadras e espaços sociais não há nova tentativa: erro do Lara gera estorno.
- **Releitura automática.** Lista de quadras a cada 30 s, página da quadra a cada 150 s, luz da quadra a cada 45 s, chaveamento a cada 60 s (torneio em andamento), sessão da assinatura a cada 15 s, mapa de lugares a cada `refresh_after` segundos. Tudo só com a aba visível.
- **Sem fila offline.** Se o Lara não responde, a tela mostra o erro e o sócio tenta de novo. Nada fica guardado para enviar depois.
- **Estado em memória.** O limite por IP e o cache de pagamentos são por processo. O site roda com **um processo só**. Duas instâncias da produção quebrariam os dois.
