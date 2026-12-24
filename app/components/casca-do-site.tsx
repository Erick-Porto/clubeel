'use client';

/**
 * Provedores do site de reservas (sessão de sócio, carrinho, validador de
 * token) — montados em todo o app, EXCETO na área de assinatura remota.
 *
 * Em /assinar quem chega veio pelo link do e-mail e não tem relação nenhuma
 * com a sessão de sócio. Sem este corte, o `SessionProvider` buscaria
 * /api/auth/session (lendo o login de sócio do navegador) e o `CartProvider`
 * buscaria o carrinho na Lara para um sócio que porventura estivesse logado no
 * mesmo aparelho.
 *
 * `usePathname` vem sem o basePath (/homolog), então a comparação vale nos
 * dois ambientes. Ninguém navega entre a área e o site (não há links), então a
 * troca de árvore nunca acontece no meio de uma visita.
 */

import { usePathname } from 'next/navigation';
import TokenValidator from './Auth/TokenValidator';
import { NextAuthProvider } from './provider';
import { CartProvider } from '../../context/CartContext';

export function areaDeAssinatura(pathname: string | null): boolean {
  return pathname === '/assinar' || (pathname ?? '').startsWith('/assinar/');
}

/**
 * Entrada do evento do Termo de Menores (/termo-menores/entrada): aparelho da
 * equipe, pareado por QR, sem relação com login de sócio. Mesmo corte da
 * /assinar — um sócio logado no mesmo aparelho não pode ter o carrinho buscado
 * nem ser deslogado no meio da fila. (O link fixo do evento,
 * /termo-menores/<codigo>, usa a casca normal: o caminho "Sou sócio" precisa do login.)
 */
export function areaDaEntrada(pathname: string | null): boolean {
  return pathname === '/termo-menores/entrada' || (pathname ?? '').startsWith('/termo-menores/entrada/');
}

export default function CascaDoSite({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (areaDeAssinatura(pathname) || areaDaEntrada(pathname)) return <>{children}</>;

  return (
    <NextAuthProvider>
      <CartProvider>
        <TokenValidator />
        {children}
      </CartProvider>
    </NextAuthProvider>
  );
}
