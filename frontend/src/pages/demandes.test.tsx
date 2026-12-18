import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NewMission from "./NewMission";
import RequestDetail from "./RequestDetail";
import MakeOffer from "./MakeOffer";
import { formatXof } from "../lib/demandes";
import type { Request, Offer } from "../lib/demandes";

// Rôle courant simulé pour RequestDetail (useAuth)
let mockRole: "client" | "intervenant" = "client";
vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({ role: mockRole, user: null }),
}));

// --- Helpers ---------------------------------------------------------------

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type FetchCall = { url: string; method: string; body?: unknown };
let calls: FetchCall[] = [];
let fetchMock: ReturnType<typeof vi.fn>;

function lastCall(): FetchCall {
  return calls[calls.length - 1];
}

const baseRequest: Request = {
  id: "req-1",
  type: "course",
  title: "Courses marché",
  description: "Faire les courses du marché",
  location_public: "Cotonou, Akpakpa",
  status: "publiee",
  budget_max_xof: 25000,
  created_at: "2027-01-01T10:00:00Z",
} as Request;

function renderAt(url: string, pattern: string, element: React.ReactElement) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path={pattern} element={element} />
        <Route path="/missions/:id" element={<p>Mission { "{id}" }</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => cleanup());

beforeEach(() => {
  calls = [];
  mockRole = "client";
  fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    calls.push({
      url,
      method,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    return jsonResponse({ data: {} });
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.restoreAllMocks();
});

// --- Formatage -------------------------------------------------------------

describe("formatXof", () => {
  it("formate un entier XOF au format français", () => {
    expect(formatXof(25000)).toBe("25 000 FCFA");
    expect(formatXof(1000000)).toBe("1 000 000 FCFA");
    expect(formatXof(null)).toBe("—");
  });
});

// --- NewMission : un test par type -----------------------------------------

function fillCommonFields() {
  fireEvent.change(screen.getByLabelText("Titre de la demande"), {
    target: { value: "Ma demande de test" },
  });
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: "Description détaillée de la demande" },
  });
  fireEvent.change(screen.getByLabelText(/Lieu public/), {
    target: { value: "Cotonou" },
  });
}

describe("NewMission", () => {
  it("course : envoie les clés exactes du contrat", async () => {
    renderAt("/nouvelle-mission", "/nouvelle-mission", <NewMission />);
    fillCommonFields();
    fireEvent.change(screen.getByLabelText(/Budget maximum/), { target: { value: "30000" } });
    fireEvent.change(screen.getByLabelText("Lieu de ramassage"), { target: { value: "Marché" } });
    fireEvent.change(screen.getByLabelText("Lieu de livraison"), { target: { value: "Domicile" } });
    fireEvent.change(screen.getByLabelText("Article 1"), { target: { value: "Riz 25kg" } });
    fireEvent.change(screen.getByLabelText("Quantité"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText(/Prix plafond unitaire/), { target: { value: "15000" } });

    fireEvent.click(screen.getByRole("button", { name: "Publier la demande" }));

    await waitFor(() => expect(lastCall().method).toBe("POST"));
    expect(lastCall().url).toContain("/api/v1/requests");
    const body = lastCall().body as Record<string, unknown>;
    expect(body.type).toBe("course");
    expect(body.title).toBe("Ma demande de test");
    expect(body.location_public).toBe("Cotonou");
    expect(body.budget_max_xof).toBe(30000);
    expect(body.details).toEqual({ pickup_place: "Marché", delivery_place: "Domicile" });
    expect(body.items).toEqual([{ label: "Riz 25kg", quantity: 2, unit_price_max_xof: 15000 }]);
    // address_private vide → clé omise
    expect(body).not.toHaveProperty("address_private");
  });

  it("service : envoie category et appointment_at", async () => {
    renderAt("/nouvelle-mission", "/nouvelle-mission", <NewMission />);
    fireEvent.click(screen.getByRole("button", { name: "Service" }));
    fillCommonFields();
    fireEvent.change(screen.getByLabelText("Catégorie du service"), { target: { value: "ménage" } });
    fireEvent.change(screen.getByLabelText(/Rendez-vous souhaité/), {
      target: { value: "2027-02-01T09:00" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Publier la demande" }));

    await waitFor(() => expect(lastCall().method).toBe("POST"));
    const body = lastCall().body as { type: string; details: Record<string, unknown> };
    expect(body.type).toBe("service");
    expect(body.details.category).toBe("ménage");
    expect(body.details.appointment_at).toBe(new Date("2027-02-01T09:00").toISOString());
    expect(body).not.toHaveProperty("items");
    expect(body).not.toHaveProperty("budget_max_xof");
  });

  it("maison : adresse privée obligatoire, période et checks", async () => {
    renderAt("/nouvelle-mission", "/nouvelle-mission", <NewMission />);
    fireEvent.click(screen.getByRole("button", { name: "Maison" }));
    fillCommonFields();
    fireEvent.change(screen.getByLabelText("Adresse exacte", { exact: false }), {
      target: { value: "Villa Kpalimé, rue 12" },
    });
    fireEvent.change(screen.getByLabelText("Début de la période"), {
      target: { value: "2027-03-01T08:00" },
    });
    fireEvent.change(screen.getByLabelText("Fin de la période"), {
      target: { value: "2027-03-08T18:00" },
    });
    fireEvent.change(screen.getByPlaceholderText(/arrosage/), { target: { value: "Sortir les poubelles" } });

    fireEvent.click(screen.getByRole("button", { name: "Publier la demande" }));

    await waitFor(() => expect(lastCall().method).toBe("POST"));
    const body = lastCall().body as {
      type: string;
      address_private: string;
      details: Record<string, unknown>;
    };
    expect(body.type).toBe("maison");
    expect(body.address_private).toBe("Villa Kpalimé, rue 12");
    expect(body.details.period_start).toBe(new Date("2027-03-01T08:00").toISOString());
    expect(body.details.checks).toEqual(["Sortir les poubelles"]);
  });

  it("construction : work_type, quote_required et jalons", async () => {
    renderAt("/nouvelle-mission", "/nouvelle-mission", <NewMission />);
    fireEvent.click(screen.getByRole("button", { name: "Construction" }));
    fillCommonFields();
    fireEvent.change(screen.getByLabelText("Type de travaux"), { target: { value: "Rénovation" } });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter un jalon" }));
    fireEvent.change(screen.getByLabelText("Jalon 1"), { target: { value: "Fondations" } });
    fireEvent.change(screen.getByLabelText("Montant (FCFA)"), { target: { value: "500000" } });

    fireEvent.click(screen.getByRole("button", { name: "Publier la demande" }));

    await waitFor(() => expect(lastCall().method).toBe("POST"));
    const body = lastCall().body as {
      type: string;
      details: { work_type: string; quote_required: boolean; milestones?: unknown };
    };
    expect(body.type).toBe("construction");
    expect(body.details.work_type).toBe("Rénovation");
    expect(body.details.quote_required).toBe(true);
    expect(body.details.milestones).toEqual([{ label: "Fondations", amount_xof: 500000 }]);
  });

  it("affiche les erreurs 422 par champ", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      calls.push({ url: String(input), method: "POST" });
      return jsonResponse(
        { message: "Les données sont invalides.", errors: { "details.pickup_place": ["Lieu requis."] } },
        422,
      );
    });
    renderAt("/nouvelle-mission", "/nouvelle-mission", <NewMission />);
    fillCommonFields();
    fireEvent.change(screen.getByLabelText(/Budget maximum/), { target: { value: "30000" } });
    fireEvent.change(screen.getByLabelText("Lieu de ramassage"), { target: { value: "Marché" } });
    fireEvent.change(screen.getByLabelText("Lieu de livraison"), { target: { value: "Domicile" } });
    fireEvent.change(screen.getByLabelText("Article 1"), { target: { value: "Riz" } });

    fireEvent.click(screen.getByRole("button", { name: "Publier la demande" }));

    expect((await screen.findByText("Lieu requis.")).textContent).toBe("Lieu requis.");
    expect(screen.getByRole("alert").textContent).toContain("Les données sont invalides.");
  });
});

// --- RequestDetail ----------------------------------------------------------

function requestFetch(request: Request | null, offers: Offer[], status = 200) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (method !== "GET") return jsonResponse({ data: { id: "mission-9" } });
    if (url.includes("/offers")) {
      return jsonResponse({ data: offers, meta: { total: offers.length, per_page: 20, current_page: 1, last_page: 1 } });
    }
    return jsonResponse({ data: request }, status);
  };
}

describe("RequestDetail", () => {
  it("client : liste d'offres vide = message normal, pas une erreur", async () => {
    fetchMock.mockImplementation(requestFetch(baseRequest, []));
    renderAt("/demande/req-1", "/demande/:id", <RequestDetail />);

    expect(await screen.findByText(/Aucune offre pour le moment/)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("client : accepte une offre et est redirigé vers la mission", async () => {
    const offer: Offer = {
      id: "off-1",
      price_xof: 20000,
      delay_hours: 24,
      status: "en_attente",
      message: "Je m'en occupe demain.",
      provider: { pseudo: "Fatou" },
    } as Offer;
    fetchMock.mockImplementation(requestFetch(baseRequest, [offer]));
    vi.spyOn(window, "confirm").mockReturnValue(true);

    renderAt("/demande/req-1", "/demande/:id", <RequestDetail />);

    const button = await screen.findByRole("button", { name: "Choisir cette offre" });
    fireEvent.click(button);

    await waitFor(() =>
      expect(calls.some((c) => c.method === "POST" && c.url.includes("/offers/off-1/accept"))).toBe(true),
    );
    expect(await screen.findByText("Mission {id}")).toBeTruthy();
  });

  it("intervenant : voit sa propre offre et pas de bouton d'acceptation", async () => {
    mockRole = "intervenant";
    const offer: Offer = {
      id: "off-1",
      price_xof: 20000,
      delay_hours: 24,
      status: "en_attente",
      provider: { pseudo: "Moi" },
    } as Offer;
    fetchMock.mockImplementation(requestFetch(baseRequest, [offer]));

    renderAt("/demande/req-1", "/demande/:id", <RequestDetail />);

    expect(await screen.findByText("Votre offre est en attente de réponse du client.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Choisir cette offre" })).toBeNull();
  });

  it("403 : accès refusé affiché", async () => {
    fetchMock.mockImplementation(requestFetch(null, [], 403));
    renderAt("/demande/req-1", "/demande/:id", <RequestDetail />);

    expect((await screen.findByRole("alert")).textContent).toContain("pas accès à cette demande");
  });
});

// --- MakeOffer ---------------------------------------------------------------

describe("MakeOffer", () => {
  it("envoie price_xof entier, delay_hours et message", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (method === "POST") return jsonResponse({ data: { id: "off-1" }, warnings: [] });
      return jsonResponse({ data: baseRequest });
    });
    renderAt("/demande/req-1/offres", "/demande/:id/offres", <MakeOffer />);

    const priceInput = await screen.findByLabelText(/Votre tarif proposé/);
    fireEvent.change(priceInput, { target: { value: "18000" } });
    fireEvent.change(screen.getByLabelText(/Délai de réalisation/), { target: { value: "48" } });
    fireEvent.change(screen.getByLabelText(/Message au client/), { target: { value: "Disponible" } });
    fireEvent.click(screen.getByRole("button", { name: "Envoyer mon offre" }));

    await waitFor(() => expect(lastCall().method).toBe("POST"));
    expect(lastCall().url).toContain("/api/v1/requests/req-1/offers");
    expect(lastCall().body).toEqual({ price_xof: 18000, delay_hours: 48, message: "Disponible" });
  });

  it("409 : offre déjà déposée ou demande fermée", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      calls.push({ url, method });
      if (method === "POST") {
        return jsonResponse({ message: "Conflit." }, 409);
      }
      return jsonResponse({ data: baseRequest });
    });
    renderAt("/demande/req-1/offres", "/demande/:id/offres", <MakeOffer />);

    await screen.findByLabelText(/Votre tarif proposé/);
    fireEvent.change(screen.getByLabelText(/Votre tarif proposé/), { target: { value: "18000" } });
    fireEvent.click(screen.getByRole("button", { name: "Envoyer mon offre" }));

    expect((await screen.findByRole("alert")).textContent).toContain("déjà déposé une offre");
  });

  it("403 à la consultation : message dédié", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ message: "Interdit." }, 403));
    renderAt("/demande/req-1/offres", "/demande/:id/offres", <MakeOffer />);

    expect((await screen.findByRole("alert")).textContent).toContain("ne pouvez pas consulter");
  });

  it("422 : erreur de plafond de prix affichée sur le champ", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      calls.push({ url, method });
      if (method === "POST") {
        return jsonResponse(
          { message: "Prix au-dessus du plafond.", errors: { price_xof: ["Prix supérieur au budget."] } },
          422,
        );
      }
      return jsonResponse({ data: baseRequest });
    });
    renderAt("/demande/req-1/offres", "/demande/:id/offres", <MakeOffer />);

    await screen.findByLabelText(/Votre tarif proposé/);
    fireEvent.change(screen.getByLabelText(/Votre tarif proposé/), { target: { value: "999999" } });
    fireEvent.click(screen.getByRole("button", { name: "Envoyer mon offre" }));

    expect(await screen.findByText("Prix supérieur au budget.")).toBeTruthy();
  });
});
