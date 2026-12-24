"use client";

/**
 * [v3] Checkout do SÓCIO logado (titular ou dependente): um ingresso para cada
 * pessoa do título que ele marcar, pelo preço de sócio. A lista vem de
 * `GET tickets/my-title?event_id=` — o site nunca vê o CPF; cada pessoa vai no
 * pedido pela `ref` opaca (o próprio sócio vai sem `ref`). O nome no ingresso é
 * o do cadastro do clube. `max_per_order` não vale para o sócio.
 *
 * [v4] Evento de vários dias: para cada pessoa, as diárias (uma por dia, com o
 * tipo daquele dia) ou o passaporte. Quem já tem ingresso num dia (`days_taken`)
 * não escolhe a diária dele; quem tem qualquer dia não escolhe o passaporte.
 * Se cruza com outra diária ou se o dia lotou, quem decide é a Lara no pedido.
 *
 * [sessões] Data com vários horários: a data numa linha e, abaixo, uma caixa
 * por horário (`time_label`). A mesma pessoa pode marcar mais de um horário da
 * mesma data (o "um por CPF" vale por sessão). Sessão que terminou não vende
 * ("Sessão encerrada"); se ela fecha com a tela aberta (o evento é relido) ou o
 * pedido volta `session_closed`, o tipo sai das escolhas.
 *
 * [lugares] Mesas/bistrôs/camarotes num bloco próprio: o lugar é escolhido no
 * mapa e fica no nome de um responsável do título (padrão: o próprio sócio). O
 * "um ingresso por pessoa" não vale para o lugar, e o `max_per_order` vale para
 * os lugares também do sócio. Os itens de lugar vão DEPOIS das entradas no
 * pedido (é por essa ordem que o `context.index` das recusas é lido).
 *
 * [v10] Total ao vivo com o `quote` (mesma régua do pedido, sem prender nada):
 * as linhas por tipo e lote, o desconto e o total; a recusa marca a pessoa ou o
 * lugar e segura "Reservar e pagar". Quem já tem ingresso aparece marcado e
 * desabilitado, e nunca entra no pedido (nem no `quote`).
 */

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleExclamation, faRotateRight, faUserPlus } from "@fortawesome/free-solid-svg-icons";
import ui from "../../../styles/ui.module.css";
import style from "../../../styles/ticket.module.css";
import { Note } from "../UI/ui";
import { Loading } from "../Common/loading";
import SocialFlashBox from "../Social/SocialFlashBox";
import CouponField from "./CouponField";
import { SEAT_CAPTIVE_TEXT, SEAT_TAKEN_TEXT, SeatSection, itemsCountText, seatLimitTitle, useSeatCart } from "./SeatPicker";
import { QuoteSummary, quoteAllowsSubmit, quoteRefusal, quoteTotal, useOrderQuote } from "./OrderQuote";
import {
    createMemberOrder,
    fetchMyTitle,
    quoteMemberOrder,
    type CouponPreview,
    type MemberTicketItem,
    type MyTitle,
    type TicketEvent,
    type TicketFailure,
    type TicketType,
    type TitlePerson,
} from "../../../services/ticket-api";
import {
    areasBadge,
    COUPON_REASONS,
    capCouponPreview,
    couponRefusalText,
    EVENT_RELOAD_REASONS,
    SEAT_REASONS,
    couponPreviewDiscount,
    formatBRL,
    formatDayHours,
    groupTypes,
    hasSessions,
    isBuyable,
    isSilent,
    orderHref,
    placesText,
    priceFor,
    refusalFlash,
    seatName,
    typeLabel,
    type TicketFlash,
} from "../../../utils/ticket";

interface PersonPick {
    on: boolean;
    /** Evento de um dia: o tipo; vários dias: o tipo do passaporte. */
    type: number | null;
    passport: boolean;
    /** Vários dias: dia → tipo da diária escolhida. */
    days: Record<number, number>;
}

const EMPTY_PICK: PersonPick = { on: false, type: null, passport: false, days: {} };

/**
 * [sessões] As escolhas sem os tipos destes ids (a sessão deles terminou). O
 * mesmo objeto se nada mudou.
 */
function withoutTypes(picks: Record<string, PersonPick>, ids: Set<number>): Record<string, PersonPick> {
    let changed = false;
    const next: Record<string, PersonPick> = {};
    for (const [ref, pick] of Object.entries(picks)) {
        const days: Record<number, number> = {};
        for (const [dayId, typeId] of Object.entries(pick.days)) if (!ids.has(typeId)) days[Number(dayId)] = typeId;
        const type = pick.type !== null && ids.has(pick.type) ? null : pick.type;
        if (type !== pick.type || Object.keys(days).length !== Object.keys(pick.days).length) {
            changed = true;
            next[ref] = { ...pick, type, days };
        } else {
            next[ref] = pick;
        }
    }
    return changed ? next : picks;
}

/** Recusas em que a lista do título mudou: relê `my-title`. */
const TITLE_RELOAD_REASONS = new Set(["already_has_ticket", "invalid_holder", "holder_not_in_title"]);

interface MemberCheckoutProps {
    event: TicketEvent;
    onEventReload: () => Promise<void>;
    /** Atalho para a compra de não sócio (alguém de fora do título). */
    onGuestMode: () => void;
}

export default function MemberCheckout({ event, onEventReload, onGuestMode }: MemberCheckoutProps) {
    const router = useRouter();
    const [title, setTitle] = useState<MyTitle | null>(null);
    const [titleError, setTitleError] = useState<TicketFailure | null>(null);
    const [loading, setLoading] = useState(true);
    const [picks, setPicks] = useState<Record<string, PersonPick>>({});
    const [personErrors, setPersonErrors] = useState<Record<string, string>>({});
    const [coupon, setCoupon] = useState<CouponPreview | null>(null);
    const [couponError, setCouponError] = useState<string | null>(null);
    const [flash, setFlash] = useState<TicketFlash | null>(null);
    const [pending, setPending] = useState(false);
    const cart = useSeatCart();
    /** Lugar → `ref` do responsável (sem entrada = o próprio sócio). */
    const [seatHolders, setSeatHolders] = useState<Record<number, string>>({});
    const [seatErrors, setSeatErrors] = useState<Record<number, string>>({});
    const busy = useRef(false);
    const flashRef = useRef<HTMLDivElement>(null);

    const groups = useMemo(() => groupTypes(event), [event]);
    const buyable = (types: TicketType[]) => types.filter((type) => isBuyable(type, "member"));
    const singleTypes = buyable(groups.single);
    const passportTypes = buyable(groups.passport);
    const sessions = hasSessions(event);

    // [sessões] Evento relido (a tela relê no fim de cada sessão): o que fechou
    // sai das escolhas e do carrinho de lugares, com um aviso.
    const [seenEvent, setSeenEvent] = useState(event);
    if (seenEvent !== event) {
        setSeenEvent(event);
        const closed = new Set(event.types.filter((type) => type.session_closed).map((type) => type.id));
        if (closed.size > 0) {
            const next = withoutTypes(picks, closed);
            const seatDropped = cart.seats.some((seat) => closed.has(seat.typeId));
            if (next !== picks || seatDropped) {
                setPicks(next);
                cart.removeTypes(closed);
                setFlash({
                    tone: "neutral",
                    title: "Uma sessão escolhida já terminou",
                    text: "Tiramos esse ingresso do pedido. Confira antes de seguir.",
                });
            }
        }
    }

    const loadTitle = useCallback(async () => {
        const result = await fetchMyTitle(event.id);
        if (result.ok) {
            setTitle(result.data);
            setTitleError(null);
        } else if (!isSilent(result)) {
            setTitleError(result);
        }
        setLoading(false);
    }, [event.id]);

    useEffect(() => {
        loadTitle();
    }, [loadTitle]);

    const showFlash = (next: TicketFlash) => {
        setFlash(next);
        requestAnimationFrame(() => flashRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    };

    const pickOf = (ref: string) => picks[ref] ?? EMPTY_PICK;
    const updatePick = (ref: string, change: Partial<PersonPick>) => {
        setPicks((current) => ({ ...current, [ref]: { ...(current[ref] ?? EMPTY_PICK), ...change } }));
        setPersonErrors((current) => {
            const next = { ...current };
            delete next[ref];
            return next;
        });
    };

    const personBlocked = (person: TitlePerson) =>
        event.multi_day ? event.days.every((day) => person.days_taken.includes(day.id)) : person.has_ticket;

    // Itens do pedido e, em paralelo, de quem é cada um (para o `context.index` das recusas).
    // As entradas vêm primeiro; os lugares, depois (`entryCount` marca a divisa).
    const { items, owners, lines, entryCount } = useMemo(() => {
        const items: MemberTicketItem[] = [];
        const owners: string[] = [];
        const lines: { key: string; name: string; label: string; price: number; discount: number }[] = [];
        const typeById = new Map(event.types.map((type) => [type.id, type]));
        const push = (person: TitlePerson, typeId: number) => {
            const type = typeById.get(typeId);
            if (!type) return;
            items.push(person.is_me ? { type_id: typeId } : { type_id: typeId, holder_ref: person.ref });
            owners.push(person.ref);
            const price = priceFor(type.lot, "member") ?? 0;
            lines.push({
                key: `${person.ref}-${typeId}`,
                name: person.name,
                label: typeLabel(type, event.days),
                price,
                discount: couponPreviewDiscount(coupon, typeId, price, "member"),
            });
        };
        for (const person of title?.people ?? []) {
            const pick = picks[person.ref];
            // Quem já tem ingresso (o título foi relido) não entra no pedido.
            if (!pick?.on || personBlocked(person)) continue;
            if (!event.multi_day || pick.passport) {
                if (pick.type !== null && !(pick.passport && person.days_taken.length > 0)) push(person, pick.type);
            } else {
                for (const day of event.days) {
                    const typeId = pick.days[day.id];
                    if (typeId !== undefined && !person.days_taken.includes(day.id)) push(person, typeId);
                }
            }
        }
        const entryCount = items.length;
        const me = title?.people.find((person) => person.is_me);
        for (const seat of cart.seats) {
            const holder = title?.people.find((person) => person.ref === seatHolders[seat.seatId]) ?? me;
            items.push(
                !holder || holder.is_me
                    ? { type_id: seat.typeId, seat_id: seat.seatId }
                    : { type_id: seat.typeId, seat_id: seat.seatId, holder_ref: holder.ref }
            );
            owners.push(`seat:${seat.seatId}`);
            lines.push({
                key: `seat-${seat.seatId}`,
                name: holder?.name ?? "",
                label: `${seatName(seat.typeName, seat.label)} · ${placesText(seat.places)} (não é entrada)`,
                price: seat.price,
                discount: couponPreviewDiscount(coupon, seat.typeId, seat.price, "member"),
            });
        }
        // [cupom] Prévia do limite de ingressos com desconto por compra (os primeiros do pedido).
        return { items, owners, lines: capCouponPreview(lines, coupon), entryCount };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- `personBlocked` só lê `event` e a pessoa
    }, [title, picks, event, coupon, cart.seats, seatHolders]);

    const previewTotal = lines.reduce((sum, line) => sum + line.price - line.discount, 0);

    /** Pessoas marcadas sem escolha (tipo, dias ou passaporte). */
    const missingChoices = (): Record<string, string> => {
        const missing: Record<string, string> = {};
        for (const person of title?.people ?? []) {
            const pick = picks[person.ref];
            if (!pick?.on || personBlocked(person)) continue;
            const chosen = !event.multi_day || pick.passport ? pick.type !== null : Object.keys(pick.days).length > 0;
            if (!chosen) {
                missing[person.ref] = event.multi_day
                    ? `Escolha os ${sessions ? "horários" : "dias"}${passportTypes.length > 0 ? " ou o passaporte" : ""}.`
                    : "Escolha o tipo de ingresso.";
            }
        }
        return missing;
    };
    const incomplete = Object.keys(missingChoices()).length > 0;

    // [v10] O `quote` é refeito quando muda o que entra no pedido (ou o cupom).
    const quoteKey = items.length > 0 && !incomplete ? JSON.stringify({ items, coupon: coupon?.code ?? null }) : null;
    const { state: quoteState, retry: retryQuote } = useOrderQuote(quoteKey, () =>
        quoteMemberOrder(event.id, items, coupon?.code ?? null)
    );
    const refusal = quoteRefusal(quoteState, quoteKey);
    const canSubmit = quoteAllowsSubmit(quoteState, quoteKey);
    const total = quoteTotal(quoteState, quoteKey, previewTotal);

    // A recusa do `quote`, no lugar certo: a pessoa, o lugar ou o cupom.
    const quoteMarks = useMemo(() => {
        const marks = { persons: {} as Record<string, string>, seats: {} as Record<number, string>, coupon: null as string | null };
        if (!refusal) return marks;
        const reason = refusal.reason ?? "";
        const flash = refusalFlash(refusal, "", event.days);
        const text = flash.text || flash.title;
        if (COUPON_REASONS.has(reason)) {
            marks.coupon = couponRefusalText(refusal, event.days);
            return marks;
        }
        if (reason === "seat_taken" && Array.isArray(refusal.context.seat_ids)) {
            for (const seatId of refusal.context.seat_ids.map(Number)) marks.seats[seatId] = SEAT_TAKEN_TEXT;
            return marks;
        }
        if (reason === "seat_captive" && Number.isInteger(Number(refusal.context.seat_id))) {
            marks.seats[Number(refusal.context.seat_id)] = SEAT_CAPTIVE_TEXT;
            return marks;
        }
        // [bloqueio] Mesa bloqueada para o site: `seat_not_found` com `context.seat_id` e a mensagem da Lara.
        if (reason === "seat_not_found" && Number.isInteger(Number(refusal.context.seat_id))) {
            marks.seats[Number(refusal.context.seat_id)] = text;
            return marks;
        }
        const index = Number(refusal.context.index);
        const owner = Number.isInteger(index) ? owners[index] : undefined;
        if (owner?.startsWith("seat:")) {
            marks.seats[Number(owner.slice(5))] = reason === "seat_taken" ? SEAT_TAKEN_TEXT : text;
        } else {
            const ref = owner ?? title?.people.find((person) => person.cpf && person.cpf === refusal.context.cpf)?.ref;
            if (ref) marks.persons[ref] = reason === "already_has_ticket" ? flash.title : text;
        }
        return marks;
    }, [refusal, owners, title, event.days]);

    // Recusa que muda o título ou o evento: relê (uma vez por pedido calculado).
    const reloadedFor = useRef<string | null>(null);
    useEffect(() => {
        if (!refusal || quoteState.status !== "error" || reloadedFor.current === quoteState.key) return;
        reloadedFor.current = quoteState.key;
        const reason = refusal.reason ?? "";
        if (TITLE_RELOAD_REASONS.has(reason)) loadTitle();
        if (EVENT_RELOAD_REASONS.has(reason)) onEventReload();
    }, [refusal, quoteState, loadTitle, onEventReload]);

    const submit = async () => {
        if (busy.current || !title) return;
        // Cada pessoa marcada precisa de uma escolha.
        const missing = missingChoices();
        if (Object.keys(missing).length > 0) {
            setPersonErrors(missing);
            return;
        }
        if (items.length === 0 || !canSubmit) return;

        busy.current = true;
        setPending(true);
        setFlash(null);
        setCouponError(null);
        setSeatErrors({});
        try {
            const result = await createMemberOrder(event.id, items, coupon?.code ?? null);
            if (result.ok) {
                router.push(orderHref(result.data.id, "member"));
                return;
            }
            if (isSilent(result)) return;

            const reason = result.reason ?? "";
            if (COUPON_REASONS.has(reason)) {
                setCouponError(couponRefusalText(result, event.days));
                return;
            }
            // [sessões] A sessão da diária terminou: o tipo sai das escolhas (e o evento é relido abaixo).
            if (reason === "session_closed") {
                const typeId = Number(result.context.type_id);
                if (Number.isInteger(typeId)) {
                    const ids = new Set([typeId]);
                    setPicks((current) => withoutTypes(current, ids));
                    cart.removeTypes(ids);
                }
            }
            // Marca a pessoa do item recusado (índice do item no pedido) ou pelo CPF mascarado.
            const index = Number(result.context.index);
            const owner = Number.isInteger(index) ? owners[index] : undefined;
            const seatAt = (i: number) => (i >= entryCount ? cart.seats[i - entryCount] : undefined);
            const seatPick = Number.isInteger(index) ? seatAt(index) : undefined;
            const byIndex = owner && !owner.startsWith("seat:") ? owner : undefined;
            const byCpf = seatPick ? undefined : title.people.find((person) => person.cpf && person.cpf === result.context.cpf)?.ref;
            const ref = byIndex ?? byCpf;
            const itemFlash = refusalFlash(result, "", event.days);
            if (ref) {
                setPersonErrors({ [ref]: reason === "already_has_ticket" ? itemFlash.title : itemFlash.text || itemFlash.title });
            }
            // [lugares] Recusa de um lugar: marca o lugar e, nas de mapa, volta ao mapa relido.
            if (seatPick && reason !== "seat_taken") setSeatErrors({ [seatPick.seatId]: itemFlash.text || itemFlash.title });
            if (SEAT_REASONS.has(reason) || reason === "map_not_found") cart.handleRefusal(result, seatAt);

            const flashData = refusalFlash(result, "Não foi possível criar o pedido", event.days);
            showFlash({ ...flashData, title: seatLimitTitle(result, cart.seats.length) ?? flashData.title });
            if (TITLE_RELOAD_REASONS.has(reason)) await loadTitle();
            if (EVENT_RELOAD_REASONS.has(reason)) await onEventReload();
        } finally {
            busy.current = false;
            setPending(false);
        }
    };

    if (loading) return <Loading />;

    if (titleError || !title) {
        const flashData = titleError ? refusalFlash(titleError, "Não conseguimos carregar as pessoas do seu título") : null;
        return (
            <Note tone="warn" icon={faCircleExclamation}>
                <strong>{flashData?.title}</strong>
                {flashData?.text && (
                    <>
                        <br />
                        {flashData.text}
                    </>
                )}{" "}
                {titleError?.reason !== "member_not_found" && (
                    <button type="button" className={ui.linkButton} onClick={() => loadTitle()}>
                        <FontAwesomeIcon icon={faRotateRight} /> Tentar novamente
                    </button>
                )}
            </Note>
        );
    }

    /** "Pista — R$ 50,00"; [locais] "· Inclui Parque Aquático" quando vale também para o Parque (só informação). */
    const typeText = (type: TicketType) => {
        const badge = areasBadge(type.areas);
        return `${type.name} — ${formatBRL(priceFor(type.lot, "member") ?? 0)}${badge ? ` · ${badge}` : ""}`;
    };

    const typeOptions = (types: TicketType[]) =>
        types.map((type) => (
            <option key={type.id} value={type.id}>
                {typeText(type)}
            </option>
        ));

    return (
        <div className={style.stack}>
            <section className={ui.section} aria-labelledby="pessoas">
                <div className={ui.sectionHead}>
                    <h2 className={ui.sectionTitle} id="pessoas">
                        Para quem é o ingresso?
                    </h2>
                    <span className={ui.muted}>Título {title.title} · preço de sócio</span>
                </div>

                <div className={style.personList}>
                    {title.people.map((person) => {
                        const pick = pickOf(person.ref);
                        const blocked = personBlocked(person);
                        const error = personErrors[person.ref] ?? quoteMarks.persons[person.ref];
                        const passportBlocked = person.days_taken.length > 0;
                        return (
                            <article
                                key={person.ref}
                                className={`${style.person} ${pick.on ? style.personOn : ""} ${error ? style.personError : ""}`}
                            >
                                <div className={style.personHead}>
                                    <input
                                        type="checkbox"
                                        className={style.check}
                                        id={`pessoa-${person.ref}`}
                                        checked={pick.on || blocked}
                                        disabled={blocked || pending}
                                        onChange={(e) =>
                                            updatePick(person.ref, {
                                                on: e.target.checked,
                                                // Um tipo só: já vem escolhido.
                                                type:
                                                    pick.type ??
                                                    (!event.multi_day && singleTypes.length === 1 ? singleTypes[0].id : null),
                                            })
                                        }
                                    />
                                    <label htmlFor={`pessoa-${person.ref}`}>
                                        <span className={style.personName}>
                                            {person.name}
                                            {person.is_me ? " (você)" : ""}
                                        </span>
                                        <br />
                                        <span className={style.personMeta}>
                                            {person.titular ? "Titular" : "Dependente"} · CPF{" "}
                                            <span className={style.mono}>{person.cpf}</span>
                                        </span>
                                    </label>
                                </div>

                                {blocked && (
                                    <div className={style.personBody}>
                                        <span className={style.taken}>
                                            Já tem ingresso{event.multi_day ? (sessions ? " em todos os horários" : " em todos os dias") : ""}
                                        </span>
                                    </div>
                                )}

                                {pick.on && !blocked && (
                                    <div className={style.personBody}>
                                        {!event.multi_day ? (
                                            <select
                                                aria-label={`Tipo de ingresso de ${person.name}`}
                                                value={pick.type ?? ""}
                                                onChange={(e) => updatePick(person.ref, { type: e.target.value ? Number(e.target.value) : null })}
                                                disabled={pending}
                                            >
                                                <option value="">Escolha o tipo</option>
                                                {typeOptions(singleTypes)}
                                            </select>
                                        ) : (
                                            <>
                                                {passportTypes.length > 0 && (
                                                    <div className={style.choiceRow} role="radiogroup" aria-label={`Diárias ou passaporte de ${person.name}`}>
                                                        <label>
                                                            <input
                                                                type="radio"
                                                                name={`modo-${person.ref}`}
                                                                checked={!pick.passport}
                                                                onChange={() => updatePick(person.ref, { passport: false, type: null })}
                                                                disabled={pending}
                                                            />
                                                            Diárias
                                                        </label>
                                                        <label>
                                                            <input
                                                                type="radio"
                                                                name={`modo-${person.ref}`}
                                                                checked={pick.passport}
                                                                onChange={() =>
                                                                    updatePick(person.ref, {
                                                                        passport: true,
                                                                        days: {},
                                                                        type: passportTypes.length === 1 ? passportTypes[0].id : null,
                                                                    })
                                                                }
                                                                disabled={pending || passportBlocked}
                                                            />
                                                            Passaporte (todos os dias)
                                                        </label>
                                                        {passportBlocked && <span className={style.taken}>Passaporte indisponível: já tem ingresso em um dia</span>}
                                                    </div>
                                                )}

                                                {pick.passport ? (
                                                    <select
                                                        aria-label={`Passaporte de ${person.name}`}
                                                        value={pick.type ?? ""}
                                                        onChange={(e) => updatePick(person.ref, { type: e.target.value ? Number(e.target.value) : null })}
                                                        disabled={pending}
                                                    >
                                                        <option value="">Escolha o passaporte</option>
                                                        {typeOptions(passportTypes)}
                                                    </select>
                                                ) : (
                                                    <div className={style.dayPick}>
                                                        {groups.dates.map((date) => (
                                                            <Fragment key={date.date}>
                                                                {/* [sessões] Vários horários: a data e, abaixo, os horários. */}
                                                                {date.sessions && (
                                                                    <span className={style.sessionDate}>
                                                                        {date.label}
                                                                        {date.closed && <span className={style.taken}> · Encerrado</span>}
                                                                    </span>
                                                                )}
                                                                {date.days.map(({ day, types }) => {
                                                            const dayTypes = buyable(types);
                                                            const taken = person.days_taken.includes(day.id);
                                                            const chosen = pick.days[day.id];
                                                            const closed = day.closed || types.some((type) => type.session_closed);
                                                            const where = date.sessions ? "neste horário" : "neste dia";
                                                            const id = `dia-${person.ref}-${day.id}`;
                                                            return (
                                                                <Fragment key={day.id}>
                                                                    <label htmlFor={id} className={date.sessions ? style.sessionPick : undefined}>
                                                                        <input
                                                                            type="checkbox"
                                                                            className={style.check}
                                                                            id={id}
                                                                            checked={chosen !== undefined}
                                                                            disabled={pending || taken || dayTypes.length === 0}
                                                                            onChange={(e) => {
                                                                                const days = { ...pick.days };
                                                                                if (e.target.checked) days[day.id] = dayTypes[0].id;
                                                                                else delete days[day.id];
                                                                                updatePick(person.ref, { days });
                                                                            }}
                                                                        />
                                                                        {date.sessions ? (
                                                                            <>
                                                                                <span className={style.dayHours}>{formatDayHours(day)}</span>
                                                                                {day.name}
                                                                            </>
                                                                        ) : (
                                                                            <>
                                                                                {day.label}
                                                                                <span className={style.dayHours}>{formatDayHours(day)}</span>
                                                                            </>
                                                                        )}
                                                                    </label>
                                                                    {taken ? (
                                                                        <span className={style.taken}>Já tem ingresso {where}</span>
                                                                    ) : dayTypes.length === 0 ? (
                                                                        <span className={style.taken}>
                                                                            {closed
                                                                                ? day.is_session
                                                                                    ? "Sessão encerrada"
                                                                                    : "Encerrado"
                                                                                : `Sem ingresso à venda ${where}`}
                                                                        </span>
                                                                    ) : chosen !== undefined && dayTypes.length > 1 ? (
                                                                        <select
                                                                            aria-label={`Tipo da diária de ${day.label} para ${person.name}`}
                                                                            value={chosen}
                                                                            onChange={(e) =>
                                                                                updatePick(person.ref, { days: { ...pick.days, [day.id]: Number(e.target.value) } })
                                                                            }
                                                                            disabled={pending}
                                                                        >
                                                                            {typeOptions(dayTypes)}
                                                                        </select>
                                                                    ) : (
                                                                        <span className={style.hint}>
                                                                            {typeText(dayTypes[0])}
                                                                        </span>
                                                                    )}
                                                                </Fragment>
                                                            );
                                                                })}
                                                            </Fragment>
                                                        ))}
                                                    </div>

                                                )}
                                            </>
                                        )}
                                        {error && <span className={style.fieldError}>{error}</span>}
                                    </div>
                                )}
                            </article>
                        );
                    })}
                </div>

                <p className={style.hint}>
                    Alguém de fora do seu título? Essa pessoa compra como não sócio — ou, se for sócia de outro título,
                    pelo login dela.{" "}
                    <button type="button" className={ui.linkButton} onClick={onGuestMode}>
                        <FontAwesomeIcon icon={faUserPlus} /> Comprar para quem não é do seu título
                    </button>
                </p>
            </section>

            <SeatSection
                event={event}
                kind="member"
                cart={cart}
                max={event.max_per_order}
                errors={{ ...quoteMarks.seats, ...seatErrors }}
                disabled={pending}
                renderHolder={(seat) => (
                    <div className={style.field}>
                        <label htmlFor={`responsavel-${seat.seatId}`}>Responsável</label>
                        <select
                            id={`responsavel-${seat.seatId}`}
                            value={seatHolders[seat.seatId] ?? title.people.find((person) => person.is_me)?.ref ?? ""}
                            onChange={(e) => {
                                setSeatHolders((current) => ({ ...current, [seat.seatId]: e.target.value }));
                                setSeatErrors({});
                            }}
                            disabled={pending}
                        >
                            {title.people.map((person) => (
                                <option key={person.ref} value={person.ref}>
                                    {person.name}
                                    {person.is_me ? " (você)" : ""}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            />

            <section className={ui.panel} aria-labelledby="cupom-resumo">
                <h2 className={ui.sectionTitle} id="cupom-resumo">
                    Resumo
                </h2>
                <CouponField
                    eventId={event.id}
                    kind="member"
                    applied={coupon}
                    onChange={(next) => {
                        setCoupon(next);
                        setCouponError(null);
                    }}
                    error={couponError ?? quoteMarks.coupon}
                    disabled={pending}
                />
                <QuoteSummary
                    event={event}
                    state={quoteState}
                    quoteKey={quoteKey}
                    preview={lines.map((line) => ({ ...line, label: `${line.name} · ${line.label}` }))}
                    emptyHint={`Marque as pessoas e escolha os ingressos${cart.seats.length === 0 && event.has_map ? " (ou um lugar no mapa)" : ""}.`}
                    incompleteHint="Escolha o ingresso de cada pessoa marcada para ver o total."
                    onRetry={retryQuote}
                />
                <p className={style.hint}>
                    O total é calculado pelo clube na hora. Ao reservar, os ingressos ficam guardados por alguns
                    minutos enquanto você paga.
                </p>
            </section>

            <div ref={flashRef}>{flash && <SocialFlashBox flash={flash} onClose={() => setFlash(null)} />}</div>

            {items.length > 0 && (
                <div className={style.actionBar}>
                    <div className={style.actionTotal}>
                        <strong>{formatBRL(total)}</strong>
                        <span>
                            {itemsCountText(entryCount, cart.seats.length)} · o pagamento vem em seguida
                        </span>
                    </div>
                    <button
                        type="button"
                        className={`${ui.btn} ${ui.btnPrimary}`}
                        onClick={submit}
                        disabled={pending || (quoteKey !== null && !canSubmit)}
                    >
                        {pending ? "Reservando..." : quoteKey !== null && !canSubmit && !refusal ? "Calculando..." : "Reservar e pagar"}
                    </button>
                </div>
            )}
        </div>
    );
}
