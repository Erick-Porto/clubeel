/**
 * Ponta a ponta do Termo de Menores contra a Lara falsa (lara-falsa-termo.mjs).
 *
 * Cobre: link aberto/fechado/inexistente; sócio pai/mãe, sócio recusado
 * (403 → formulário), filho já autorizado; declarado com código certo, errado,
 * 5 erros, vencido e "outro filho" sem código; acompanhante; ida à /assinar
 * (com o aviso na tela final e "Tirar foto" nos anexos); pareamento por hash e
 * por código; operador; busca por código (o mesmo caminho do QR), por nome e
 * vazia; cartão autorizado, aguardando e conferido; anexos com imagem e PDF de
 * várias páginas; assinatura do acompanhante e volta ao cartão;
 * `device_unpaired`; volta à busca por ociosidade; nada de dado pessoal na URL;
 * headers sem cache e sem indexação.
 *
 * Não cobre a leitura do QR pela câmera (o Chromium de teste mostra um padrão
 * fixo, não um QR): o texto lido segue pelo mesmo `buscar` que o digitado.
 */

import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { encode } from 'next-auth/jwt';

const LARA = 'http://127.0.0.1:4010';
const CODIGO = 'k7m2xq9pab';
const PAYLOAD = 'LARA-PAIR:v1:segredo-de-teste';
const CPF_ASSINATURA = '529.982.247-25';
const CPF_MAE = '111.444.777-35';
const NOME_MAE = 'Mariana Teste Lima';
const NOME_MENOR = 'Theo Andrade Lima';

interface RegistroTermo {
  metodo: string;
  rota: string;
  autorizacao?: string;
  ip: string | null;
  navegador: boolean;
  session: string | null;
  aparelho: string | null;
  q: string | null;
  corpo: Record<string, unknown>;
}

async function cenario(request: APIRequestContext, termo: Record<string, unknown> = {}, assinatura: Record<string, unknown> = {}) {
  const res = await request.post(`${LARA}/__cenario`, { data: { semFormulario: true, semAnexos: true, ...assinatura, termo } });
  expect(res.ok()).toBe(true);
}

async function registro(request: APIRequestContext): Promise<RegistroTermo[]> {
  return (await request.get(`${LARA}/__registro-termo`)).json();
}

/** Cookie de sessão do NextAuth com o JWT da Lara falsa (segredo do playwright.config). */
async function entrarComoSocio(page: Page) {
  const valor = await encode({
    token: { sub: '1', id: '1', name: 'Carla Mendes Rocha', accessToken: 'jwt-socio-teste' },
    secret: 'segredo-nextauth-teste',
  });
  await page.context().addCookies([
    { name: 'next-auth.session-token', value: valor, domain: '127.0.0.1', path: '/', httpOnly: true, sameSite: 'Lax' },
  ]);
}

/** Toda URL pedida pelo navegador, para conferir que nenhum dado pessoal vai nela. */
function vigiarUrls(page: Page): string[] {
  const urls: string[] = [];
  page.on('request', (r) => urls.push(decodeURIComponent(r.url())));
  return urls;
}

async function pedirCodigo(page: Page) {
  await page.locator('#decl-email').fill('mae@example.com');
  await page.getByRole('button', { name: 'Receber o código' }).click();
  await expect(page.getByText('m***e@example.com')).toBeVisible();
}

async function preencherDeclarado(page: Page, menor = NOME_MENOR) {
  await page.locator('#resp-nome').fill(NOME_MAE);
  await page.locator('#resp-cpf').fill(CPF_MAE);
  await page.getByText('Sou a mãe').click();
  await page.locator('#menor-nome').fill(menor);
  await page.locator('#menor-nascimento').fill('2013-05-20');
}

/** Assinatura simples na /assinar falsa (sem perguntas, sem anexos). */
async function assinarNaArea(page: Page) {
  await page.getByRole('button', { name: 'Começar' }).click();
  await page.locator('#cpf').fill(CPF_ASSINATURA);
  await page.getByRole('button', { name: 'Confirmar CPF' }).click();
  await expect(page.getByRole('heading', { name: 'Leia o documento' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Página 3 de 3' })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByTestId('fim-leitura')).toBeVisible();
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Li o documento, continuar' }).click();
  await page.getByText('Li e aceito os termos do documento.').click();
  await page.getByText(/Autorizo a captura da minha imagem/).click();
  await page.getByRole('button', { name: 'Continuar para a assinatura' }).click();
  const caixa = (await page.getByTestId('quadro').boundingBox())!;
  await page.mouse.move(caixa.x + 20, caixa.y + caixa.height / 2);
  await page.mouse.down();
  await page.mouse.move(caixa.x + caixa.width - 20, caixa.y + caixa.height / 3, { steps: 40 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sua foto' })).toBeVisible();
  await page.getByRole('button', { name: 'Tirar foto' }).click();
  await expect(page.getByRole('img', { name: 'Sua foto' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Usar esta foto e assinar' }).click();
}

async function parear(page: Page) {
  await page.goto(`/termo-menores/entrada/parear#${PAYLOAD}`);
  await expect(page).toHaveURL(/\/termo-menores\/entrada$/);
}

async function parearEOperar(page: Page) {
  await parear(page);
  await page.locator('#op-nome').fill('Paula Portaria');
  await page.locator('#op-cpf').fill(CPF_ASSINATURA);
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect(page.getByTestId('operador')).toHaveText('Paula Portaria');
}

async function buscar(page: Page, texto: string) {
  await page.getByRole('searchbox', { name: 'Código, nome ou CPF' }).fill(texto);
  await page.getByRole('button', { name: 'Buscar' }).click();
}

/* ========================================================================== */

test.describe('link fixo do evento', () => {
  test('aberto: explica, pergunta com quem vai e leva o tipo aos dois caminhos', async ({ page, request }) => {
    await cenario(request);
    await page.goto(`/termo-menores/${CODIGO}`);
    await expect(page.getByRole('heading', { name: 'OKTOBERPET 2026' })).toBeVisible();
    await expect(page.getByText('Só o pai ou a mãe')).toBeVisible();
    await expect(page.getByText('O menor vai com quem?')).toBeVisible();
    await expect(page.getByRole('button', { name: /Sou sócio/ })).toBeDisabled();

    await page.getByText('Com outro adulto (acompanhante)').click();
    await expect(page.getByTestId('caminho-socio')).toHaveAttribute('href', `/termo-menores/${CODIGO}/socio?com=acompanhante`);
    await expect(page.getByTestId('caminho-declarado')).toHaveAttribute(
      'href',
      `/termo-menores/${CODIGO}/formulario?com=acompanhante`
    );
  });

  test('sem acompanhante no evento: não pergunta', async ({ page, request }) => {
    await cenario(request, { semAcompanhante: true });
    await page.goto(`/termo-menores/${CODIGO}`);
    await expect(page.getByTestId('caminho-declarado')).toHaveAttribute('href', /com=responsavel/);
    await expect(page.getByText('O menor vai com quem?')).toHaveCount(0);
  });

  test('fechado: "não está mais aberto", sem formulário', async ({ page, request }) => {
    await cenario(request, { fechado: true });
    await page.goto(`/termo-menores/${CODIGO}`);
    await expect(page.getByText('não está mais aberto')).toBeVisible();
    await expect(page.getByTestId('caminho-declarado')).toHaveCount(0);
  });

  test('ainda não abriu: mostra a data de abertura', async ({ page, request }) => {
    await cenario(request, { naoAbriu: true });
    await page.goto(`/termo-menores/${CODIGO}`);
    await expect(page.getByText('abre no site em 01/08/2026')).toBeVisible();
  });

  test('inexistente: "link não encontrado"', async ({ page, request }) => {
    await cenario(request);
    await page.goto('/termo-menores/zzzz9999');
    await expect(page.getByRole('heading', { name: 'Link não encontrado' })).toBeVisible();
  });

  test('headers: noindex e no-store em páginas e rotas; robots.txt', async ({ request }) => {
    for (const caminho of [
      `/termo-menores/${CODIGO}`,
      `/termo-menores/${CODIGO}/formulario`,
      `/termo-menores/api/eventos/${CODIGO}`,
      '/termo-menores/entrada/parear',
      '/termo-menores/entrada/api/estado',
    ]) {
      const h = (await request.get(caminho, { maxRedirects: 0 })).headers();
      expect(h['x-robots-tag'], caminho).toBe('noindex, nofollow');
      expect(h['cache-control'], caminho).toContain('no-store');
    }
    expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /termo-menores');
  });
});

test.describe('caminho do sócio', () => {
  test('sem login: vai ao login e volta para o termo', async ({ page, request }) => {
    await cenario(request);
    await page.goto(`/termo-menores/${CODIGO}/socio?com=responsavel`);
    await expect(page).toHaveURL(/\/login\?callbackUrl=/);
    expect(decodeURIComponent(page.url())).toContain(`/termo-menores/${CODIGO}/socio`);
  });

  test('pai ou mãe: confirma, escolhe o filho livre, informa o e-mail e vai assinar', async ({ page, request }) => {
    await cenario(request, { autorizados: ['Lucas Mendes Rocha'] });
    await entrarComoSocio(page);
    await page.goto(`/termo-menores/${CODIGO}/socio?com=responsavel`);

    await expect(page.getByText('Carla Mendes Rocha, você é o pai ou a mãe?')).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Sou a mãe' })).toBeChecked();
    const lucas = page.getByRole('radio', { name: /Lucas Mendes Rocha/ });
    await expect(lucas).toBeDisabled();
    await expect(page.getByText(/Já autorizado ✓/)).toBeVisible();
    // Só um livre: já vem marcado. Faltam e-mail e RG do responsável e CPF/RG do menor.
    await expect(page.getByRole('radio', { name: /Bia Mendes Rocha/ })).toBeChecked();
    await expect(page.locator('#menor-cpf')).toBeVisible();

    await page.getByText('Sou o pai').click();
    await page.locator('#socio-email').fill('carla@example.com');
    await page.getByTestId('gerar-termo').click();
    await expect(page).toHaveURL(/\/assinar$/);
    await expect(page.getByRole('button', { name: 'Começar' })).toBeVisible();

    const post = (await registro(request)).find((r) => r.metodo === 'POST' && r.rota === 'eventos/{codigo}/socio')!;
    expect(post.session).toBe('jwt-socio-teste');
    expect(post.autorizacao).toBe('Bearer token-termo-teste');
    expect(post.ip).toBe('203.0.113.7');
    expect(post.corpo).toMatchObject({ minor_id: 11, relationship: 'pai', kind: 'responsavel', email: 'carla@example.com' });

    // O token da assinatura só existe no cookie httpOnly da /assinar.
    const link = (await page.context().cookies()).find((c) => c.name === 'assinatura_link')!;
    expect(link.httpOnly).toBe(true);
    expect(link.path).toBe('/assinar');
  });

  test('não é titular nem cônjuge (403): mostra o error e leva ao formulário sem login', async ({ page, request }) => {
    await cenario(request, { socioProibido: true });
    await entrarComoSocio(page);
    await page.goto(`/termo-menores/${CODIGO}/socio?com=responsavel`);
    await expect(page.getByText('Pelo login, só o titular ou o cônjuge')).toBeVisible();
    await page.getByTestId('ir-formulario').click();
    await expect(page).toHaveURL(new RegExp(`/termo-menores/${CODIGO}/formulario\\?com=responsavel`));
    await expect(page.getByRole('button', { name: 'Receber o código' })).toBeVisible();
  });
});

test.describe('caminho declarado', () => {
  test('código certo → /assinar; no fim, o aviso do comprovante; nada pessoal na URL', async ({ page, request }) => {
    await cenario(request);
    const urls = vigiarUrls(page);
    await page.goto(`/termo-menores/${CODIGO}/formulario?com=responsavel`);
    await pedirCodigo(page);

    const verificacao = (await page.context().cookies()).find((c) => c.name === 'termo_menores_verificacao')!;
    expect(verificacao.httpOnly).toBe(true);
    expect(verificacao.sameSite).toBe('Strict');
    expect(verificacao.path).toBe('/termo-menores');

    await preencherDeclarado(page);
    await expect(page.getByText(/anexar o seu documento com foto e o documento do menor/)).toBeVisible();
    await page.locator('#codigo-email').fill('123456');
    await page.getByTestId('enviar-declarado').click();
    await expect(page).toHaveURL(/\/assinar$/);

    await assinarNaArea(page);
    await expect(page.getByTestId('aviso-termo')).toHaveText(
      'Pronto. O comprovante com o QR Code para a entrada chega no seu e-mail.'
    );
    await expect(page.getByTestId('aviso-acompanhante')).toHaveCount(0);

    const declarado = (await registro(request)).find((r) => r.rota === 'eventos/{codigo}/declarado')!;
    expect(declarado.corpo).toMatchObject({
      code: '123456',
      kind: 'responsavel',
      responsible: { name: NOME_MAE, relationship: 'mae' },
      minor: { name: NOME_MENOR, birth_date: '2013-05-20' },
      companion: null,
    });
    expect(String(declarado.corpo.verification)).toHaveLength(40);

    for (const url of urls) {
      for (const pessoal of [NOME_MAE, NOME_MENOR, CPF_MAE, CPF_MAE.replace(/\D/g, ''), 'mae@example.com', 'ver0']) {
        expect(url, url).not.toContain(pessoal);
      }
    }
  });

  test('com acompanhante: pede nome e CPF dele e avisa que ele assina na entrada', async ({ page, request }) => {
    await cenario(request);
    await page.goto(`/termo-menores/${CODIGO}/formulario?com=acompanhante`);
    await pedirCodigo(page);
    await preencherDeclarado(page);
    await page.locator('#acomp-nome').fill('Joana Vizinha');
    await page.locator('#acomp-cpf').fill(CPF_ASSINATURA);
    await page.locator('#codigo-email').fill('123456');
    await page.getByTestId('enviar-declarado').click();
    await expect(page).toHaveURL(/\/assinar$/);
    const declarado = (await registro(request)).find((r) => r.rota === 'eventos/{codigo}/declarado')!;
    expect(declarado.corpo).toMatchObject({ kind: 'acompanhante', companion: { name: 'Joana Vizinha' } });

    await assinarNaArea(page);
    await expect(page.getByTestId('aviso-acompanhante')).toHaveText(
      'O acompanhante assina na entrada do evento, com um documento com foto.'
    );
  });

  test('código errado: mostra quantas faltam e mantém o formulário', async ({ page, request }) => {
    await cenario(request);
    await page.goto(`/termo-menores/${CODIGO}/formulario?com=responsavel`);
    await pedirCodigo(page);
    await preencherDeclarado(page);
    await page.locator('#codigo-email').fill('000000');
    await page.getByTestId('enviar-declarado').click();
    await expect(page.getByText('Código errado. Restam 4 tentativas.').first()).toBeVisible();
    await expect(page.locator('#resp-nome')).toHaveValue(NOME_MAE);
    await expect(page.locator('#menor-nome')).toHaveValue(NOME_MENOR);
  });

  test('5 códigos errados: volta ao passo do e-mail', async ({ page, request }) => {
    await cenario(request);
    await page.goto(`/termo-menores/${CODIGO}/formulario?com=responsavel`);
    await pedirCodigo(page);
    await preencherDeclarado(page);
    for (let i = 0; i < 5; i += 1) {
      await page.locator('#codigo-email').fill('000000');
      await page.getByTestId('enviar-declarado').click();
      if (i < 4) await expect(page.getByText(`Restam ${4 - i} tentativas`).first()).toBeVisible();
    }
    await expect(page.getByRole('button', { name: 'Receber o código' })).toBeVisible();
    await expect(page.getByText('Código errado 5 vezes.')).toBeVisible();
  });

  test('código vencido (409): mostra o error e oferece pedir outro', async ({ page, request }) => {
    await cenario(request, { codigoVencido: true });
    await page.goto(`/termo-menores/${CODIGO}/formulario?com=responsavel`);
    await pedirCodigo(page);
    await preencherDeclarado(page);
    await page.locator('#codigo-email').fill('123456');
    await page.getByTestId('enviar-declarado').click();
    await expect(page.getByText('O código venceu. Peça outro.')).toBeVisible();
    await page.getByRole('button', { name: 'Receber um novo código' }).click();
    await expect(page.getByRole('button', { name: 'Receber o código' })).toBeVisible();
  });

  test('outro filho: sem novo código; o mesmo menor de novo é recusado (409)', async ({ page, request }) => {
    await cenario(request);
    await page.goto(`/termo-menores/${CODIGO}/formulario?com=responsavel`);
    await pedirCodigo(page);
    await preencherDeclarado(page);
    await page.locator('#codigo-email').fill('123456');
    await page.getByTestId('enviar-declarado').click();
    await expect(page).toHaveURL(/\/assinar$/);

    await page.goto(`/termo-menores/${CODIGO}/formulario?com=responsavel`);
    await expect(page.getByText('Seu e-mail já foi confirmado')).toBeVisible();
    await expect(page.locator('#codigo-email')).toHaveCount(0);

    await preencherDeclarado(page);
    await page.getByTestId('enviar-declarado').click();
    await expect(page.getByText('Este menor já está autorizado no evento.')).toBeVisible();

    await page.locator('#menor-nome').fill('Irmã Andrade Lima');
    await page.getByTestId('enviar-declarado').click();
    await expect(page).toHaveURL(/\/assinar$/);
    const envios = (await registro(request)).filter((r) => r.rota === 'eventos/{codigo}/declarado');
    expect(envios.at(-1)!.corpo.code).toBeNull();
  });
});

test.describe('anexos por foto na /assinar', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('o termo leva à /assinar e a etapa de anexos oferece "Tirar foto" com a câmera traseira', async ({ page, request }) => {
    await cenario(request, {}, { semAnexos: false });
    await page.goto(`/termo-menores/${CODIGO}/formulario?com=responsavel`);
    await pedirCodigo(page);
    await preencherDeclarado(page);
    await page.locator('#codigo-email').fill('123456');
    await page.getByTestId('enviar-declarado').click();
    await expect(page).toHaveURL(/\/assinar$/);
    await page.getByRole('button', { name: 'Começar' }).click();
    await page.locator('#cpf').fill(CPF_ASSINATURA);
    await page.getByRole('button', { name: 'Confirmar CPF' }).click();
    await expect(page.getByRole('heading', { name: 'Anexe os documentos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tirar foto' }).first()).toBeVisible();
    await expect(page.locator('input[type=file][capture=environment]').first()).toBeAttached();
  });
});

/* ========================================================================== */

test.describe('entrada: pareamento e operador', () => {
  test('sem pareamento: vai para a tela de pareamento', async ({ page, request }) => {
    await cenario(request);
    await page.goto('/termo-menores/entrada');
    await expect(page).toHaveURL(/\/termo-menores\/entrada\/parear$/);
    await expect(page.getByRole('heading', { name: 'Parear este aparelho' })).toBeVisible();
  });

  test('por hash: o segredo vai no corpo, sai da barra e vira cookie httpOnly Strict', async ({ page, request }) => {
    await cenario(request);
    const urls = vigiarUrls(page);
    await parear(page);
    expect(page.url()).not.toContain('#');
    expect(await page.evaluate(() => window.location.hash)).toBe('');
    const cookie = (await page.context().cookies()).find((c) => c.name === 'termo_menores_aparelho')!;
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe('Strict');
    expect(cookie.path).toBe('/termo-menores/entrada');
    expect((await registro(request)).find((r) => r.rota === 'entrada/parear')!.corpo).toEqual({ payload: PAYLOAD });
    // O `#` nunca vai a servidor nenhum.
    expect(urls.filter((u) => u.includes('segredo-de-teste'))).toEqual([]);
  });

  test('por código; código errado pede para gerar outro', async ({ page, request }) => {
    await cenario(request);
    await page.goto('/termo-menores/entrada/parear');
    await page.locator('#codigo-pareamento').fill('ZZZZ9999');
    await page.getByRole('button', { name: 'Parear' }).click();
    await expect(page.getByText(/Gere outro no Lara/)).toBeVisible();
    await page.locator('#codigo-pareamento').fill('AB12CD34');
    await page.getByRole('button', { name: 'Parear' }).click();
    await expect(page).toHaveURL(/\/termo-menores\/entrada$/);
    await expect(page.getByRole('heading', { name: 'Quem vai conferir?' })).toBeVisible();
  });

  test('operador: nome no topo, "Trocar" volta ao formulário', async ({ page, request }) => {
    await cenario(request);
    await parearEOperar(page);
    await expect(page.getByText('14:30')).toBeVisible(); // hora do servidor, não do aparelho
    await page.getByRole('button', { name: 'Trocar' }).click();
    await expect(page.getByRole('heading', { name: 'Quem vai conferir?' })).toBeVisible();
  });

  test('sem evento hoje', async ({ page, request }) => {
    await cenario(request, { semEvento: true });
    await parearEOperar(page);
    await expect(page.getByText('Não há evento com Termo de Menores hoje.')).toBeVisible();
  });

  test('device_unpaired em qualquer tela: apaga o cookie e volta ao pareamento', async ({ page, request }) => {
    await cenario(request);
    await parearEOperar(page);
    await cenario(request); // a Lara esquece o aparelho
    await buscar(page, 'Mendes');
    await expect(page).toHaveURL(/\/termo-menores\/entrada\/parear$/);
    expect((await page.context().cookies()).find((c) => c.name === 'termo_menores_aparelho')).toBeUndefined();
  });
});

test.describe('entrada: busca e cartão', () => {
  test('por nome: lista com situação; vazia: "nenhum termo"; busca nunca na URL', async ({ page, request }) => {
    await cenario(request);
    const urls = vigiarUrls(page);
    await parearEOperar(page);
    await buscar(page, 'Mendes');
    const lista = page.getByTestId('resultados');
    await expect(lista.getByRole('button')).toHaveCount(3);
    await expect(lista.getByText('Aguardando a assinatura do acompanhante (na entrada)')).toBeVisible();
    await buscar(page, 'zzz');
    await expect(page.getByText('Nenhum termo encontrado hoje.')).toBeVisible();
    expect(urls.filter((u) => u.includes('Mendes') || u.includes('zzz'))).toEqual([]);
    expect((await registro(request)).find((r) => r.rota === 'entrada/buscar')!.q).toBe('Mendes');
  });

  test('código do QR: abre o cartão direto; Conferido com confirmação', async ({ page, request }) => {
    await cenario(request);
    await parearEOperar(page);
    await buscar(page, 'LARA-TM:AUT00001');
    await expect(page.getByTestId('faixa')).toContainText('AUTORIZADO');
    await expect(page.getByTestId('foto-responsavel')).toBeVisible();
    await page.getByTestId('conferir').click();
    await page.getByTestId('confirmar-conferido').click();
    await expect(page.getByTestId('conferido')).toHaveText('Conferido por Paula Portaria às 14:30');
    await expect(page.getByTestId('conferir')).toHaveCount(0);
  });

  test('cartão já conferido', async ({ page, request }) => {
    await cenario(request);
    await parearEOperar(page);
    await buscar(page, 'CONF0001');
    await expect(page.getByTestId('conferido')).toHaveText('Conferido por Paula Portaria às 14:05');
  });

  test('anexos: imagem e PDF de várias páginas, em páginas', async ({ page, request }) => {
    await cenario(request);
    await parearEOperar(page);
    await buscar(page, 'AUT00001');
    await expect(page.getByTestId('anexo-posicao')).toHaveText('Anexo 1 de 2');
    await expect(page.getByTestId('anexo-imagem')).toBeVisible();
    await page.getByRole('button', { name: 'Próximo' }).click();
    await expect(page.getByTestId('anexo-posicao')).toHaveText('Anexo 2 de 2');
    await expect(page.getByTestId('anexo-pdf')).toBeVisible();
    await expect(page.getByTestId('pdf-pagina')).toHaveText('Página 1 de 3');
    await page.getByRole('button', { name: 'Próxima página do PDF' }).click();
    await expect(page.getByTestId('pdf-pagina')).toHaveText('Página 2 de 3');
  });

  test('acompanhante: colhe a assinatura neste aparelho e volta ao cartão autorizado', async ({ page, request }) => {
    await cenario(request);
    await parearEOperar(page);
    await buscar(page, 'K7M2XQ9P');
    await expect(page.getByTestId('faixa')).toContainText('Aguardando a assinatura do acompanhante');
    await page.getByTestId('colher-acompanhante').click();
    await expect(page).toHaveURL(/\/assinar$/);
    await expect(page.getByTestId('voltar-cartao')).toBeVisible();

    await assinarNaArea(page);
    await page.getByRole('link', { name: 'Voltar ao cartão do termo' }).last().click();
    await expect(page).toHaveURL(/\/termo-menores\/entrada$/);
    await expect(page.getByTestId('faixa')).toContainText('AUTORIZADO');
    await expect(page.getByTestId('foto-acompanhante')).toBeVisible();
    await expect(page.getByTestId('conferir')).toBeVisible();
  });

  test('2 minutos sem toque: volta à busca e descarta o cartão', async ({ page, request }) => {
    await cenario(request);
    await page.clock.install();
    await parearEOperar(page);
    await buscar(page, 'AUT00001');
    await expect(page.getByTestId('cartao-termo')).toBeVisible();
    await page.clock.fastForward('02:01');
    await expect(page.getByTestId('cartao-termo')).toHaveCount(0);
    await expect(page.getByRole('searchbox', { name: 'Código, nome ou CPF' })).toHaveValue('');
  });
});
