import type { components } from "../api/schema";
import { formatDateFr, formatDateTimeFr, formatXof } from "./missions";

export { formatDateFr, formatDateTimeFr, formatXof };

/**
 * Libellés et formats du back-office (F3) : validation des
 * intervenants, alertes du moteur de détection, litiges et
 * restrictions. Les enums reprennent `docs/api/openapi.yaml`.
 */

export type BackofficeProvider = components["schemas"]["BackofficeProvider"];
export type Alert = components["schemas"]["Alert"];
export type Dispute = components["schemas"]["Dispute"];
export type PublicUser = components["schemas"]["PublicUser"];

export type ProviderValidationStatus = "en_attente" | "valide" | "refuse";
export type AlertStatus = "ouverte" | "en_cours" | "traitee";
export type AlertReason = "contact" | "manager_contact" | "circumvention" | "recidive";
export type DisputeStatus = "ouvert" | "tranche";
export type DisputeDecision = "release" | "refund";
export type ProviderKind = "livreur" | "prestataire" | "gardien";

export const PROVIDER_STATUS_LABELS: Record<ProviderValidationStatus, string> = {
  en_attente: "En attente",
  valide: "Validé",
  refuse: "Refusé",
};

export const PROVIDER_KIND_LABELS: Record<ProviderKind, string> = {
  livreur: "Livreur",
  prestataire: "Prestataire",
  gardien: "Gardien",
};

export const ALERT_STATUS_LABELS: Record<AlertStatus, string> = {
  ouverte: "Ouverte",
  en_cours: "En cours",
  traitee: "Traitée",
};

export const ALERT_REASON_LABELS: Record<AlertReason, string> = {
  contact: "Échange de coordonnées",
  manager_contact: "Contact d'un intermédiaire",
  circumvention: "Contournement de la plateforme",
  recidive: "Récidive",
};

export const DISPUTE_STATUS_LABELS: Record<DisputeStatus, string> = {
  ouvert: "Ouvert",
  tranche: "Tranché",
};

export const DISPUTE_DECISION_LABELS: Record<DisputeDecision, string> = {
  release: "Versement à l'intervenant",
  refund: "Remboursement du client",
};

/** Libellé court du pseudo, jamais d'e-mail ni de téléphone (contrat). */
export function userLabel(user: PublicUser | null | undefined): string {
  return user?.pseudo ?? "—";
}
