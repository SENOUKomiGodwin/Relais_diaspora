import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, ClipboardList, MapPin, Plus, Search, Send } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import {
  formatDateFr,
  formatXof,
  pageOf,
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE_LABELS,
  type Mission,
  type Request,
} from "../lib/demandes";

const PREVIEW_SIZE = 3;

export default function ClientHome() {
  const { session, role } = useAuth();
  const isProvider = role === "intervenant";
  const pseudo = session?.user.pseudo ?? "";

  const [requests, setRequests] = useState<Request[]>([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const requestsQuery = isProvider
      ? api.get("/requests", { query: { status: "publiee", page: 1 } })
      : api.get("/requests", { query: { page: 1 } });
    // GET /missions liste les missions des DEUX rôles (contrat).
    const missionsQuery = api.get("/missions", { query: { page: 1 } });

    void Promise.all([requestsQuery, missionsQuery])
      .then(([reqRes, misRes]) => {
        if (cancelled) return;
        setRequests(pageOf<Request>(reqRes.data).items.slice(0, PREVIEW_SIZE));
        setMissions(pageOf<Mission>(misRes.data).items.slice(0, PREVIEW_SIZE));
      })
      .catch(() => {
        if (!cancelled) {
          setRequests([]);
          setMissions([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isProvider]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white md:max-w-3xl lg:max-w-6xl">
      <div className="flex-1 overflow-y-auto px-6 pb-28 pt-10 md:px-8 md:pb-12 lg:px-10">
        <p className="font-jakarta text-xs font-semibold uppercase tracking-wide text-[#1E40AF]">
          Relais Diaspora
        </p>
        <h1 className="mt-2 font-jakarta text-3xl font-semibold text-[#0F172A] md:text-4xl">
          Bonjour{pseudo ? ` ${pseudo}` : ""} !
        </h1>
        <p className="mt-1 text-sm text-[#64748B] font-instrument">
          {isProvider
            ? "Repérez les demandes ouvertes près de vous."
            : "Gardez un œil sur vos demandes et vos missions."}
        </p>

        {/* Raccourcis */}
        <nav aria-label="Actions rapides" className="mt-6 grid grid-cols-3 gap-3">
          {isProvider ? (
            <>
              <Link
                to="/demandes"
                className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-2xl bg-[#9A4B2B] px-2 py-3 text-center text-xs font-medium text-white font-instrument shadow-md"
              >
                <Search size={18} aria-hidden="true" />
                Demandes
              </Link>
              <Link
                to="/notifications"
                className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-2xl border border-[#E2E8F0] bg-white px-2 py-3 text-center text-xs font-medium text-[#0F172A] font-instrument"
              >
                <Bell size={18} aria-hidden="true" />
                Alertes
              </Link>
              <Link
                to="/profil"
                className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-2xl border border-[#E2E8F0] bg-white px-2 py-3 text-center text-xs font-medium text-[#0F172A] font-instrument"
              >
                <Send size={18} aria-hidden="true" />
                Profil
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/nouvelle-mission"
                className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-2xl bg-[#9A4B2B] px-2 py-3 text-center text-xs font-medium text-white font-instrument shadow-md"
              >
                <Plus size={18} aria-hidden="true" />
                Publier
              </Link>
              <Link
                to="/mes-demandes"
                className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-2xl border border-[#E2E8F0] bg-white px-2 py-3 text-center text-xs font-medium text-[#0F172A] font-instrument"
              >
                <ClipboardList size={18} aria-hidden="true" />
                Mes demandes
              </Link>
              <a
                href="#missions"
                className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-2xl border border-[#E2E8F0] bg-white px-2 py-3 text-center text-xs font-medium text-[#0F172A] font-instrument"
              >
                <MapPin size={18} aria-hidden="true" />
                Mes missions
              </a>
            </>
          )}
        </nav>

        {/* Aperçu des demandes */}
        <section className="mt-8" aria-labelledby="dernieres-demandes">
          <div className="flex items-center justify-between">
            <h2 id="dernieres-demandes" className="font-jakarta text-xl font-semibold text-[#0F172A]">
              {isProvider ? "Demandes ouvertes" : "Dernières demandes"}
            </h2>
            <Link
              to={isProvider ? "/demandes" : "/mes-demandes"}
              className="text-xs font-medium text-[#9A4B2B] font-instrument"
            >
              Tout voir
            </Link>
          </div>

          {loading ? (
            <p className="mt-4 text-sm text-[#64748B] font-instrument">Chargement…</p>
          ) : requests.length === 0 ? (
            <p className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm text-[#64748B] font-instrument">
              {isProvider
                ? "Aucune demande ouverte pour le moment."
                : "Vous n'avez pas encore publié de demande."}
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {requests.map((r) => (
                <li key={r.id}>
                  <Link
                    to={`/demande/${r.id}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm transition hover:border-[#9A4B2B]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-jakarta text-sm font-semibold text-[#0F172A]">
                        {REQUEST_TYPE_LABELS[r.type ?? "course"]} · {r.title}
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-[#64748B] font-instrument">
                        <MapPin size={12} aria-hidden="true" />
                        {r.location_public} · {formatDateFr(r.created_at)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-jakarta text-sm font-semibold text-[#0F172A]">
                        {formatXof(r.budget_max_xof)}
                      </p>
                      {r.status && (
                        <p className="text-xs text-[#64748B] font-instrument">
                          {REQUEST_STATUS_LABELS[r.status]}
                        </p>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Aperçu des missions (les deux rôles) */}
        <section id="missions" className="mt-8 scroll-mt-6" aria-labelledby="mes-missions">
            <h2 id="mes-missions" className="font-jakarta text-xl font-semibold text-[#0F172A]">
              Mes missions
            </h2>
            {loading ? (
              <p className="mt-4 text-sm text-[#64748B] font-instrument">Chargement…</p>
            ) : missions.length === 0 ? (
              <p className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm text-[#64748B] font-instrument">
                Aucune mission pour le moment — une mission naît quand vous acceptez une offre.
              </p>
            ) : (
              <ul className="mt-4 flex flex-col gap-3">
                {missions.map((m) => (
                  <li key={m.id}>
                    <Link
                      to={`/missions/${m.id}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm transition hover:border-[#9A4B2B]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-jakarta text-sm font-semibold text-[#0F172A]">
                          {m.request?.title ?? "Mission"}
                        </p>
                        <p className="mt-1 text-xs text-[#64748B] font-instrument">
                          {formatDateFr(m.created_at)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#FFF1EC] px-3 py-1 text-xs font-medium text-[#9A4B2B] font-instrument">
                        {m.status ?? "—"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
      </div>
    </main>
  );
}
