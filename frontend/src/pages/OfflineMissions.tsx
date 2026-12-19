import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Wifi, WifiOff } from "lucide-react";
import { api, ApiError } from "../api/client";
import {
  MISSION_STATUS_LABELS,
  formatDateFr,
  formatXof,
  missionAmountXof,
  missionTitle,
  missionType,
  type Mission,
  type MissionStatus,
} from "../lib/missions";

/**
 * Mode hors connexion — LECTURE SEULE (contrat F3).
 *
 * La page tente `GET /missions` ; en cas de panne réseau elle
 * retombe sur la dernière liste enregistrée dans localStorage
 * (jamais de file d'écriture ni de synchronisation). Aucune
 * donnée sensible n'est cachée ici : ni preuves, ni codes de
 * remise, ni paiements — seulement la liste des missions.
 */

const CACHE_KEY = "rd_offline_missions";
const TYPE_LABELS: Record<string, string> = {
  course: "Course",
  service: "Service à domicile",
  maison: "Entretien de maison",
  construction: "Construction",
};

function readCache(): Mission[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as Mission[]) : [];
  } catch {
    return [];
  }
}

function writeCache(missions: Mission[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(missions.slice(0, 50)));
  } catch {
    // Quota dépassé : le cache reste simplement absent.
  }
}

type LoadState = "loading" | "online" | "offline" | "error";

export default function OfflineMissions() {
  const [state, setState] = useState<LoadState>("loading");
  const [missions, setMissions] = useState<Mission[]>([]);
  const [error, setError] = useState<string | null>(null);

  const time = useMemo(
    () => new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
    [],
  );

  const load = useCallback(async () => {
    setState("loading");
    setError(null);
    try {
      const res = await api.get("/missions", { query: { page: 1 } });
      const list = (res.data as { data?: Mission[] }).data ?? [];
      writeCache(list);
      setMissions(list);
      setState("online");
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        const cached = readCache();
        setMissions(cached);
        setState(cached.length > 0 ? "offline" : "error");
        if (cached.length === 0) setError("Aucune mission enregistrée pour le moment.");
      } else {
        setMissions(readCache());
        setState("error");
        setError(err instanceof ApiError ? err.message : "Impossible de charger les missions.");
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white md:max-w-3xl lg:max-w-5xl">
      <div
        className={`flex items-center justify-between px-5 py-2 text-xs text-white font-instrument ${
          state === "online" ? "bg-[#047857]" : "bg-[#0F172A]"
        }`}
      >
        <span className="flex items-center gap-2">
          {state === "online" ? (
            <Wifi size={14} aria-hidden="true" />
          ) : (
            <WifiOff size={14} aria-hidden="true" />
          )}
          {state === "online" ? "Connecté" : "Hors connexion · Données enregistrées"}
        </span>
        <span>{time}</span>
      </div>

      <div className="flex flex-1 flex-col px-6 pb-8 pt-6 md:px-8 md:pb-12 lg:px-10">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
          {state === "online" ? "Missions" : "Mode hors ligne"}
        </p>
        <h1 className="mt-2 font-jakarta text-3xl font-semibold text-[#0F172A]">
          {state === "online" ? "Mes missions" : "Missions enregistrées"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#64748B] font-instrument">
          {state === "online"
            ? "Vos missions, actualisées depuis le serveur."
            : "Consultation seule : aucune action (offre, message, paiement) n'est possible sans connexion."}
        </p>

        {state === "loading" && (
          <p className="mt-6 text-sm text-[#64748B] font-instrument" aria-busy="true">
            Chargement…
          </p>
        )}

        {state === "error" && error && (
          <p role="alert" className="mt-6 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C] font-instrument">
            {error}
          </p>
        )}

        {(state === "online" || state === "offline") && missions.length === 0 && (
          <p className="mt-6 rounded-2xl border border-dashed border-[#CBD5E1] p-6 text-center text-sm text-[#64748B] font-instrument">
            Aucune mission pour le moment.
          </p>
        )}

        <ul className="mt-6 flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-5 xl:grid-cols-3">
          {missions.map((m) => {
            const amount = missionAmountXof(m);
            const type = missionType(m);
            const status = m.status as MissionStatus | undefined;
            return (
              <li
                key={m.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
                      {type ? (TYPE_LABELS[type] ?? type) : "Mission"}
                    </p>
                    <h2 className="mt-1 truncate font-jakarta text-base font-semibold text-[#0F172A]">
                      {missionTitle(m)}
                    </h2>
                  </div>
                  {status && (
                    <span className="shrink-0 rounded-full bg-[#F1F5F9] px-2 py-1 text-[10px] font-medium text-[#334155] font-instrument">
                      {MISSION_STATUS_LABELS[status] ?? status}
                    </span>
                  )}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#E2E8F0] pt-4">
                  <span className="font-jakarta text-base font-semibold text-[#0F172A]">
                    {formatXof(amount)}
                  </span>
                  <span className="text-xs text-[#64748B] font-instrument">
                    {formatDateFr(m.created_at)}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-auto flex flex-col gap-3 pt-8">
          <button
            type="button"
            onClick={() => void load()}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-base font-medium text-[#0F172A] font-instrument"
          >
            <RefreshCw size={18} aria-hidden="true" />
            Actualiser la connexion
          </button>
        </div>
      </div>
    </main>
  );
}
