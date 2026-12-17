import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Lock, MapPin } from "lucide-react";
import { api, ApiError } from "../api/client";
import { fieldMessage, validationErrors } from "../api/errors";
import {
  formatXof,
  isOpen,
  REQUEST_TYPE_LABELS,
  type Request,
} from "../lib/demandes";

const inputClass =
  "mt-1 min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-4 font-instrument font-normal text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A4B2B] focus:outline-none";

const labelClass = "flex flex-col font-instrument text-sm font-medium text-[#0F172A]";

export default function MakeOffer() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [request, setRequest] = useState<Request | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [price, setPrice] = useState("");
  const [delayHours, setDelayHours] = useState("24");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]> | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const { data } = await api.get("/requests/{id}", { params: { id } });
      const req = (data as { data?: Request }).data ?? null;
      setRequest(req);
      if (req?.budget_max_xof) setPrice(String(req.budget_max_xof));
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 404
          ? "Cette demande est introuvable."
          : err instanceof ApiError && err.status === 403
            ? "Vous ne pouvez pas consulter cette demande."
            : "Impossible de charger la demande.",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const type = request?.type ?? "course";

  function submitError(err: unknown): string {
    if (err instanceof ApiError) {
      if (err.status === 409) {
        return "Vous avez déjà déposé une offre sur cette demande, ou elle n'est plus ouverte.";
      }
      if (err.status === 403) {
        return "Votre compte intervenant n'est pas autorisé à faire une offre ici.";
      }
      if (err.status === 429) {
        return "Trop d'offres envoyées. Patientez une minute avant de réessayer.";
      }
      if (err.status === 0) return err.message;
      return err.message || "L'offre n'a pas pu être envoyée. Réessayez.";
    }
    return "L'offre n'a pas pu être envoyée. Réessayez.";
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!id) return;
    setSubmitting(true);
    setErrors(null);
    setGlobalError(null);
    setWarnings([]);
    try {
      const priceXof = Number(price);
      const delay = Number(delayHours);
      const { warnings: w } = await api.post("/requests/{id}/offers", {
        params: { id },
        body: {
          price_xof: priceXof,
          delay_hours: delay,
          ...(message.trim() ? { message: message.trim() } : {}),
        },
      });
      setWarnings(w);
      navigate(`/demande/${id}`);
    } catch (err) {
      setErrors(validationErrors(err));
      setGlobalError(submitError(err));
    } finally {
      setSubmitting(false);
    }
  }

  const priceError = fieldMessage(errors?.price_xof);
  const delayError = fieldMessage(errors?.delay_hours);
  const messageError = fieldMessage(errors?.message);

  if (loading) {
    return (
      <main className="flex min-h-dvh items-center justify-center text-sm text-[#64748B]">
        Chargement…
      </main>
    );
  }

  if (loadError || !request) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6">
        <header className="flex items-center gap-3 pb-6">
          <Link to="/demandes" aria-label="Retour" className="text-[#0F172A]">
            <ArrowLeft size={18} />
          </Link>
          <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Faire une offre</h1>
        </header>
        <p role="alert" className="text-sm text-[#B91C1C] font-instrument">
          {loadError ?? "Demande introuvable."}
        </p>
      </main>
    );
  }

  const closed = !isOpen(request);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-4xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to={`/demande/${id}`} aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Faire une offre</h1>
      </header>

      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
          {REQUEST_TYPE_LABELS[type]}
        </p>
        <h2 className="mt-1 font-jakarta text-base font-semibold text-[#0F172A]">{request.title}</h2>
        <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-xs font-instrument">
          <span className="flex items-center gap-1 text-[#0F172A]">
            <MapPin size={14} aria-hidden="true" />
            {request.location_public}
          </span>
          {request.budget_max_xof ? (
            <span className="font-semibold text-[#1E40AF]">
              Max {formatXof(request.budget_max_xof)}
            </span>
          ) : null}
        </div>
      </section>

      {closed ? (
        <p className="mt-6 rounded-xl bg-[#FFFBEB] p-4 text-sm text-[#92400E] font-instrument">
          Cette demande n'est plus ouverte aux offres.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 flex flex-1 flex-col gap-5">
          <label className={labelClass}>
            Votre tarif proposé (FCFA, entier)
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
              aria-invalid={Boolean(priceError)}
              className={inputClass}
            />
            {priceError && <span className="mt-1 text-xs text-[#B91C1C]">{priceError}</span>}
            {type === "course" && request.budget_max_xof ? (
              <span className="mt-1 text-xs font-normal text-[#64748B]">
                Budget max indiqué par le client : {formatXof(request.budget_max_xof)}
              </span>
            ) : null}
          </label>

          <label className={labelClass}>
            Délai de réalisation (heures)
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={delayHours}
              onChange={(e) => setDelayHours(e.target.value)}
              required
              aria-invalid={Boolean(delayError)}
              className={inputClass}
            />
            {delayError && <span className="mt-1 text-xs text-[#B91C1C]">{delayError}</span>}
          </label>

          <label className={labelClass}>
            Message au client <span className="font-normal text-[#64748B]">(facultatif)</span>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Présentez votre disponibilité ou précisez comment vous réaliserez la mission…"
              rows={5}
              maxLength={1000}
              aria-invalid={Boolean(messageError)}
              className="mt-1 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 font-normal text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A4B2B] focus:outline-none"
            />
            {messageError && <span className="mt-1 text-xs text-[#B91C1C]">{messageError}</span>}
          </label>

          <div className="flex gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
            <Lock size={20} className="mt-0.5 shrink-0 text-[#1E40AF]" aria-hidden="true" />
            <div>
              <p className="font-jakarta text-sm font-semibold text-[#1E40AF]">
                Fonds séquestrés — Versé à la livraison
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B] font-instrument">
                Dès que le client accepte votre offre, le montant est bloqué et vous est versé après confirmation de la remise.
              </p>
            </div>
          </div>

          <div aria-live="polite">
            {globalError && (
              <p role="alert" className="text-sm text-[#B91C1C] font-instrument">
                {globalError}
              </p>
            )}
            {warnings.length > 0 && (
              <ul className="mt-2 flex flex-col gap-1 text-xs text-[#92400E] font-instrument">
                {warnings.map((w, i) => (
                  <li key={i} className="rounded-lg bg-[#FFFBEB] px-3 py-2">
                    {w}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-auto min-h-[52px] rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md disabled:opacity-60"
          >
            {submitting ? "Envoi…" : "Envoyer mon offre"}
          </button>
        </form>
      )}
    </main>
  );
}
