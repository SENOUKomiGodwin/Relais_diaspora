import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openDB } from "idb";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AuthProvider, useAuth } from "../auth/AuthContext";
import type { Mission } from "./missions";
import {
  OFFLINE_DB_NAME,
  OFFLINE_STORE,
  cacheMissions,
  purgeOfflineData,
  readMissions,
} from "./offline";

/**
 * Cache hors connexion IndexedDB : isolation par utilisateur, TTL 7 j,
 * assainissement (jamais paiement/preuves/code/adresse privée) et
 * purge complète à la déconnexion.
 */

const mission = {
  id: "m1",
  status: "attribuee",
  created_at: "2026-01-01T00:00:00Z",
  request: { type: "course", title: "Courses", address_private: "12 rue secrète" },
  offer: { price_xof: 15000 },
  payment: { id: "p1", status: "sequestre" },
  delivery_code: "123456",
  steps: [{ status: "en_cours", proofs: [{ id: "file-1" }] }],
} as unknown as Mission;

afterEach(async () => {
  // Timers réels AVANT la purge : IndexedDB a besoin de vrais timers.
  vi.useRealTimers();
  await purgeOfflineData();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe("cache hors connexion", () => {
  it("enregistre et relit les missions par utilisateur", async () => {
    await cacheMissions("user-a", [mission]);
    const cached = await readMissions("user-a");
    expect(cached).toHaveLength(1);
    expect(cached![0].id).toBe("m1");
    // Un autre utilisateur ne voit rien.
    expect(await readMissions("user-b")).toBeNull();
  });

  it("assainit : ni paiement, ni preuves, ni code, ni adresse privée", async () => {
    await cacheMissions("user-a", [mission]);
    const cached = (await readMissions("user-a"))![0] as Record<string, unknown>;
    expect(cached.payment).toBeUndefined();
    expect(cached.delivery_code).toBeUndefined();
    const request = cached.request as Record<string, unknown>;
    expect(request.address_private).toBeUndefined();
    expect(request.title).toBe("Courses");
    const steps = cached.steps as Record<string, unknown>[];
    expect(steps[0].proofs).toBeUndefined();
    expect(steps[0].status).toBe("en_cours");
  });

  it("expire après 7 jours", async () => {
    // Enregistre directement un cache vieux de 8 jours (pas de fake
    // timers : IndexedDB en a besoin pour résoudre ses requêtes).
    const upgrade = (d: import("idb").IDBPDatabase) => {
      if (!d.objectStoreNames.contains(OFFLINE_STORE)) {
        d.createObjectStore(OFFLINE_STORE, { keyPath: "userId" });
      }
    };
    const db = await openDB(OFFLINE_DB_NAME, 1, { upgrade });
    await db.put(OFFLINE_STORE, {
      userId: "user-a",
      cachedAt: Date.now() - 8 * 24 * 60 * 60 * 1000,
      missions: [],
    });
    db.close();
    expect(await readMissions("user-a")).toBeNull();
    // L'entrée expirée a été supprimée.
    const db2 = await openDB(OFFLINE_DB_NAME, 1, { upgrade });
    expect(await db2.get(OFFLINE_STORE, "user-a")).toBeUndefined();
    db2.close();
  });

  it("purgeOfflineData vide tout le cache", async () => {
    await cacheMissions("user-a", [mission]);
    await cacheMissions("user-b", [mission]);
    await purgeOfflineData();
    expect(await readMissions("user-a")).toBeNull();
    expect(await readMissions("user-b")).toBeNull();
  });
});

describe("purge à la déconnexion", () => {
  function LogoutProbe() {
    const { logout } = useAuth();
    return (
      <button type="button" onClick={() => void logout()}>
        Déconnexion
      </button>
    );
  }

  it("logout() vide le cache IndexedDB", async () => {
    sessionStorage.setItem("rd_session", JSON.stringify({ token: "jeton-test" }));
    sessionStorage.setItem("rd_token", "jeton-test");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ data: {} }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    await cacheMissions("user-a", [mission]);
    expect(await readMissions("user-a")).not.toBeNull();

    render(
      <AuthProvider>
        <LogoutProbe />
      </AuthProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Déconnexion" }));

    await waitFor(async () => {
      expect(await readMissions("user-a")).toBeNull();
    });
  });
});
