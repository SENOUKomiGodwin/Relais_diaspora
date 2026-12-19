import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MissionDetail from "./MissionDetail";
import DeliveryValidation from "./DeliveryValidation";
import Payment from "./Payment";
import MissionChat from "./MissionChat";
import ReportProblem from "./ReportProblem";
import type { Mission } from "../lib/missions";

// Rôle et profil courant simulés (useAuth)
let mockRole: "client" | "intervenant" = "client";
vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({ role: mockRole, me: { id: "me-1", pseudo: "Moi", role: mockRole } }),
}));

// --- Helpers ---------------------------------------------------------------

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type FetchCall = { url: string; method: string; body?: unknown; headers?: Record<string, string> };
let calls: FetchCall[] = [];
let fetchMock: ReturnType<typeof vi.fn>;

function lastCall(): FetchCall {
  return calls[calls.length - 1];
}

const missionEnRoute: Mission = {
  id: "m-1",
  status: "en_route",
  client: { id: "me-1", pseudo: "ClientTest", role: "client" },
  provider: { id: "p-1", pseudo: "Kossi", role: "intervenant" },
  request: {
    id: "r-1",
    type: "course",
    title: "Courses pour la famille",
    location_public: "Lomé, Adidogomé",
    status: "attribuee",
  },
  offer: { id: "o-1", price_xof: 25000 },
  steps: [],
  payment: null,
} as Mission;

function missionFixture(overrides: Partial<Mission> = {}): Mission {
  return { ...missionEnRoute, ...overrides } as Mission;
}

/** Route les appels fetch selon l'URL ; `handlers` retourne la réponse. */
function mockApi(handlers: {
  mission?: Mission;
  messages?: unknown[];
  payment?: unknown;
  receipt?: unknown;
  onPost?: (url: string, body: unknown) => Response | undefined;
}) {
  fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    let body: unknown;
    try {
      body = init?.body ? JSON.parse(String(init.body)) : undefined;
    } catch {
      body = init?.body; // FormData ou autre corps non JSON
    }
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url, method, body, headers });

    if (method === "POST" && handlers.onPost) {
      const custom = handlers.onPost(url, body);
      if (custom) return custom;
    }
    if (url.includes("/messages")) {
      return jsonResponse({ data: handlers.messages ?? [], meta: { last_page: 1, current_page: 1 } });
    }
    if (url.includes("/receipt")) {
      return jsonResponse({ data: handlers.receipt ?? {} });
    }
    if (url.includes("/payments/")) {
      return jsonResponse({ data: handlers.payment ?? {} });
    }
    if (url.includes("/missions/")) {
      return jsonResponse({ data: handlers.mission ?? missionFixture() });
    }
    return jsonResponse({ data: {} });
  });
}

function renderAt(url: string, pattern: string, element: React.ReactElement) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path={pattern} element={element} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => cleanup());

beforeEach(() => {
  calls = [];
  mockRole = "client";
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  vi.restoreAllMocks();
});

// --- MissionDetail ----------------------------------------------------------

describe("MissionDetail", () => {
  it("affiche la mission réelle : titre, statut, montant", async () => {
    mockApi({ mission: missionFixture() });
    renderAt("/missions/m-1", "/missions/:id", <MissionDetail />);

    expect(await screen.findByText("Courses pour la famille")).toBeTruthy();
    expect(screen.getAllByText("En route").length).toBeGreaterThan(0);
    expect(screen.getByText(/25 000 FCFA/)).toBeTruthy();
    expect(lastCall().url).toContain("/api/v1/missions/m-1");
  });

  it("client en route : génère le code de remise une seule fois", async () => {
    mockApi({
      mission: missionFixture(),
      onPost: (url) =>
        url.includes("delivery-code") && !url.includes("validate")
          ? jsonResponse({ data: missionFixture(), delivery_code: "482915" })
          : undefined,
    });
    renderAt("/missions/m-1", "/missions/:id", <MissionDetail />);

    fireEvent.click(await screen.findByRole("button", { name: "Générer le code de remise" }));

    await waitFor(() => expect(screen.getByText("482915")).toBeTruthy());
    const post = calls.find((c) => c.method === "POST" && c.url.includes("delivery-code"));
    expect(post?.url).toContain("/api/v1/missions/m-1/delivery-code");
    // Le code n'est plus régénérable : le bouton a disparu
    expect(screen.queryByRole("button", { name: "Générer le code de remise" })).toBeNull();
  });

  it("intervenant attribuée : déclare une étape via multipart", async () => {
    mockRole = "intervenant";
    mockApi({ mission: missionFixture({ status: "attribuee" }) });
    renderAt("/missions/m-1", "/missions/:id", <MissionDetail />);

    fireEvent.click(await screen.findByRole("button", { name: "Envoyer l'étape" }));

    await waitFor(() => {
      const post = calls.find((c) => c.method === "POST" && c.url.includes("/steps"));
      expect(post).toBeTruthy();
      expect(post?.body).toBeInstanceOf(FormData);
      expect((post?.body as FormData).get("status")).toBe("en_cours");
    });
  });
});

// --- DeliveryValidation -----------------------------------------------------

describe("DeliveryValidation", () => {
  it("intervenant : saisit le code à 6 chiffres et valide la remise", async () => {
    mockRole = "intervenant";
    mockApi({
      mission: missionFixture({ status: "en_route" }),
      onPost: (url) =>
        url.includes("delivery-code/validate")
          ? jsonResponse({ data: missionFixture({ status: "livree" }) })
          : undefined,
    });
    renderAt("/missions/m-1/validation-livraison", "/missions/:id/validation-livraison", <DeliveryValidation />);

    const inputs = await screen.findAllByLabelText(/Chiffre/);
    for (let i = 0; i < 6; i++) {
      fireEvent.change(inputs[i], { target: { value: String(i + 1) } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Confirmer la remise" }));

    await waitFor(() => {
      const post = calls.find((c) => c.method === "POST" && c.url.includes("validate"));
      expect(post?.url).toContain("/api/v1/missions/m-1/delivery-code/validate");
      expect(post?.body).toEqual({ code: "123456" });
    });
    expect(await screen.findByText(/Remise validée/)).toBeTruthy();
  });

  it("code refusé (422) : message clair et cases vidées", async () => {
    mockRole = "intervenant";
    mockApi({
      mission: missionFixture({ status: "en_route" }),
      onPost: () =>
        jsonResponse({ message: "Code invalide", errors: { code: ["Code invalide ou expiré"] } }, 422),
    });
    renderAt("/missions/m-1/validation-livraison", "/missions/:id/validation-livraison", <DeliveryValidation />);

    const inputs = await screen.findAllByLabelText(/Chiffre/);
    for (let i = 0; i < 6; i++) {
      fireEvent.change(inputs[i], { target: { value: "9" } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Confirmer la remise" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText(/Code invalide ou expiré/)).toBeTruthy();
  });
});

// --- Payment ----------------------------------------------------------------

describe("Payment", () => {
  it("client sans paiement : POST /payments avec Idempotency-Key", async () => {
    mockApi({
      mission: missionFixture({ status: "attribuee", payment: null }),
      payment: { id: "pay-1", status: "attente_fonds", amount_xof: 25000 },
    });
    renderAt("/missions/m-1/paiement", "/missions/:id/paiement", <Payment />);

    fireEvent.click(await screen.findByRole("button", { name: /Payer 25 000 FCFA/ }));

    await waitFor(() => {
      const post = calls.find((c) => c.method === "POST" && c.url.includes("/payments"));
      expect(post?.url).toContain("/api/v1/payments");
      expect(post?.body).toEqual({ mission_id: "m-1" });
      expect(post?.headers?.["Idempotency-Key"]).toBeTruthy();
    });
  });

  it("client, paiement séquestré + mission livrée : confirmation OTP", async () => {
    mockApi({
      mission: missionFixture({
        status: "livree",
        payment: { id: "pay-1", status: "sequestre", amount_xof: 25000 },
      }),
      payment: { id: "pay-1", status: "sequestre", amount_xof: 25000 },
      onPost: (url) =>
        url.includes("/otp")
          ? jsonResponse({ data: {} }, 202)
          : url.includes("/confirm")
            ? jsonResponse({ data: { id: "pay-1", status: "versement_envoye" } })
            : undefined,
    });
    renderAt("/missions/m-1/paiement", "/missions/:id/paiement", <Payment />);

    fireEvent.click(await screen.findByRole("button", { name: /Valider la remise/ }));
    await waitFor(() => expect(calls.some((c) => c.url.includes("/otp"))).toBe(true));

    const otpInputs = await screen.findAllByLabelText(/Chiffre/);
    for (let i = 0; i < 6; i++) {
      fireEvent.change(otpInputs[i], { target: { value: "1" } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Confirmer avec le code" }));

    await waitFor(() => {
      const confirm = calls.find((c) => c.method === "POST" && c.url.includes("/confirm"));
      expect(confirm?.body).toEqual({ otp: "111111" });
    });
  });
});

// --- MissionChat ------------------------------------------------------------

describe("MissionChat", () => {
  const messages = [
    {
      id: "msg-1",
      sender: { id: "p-1", pseudo: "Kossi", role: "intervenant" },
      body: "Bonjour, je prépare les courses.",
      was_masked: false,
      created_at: "2027-01-01T10:00:00Z",
    },
    {
      id: "msg-2",
      sender: { id: "me-1", pseudo: "Moi", role: "client" },
      body: "Merci !",
      was_masked: true,
      created_at: "2027-01-01T10:01:00Z",
    },
  ];

  it("affiche les messages réels et envoie un message", async () => {
    mockApi({
      mission: missionFixture(),
      messages,
      onPost: (url, body) =>
        url.includes("/messages")
          ? jsonResponse({ data: { id: "msg-3", sender: { id: "me-1", pseudo: "Moi" }, body: (body as { body: string }).body } })
          : undefined,
    });
    renderAt("/missions/m-1/chat", "/missions/:id/chat", <MissionChat />);

    expect(await screen.findByText("Bonjour, je prépare les courses.")).toBeTruthy();
    expect(screen.getByText(/Coordonnées masquées/)).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText("Votre message..."), {
      target: { value: "D'accord" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));

    await waitFor(() => {
      const post = calls.find((c) => c.method === "POST" && c.url.includes("/messages"));
      expect(post?.body).toEqual({ body: "D'accord" });
    });
  });

  it("428 : propose d'accepter la politique puis renvoie le message", async () => {
    let policyAccepted = false;
    mockApi({
      mission: missionFixture(),
      messages: [],
      onPost: (url) => {
        if (url.includes("chat-policy/accept")) {
          policyAccepted = true;
          return jsonResponse({ data: {} });
        }
        if (url.includes("/messages")) {
          return policyAccepted
            ? jsonResponse({ data: { id: "msg-9", sender: { id: "me-1" }, body: "ok" } })
            : jsonResponse({ message: "Politique non acceptée" }, 428);
        }
        return undefined;
      },
    });
    renderAt("/missions/m-1/chat", "/missions/:id/chat", <MissionChat />);

    fireEvent.change(await screen.findByPlaceholderText("Votre message..."), {
      target: { value: "Bonjour" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));

    fireEvent.click(await screen.findByRole("button", { name: "J'accepte la politique" }));
    await waitFor(() => expect(calls.some((c) => c.url.includes("chat-policy/accept"))).toBe(true));

    // Après acceptation, l'utilisateur renvoie son message manuellement
    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    await waitFor(() => {
      const posts = calls.filter((c) => c.method === "POST" && c.url.includes("/messages"));
      expect(posts.length).toBe(2);
    });
  });
});

// --- ReportProblem ----------------------------------------------------------

describe("ReportProblem", () => {
  it("ouvre un litige via POST /payments/{id}/dispute", async () => {
    mockApi({
      mission: missionFixture({
        status: "livree",
        payment: { id: "pay-1", status: "sequestre", amount_xof: 25000 },
      }),
      onPost: (url) =>
        url.includes("/dispute") ? jsonResponse({ data: { id: "d-1", status: "ouvert" } }, 201) : undefined,
    });
    renderAt("/missions/m-1/report-problem", "/missions/:id/report-problem", <ReportProblem />);

    fireEvent.change(await screen.findByPlaceholderText(/Décrivez précisément/), {
      target: { value: "Le livreur n'est pas venu." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Envoyer le signalement" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmer" }));

    await waitFor(() => {
      const post = calls.find((c) => c.method === "POST" && c.url.includes("/dispute"));
      expect(post?.url).toContain("/api/v1/payments/pay-1/dispute");
      expect((post?.body as { reason: string }).reason).toContain("Le livreur n'est pas venu.");
    });
  });
});
