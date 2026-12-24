"use client";

/**
 * [v10] "De quem é esta mesa?" — aberta pelo QR Code permanente colado nas
 * mesas do salão (o Lara imprime o QR a partir de `TICKETS_SEAT_LOOKUP_PATH`,
 * que aponta para este caminho). Pública, sem login, pensada para o celular.
 *
 * Por quê: em evento com mesa marcada, às vezes duas pessoas dizem que
 * compraram a mesma mesa. O Lara não vende o mesmo lugar duas vezes no mesmo
 * dia; quase sempre a confusão é de dia (sábado × domingo) ou de mapa (Mesa 12
 * × Bistrô 12). A própria pessoa confere aqui.
 *
 * Três passos numa tela só: evento de hoje → tipo de lugar → número. O QR não
 * muda de evento para evento: a tela sempre começa pelos eventos de hoje (o
 * que é "hoje" — inclusive o baile que passa da meia-noite — quem diz é a
 * Lara). Com um evento ou um tipo só, já vem escolhido.
 *
 * O resultado mostra só o que a Lara manda — de propósito, o primeiro nome +
 * inicial e o final do código do ingresso; nada de CPF, e-mail ou telefone — e
 * não fica guardado: "Consultar de novo" pergunta outra vez.
 */

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faChair,
    faCircleCheck,
    faCircleExclamation,
    faClock,
    faMagnifyingGlass,
    faRotateRight,
    faUser,
} from "@fortawesome/free-solid-svg-icons";
import globalStyle from "../../styles/page.module.css";
import ui from "../../styles/ui.module.css";
import style from "../../styles/mesas.module.css";
import Header from "../components/Common/header";
import Footer from "../components/Common/footer";
import { Loading } from "../components/Common/loading";
import { Note, PageHeader, areaStyle } from "../components/UI/ui";
import {
    fetchSeatLookupEvents,
    lookupSeat,
    type SeatLookupEvent,
    type SeatLookupResult,
    type SeatLookupType,
    type TicketFailure,
} from "../../services/ticket-api";
import { compareSeatLabels, formatTime } from "../../utils/ticket";

const THROTTLED_TEXT = "Muitas consultas seguidas. Espere um minuto.";

/** Texto de uma falha que não é recusa conhecida. */
function failureText(failure: TicketFailure): string {
    if (failure.status === 429 || failure.kind === "throttled") return THROTTLED_TEXT;
    return failure.error;
}

/** "Mesa Vip · Sáb 13/02". */
function typeText(type: SeatLookupType): string {
    return [type.name, type.day_label].filter(Boolean).join(" · ");
}

/** O resultado em palavras, pelo `status` da Lara. */
function ResultCard({ result }: { result: SeatLookupResult }) {
    const where = [result.type.name, result.map?.name, result.day?.label].filter(Boolean).join(" · ");
    let tone: string;
    let icon = faCircleCheck;
    let title: string;
    let detail: string | null = null;
    switch (result.status) {
        case "sold":
            tone = style.resultSold;
            icon = faUser;
            title = result.owner?.name ? `Vendida para ${result.owner.name}` : "Vendida";
            // [vendida por fora] Sem ingresso no sistema: `code_hint` nulo → só o nome.
            detail = result.owner?.code_hint
                ? `Ingresso ${result.owner.code_hint} — confira com o ingresso de quem está na mesa.`
                : null;
            break;
        case "held":
            tone = style.resultHeld;
            icon = faClock;
            title = "Reservada: o pagamento está em andamento.";
            break;
        case "unavailable":
            tone = style.resultFree;
            title = "Ninguém comprou este lugar (ele não está à venda).";
            break;
        case "free":
            tone = style.resultFree;
            title = "Ninguém comprou este lugar.";
            break;
        default:
            tone = style.resultFree;
            title = result.message ?? result.status;
    }
    return (
        <article className={`${style.result} ${tone}`} aria-live="polite">
            <div className={style.resultSeat}>
                <FontAwesomeIcon icon={faChair} />
                <span className={style.resultLabel}>{result.seat.label}</span>
            </div>
            <span className={style.resultWhere}>
                {where}
                {result.seat.places > 0 && ` · ${result.seat.places} lugar${result.seat.places === 1 ? "" : "es"}`}
            </span>
            <p className={style.resultTitle}>
                <FontAwesomeIcon icon={icon} /> {title}
            </p>
            {detail && <p className={style.resultDetail}>{detail}</p>}
        </article>
    );
}

export default function SeatLookupPage() {
    const [events, setEvents] = useState<SeatLookupEvent[] | null>(null);
    const [listError, setListError] = useState<TicketFailure | null>(null);
    const [eventId, setEventId] = useState<number | null>(null);
    const [typeId, setTypeId] = useState<number | null>(null);
    const [seat, setSeat] = useState("");
    const [result, setResult] = useState<SeatLookupResult | null>(null);
    const [failure, setFailure] = useState<TicketFailure | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const seatRef = useRef<HTMLInputElement>(null);

    const loadEvents = useCallback(async (keep: { eventId: number | null; typeId: number | null } = { eventId: null, typeId: null }) => {
        setListError(null);
        const response = await fetchSeatLookupEvents();
        if (!response.ok) {
            setListError(response);
            setEvents((current) => current ?? []);
            return;
        }
        const list = response.data;
        setEvents(list);
        // Um evento só (ou o que já estava escolhido e continua na lista): já escolhido.
        const event = list.find((item) => item.id === keep.eventId) ?? (list.length === 1 ? list[0] : null);
        setEventId(event?.id ?? null);
        const type = event?.types.find((item) => item.id === keep.typeId) ?? (event?.types.length === 1 ? event.types[0] : null);
        setTypeId(type?.id ?? null);
    }, []);

    useEffect(() => {
        loadEvents();
    }, [loadEvents]);

    const event = events?.find((item) => item.id === eventId) ?? null;
    const type = event?.types.find((item) => item.id === typeId) ?? null;

    const chooseEvent = (id: number) => {
        const next = events?.find((item) => item.id === id) ?? null;
        setEventId(id);
        setTypeId(next?.types.length === 1 ? next.types[0].id : null);
        setResult(null);
        setFailure(null);
        setNotice(null);
    };

    const chooseType = (id: number) => {
        setTypeId(id);
        setResult(null);
        setFailure(null);
        setNotice(null);
        requestAnimationFrame(() => seatRef.current?.focus());
    };

    const search = async (label = seat) => {
        if (busy || !event || !type || !label.trim()) return;
        setBusy(true);
        setFailure(null);
        setNotice(null);
        const response = await lookupSeat(event.id, type.id, label);
        setBusy(false);
        if (response.ok) {
            setResult(response.data);
            return;
        }
        setResult(null);
        switch (response.reason) {
            case "type_not_found":
                // Volta ao passo 2 com a lista relida.
                setNotice("Esse tipo não existe neste evento hoje.");
                setTypeId(null);
                await loadEvents({ eventId: event.id, typeId: null });
                return;
            case "event_not_found":
                setNotice("Este evento não acontece hoje.");
                setEventId(null);
                setTypeId(null);
                await loadEvents();
                return;
            default:
                setFailure(response);
        }
    };

    const onSubmit = (e: FormEvent) => {
        e.preventDefault();
        search();
    };

    const anotherSeat = () => {
        setResult(null);
        setFailure(null);
        setSeat("");
        requestAnimationFrame(() => seatRef.current?.focus());
    };

    const labels =
        failure?.reason === "seat_not_found" && Array.isArray(failure.context.labels)
            ? failure.context.labels.map(String).filter(Boolean).sort(compareSeatLabels).slice(0, 60)
            : [];

    let body: React.ReactNode;
    if (events === null) {
        body = <Loading />;
    } else if (listError && events.length === 0) {
        body = (
            <Note tone="warn" icon={faCircleExclamation}>
                <strong>Não conseguimos carregar os eventos de hoje.</strong>
                <br />
                {failureText(listError)}{" "}
                <button type="button" className={ui.linkButton} onClick={() => loadEvents()}>
                    <FontAwesomeIcon icon={faRotateRight} /> Tentar de novo
                </button>
            </Note>
        );
    } else if (events.length === 0) {
        body = (
            <Note tone="info" icon={faChair}>
                <strong>Nenhum evento com mesas hoje.</strong>{" "}
                <button type="button" className={ui.linkButton} onClick={() => loadEvents()}>
                    <FontAwesomeIcon icon={faRotateRight} /> Atualizar
                </button>
            </Note>
        );
    } else {
        body = (
            <>
                {notice && (
                    <Note tone="warn" icon={faCircleExclamation}>
                        {notice}
                    </Note>
                )}

                <section className={style.step} aria-labelledby="passo-evento">
                    <h2 className={style.stepTitle} id="passo-evento">
                        <span className={style.stepNumber}>1</span> Evento de hoje
                    </h2>
                    <div className={style.choices}>
                        {events.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                className={`${style.choice} ${item.id === eventId ? style.choiceOn : ""}`}
                                aria-pressed={item.id === eventId}
                                onClick={() => chooseEvent(item.id)}
                            >
                                <strong>{item.title}</strong>
                                <span>
                                    {[item.venue, item.starts_at ? `a partir das ${formatTime(item.starts_at)}` : null]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </span>
                            </button>
                        ))}
                    </div>
                </section>

                {event && (
                    <section className={style.step} aria-labelledby="passo-tipo">
                        <h2 className={style.stepTitle} id="passo-tipo">
                            <span className={style.stepNumber}>2</span> Tipo de lugar
                        </h2>
                        <div className={style.choices}>
                            {event.types.map((item) => (
                                <button
                                    key={item.id}
                                    type="button"
                                    className={`${style.choice} ${item.id === typeId ? style.choiceOn : ""}`}
                                    aria-pressed={item.id === typeId}
                                    onClick={() => chooseType(item.id)}
                                >
                                    <strong>{typeText(item)}</strong>
                                    {item.map_name && <span>{item.map_name}</span>}
                                </button>
                            ))}
                        </div>
                    </section>
                )}

                {event && type && (
                    <section className={style.step} aria-labelledby="passo-numero">
                        <h2 className={style.stepTitle} id="passo-numero">
                            <span className={style.stepNumber}>3</span> Número
                        </h2>
                        <form className={style.seatForm} onSubmit={onSubmit}>
                            <label htmlFor="numero-lugar" className={style.srOnly}>
                                Número ou rótulo do lugar
                            </label>
                            <input
                                ref={seatRef}
                                id="numero-lugar"
                                className={style.seatInput}
                                value={seat}
                                onChange={(e) => setSeat(e.target.value.slice(0, 20))}
                                placeholder="Ex.: 12 ou V12"
                                autoComplete="off"
                                autoCapitalize="characters"
                                enterKeyHint="search"
                                disabled={busy}
                            />
                            <button type="submit" className={`${ui.btn} ${ui.btnPrimary}`} disabled={busy || !seat.trim()}>
                                <FontAwesomeIcon icon={faMagnifyingGlass} /> {busy ? "Vendo..." : "Ver"}
                            </button>
                        </form>

                        {failure && (
                            <Note tone="warn" icon={faCircleExclamation}>
                                {failure.reason === "seat_not_found" ? failure.error : failureText(failure)}
                            </Note>
                        )}
                        {labels.length > 0 && (
                            <div className={style.labels}>
                                <span className={style.hint}>Lugares deste tipo:</span>
                                <div className={style.labelList}>
                                    {labels.map((label) => (
                                        <button
                                            key={label}
                                            type="button"
                                            className={style.labelChip}
                                            onClick={() => {
                                                setSeat(label);
                                                search(label);
                                            }}
                                            disabled={busy}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {result && (
                            <>
                                <ResultCard result={result} />
                                <div className={style.resultActions}>
                                    <button type="button" className={`${ui.btn} ${ui.btnSecondary}`} onClick={() => search(result.seat.label)} disabled={busy}>
                                        <FontAwesomeIcon icon={faRotateRight} /> Consultar de novo
                                    </button>
                                    <button type="button" className={`${ui.btn} ${ui.btnPrimary}`} onClick={anotherSeat} disabled={busy}>
                                        Outra mesa
                                    </button>
                                </div>
                            </>
                        )}
                    </section>
                )}
            </>
        );
    }

    return (
        <div className={globalStyle.page}>
            <Header />
            <main className={`${globalStyle.main} ${ui.page}`} style={areaStyle("ingressos")}>
                <div className={style.wrap}>
                    <PageHeader kicker="Eventos" title="De quem é esta mesa?" lead="Confira se o lugar já foi vendido e para quem." />
                    {body}
                </div>
            </main>
            <Footer />
        </div>
    );
}
