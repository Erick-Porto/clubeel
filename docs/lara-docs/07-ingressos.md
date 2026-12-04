Como funciona a venda de ingressos dos eventos do clube no site: a vitrine e a compra são abertas; o sócio compra para as pessoas do título dele pelo preço de sócio; o não sócio compra sem login e sem cadastro; o pagamento é por cartão; e o ingresso sai com QR Code, código e PDF. Os ingressos ficam no módulo **Eventos**, junto com os torneios.

## Telas

| Tela | Endereço | Quem |
|---|---|---|
| Vitrine | `/ingressos` | Qualquer pessoa |
| Evento | `/ingressos/<titulo>-<id>` | Qualquer pessoa |
| Compra | `/ingressos/<id>/comprar` | Sócio logado compra para o título; sem login (ou com `?modo=nao-socio`) compra como não sócio |
| Pedido do não sócio | `/ingressos/pedido/<id>` | Quem abriu pelo link do e-mail ou acabou de comprar neste aparelho |
| Meus ingressos | `/ingressos/meus` | Sócio logado: os pedidos dele. Sem login: o não sócio entra com CPF + e-mail + código |
| Pedido do sócio | `/ingressos/meus/<id>` | Sócio logado |
| Perdi o link | `/ingressos/perdi-o-link` | Não sócio: CPF + e-mail, e o Lara reenvia o link |

![Ingresso pago com QR Code](PRINT: pedido pago em /ingressos/meus/<id> mostrando o QR Code, o código grande e o botão Baixar PDF, no celular)

## Regras

Todas vêm do Lara.

- Cada evento tem **tipos** (Pista, Mesa…) vendidos em **lotes**, com preço de sócio e preço de não sócio. Lote "só sócio" não aparece para o não sócio. O lote vira sozinho (esgotou, passou a data, ou a organização virou no Lara). Quem já está com pedido aberto mantém o preço do lote em que entrou.
- Ingresso **nominal** (nome + CPF de quem entra). Um por CPF por evento. Em evento de vários dias, um por CPF **por dia** (ou por **sessão**, quando há vários horários na mesma data).
- **Diária** para de vender no fim do dia ou da sessão dela. **Passaporte** vale todos os dias.
- **Sócio** (titular ou dependente, logado): compra para as pessoas do título, pelo preço de sócio. Para alguém de fora do título, usa o atalho "Comprar para quem não é do seu título" (compra como não sócio).
- **Não sócio**: dados de quem compra e nome + CPF de cada ingresso, até o máximo por pedido. CPF de sócio é recusado: o sócio compra pelo login dele.
- O pedido **guarda os lugares por 10 minutos** (`hold_until`). Pagamento depois do prazo ainda pode ser aceito se sobrar lugar. Se não sobrar, o site estorna.
- **Cupom**: o desconto é do Lara. Cupom de 100% deixa o pedido já pago.
- **Lugar marcado** (mesa, bistrô, camarote): escolhido num mapa. **Não é entrada**: cada pessoa compra a própria entrada à parte. É sempre de um dia.
- **Mesa cativa**: guardada para uma matrícula até uma data. Só um sócio daquele título a vê livre no mapa. Para os outros, aparece como "Indisponível".
- Desistir pelo site só antes de pagar. Pedido pago: falar com a organização.
- E-mails (confirmação, cancelamento, link) são do Lara. O **check-in** é na portaria, pelo Lara.
- Pedido da secretaria (pago por fora ou cortesia) aparece em "Meus ingressos" como qualquer outro. Cortesia mostra "Cortesia" no lugar do valor.

## O não sócio e o link do pedido

- Ao comprar, o pedido fica ligado **àquele aparelho** por um cookie seguro (o navegador não vê o token).
- O Lara manda um e-mail com o link `/ingressos/pedido/<id>?token=…`. Abrindo o link, o site confere o token, grava o cookie e tira o token do endereço.
- Em outro aparelho, ou com o cookie apagado, o pedido aparece como "Pedido não encontrado" e a tela oferece **Perdi o link**.
- **Meus ingressos sem login**: CPF + e-mail → o Lara manda um **código de 6 dígitos** por e-mail → a pessoa vê todos os pedidos que **ela comprou**. O acesso vale 2 horas naquele aparelho. Quem só é titular de um ingresso comprado por outra pessoa não o encontra ali.
- A resposta ao CPF + e-mail é sempre a mesma, exista compra ou não. O site nunca diz "CPF não encontrado".

## Código do ingresso

O QR Code é o próprio código. Os códigos novos são as iniciais do evento + 5 números (exemplo fictício: `CT-48291`). Os antigos `ING-…` continuam valendo. Na portaria, a pessoa pode informar o código inteiro ou só os 5 números.

## Mensagens de recusa

| Título na tela | `reason` | Quer dizer |
|---|---|---|
| Este evento não está mais disponível | `event_not_found` | Evento encerrado, cancelado ou em rascunho (link antigo). A tela mostra "Ver eventos" |
| Vendas fechadas | `sales_closed` | Fora da janela de vendas |
| Esse tipo de ingresso não está mais à venda | `type_not_found` | Tipo removido |
| Esse ingresso esgotou | `sold_out` | Lote esgotado. "confira se há um próximo lote" |
| Evento esgotado | `capacity_full` | Lotação total do evento ou do dia |
| Este lote é só para sócios | `members_only` | O não sócio não compra este lote |
| Ingressos demais no pedido | `limit_per_order` | Passou do máximo por pedido |
| Essa pessoa já tem ingresso | `already_has_ticket` | CPF já tem ingresso neste evento, dia ou sessão |
| Confira os dados do ingresso | `invalid_holder` | Nome ou CPF inválido |
| Esse CPF é de sócio | `holder_is_member` | "O sócio compra o próprio ingresso entrando com o login de sócio." |
| Essa pessoa não é do seu título | `holder_not_in_title` | Quem não é do título compra como não sócio, ou pelo login dela se for sócia de outro título |
| Não encontramos seu cadastro de sócio | `member_not_found` | "Procure a secretaria do clube." |
| Pedido não encontrado | `order_not_found` | Sem o cookie do pedido neste aparelho. "Abra o link que enviamos por e-mail ou peça o link de novo." |
| Esse pedido mudou de situação | `invalid_status` | Já pago, expirado ou cancelado |
| Os ingressos esgotaram | `hold_expired` | "Os ingressos esgotaram enquanto o pagamento era feito. O valor foi estornado." |
| O valor do pedido mudou | `payment_mismatch` | Conferir o total e tentar de novo |
| Pedido já pago | `paid_contact_organizer`, `already_paid` | Para desistir de pedido pago, falar com a organização. No pagamento: já estava pago |
| Cupom inválido / Esse cupom não vale para este pedido / Cupom esgotado | `coupon_invalid`, `coupon_not_applicable`, `coupon_exhausted` | Problema com o cupom |
| Código incorreto | `access_code_invalid` | Código de 6 dígitos errado. A tela diz quantas tentativas restam |
| Este código não vale mais | `access_code_expired` | Pedir um novo código |
| Seu acesso venceu | `access_expired` | Passaram as 2 horas. Entrar de novo com CPF + e-mail |
| Escolha o lugar no mapa | `seat_required` | Tipo de lugar marcado sem lugar escolhido |
| Esse lugar não está mais disponível / Esse lugar não é vendido por esse tipo | `seat_not_found`, `seat_wrong_type` | O mapa mudou. Escolher outro |
| Esse lugar acabou de ser reservado | `seat_taken` | Outra pessoa pegou o lugar. O mapa reabre |
| Esse lugar está indisponível | `seat_captive` | Mesa cativa de outro título (o site não diz isso de propósito) |
| Mapa não encontrado | `map_not_found` | O mapa saiu de venda |
| Esta sessão já terminou | `session_closed` | A diária ou sessão parou de vender. O site tira esse ingresso do pedido |

## Pagamento

Mesmo pagamento das quadras ([Reservas de quadras](04-reservas-de-quadras.md#pagamento)), com o pedido no lugar dos horários:

- O **não sócio paga sem login**: o servidor exige o cookie do pedido no lugar da sessão. Limite de 10 pagamentos por minuto por IP.
- Antes de cobrar, o servidor lê o pedido no Lara: pago → `already_paid`; outra situação → `invalid_status`; não existe → `order_not_found`. Nada vai à eRede nesses casos.
- Depois da eRede aprovar, `POST tickets/(guest-)orders/{id}/payment`. Erro 5xx ou sem resposta: reenvia até 3 vezes e relê. Recusa (`hold_expired` e outras): **estorno**.

## Arquivos e rotas (para a TI)

- Telas: `app/ingressos/**`, componentes em `app/components/Ticket/`. Serviço: `services/ticket-api.ts`. Textos por `reason`: `utils/ticket.ts`. Rotas do não sócio: `pages/api/ingressos/**`, cookie em `utils/ticket-guest.ts`.
- Rotas do Lara: ver [Integração com o Lara](03-integracao-com-o-lara.md#ingressos).

> [!NOTA]
> A confirmar com o Lara: os limites por IP do Lara (pedido 10/min, cupom 20/min, link 5/min, título 30/min, mapa 120/min). Todas as chamadas chegam do mesmo IP (o servidor do site). Se o Lara contar só pelo IP da conexão, o limite vale para todo mundo somado. Com o mapa aberto relendo a cada 15 s, cerca de 30 pessoas ao mesmo tempo já esgotariam os 120/min.

> [!NOTA]
> A confirmar com o Lara: o site manda `payment_method` `"debit"` no cartão de débito, mas o contrato mostra só `"credit"`.
