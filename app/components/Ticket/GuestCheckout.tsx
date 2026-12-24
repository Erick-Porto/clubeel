"use client";

/**
 * Checkout do NÃO SÓCIO (sem login e sem cadastro): os dados de quem compra e,
 * para cada ingresso, o tipo, o nome e o CPF de quem vai entrar — até
 * `max_per_order` ingressos, pelo preço de não sócio. O pedido é criado pela
 * rota do servidor do site, que guarda o token do pedido num cookie httpOnly;
 * depois segue para a página do pedido (contador, pagamento, confirmação).
 *
 * [v10] Compra mais curta, pedida pelo clube:
 * - uma tela de escolha: todos os tipos com o preço do lote atual e botões
 *   −/+ (no lugar de montar ingresso por ingresso);
 * - quem compra já é o PRIMEIRO titular ("O ingresso é para mim", marcado por
 *   padrão); os outros ingressos pedem nome e CPF;
 * - nome, e-mail e telefone de quem compra ficam neste aparelho
 *   (`localStorage`) para a próxima compra — só os de quem compra, nunca os das
 *   outras pessoas, e nunca o CPF;
 * - o total ao vivo vem do `guest-quote` (ver OrderQuote.tsx), chamado quando
 *   os dados estão completos; a recusa marca o campo certo e segura o botão.
 *
 * Validação aqui é só ajuda (a Lara confere tudo): dígitos do CPF e o mesmo CPF
 * em dois ingressos — [v4] permitido só em diárias de dias diferentes. CPF de
 * sócio no pedido: a Lara recusa (`holder_is_member`) e o sócio compra pelo
 * login dele.
 *
 * [lugares] Mesas/bistrôs/camarotes num bloco próprio: o lugar é escolhido no
 * mapa e fica no nome de um responsável (nome e CPF; padrão: quem compra). O
 * "um ingresso por CPF" não vale para o lugar — o responsável pode ter a
 * entrada dele no mesmo pedido. `max_per_order` vale separado para entradas e
 * para lugares. Os itens de lugar vão DEPOIS das entradas no pedido (é por essa
 * ordem que `tickets.N` e o `context.index` das recusas são lidos), e um pedido
 * só de lugar é aceito (a Lara decide).
 *
 * [sessões] Evento com vários horários na mesma data: os tipos aparecem por
 * data e, dentro dela, por horário, cada um com o seu −/+. O mesmo CPF pode
 * estar em horários diferentes da mesma data (o "um por CPF" vale por sessão).
 * Sessão que terminou não vende; se fecha com a tela aberta (o evento é
 * relido) ou o pedido volta `session_closed`, os ingressos dela saem do pedido.
 */

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMinus, faPlus, faRightToBracket, faTrashCan, faUser, faWater } from "@fortawesome/free-solid-svg-icons";
import ui from "../../../styles/ui.module.css";
import style from "../../../styles/ticket.module.css";
import { Note } from "../UI/ui";
import SocialFlashBox from "../Social/SocialFlashBox";
import CouponField from "./CouponField";
import { SEAT_CAPTIVE_TEXT, SEAT_TAKEN_TEXT, SeatSection, itemsCountText, seatLimitTitle, useSeatCart } from "./SeatPicker";
import { QuoteSummary, quoteAllowsSubmit, quoteRefusal, quoteTotal, useOrderQuote, type PreviewLine } from "./OrderQuote";
import {
    createGuestOrder,
    quoteGuestOrder,
    type CouponPreview,
    type GuestBuyer,
    type GuestTicketItem,
    type TicketEvent,
    type TicketFailure,
    type TicketType,
} from "../../../services/ticket-api";
import {
    COUPON_REASONS,
    areasBadge,
    capCouponPreview,
    couponRefusalText,
    EVENT_RELOAD_REASONS,
    SEAT_REASONS,
    closedTypeText,
    couponPreviewDiscount,
    cpfMatchesMasked,
    formatBRL,
    formatDayHours,
    groupTypes,
    isBuyable,
    isMembersOnly,
    isValidCpf,
    maskCpf,
    onlyDigits,
    orderHref,
    placesText,
    priceFor,
    refusalFlash,
    seatName,
    typeLabel,
    type TicketFlash,
} from "../../../utils/ticket";

/** Um ingresso do pedido: o tipo e, à parte (`holders`), quem vai usar. Na ordem em que foi acrescentado. */
interface Slot {
    key: string;
    typeId: number;
}

interface Holder {
    name: string;
    cpf: string;
}

const EMPTY_HOLDER: Holder = { name: "", cpf: "" };

/** Responsável pelo lugar: quem compra (padrão) ou outra pessoa. */
interface SeatHolder {
    other: boolean;
    name: string;
    cpf: string;
}

const BUYER_HOLDER: SeatHolder = { other: false, name: "", cpf: "" };

interface Buyer {
    cpf: string;
    name: string;
    email: string;
    phone: string;
}

/**
 * [v10] Onde ficam nome, e-mail e telefone de quem compra, para a próxima
 * compra neste aparelho. Só de quem compra; o CPF e os titulares, nunca.
 */
const BUYER_STORAGE_KEY = "cfcsn-ingressos-comprador";

function readSavedBuyer(): Pick<Buyer, "name" | "email" | "phone"> | null {
    try {
        const raw = window.localStorage.getItem(BUYER_STORAGE_KEY);
        if (!raw) return null;
        const data = JSON.parse(raw) as Record<string, unknown>;
        const text = (value: unknown) => (typeof value === "string" ? value.slice(0, 200) : "");
        const saved = { name: text(data.name), email: text(data.email), phone: text(data.phone) };
        return saved.name || saved.email || saved.phone ? saved : null;
    } catch {
        return null;
    }
}

function saveBuyer(buyer: Buyer) {
    try {
        window.localStorage.setItem(
            BUYER_STORAGE_KEY,
            JSON.stringify({ name: buyer.name.trim(), email: buyer.email.trim(), phone: buyer.phone })
        );
    } catch {
        // Navegação privada ou armazenamento cheio: a próxima compra só não vem preenchida.
    }
}

function forgetBuyer() {
    try {
        window.localStorage.removeItem(BUYER_STORAGE_KEY);
    } catch {
        // idem
    }
}

/** (61) 99999-0000 — só máscara de digitação; vai à Lara só com os dígitos. */
function maskPhone(value: string): string {
    const digits = onlyDigits(value).slice(0, 11);
    if (digits.length <= 2) return digits;
    if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    const split = digits.length === 11 ? 7 : 6;
    return `(${digits.slice(0, 2)}) ${digits.slice(2, split)}-${digits.slice(split)}`;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Texto da sessão encerrada no aviso do pedido. */
const SESSION_CLOSED_TEXT = "Esta sessão já terminou. Escolha outro horário.";

interface GuestCheckoutProps {
    event: TicketEvent;
    onEventReload: () => Promise<void>;
    /** Sócio logado que abriu o atalho: volta para a compra de sócio. */
    onMemberMode?: () => void;
}

export default function GuestCheckout({ event, onEventReload, onMemberMode }: GuestCheckoutProps) {
    const router = useRouter();
    const pathname = usePathname() ?? "";
    const nextKey = useRef(1);
    const [buyer, setBuyer] = useState<Buyer>({ cpf: "", name: "", email: "", phone: "" });
    const [remembered, setRemembered] = useState(false);
    const [forMe, setForMe] = useState(true);
    const [slots, setSlots] = useState<Slot[]>([]);
    const [holders, setHolders] = useState<Record<string, Holder>>({});
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [coupon, setCoupon] = useState<CouponPreview | null>(null);
    const [couponError, setCouponError] = useState<string | null>(null);
    const [flash, setFlash] = useState<TicketFlash | null>(null);
    const [pending, setPending] = useState(false);
    const cart = useSeatCart();
    const [seatHolders, setSeatHolders] = useState<Record<number, SeatHolder>>({});
    const [seatErrors, setSeatErrors] = useState<Record<number, string>>({});
    const busy = useRef(false);
    const flashRef = useRef<HTMLDivElement>(null);

    const max = event.max_per_order;
    const typeById = useMemo(() => new Map(event.types.map((type) => [type.id, type])), [event.types]);
    const loginHref = `/login?callbackUrl=${encodeURIComponent(pathname)}`;
    const anyMembersOnly = event.types.some((type) => type.available && isMembersOnly(type.lot));
    // [v4] Só fala de passaporte se o evento tiver algum.
    const hasPassport = event.types.some((type) => type.validity === "passport");
    const groups = useMemo(() => groupTypes(event), [event]);

    // [v10] Os dados da última compra neste aparelho (lidos depois da montagem: no servidor não há localStorage).
    useEffect(() => {
        const saved = readSavedBuyer();
        if (!saved) return;
        setBuyer((current) => ({
            ...current,
            name: current.name || saved.name,
            email: current.email || saved.email,
            phone: current.phone || saved.phone,
        }));
        setRemembered(true);
    }, []);

    // [sessões] Evento relido (a tela relê no fim de cada sessão): os ingressos
    // de sessão que fechou saem do pedido, e o lugar marcado dela, do carrinho.
    const [seenEvent, setSeenEvent] = useState(event);
    if (seenEvent !== event) {
        setSeenEvent(event);
        const closed = new Set(event.types.filter((type) => type.session_closed).map((type) => type.id));
        const hit = slots.some((slot) => closed.has(slot.typeId));
        const seatHit = cart.seats.some((seat) => closed.has(seat.typeId));
        if (hit || seatHit) {
            setSlots(slots.filter((slot) => !closed.has(slot.typeId)));
            setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith("tickets."))));
            cart.removeTypes(closed);
            setFlash({
                tone: "neutral",
                title: "Uma sessão escolhida já terminou",
                text: "Tiramos esse ingresso do pedido. Escolha outro horário antes de seguir.",
            });
        }
    }

    const showFlash = (next: TicketFlash) => {
        setFlash(next);
        requestAnimationFrame(() => flashRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    };

    const clearError = (...keys: string[]) =>
        setErrors((current) => {
            const next = { ...current };
            keys.forEach((key) => delete next[key]);
            return next;
        });

    /** Os erros dos ingressos são por posição: mudou a lista, somem todos. */
    const clearTicketErrors = () =>
        setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith("tickets."))));

    const setBuyerField = (field: keyof Buyer, value: string) => {
        setBuyer((current) => ({ ...current, [field]: value }));
        clearError(`buyer.${field}`, ...(forMe ? ["tickets.0.holder_name", "tickets.0.holder_cpf"] : []));
    };

    const countOf = (typeId: number) => slots.filter((slot) => slot.typeId === typeId).length;
    const full = max !== null && slots.length >= max;

    const addSlot = (typeId: number) => {
        if (full) return;
        setSlots((current) => [...current, { key: `s${nextKey.current++}`, typeId }]);
        clearTicketErrors();
    };

    /** Tira o último ingresso deste tipo (ou o ingresso `key`). */
    const removeSlot = (typeId: number, key?: string) => {
        setSlots((current) => {
            const index = key
                ? current.findIndex((slot) => slot.key === key)
                : current.map((slot) => slot.typeId).lastIndexOf(typeId);
            return index < 0 ? current : current.filter((_, i) => i !== index);
        });
        clearTicketErrors();
    };

    const holderAt = (slot: Slot) => holders[slot.key] ?? EMPTY_HOLDER;
    const setHolderAt = (slot: Slot, index: number, change: Partial<Holder>) => {
        setHolders((current) => ({ ...current, [slot.key]: { ...(current[slot.key] ?? EMPTY_HOLDER), ...change } }));
        clearError(`tickets.${index}.holder_name`, `tickets.${index}.holder_cpf`);
    };
    /** Quem vai usar o ingresso `index`: o primeiro é de quem compra, se marcado. */
    const personAt = (slot: Slot, index: number): Holder =>
        index === 0 && forMe ? { name: buyer.name, cpf: buyer.cpf } : holderAt(slot);

    const seatHolderOf = (seatId: number) => seatHolders[seatId] ?? BUYER_HOLDER;
    const setSeatHolder = (seatId: number, change: Partial<SeatHolder>) => {
        setSeatHolders((current) => ({ ...current, [seatId]: { ...(current[seatId] ?? BUYER_HOLDER), ...change } }));
        clearError(`seat.${seatId}.holder_name`, `seat.${seatId}.holder_cpf`);
        setSeatErrors((current) => {
            const next = { ...current };
            delete next[seatId];
            return next;
        });
    };

    /** O corpo do pedido (e do `quote`): entradas e, depois, os lugares. */
    const payload = (): { buyer: GuestBuyer; tickets: GuestTicketItem[] } => {
        const tickets: GuestTicketItem[] = slots.map((slot, index) => {
            const person = personAt(slot, index);
            return { type_id: slot.typeId, holder_name: person.name.trim(), holder_cpf: onlyDigits(person.cpf) };
        });
        for (const seat of cart.seats) {
            const holder = seatHolderOf(seat.seatId);
            tickets.push({
                type_id: seat.typeId,
                seat_id: seat.seatId,
                holder_name: (holder.other ? holder.name : buyer.name).trim(),
                holder_cpf: onlyDigits(holder.other ? holder.cpf : buyer.cpf),
            });
        }
        return {
            buyer: { cpf: onlyDigits(buyer.cpf), name: buyer.name.trim(), email: buyer.email.trim(), phone: onlyDigits(buyer.phone) },
            tickets,
        };
    };

    const validate = (): Record<string, string> => {
        const found: Record<string, string> = {};
        if (!buyer.name.trim()) found["buyer.name"] = "Informe seu nome.";
        if (!isValidCpf(buyer.cpf)) found["buyer.cpf"] = "CPF inválido.";
        if (!EMAIL.test(buyer.email.trim())) found["buyer.email"] = "E-mail inválido.";
        if (onlyDigits(buyer.phone).length < 10) found["buyer.phone"] = "Telefone com DDD.";

        slots.forEach((slot, index) => {
            if (index === 0 && forMe) return; // os dados de quem compra já foram conferidos acima
            const person = holderAt(slot);
            if (!person.name.trim()) found[`tickets.${index}.holder_name`] = "Informe o nome de quem vai usar.";
            if (!isValidCpf(person.cpf)) found[`tickets.${index}.holder_cpf`] = "CPF inválido.";
        });

        // Mesmo CPF em dois ingressos: só em diárias de dias diferentes.
        slots.forEach((slot, index) => {
            const cpf = onlyDigits(personAt(slot, index).cpf);
            if (cpf.length !== 11 || found[`tickets.${index}.holder_cpf`]) return;
            const type = typeById.get(slot.typeId);
            const clash = slots.slice(0, index).some((other, otherIndex) => {
                if (onlyDigits(personAt(other, otherIndex).cpf) !== cpf) return false;
                const otherType = typeById.get(other.typeId);
                const bothDaily = type?.validity === "day" && otherType?.validity === "day";
                return !bothDaily || type?.day_id === otherType?.day_id;
            });
            if (clash) {
                found[`tickets.${index}.holder_cpf`] = event.multi_day
                    ? hasPassport
                        ? "Este CPF já está em outro ingresso do mesmo dia (ou num passaporte) deste pedido."
                        : "Este CPF já está em outra diária do mesmo dia deste pedido."
                    : "Um ingresso por CPF: este CPF já está em outro ingresso.";
            }
        });
        // [lugares] Responsável que não é quem compra: nome e CPF.
        cart.seats.forEach((seat) => {
            const holder = seatHolderOf(seat.seatId);
            if (!holder.other) return;
            if (!holder.name.trim()) found[`seat.${seat.seatId}.holder_name`] = "Informe o nome do responsável.";
            if (!isValidCpf(holder.cpf)) found[`seat.${seat.seatId}.holder_cpf`] = "CPF inválido.";
        });
        return found;
    };

    const localIssues = validate();
    const hasItems = slots.length > 0 || cart.seats.length > 0;
    const complete = hasItems && Object.keys(localIssues).length === 0;

    // [v10] O `quote` só com os dados completos (é o mesmo corpo do pedido). A
    // chave leva só o que muda o cálculo (tipos, CPFs, lugares, cupom): mudar um
    // nome não refaz a conta; o corpo inteiro é lido na hora da chamada.
    const current = payload();
    const quoteKey = complete
        ? JSON.stringify({
              buyer: current.buyer.cpf,
              tickets: current.tickets.map((item) => [item.type_id, item.seat_id ?? null, item.holder_cpf]),
              coupon: coupon?.code ?? null,
          })
        : null;
    const { state: quoteState, retry: retryQuote } = useOrderQuote(quoteKey, () => {
        const body = payload();
        return quoteGuestOrder(event.id, body.buyer, body.tickets, coupon?.code ?? null);
    });
    const refusal = quoteRefusal(quoteState, quoteKey);
    const canSubmit = quoteAllowsSubmit(quoteState, quoteKey);

    // A recusa (do `quote` ou do pedido) no lugar certo: o campo, o ingresso, o lugar ou o cupom.
    const marksFor = (result: TicketFailure) => {
        const reason = result.reason ?? "";
        const flashData = refusalFlash(result, "", event.days);
        const text = flashData.text || flashData.title;
        const fields: Record<string, string> = {};
        const seats: Record<number, string> = {};
        let couponText: string | null = null;
        const seatAt = (i: number) => (i >= slots.length ? cart.seats[i - slots.length] : undefined);

        if (COUPON_REASONS.has(reason)) {
            couponText = couponRefusalText(result, event.days);
            return { fields, seats, coupon: couponText };
        }
        // Erros de campo do Laravel ("buyer.email", "tickets.0.holder_cpf").
        for (const [key, messages] of Object.entries(result.fieldErrors)) {
            if (!messages[0]) continue;
            const match = /^tickets\.(\d+)\.(.+)$/.exec(key);
            const seat = match ? seatAt(Number(match[1])) : undefined;
            if (seat) {
                const field = match?.[2] ?? "";
                if (seatHolderOf(seat.seatId).other && (field === "holder_name" || field === "holder_cpf")) {
                    fields[`seat.${seat.seatId}.${field}`] = messages[0];
                } else {
                    seats[seat.seatId] = messages[0];
                }
            } else {
                fields[key] = messages[0];
            }
        }
        if (reason === "seat_taken" && Array.isArray(result.context.seat_ids)) {
            for (const seatId of result.context.seat_ids.map(Number)) seats[seatId] = SEAT_TAKEN_TEXT;
        }
        if (reason === "seat_captive" && Number.isInteger(Number(result.context.seat_id))) {
            seats[Number(result.context.seat_id)] = SEAT_CAPTIVE_TEXT;
        }
        // [bloqueio] Mesa bloqueada para o site: `seat_not_found` com `context.seat_id` e a mensagem da Lara.
        if (reason === "seat_not_found" && Number.isInteger(Number(result.context.seat_id))) {
            seats[Number(result.context.seat_id)] = text;
        }
        // Recusa de um ingresso: `context.index` (+ `context.field`).
        const index = Number(result.context.index);
        const seatPick = Number.isInteger(index) ? seatAt(index) : undefined;
        if (seatPick && !seats[seatPick.seatId]) seats[seatPick.seatId] = reason === "seat_taken" ? SEAT_TAKEN_TEXT : text;
        if (Number.isInteger(index) && index >= 0 && index < slots.length) {
            const field =
                reason === "session_closed"
                    ? "type_id"
                    : typeof result.context.field === "string"
                      ? result.context.field
                      : reason === "holder_is_member" || reason === "already_has_ticket"
                        ? "holder_cpf"
                        : "type_id";
            fields[`tickets.${index}.${field}`] =
                reason === "holder_is_member"
                    ? "Este CPF é de sócio: o sócio compra o próprio ingresso entrando com o login de sócio."
                    : reason === "already_has_ticket"
                      ? flashData.title
                      : text;
        }
        // `already_has_ticket` sem índice: destaca pelo CPF mascarado (`context.cpf`).
        if (reason === "already_has_ticket" && !Number.isInteger(index)) {
            slots.forEach((slot, i) => {
                if (cpfMatchesMasked(personAt(slot, i).cpf, result.context.cpf)) fields[`tickets.${i}.holder_cpf`] = flashData.title;
            });
        }
        return { fields, seats, coupon: couponText };
    };

    const quoteMarks = refusal ? marksFor(refusal) : { fields: {}, seats: {}, coupon: null };
    const shownErrors: Record<string, string> = { ...quoteMarks.fields, ...errors };

    // Recusa do `quote` que muda o evento (lote, estoque, lugar): relê, uma vez por pedido calculado.
    const reloadedFor = useRef<string | null>(null);
    useEffect(() => {
        if (!refusal || quoteState.status !== "error" || reloadedFor.current === quoteState.key) return;
        reloadedFor.current = quoteState.key;
        if (EVENT_RELOAD_REASONS.has(refusal.reason ?? "")) onEventReload();
    }, [refusal, quoteState, onEventReload]);

    const submit = async () => {
        if (busy.current) return;
        setErrors(localIssues);
        if (Object.keys(localIssues).length > 0) {
            showFlash({ tone: "alert", title: "Confira os campos marcados", text: "" });
            return;
        }
        if (!hasItems) {
            showFlash({ tone: "alert", title: "Escolha ao menos um ingresso ou um lugar", text: "" });
            return;
        }
        if (!canSubmit) return;

        busy.current = true;
        setPending(true);
        setFlash(null);
        setCouponError(null);
        setSeatErrors({});
        try {
            const body = payload();
            const result = await createGuestOrder(event.id, body.buyer, body.tickets, coupon?.code ?? null);
            if (result.ok) {
                saveBuyer(buyer);
                router.push(orderHref(result.data.id, "guest"));
                return;
            }

            const reason = result.reason ?? "";
            const marks = marksFor(result);
            if (marks.coupon) {
                setCouponError(marks.coupon);
                return;
            }
            // [sessões] A sessão da diária terminou: os ingressos dela saem do pedido.
            const closedType = reason === "session_closed" ? Number(result.context.type_id) : NaN;
            if (Number.isInteger(closedType)) {
                setSlots((list) => list.filter((slot) => slot.typeId !== closedType));
                cart.removeTypes(new Set([closedType]));
                setErrors({});
            } else {
                setErrors(marks.fields);
            }
            // [lugares] Recusa de lugar no pedido: volta ao mapa relido.
            const seatAt = (i: number) => (i >= slots.length ? cart.seats[i - slots.length] : undefined);
            if (SEAT_REASONS.has(reason) || reason === "map_not_found") cart.handleRefusal(result, seatAt);
            setSeatErrors(reason === "seat_taken" || reason === "seat_captive" ? {} : marks.seats);
            const flashData = refusalFlash(result, "Não foi possível criar o pedido", event.days);
            showFlash({
                ...flashData,
                title: seatLimitTitle(result, cart.seats.length) ?? flashData.title,
                text: reason === "session_closed" ? SESSION_CLOSED_TEXT : flashData.text,
            });
            if (EVENT_RELOAD_REASONS.has(reason)) await onEventReload();
        } finally {
            busy.current = false;
            setPending(false);
        }
    };

    const fieldClass = (key: string, fullWidth = false) =>
        `${fullWidth ? style.fieldFull : style.field} ${shownErrors[key] ? style.fieldInvalid : ""}`;
    const fieldError = (key: string) => shownErrors[key] && <span className={style.fieldError}>{shownErrors[key]}</span>;

    /** Uma linha de tipo com o preço do lote atual e o −/+ (ou por que não está à venda). */
    const stepper = (type: TicketType, label: string) => {
        const price = priceFor(type.lot, "guest");
        const buyable = isBuyable(type, "guest");
        const count = countOf(type.id);
        const why =
            closedTypeText(type, event.days) ??
            (!type.available ? "Indisponível" : isMembersOnly(type.lot) ? "Só para sócios" : null);
        // [locais] "Inclui Parque Aquático": só informação, não muda venda nem preço.
        const badge = areasBadge(type.areas);
        return (
            <div key={type.id} className={`${style.stepRow} ${buyable ? "" : style.typeOff}`}>
                <div className={style.stepInfo}>
                    <strong>{label}</strong>
                    <span className={style.hint}>
                        {buyable && price !== null ? (
                            <>
                                <span className={style.mono}>{formatBRL(price)}</span>
                                {type.lot?.name ? ` · ${type.lot.name}` : ""}
                            </>
                        ) : (
                            why
                        )}
                    </span>
                    {type.description && <span className={style.hint}>{type.description}</span>}
                    {badge && (
                        <span className={style.hint}>
                            <FontAwesomeIcon icon={faWater} /> {badge}
                        </span>
                    )}
                </div>
                {(buyable || count > 0) && (
                    <div className={style.stepper} role="group" aria-label={`Quantidade de ${label}`}>
                        <button
                            type="button"
                            onClick={() => removeSlot(type.id)}
                            disabled={pending || count === 0}
                            aria-label={`Menos um ${label}`}
                        >
                            <FontAwesomeIcon icon={faMinus} />
                        </button>
                        <output aria-live="polite">{count}</output>
                        <button
                            type="button"
                            onClick={() => addSlot(type.id)}
                            disabled={pending || full || !buyable}
                            aria-label={`Mais um ${label}`}
                        >
                            <FontAwesomeIcon icon={faPlus} />
                        </button>
                    </div>
                )}
            </div>
        );
    };

    /** Os tipos de entrada: um dia só; ou por data (e horário) e o passaporte. */
    const typeChooser = () => {
        if (!event.multi_day) return <div className={style.stepList}>{groups.single.map((type) => stepper(type, type.name))}</div>;
        return (
            <div className={style.stack}>
                {groups.passport.length > 0 && (
                    <div className={style.stepGroup}>
                        <span className={style.stepGroupTitle}>Passaporte · vale todos os dias</span>
                        <div className={style.stepList}>{groups.passport.map((type) => stepper(type, type.name))}</div>
                    </div>
                )}
                {groups.dates.map((date) => (
                    <div key={date.date} className={style.stepGroup}>
                        <span className={style.stepGroupTitle}>
                            {date.sessions ? date.label : date.days[0]?.day.label ?? date.label}
                            {!date.sessions && date.days[0] && (
                                <span className={style.dayHours}>{formatDayHours(date.days[0].day)}</span>
                            )}
                            {date.closed && <span className={style.taken}> · Encerrado</span>}
                        </span>
                        {date.days.map(({ day, types }) => (
                            <Fragment key={day.id}>
                                {date.sessions && (
                                    <span className={style.sessionDate}>
                                        {formatDayHours(day)}
                                        {day.name ? ` · ${day.name}` : ""}
                                    </span>
                                )}
                                {types.length === 0 ? (
                                    <span className={style.hint}>
                                        Sem ingresso à venda {date.sessions ? "neste horário" : "neste dia"}.
                                    </span>
                                ) : (
                                    <div className={style.stepList}>{types.map((type) => stepper(type, type.name))}</div>
                                )}
                            </Fragment>
                        ))}
                    </div>
                ))}
            </div>
        );
    };

    const preview: PreviewLine[] = capCouponPreview([
        ...slots.map((slot, index) => {
            const type = typeById.get(slot.typeId);
            const price = type ? priceFor(type.lot, "guest") ?? 0 : 0;
            const name = personAt(slot, index).name.trim();
            return {
                key: slot.key,
                label: `${name || `Ingresso ${index + 1}`} · ${type ? typeLabel(type, event.days) : ""}`,
                price,
                discount: couponPreviewDiscount(coupon, slot.typeId, price, "guest"),
            };
        }),
        ...cart.seats.map((seat) => {
            const holder = seatHolderOf(seat.seatId);
            const name = (holder.other ? holder.name : buyer.name).trim();
            return {
                key: `seat-${seat.seatId}`,
                label: `${name || "Responsável"} · ${seatName(seat.typeName, seat.label)} · ${placesText(seat.places)} (não é entrada)`,
                price: seat.price,
                discount: couponPreviewDiscount(coupon, seat.typeId, seat.price, "guest"),
            };
        }),
    ], coupon);
    const total = quoteTotal(
        quoteState,
        quoteKey,
        preview.reduce((sum, line) => sum + line.price - line.discount, 0)
    );

    return (
        <div className={style.stack}>
            {onMemberMode ? (
                <Note tone="info" icon={faUser}>
                    Você está comprando como <strong>não sócio</strong> (preço de não sócio), para quem não é do seu título.{" "}
                    <button type="button" className={ui.linkButton} onClick={onMemberMode}>
                        Voltar à compra de sócio
                    </button>
                </Note>
            ) : (
                <Note tone="info" icon={faRightToBracket}>
                    É sócio? <Link href={loginHref} className={ui.linkButton}>Entre com sua conta</Link> para comprar pelo
                    preço de sócio{anyMembersOnly ? " e ver os lotes só para sócios" : ""}.
                </Note>
            )}

            <section className={ui.section} aria-labelledby="ingressos-pedido">
                <div className={ui.sectionHead}>
                    <h2 className={ui.sectionTitle} id="ingressos-pedido">
                        Ingressos
                    </h2>
                    <span className={ui.muted}>
                        Um por pessoa{max !== null ? ` · até ${max} por pedido` : ""}.
                    </span>
                </div>
                {typeChooser()}
                {full && <span className={style.hint}>Você chegou ao limite de {max} ingressos por pedido.</span>}
            </section>

            <SeatSection
                event={event}
                kind="guest"
                cart={cart}
                max={max}
                errors={{ ...quoteMarks.seats, ...seatErrors }}
                disabled={pending}
                renderHolder={(seat) => {
                    const holder = seatHolderOf(seat.seatId);
                    const key = (field: string) => `seat.${seat.seatId}.${field}`;
                    return (
                        <>
                            <label className={style.choiceRow}>
                                <input
                                    type="checkbox"
                                    className={style.check}
                                    checked={!holder.other}
                                    onChange={(e) => setSeatHolder(seat.seatId, { other: !e.target.checked })}
                                    disabled={pending}
                                />
                                Responsável: quem está comprando{!holder.other && buyer.name.trim() ? ` (${buyer.name.trim()})` : ""}
                            </label>
                            {holder.other && (
                                <div className={style.fieldGrid}>
                                    <div className={fieldClass(key("holder_name"))}>
                                        <label htmlFor={`resp-nome-${seat.seatId}`}>Nome do responsável</label>
                                        <input
                                            id={`resp-nome-${seat.seatId}`}
                                            value={holder.name}
                                            onChange={(e) => setSeatHolder(seat.seatId, { name: e.target.value })}
                                            disabled={pending}
                                        />
                                        {fieldError(key("holder_name"))}
                                    </div>
                                    <div className={fieldClass(key("holder_cpf"))}>
                                        <label htmlFor={`resp-cpf-${seat.seatId}`}>CPF do responsável</label>
                                        <input
                                            id={`resp-cpf-${seat.seatId}`}
                                            inputMode="numeric"
                                            className={style.mono}
                                            placeholder="000.000.000-00"
                                            value={holder.cpf}
                                            onChange={(e) => setSeatHolder(seat.seatId, { cpf: maskCpf(e.target.value) })}
                                            disabled={pending}
                                        />
                                        {fieldError(key("holder_cpf"))}
                                    </div>
                                </div>
                            )}
                        </>
                    );
                }}
            />

            <section className={ui.panel} aria-labelledby="comprador">
                <h2 className={ui.sectionTitle} id="comprador">
                    Seus dados
                </h2>
                <p className={style.hint}>
                    Para onde enviamos os ingressos e o link do pedido.
                    {remembered && (
                        <>
                            {" "}
                            Preenchemos com os dados da sua última compra neste aparelho.{" "}
                            <button
                                type="button"
                                className={ui.linkButton}
                                onClick={() => {
                                    forgetBuyer();
                                    setRemembered(false);
                                    setBuyer((currentBuyer) => ({ ...currentBuyer, name: "", email: "", phone: "" }));
                                }}
                                disabled={pending}
                            >
                                Não sou eu
                            </button>
                        </>
                    )}
                </p>
                <div className={style.fieldGrid}>
                    <div className={fieldClass("buyer.name", true)}>
                        <label htmlFor="comprador-nome">Nome completo</label>
                        <input id="comprador-nome" autoComplete="name" value={buyer.name} onChange={(e) => setBuyerField("name", e.target.value)} disabled={pending} />
                        {fieldError("buyer.name")}
                    </div>
                    <div className={fieldClass("buyer.cpf")}>
                        <label htmlFor="comprador-cpf">CPF</label>
                        <input
                            id="comprador-cpf"
                            inputMode="numeric"
                            className={style.mono}
                            placeholder="000.000.000-00"
                            value={buyer.cpf}
                            onChange={(e) => setBuyerField("cpf", maskCpf(e.target.value))}
                            disabled={pending}
                        />
                        {fieldError("buyer.cpf")}
                    </div>
                    <div className={fieldClass("buyer.phone")}>
                        <label htmlFor="comprador-telefone">Telefone</label>
                        <input
                            id="comprador-telefone"
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel-national"
                            className={style.mono}
                            placeholder="(00) 00000-0000"
                            value={buyer.phone}
                            onChange={(e) => setBuyerField("phone", maskPhone(e.target.value))}
                            disabled={pending}
                        />
                        {fieldError("buyer.phone")}
                    </div>
                    <div className={fieldClass("buyer.email", true)}>
                        <label htmlFor="comprador-email">E-mail</label>
                        <input
                            id="comprador-email"
                            type="email"
                            autoComplete="email"
                            value={buyer.email}
                            onChange={(e) => setBuyerField("email", e.target.value)}
                            disabled={pending}
                        />
                        {fieldError("buyer.email")}
                    </div>
                </div>
            </section>

            {slots.length > 0 && (
                <section className={ui.section} aria-labelledby="quem-usa">
                    <div className={ui.sectionHead}>
                        <h2 className={ui.sectionTitle} id="quem-usa">
                            Quem vai usar
                        </h2>
                        <span className={ui.muted}>O ingresso é nominal: nome e CPF de quem vai entrar.</span>
                    </div>
                    {slots.map((slot, index) => {
                        const type = typeById.get(slot.typeId);
                        const holder = holderAt(slot);
                        const mine = index === 0 && forMe;
                        const hasError = Object.keys(shownErrors).some((key) => key.startsWith(`tickets.${index}.`));
                        return (
                            <div key={slot.key} className={`${style.ticketRow} ${hasError ? style.ticketRowError : ""}`}>
                                <div className={style.ticketRowHead}>
                                    <span className={style.ticketRowTitle}>
                                        Ingresso {index + 1}
                                        {type && <span className={ui.muted}> · {typeLabel(type, event.days)}</span>}
                                    </span>
                                    <button
                                        type="button"
                                        className={ui.linkButton}
                                        onClick={() => removeSlot(slot.typeId, slot.key)}
                                        disabled={pending}
                                        aria-label={`Tirar o ingresso ${index + 1}`}
                                    >
                                        <FontAwesomeIcon icon={faTrashCan} /> Tirar
                                    </button>
                                </div>
                                {index === 0 && (
                                    <label className={style.choiceRow}>
                                        <input
                                            type="checkbox"
                                            className={style.check}
                                            checked={forMe}
                                            onChange={(e) => {
                                                setForMe(e.target.checked);
                                                clearTicketErrors();
                                            }}
                                            disabled={pending}
                                        />
                                        O ingresso é para mim{forMe && buyer.name.trim() ? ` (${buyer.name.trim()})` : ""}
                                    </label>
                                )}
                                {mine ? (
                                    <>
                                        {fieldError("tickets.0.holder_cpf")}
                                        {fieldError("tickets.0.holder_name")}
                                    </>
                                ) : (
                                    <div className={style.fieldGrid}>
                                        <div className={fieldClass(`tickets.${index}.holder_name`)}>
                                            <label htmlFor={`nome-${slot.key}`}>Nome de quem vai usar</label>
                                            <input
                                                id={`nome-${slot.key}`}
                                                value={holder.name}
                                                onChange={(e) => setHolderAt(slot, index, { name: e.target.value })}
                                                disabled={pending}
                                            />
                                            {fieldError(`tickets.${index}.holder_name`)}
                                        </div>
                                        <div className={fieldClass(`tickets.${index}.holder_cpf`)}>
                                            <label htmlFor={`cpf-${slot.key}`}>CPF de quem vai usar</label>
                                            <input
                                                id={`cpf-${slot.key}`}
                                                inputMode="numeric"
                                                className={style.mono}
                                                placeholder="000.000.000-00"
                                                value={holder.cpf}
                                                onChange={(e) => setHolderAt(slot, index, { cpf: maskCpf(e.target.value) })}
                                                disabled={pending}
                                            />
                                            {fieldError(`tickets.${index}.holder_cpf`)}
                                        </div>
                                    </div>
                                )}
                                {fieldError(`tickets.${index}.type_id`)}
                            </div>
                        );
                    })}
                </section>
            )}

            <section className={ui.panel} aria-labelledby="resumo-nao-socio">
                <h2 className={ui.sectionTitle} id="resumo-nao-socio">
                    Resumo
                </h2>
                <CouponField
                    eventId={event.id}
                    kind="guest"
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
                    preview={preview}
                    emptyHint={`Escolha os ingressos${event.has_map ? " (ou um lugar no mapa)" : ""} com o − e o +.`}
                    incompleteHint="Complete seus dados e os de quem vai usar para ver o total final."
                    onRetry={retryQuote}
                />
                <p className={style.hint}>
                    O total é calculado pelo clube na hora. Ao reservar, os ingressos ficam guardados por alguns
                    minutos enquanto você paga. Enviamos os ingressos e o link do pedido para o seu e-mail.
                </p>
            </section>

            <div ref={flashRef}>{flash && <SocialFlashBox flash={flash} onClose={() => setFlash(null)} />}</div>

            <div className={style.actionBar}>
                <div className={style.actionTotal}>
                    <strong>{formatBRL(total)}</strong>
                    <span>{itemsCountText(slots.length, cart.seats.length)} · o pagamento vem em seguida</span>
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
        </div>
    );
}
