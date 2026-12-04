Como o sócio reserva uma quadra esportiva no site: escolhe o esporte, a quadra e os horários, põe no carrinho e paga com cartão na eRede em até 10 minutos. Aqui estão o que ele vê em cada tela, as regras, as mensagens de erro e o que cada uma quer dizer, e o caminho técnico do pagamento.

## O caminho do sócio

1. **Home** (`/`, logado): "Olá, <nome>", busca e cartões dos esportes (só os grupos de categoria `esportiva` do Lara). Com espaços sociais ou torneios disponíveis, aparecem abas **Esportes | Espaços sociais | Torneios**.
2. **Esporte** (`/places/<esporte>-<id>`): faixa de datas e as quadras daquele esporte, cada uma com o selo "N disponíveis", "Esgotado" ou "Indisponível". A lista se atualiza sozinha a cada 30 s.
3. **Quadra** (`/place/<quadra>-<id>`): grade de horários. O sócio toca em horários **seguidos** e em **Adicionar ao carrinho**.
4. **Carrinho**: os horários ficam presos por **10 minutos**, com um relógio na tela. O carrinho aparece no ícone do topo, em `/profile?tab=schedules` e em `/checkout`.
5. **Pagamento** (`/checkout`): resumo, cartão de crédito ou débito, **Pagar**. O resultado aparece na mesma tela.
6. **Meus agendamentos** (`/profile?tab=schedules`): a finalizar (carrinho), confirmados e anteriores.

![Tela da quadra com a grade de horários](PRINT: /place de uma quadra com horários livres, ocupados e um selecionado, no celular)

## Regras

- Só sócio logado reserva. A rota exige sessão.
- Quem decide horários livres, preço, antecedência e limite é o **Lara**:
  - a faixa de datas vai até a antecedência máxima do esporte (`maximum_antecedence`);
  - o limite de horários por sócio vem do Lara (`limit.remaining`); com 0, todas as quadras ficam "Indisponível" para ele;
  - horários fora da regra da quadra (`excluded_by_rule`) aparecem como "Indisponível".
- Só se escolhem **horários seguidos**, até o limite.
- O carrinho **é** a lista de agendamentos pendentes do sócio no Lara (`status_id` 3). Não fica no aparelho: o sócio vê o mesmo carrinho no celular e no computador.
- **Prazo de 10 minutos** a partir do primeiro item. Vencido, o Lara libera os horários e o carrinho esvazia sozinho. No último minuto aparece um aviso.
- Antes de cobrar, o site confere de novo, no Lara, se cada horário ainda está livre.
- O valor é sempre recalculado no servidor (soma dos pendentes do sócio no Lara). O navegador não manda valor.
- Cancelar um agendamento **pago** é só com a secretaria, pelo WhatsApp (o link aparece em "Meus agendamentos").
- A secretaria pode dar baixa manual (dinheiro, Pix ao clube, maquininha) no Lara enquanto o sócio está no checkout. Nesse caso nada é cobrado no cartão.

> [!ATENCAO]
> **Problema conhecido**: a página da quadra mostra no título a data escolhida, mas a grade de horários é sempre a de **hoje**. O link "Reservar horário" da lista de quadras não leva a data, e a página não a repassa à grade. Na prática, o sócio que escolhe outro dia no seletor reserva horários de hoje. Até a correção, oriente o sócio a conferir a data de cada item no carrinho antes de pagar.

## Estados de cada horário

| O que aparece | Quer dizer |
|---|---|
| `R$ <preço>` | Livre para o sócio |
| **No Carrinho** | Este sócio já pôs no carrinho e ainda não pagou |
| **Confirmado** | Este sócio já pagou |
| **Ocupado** | Outro sócio reservou |
| **Indisponível** | Fora da regra da quadra, bloqueado pelo clube, ou o sócio atingiu o limite. Se houver motivo (`colided_description`), ele aparece ao tocar |

## Pagamento

Abas **Crédito** e **Débito**. O Pix está desligado na tela (o código existe, mas não confirma o pagamento).

| Tela de resultado | Quando aparece | O que fazer |
|---|---|---|
| **Pagamento aprovado**: "Pagamento confirmado. Sua quadra está reservada!" | eRede aprovou e o Lara confirmou | Nada. O sócio vai para "Meus agendamentos" |
| **Agendamento já confirmado**: "A secretaria já registrou o pagamento destes horários…" | A secretaria deu baixa manual antes ou durante o pagamento | Nada. Nada foi cobrado; se chegou a ser, o valor foi estornado |
| **Tempo excedido**: "O tempo limite da reserva expirou. Se o valor foi cobrado, ele será estornado automaticamente." | Depois de cobrar, o Lara recusou a confirmação (409): os 10 min venceram ou outro sócio pegou o horário. O site já estornou o cartão | Montar o carrinho de novo |
| **Horário indisponível**: "Infelizmente, outra pessoa reservou este horário…" | Só abre pelo endereço `/checkout?status=refunded_conflict`. O pagamento do site hoje não leva a esta tela (o conflito aparece como "Tempo excedido") | Escolher outro horário |
| **O pagamento não foi concluído**: "Não foi possível confirmar o pagamento. Verifique seus dados e tente novamente." | Cartão recusado, dados errados, eRede ou Lara fora do ar | Conferir o cartão e tentar de novo. Se repetir, ver [Solução de problemas](13-solucao-de-problemas.md#o-sócio-não-consegue-pagar) |

Outros avisos:

| Aviso | Quer dizer |
|---|---|
| "O horário <hh:mm> em <quadra> não está mais disponível." | Na revalidação antes de cobrar, outro sócio já tinha pegado o horário. Nada foi cobrado |
| "Sessão expirada ou dados incompletos. Por favor, faça login novamente." | A sessão do sócio venceu no checkout |
| "Sua sessão expirou. Por favor, faça login novamente." | O Lara respondeu 401/403 em alguma leitura |
| "Erro no Servidor (<número>)" | O Lara respondeu com erro 5xx |

## O caminho técnico do pagamento

1. O navegador revalida cada horário em `POST schedule/time-options`.
2. `POST /api/erede/payment_methods` (servidor do site): exige sessão, limite de 10 por minuto por IP, recalcula o valor em `GET schedule/member/{id}/`, cria a transação na eRede e guarda o valor em memória por 30 min. Se algum item já estiver pago, responde 409 `already_paid` sem ir à eRede.
3. `POST /api/success`: consulta a transação na eRede pelo `tid`, exige `returnCode` `00`, compara o valor cobrado com o esperado e chama `POST schedule/payment` no Lara.
4. Se o valor não bate, o Lara recusa (409, horário tomado) ou dá erro, o site **estorna** na eRede (`POST /transactions/{tid}/refunds`).

Linhas no log do servidor: `[payment_methods]` e `[success]`. Uma falha no estorno aparece como `ERRO FATAL` e precisa de ação manual na eRede.

> [!PERIGO]
> Se aparecer `ERRO FATAL` no log, o sócio pode ter sido cobrado sem ter a reserva. Anote o `tid`, confira a transação no portal da eRede e faça o estorno manual.

## Telas e arquivos (para a TI)

| Tela | Arquivo |
|---|---|
| Home | `app/page.tsx` |
| Esporte | `app/places/[placeName]/page.tsx` |
| Quadra e grade | `app/place/[placeName]/page.tsx`, `app/components/Schedules/schedule.tsx` |
| Carrinho e relógio | `context/CartContext.tsx`, `app/components/Schedules/clock.tsx` |
| Checkout | `app/checkout/page.tsx`, `app/components/Checkout/CheckoutPayment.tsx` |
| Servidor do pagamento | `pages/api/erede/payment_methods.ts`, `pages/api/success.ts`, `utils/lara.ts`, `utils/erede.ts` |

Rotas do Lara usadas: ver [Integração com o Lara](03-integracao-com-o-lara.md#quadras).
