import type { components } from "../api/schema";

export { formatXof } from "./demandes";

/**
 * Libellés et formats de la fonctionnalité « mission, chat, paiement » (F2).
 * Le contrat `docs/api/openapi.yaml` fait foi : les enums ci-dessous
 * reprennent exactement les valeurs du schéma.
 */

export type Mission = components["schemas"]["Mission"];
export type MissionStep = components["schemas"]["MissionStep"];
export type MissionStatus = components["schemas"]["MissionStatus"];
export type MissionPayment = components["schemas"]["MissionPayment"];
export type Payment = components["schemas"]["Payment"];
export type PaymentReceipt = components["schemas"]["PaymentReceipt"];
export type ChatMessage = components["schemas"]["Message"];
export type FileRef = components["schemas"]["File"];
export type PublicUser = components["schemas"]["PublicUser"];

export const MISSION_STATUS_LABELS: Record<MissionStatus, string> = {
  publiee: "Publiée",
  attribuee: "Attribuée",
  en_cours: "En cours",
  preuve_deposee: "Preuve déposée",
  en_route: "En route",
  livree: "Livrée",
  confirmee: "Confirmée",
  annulee: "Annulée",
};

/** Ordre chronologique des étapes d'une mission (machine à états serveur). */
export const MISSION_ORDER: MissionStatus[] = [
  "publiee",
  "attribuee",
  "en_cours",
  "preuve_deposee",
  "en_route",
  "livree",
  "confirmee",
];

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  initie: "Paiement initié",
  attente_fonds: "En attente des fonds",
  sequestre: "Fonds séquestrés",
  versement_envoye: "Versement envoyé",
  attente_confirmation: "En attente de confirmation",
  cloture: "Clôturé",
  litige: "Litige en cours",
  rembourse: "Remboursé",
  echoue: "Échoué",
};

/** Transitions que l'intervenant peut déclarer via POST /missions/{id}/steps. */
export function providerNextSteps(status: MissionStatus | undefined): MissionStatus[] {
  switch (status) {
    case "attribuee":
      return ["en_cours"];
    case "en_cours":
      return ["preuve_deposee"];
    case "preuve_deposee":
      return ["en_route"];
    default:
      return [];
  }
}

export function missionTitle(mission: Mission | undefined): string {
  return mission?.request?.title ?? "Mission";
}

export function missionType(mission: Mission | undefined): string | null {
  const type = mission?.request?.type;
  return type ? type : null;
}

/** Montant convenu : prix de l'offre retenue, sinon montant du paiement. */
export function missionAmountXof(mission: Mission | undefined): number | null {
  return mission?.offer?.price_xof ?? mission?.payment?.amount_xof ?? null;
}

export function isParticipant(meId: string | undefined, user: PublicUser | undefined): boolean {
  return !!meId && !!user?.id && user.id === meId;
}

/** Formate une date/heure ISO en français court (« 18 juin 2026, 09:20 »). */
export function formatDateTimeFr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(date);
}

/** Formate une date ISO en français sans heure (« 18 juin 2026 »). */
export function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(date);
}
