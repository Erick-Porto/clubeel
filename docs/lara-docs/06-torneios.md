Como funcionam os torneios no site: a lista, o detalhe e o chaveamento são abertos a qualquer visitante; o sócio logado se inscreve por categoria e paga com cartão; o capitão monta o time e convida; e a equipe do clube lança os resultados com um código, sem login. Os torneios ficam dentro do módulo **Eventos**, junto com os ingressos.

## Telas

| Tela | Endereço | Quem | O que mostra |
|---|---|---|---|
| Lista | `/torneios` | Qualquer pessoa | Cartões com modalidade, datas e selo "Inscrições abertas", "Em andamento" ou "Encerrado". Busca e filtro por modalidade |
| Detalhe | `/torneios/<titulo>-<id>` | Qualquer pessoa; inscrição só logado | Descrição, regulamento, categorias com preço, vagas, formação do time, times inscritos e link do chaveamento |
| Chaveamento | `/torneios/<id>/chaveamento/<categoria>-<id>` | Qualquer pessoa | Grupos (tabela e jogos) e mata-mata por rodada. O time do sócio logado fica destacado. Relê a cada 60 s com o torneio em andamento |
| Minhas inscrições | `/torneios/inscricoes` | Sócio | Convites recebidos, inscrições por torneio, Pagar, Desistir, Criar time |
| Time | `/torneios/times/<id>` | Sócio | Membros e quem pagou; o capitão convida e retira convites |
| Área da equipe | `/torneios/equipe` → `/torneios/<id>/equipe` | Equipe com o código | Jogos de cada categoria, **Lançar** e **Corrigir** resultado |

No perfil, uma faixa avisa convites de time recebidos e inscrições aguardando pagamento.

![Chaveamento de uma categoria](PRINT: /torneios/<id>/chaveamento/<categoria> com fase de grupos e mata-mata, no computador)

## Regras

Todas vêm do Lara.

- Só **sócios** (titular e dependentes) logados se inscrevem. A inscrição é **individual**: a pessoa marca uma ou mais categorias e paga a parte dela. Categoria gratuita já nasce paga.
- **Elegibilidade** (sexo e idade completa no 1º dia do torneio, pelo cadastro do clube) é conferida pelo Lara. Categoria não elegível aparece desabilitada com o motivo.
- A inscrição nasce **aguardando pagamento** e **não segura vaga**: a vaga é de quem paga primeiro.
- Inscrever e pagar só dentro do período de inscrição.
- Desistir pelo site só antes de pagar. Inscrição paga: falar com a organização.
- **Times**: formados pela organização, por sorteio ou pelo capitão (conforme a categoria). Na formação pelo capitão, ele cria o time e convida por matrícula ou CPF. O time fica completo quando todos pagaram.
- O **chaveamento** só aparece depois que a organização divulga.
- Resultado lançado pela organização no Lara **prevalece** e trava o jogo para a equipe do site (selo "Lançado pela organização").
- E-mails (inscrição, pagamento, convite, cancelamento) são enviados pelo Lara.

## Área da equipe

- A equipe entra em `/torneios/equipe` (botão **Área da equipe** na lista), escolhe o torneio e informa o **código de lançamento** (formato `ABCD-EFGH`) e o próprio nome.
- O código e o nome ficam só na aba do navegador (somem ao fechar).
- Não usa login de sócio: um sócio logado no mesmo celular não interfere.
- Só torneios publicados e em andamento aceitam resultado. Encerrado não.

## Mensagens de recusa

| Título na tela | `reason` | Quer dizer |
|---|---|---|
| Torneio não encontrado | `tournament_not_found` | Torneio removido ou não publicado |
| As inscrições deste torneio estão fechadas | `registration_closed` | Fora do período de inscrição |
| Não encontramos seu cadastro de sócio | `member_not_found` | Cadastro incompleto no clube. "Procure a secretaria do clube." |
| Categoria não encontrada | `category_not_found` | Categoria removida |
| Você não pode entrar nesta categoria | `ineligible` | Sexo ou idade fora da categoria |
| Você já está inscrito nesta categoria | `already_registered` | Inscrição repetida |
| As vagas desta categoria acabaram | `category_full` | "A vaga é de quem paga primeiro. Atualizamos as vagas." Se aconteceu depois da cobrança, o valor foi estornado |
| Essa inscrição mudou de situação | `invalid_status` | Já paga, cancelada ou alterada pela organização |
| Inscrição não encontrada | `not_owner` | É de outra pessoa ou foi removida |
| O valor das inscrições mudou | `payment_mismatch` | O total mudou. Conferir e tentar de novo |
| Inscrição já paga | `paid_contact_organizer`, `already_paid` | Para desistir de inscrição paga, falar com a organização. No pagamento: a secretaria já deu baixa |
| Nesta categoria os times são montados pela organização | `wrong_formation` | O sócio tentou criar time numa categoria sem capitão |
| Time não encontrado | `team_not_found` | Time removido |
| Só o capitão pode fazer isso | `not_captain` | Convidar ou retirar convite é do capitão |
| O time já está completo | `team_full` | Membros + convites já somam o tamanho do time |
| Essa pessoa já está num time da categoria | `already_in_team` | Convite para quem já tem time |
| Inscreva-se na categoria antes de criar o time | `not_registered` | Criar time exige inscrição na categoria |
| Convite não encontrado | `invite_not_found` | Retirado ou já respondido |
| O chaveamento ainda não foi divulgado | `bracket_not_published` | A organização ainda não publicou |

Na área da equipe: código errado (`invalid_code`) volta para a tela do código; placar inválido (`invalid_score`) mostra a mensagem do Lara; torneio encerrado (`results_closed`) não aceita lançamento.

## Pagamento

Mesmo pagamento das quadras ([Reservas de quadras](04-reservas-de-quadras.md#pagamento)), com inscrições no lugar dos horários:

1. Antes de cobrar, o servidor lê as inscrições do sócio e **relê o torneio**: recusa sem cobrar se as inscrições fecharam (`registration_closed`) ou se a categoria lotou (`category_full`).
2. Depois da eRede aprovar, chama `POST tournaments/payment`. Se o Lara der erro 5xx ou não responder, o site reenvia o mesmo pagamento até 3 vezes e depois relê. Se estiver pago, é sucesso.
3. Se o Lara recusar (vaga acabou no meio), o site **estorna** e mostra a recusa.

## Arquivos e rotas (para a TI)

- Telas: `app/torneios/**`, componentes em `app/components/Tournament/`. Serviço: `services/tournament-api.ts`. Textos por `reason`: `utils/tournament.ts`.
- Rotas do Lara: ver [Integração com o Lara](03-integracao-com-o-lara.md#torneios).

> [!NOTA]
> A confirmar com o Lara: o limite de 10 tentativas por minuto do `staff/check`. Se for por IP, vale para a equipe inteira somada, porque todas as chamadas saem do servidor do site.
