# 12 — Pontos de atenção (bugs conhecidos, dívidas, armadilhas)

Levantamento feito na leitura do código (commit `5987f33`). Nada aqui foi corrigido. Antes de corrigir algo, confirme com o usuário se é desejado — alguns itens podem ser intencionais ou depender da Lara.

## Comportamentos intencionais que parecem bug (NÃO "consertar")

| Item | Por quê |
|---|---|
| `/replay` e `replay/places*` sem login | Decisão de negócio (galeria pública). |
| `/` fora do matcher do middleware | Sem sessão a raiz é a página de boas-vindas (Entrar, RePET, Eventos); a home do sócio só carrega dados com sessão. |
| Replay usa `skipAuthCheck` | Um 401 não pode deslogar visitante; em "Meus vídeos" vira estado de tela. |
| `TokenValidator` desligado em `/aprovacao` | Sessões independentes. |
| `decidir` sem `revalidatePath` | Revalidar trocaria a tela de resultado por "fora da fila" (ver [09](09-aprovacao-compras.md)). |
| Login da aprovação manda senha em texto puro | A Lara faz bcrypt; o login de sócio é que usa SHA-256 no cliente. |
| `Sair` da aprovação é form POST, não `<Link>` | Prefetch de `<Link>` deslogaria sem clique. |
| Rota de mídia do replay sem sessão | Não amplia acesso que a galeria pública já concede; caminho travado em `storage/replay/videos/`. |
| Imports relativos em vez de `@/` | Alias quebrava no ambiente do usuário. |
| `comBase(...)` em `fetch`, `src`, `callbackUrl`, cookie | A homologação roda sob `/homolog`; caminho absoluto sem `comBase` cai na produção (ver [01](01-infraestrutura-config.md#homologação-homolog)). |
| Cookies do NextAuth com nome `*.homolog` | Só na homologação; evita colisão com a produção no mesmo domínio. |
| Ingressos se chama "Eventos", mas a URL é `/ingressos` (e torneios seguem em `/torneios`) | Intencional (2026-11-04): o link do e-mail da Lara ao não sócio é `/ingressos/pedido/{id}?token=…`; mudar a URL quebraria os links já enviados. Só nomes e navegação mudaram. Ver [17](17-ingressos.md). |
| Espaços sociais fora do menu em produção, mas acessível por URL | Liberação parcial de 2026-10-29 (Eventos — ingressos e torneios — saiu da lista em 2026-11-04): só as entradas somem (`utils/modulos.ts`); bloquear as rotas foi descartado pelo clube. Ver [01](01-infraestrutura-config.md#módulos-não-liberados-em-produção). |
| Ingressos: mesmo CPF em duas sessões da mesma data passa no checkout | Intencional (2026-11-23): o "um por CPF" vale por sessão (cada sessão é um item de `days`). O site só barra o mesmo `day_id`; a Lara decide o resto. Ver [17](17-ingressos.md#sessões-vários-horários-no-mesmo-dia). |
| Ingressos: o código do ingresso não é validado (nada de `^ING-`) | Os códigos novos são iniciais do evento + 5 números (`CT-48291`) e os antigos `ING-…` continuam valendo: o site mostra o que vier. |
| Luz: reler a disponibilidade após cada POST | O estado "aceso" só pode vir da Lara (multi-dispositivo, outros sócios). |
| Torneios: lista, detalhe e chaveamento fora do matcher | Decisão de negócio (públicos); a Lara só devolve o que está publicado. |
| `TokenValidator` desligado em `/torneios/equipe` e `/torneios/<id>/equipe` | A tela usa o código de lançamento; um login de sócio vencido no mesmo celular não pode tirá-la do ar. |
| Torneios: 403 não desloga | É o `not_captain` da Lara (recusa de regra); só 401 sem `reason` leva ao login. |
| Assinatura remota sem `NextAuthProvider`/`CartProvider` | Área isolada: não pode ler a sessão de sócio (`casca-do-site.tsx`). |
| Assinatura: último item do `X-Forwarded-For`, não o primeiro | O primeiro é escrito pelo navegador e pode ser forjado; o IP vai para evidência jurídica. |
| Assinatura: `--pad`/`--pad-ink` não trocam no tema escuro | O traço da assinatura vira imagem dentro do PDF branco. |

## Bugs prováveis

1. **Avatar do perfil nunca carrega** — [banner.tsx](../../app/components/Profile/banner.tsx) faz `fetch` no navegador usando `process.env.INTERNAL_LARA_API_URL`/`INTERNAL_LARA_API_TOKEN` (undefined no cliente). Sempre cai em "Foto de perfil não encontrada." Correção: expor a imagem via servidor (proxy/rota dedicada), nunca o token.
2. **Grade de horários ignora a data escolhida** — `/place/[slug]` exibe a data de `?date=` no título, mas não passa `dateProp` ao `<Schedule>`, que usa sempre **hoje**. Além disso `/places/[slug]` não inclui `?date=` no link para a quadra. Resultado: o sócio escolhe uma data no seletor e reserva horários de hoje.
3. **`cartTotal` em `Schedule` acumula** — a cada `fetchData` soma de novo `cart[].price` sem zerar (total do rodapé mobile cresce indefinidamente).
4. **Home quebra se `places/group` falhar** — após o toast de erro continua em `Object.values(response.data)` com `data` nulo (exceção capturada, mas toast duplicado).
5. **`/places/[slug]`** acessa `apiData.limit.limit` sem checar resposta não-ok (cai no `catch`).
6. **Pix incompleto** — a aba está comentada; se reativada, o fluxo gera QR mas nunca confirma o pagamento na Lara (não chama `/api/success`).
7. **CPF do titular** é coletado no formulário do cartão e não é usado.
8. `checkoutContent.tsx` tem `console.log(cart)`/`console.log(oldestItem)` de debug.
9. `PasswordForm` envia `PUT change-password {cpf, new_password}` sem `title`/`birth_date`, e `change-password` é **público** no proxy. Se a Lara não exigir prova de identidade adicional nesse caso, qualquer pessoa com um CPF poderia trocar a senha. Verificar o contrato na Lara.
10. Mensagens da aprovação citam `LARA_API_URL`, mas a variável real é `INTERNAL_LARA_API_URL` (fila e action de login).
11. `/cart` está no matcher do middleware, mas a página não existe.
12. `useEffect` de `places/[slug]` que define `dateDifference` roda só na montagem (`[]`) enquanto `useIsMobile` começa `false` → no mobile pode usar 20 dias em vez de 8 no primeiro render.
13. **Escopo do token `site` (17/11/2026) não inclui `webhooks/whatsapp` nem `image/{id}`** — o webhook ([10](10-webhook-whatsapp.md)) repassa à Lara com o `INTERNAL_LARA_API_TOKEN`; com o token novo a Lara deve responder 403 `Este token não tem acesso a esta API` (o site loga e responde 503 à Poli). Confirmar com a TI se o escopo `site` cobre o webhook ou se ele precisa de outro token. O avatar já não funcionava (item 1).

## Espaços sociais — pontos a confirmar com a Lara

- **Carrinho de quadras × reserva social**: o `CartContext` trata como carrinho todo agendamento do sócio com `status_id === 3` em `schedule/member/{id}`. Se o `schedule` de uma reserva social aparecer ali com status 3, ele entraria no carrinho/checkout de quadras. Confirmar o status que a Lara usa para o agendamento da reserva social (ou se ela o exclui dessa listagem).
- **Editar convidados exige redigitar CPFs**: a Lara devolve CPFs mascarados e o `PUT .../guests` substitui a lista inteira com `{name, cpf}`. Para não obrigar o sócio a redigitar, a Lara precisaria aceitar manter um convidado pelo `id`.
- `DELETE social/bookings/{id}` é enviado sem corpo (sem motivo da desistência).
- **"Já pago" sem código**: o 409 de `schedule/payment` para baixa manual não traz `reason`. O servidor decide relendo o estado (`schedulesArePaid` / `socialBookingIsPaid`), só quando o status é 409. Se a Lara passar a mandar um código, trocar a releitura por ele.
- **Forma de pagamento das quadras**: `schedule/member/{id}` não traz `payment_method`; se algum dia o site exibir, os da secretaria começam com `manual_` (ver [05](05-checkout-pagamento.md)).

## Torneios — pontos a confirmar com a Lara

- **Limite de 10 tentativas/min do `staff/check`**: se for por IP, vale para a equipe inteira somada (todas as chamadas saem do servidor Next).
- **Vaga conferida antes de cobrar** (`computeTournamentCharge`): pedido explícito do contrato. A Lara confere de novo no `tournaments/payment`; recusa ali → estorno.
- **Reenvio do `tid` em 5xx** (`success.ts`): depende de a Lara manter o `tournaments/payment` idempotente por `tid` + inscrições.
- Cor do módulo `torneios` é proposta do site (ver [14](14-identidade-visual.md)).

## Fuso horário (cuidado)

- `CartContext.normalizeToBrasilia` assume que `start_schedule`/`end_schedule` vêm em **UTC sem fuso** e subtrai 3 h fixas.
- `Clock.parseSafeDate` assume `created_at` sem fuso como **-03:00**.
- `LatestAppointments` usa `new Date(start_schedule)` (fuso do aparelho).
- Luz e Aprovação formatam explicitamente em `America/Sao_Paulo`; `dt_cadastro` do ERP é "hora de parede" e não passa por `Date`.
- Espaços sociais: `date` é dia (AAAA-MM-DD) e é formatado em UTC para não "voltar um dia"; prazos (`payment_due_at`, `guests_editable_until`) em `America/Sao_Paulo`.
Se a Lara mudar o formato de datas, revise todos esses pontos juntos.

## Dívidas técnicas / riscos operacionais

- **Estado em memória** (rate limit, `pending-payments`) → só funciona com 1 processo. Escalar = Redis.
- **`accessToken` da Lara exposto ao navegador** via sessão NextAuth (`/api/auth/session`). A área de aprovação foi desenhada justamente para não repetir isso.
- **Testes automatizados só na assinatura remota** (`npm run test`, `npm run test:e2e`); no resto, validação = `tsc --noEmit`, `lint`, `build`.

## Assinatura remota — pendências e cuidados

- **IP de quem assina (PENDENTE, TI)**: `ipDeQuemAssina` usa `X-Real-IP` e, na falta dele, o **último** item do `X-Forwarded-For`. Confirmar a configuração do nginx (produção e homologação) e se há outro proxy na frente. Ver [15](15-assinatura-remota.md#ip-de-quem-assina--pendente-ti).
- **nginx `client_max_body_size`**: precisa ser liberado (11m) só em `/assinar/api/anexos`, senão anexos acima de 1 MB param no nginx com 413.
- **Não pôr `/assinar` no matcher do middleware** nem linkar para a área em parte nenhuma do site.
- O `pdfjs-dist` usa o build `legacy` (polyfills para celulares antigos) e o worker empacotado pelo Next; ao atualizar a versão, testar a leitura num celular real.
- **Lógica de extração de arrays duplicada** (CartContext, `utils/lara.ts`, `replay-api.ts`) porque a Lara não é consistente no envelope das respostas.
- **Hold de 10 min** está hardcoded no `Clock`; tem de bater com a Lara.
- Várias páginas antigas disparam `toast.error("Sessão inválida...")` quando `status` ainda não é `authenticated` em algum render — pode gerar toasts espúrios.
- **Homologação usa a Lara de produção**: o que se testa lá é real (reserva, luz, aprovação no Questor). A eRede vem desligada por padrão pelo `site.sh homolog instalar`; se as credenciais forem preenchidas, a cobrança também é real.
- **Não rode o `deploy/site.sh` com `sudo` de dentro da pasta do site**: use a cópia do servidor que só o root altera (ver 01).
- `deploy/site.sh` faz `git reset --hard` + `git clean -df`: arquivo não versionado fora do `.gitignore` não vai para a versão nova (o `.env` está protegido pelo ignore). Na produção ele ainda fica na pasta da versão anterior, até o deploy seguinte.

## Termo de Menores — cuidados

- **Busca da entrada vai no corpo (POST)**, não na URL, embora a Lara receba `GET ?q=`: o texto pode ser nome ou CPF, e URL vai para o log do nginx e o histórico. Não "simplificar" para GET.
- **`sign_token` não chega ao navegador**: o servidor grava o cookie da `/assinar` e a tela só abre `/assinar`. Não trocar por um redirect para `/assinar/{token}` feito no cliente.
- **`entrada` e `api` não podem ser códigos de evento** (segmentos fixos vencem `[codigo]`).
- **409 do declarado é ambíguo** (código vencido × menor já autorizado): a tela mostra o `error` da Lara e oferece pedir outro código; não tente adivinhar pelo texto.
- **Leitor de QR**: jsQR como reserva do `BarcodeDetector` (o Safari não tem). Testar em aparelho real antes do primeiro evento.

## Documentos desatualizados no repositório

- `README.md`: cita **Mercado Pago** (substituído pela eRede), 7 rotas, mapa interativo e polling de 30 s na grade (o polling de 30 s é na lista de quadras; a página da quadra recarrega a cada 150 s).
- `RELATORIO-CORRECOES.md`: cita `src/pages/...` e `src/utils/...` (hoje `pages/` e `utils/` na raiz) e "Next fixado em 15.2.0" (hoje 16.5.3). O conteúdo de segurança continua válido.
- `j3.txt` (cookie jar do curl) e `transferRules.ts` (vazio) são lixo versionado.

## Proxy: `schedule(/.*)?` é amplo

A regex `/^schedule(\/.*)?$/` libera ao navegador **qualquer** caminho sob `schedule/`, inclusive `schedule/payment` (que só deveria ser chamado pelo servidor em `success.ts`). A proteção depende de a Lara recusar pagamento sem transação válida. Candidato a fechar a regex (não alterado). Os endpoints `social/*` foram liberados um a um.

## Pendências herdadas do relatório de segurança

- Rotacionar segredos (`NEXTAUTH_SECRET`, token Lara, credenciais eRede) — operacional, fora do código.
- Remover CPF/telefone do JWT (A3) — não aplicado porque o perfil lê esses campos da sessão.
