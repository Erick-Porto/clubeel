O painel (`/painel`) mostra números para a gestão do clube: vendas de ingressos por evento e vendas das lojas do clube (MultiVendas). Quem entra é o sócio com perfil de administrador, definido no Lara. Hoje o painel existe **só na homologação**.

> [!ATENCAO]
> O painel está na branch `homolog` (commit `295f0e2`, 12/11/2026) e **não está no `master`**: em produção, `/painel` não existe. Mesmo quando for para o `master`, ele começa oculto do menu (`utils/modulos.ts`) até ser liberado.

## Quem acessa

- Usa o **mesmo login do sócio** (CPF + senha). Não existe login nem cadastro de administrador no site.
- O perfil (`usuario` ou `administrador`) é dado **no Lara**, em **Reservas › Contas do site**.
- O Lara confere o perfil **a cada página**. Um administrador rebaixado perde o acesso já na próxima página, sem precisar sair.
- O link **Painel** aparece no menu do usuário só para administradores. Quem virou administrador com a sessão já aberta precisa sair e entrar de novo para ver o link (a URL funciona do mesmo jeito).
- O painel mostra só números: nenhum dado de comprador.

## Painéis

### Ingressos (`/painel/ingressos`)

- Escolha do evento no topo (`?evento=<id>` no endereço, para compartilhar). Sem escolha, abre o evento padrão que o Lara indica.
- Cartões com os números do evento, na ordem e com os nomes que o Lara manda.
- Gráficos: vendas por dia (quantidade ou valor), por lote (sócio, não sócio, cortesias e capacidade), por canal e por forma de pagamento.
- **Atualizar** à mão. Não há atualização automática.

### Vendas (`/painel/vendas`)

- Filtro de período (Hoje, Ontem, 7 dias, Este mês, Personalizado até 366 dias) e de lojas. O filtro fica no endereço (`?de=&ate=&lojas=`).
- Cartões e gráficos: vendas por loja, por dia (períodos com mais de um dia), produtos mais vendidos, venda por hora, métodos de pagamento e vendedores.
- Com hoje no período, atualiza sozinho a cada 60 s, com a aba visível.
- O Lara guarda os números em cache: 60 s quando o período inclui hoje, 10 min no passado.

![Painel de vendas](PRINT: /painel/vendas na homologação com o filtro "7 dias" e os gráficos, no computador)

## Mensagens

| Na tela | Resposta do Lara | Quer dizer |
|---|---|---|
| Volta ao login | 400 ou 401 | Sessão do sócio vencida. O site encerra a sessão antes, para não entrar em laço |
| Você não tem acesso aos dashboards | 403 | O sócio não é administrador no Lara |
| Evento não encontrado | 404 | Evento removido ou `?evento=` inválido |
| Mensagem do Lara junto do filtro | 422 | Data inválida, fim antes do início, mais de 366 dias ou loja desconhecida. Os gráficos do filtro anterior continuam, esmaecidos |
| Muitas atualizações; tente em instantes | 429 | Mais de 120 chamadas por minuto por rota |
| Não conseguimos carregar o painel | outro (inclusive 503 "O MultiVendas não respondeu…") | Lara ou MultiVendas fora do ar |

## Para a TI

- Rotas do Lara (todas `GET`, só pelo servidor, com o token do site e o `Session`): `dashboard/access`, `dashboard/tickets/events`, `dashboard/tickets/events/{id}/summary`, `…/sales-by-day`, `…/by-lot`, `…/by-channel`, `…/by-method`, `dashboard/sales/stores` e `dashboard/sales?from&to&stores[]`.
- Essas rotas **não** estão na lista do proxy de propósito: o navegador nunca as chama.
- O site não guarda cache das respostas: um cache serviria a resposta de um administrador a outra pessoa sem o Lara conferir o perfil.
- Arquivos (na branch `homolog`): `app/painel/**`, `app/components/Painel/`, `services/dashboard-api.ts`, `utils/painel.ts`.

> [!NOTA]
> A confirmar: a data de entrada do painel no `master` e na produção.
