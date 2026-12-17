import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, MapPin, ChevronLeft, ChevronRight } from "lucide-react";
import { api, ApiError } from "../api/client";
import {
  isOpen,
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE_LABELS,
  REQUEST_TYPES,
  formatDateFr,
  formatXof,
  pageOf,
  type Request,
  type RequestStatus,
  type RequestType,
} from "../lib/demandes";

type TypeFilter = RequestType | "tous";
type StatusFilter = RequestStatus | "tous";

const STATUS_FILTERS: StatusFilter[] = ["tous", "publiee", "attribuee", "cloturee", "annulee"];

function statusBadgeClass(status: RequestStatus | undefined): string {
  switch (status) {
    case "publiee":
      return "bg-white text-[#047857]";
    case "attribuee":
      return "bg-white text-[#1E40AF]";
    case "cloturee":
      return "bg-[#F1F5F9] text-[#334155]";
    default:
      return "bg-[#F1F5F9] text-[#64748B]";
  }
}

export default function MyRequests() {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("tous");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("tous");
  const [page, setPage] = useState(1);
  const [requests, setRequests] = useState<Request[]>([]);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get("/requests", {
        query: {
          page,
          type: typeFilter === "tous" ? undefined : typeFilter,
          status: statusFilter === "tous" ? undefined : statusFilter,
        },
      });
      const paged = pageOf<Request>(data);
      setRequests(paged.items);
      setLastPage(paged.lastPage);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger vos demandes.");
    } finally {
      setLoading(false);
    }
  }, [page, typeFilter, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalPages = Math.max(1, lastPage);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white md:max-w-3xl lg:max-w-5xl">
      <div className="flex-1 overflow-y-auto px-6 pb-28 pt-10 md:px-8 md:pb-12 lg:px-10">
        <header className="flex items-start justify-between">
          <div>
            <p className="font-jakarta text-xs font-semibold uppercase tracking-wide text-[#1E40AF]">
              Relais Diaspora
            </p>
            <h1 className="mt-1 font-jakarta text-3xl font-semibold text-[#0F172A]">Mes demandes</h1>
          </div>
          <Link
            to="/nouvelle-mission"
            className="flex min-h-[40px] items-center gap-1 rounded-full bg-[#9A4B2B] px-4 py-2 text-sm font-medium text-white font-instrument"
          >
            <Plus size={14} aria-hidden="true" />
            Nouvelle
          </Link>
        </header>

        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filtrer par type">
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
              {t === "tous" ? "Tous types" : REQUEST_TYPE_LABELS[t]}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filtrer par statut">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={statusFilter === s}
              onClick={() => {
                setStatusFilter(s);
                setPage(1);
              }}
              className={`min-h-[40px] rounded-full border px-4 text-sm font-medium font-instrument transition-colors ${
                statusFilter === s
                  ? "border-[#1E40AF] bg-[#1E40AF] text-white"
                  : "border-[#E2E8F0] bg-white text-[#334155]"
              }`}
            >
              {s === "tous" ? "Tous statuts" : REQUEST_STATUS_LABELS[s]}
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
              Aucune demande ne correspond à ces filtres.
            </p>
          )}
        </div>

        <ul className="mt-6 flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-5 xl:grid-cols-3">
          {requests.map((r) => {
            const active = isOpen(r);
            return (
              <li key={r.id}>
                <Link
                  to={`/demande/${r.id}`}
                  className={`block rounded-2xl p-5 shadow-md ${
                    active ? "bg-[#9A4B2B] text-white" : "border border-[#E2E8F0] bg-white text-[#0F172A]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-jakarta text-base font-semibold">
                      {REQUEST_TYPE_LABELS[r.type ?? "course"]} · {r.title}
                    </h2>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium font-instrument ${statusBadgeClass(r.status)}`}
                    >
                      {r.status ? REQUEST_STATUS_LABELS[r.status] : "—"}
                    </span>
                  </div>
                  <p
                    className={`mt-2 text-sm font-instrument ${active ? "text-white/90" : "text-[#64748B]"}`}
                  >
                    {r.description}
                  </p>
                  <p
                    className={`mt-2 flex items-center gap-1 text-xs font-instrument ${
                      active ? "text-white/90" : "text-[#64748B]"
                    }`}
                  >
                    <MapPin size={14} aria-hidden="true" />
                    {r.location_public}
                  </p>
                  <div
                    className={`mt-4 flex items-center justify-between border-t pt-4 ${
                      active ? "border-white/60" : "border-[#E2E8F0]"
                    }`}
                  >
                    <span className="font-jakarta text-base font-semibold">
                      {formatXof(r.budget_max_xof)}
                    </span>
                    <span
                      className={`text-xs font-instrument ${active ? "text-white/90" : "text-[#64748B]"}`}
                    >
                      {formatDateFr(r.created_at)}
                      {typeof r.offers_count === "number" ? ` · ${r.offers_count} offre(s)` : ""}
                    </span>
                  </div>
                </Link>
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
