"use client";

/**
 * Caminho "Calendário › Local" dos espaços sociais: o sócio escolhe primeiro
 * a DATA (calendário com quantos espaços estão livres em cada dia) e depois o
 * ESPAÇO, entre todos os daquele dia. O outro caminho ("Local › Calendário")
 * é a vitrine + página do espaço; os dois terminam no mesmo formulário
 * (`SocialBookingForm`) e no mesmo `POST social/bookings` com `place_id` e
 * `date`.
 *
 * Nada aqui é decidido no front: os livres por dia vêm de `social/calendar`,
 * o status de cada espaço no dia vem de `social/availability/day` (já na
 * ordem certa: livres primeiro) e quem aceita ou recusa é o POST. Nada é
 * guardado em cache — a disponibilidade muda a cada pré-reserva, então cada
 * mês, cada dia e cada volta à lista é uma leitura nova.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "react-toastify";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faArrowLeft,
    faArrowRight,
    faBan,
    faCalendarXmark,
    faCircleExclamation,
    faLock,
    faMagnifyingGlass,
    faMinus,
    faRotateRight,
} from "@fortawesome/free-solid-svg-icons";
import globalStyle from "../../../styles/page.module.css";
import ui from "../../../styles/ui.module.css";
import replayStyle from "../../../styles/replay.module.css";
import style from "../../../styles/social.module.css";
import Header from "../../components/Common/header";
import Footer from "../../components/Common/footer";
import { Loading, LoadingScreen } from "../../components/Common/loading";
import ReplayNotice from "../../components/Replay/ReplayNotice";
import { SocialCover } from "../../components/UI/covers";
import { PageHeader, Pill, SearchBar, matchesSearch } from "../../components/UI/ui";
import SocialPathSwitch from "../../components/Social/SocialPathSwitch";
import SocialCountCalendar from "../../components/Social/SocialCountCalendar";
import SocialPlaceCard from "../../components/Social/SocialPlaceCard";
import SocialPlaceFacts from "../../components/Social/SocialPlaceFacts";
import SocialLimitsPanel from "../../components/Social/SocialLimitsPanel";
import SocialFlashBox from "../../components/Social/SocialFlashBox";
import SocialBookingForm, { type SocialCatalog } from "../../components/Social/SocialBookingForm";
import {
    fetchSocialCatalog,
    fetchSocialDayPlaces,
    fetchSocialGroups,
    fetchSocialLimits,
    fetchSocialMonthCounts,
    type SocialBooking,
    type SocialDayPlace,
    type SocialFailure,
    type SocialGroup,
    type SocialLimits,
    type SocialMonthCounts,
} from "../../../services/social-api";
import {
    CONTACT_NOTICE,
    currentClubMonth,
    formatBRL,
    formatDayLong,
    lastNavigableMonth,
    refusalFlash,
    shiftMonth,
    type SocialFlash,
} from "../../../utils/social";

/** Selo do espaço que não dá para reservar no dia. Status desconhecido = "Indisponível". */
function statusPill(status: string) {
    if (status === "reserved") return <Pill kind="off" icon={faBan}>Reservado</Pill>;
    if (status === "blocked") return <Pill kind="danger" icon={faLock}>Bloqueado</Pill>;
    return <Pill kind="off" icon={faMinus}>Indisponível</Pill>;
}

export default function SocialByDatePage() {
    const { status } = useSession();
    const router = useRouter();

    const [groups, setGroups] = useState<SocialGroup[]>([]);
    /** `null` = todos os grupos. */
    const [groupFilter, setGroupFilter] = useState<number | null>(null);

    const [month, setMonth] = useState(currentClubMonth);
    const [counts, setCounts] = useState<SocialMonthCounts | null>(null);
    const [countsLoading, setCountsLoading] = useState(false);

    const [selectedDate, setSelectedDate] = useState<string | null>(null);
    const [dayPlaces, setDayPlaces] = useState<SocialDayPlace[]>([]);
    const [dayLoading, setDayLoading] = useState(false);
    const [dayError, setDayError] = useState<string | null>(null);
    const [query, setQuery] = useState("");

    /** Espaço escolhido na lista do dia: com ele, a tela mostra o formulário. */
    const [chosen, setChosen] = useState<SocialDayPlace | null>(null);
    const [catalog, setCatalog] = useState<SocialCatalog>({ beverages: [], furniture: [] });
    const [limits, setLimits] = useState<SocialLimits | null>(null);
    const [flash, setFlash] = useState<SocialFlash | null>(null);

    const flashRef = useRef<HTMLDivElement>(null);
    const dayRef = useRef<HTMLElement>(null);
    // Descartam respostas de um mês/dia que o sócio já deixou para trás.
    const countsRequest = useRef(0);
    const dayRequest = useRef(0);

    const loadGroups = useCallback(async () => {
        const result = await fetchSocialGroups();
        if (result.ok) setGroups(result.data);
    }, []);

    /**
     * Grupo do filtro que deixou de existir (ou de ser social): a Lara responde
     * 404 `place_not_social`. Avisa com o texto dela, volta para "Todos" e relê
     * os grupos.
     */
    const handleGroupGone = useCallback(
        (failure: SocialFailure) => {
            toast.error(failure.error);
            setGroupFilter(null);
            loadGroups();
        },
        [loadGroups]
    );

    const loadCounts = useCallback(async () => {
        const request = ++countsRequest.current;
        setCountsLoading(true);
        const result = await fetchSocialMonthCounts(month, groupFilter);
        if (request !== countsRequest.current) return;
        if (result.ok) {
            // A Lara pode não ecoar `month`: o pedido foi deste mês.
            setCounts({ ...result.data, month });
        } else {
            setCounts(null);
            if (result.reason === "place_not_social") handleGroupGone(result);
            else if (result.kind !== "unauthorized") toast.error(result.error);
        }
        setCountsLoading(false);
    }, [month, groupFilter, handleGroupGone]);

    const loadDay = useCallback(
        async (date: string) => {
            const request = ++dayRequest.current;
            setDayLoading(true);
            setDayError(null);
            const result = await fetchSocialDayPlaces(date, groupFilter);
            if (request !== dayRequest.current) return;
            if (result.ok) {
                setDayPlaces(result.data.places);
            } else {
                setDayPlaces([]);
                if (result.reason === "place_not_social") handleGroupGone(result);
                else if (result.kind !== "unauthorized") setDayError(result.error);
            }
            setDayLoading(false);
        },
        [groupFilter, handleGroupGone]
    );

    const loadLimits = useCallback(async (groupId: number | null) => {
        if (!groupId) {
            setLimits(null);
            return;
        }
        const result = await fetchSocialLimits(groupId);
        setLimits(result.ok ? result.data : null);
    }, []);

    const loadCatalog = useCallback(async () => {
        // Bebidas e mesas/cadeiras. Catálogo que falhar volta vazio: a
        // pré-reserva segue sem aqueles itens.
        setCatalog(await fetchSocialCatalog());
    }, []);

    useEffect(() => {
        if (status === "authenticated") {
            loadGroups();
            loadCatalog();
        }
    }, [status, loadGroups, loadCatalog]);

    useEffect(() => {
        if (status === "authenticated") loadCounts();
    }, [status, loadCounts]);

    // Escolher um dia ou trocar o filtro relê a lista do dia (o `place_group_id`
    // vai nas duas chamadas). Voltar do formulário relê pelo `backToDay`.
    useEffect(() => {
        if (status === "authenticated" && selectedDate) loadDay(selectedDate);
    }, [status, selectedDate, loadDay]);

    const selectDate = (date: string) => {
        setSelectedDate(date);
        setFlash(null);
        // No celular a lista fica embaixo do calendário.
        requestAnimationFrame(() => dayRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    };

    const choosePlace = (place: SocialDayPlace) => {
        setChosen(place);
        setFlash(null);
        setLimits(null);
        loadLimits(place.group?.id ?? null);
        requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    };

    /** Volta à lista do dia, sempre relida (a disponibilidade pode ter mudado). */
    const backToDay = useCallback(() => {
        setChosen(null);
        if (selectedDate) loadDay(selectedDate);
        loadCounts();
    }, [selectedDate, loadDay, loadCounts]);

    const onCreated = (booking: SocialBooking) => {
        toast.success(`Pré-reserva enviada! ${CONTACT_NOTICE}`, { autoClose: 9000 });
        router.push(booking.id > 0 ? `/espacos-sociais/reservas/${booking.id}` : "/espacos-sociais/reservas");
    };

    /** Mesmo tratamento da página do espaço; recusa de data volta à lista do dia, relida. */
    const onRefusal = (failure: SocialFailure) => {
        if (failure.kind === "unauthorized") return; // o interceptor já levou ao login
        if (failure.kind === "server" && failure.status >= 500) return; // API_CONSUME já avisou

        setFlash(refusalFlash(failure, "Não foi possível enviar a pré-reserva"));

        switch (failure.reason) {
            case "date_unavailable":
            case "date_blocked":
            case "out_of_window":
            case "place_not_social":
                // Outro sócio pode ter reservado entre a lista e o envio.
                backToDay();
                requestAnimationFrame(() => flashRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
                return;
            case "limit_reached":
                loadLimits(chosen?.group?.id ?? null);
                break;
            case "beverage_unavailable":
            case "item_limit":
                loadCatalog();
                break;
        }
        requestAnimationFrame(() => flashRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    };

    if (status === "loading") return <LoadingScreen />;

    const startMonth = currentClubMonth();
    // Setas até a maior antecedência do filtro (todos os grupos ou o escolhido).
    // É só navegação: o que está fora da janela vem `available: 0` da Lara.
    const filteredGroups = groupFilter ? groups.filter((group) => group.id === groupFilter) : groups;
    const maxAntecedence = filteredGroups.reduce((max, group) => Math.max(max, group.maximum_antecedence), 0);
    const lastMonth = lastNavigableMonth(maxAntecedence);
    const flashBox = <div ref={flashRef}>{flash && <SocialFlashBox flash={flash} onClose={() => setFlash(null)} />}</div>;

    let body: React.ReactNode;
    if (chosen && selectedDate) {
        const rules = groups.find((group) => group.id === chosen.group?.id)?.rules ?? null;
        body = (
            <div className={style.placeLayout}>
                <div className={style.detailColumn}>
                    <div className={style.panel}>
                        <h2 className={style.panelTitle}>{formatBRL(chosen.price)} / diária</h2>
                        <SocialPlaceFacts place={chosen} />
                    </div>

                    <SocialLimitsPanel limits={limits} />

                    {rules && (
                        <details className={style.rules}>
                            <summary>Regras do clube{chosen.group ? ` para ${chosen.group.name}` : ""}</summary>
                            <p className={style.rulesText}>{rules}</p>
                        </details>
                    )}
                </div>

                <div className={style.detailColumn}>
                    {flashBox}
                    <SocialBookingForm
                        key={chosen.id}
                        place={chosen}
                        date={selectedDate}
                        catalog={catalog}
                        onSaved={onCreated}
                        onRefusal={onRefusal}
                    />
                </div>
            </div>
        );
    } else {
        let dayBody: React.ReactNode = null;
        if (selectedDate) {
            if (dayLoading) {
                dayBody = <Loading />;
            } else if (dayError) {
                dayBody = (
                    <ReplayNotice
                        icon={faCircleExclamation}
                        title="Não conseguimos carregar os espaços deste dia"
                        description={dayError}
                        tone="alert"
                        action={
                            <button type="button" className={replayStyle.replayButton} onClick={() => loadDay(selectedDate)}>
                                <FontAwesomeIcon icon={faRotateRight} /> Tentar novamente
                            </button>
                        }
                    />
                );
            } else if (dayPlaces.length === 0) {
                dayBody = (
                    <ReplayNotice
                        icon={faCalendarXmark}
                        title="Nenhum espaço neste dia"
                        description="Escolha outra data no calendário."
                    />
                );
            } else {
                const free = dayPlaces.filter((place) => place.status === "available").length;
                // Busca pelo nome do espaço ou do grupo, sem mexer na ordem da Lara.
                const visiblePlaces = dayPlaces.filter((place) => matchesSearch(query, place.name, place.group?.name));
                dayBody = (
                    <>
                        <p className={ui.muted}>
                            {free > 0
                                ? `${free} de ${dayPlaces.length} espaço${dayPlaces.length === 1 ? "" : "s"} livre${free === 1 ? "" : "s"} neste dia.`
                                : "Nenhum espaço livre neste dia. Escolha outra data no calendário."}
                        </p>
                        <SearchBar id="busca-espacos-dia" value={query} onChange={setQuery} placeholder="Buscar churrasqueira, salão ou espaço" />
                        {visiblePlaces.length === 0 && (
                            <ReplayNotice
                                icon={faMagnifyingGlass}
                                title={`Nada encontrado para “${query}”`}
                                description="Confira a grafia ou limpe a busca."
                            />
                        )}
                        <div className={style.placeGrid}>
                            {visiblePlaces.map((place) => {
                                const available = place.status === "available";
                                return (
                                    <SocialPlaceCard
                                        key={place.id}
                                        place={place}
                                        kicker={place.group?.name}
                                        badge={available ? undefined : statusPill(place.status)}
                                        dimmed={!available}
                                        footer={
                                            available ? (
                                                <button type="button" className={style.placeAction} onClick={() => choosePlace(place)}>
                                                    Reservar <FontAwesomeIcon icon={faArrowRight} />
                                                </button>
                                            ) : undefined
                                        }
                                    />
                                );
                            })}
                        </div>
                    </>
                );
            }
        }

        body = (
            <>
                {groups.length > 1 && (
                    <div className={style.filterChips} role="group" aria-label="Filtrar por tipo de espaço">
                        {[{ id: null as number | null, name: "Todos" }, ...groups].map((group) => (
                            <button
                                key={group.id ?? "todos"}
                                type="button"
                                className={`${style.filterChip} ${groupFilter === group.id ? style.filterChipActive : ""}`}
                                aria-pressed={groupFilter === group.id}
                                onClick={() => setGroupFilter(group.id)}
                            >
                                {group.name}
                            </button>
                        ))}
                    </div>
                )}

                <div className={style.byDateCalendar}>
                    <SocialCountCalendar
                        month={month}
                        counts={counts}
                        loading={countsLoading}
                        selectedDate={selectedDate}
                        onSelect={selectDate}
                        onPrev={() => setMonth((current) => shiftMonth(current, -1))}
                        onNext={() => setMonth((current) => shiftMonth(current, 1))}
                        canPrev={month > startMonth}
                        canNext={month < lastMonth}
                    />
                </div>

                {flashBox}

                <section ref={dayRef} className={style.groupBlock} aria-labelledby="espacos-do-dia">
                    {selectedDate ? (
                        <>
                            <div className={style.groupHead}>
                                <h2 className={`${ui.sectionTitle} ${ui.capFirst}`} id="espacos-do-dia">
                                    {formatDayLong(selectedDate)}
                                </h2>
                            </div>
                            {dayBody}
                        </>
                    ) : (
                        <p className={style.notice} id="espacos-do-dia">
                            Escolha um dia no calendário para ver os espaços daquela data.
                        </p>
                    )}
                </section>
            </>
        );
    }

    return (
        <div className={globalStyle.page}>
            <Header />
            <SocialCover />

            <main className={`${globalStyle.main} ${ui.page}`}>
                {chosen && selectedDate ? (
                    <PageHeader
                        kicker={chosen.group?.name ?? "Espaço social"}
                        title={chosen.name}
                        lead={
                            <>
                                Pré-reserva para <strong className={ui.capFirst}>{formatDayLong(selectedDate)}</strong>.
                            </>
                        }
                        actions={
                            <button type="button" className={`${ui.btn} ${ui.btnSecondary}`} onClick={backToDay}>
                                <FontAwesomeIcon icon={faArrowLeft} /> Trocar de espaço
                            </button>
                        }
                    />
                ) : (
                    <PageHeader
                        title="Espaços sociais"
                        lead={
                            <>
                                Escolha primeiro a <strong>data</strong>: o calendário mostra quantos espaços estão livres
                                em cada dia. Depois, escolha o espaço e envie a pré-reserva; a secretaria analisa, faz o
                                contrato com você e libera o pagamento por aqui.
                            </>
                        }
                    />
                )}

                {!chosen && <SocialPathSwitch active="data" />}

                {body}
            </main>

            <Footer />
        </div>
    );
}
