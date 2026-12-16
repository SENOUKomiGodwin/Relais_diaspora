import { describe, expect, it } from "vitest";
import { ApiError } from "./client";
import { allFieldMessages, fieldMessage, validationErrors } from "./errors";

describe("validationErrors", () => {
  it("extrait errors d'un ApiError 422", () => {
    const err = new ApiError(422, "Validation", {
      errors: { pseudo: ["The pseudo has already been taken."] },
    });
    expect(validationErrors(err)).toEqual({
      pseudo: ["The pseudo has already been taken."],
    });
  });

  it("renvoie null pour les autres statuts et erreurs non-API", () => {
    expect(validationErrors(new ApiError(401, "Non authentifié"))).toBeNull();
    expect(validationErrors(new Error("x"))).toBeNull();
    expect(validationErrors(null)).toBeNull();
  });
});

describe("fieldMessage", () => {
  it("traduit les doublons pseudo/email/phone en français", () => {
    expect(fieldMessage(["The pseudo has already been taken."])).toBe(
      "Ce pseudonyme est déjà utilisé."
    );
    expect(fieldMessage(["The email has already been taken."])).toBe(
      "Cette adresse e-mail est déjà utilisée."
    );
    expect(fieldMessage(["The phone has already been taken."])).toBe(
      "Ce numéro de téléphone est déjà utilisé."
    );
  });

  it("traduit les règles de format connues", () => {
    expect(fieldMessage(["The password must be at least 10 characters."])).toBe(
      "Le mot de passe doit contenir au moins 10 caractères."
    );
    expect(fieldMessage(["The email field must be a valid email address."])).toBe(
      "Adresse e-mail invalide."
    );
  });

  it("renvoie le message brut si non traduit, null si absent", () => {
    expect(fieldMessage(["Some unknown rule."])).toBe("Some unknown rule.");
    expect(fieldMessage([])).toBeNull();
    expect(fieldMessage(undefined)).toBeNull();
  });
});

describe("allFieldMessages", () => {
  it("préfixe chaque message du libellé français du champ et déduplique", () => {
    const lines = allFieldMessages({
      pseudo: ["The pseudo has already been taken."],
      email: ["The email has already been taken."],
    });
    expect(lines).toEqual([
      "Pseudonyme : Ce pseudonyme est déjà utilisé.",
      "Adresse e-mail : Cette adresse e-mail est déjà utilisée.",
    ]);
  });
});
