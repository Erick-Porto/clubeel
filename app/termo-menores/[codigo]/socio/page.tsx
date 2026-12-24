'use client';

/**
 * /termo-menores/{codigo}/socio — caminho do sócio (login do site).
 *
 * Protegida pelo middleware: sem sessão, o login volta para cá. A Lara decide
 * pelo `Session` (o servidor do site o põe; o navegador nunca o vê) se quem
 * entrou é o titular ou o cônjuge do título — só o pai ou a mãe pelo login — e
 * devolve os filhos menores, quem já está autorizado e o que falta no cadastro.
 *
 *  - 403 `forbidden`: mostra o `error` e leva ao formulário sem login.
 *  - `login_required` (400/401 da Lara): o login venceu — sai e entra de novo.
 *  - Sucesso: o servidor grava o cookie da assinatura e a página abre /assinar.
 */

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useSearchParams } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { faCircleCheck, faCircleInfo, faTriangleExclamation, faUserLock } from '@fortawesome/free-solid-svg-icons';
import ui from '../../../../styles/ui.module.css';
import styles from '../../../../styles/termo-menores.module.css';
import { Loading } from '../../../components/Common/loading';
import { Note } from '../../../components/UI/ui';
import { comBase } from '../../../../utils/base-path';
import { maskCpf } from '../../../../utils/social';
import CascaEvento from '../../componentes/casca-evento';
import Campo from '../../componentes/campo';
import EscolhaParentesco from '../../componentes/escolha-parentesco';
import EscolhaTipo, { tipoDaUrl } from '../../componentes/escolha-tipo';
import { chamar, errosPorCampo } from '../../cliente';
import type { DadosDoSocio, Parentesco, Recusa, TermoGerado, Tipo } from '../../tipos';

export default function SocioPage() {
  return (
    <Suspense fallback={<Loading />}>
      <CaminhoDoSocio />
    </Suspense>
  );
}

function CaminhoDoSocio() {
  const params = useParams<{ codigo: string }>();
  const codigo = String(params?.codigo ?? '');
  const pathname = usePathname();
  const busca = useSearchParams();
  const base = `/termo-menores/${encodeURIComponent(codigo)}`;
  const api = `/termo-menores/api/eventos/${encodeURIComponent(codigo)}/socio`;

  const [dados, setDados] = useState<DadosDoSocio | null>(null);
  const [recusa, setRecusa] = useState<Recusa | null>(null);

  const [tipo, setTipo] = useState<Tipo | null>(tipoDaUrl(busca?.get('com') ?? null));
  const [parentesco, setParentesco] = useState<Parentesco | null>(null);
  const [menorId, setMenorId] = useState<number | null>(null);
  const [email, setEmail] = useState('');
  const [rg, setRg] = useState('');
  const [menorCpf, setMenorCpf] = useState('');
  const [menorRg, setMenorRg] = useState('');
  const [acompNome, setAcompNome] = useState('');
  const [acompCpf, setAcompCpf] = useState('');

  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});

  const entrarDeNovo = useCallback(async () => {
    // O NextAuth ainda acha que há sessão; sai e volta ao login com o retorno para cá.
    const volta = `${pathname ?? base + '/socio'}${busca?.toString() ? `?${busca.toString()}` : ''}`;
    await signOut({ callbackUrl: comBase(`/login?callbackUrl=${encodeURIComponent(volta)}`), redirect: true });
  }, [pathname, busca, base]);

  const carregar = useCallback(async () => {
    setRecusa(null);
    const r = await chamar<DadosDoSocio>(api);
    if (r.ok) {
      setDados(r.data);
      setParentesco(r.data.responsible?.relationship ?? null);
      const livres = (r.data.minors ?? []).filter((m) => !m.authorized);
      if (livres.length === 1) setMenorId(livres[0].id);
      if (!r.data.companion_available) setTipo('responsavel');
      return;
    }
    if (r.recusa.reason === 'login_required') {
      await entrarDeNovo();
      return;
    }
    setRecusa(r.recusa);
  }, [api, entrarDeNovo]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const menor = useMemo(() => dados?.minors.find((m) => m.id === menorId) ?? null, [dados, menorId]);

  if (recusa) {
    const proibido = recusa.reason === 'forbidden';
    return (
      <CascaEvento titulo={proibido ? 'Pelo login, só o pai ou a mãe' : 'Não foi possível abrir'} voltar={base}>
        <div className={styles.coluna}>
          <Note tone={proibido ? 'warn' : 'danger'} icon={proibido ? faUserLock : faTriangleExclamation}>
            {recusa.error}
          </Note>
          {proibido || recusa.reason === 'not_found' ? (
            <Link
              href={`${base}/formulario${tipo ? `?com=${tipo}` : ''}`}
              className={`${ui.btn} ${ui.btnPrimary}`}
              data-testid="ir-formulario"
            >
              Preencher o formulário sem login
            </Link>
          ) : (
            <button type="button" className={`${ui.btn} ${ui.btnSecondary}`} onClick={() => void carregar()}>
              Tentar de novo
            </button>
          )}
        </div>
      </CascaEvento>
    );
  }

  if (!dados) return <Loading />;

  const faltaResp = dados.responsible?.missing ?? [];
  const faltaMenor = menor?.missing ?? [];
  const tipoFinal: Tipo | null = dados.companion_available ? tipo : 'responsavel';
  const todosAutorizados = dados.minors.length > 0 && dados.minors.every((m) => m.authorized);
  const podeEnviar = Boolean(parentesco && menorId && tipoFinal && !enviando);

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    if (!podeEnviar) return;
    setEnviando(true);
    setErro(null);
    setErros({});

    const r = await chamar<TermoGerado>(api, {
      method: 'POST',
      json: {
        minor_id: menorId,
        relationship: parentesco,
        kind: tipoFinal,
        email: faltaResp.includes('email') ? email : null,
        rg: faltaResp.includes('rg') ? rg : null,
        minor_cpf: faltaMenor.includes('cpf') ? menorCpf : null,
        minor_rg: faltaMenor.includes('rg') ? menorRg : null,
        companion: tipoFinal === 'acompanhante' ? { name: acompNome, cpf: acompCpf } : null,
      },
    });

    if (r.ok) {
      // O cookie da assinatura já foi gravado pelo servidor; o token não passa por aqui.
      window.location.assign(comBase('/assinar'));
      return;
    }
    setEnviando(false);
    if (r.recusa.reason === 'login_required') {
      await entrarDeNovo();
      return;
    }
    setErro(r.recusa.error);
    setErros(errosPorCampo(r.recusa));
  }

  return (
    <CascaEvento titulo={dados.event.name} lead={dados.event.period_label} voltar={base}>
      <form className={styles.coluna} onSubmit={enviar} noValidate>
        {dados.companion_available && <EscolhaTipo valor={tipo} aoMudar={setTipo} />}

        <EscolhaParentesco
          valor={parentesco}
          aoMudar={setParentesco}
          titulo={`${dados.responsible.name}, você é o pai ou a mãe?`}
          erro={erros.relationship}
        />

        <fieldset className={styles.grupo}>
          <legend>Qual filho vai ao evento?</legend>
          {dados.minors.length === 0 && (
            <Note tone="info" icon={faCircleInfo}>
              Não há filhos menores de idade no seu título.
            </Note>
          )}
          <div className={styles.opcoesLista}>
            {dados.minors.map((m) => (
              <label key={m.id} className={`${styles.opcao} ${m.authorized ? styles.opcaoDesligada : ''}`}>
                <input
                  type="radio"
                  name="menor"
                  disabled={m.authorized}
                  checked={menorId === m.id}
                  onChange={() => setMenorId(m.id)}
                />
                <span className={styles.opcaoTexto}>
                  <strong>{m.name}</strong>
                  <span className={styles.opcaoApoio}>
                    {m.age} {m.age === 1 ? 'ano' : 'anos'}
                    {m.authorized ? ' · Já autorizado ✓' : ''}
                  </span>
                </span>
              </label>
            ))}
          </div>
          {erros.minor_id && <span className={styles.erroCampo}>{erros.minor_id}</span>}
          {todosAutorizados && (
            <Note tone="ok" icon={faCircleCheck}>
              Todos os seus filhos menores já estão autorizados neste evento.
            </Note>
          )}
        </fieldset>

        {(faltaResp.includes('email') || faltaResp.includes('rg')) && (
          <fieldset className={styles.grupo}>
            <legend>Seus dados</legend>
            <div className={styles.camposGrade}>
              {faltaResp.includes('email') && (
                <Campo
                  id="socio-email"
                  rotulo="Seu e-mail (para onde vai o comprovante)"
                  type="email"
                  autoComplete="email"
                  required
                  cheio
                  valor={email}
                  aoMudar={setEmail}
                  erro={erros.email}
                />
              )}
              {faltaResp.includes('rg') && (
                <Campo id="socio-rg" rotulo="Seu RG (opcional)" valor={rg} aoMudar={setRg} erro={erros.rg} />
              )}
            </div>
          </fieldset>
        )}

        {menor && (faltaMenor.includes('cpf') || faltaMenor.includes('rg')) && (
          <fieldset className={styles.grupo}>
            <legend>Dados de {menor.name}</legend>
            <div className={styles.camposGrade}>
              {faltaMenor.includes('cpf') && (
                <Campo
                  id="menor-cpf"
                  rotulo="CPF do menor (opcional)"
                  inputMode="numeric"
                  className={styles.mono}
                  placeholder="000.000.000-00"
                  valor={menorCpf}
                  aoMudar={(v) => setMenorCpf(maskCpf(v))}
                  erro={erros.minor_cpf}
                />
              )}
              {faltaMenor.includes('rg') && (
                <Campo
                  id="menor-rg"
                  rotulo="RG do menor (opcional)"
                  valor={menorRg}
                  aoMudar={setMenorRg}
                  erro={erros.minor_rg}
                />
              )}
            </div>
          </fieldset>
        )}

        {tipoFinal === 'acompanhante' && (
          <fieldset className={styles.grupo}>
            <legend>Acompanhante</legend>
            <p className={styles.apoio}>Ele assina na entrada do evento, com um documento com foto.</p>
            <div className={styles.camposGrade}>
              <Campo
                id="acomp-nome"
                rotulo="Nome completo do acompanhante"
                autoComplete="off"
                required
                cheio
                valor={acompNome}
                aoMudar={setAcompNome}
                erro={erros['companion.name']}
              />
              <Campo
                id="acomp-cpf"
                rotulo="CPF do acompanhante"
                inputMode="numeric"
                className={styles.mono}
                placeholder="000.000.000-00"
                required
                valor={acompCpf}
                aoMudar={(v) => setAcompCpf(maskCpf(v))}
                erro={erros['companion.cpf']}
              />
            </div>
          </fieldset>
        )}

        {erro && (
          <div role="alert">
            <Note tone="danger" icon={faTriangleExclamation}>
              {erro}
            </Note>
          </div>
        )}

        <button type="submit" className={`${ui.btn} ${ui.btnPrimary}`} disabled={!podeEnviar} data-testid="gerar-termo">
          {enviando ? 'Gerando o termo…' : 'Gerar o termo e assinar'}
        </button>
      </form>
    </CascaEvento>
  );
}
