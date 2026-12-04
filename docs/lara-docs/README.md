# Documentação do site do clube para o Lara Docs

Esta pasta tem uma documentação por arquivo para publicar no **Lara › Docs**. O Docs não tem API de escrita: a TI cria cada uma em **Docs › Nova documentação › aba Markdown › Abrir arquivo .md**, preenche o formulário com a linha da tabela abaixo e publica.

Estado descrito: branch `master`, commit `1cf1df9` (23/11/2026), mais as alterações locais de espaços sociais ("escolher pela data"); o painel (`09`) vem da branch `homolog` (commit `295f0e2`). Levantamento feito em 01/12/2026.

## Documentações

| Arquivo | Título | Resumo (1 frase, até 300 caracteres) | Quem lê | Tags |
|---|---|---|---|---|
| `01-visao-geral.md` | Site do clube — visão geral | O que o site do clube faz, para quem (sócio, não sócio, equipe, diretoria, administrador), as áreas e endereços, as tecnologias e como o site, o Lara e a eRede se ligam. | TI | site do clube, next.js, arquitetura |
| `02-instalacao-e-deploy.md` | Site do clube — instalação e deploy | Como rodar o site no computador, as variáveis de ambiente (só os nomes), o build, onde está hospedado e como publicar ou voltar uma versão em produção e na homologação. | TI | site do clube, deploy, servidor, nginx |
| `03-integracao-com-o-lara.md` | Site do clube — integração com o Lara | Todas as rotas do Lara que o site chama, os tokens por instalação (escopos site e assinatura-remota), o proxy, o tratamento de erros, o proxy de imagens e vídeos e o que depende de cache ou nova tentativa. | TI | site do clube, integração, api, tokens |
| `04-reservas-de-quadras.md` | Site do clube — reservas de quadras | Como o sócio reserva quadra pelo site: telas, regras do carrinho de 10 minutos, pagamento na eRede, mensagens de resultado e o caminho técnico com estorno automático. | TI | site do clube, reservas, quadras, pagamento |
| `05-espacos-sociais.md` | Site do clube — espaços sociais | Pré-reserva de churrasqueiras e salões pelo site: análise da secretaria, prazo e pagamento, regras de convidados e mobiliário, e o significado de cada mensagem de recusa. | TI | site do clube, espaços sociais, reservas |
| `06-torneios.md` | Site do clube — torneios | Lista, inscrição por categoria, pagamento, times e convites, chaveamento público e área da equipe com código de lançamento, com as mensagens de recusa e o que cada uma quer dizer. | TI | site do clube, torneios, eventos |
| `07-ingressos.md` | Site do clube — ingressos | Venda de ingressos para sócio e não sócio: lotes, vários dias e sessões, cupom, lugar marcado e mesa cativa, link do pedido e "Meus ingressos" por código, pagamento e mensagens de recusa. | TI | site do clube, ingressos, eventos |
| `08-assinatura-remota.md` | Site do clube — assinatura remota | Como a pessoa assina um documento pelo link enviado pelo atendimento: etapas, regras, mensagens finais e o que fazer em cada uma, câmera no WhatsApp e a configuração de token e nginx. | TI | site do clube, assinatura remota, documentos |
| `09-dashboards.md` | Site do clube — dashboards (painel) | Painel de vendas de ingressos e das lojas do clube para administradores, hoje só na homologação: quem acessa, os painéis, as mensagens e as rotas do Lara. | TI | site do clube, dashboards, painel |
| `10-login-e-conta-do-socio.md` | Site do clube — login e conta do sócio | Entrada do sócio, primeiro acesso com matrícula, recuperação de senha, perfil e sessão, com as mensagens de cada passo e o que acontece por trás. | TI | site do clube, login, sócio |
| `11-replay-e-luz-da-quadra.md` | Site do clube — replay e luz da quadra | O replay de lances gravados nas quadras (galeria pública e meus vídeos, 7 dias) e o acionamento da luz da quadra pelo celular no uso livre, com regras e recusas. | TI | site do clube, replay, luz da quadra |
| `12-aprovacao-de-compras.md` | Site do clube — aprovação de compras | Área da diretoria para aprovar ou reprovar ordens de compra do Questor pelo Lara: login próprio, fila, resultado da decisão e mensagens de erro. | TI | site do clube, aprovação de compras, questor |
| `13-solucao-de-problemas.md` | Site do clube — solução de problemas | Sintomas comuns (pagamento, login, calendário vazio, imagem, assinatura, ingressos, webhook, site fora do ar), como diagnosticar pelos logs e quem acionar. | TI | site do clube, suporte, logs |
| `14-atendimento-ao-socio.md` | Site do clube — como orientar o sócio | Passo a passo para quem atende o sócio e o público: entrar, reservar quadra e espaço social, torneios, ingressos, replay, luz e assinatura pelo link, com o que responder em cada mensagem. | Atendimento, Secretaria | site do clube, atendimento, passo a passo |

> [!NOTA]
> Os arquivos `04` a `12` não têm IP interno, porta nem nome de servidor. Se a TI quiser, pode abrir a leitura deles também para Atendimento e Secretaria. O `02`, o `03` e o `13` ficam só com a TI.

## Ordem de leitura (conjunto "Site do clube")

1. `01-visao-geral.md`
2. `02-instalacao-e-deploy.md`
3. `03-integracao-com-o-lara.md`
4. `10-login-e-conta-do-socio.md`
5. `04-reservas-de-quadras.md`
6. `05-espacos-sociais.md`
7. `06-torneios.md`
8. `07-ingressos.md`
9. `11-replay-e-luz-da-quadra.md`
10. `08-assinatura-remota.md`
11. `12-aprovacao-de-compras.md`
12. `09-dashboards.md`
13. `13-solucao-de-problemas.md`
14. `14-atendimento-ao-socio.md`

## Links entre documentações

Troque cada link abaixo pelo botão **Link** do editor do Lara, apontando para a documentação (e a seção) correspondente.

| No arquivo | Link para |
|---|---|
| `01` | `09-dashboards.md` |
| `02` | `03-integracao-com-o-lara.md#cache-novas-tentativas-e-estado-em-memória`, `13-solucao-de-problemas.md` |
| `03` | `05-espacos-sociais.md`, `06-torneios.md`, `07-ingressos.md`, `08-assinatura-remota.md`, `09-dashboards.md`, `11-replay-e-luz-da-quadra.md`, `12-aprovacao-de-compras.md` |
| `04` | `03-integracao-com-o-lara.md#quadras`, `13-solucao-de-problemas.md#o-sócio-não-consegue-pagar` |
| `05` | `03-integracao-com-o-lara.md#espaços-sociais`, `03-integracao-com-o-lara.md#imagens-e-vídeos`, `04-reservas-de-quadras.md#pagamento` |
| `06` | `03-integracao-com-o-lara.md#torneios`, `04-reservas-de-quadras.md#pagamento` |
| `07` | `03-integracao-com-o-lara.md#ingressos`, `04-reservas-de-quadras.md#pagamento` |
| `08` | `02-instalacao-e-deploy.md#o-que-o-nginx-precisa-ter`, `03-integracao-com-o-lara.md#assinatura-remota` |
| `10` | `03-integracao-com-o-lara.md#conta-do-sócio` |
| `11` | `03-integracao-com-o-lara.md#replay-e-luz-da-quadra` |
| `13` | `02-instalacao-e-deploy.md#o-que-o-nginx-precisa-ter`, `02-instalacao-e-deploy.md#voltar-uma-versão`, `03-integracao-com-o-lara.md#token-do-site-internal_lara_api_token`, `04-reservas-de-quadras.md#pagamento`, `04-reservas-de-quadras.md#regras`, `07-ingressos.md#arquivos-e-rotas-para-a-ti` |

O `14` (atendimento) não tem links para as documentações técnicas, porque quem o lê não tem acesso a elas.

## Prints pendentes

Tire com uma **conta de teste**, sem CPF, nome ou dado de sócio real, e sem QR Code de ingresso válido. Suba pelo botão **Imagem** do editor no lugar da linha `![…](PRINT: …)`.

| Arquivo | O que mostrar |
|---|---|
| `04-reservas-de-quadras.md` | `/place` de uma quadra com horários livres, ocupados e um selecionado, no celular |
| `05-espacos-sociais.md` | Página de um espaço com o calendário e o formulário de pré-reserva aberto, mostrando o resumo estimado (homologação) |
| `06-torneios.md` | Chaveamento de uma categoria com fase de grupos e mata-mata, no computador |
| `07-ingressos.md` | Pedido pago em "Meus ingressos" com o QR Code, o código grande e o botão Baixar PDF, no celular (QR de pedido de teste) |
| `08-assinatura-remota.md` | `/assinar` na etapa de leitura, com o bloco "1 de 2 já assinaram" acima do PDF, no celular (documento de teste) |
| `09-dashboards.md` | `/painel/vendas` na homologação com o filtro "7 dias" e os gráficos, no computador |
| `11-replay-e-luz-da-quadra.md` | `/replay/<quadra>` com a grade de vídeos e o filtro de data, no celular |
| `11-replay-e-luz-da-quadra.md` | `/luz` com uma quadra acesa, mostrando o contador, Prolongar e Devolver, no celular |
| `12-aprovacao-de-compras.md` | `/aprovacao` com a fila de ordens e a busca, no computador (sem valores ou fornecedores reais, se possível) |

## Itens "A confirmar"

| Arquivo | O que confirmar |
|---|---|
| `01`, `05` | O caminho "Escolher pela data" dos espaços sociais está só no código local, ainda não no `master` |
| `02` | Versão do Node.js no servidor; o `.env.example` citado no `README.md` do repositório não existe |
| `02` | Nome do servidor, pasta da produção, portas reais das duas instâncias e arquivo do nginx |
| `02`, `08` | Se o nginx já tem `X-Real-IP`, `X-Forwarded-For` e `client_max_body_size 11m` nos anexos, e se há outro proxy na frente |
| `02` | Procedimento de volta de emergência direto no servidor (não há script) |
| `03`, `13` | Se o escopo `site` cobre `webhooks/whatsapp` ou se o webhook precisa de outro token |
| `03` | Imagens com o endereço interno do Lara não abrem fora da rede do clube |
| `05` | Se o agendamento de uma reserva social pode aparecer como pendente no carrinho de quadras |
| `06` | Se o limite do `staff/check` (10/min) é por IP |
| `07` | Limites por IP do Lara para ingressos e o mapa, contados juntos para todos; `payment_method` `"debit"` |
| `08` | Câmera pelo navegador do WhatsApp em Android e iPhone reais |
| `09` | Data de entrada do painel no `master` e em produção |
| `10` | Se o Lara exige outra prova de identidade na troca de senha pelo perfil |
| `13` | Nomes e contatos dos responsáveis de cada assunto |

## Problemas conhecidos registrados

- A grade de horários da quadra sempre usa a data de hoje, mesmo com outra data escolhida (`04`, `13`, `14`).
- A foto do perfil do sócio não carrega (`03`, `10`).
- O Pix está desligado no checkout (`04`).

## Quando o site mudar

Atualize o arquivo desta pasta no mesmo trabalho da mudança e diga no commit qual documentação mudou, por exemplo `docs(lara): atualiza 07-ingressos (cupom por CPF)`. A TI cola a versão nova em **Editar › Markdown**, e o histórico do Lara guarda a anterior.
