/**
 * POST /termo-menores/entrada/api/buscar `{ q }` → Lara `GET entrada/buscar?q=…`.
 *
 * O navegador manda a busca no CORPO (POST), não na URL: o texto pode ser um
 * nome ou um CPF, e URL vai parar no log de acesso do nginx e no histórico do
 * navegador. Só a chamada servidor → Lara, na rede interna, leva o `q` na query,
 * como o contrato pede.
 */

import { NextRequest } from 'next/server';
import { lerAparelho, lerJson, repassar, semAparelho, texto } from '../../../servidor';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const aparelho = lerAparelho(request);
  if (!aparelho) return semAparelho();
  const enviado = await lerJson(request);
  return repassar(request, 'entrada/buscar', {
    method: 'GET',
    aparelho,
    query: { q: texto(enviado.q) ?? '' },
  });
}
