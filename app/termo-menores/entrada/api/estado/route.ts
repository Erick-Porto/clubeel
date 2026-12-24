/**
 * GET /termo-menores/entrada/api/estado → Lara `GET entrada/estado`:
 * aparelho, quem opera, evento do dia e hora do servidor.
 */

import { NextRequest } from 'next/server';
import { lerAparelho, repassar, semAparelho } from '../../../servidor';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const aparelho = lerAparelho(request);
  if (!aparelho) return semAparelho();
  return repassar(request, 'entrada/estado', { method: 'GET', aparelho });
}
