/**
 * POST /termo-menores/entrada/api/operador → Lara `POST entrada/operador`
 * `{ name, cpf }`: quem está conferindo (também para trocar de pessoa).
 */

import { NextRequest } from 'next/server';
import { lerAparelho, lerJson, repassar, semAparelho, texto } from '../../../servidor';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const aparelho = lerAparelho(request);
  if (!aparelho) return semAparelho();
  const enviado = await lerJson(request);
  return repassar(request, 'entrada/operador', {
    method: 'POST',
    aparelho,
    json: { name: texto(enviado.name), cpf: texto(enviado.cpf, 20) },
  });
}
