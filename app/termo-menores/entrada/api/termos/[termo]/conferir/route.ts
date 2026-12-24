/**
 * POST /termo-menores/entrada/api/termos/{termo}/conferir → Lara
 * `POST entrada/termos/{termo}/conferir`. Devolve o cartão atualizado.
 */

import { NextRequest } from 'next/server';
import { erroDeFormato, FORMATO_CODIGO_TERMO, lerAparelho, repassar, semAparelho } from '../../../../../servidor';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, context: { params: Promise<{ termo: string }> }) {
  const aparelho = lerAparelho(request);
  if (!aparelho) return semAparelho();
  const { termo } = await context.params;
  if (!FORMATO_CODIGO_TERMO.test(termo ?? '')) return erroDeFormato('Termo não encontrado.');
  return repassar(request, `entrada/termos/${termo}/conferir`, { method: 'POST', aparelho, json: {} });
}
