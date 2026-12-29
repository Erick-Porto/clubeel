Como rodar o site do clube no computador, quais variáveis de ambiente ele precisa (só os nomes e onde fica cada valor), como gerar o build, onde ele está hospedado e como publicar ou voltar uma versão em produção e na homologação.

## Rodar no computador

Pré-requisitos: Node.js 20.9 ou mais novo e npm, Git e acesso ao repositório `clubeel`.

> [!NOTA]
> O Next 16 não roda em Node.js abaixo de 20.9 (`engines` no `package.json`). Confira a versão instalada no servidor (`node -v`) e use a mesma.

```bash
git clone <endereço do repositório clubeel>
cd clubeel
npm ci
# crie o .env.local com as variáveis da tabela abaixo
npm run dev
# abre em http://localhost:3000
```

> [!ATENCAO]
> O `README.md` manda copiar um `.env.example`, mas esse arquivo **não existe** no repositório. Monte o `.env.local` com os nomes da tabela abaixo e peça os valores à TI.

Para o computador alcançar o Lara, ele precisa estar na rede interna (ou em VPN) e com o endereço do Lara em `INTERNAL_LARA_API_URL`. Sem isso, as telas carregam mas toda leitura falha ("Falha de conexão com a API").

Comandos do `package.json`:

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento (Turbopack) |
| `npm run build` | Build de produção |
| `npm run start` | Sobe o build (`next start`) |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Checagem de tipos |
| `npm run test` | Testes unitários (Vitest), só da assinatura remota |
| `npm run test:e2e` | Testes de ponta a ponta (Playwright) da assinatura remota, contra uma Lara falsa local. Na primeira vez: `npx playwright install chromium` |

## Variáveis de ambiente

Os valores ficam no `.env` de cada instalação, no servidor (permissão `600`), e **nunca** entram no Git. Produção e homologação têm valores diferentes para os tokens e para o `NEXTAUTH_SECRET`.

> [!PERIGO]
> Nunca copie o `.env` para chamados, e-mails, conversas ou documentação. Ao trocar um token, troque só o valor no servidor e reinicie o serviço.

### Só no servidor

| Variável | Para que serve | Onde fica o valor |
|---|---|---|
| `INTERNAL_LARA_API_URL` | Endereço interno do Lara (sem `/api` no fim) | `.env` do servidor |
| `INTERNAL_LARA_API_TOKEN` | Token da instalação para o Lara, escopo `site` | Gerado no Lara em **Administração › Integrações**; o valor fica no cofre de senhas da TI |
| `LARA_SIGNATURE_API_TOKEN` | Token da assinatura remota, escopo `assinatura-remota` | Gerado no Lara em **Administração › Integrações**; cofre de senhas da TI |
| `NEXTAUTH_URL` | Endereço público do NextAuth (`<site>/api/auth`) | `.env` do servidor |
| `NEXTAUTH_SECRET` | Chave que assina o cookie de sessão do sócio | Cofre de senhas da TI (um por instalação) |
| `INTERNAL_EREDE_CLIENT_ID` | Credencial da eRede | Portal da eRede; cofre de senhas da TI |
| `INTERNAL_EREDE_SECRET_ID` | Credencial da eRede | Portal da eRede; cofre de senhas da TI |
| `INTERNAL_EREDE_API_URL` | Endereço da API de transações da eRede | `.env` do servidor |
| `INTERNAL_EREDE_AUTH_URL` | Endereço do OAuth da eRede | `.env` do servidor |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Token que a Poli Digital manda no header `x-webhook-verify-token`. Sem ele o webhook responde 503 | Configurado na Poli Digital; cofre de senhas da TI |
| `WHATSAPP_WEBHOOK_SIGNING_SECRET` | Assinatura HMAC do webhook (opcional; vazio desliga) | Cofre de senhas da TI |

### Fixadas no build (vão para o navegador)

As `NEXT_PUBLIC_*` são lidas **no momento do `npm run build`**. Mudou o valor, precisa gerar o build de novo.

| Variável | Para que serve |
|---|---|
| `NEXT_PUBLIC_BASE_PATH` | Vazio em produção; `/homolog` na homologação |
| `NEXT_PUBLIC_APP_URL` | Endereço público do site, usado para validar o retorno depois do login |
| `NEXT_PUBLIC_REPLAY_MEDIA_MODE` | `proxy` (padrão: vídeos passam pelo servidor do site) ou `direct` |
| `NEXT_PUBLIC_MODULOS_EXTRAS` | `1` mostra os módulos ainda ocultos fora da homologação (só para desenvolvimento) |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Usada por um componente de mapa que hoje não aparece em nenhuma tela |

> [!ATENCAO]
> Nenhum segredo pode ter o prefixo `NEXT_PUBLIC_`: ele iria para o JavaScript que o navegador baixa.

## Onde está hospedado

| Item | Produção | Homologação |
|---|---|---|
| Endereço | `https://cfcsn.com.br` | `https://cfcsn.com.br/homolog` (pede a senha de acesso do nginx) |
| Branch | `master` | `homolog` |
| Serviço systemd | `nextjs-app` | `espacos-homolog` |
| Publicação (`deploy/site.sh`) | `site.sh producao deploy` | `site.sh homolog deploy` |

O servidor é Linux, na DMZ, com a Cloudflare e o nginx na frente. O nginx manda `/homolog/*` para a instância de homologação e o resto para a de produção. O endereço antigo, `https://espacos.clubedosfuncionarios.com.br`, redireciona para o novo.

> [!NOTA]
> O script fica em `deploy/site.sh`, na pasta do projeto, mas **não vai para o GitHub** (o repositório é público). Peça a cópia à TI. No servidor, rode a cópia que só o root altera, **nunca** a de dentro da pasta do site. Quando o script mudar, atualize essa cópia à mão. Pastas, portas e usuários de cada instância estão no topo do script.

> [!PERIGO]
> A homologação usa **o mesmo Lara da produção**. Reserva, luz e aprovação feitas em `/homolog` são reais. O pagamento vem desligado por padrão lá; se as credenciais da eRede forem preenchidas, a cobrança também é real.

### O que o nginx precisa ter

O script de instalação já gera esta configuração. Ela serve para conferir ou refazer:

- `X-Real-IP` e `X-Forwarded-For` com `$remote_addr`, e o IP real do visitante vindo da Cloudflare (`real_ip_header CF-Connecting-IP`). O rate limit e o IP de quem assina documentos usam esses headers.
- Na homologação, `/homolog` **sem** tirar o prefixo (o Next espera recebê-lo).
- `client_max_body_size 11m` só nas rotas `/assinar/api/anexos` e `/homolog/assinar/api/anexos`, senão anexos acima de 1 MB param no nginx com erro 413.

> [!NOTA]
> A confirmar no servidor, com `sudo nginx -T`, que a configuração no ar é a gerada pelo script.

## Publicar em produção

O que está em `master` vai para produção no próximo deploy.

Para levar o que já foi testado na `homolog` para a `master` e publicar de uma vez, no computador de quem desenvolve, na pasta do projeto:

```bash
bash deploy/site.sh promover
```

Ele mostra o que vai entrar, junta as branches, testa, envia a `master` e aciona o deploy no servidor por SSH, pedindo confirmação em cada passo importante. Leva a `homolog` inteira. A configuração do SSH está no topo do script.

Para publicar só o que já está na `master`, no servidor:

```bash
sudo bash site.sh producao status   # o que está no ar e o que vai entrar
sudo bash site.sh producao deploy
```

O `site.sh producao deploy` faz, nesta ordem:

1. Mostra os commits que vão entrar e pede confirmação.
2. Prepara a versão nova numa pasta separada, com o mesmo `.env`. **Alteração feita à mão no servidor não vai para a versão nova.**
3. Instala as dependências e gera o build ali; o site continua no ar.
4. Sobe a versão nova numa porta local de teste e confere se a tela de login responde.
5. Pede confirmação e troca as versões, com poucos segundos fora do ar.
6. Se a versão nova não responder, volta à anterior sozinho.

Se o build ou o teste falhar, a produção não é alterada.

> [!ATENCAO]
> O reinício derruba por alguns segundos quem estiver usando o site. Pagamentos que estiverem no meio do caminho são conferidos de novo pelo servidor (ver [Integração com o Lara](03-integracao-com-o-lara.md#cache-novas-tentativas-e-estado-em-memória)), mas evite publicar em horário de pico de reservas.

## Publicar na homologação

```bash
sudo bash site.sh homolog deploy
```

O script só roda se o `.env` da homologação apontar para `https://cfcsn.com.br/homolog`. Ele busca `origin/homolog`, faz o build e reinicia `espacos-homolog`. Para testar o acesso de ponta a ponta: `sudo bash site.sh homolog verificar`.

O `.env` da homologação é uma cópia do da produção com estas diferenças: `NEXT_PUBLIC_BASE_PATH=/homolog`, `NEXTAUTH_URL` e `NEXT_PUBLIC_APP_URL` com `/homolog`, outro `NEXTAUTH_SECRET`, credenciais da eRede e do webhook do WhatsApp vazias (por padrão) e, se informado na instalação, um token do Lara próprio.

## Voltar uma versão

Em produção:

```bash
sudo bash site.sh producao rollback
```

Volta para a versão que estava no ar antes do último deploy, em poucos segundos e sem novo build. Só **uma** versão fica guardada, e o `.env` atual é mantido. Rodar de novo desfaz a volta.

O `master` continua com o código que quebrou: desfaça lá também (`git revert <commit>` e `git push`), senão o próximo deploy publica o problema de novo. Para publicar um commit específico: `sudo REF=<commit> bash site.sh producao deploy`.

Na homologação não há versão guardada: `sudo REF=<commit anterior> bash site.sh homolog deploy` (o próprio deploy mostra o comando no fim).

## Ver se está no ar

```bash
systemctl status nextjs-app
journalctl -u nextjs-app -n 100 --no-pager
journalctl -u nextjs-app -f   # acompanhar ao vivo
```

Na homologação, troque `nextjs-app` por `espacos-homolog`. O que procurar nos logs está em [Solução de problemas](13-solucao-de-problemas.md).
