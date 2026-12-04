O site do clube (repositório `clubeel`, em produção em `https://espacos.clubedosfuncionarios.com.br`) é o front-end em Next.js que o sócio e o público usam para reservar quadras e espaços sociais, se inscrever em torneios, comprar ingressos, ver replays, acender a luz da quadra e assinar documentos a distância. Ele não tem banco de dados nem regra de negócio própria: tudo mora no Lara, que o site chama pelo servidor.

> [!NOTA]
> Estado descrito: branch `master`, commit `1cf1df9` (23/11/2026), mais as alterações locais de espaços sociais ("escolher pela data") que ainda não foram para o `master`. O painel de dashboards (`/painel`) existe só na branch `homolog`. Ver [Dashboards](09-dashboards.md).

## Para quem é

| Público | Como entra | O que usa |
|---|---|---|
| **Sócio** (titular ou dependente) | CPF + senha do site | Quadras, espaços sociais, inscrição em torneios, ingressos do título, "Meus vídeos", luz da quadra, perfil |
| **Não sócio** (visitante) | Sem login | Vitrine e compra de ingressos, "Meus ingressos" por CPF + e-mail + código, lista e chaveamento de torneios, galeria de replay |
| **Equipe do torneio** | Código de lançamento do torneio, sem login | Lança resultados dos jogos em `/torneios/<id>/equipe` |
| **Quem recebeu um link de assinatura** | Link enviado pelo atendimento | Assina ou recusa um documento em `/assinar` |
| **Diretoria** | Matrícula + senha da aprovação (sessão própria) | Aprova ou reprova ordens de compra do Questor em `/aprovacao` |
| **Administrador do site** | Mesmo login do sócio, com perfil `administrador` dado no Lara | Dashboards em `/painel` (só na homologação por enquanto) |

## Áreas e endereços

| Área | Endereços | Exige login de sócio? |
|---|---|---|
| Página de boas-vindas / home do sócio | `/` | Não (sem sessão mostra Entrar, RePET e Eventos) |
| Login, cadastro, esqueci a senha | `/login`, `/forgot-password` | Não |
| Reserva de quadras e pagamento | `/places/...`, `/place/...`, `/checkout`, `/profile` | Sim |
| Espaços sociais | `/espacos-sociais/...` | Sim |
| Eventos › Torneios | `/torneios`, `/torneios/<id>`, `/torneios/<id>/chaveamento/...` | Não |
| Eventos › Torneios (inscrições e times) | `/torneios/inscricoes`, `/torneios/times/<id>` | Sim |
| Eventos › Torneios (equipe) | `/torneios/equipe`, `/torneios/<id>/equipe` | Não (usa o código de lançamento) |
| Eventos › Ingressos | `/ingressos`, `/ingressos/<id>`, `/ingressos/<id>/comprar`, `/ingressos/pedido/<id>`, `/ingressos/meus`, `/ingressos/perdi-o-link` | Não |
| Eventos › Ingressos (pedido do sócio) | `/ingressos/meus/<id>` | Sim |
| Replay | `/replay`, `/replay/<quadra>` | Não |
| Replay (meus vídeos) | `/meus-videos` | Sim |
| Luz da quadra | `/luz` | Sim |
| Assinatura remota | `/assinar/...` | Não (cookie próprio do link) |
| Aprovação de compras | `/aprovacao/...` | Não (sessão própria da diretoria) |
| Painel (dashboards) | `/painel/...` | Sim, e o Lara confere se é administrador |

> [!NOTA]
> **Espaços sociais** e **Painel** ainda estão na lista de módulos ocultos em produção (`utils/modulos.ts`): em produção somem só as entradas (menu, abas, atalhos); quem tiver a URL ainda abre a página. Na homologação aparecem.

## Tecnologias

| Item | Detalhe |
|---|---|
| Framework | Next.js 15.5 (App Router nas páginas, Pages Router só nas rotas `pages/api/*`), React 19, TypeScript |
| Login do sócio | NextAuth 4 (JWT, provider de credenciais que chama o `login` do Lara) |
| Estilo | CSS Modules, FontAwesome, `react-toastify` para avisos |
| Pagamento | eRede (cartão de crédito e débito); o site cria e confere a transação |
| PDF na assinatura | `pdfjs-dist` |
| Testes | Vitest e Playwright, só para a assinatura remota |
| Execução | `next start` como serviço systemd atrás do nginx, um processo só |

## Como as partes se ligam

1. O **navegador** do sócio fala só com o servidor do site. Ele não alcança o Lara, que fica na rede interna.
2. O **servidor do site** (Next.js, na DMZ) chama o Lara em `INTERNAL_LARA_API_URL/api/...` com o token da instalação. Há quatro caminhos:
   - **Proxy** `/api/backend/<rota>`: repassa ao Lara só as rotas de uma lista fechada (allowlist) e acrescenta o token do site e o token do sócio.
   - **Rotas próprias** de pagamento (`/api/erede/payment_methods`, `/api/success`), de ingressos do não sócio (`/api/ingressos/*`) e o webhook do WhatsApp (`/api/whatsapp/webhook`).
   - **Rotas da assinatura** `/assinar/api/*`, com outro token.
   - **Páginas de servidor** da aprovação de compras e do painel.
3. **Imagens e vídeos** do Lara passam pelo servidor do site: fotos dos espaços sociais em `/espacos-sociais/fotos/...` e vídeos do replay em `/api/replay/media/...`.
4. O **Lara** guarda e decide tudo: preços, horários, vagas, limites, situação de reservas e pedidos. O site exibe o que ele responde.
5. A **eRede** recebe a cobrança do cartão. O site confere a transação na eRede pelo `tid` antes de avisar o Lara, e estorna se o Lara recusar.

```plaintext
Navegador ──> Site (Next.js, DMZ) ──> Lara (rede interna)
                     │
                     └──> eRede (cartão)
Poli Digital (WhatsApp) ──> Site /api/whatsapp/webhook ──> Lara
```

## Regras que valem para todo o site

- O navegador **nunca** fala direto com o Lara.
- Os tokens (`INTERNAL_LARA_API_TOKEN`, `LARA_SIGNATURE_API_TOKEN`) ficam só no servidor.
- O valor cobrado é sempre recalculado no servidor a partir do Lara, nunca vem do navegador.
- Nos módulos novos (espaços sociais, torneios, ingressos, luz, replay, assinatura, aprovação, painel) **o site não decide nada**: mostra a mensagem que o Lara mandou e reage pelo código (`reason`) da recusa.

## Documentação técnica dentro do repositório

O repositório tem uma documentação para desenvolvedores em `docs/resumo-modulos/` (um arquivo por módulo). Este conjunto do Lara Docs resume o que a TI e o atendimento precisam. Em caso de divergência, vale o código.
