import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Clock, MapPin, ShieldCheck } from "lucide-react";
import { api, ApiError } from "../api/client";
import { validationErrors } from "../api/errors";
import { useAuth } from "../auth/AuthContext";
import {
  formatDateFr,
  formatDelayFr,
  formatXof,
  isOpen,
  OFFER_STATUS_LABELS,
  pageOf,
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE_LABELS,
  type Offer,
  type Request,
} from "../lib/demandes";

type Details = Record<string, unknown>;

function asDetails(request: Request): Details {
  return (request.details ?? {}) as Details;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

type Milestone = { label?: string; amount_xof?: number };

function asMilestones(value: unknown): Milestone[] {
  return Array.isArray(value) ? (value as Milestone[]) : [];
}

/** Détails propres au type, affichés sous la description. */
function RequestDetails({ request }: { request: Request }) {
  const d = asDetails(request);
  const type = request.type ?? "course";

  return (
    <dl className="mt-3 flex flex-col gap-2 text-sm text-white/90 font-instrument">
      {type === "course" && (
        <>
          <div className="flex justify-between gap-3">
            <dt className="text-white/70">Ramassage</dt>
            <dd className="text-right">{asString(d.pickup_place) || "—"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-white/70">Livraison</dt>
            <dd className="text-right">{asString(d.delivery_place) || "—"}</dd>
          </div>
          {asString(d.store_hint) && (
            <div className="flex justify-between gap-3">
              <dt className="text-white/70">Magasin</dt>
              <dd className="text-right">{asString(d.store_hint)}</dd>
            </div>
          )}
        </>
      )}
      {type === "service" && (
        <div className="flex justify-between gap-3">
          <dt className="text-white/70">Catégorie</dt>
          <dd className="text-right">{asString(d.category) || "—"}</dd>
        </div>
      )}
      {type === "maison" && (
        <>
          <div className="flex justify-between gap-3">
            <dt className="text-white/70">Début</dt>
            <dd className="text-right">{formatDateFr(asString(d.period_start))}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-white/70">Fin</dt>
            <dd className="text-right">{formatDateFr(asString(d.period_end))}</dd>
          </div>
          {asStringArray(d.checks).length > 0 && (
            <div>
              <dt className="text-white/70">Visites</dt>
              <dd className="mt-1">{asStringArray(d.checks).join(" · ")}</dd>
            </div>
          )}
        </>
      )}
      {type === "construction" && (
        <>
          <div className="flex justify-between gap-3">
            <dt className="text-white/70">Travaux</dt>
            <dd className="text-right">{asString(d.work_type) || "—"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-white/70">Devis préalable</dt>
            <dd className="text-right">{d.quote_required === true ? "Oui" : "Non"}</dd>
          </div>
          {asMilestones(d.milestones).length > 0 && (
            <div>
              <dt className="text-white/70">Jalons</dt>
              <dd className="mt-1">
                {asMilestones(d.milestones)
                  .map((m) => `${m.label ?? ""} (${formatXof(m.amount_xof)})`)
                  .join(" · ")}
              </dd>
            </div>
          )}
        </>
      )}
      {request.address_private && (
        <div className="flex justify-between gap-3">
          <dt className="text-white/70">Adresse exacte</dt>
          <dd className="text-right">{request.address_private}</dd>
        </div>
      )}
      {(request.items ?? []).length > 0 && (
        <div>
          <dt className="text-white/70">Articles</dt>
          <dd className="mt-1">
            {(request.items ?? [])
              .map((it) => `${it.label ?? ""} ×${it.quantity ?? "?"}`)
              .join(" · ")}
          </dd>
        </div>
      )}
    </dl>
  );
}

export default function RequestDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { role } = useAuth();
  const isClient = role === "client";

  const [request, setRequest] = useState<Request | null>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [{ data: req }, { data: off }] = await Promise.all([
        api.get("/requests/{id}", { params: { id } }),
        api.get("/requests/{id}/offers", { params: { id } }),
      ]);
      setRequest((req as { data?: Request }).data ?? null);
      setOffers(pageOf<Offer>(off).items);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 404
          ? "Cette demande est introuvable."
          : err instanceof ApiError && err.status === 403
            ? "Vous n'avez pas accès à cette demande."
            : "Impossible de charger la demande.",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function acceptOffer(offer: Offer) {
    if (!id || !offer.id) return;
    if (!window.confirm("Confirmer le choix de cette offre ? La demande sera attribuée et la mission créée.")) {
      return;
    }
    setBusyOfferId(offer.id);
    setActionError(null);
    try {
      const { data } = await api.post("/requests/{id}/offers/{offerId}/accept", {
        params: { id, offerId: offer.id },
      });
      const missionId = (data as { data?: { id?: string } }).data?.id;
      if (missionId) {
        navigate(`/missions/${missionId}`);
        return;
      }
      await load();
    } catch (err) {
      const ve = validationErrors(err);
      setActionError(
        ve
          ? Object.values(ve).flat().join(" ")
          : err instanceof ApiError && err.status === 409
            ? "Cette demande a déjà été attribuée ou cette offre n'est plus disponible."
            : err instanceof ApiError
              ? err.message
              : "Le choix de l'offre a échoué.",
      );
      await load();
    } finally {
      setBusyOfferId(null);
    }
  }

  async function cancelRequest() {
    if (!id || !request) return;
    if (!window.confirm("Annuler définitivement cette demande ?")) return;
    setCancelling(true);
    setActionError(null);
    try {
      await api.post("/requests/{id}/cancel", { params: { id } });
      await load();
    } catch (err) {
      setActionError(
        err instanceof ApiError && err.status === 409
          ? "Cette demande ne peut plus être annulée."
          : err instanceof ApiError
            ? err.message
            : "L'annulation a échoué.",
      );
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-dvh items-center justify-center text-sm text-[#64748B]">
        Chargement…
      </main>
    );
  }

  if (error || !request) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6">
        <header className="flex items-center gap-3 pb-6">
          <Link to={isClient ? "/mes-demandes" : "/demandes"} aria-label="Retour" className="text-[#0F172A]">
            <ArrowLeft size={18} />
          </Link>
          <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Demande</h1>
        </header>
        <p role="alert" className="text-sm text-[#B91C1C] font-instrument">
          {error ?? "Demande introuvable."}
        </p>
      </main>
    );
  }

  const type = request.type ?? "course";
  const open = isOpen(request);
  const canCancel = isClient && open;
  const ownPendingOffer = !isClient
    ? offers.find((o) => o.status === "en_attente")
    : undefined;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-4xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link
          to={isClient ? "/mes-demandes" : "/demandes"}
          aria-label="Retour"
          className="text-[#0F172A]"
        >
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Détail de la demande</h1>
      </header>

      <section className="rounded-2xl bg-[#9A4B2B] p-5 text-white shadow-md">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-jakarta text-base font-semibold">
            {REQUEST_TYPE_LABELS[type]} · {request.title}
          </h2>
          <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-[#047857] font-instrument">
            {request.status ? REQUEST_STATUS_LABELS[request.status] : "—"}
          </span>
        </div>
        <p className="mt-3 text-sm text-white/90 font-instrument">{request.description}</p>
        <RequestDetails request={request} />
        <div className="mt-4 flex items-center justify-between border-t border-white/60 pt-4">
          <span className="flex items-center gap-1 text-xs text-white/90 font-instrument">
            <MapPin size={14} aria-hidden="true" />
            {request.location_public}
          </span>
          <span className="font-jakarta text-base font-semibold">{formatXof(request.budget_max_xof)}</span>
        </div>
        {request.deadline_at && (
          <p className="mt-2 flex items-center gap-1 text-xs text-white/90 font-instrument">
            <Clock size={14} aria-hidden="true" />
            Date limite : {formatDateFr(request.deadline_at)}
          </p>
        )}
      </section>

      {/* ---- Offres ---- */}
      <section className="mt-6" aria-labelledby="offres-title">
        <h2 id="offres-title" className="font-jakarta text-lg font-semibold text-[#0F172A]">
          {isClient ? "Offres reçues" : "Mon offre"}
        </h2>

        <div aria-live="polite">
          {actionError && (
            <p role="alert" className="mt-3 text-sm text-[#B91C1C] font-instrument">
              {actionError}
            </p>
          )}
        </div>

        {offers.length === 0 ? (
          <p className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm text-[#64748B] font-instrument">
            {isClient
              ? "Aucune offre pour le moment. Les offres des intervenants validés apparaîtront ici."
              : "Vous n'avez pas encore déposé d'offre sur cette demande."}
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {offers.map((offer) => (
              <li
                key={offer.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="font-jakarta text-sm font-semibold text-[#0F172A]">
                    {offer.provider?.pseudo ?? "Intervenant"}
                  </p>
                  <span className="rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-medium text-[#334155] font-instrument">
                    {offer.status ? OFFER_STATUS_LABELS[offer.status] ?? offer.status : "—"}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-sm font-instrument">
                  <span className="font-jakarta font-semibold text-[#0F172A]">
                    {formatXof(offer.price_xof)}
                  </span>
                  <span className="text-[#64748B]">Délai : {formatDelayFr(offer.delay_hours)}</span>
                </div>
                {offer.message && (
                  <p className="mt-2 text-sm text-[#475569] font-instrument">{offer.message}</p>
                )}
                {isClient && open && offer.status === "en_attente" && (
                  <button
                    type="button"
                    onClick={() => void acceptOffer(offer)}
                    disabled={busyOfferId === offer.id}
                    className="mt-3 min-h-[44px] w-full rounded-xl bg-[#9A4B2B] px-4 text-sm font-medium text-white font-instrument disabled:opacity-60"
                  >
                    {busyOfferId === offer.id ? "Choix en cours…" : "Choisir cette offre"}
                  </button>
                )}
                {offer.status === "acceptee" && offer.mission_id && (
                  <Link
                    to={`/missions/${offer.mission_id}`}
                    className="mt-3 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#047857] px-4 text-sm font-medium text-white font-instrument"
                  >
                    Voir la mission
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}

        {/* Intervenant : accès au formulaire d'offre */}
        {!isClient && open && !ownPendingOffer && (
          <Link
            to={`/demande/${id}/offres`}
            className="mt-4 flex min-h-[52px] items-center justify-center rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md"
          >
            Faire une offre
          </Link>
        )}
        {!isClient && ownPendingOffer && (
          <p className="mt-4 flex items-center gap-2 rounded-xl bg-[#EFF6FF] px-4 py-3 text-sm text-[#1E40AF] font-instrument">
            <ShieldCheck size={16} aria-hidden="true" />
            Votre offre est en attente de réponse du client.
          </p>
        )}

        {/* Client : annulation tant que la demande est publiée */}
        {canCancel && (
          <button
            type="button"
            onClick={() => void cancelRequest()}
            disabled={cancelling}
            className="mt-4 min-h-[44px] w-full rounded-xl border border-[#B91C1C] px-4 text-sm font-medium text-[#B91C1C] font-instrument disabled:opacity-60"
          >
            {cancelling ? "Annulation…" : "Annuler cette demande"}
          </button>
        )}
      </section>

      <div className="mt-auto flex flex-col gap-3 pt-8">
        <Link
          to={isClient ? "/mes-demandes" : "/demandes"}
          className="flex min-h-[44px] items-center justify-center text-sm font-medium text-[#64748B] font-instrument"
        >
          {isClient ? "Retour à mes demandes" : "Retour aux demandes"}
        </Link>
      </div>
    </main>
  );
}
