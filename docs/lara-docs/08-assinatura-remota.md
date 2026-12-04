A assinatura remota permite que uma pessoa assine um documento do clube (termo, contrato, ficha) a distância, pelo celular ou computador, a partir de um link enviado pelo atendimento por e-mail ou por outro canal, como o WhatsApp. É uma área isolada do site, sem relação com o login de sócio, e complementa o tablet do balcão.

## Como a pessoa chega

1. O atendimento gera o link no Lara e envia. O link tem o formato `https://espacos.clubedosfuncionarios.com.br/assinar/<código de 64 caracteres>`.
2. Ao abrir, o site guarda o código num cookie seguro (só vale em `/assinar`, por 3 dias) e tira o código do endereço.
3. A pessoa toca em **Começar**. Só aí o Lara registra a abertura e cria a sessão.

Nada no site linka para `/assinar`, e a área fica fora dos buscadores.

> [!ATENCAO]
> A prévia de link do WhatsApp **não** consome o link: ela só recebe um redirecionamento, sem título nem nome. A abertura conta quando a pessoa toca em **Começar**.

## Etapas

A ordem e quais etapas existem são definidas pelo Lara para cada documento.

| Etapa | Quando aparece | O que a pessoa faz |
|---|---|---|
| Entrada | Sempre | Vê o documento e toca em **Começar**. Sem câmera, e com foto obrigatória, o botão fica desabilitado |
| CPF | Quando a identidade ainda não foi confirmada | Digita o CPF. A tela mostra quantas tentativas restam |
| Perguntas | Quando o documento tem formulário | Responde os campos |
| Anexos | Quando o documento pede anexos | Envia os arquivos (até 10 MB cada) |
| Leitura | Sempre | Lê o PDF (zoom 1×, 1,5×, 2×). Com mais de um signatário, vê "N de M já assinaram" |
| Aceite | Sempre | Aceita os termos e o uso da foto; escolhe receber a via por e-mail |
| Assinatura | Sempre | Desenha a assinatura na tela |
| Visto | Quando o documento pede rubrica | Desenha o visto |
| Foto | Quando o documento pede foto | Tira uma selfie com a câmera frontal |
| Envio | Fim | Recebe a data e o código de validação |

"Recusar documento" aparece da leitura em diante. "Sair sem assinar" aparece em todas as etapas.

![Etapa de leitura do documento](PRINT: /assinar na etapa de leitura, com o bloco "1 de 2 já assinaram" acima do PDF, no celular)

## Regras

- **O site não decide nada**: etapas, prazos, tentativas de CPF, anexos obrigatórios e validação das respostas vêm do Lara. Recusas mostram a mensagem do Lara.
- **Nada fica no aparelho**: PDF, anexos, foto e assinatura ficam só na memória da aba. Os cookies são apagados no fim.
- A sessão é conferida a cada 15 s com a aba visível. Perto de vencer, aparece um aviso. Recarregar a página retoma a sessão.
- Se a resposta do envio se perder (rede caiu), o site confere o link: se o Lara já registrou a assinatura, mostra sucesso (sem o código de validação); se não, oferece **Enviar de novo**.

## Mensagens finais

| Título na tela | `reason` | Quer dizer | O que o atendimento faz |
|---|---|---|---|
| Link inválido | `invalid_link` | O código do link não existe | Conferir o link enviado |
| Link vencido | `link_expired` | Passou do prazo. "Peça um novo link ao clube." | Gerar outro link |
| Existe um link mais recente | `link_superseded` | Foi gerado outro link para a mesma pessoa e documento | Mandar usar o mais novo |
| Link cancelado pelo clube | `link_revoked` | O atendimento cancelou | Gerar outro, se for o caso |
| Você já respondeu a este documento | `link_used` | Já assinou ou recusou | Nada |
| O CPF não conferiu | `link_locked` | Errou o CPF além do limite. "Por segurança, este link foi bloqueado. Peça um novo link ao clube." | Confirmar o CPF no cadastro e gerar outro link |
| Documento indisponível | `document_unavailable` | O documento foi retirado ou mudou | Ver o documento no Lara |
| Abra o link que você recebeu | `no_link` | Abriu `/assinar` sem o link (ou em outro navegador) | Reenviar o link |
| Não foi possível continuar | outros | Erro inesperado | Ver o log (`[assinatura]`) |

Outras situações:

| Situação | Quer dizer |
|---|---|
| Volta à entrada com a mensagem do Lara | A sessão terminou (`session_ended`). Basta começar de novo |
| Aviso de muitas tentativas | O Lara limitou (`rate_limited`): 20/min para abrir, 120/min no resto |
| Mensagem genérica de indisponibilidade | O Lara recusou o token da assinatura ou o IP do servidor (`unauthorized`), ou está fora do ar (`unavailable`). Problema de configuração: TI |

## Câmera no navegador do aplicativo

O navegador interno do WhatsApp (e de outros apps) pode não liberar a câmera, e a foto costuma ser obrigatória. As mensagens orientam a **copiar o link da mensagem e colar no navegador do celular** (Chrome, Safari). Abrir "no navegador" pelo menu do app não funciona: o código já saiu do endereço e o cookie não passa de um navegador para o outro.

> [!NOTA]
> A confirmar: esse caminho ainda não foi testado em aparelho real (Android e iPhone, abrindo pelo WhatsApp).

## Infraestrutura (TI)

- `.env` do site: `LARA_SIGNATURE_API_TOKEN` (escopo `assinatura-remota`, um por instalação). A URL é a mesma `INTERNAL_LARA_API_URL`.
- No Lara: `SIGNATURE_REMOTE_SITE_URL` (endereço público do site; na homologação com `/homolog`) e `SIGNATURE_REMOTE_ALLOWED_IPS` (IP deste servidor).
- nginx: `client_max_body_size 11m` na rota de anexos e `X-Real-IP` (ver [Instalação e deploy](02-instalacao-e-deploy.md#o-que-o-nginx-precisa-ter)).
- O IP de quem assina vai para a evidência jurídica. O site usa `X-Real-IP` ou, na falta, o **último** item do `X-Forwarded-For`. Sem nenhum dos dois, a chamada vai sem IP e o log registra um aviso.

> [!ATENCAO]
> **Pendente (TI)**: confirmar a configuração do nginx da produção e da homologação e se há outro proxy na frente dele. Nesse caso o último item do `X-Forwarded-For` seria o IP desse proxy, e a regra muda.

Log do servidor: linhas `[assinatura] <método> <caminho> -> <status> reason=<reason>`. Um 401 indica token ausente, errado, vencido ou revogado; um 403 sem `reason` indica token sem o escopo `assinatura-remota` ou IP fora da lista do Lara. O token nunca vai para o log.

## Arquivos e rotas (para a TI)

- Telas e rotas: `app/(assinatura)/assinar/**`. Cliente do Lara: `services/assinatura-api.ts`. Testes: `tests/unit/` e `tests/e2e/`.
- Rotas do Lara: ver [Integração com o Lara](03-integracao-com-o-lara.md#assinatura-remota).
