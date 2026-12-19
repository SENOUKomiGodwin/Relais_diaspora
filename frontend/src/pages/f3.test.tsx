import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminDashboard from "./AdminDashboard";
import OfflineMissions from "./OfflineMissions";
import AudioCall from "./AudioCall";
import type { Mission } from "../lib/missions";
import { cacheMissions, purgeOfflineData, readMissions } from "../lib/offline";

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({ role: "responsable", me: { id: "bo-1", pseudo: "Resp", role: "responsable" } }),
}));

// --- Helpers ----------------------------------------------------------------

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type FetchCall = { url: string; method: string; body?: unknown };
let calls: FetchCall[] = [];
let fetchMock: ReturnType<typeof vi.fn>;

function renderAt(url: string, pattern: string, element: React.ReactElement) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path={pattern} element={element} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(async () => {
  cleanup();
  await purgeOfflineData();
});

beforeEach(() => {
  calls = [];
  localStorage.clear();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  vi.restoreAllMocks();
});

const provider = {
  id: "prov-1",
  pseudo: "KossiM",
  role: "intervenant",
  kind: "livreur",
  validation_status: "en_attente",
  created_at: "2026-01-10T10:00:00Z",
};

const alert = {
  id: "al-1",
  reason: "contact",
  status: "ouverte",
  user: { id: "u-9", pseudo: "UserX", role: "intervenant" },
  detection: {
    score: 80,
    decision: "mask",
    rules: ["phone"],
    source_type: "message",
    created_at: "2026-01-10T10:00:00Z",
  },
  resolution: null,
  handled_by: null,
  handled_at: null,
  created_at: "2026-01-10T10:00:00Z",
};

const dispute = {
  id: "dp-1",
  payment_id: "pay-1",
  reason: "Prestation non réalisée",
  status: "ouvert",
  decision: null,
  comment: null,
  opened_by: { id: "u-1", pseudo: "ClientA", role: "client" },
  decided_by: null,
  decided_at: null,
  created_at: "2026-01-10T10:00:00Z",
  payment: {
    id: "pay-1",
    mission_id: "m-1",
    amount_xof: 25000,
    status: "litige",
    payer: { id: "u-1", pseudo: "ClientA", role: "client" },
  },
};

function mockBackoffice(overrides: {
  providers?: unknown[];
  alerts?: unknown[];
  disputes?: unknown[];
  onPost?: (url: string, body: unknown) => Response | undefined;
}) {
  fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    let body: unknown;
    try {
      body = init?.body ? JSON.parse(String(init.body)) : undefined;
    } catch {
      body = undefined;
    }
    calls.push({ url, method, body });

    if (method === "POST" && overrides.onPost) {
      const custom = overrides.onPost(url, body);
      if (custom) return custom;
    }
    if (url.includes("/backoffice/providers") && method === "GET") {
      return jsonResponse({ data: overrides.providers ?? [provider], meta: { total: 1, last_page: 1, current_page: 1 } });
    }
    if (url.includes("/backoffice/alerts") && method === "GET") {
      return jsonResponse({ data: overrides.alerts ?? [], meta: { total: 0, last_page: 1, current_page: 1 } });
    }
    if (url.includes("/backoffice/disputes") && method === "GET") {
      return jsonResponse({ data: overrides.disputes ?? [] });
    }
    return jsonResponse({ data: {} });
  });
}

// --- AdminDashboard ---------------------------------------------------------

describe("AdminDashboard", () => {
  it("liste les intervenants en attente et valide via POST …/validate", async () => {
    mockBackoffice({
      onPost: (url) =>
        url.includes("/validate") ? jsonResponse({ id: "prov-1", validation_status: "valide" }) : undefined,
    });
    renderAt("/responsable", "/responsable", <AdminDashboard />);

    expect(await screen.findByText("KossiM")).toBeTruthy();
    expect(screen.getByText(/Livreur/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Valider" }));

    await waitFor(() => {
      const call = calls.find((c) => c.url.includes("/backoffice/providers/prov-1/validate"));
      expect(call?.method).toBe("POST");
      expect(call?.body).toEqual({ approved: true });
    });
    expect(await screen.findByText(/a été validé/)).toBeTruthy();
  });

  it("refuse un intervenant avec motif obligatoire", async () => {
    mockBackoffice({
      onPost: (url) =>
        url.includes("/validate") ? jsonResponse({ id: "prov-1", validation_status: "refuse" }) : undefined,
    });
    renderAt("/responsable", "/responsable", <AdminDashboard />);
    await screen.findByText("KossiM");

    fireEvent.click(screen.getByRole("button", { name: "Refuser" }));
    const motif = screen.getByLabelText(/Motif du refus/);
    fireEvent.change(motif, { target: { value: "Documents illisibles" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmer le refus" }));

    await waitFor(() => {
      const call = calls.find((c) => c.url.includes("/validate"));
      expect(call?.body).toEqual({ approved: false, reason: "Documents illisibles" });
    });
  });

  it("traite une alerte : prise en charge puis marquage « traitée » avec résolution", async () => {
    mockBackoffice({
      alerts: [alert],
      onPost: (url) =>
        url.includes("/handle") ? jsonResponse({ data: { ...alert, status: "traitee" } }) : undefined,
    });
    renderAt("/responsable", "/responsable", <AdminDashboard />);
    await screen.findByText("KossiM");

    fireEvent.click(screen.getByRole("tab", { name: /Alertes/ }));
    expect(await screen.findByText("Échange de coordonnées")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Prendre en charge" }));
    await waitFor(() => {
      const call = calls.find((c) => c.url.includes("/alerts/al-1/handle"));
      expect(call?.body).toEqual({ status: "en_cours" });
    });

    fireEvent.click(screen.getByRole("button", { name: "Marquer traitée" }));
    fireEvent.change(screen.getByLabelText(/Résolution/), { target: { value: "Avertissement envoyé" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmer « traitée »" }));

    await waitFor(() => {
      const call = calls.filter((c) => c.url.includes("/handle")).at(-1);
      expect(call?.body).toEqual({ status: "traitee", resolution: "Avertissement envoyé" });
    });
  });

  it("restreint un utilisateur depuis une alerte", async () => {
    mockBackoffice({ alerts: [alert] });
    renderAt("/responsable", "/responsable", <AdminDashboard />);
    await screen.findByText("KossiM");
    fireEvent.click(screen.getByRole("tab", { name: /Alertes/ }));
    await screen.findByText("Échange de coordonnées");

    fireEvent.click(screen.getByRole("button", { name: /Restreindre \/ lever/ }));
    fireEvent.change(screen.getByLabelText(/Motif \(obligatoire/), { target: { value: "Récidive confirmée" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmer la restriction" }));

    await waitFor(() => {
      const call = calls.find((c) => c.url.includes("/backoffice/users/u-9/restriction"));
      expect(call?.body).toEqual({ action: "confirmer", motif: "Récidive confirmée" });
    });
    expect(await screen.findByText("Restriction confirmée.")).toBeTruthy();
  });

  it("tranche un litige : commentaire obligatoire puis décision release", async () => {
    mockBackoffice({ disputes: [dispute] });
    renderAt("/responsable", "/responsable", <AdminDashboard />);
    await screen.findByText("KossiM");
    fireEvent.click(screen.getByRole("tab", { name: /Litiges/ }));

    expect(await screen.findByText(/25\s?000 FCFA/)).toBeTruthy();

    // Sans commentaire : pas d'appel API, erreur affichée.
    fireEvent.click(screen.getByRole("button", { name: "Verser" }));
    expect(await screen.findByText(/commentaire de justification est obligatoire/i)).toBeTruthy();
    expect(calls.some((c) => c.url.includes("/decide"))).toBe(false);

    fireEvent.change(screen.getByLabelText(/Commentaire de justification/), {
      target: { value: "Mission partiellement réalisée" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verser" }));

    await waitFor(() => {
      const call = calls.find((c) => c.url.includes("/backoffice/disputes/dp-1/decide"));
      expect(call?.body).toEqual({ decision: "release", comment: "Mission partiellement réalisée" });
    });
  });
});

// --- OfflineMissions --------------------------------------------------------

const cachedMission = {
  id: "m-off-1",
  status: "en_cours",
  request: { id: "r-1", type: "course", title: "Courses test", status: "attribuee" },
  offer: { id: "o-1", price_xof: 12000 },
  steps: [],
  payment: null,
  created_at: "2026-01-05T08:00:00Z",
} as Mission;

describe("OfflineMissions", () => {
  it("affiche les missions en ligne et les met en cache", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: [cachedMission], meta: {} }));
    renderAt("/mission-offline/m-off-1", "/mission-offline/:id", <OfflineMissions />);

    expect(await screen.findByText("Courses test")).toBeTruthy();
    expect(screen.getByText("Connecté")).toBeTruthy();
    const cached = await readMissions("bo-1");
    expect(cached?.some((m) => m.id === "m-off-1")).toBe(true);
  });

  it("retombe sur le cache IndexedDB quand le réseau tombe", async () => {
    await cacheMissions("bo-1", [cachedMission]);
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    renderAt("/mission-offline/m-off-1", "/mission-offline/:id", <OfflineMissions />);

    expect(await screen.findByText("Courses test")).toBeTruthy();
    expect(screen.getByText(/Hors connexion/)).toBeTruthy();
    expect(screen.getByText(/Consultation seule/)).toBeTruthy();
  });

  it("affiche une erreur explicite sans cache ni réseau", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    renderAt("/mission-offline/m-off-1", "/mission-offline/:id", <OfflineMissions />);

    expect(await screen.findByText(/Aucune mission enregistrée/)).toBeTruthy();
  });
});

// --- AudioCall ---------------------------------------------------------------

describe("AudioCall", () => {
  it("affiche l'erreur quand le jeton d'appel est refusé (403)", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push({ url, method: "GET" });
      if (url.includes("/call-token")) {
        return jsonResponse({ message: "Forbidden" }, 403);
      }
      if (url.includes("/missions/")) {
        return jsonResponse({ data: cachedMission });
      }
      return jsonResponse({ data: {} });
    });
    renderAt("/missions/m-1/audio-call", "/missions/:id/audio-call", <AudioCall />);

    expect(await screen.findByText("Vous ne participez pas à cette mission.")).toBeTruthy();
  });
});
