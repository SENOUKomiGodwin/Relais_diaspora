import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, ChevronLeft, ChevronRight, ShoppingCart, Hammer, House, Wrench } from "lucide-react";
import { api, ApiError } from "../api/client";
import {
  isOpen,
  pageOf,
  REQUEST_TYPE_LABELS,
  REQUEST_TYPES,
  formatDateFr,
  formatXof,
  type Request,
  type RequestType,
} from "../lib/demandes";

type TypeFilter = RequestType | "tous";

const TYPE_ICONS: Record<RequestType, typeof ShoppingCart> = {
  course: ShoppingCart,
  service: Wrench,
  maison: House,
  construction: Hammer,
};

export default function RequestList() {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("tous");
  const [page, setPage] = useState(1);
  const [requests, setRequests] = useState<Request[]>([]);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get("/requests", {
        query: {
          page,
          status: "publiee",
          type: typeFilter === "tous" ? undefined : typeFilter,
        },
      });
      const paged = pageOf<Request>(data);
      // File « demandes ouvertes » : une demande déjà attribuée
      // entre-temps est masquée plutôt qu'affichée à tort.
      setRequests(paged.items.filter(isOpen));
      setLastPage(paged.lastPage);
      setTotal(paged.total);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 403
          ? "Votre compte intervenant n'est pas encore validé."
          : err instanceof ApiError
            ? err.message
            : "Impossible de charger les demandes.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, typeFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalPages = Math.max(1, lastPage);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white md:max-w-3xl lg:max-w-5xl">
      <div className="flex-1 overflow-y-auto px-6 pb-28 pt-10 md:px-8 md:pb-12 lg:px-10">
        <p className="font-jakarta text-xs font-semibold uppercase tracking-wide text-[#1E40AF]">
          Espace intervenant
        </p>
        <h1 className="mt-2 font-jakarta text-3xl font-semibold text-[#0F172A]">
          Demandes disponibles
        </h1>

        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filtrer par type de demande">
          {(["tous", ...REQUEST_TYPES] as TypeFilter[]).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={typeFilter === t}
              onClick={() => {
                setTypeFilter(t);
                setPage(1);
              }}
              className={`min-h-[40px] rounded-full border px-4 text-sm font-medium font-instrument transition-colors ${
                typeFilter === t
                  ? "border-[#9A4B2B] bg-[#9A4B2B] text-white"
                  : "border-[#9A4B2B] bg-white text-[#9A4B2B]"
              }`}
            >
              {t === "tous" ? "Toutes" : REQUEST_TYPE_LABELS[t]}
            </button>
          ))}
        </div>

        <div aria-live="polite">
          {error && (
            <p role="alert" className="mt-6 text-sm text-[#B91C1C] font-instrument">
              {error}
            </p>
          )}
          {loading && <p className="mt-6 text-sm text-[#64748B] font-instrument">Chargement…</p>}
          {!loading && !error && requests.length === 0 && (
            <p className="mt-6 text-sm text-[#64748B] font-instrument">
              Aucune demande ouverte pour le moment.
            </p>
          )}
          {!loading && !error && requests.length > 0 && (
            <p className="mt-4 text-sm text-[#64748B] font-instrument">
              {total} demande{total > 1 ? "s" : ""} à découvrir
            </p>
          )}
        </div>

        <ul className="mt-3 flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-5 xl:grid-cols-3">
          {requests.map((r) => {
            const type = r.type ?? "course";
            const Icon = TYPE_ICONS[type];
            return (
              <li key={r.id} className="rounded-2xl bg-[#9A4B2B] p-5 text-white shadow-md">
                <div className="flex items-center gap-2">
                  <Icon size={18} aria-hidden="true" />
                  <h2 className="font-jakarta text-base font-semibold">
                    {REQUEST_TYPE_LABELS[type]} · {r.title}
                  </h2>
                </div>
                <p className="mt-2 text-sm text-white/90 font-instrument">{r.description}</p>
                <p className="mt-2 flex items-center gap-1 text-xs text-white/90 font-instrument">
                  <MapPin size={14} aria-hidden="true" />
                  {r.location_public}
                </p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="font-jakarta text-base font-semibold">
                    {formatXof(r.budget_max_xof)}
                  </span>
                  <span className="text-xs text-white/90 font-instrument">
                    {r.deadline_at ? `Avant le ${formatDateFr(r.deadline_at)}` : formatDateFr(r.created_at)}
                  </span>
                </div>
                <div className="mt-3 flex justify-end">
                  <Link
                    to={`/demande/${r.id}`}
                    className="flex min-h-[44px] items-center rounded-xl bg-[#0F172A] px-5 py-2 text-sm font-medium text-white font-instrument"
                  >
                    Voir détail
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>

        {totalPages > 1 && (
          <nav aria-label="Pagination" className="mt-6 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2E8F0] px-4 text-sm font-medium text-[#0F172A] font-instrument disabled:opacity-40"
            >
              <ChevronLeft size={16} aria-hidden="true" /> Précédent
            </button>
            <span className="text-sm text-[#64748B] font-instrument">
              Page {page} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2E8F0] px-4 text-sm font-medium text-[#0F172A] font-instrument disabled:opacity-40"
            >
              Suivant <ChevronRight size={16} aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>
    </main>
  );
}
