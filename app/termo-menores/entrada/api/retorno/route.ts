/**
 * GET /termo-menores/entrada/api/retorno: o termo a reabrir depois que o
 * acompanhante assinou neste aparelho (cookie gravado ao abrir a assinatura).
 * Lido uma vez só: a resposta já apaga o cookie.
 */

import { NextRequest } from 'next/server';
import { apagarRetorno, json, lerAparelho, lerRetorno, semAparelho } from '../../../servidor';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  if (!lerAparelho(request)) return semAparelho();
  const res = json(200, { receipt_code: lerRetorno(request) });
  apagarRetorno(res);
  return res;
}
