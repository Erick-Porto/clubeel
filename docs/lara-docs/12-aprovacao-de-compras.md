A área de aprovação de compras (`/aprovacao`) é onde a diretoria aprova ou reprova as ordens de compra do ERP Questor, pelo Lara. É isolada do resto do site: tem login e sessão próprios e não tem relação com o login de sócio.

## Como funciona

1. O diretor entra em `/aprovacao/login` com **matrícula e senha da aprovação** (não é o login de sócio).
2. Vê a **fila**: só as ordens em que ele tem decisão pendente, com fornecedor, valor, departamento, solicitante e desde quando estão no nível dele. Há busca na fila.
3. Abre a ordem: itens, centros de custo, andamento da aprovação (níveis, quem decidiu e quando).
4. **Aprovar** ou **Reprovar**, com observação opcional (até 1000 caracteres) e confirmação.

![Fila de aprovação](PRINT: /aprovacao com a fila de ordens e a busca, no computador)

## Regras

- Toda decisão é do Lara: se é a vez do diretor, se ele já decidiu, se a ordem ainda existe.
- Reprovar encerra o processo inteiro.
- A sessão fica num cookie seguro, válido até a expiração que o Lara informa (8 horas, se não informar).
- O botão **Sair** desloga na hora.
- Limite do Lara: 5 tentativas de login por minuto por matrícula.

## Resultado da decisão

| Mensagem | Quer dizer |
|---|---|
| "Sua aprovação foi registrada" | Ainda faltam outros diretores. A compra **ainda não** está liberada |
| "Ordem aprovada e autorizada no Questor" | Aprovação final, gravada no ERP |
| Aprovada, mas sem confirmação no Questor | Situação anômala: o Lara aprovou e não confirmou a gravação no ERP. **Procurar a TI** |
| "Ordem reprovada" | Processo encerrado |
| Valor desconhecido exibido como veio | Situação anômala: procurar a TI |

## Outras mensagens

| Na tela | Quer dizer |
|---|---|
| "Matrícula ou senha inválida." | Login recusado (a mensagem não diz qual dos dois, de propósito) |
| Volta ao login com aviso de sessão expirada | Token do diretor vencido |
| Ordem fora da fila | A ordem saiu da fila **deste** diretor (já decidida, ou mudou de nível) |
| Aviso temporário com Recarregar | O Lara está sem acesso ao Questor ou fora do ar (503) |
| Recusa com a mensagem do Lara | Recusa de regra (422): não é a vez, já decidiu ou a ordem mudou no ERP |
| "Configuração do servidor incompleta" | Falta `INTERNAL_LARA_API_URL` no `.env`. TI |

## Para a TI

- Telas: `app/aprovacao/**` (Server Components e Server Actions; nada é buscado pelo navegador). Cliente do Lara: `services/aprovacao-api.ts`.
- Rotas do Lara: `POST aprovacao/login` (`matricula`, `senha` em texto, sobre HTTPS; o Lara confere com bcrypt), `GET aprovacao/ordens`, `GET aprovacao/ordens/{cd}`, `POST aprovacao/ordens/{cd}/decidir`. Vão com `Authorization: Bearer <JWT do diretor>`, sem o token do site.
- Log do servidor: linhas `[aprovacao]` e `[aprovacao-api]` com método, caminho e status (nunca token, senha ou corpo).
- As mensagens de erro de configuração citam `LARA_API_URL`, mas a variável real é `INTERNAL_LARA_API_URL`.
