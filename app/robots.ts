/**
 * robots.txt do site.
 *
 * Só existe para tirar dos buscadores as páginas abertas por link de e-mail: a
 * assinatura remota, o pedido de ingresso do não sócio e o Termo de Menores
 * (as páginas também vão com `X-Robots-Tag`). O link fixo do evento é
 * divulgado pelo clube, mas não precisa estar em buscador. O robots.txt só vale na raiz do domínio, servida pela
 * instância de produção; por isso os caminhos da homologação (/homolog/…)
 * entram aqui também.
 */

import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      disallow: [
        '/assinar',
        '/homolog/assinar',
        '/ingressos/pedido',
        '/homolog/ingressos/pedido',
        '/termo-menores',
        '/homolog/termo-menores',
      ],
    },
  };
}
