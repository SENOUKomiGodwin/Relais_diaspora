import { ApiError } from "./client";

/**
 * Erreurs de validation 422 de l'API, présentées en français par champ.
 * L'API répond en anglais (messages Laravel) : on traduit les motifs
 * connus et on conserve le message brut en repli.
 */

/** Libellé français des champs de RegisterInput. */
export const FIELD_LABELS: Record<string, string> = {
  pseudo: "Pseudonyme",
  email: "Adresse e-mail",
  phone: "Téléphone",
  password: "Mot de passe",
  role: "Type de compte",
  kind: "Votre activité",
  consent: "Consentement",
};

/** Extrait `errors` d'un ApiError 422, `null` sinon. */
export function validationErrors(err: unknown): Record<string, string[]> | null {
  if (err instanceof ApiError && err.status === 422 && err.errors) {
    return err.errors;
  }
  return null;
}

/** Traduit un message Laravel connu ; renvoie `null` si non reconnu. */
function translate(message: string): string | null {
  const m = message.toLowerCase();
  if (m.includes("pseudo") && m.includes("taken")) return "Ce pseudonyme est déjà utilisé.";
  if (m.includes("pseudo") && m.includes("not allowed")) return "Ce pseudonyme n'est pas autorisé.";
  if (m.includes("pseudo")) return "Pseudonyme invalide (3 à 40 caractères, lettres, chiffres et tirets).";
  if (m.includes("email") && m.includes("taken")) return "Cette adresse e-mail est déjà utilisée.";
  if (m.includes("email")) return "Adresse e-mail invalide.";
  if (m.includes("phone") && m.includes("taken")) return "Ce numéro de téléphone est déjà utilisé.";
  if (m.includes("phone")) return "Numéro de téléphone invalide.";
  if (m.includes("password") && (m.includes("min") || m.includes("least") || /\d/.test(m))) {
    return "Le mot de passe doit contenir au moins 10 caractères.";
  }
  if (m.includes("password")) return "Mot de passe invalide.";
  if (m.includes("role")) return "Type de compte invalide.";
  if (m.includes("kind")) return "Type d'activité invalide.";
  if (m.includes("consent")) return "Vous devez accepter la politique de confidentialité.";
  return null;
}

/**
 * Message affichable pour un champ : première erreur traduite,
 * sinon le message brut de l'API, sinon `null`.
 */
export function fieldMessage(raw: string[] | undefined): string | null {
  if (!raw || raw.length === 0) return null;
  for (const message of raw) {
    const translated = translate(message);
    if (translated) return translated;
  }
  return raw[0] ?? null;
}

/** Tous les messages 422 traduits, dédupliqués, pour affichage global. */
export function allFieldMessages(errors: Record<string, string[]>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const [field, messages] of Object.entries(errors)) {
    const label = FIELD_LABELS[field] ?? field;
    for (const raw of messages) {
      const text = translate(raw) ?? raw;
      const line = `${label} : ${text}`;
      if (!seen.has(line)) {
        seen.add(line);
        out.push(line);
      }
    }
  }
  return out;
}
