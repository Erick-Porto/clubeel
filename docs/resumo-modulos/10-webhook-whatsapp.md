# 10 — Webhooks de WhatsApp (Poli Digital → Lara · Meta → HAL)

## Poli Digital → Lara

Arquivo único: [pages/api/whatsapp/webhook.ts](../../pages/api/whatsapp/webhook.ts) → `POST /api/whatsapp/webhook`.

Toda mensagem recebida no WhatsApp do clube é enviada pela ferramenta **Poli Digital** para esta rota, que valida a origem e repassa o JSON para a Lara em `POST webhooks/whatsapp` (via `API_CONSUME` no servidor, com o Bearer da aplicação). Não há UI.

### Pipeline

1. Só `POST` (senão 405).
2. `WHATSAPP_WEBHOOK_VERIFY_TOKEN` não configurado → **503**.
3. Rate limit 60/min por IP → 429.
4. Header `x-webhook-verify-token` comparado com o token configurado (SHA-256 dos dois + `timingSafeEqual`) → inválido **401**. Esta é a validação **obrigatória**.
5. Corpo lido **bruto** (`bodyParser: false`), máx. 1 MB (413).
6. Assinatura `x-webhook-signature: t=<ts>,v1=<hex>` — **só exigida se `WHATSAPP_WEBHOOK_SIGNING_SECRET` estiver definido**. HMAC-SHA256 de `"<ts>.<corpo bruto>"`, tolerância de 5 min. O algoritmo segue a convenção Stripe e **não está confirmado** com a Poli: mantenha o segredo vazio até confirmar, para não bloquear webhooks legítimos.
7. JSON válido e objeto (não array) → senão 400.
8. `assertNoInjection(payload)` → 400 em violação.
9. Loga `x-webhook-event`, `x-webhook-delivery-id`, `x-webhook-attempt`.
10. Repassa para a Lara; falha → **502**; sucesso → `200 {received: true}`.

Não logue o corpo das mensagens (dados pessoais).

---

## Webhook da Meta (WhatsApp Cloud API) → HAL

Arquivo único: [pages/api/whatsapp/meta.ts](../../pages/api/whatsapp/meta.ts) → `GET|POST /api/whatsapp/meta`. **Outra rota, outro fluxo**: o webhook da Poli acima segue em uso e não foi tocado.

O **HAL** (plataforma interna de atendimento por WhatsApp, Django, na VM iaserver `192.168.10.18`, nginx na porta 80) não é exposto à internet, e a Meta só entrega webhook em HTTPS público. Esta rota é a ponte: **repasse transparente**, sem validar nada.

```
Meta ── HTTPS ──> espacos.clubedosfuncionarios.com.br/api/whatsapp/meta   (esta rota, DMZ)
                    └── HTTP ──> http://192.168.10.18/whatsapp/webhook/    (HAL — COM barra final)
```

URL cadastrada na Meta: `https://espacos.clubedosfuncionarios.com.br/api/whatsapp/meta` — **sem barra final** (com barra o Next responde 308 antes da rota e a Meta não segue redirecionamento).

### Regras

- **Quem valida é o HAL**: assinatura `X-Hub-Signature-256` (HMAC do corpo cru) e verify token do GET de verificação. O app secret e o verify token **nunca** ficam na DMZ. Não acrescente validação aqui.
- Corpo lido **cru** (`bodyParser: false`) e reenviado byte a byte — nunca parsear/reserializar o JSON (quebra a assinatura). Máx. 1 MB → 413.
- Destino **fixo** pelo `.env`; o caminho do cliente nunca é repassado (sub-caminhos dão 404 do próprio site). GET repassa a query string crua, sem reordenar; POST não repassa query.
- Cabeçalhos para o HAL: só `Content-Type`, `X-Hub-Signature-256`, `User-Agent` e `Host` (= `HAL_WEBHOOK_HOST`). Cookies e `Authorization` não seguem.
- Resposta: **status e corpo do HAL como vieram** (no GET, o `hub.challenge` em texto puro). `Cache-Control: no-store`.
- Falha de rede, timeout (10 s, sem retentativa) ou resposta 3xx do HAL → **502**; destino não configurado → **503**. Nunca 200 por conta própria: a Meta reenvia e o HAL é idempotente pelo id da mensagem.
- Só GET e POST (HEAD, PUT, DELETE… → 405). Rate limit 300/min por IP (429), em memória.
- Usa `node:http` e não `fetch`: controle do `Host` e nenhum redirecionamento seguido.
- Log por requisição: `[whatsapp/meta] id=<uuid> metodo status ms bytes hal=<status do HAL>`. **Nunca** corpo, telefone ou query string (carrega o verify token).

### Variáveis (`.env`, servidor)

| Variável | Valor |
|---|---|
| `HAL_WEBHOOK_UPSTREAM` | `http://192.168.10.18/whatsapp/webhook/` (com barra final; o Django exige). Sem ela a rota responde 503. |
| `HAL_WEBHOOK_HOST` | Host enviado ao HAL. Hoje `192.168.10.18`; trocar por `hal.clubedosfuncionarios.com.br` quando liberado no HAL. Vazio = host do upstream. |

Lidas a cada requisição: mudar o `.env` exige só reiniciar o serviço. Desligar a rota sem deploy: apagar `HAL_WEBHOOK_UPSTREAM` e reiniciar (passa a responder 503).

### Infraestrutura

- A VM da DMZ precisa alcançar `192.168.10.18:80` (TCP). Se o firewall bloquear, a regra é: origem = VM da DMZ, destino = `192.168.10.18`, TCP 80 — nada além disso.
- A saída (HAL → `graph.facebook.com`) **não** passa pela DMZ.
- O domínio não passa por Cloudflare (DNS público na Arbain, IP próprio).
