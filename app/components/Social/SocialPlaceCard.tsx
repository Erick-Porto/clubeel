"use client";

import type { ReactNode } from "react";
import { faChampagneGlasses, faImages } from "@fortawesome/free-solid-svg-icons";
import ui from "../../../styles/ui.module.css";
import style from "../../../styles/social.module.css";
import { Media, MediaTag } from "../UI/ui";
import SocialPlaceFacts from "./SocialPlaceFacts";
import type { SocialPlace } from "../../../services/social-api";
import { formatBRL } from "../../../utils/social";
import { capaSrc, fotoSrc } from "../../../utils/social-fotos";

interface SocialPlaceCardProps {
    place: SocialPlace;
    /** Linha acima do nome (o grupo, na lista de um dia). */
    kicker?: ReactNode;
    /** Selo ao lado do nome (status do dia). */
    badge?: ReactNode;
    /** Cartão esmaecido: espaço que não dá para reservar naquele dia. */
    dimmed?: boolean;
    /** Ação no rodapé (link ou botão). Sem ela, o cartão não tem rodapé. */
    footer?: ReactNode;
}

/**
 * Cartão de um espaço social: foto (capa; sem capa, a miniatura da primeira
 * foto da galeria), diária, selo de fotos, nome e ficha. O mesmo na vitrine
 * ("pelo espaço") e na lista de um dia ("pela data").
 */
export default function SocialPlaceCard({ place, kicker, badge, dimmed = false, footer }: SocialPlaceCardProps) {
    return (
        <article className={`${style.placeCard} ${dimmed ? style.placeCardDimmed : ""}`}>
            <Media
                src={capaSrc(place.image, place.photos) ?? fotoSrc(place.photos[0]?.thumb_path ?? place.photos[0]?.path)}
                alt={`Foto de ${place.name}`}
                area="social"
                icon={faChampagneGlasses}
                ratio="wide"
            >
                <MediaTag>
                    <span className={ui.mono}>{formatBRL(place.price)}</span>&nbsp;/ diária
                </MediaTag>
                {place.photos.length > 0 && (
                    <MediaTag side="right" icon={faImages}>
                        {place.photos.length} foto{place.photos.length === 1 ? "" : "s"}
                    </MediaTag>
                )}
            </Media>
            <div className={style.placeBody}>
                {kicker && <span className={style.placeKicker}>{kicker}</span>}
                <div className={style.placeTitleRow}>
                    <h3 className={style.placeName}>{place.name}</h3>
                    {badge}
                </div>
                <SocialPlaceFacts place={place} />
            </div>
            {footer && <div className={style.placeFoot}>{footer}</div>}
        </article>
    );
}
