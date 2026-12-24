/**
 * /assinar — a única página da área.
 *
 * Sem o cookie do link (quem digitou o endereço, ou abriu um link quebrado),
 * mostra só "abra o link que você recebeu". Com ele, entrega o fluxo
 * ao componente de cliente, que conversa com as rotas /assinar/api/*.
 *
 * Os cookies são httpOnly: o servidor só diz ao cliente SE existem (para
 * retomar uma sessão aberta depois de recarregar a página), nunca o valor.
 */

import { cookies } from 'next/headers';
import Link from 'next/link';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faLink } from '@fortawesome/free-solid-svg-icons';
import styles from '../../../styles/assinatura.module.css';
import FluxoAssinatura from './componentes/fluxo-assinatura';
import { COOKIE_AVISO, COOKIE_LINK, COOKIE_SESSAO, FORMATO_TOKEN, lerAviso } from './servidor';

export const dynamic = 'force-dynamic';

export default async function AssinarPage() {
  const cookieStore = await cookies();
  const temLink = FORMATO_TOKEN.test(cookieStore.get(COOKIE_LINK)?.value ?? '');
  const temSessao = Boolean(cookieStore.get(COOKIE_SESSAO)?.value);
  // Termo de Menores: muda só o texto da tela final e, no aparelho da entrada,
  // dá à equipe o caminho de volta ao cartão (ver servidor.ts → COOKIE_AVISO).
  const aviso = lerAviso(cookieStore.get(COOKIE_AVISO)?.value);

  if (!temLink) {
    return (
      <section className={`${styles.cartao} ${styles.final}`}>
        <div className={`${styles.finalIcone} ${styles.finalIconeNeutro}`}>
          <FontAwesomeIcon icon={faLink} />
        </div>
        <h1 className={styles.titulo}>Abra o link que você recebeu</h1>
        <p className={styles.lead}>
          Para assinar um documento do clube, use o link que o clube enviou para você. Se estiver trocando de navegador, copie o link inteiro da mensagem e cole na barra de endereço.
        </p>
      </section>
    );
  }

  if (aviso === 'entrada') {
    return (
      <>
        <Link href="/termo-menores/entrada" className={styles.voltarEntrada} data-testid="voltar-cartao">
          <FontAwesomeIcon icon={faArrowLeft} /> Voltar ao cartão do termo
        </Link>
        <FluxoAssinatura temSessao={temSessao} aviso={aviso} />
      </>
    );
  }

  return <FluxoAssinatura temSessao={temSessao} aviso={aviso} />;
}
