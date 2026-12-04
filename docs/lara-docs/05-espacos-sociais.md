Como o sócio reserva churrasqueiras, salões e áreas de festa pelo site: escolhe o espaço e a data (ou a data e depois o espaço), envia uma pré-reserva, a secretaria entra em contato e aprova, e o sócio paga pelo site até o prazo. Aqui estão as telas, as regras, as mensagens e o que cada uma quer dizer.

> [!NOTA]
> Em produção o módulo ainda está oculto do menu (`utils/modulos.ts`): as páginas abrem por URL, mas não há link no site. Na homologação aparece. O caminho "Escolher pela data" (`/espacos-sociais/por-data`) está no código local e **ainda não foi para o `master`**.

## Como funciona

1. **Pré-reserva**: o sócio escolhe o espaço e o dia, informa horário de início (só nos espaços com duração fixa), tipo de evento, número de pessoas, convidados extras, bebidas e mesas e cadeiras adicionais, e envia. A data fica presa para ele.
2. **Contato**: a secretaria tem **2 dias úteis** para falar com o sócio, faz o contrato fora do sistema e aprova (com desconto, se houver) ou recusa no Lara.
3. **Pagamento**: aprovada, a reserva mostra o valor final e o **prazo para pagar**. O sócio paga pelo site com cartão, ou na secretaria (baixa manual).
4. **Confirmada**: paga dentro do prazo. Se o prazo vence sem pagamento, a reserva expira.

Situações (`stage`): `requested` (pré-reserva enviada), `awaiting_payment` (aprovada, aguardando pagamento), `confirmed` (paga), `refused` (recusada pela secretaria), `cancelled` (cancelada) e `expired` (prazo de pagamento vencido). O nome que aparece no selo é o `stage_label` que o Lara manda.

> [!NOTA]
> Uma reserva feita no balcão (`origin: "secretaria"`) pode já começar em `awaiting_payment` ou `confirmed`, sem passar por `requested`.

## Telas

| Tela | Endereço | O que o sócio vê |
|---|---|---|
| Vitrine | `/espacos-sociais` | Grupos e espaços com foto, diária, capacidade, convidados incluídos, mesas e cadeiras incluídas, regras do grupo |
| Pela data | `/espacos-sociais/por-data` | Calendário com "N livres" por dia; ao escolher o dia, a lista de espaços, com **Reservar** nos livres |
| Espaço | `/espacos-sociais/<grupo>-<id>/<espaco>-<id>` | Galeria de fotos, ficha, limites, calendário do mês e formulário de pré-reserva |
| Minhas reservas | `/espacos-sociais/reservas` | Todas as reservas, inclusive as feitas pela secretaria (selo "Feita pela secretaria") |
| Detalhe | `/espacos-sociais/reservas/<id>` | Situação, horário, mesas e cadeiras, valores, pagamento, convidados, editar, pagar, desistir |

![Formulário de pré-reserva de um espaço social](PRINT: página de um espaço com o calendário e o formulário de pré-reserva aberto, mostrando o resumo estimado)

No perfil, uma faixa avisa "Você tem uma reserva aguardando pagamento até …" para cada reserva que pode ser paga. É assim que o sócio descobre a reserva aprovada no balcão.

## Regras

Todas vêm do Lara. O site só mostra.

- **Unidade é o dia.** Alguns espaços têm duração fixa: o sócio informa o horário de início, dentro da faixa do espaço, e o Lara calcula o fim (pode passar da meia-noite).
- **Convidados não sócios**: o espaço inclui um número no preço e vende até um máximo de extras. A lista nominal (nome + CPF) vai até esse total. Sócios não entram na lista.
- **Mesas e cadeiras**: cada espaço inclui uma quantidade; o sócio contrata mais pelo catálogo.
- **Botões** aparecem pelo que o Lara permite em cada reserva (editar, pagar, editar convidados, desistir), nunca deduzidos da situação.
- **Editar a pré-reserva**: só enquanto a secretaria não fechou o contrato. Data e espaço não mudam: para isso o sócio desiste e faz outra.
- **Desistir pelo site**: só antes de pagar. Cancelar reserva paga é com a secretaria (estorno decidido por ela).
- **Antes de abrir o pagamento**, o site relê a reserva: se a secretaria deu baixa, o botão Pagar some e nada é cobrado.
- Os valores do resumo do formulário são **estimativas**. O valor que vale é o total da reserva no Lara.

## Mensagens de recusa

Quando o Lara recusa uma ação, a tela mostra um título (pelo `reason`) e o texto do Lara, e relê os dados.

| Título na tela | `reason` | Quer dizer |
|---|---|---|
| Este espaço não está disponível para reserva | `place_not_social` | O espaço saiu da lista de espaços sociais ou foi desativado |
| Essa data acabou de ser ocupada | `date_unavailable` | Outro sócio reservou no meio do caminho. "Escolha outra data no calendário." |
| O clube bloqueou essa data | `date_blocked` | Data bloqueada pela secretaria |
| Essa data está fora do período de reserva | `out_of_window` | Antes ou depois da antecedência permitida |
| Você atingiu o limite de reservas deste grupo | `limit_reached` | Já tem o máximo de reservas abertas no grupo. "Quando uma das suas reservas terminar, você poderá reservar de novo." |
| Passou do limite de pessoas ou convidados | `over_capacity` | Pessoas acima da capacidade ou extras acima do permitido |
| Um dos itens saiu do catálogo | `beverage_unavailable` | Bebida ou mobiliário removido. O site relê o catálogo |
| Quantidade acima do permitido para um item | `item_limit` | Passou do máximo daquele item |
| Confira o horário de início | `invalid_time` | Horário fora da faixa do espaço |
| Confira a lista de convidados | `invalid_guest` | Nome ou CPF inválido numa linha (a tela destaca a linha) |
| A lista de convidados já está fechada | `guests_locked` | Passou do prazo. "Para alterar a lista agora, fale com a secretaria." |
| Essa ação não cabe mais nesta reserva | `invalid_stage` | A reserva mudou de situação |
| A pré-reserva não aceita mais alterações | `contract_closed` | A secretaria já fechou o contrato |
| Não foi possível pagar esta reserva agora | `payment_mismatch` | O prazo ou o valor mudou. A tela atualiza; o sócio confere e tenta de novo |
| Esta reserva já está paga | `already_paid` | A secretaria deu baixa. Nada foi cobrado de novo (ou foi estornado) |
| Reserva não encontrada | `not_owner` | A reserva foi removida ou é de outro sócio |

## Pagamento

Mesmo pagamento das quadras ([Reservas de quadras](04-reservas-de-quadras.md#pagamento)), com estas diferenças:

- Não há prazo de 10 minutos: o prazo é o `payment_due_at` da reserva.
- O servidor lê `GET social/bookings/{id}` com o `Session` do sócio e só cobra se a reserva estiver em "Aguardando pagamento" e o Lara permitir. Valor = total da reserva.
- Se o Lara recusar a confirmação, o site estorna e mostra a recusa pelo `reason`.

## Fotos

As fotos da galeria são arquivos do Lara (`images/galeria/...`). O navegador não alcança o Lara, então elas passam pela rota do site `/espacos-sociais/fotos/<caminho>`, que exige login de sócio. A equipe monta a galeria no painel do Lara; o site não aceita upload. Ver [Integração com o Lara](03-integracao-com-o-lara.md#imagens-e-vídeos).

## Arquivos e rotas (para a TI)

- Telas: `app/espacos-sociais/**`. Serviço: `services/social-api.ts`. Textos por `reason`: `utils/social.ts`. Fotos: `app/espacos-sociais/fotos/[...path]/route.ts`.
- Rotas do Lara: ver [Integração com o Lara](03-integracao-com-o-lara.md#espaços-sociais).

> [!NOTA]
> A confirmar com o Lara: se o agendamento de uma reserva social pode aparecer com `status_id` 3 na lista de agendamentos do sócio. Se aparecer, ele entraria no carrinho de quadras.
