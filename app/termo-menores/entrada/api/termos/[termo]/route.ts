/**
 * GET /termo-menores/entrada/api/termos/{termo} → Lara `GET entrada/termos/{termo}`:
 * o cartão do termo (menor, pai/mãe, acompanhante, situação, anexos, conferência).
 */

import { NextRequest } from 'next/server';
import { erroDeFormato, FORMATO_CODIGO_TERMO, lerAparelho, repassar, semAparelho } from '../../../../servidor';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: { params: Promise<{ termo: string }> }) {
  const aparelho = lerAparelho(request);
  if (!aparelho) return semAparelho();
  const { termo } = await context.params;
  if (!FORMATO_CODIGO_TERMO.test(termo ?? '')) return erroDeFormato('Termo não encontrado.');
  return repassar(request, `entrada/termos/${termo}`, { method: 'GET', aparelho });
}
