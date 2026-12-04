Como o sócio entra no site, faz o primeiro acesso, recupera a senha e altera os dados e a senha no perfil, com as mensagens de cada passo e o que acontece por trás. O login é o mesmo para todos os módulos do sócio; a aprovação de compras, a assinatura remota e a área da equipe dos torneios têm acesso próprio.

## Página de boas-vindas

Quem abre `https://espacos.clubedosfuncionarios.com.br` sem estar logado vê a página de boas-vindas com as portas **Entrar** (login do sócio), **RePET** (galeria de replays, sem conta) e **Eventos** (ingressos e torneios, sem conta). Logado, a mesma página vira a home do sócio.

## Entrar (`/login`)

- **CPF** (com máscara) e **senha**. A senha sai do navegador já transformada (SHA-256); a senha em texto não trafega.
- Depois de entrar, o sócio volta para a página que tentou abrir (por exemplo, o link "Meus vídeos" do e-mail).
- Limite: 8 tentativas por minuto por IP.

| Mensagem | Quer dizer |
|---|---|
| "Bem-vindo de volta!" | Entrou |
| "Falha ao entrar: <mensagem do Lara>" | CPF ou senha errados, ou conta inexistente. O texto é o do Lara |
| Tela **Sistema Indisponível** (botão recarregar e link do WhatsApp da secretaria) | O Lara não respondeu ao login |

## Primeiro acesso (cadastro)

Na mesma tela, o sócio informa CPF, **matrícula**, data de nascimento e a senha duas vezes. O site cria a conta no Lara e já entra.

Formatos de matrícula aceitos:

| Formato | Quem |
|---|---|
| 5 números (ex.: `00000`) | Associado |
| 4 números + `FCN` (ex.: `0000FCN`) | Funcionário |
| 5 números + `ESC` (ex.: `00000ESC`) | Escolinha |

| Mensagem | Quer dizer |
|---|---|
| "Matrícula inválida!" | Formato fora da tabela acima |
| "As senhas não coincidem." | Confirmação diferente |
| "Cadastro realizado! Entrando..." | Conta criada |
| "Erro inesperado ao processar cadastro: <detalhe>" | O Lara recusou (CPF, matrícula e data não batem com o cadastro do clube, ou conta já existe) |

## Esqueci a senha (`/forgot-password`)

1. CPF + matrícula + data de nascimento. O Lara confere o cadastro. Mensagem: "Dados confirmados! Prossiga para a nova senha."
2. Nova senha: pelo menos 8 caracteres, com maiúscula, minúscula, número e caractere especial. Mensagem: "Senha alterada com sucesso! Faça login."

Erros: "Erro inesperado ao verificar usuário: …" (dados não conferem) e "Erro ao alterar senha: …".

## Perfil (`/profile`)

| Aba | O que tem |
|---|---|
| **Agendamentos** | Luz acesa (se houver), carrinho de quadras, agendamentos confirmados e anteriores, atalhos para espaços sociais |
| **Meus dados** | Nome, CPF e matrícula (só leitura); e-mail e telefone editáveis |
| **Segurança** | Trocar a senha |

- Alterar e-mail, telefone ou senha pede a **senha atual** numa janela de confirmação.
- No topo aparecem avisos de reserva social aguardando pagamento e de convites ou inscrições de torneio a pagar.
- A foto do perfil não carrega (problema conhecido). O site mostra as iniciais e um aviso "Foto de perfil não encontrada.".

## Sessão

- A sessão do sócio é conferida no Lara a cada 5 minutos. Se o Lara disser que venceu, o site sai e manda para o login.
- Qualquer leitura das telas antigas que volte 401 ou 403 mostra "Sua sessão expirou. Por favor, faça login novamente." e sai.
- Não há renovação automática: venceu no Lara, o sócio entra de novo.

## Para a TI

- Login pelo NextAuth (`pages/api/auth/[...nextauth].ts`), que chama `POST login` no Lara e guarda o token do sócio no cookie de sessão (assinado com `NEXTAUTH_SECRET`).
- Na homologação, os cookies de sessão têm nome próprio (`*.homolog`, `path=/homolog`) e outro `NEXTAUTH_SECRET`: entrar num ambiente não vale no outro.
- Rotas do Lara: ver [Integração com o Lara](03-integracao-com-o-lara.md#conta-do-sócio).

> [!ATENCAO]
> A confirmar com o Lara: a troca de senha no perfil manda só CPF e nova senha (sem matrícula e data de nascimento), e a rota `change-password` é pública no proxy. A segurança depende de o Lara exigir outra prova de identidade nesse caso.

> [!NOTA]
> O token do sócio fica legível pelo navegador em `/api/auth/session`. É o comportamento atual; a aprovação de compras e o painel foram feitos de outro jeito justamente para evitar isso.
