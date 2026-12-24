/**
 * Login do sócio no caminho "Sou sócio" do link fixo do evento.
 *
 * O JWT da Lara do sócio mora no JWT do NextAuth (cookie httpOnly). O servidor o
 * lê aqui e o manda no header `Session`, como o proxy das reservas faz — o
 * navegador nunca o vê. Separado de servidor.ts para a área da entrada (equipe)
 * não carregar nada do NextAuth.
 */

import { getServerSession } from 'next-auth';
import { authOptions } from '../../pages/api/auth/[...nextauth]';

export async function sessaoDoSocio(): Promise<string | null> {
  try {
    const sessao = (await getServerSession(authOptions)) as { accessToken?: unknown } | null;
    return typeof sessao?.accessToken === 'string' && sessao.accessToken ? sessao.accessToken : null;
  } catch {
    return null;
  }
}
