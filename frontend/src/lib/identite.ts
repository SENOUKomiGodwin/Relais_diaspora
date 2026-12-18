import type { components } from "../api/schema";

/**
 * Libellés français de la fonctionnalité « compte » (profil).
 * Les valeurs reprennent exactement les enums du schéma `Me`
 * (GET /me) — ni e-mail ni téléphone n'y figurent.
 */

export type Me = components["schemas"]["Me"];

export const ROLE_LABELS: Record<string, string> = {
  client: "Client",
  intervenant: "Intervenant",
  responsable: "Responsable",
  admin: "Administrateur",
};

export const ACCOUNT_STATUS_LABELS: Record<string, string> = {
  actif: "Actif",
  en_attente: "En attente",
  restreint: "Restreint",
  suspendu: "Suspendu",
};

export const VALIDATION_STATUS_LABELS: Record<string, string> = {
  en_attente: "En attente de validation",
  valide: "Validé",
  refuse: "Refusé",
};

export const PROVIDER_KIND_LABELS: Record<string, string> = {
  livreur: "Livreur",
  prestataire: "Prestataire",
  gardien: "Gardien",
};

export function roleLabel(role: string | null | undefined): string {
  return (role && ROLE_LABELS[role]) ?? "—";
}

export function accountStatusLabel(status: string | null | undefined): string {
  return (status && ACCOUNT_STATUS_LABELS[status]) ?? "—";
}

export function validationStatusLabel(status: string | null | undefined): string {
  if (!status) return "—";
  return VALIDATION_STATUS_LABELS[status] ?? status;
}

export function providerKindLabel(kind: string | null | undefined): string {
  if (!kind) return "—";
  return PROVIDER_KIND_LABELS[kind] ?? kind;
}
