Dois módulos ligados às quadras: o **Replay** (RePET), em que o sócio vê e baixa vídeos curtos dos lances gravados nas quadras, guardados por 7 dias; e a **Luz da quadra**, em que o sócio acende pelo celular a luz de uma quadra no uso livre, por tempo limitado.

## Replay

### Telas

| Tela | Endereço | Quem |
|---|---|---|
| Galeria | `/replay` | Qualquer pessoa (decisão do clube: o replay é do jogo, em espaço coletivo) |
| Vídeos de uma quadra | `/replay/<quadra>-<id>` | Qualquer pessoa. Filtro por data, 24 vídeos por página, "Carregar mais" |
| Meus vídeos | `/meus-videos` | Sócio logado: vídeos das reservas pagas dele. É o destino do link do e-mail |

![Galeria de vídeos de uma quadra](PRINT: /replay/<quadra> com a grade de vídeos e o filtro de data, no celular)

### Regras

- O sócio aperta um botão na quadra e o Lara grava o lance recente.
- Cada vídeo fica **7 dias**; depois o arquivo é apagado pelo Lara. "Meus vídeos" avisa quantos vencem em até 2 dias.
- O selo **"Vídeo de reserva"** diz só que havia reserva no horário. De propósito, o site não sabe de quem.
- Os vídeos passam pelo servidor do site (`/api/replay/media/...`), porque o navegador não alcança o Lara.

### Mensagens

| Na tela | Quer dizer |
|---|---|
| "Este vídeo expirou" | O arquivo já foi apagado (passou dos 7 dias) |
| "Sua sessão expirou" com botão de login (só em Meus vídeos) | Sessão do sócio vencida |
| Estado vazio | Nenhum vídeo na quadra, na data ou do sócio |
| Aviso de erro com "Tentar novamente" | O Lara não respondeu |

## Luz da quadra

### Como funciona

- Vale no **uso livre** (fins de semana e feriados, quando não há reserva). Quem define as janelas, os feriados e o tempo máximo é o Lara.
- O sócio escolhe o esporte, a quadra e o tempo (até cerca de 2 horas) e acende. **Acender não reserva a quadra.**
- Cada sócio pode ter **um** acionamento vigente. Pode **prolongar** e **devolver**.
- A luz de uma quadra vai até o maior prazo entre todos os sócios que a acionaram. Se outro sócio prolongou, a tela avisa.
- Endereço: `/luz` (logado). Também aparece um banner na home (quando há quadra aberta ou luz acesa) e um cartão no perfil (com luz acesa).

![Luz da quadra acesa](PRINT: /luz com uma quadra acesa, mostrando o contador, Prolongar e Devolver, no celular)

### Estados da tela

| Estado | Quando |
|---|---|
| Fechado | Nenhuma quadra na janela de uso livre agora. Mostra quando abre |
| Escolha | Há quadra aberta: esporte → quadra → tempo |
| Acesa | O sócio tem acionamento: contador, Prolongar e Devolver |
| "Não conseguimos falar com o clube" + Tentar novamente | O Lara não respondeu |

### Recusas

O texto é sempre o que o Lara manda. O código (`reason`) decide o que a tela faz:

| `reason` | Quer dizer |
|---|---|
| `window_closed` | A janela de uso livre fechou |
| `window_ending` | A janela está terminando; o tempo pedido não cabe |
| `member_limit` | O sócio já tem um acionamento vigente |
| `place_reserved` | A quadra tem reserva no período |
| `place_not_eligible` | A quadra não está liberada para a luz |
| `no_activation` | Tentou devolver sem acionamento (a tela só relê) |

O Lara pode conceder menos tempo que o pedido. A tela mostra o tempo **concedido**.

## Para a TI

- Replay: `app/replay/**`, `app/meus-videos/page.tsx`, `services/replay-api.ts`, rota de vídeo `app/api/replay/media/[...path]/route.ts`. A variável `NEXT_PUBLIC_REPLAY_MEDIA_MODE` (`proxy` padrão ou `direct`) define se o vídeo passa pelo site.
- Luz: `app/luz/page.tsx`, `app/hooks/useLightingAvailability.tsx`, `services/lighting-api.ts`. Relê a cada 45 s, com a aba visível, e no próximo prazo anunciado pelo Lara.
- Horários exibidos no fuso do clube (`America/Sao_Paulo`), com o relógio do Lara, não o do celular.
- Rotas do Lara: ver [Integração com o Lara](03-integracao-com-o-lara.md#replay-e-luz-da-quadra).
