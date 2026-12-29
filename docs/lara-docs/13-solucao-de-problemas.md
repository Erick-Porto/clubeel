Sintomas comuns do site do clube, como diagnosticar cada um (onde olhar e o que procurar nos logs) e quem acionar. Comece sempre pelo log do serviço e pela pergunta "é com um sócio só ou com todo mundo?".

## Onde olhar

### Log do serviço

No servidor do site:

```bash
journalctl -u nextjs-app -n 200 --no-pager       # produção
journalctl -u nextjs-app -f                       # ao vivo
journalctl -u nextjs-app --since "1 hour ago" | grep -E "\[success\]|ERRO FATAL"
journalctl -u espacos-homolog -n 200 --no-pager   # homologação
```

### Prefixos no log

| Prefixo | De onde vem |
|---|---|
| `[proxy] A Lara recusou INTERNAL_LARA_API_TOKEN …` | Proxy `/api/backend`: o Lara recusou o token do site |
| `[API_CONSUME …]` | Chamadas do servidor ao Lara (login, cadastro, pagamento, webhook) e erros 5xx |
| `[payment_methods]` | Criação da cobrança na eRede |
| `[success]` | Confirmação do pagamento no Lara, recusas e estornos |
| `ERRO FATAL: Falha ao estornar` | O estorno na eRede falhou: **ação manual** |
| `[ingressos]` | Pedido, link, acesso e PDF do não sócio |
| `[assinatura]` | Assinatura remota: `<método> <caminho> -> <status> reason=<…>` |
| `[aprovacao]`, `[aprovacao-api]` | Aprovação de compras |
| `[whatsapp/webhook]` | Webhook da Poli Digital |

Os logs nunca trazem token, senha nem dados do cartão. Se aparecer algo assim, avise quem cuida do código.

### No navegador

Com o sócio (ou reproduzindo com uma conta de teste), abra as ferramentas do desenvolvedor (<kbd>F12</kbd>) › **Rede** e veja a chamada `/api/backend/...` que falhou: o status e o corpo (`message`, `reason`) dizem quase tudo.

## O sócio não consegue pagar

1. **Qual mensagem apareceu?** As telas de resultado estão em [Reservas de quadras](04-reservas-de-quadras.md#pagamento). Em espaços sociais, torneios e ingressos, a recusa vem com um título pelo `reason` (ver cada documentação).
2. **"O pagamento não foi concluído"** com um sócio só: quase sempre é o cartão (recusado pelo banco, dados errados, débito sem saldo). Peça para conferir e tentar outro cartão.
3. **Com todos os sócios**: procure no log `[payment_methods]` e `[success]`.
   - Erro ao obter o token da eRede ou 500 logo no início: credenciais da eRede (`INTERNAL_EREDE_*`) erradas ou vencidas.
   - `A Lara recusou INTERNAL_LARA_API_TOKEN`: token do site (ver abaixo).
   - 429: passou do limite de 10 pagamentos por minuto do mesmo IP. Se muitos sócios saem do mesmo IP (rede do clube), pode acontecer em evento.
4. **"Tempo excedido"**: os 10 minutos do carrinho venceram ou outro sócio pegou o horário. O site já estornou.
5. **"Agendamento já confirmado" / "já está paga"**: a secretaria deu baixa manual. Nada foi cobrado.
6. **Cobrou e não reservou**: procure `ERRO FATAL` no log. Se houver, o estorno falhou: anote o `tid` e estorne pelo portal da eRede.
7. **Reservou o dia errado**: problema conhecido da grade de horários (sempre usa a data de hoje). Ver [Reservas de quadras](04-reservas-de-quadras.md#regras).

> [!DICA]
> Se o serviço foi reiniciado no meio de um pagamento, a confirmação recalcula o valor pelo Lara. Não há cobrança dupla por causa do reinício.

## Ninguém consegue entrar, ou tudo dá "servidor indisponível"

- Login mostra "Falha ao entrar: Não foi possível falar com o servidor. Tente de novo em instantes." e o log tem `A Lara recusou INTERNAL_LARA_API_TOKEN`: o token do site venceu, foi revogado ou está errado.

| Mensagem no log | Causa | O que fazer |
|---|---|---|
| `401 "Invalid API Token"` | Token errado, ausente ou o antigo desligado | Conferir `INTERNAL_LARA_API_TOKEN` no `.env` |
| `401 "Token revogado, vencido ou de integração desativada"` | Venceu ou foi revogado | Gerar outro em **Administração › Integrações** (escopo `site`), trocar no `.env`, reiniciar o serviço |
| `403 "Este token não tem acesso a esta API"` | Token de outro escopo (ex.: o da assinatura) | Usar o token de escopo `site` |

- Tela **Sistema Indisponível** no login, ou "Falha de conexão com a API": o servidor do site não alcança o Lara. Teste a conexão do servidor com o endereço de `INTERNAL_LARA_API_URL` e veja se o Lara está no ar.
- Todos deslogados com "Sua sessão expirou" seguidamente: o Lara está recusando o `Session` dos sócios (problema no Lara) ou o `NEXTAUTH_SECRET` mudou (todos precisam entrar de novo, uma vez).

> [!ATENCAO]
> Depois de trocar qualquer valor no `.env`, reinicie: `sudo systemctl restart nextjs-app`. As variáveis `NEXT_PUBLIC_*` exigem **novo build** (`sudo bash site.sh producao deploy`; se não houver commit novo, ele pergunta se quer refazer o build).

## O calendário veio vazio

| Onde | Causas prováveis | Como conferir |
|---|---|---|
| Lista de quadras ou grade de horários | Antecedência do esporte, regras da quadra ou limite do sócio no Lara; ou a leitura falhou | Na aba Rede, veja `places/` e `schedule/time-options`. Com 200, confira no Lara as regras do grupo e da quadra e o limite do sócio |
| Calendário de espaço social | Fora da antecedência, dias bloqueados ou reservados | `social/availability` responde o `status` de cada dia. Com tudo `out_of_window`, confira a antecedência do grupo no Lara |
| "Pela data" (espaços sociais) | Nenhum espaço livre no mês, ou rota sem acesso | `social/calendar`: 403 `Endpoint não permitido.` quer dizer que o servidor roda um build sem essa rota (ainda não publicada) |
| Luz da quadra "Fechado" | Fora da janela de uso livre | `lighting/availability` traz a próxima janela |
| Painel sem dados | Sem vendas no período, ou MultiVendas fora | Mensagem "Não conseguimos carregar o painel" = Lara ou MultiVendas |

Erro 403 `Endpoint não permitido.` em qualquer tela: a rota não está na lista do proxy no código publicado. Acione quem cuida do código.

## A imagem não carrega

| Imagem | Como passa | Diagnóstico |
|---|---|---|
| Fotos da galeria de espaços sociais | Rota do site `/espacos-sociais/fotos/...` | Abra a URL da foto no navegador logado: 404 `Foto inexistente.` = arquivo não está no Lara; 502 = o servidor do site não alcança o Lara ou a resposta não é imagem; 400 `Foto inválida.` = caminho fora de `images/` ou extensão não aceita |
| Capa de espaço social, quadra, evento, torneio | URL que o Lara manda, carregada pelo navegador | Se a URL é o endereço interno do Lara, só abre dentro da rede do clube. Se é de outro site, o host precisa estar em `next.config.ts` (`remotePatterns`) |
| Vídeo do replay | Rota do site `/api/replay/media/...` | 404 `Vídeo expirado ou inexistente` = passou dos 7 dias; 502 = Lara fora |
| Foto do perfil do sócio | — | Não funciona hoje (problema conhecido). Aparecem as iniciais |

## Assinatura remota

| Sintoma | Causa | O que fazer |
|---|---|---|
| Mensagem genérica de indisponibilidade em todo link | Log `[assinatura] … -> 401` (token da assinatura errado ou vencido) ou `-> 403 reason=` vazio (token sem escopo `assinatura-remota` ou IP do servidor fora de `SIGNATURE_REMOTE_ALLOWED_IPS`) | Conferir `LARA_SIGNATURE_API_TOKEN` e a lista de IPs no Lara |
| Anexo maior que 1 MB falha | nginx sem `client_max_body_size 11m` na rota de anexos (erro 413) | Ajustar o nginx (ver [Instalação e deploy](02-instalacao-e-deploy.md#o-que-o-nginx-precisa-ter)) |
| "Abra o link que você recebeu" | Abriu em outro navegador ou depois de apagar os cookies | Reabrir o link original no mesmo navegador |
| Câmera não abre | Navegador interno do WhatsApp | Copiar o link e colar no Chrome ou Safari |
| Log avisa que a chamada foi sem IP | nginx sem `X-Real-IP` nem `X-Forwarded-For` | Ajustar o nginx |

## Ingressos do não sócio

| Sintoma | Causa | O que fazer |
|---|---|---|
| "Pedido não encontrado" | Abriu em outro aparelho ou apagou os cookies | **Perdi o link** (CPF + e-mail) ou **Meus ingressos** com código |
| Código não chega | E-mail do Lara | Conferir o envio de e-mails no Lara e a caixa de spam |
| "Os ingressos esgotaram" no pagamento | Pagou depois dos 10 minutos e acabaram os lugares | O site já estornou |
| Vários não sócios recebem 429 ao mesmo tempo | Limites por IP do Lara contando todos juntos (todas as chamadas saem do servidor do site) | Ver a nota em [Ingressos](07-ingressos.md#arquivos-e-rotas-para-a-ti) |

## Webhook do WhatsApp parado

Procure `[whatsapp/webhook]` no log:

- 503 sem nada mais: `WHATSAPP_WEBHOOK_VERIFY_TOKEN` não está no `.env`.
- 401: o token configurado na Poli Digital não bate com o do `.env`.
- 503 com `A Lara recusou INTERNAL_LARA_API_TOKEN`: o escopo `site` não cobre `webhooks/whatsapp` (pendência conhecida; ver [Integração com o Lara](03-integracao-com-o-lara.md#token-do-site-internal_lara_api_token)).
- 502: o Lara não respondeu.

## O site está fora do ar

1. `systemctl status nextjs-app`. Se parado: `sudo systemctl restart nextjs-app` e veja o log.
2. Logo depois de um deploy: o código novo pode ter quebrado algo (build com falha não chega ao ar). Volte a versão com `sudo bash site.sh producao rollback` (ver [Instalação e deploy](02-instalacao-e-deploy.md#voltar-uma-versão)).
3. Erro 502 do nginx com o serviço ativo: a porta do `proxy_pass` não bate com a do serviço.

## Módulo não aparece no menu

Em produção, espaços sociais ficam ocultos de propósito (`utils/modulos.ts`). As páginas abrem por URL. Liberar exige mudança no código e deploy.

## Quem acionar

| Assunto | Quem |
|---|---|
| Servidor, nginx, `.env`, tokens, deploy, logs | TI |
| Bug ou mudança no site, rota fora da lista do proxy | Quem cuida do código do site (repositório `clubeel`) |
| Regras, preços, horários, limites, bloqueios de data, perfil de administrador | Responsável pelo módulo no Lara |
| Baixa manual, cancelamento de reserva paga, contrato de espaço social | Secretaria |
| Inscrição paga, chaveamento, código da equipe | Organização do torneio |
| Pedido pago, cortesia, mapa de lugares, check-in | Organização do evento |
| Estorno que falhou (`ERRO FATAL`) | TI + financeiro, no portal da eRede |
| Webhook do WhatsApp | TI + Poli Digital |

> [!NOTA]
> A confirmar: os nomes e contatos de cada responsável. Esta tabela traz só os papéis.
