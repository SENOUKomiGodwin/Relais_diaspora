import type { components } from "../api/schema";

/**
 * Libellés et formats de la fonctionnalité « demandes et offres » (F1b).
 * Le contrat `docs/api/openapi.yaml` fait foi : les statuts et types
 * ci-dessous reprennent exactement les enums du schéma.
 */

export type RequestType = components["schemas"]["RequestType"];
export type RequestStatus = components["schemas"]["RequestStatus"];
export type Request = components["schemas"]["Request"];
export type Offer = components["schemas"]["Offer"];
export type Mission = components["schemas"]["Mission"];

export const REQUEST_TYPES: RequestType[] = ["course", "service", "maison", "construction"];

export const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
  course: "Course",
  service: "Service",
  maison: "Maison",
  construction: "Construction",
};

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  publiee: "Publiée",
  attribuee: "Attribuée",
  cloturee: "Clôturée",
  annulee: "Annulée",
};

export const OFFER_STATUS_LABELS: Record<string, string> = {
  en_attente: "En attente",
  acceptee: "Acceptée",
  refusee: "Refusée",
  retiree: "Retirée",
};

/** Montant entier XOF au format français : « 25 000 FCFA ». */
export function formatXof(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${value.toLocaleString("fr-FR").replace(/\s/g, " ")} FCFA`;
}

/** Date ISO → « 5 janvier 2027 » (français, sans heure). */
export function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(date);
}

/** Délai en heures → formulation courte (« 24 h », « 3 j »). */
export function formatDelayFr(hours: number | null | undefined): string {
  if (!hours || hours <= 0) return "—";
  if (hours % 24 === 0) {
    const days = hours / 24;
    return days === 1 ? "24 h" : `${days} jours`;
  }
  return `${hours} h`;
}

/** Une demande est « ouverte » (visible des intervenants) tant qu'elle est publiée. */
export function isOpen(request: Pick<Request, "status">): boolean {
  return request.status === "publiee";
}

/**
 * Enveloppe paginée Laravel (`data` + `meta`), typée souplement :
 * le contrat documente `data`, `meta` porte total/per_page/last_page.
 */
export type Paged<T> = {
  items: T[];
  total: number;
  perPage: number;
  currentPage: number;
  lastPage: number;
};

export function pageOf<T>(payload: unknown): Paged<T> {
  const body = payload as {
    data?: T[];
    meta?: { total?: number; per_page?: number; current_page?: number; last_page?: number };
  };
  const meta = body?.meta ?? {};
  const perPage = meta.per_page ?? body?.data?.length ?? 0;
  return {
    items: body?.data ?? [],
    total: meta.total ?? body?.data?.length ?? 0,
    perPage,
    currentPage: meta.current_page ?? 1,
    lastPage: meta.last_page ?? 1,
  };
}
