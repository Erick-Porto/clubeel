/**
 * POST /termo-menores/entrada/api/parear → Lara `POST entrada/parear`.
 *
 * Corpo: `{ payload }` (o que veio depois do `#` do QR gerado no Lara) ou
 * `{ code }` (código de 8 letras/números, digitado). O `device_token` que a
 * Lara devolve fica SÓ no cookie httpOnly do aparelho (path
 * /termo-menores/entrada, SameSite=Strict, até `device.expires_at`); o
 * navegador recebe só `device` (nome e validade).
 */

import { NextRequest } from 'next/server';
import { gravarAparelho, lerJson, repassar, texto } from '../../../servidor';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const enviado = await lerJson(request);
  const payload = texto(enviado.payload, 2000);
  const code = texto(enviado.code, 20);
  const corpo = payload ? { payload } : { code };

  return repassar(request, 'entrada/parear', { method: 'POST', json: corpo }, {
    ajustar: (resposta, res) => {
      const device = (resposta.device ?? null) as { expires_at?: unknown } | null;
      if (typeof resposta.device_token === 'string' && resposta.device_token) {
        gravarAparelho(res, resposta.device_token, device?.expires_at);
      }
      return { device };
    },
  });
}
