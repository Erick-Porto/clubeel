/**
 * Termo de Menores (/termo-menores/**): autorização para um menor de idade
 * entrar num evento do clube. Toda regra é da Lara; aqui só ficam as telas.
 *
 * As páginas mostram nome, CPF, fotos e documentos de menores e dos pais: fora
 * de buscadores (metadata abaixo + X-Robots-Tag no next.config.ts + robots.txt),
 * sem cache e sem Referer. Nenhum script de terceiro.
 */

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Termo de Menores | Clube dos Funcionários',
  description: 'Autorização para menores de idade nos eventos do Clube dos Funcionários.',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
};

export default function TermoMenoresLayout({ children }: { children: React.ReactNode }) {
  return children;
}
