import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { api, ApiError } from "../api/client";
import {
  formatXof,
  missionAmountXof,
  missionTitle,
  type Mission,
} from "../lib/missions";

type Reason = "retard_important" | "recu_manquant" | "preuve_non_conforme" | "autre";

const reasons: { value: Reason; label: string }[] = [
  { value: "retard_important", label: "Retard important" },
  { value: "recu_manquant", label: "Reçu manquant" },
  { value: "preuve_non_conforme", label: "Preuve non conforme" },
  { value: "autre", label: "Autre motif" },
];

const REASON_LABELS: Record<Reason, string> = Object.fromEntries(
  reasons.map((r) => [r.value, r.label]),
) as Record<Reason, string>;

export default function ReportProblem() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [mission, setMission] = useState<Mission | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reason, setReason] = useState<Reason>("retard_important");
  const [description, setDescription] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!id) return;
      try {
        const { data } = await api.get("/missions/{id}", { params: { id } });
        if (!cancelled) setMission((data as { data?: Mission }).data ?? null);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof ApiError ? err.message : "Impossible de charger la mission.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const paymentId = mission?.payment?.id;
  const paymentStatus = mission?.payment?.status;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!description.trim()) {
      setError("Décrivez le problème avant d'envoyer le signalement.");
      return;
    }
    if (!paymentId) {
      setError("Aucun paiement à contester pour cette mission.");
      return;
    }
    setConfirming(true);
  }

  async function handleConfirm() {
    if (!paymentId) return;
    setBusy(true);
    setError(null);
    // Le contrat n'accepte qu'un motif texte libre (≤ 2000) : le libellé
    // du motif choisi préfixe la description.
    const reasonText = `${REASON_LABELS[reason]} — ${description.trim()}`.slice(0, 2000);
    try {
      await api.post("/payments/{id}/dispute", {
        params: { id: paymentId },
        body: { reason: reasonText },
      });
      navigate(`/missions/${id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setError("Un litige est déjà ouvert pour ce paiement.");
        } else if (err.status === 422) {
          setError(err.message || "Le motif a été bloqué par le filtre de sécurité.");
        } else {
          setError(err.message);
        }
      } else {
        setError("Envoi du signalement impossible.");
      }
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-4xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to={`/missions/${id}`} aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Signaler un problème</h1>
      </header>

      {loading && <p className="text-sm text-[#64748B] font-instrument">Chargement…</p>}
      {loadError && (
        <p role="alert" className="text-sm text-[#B91C1C] font-instrument">{loadError}</p>
      )}

      {mission && !loading && (
        <section className="flex items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
              Mission #{id?.slice(0, 8)}
            </p>
            <p className="mt-1 font-jakarta text-sm font-semibold text-[#0F172A]">
              {missionTitle(mission)}
            </p>
          </div>
          <p className="font-jakarta text-sm font-semibold text-[#1E40AF]">
            {formatXof(missionAmountXof(mission))}
          </p>
        </section>
      )}

      {mission && !loading && !paymentId && (
        <p className="mt-6 text-sm text-[#64748B] font-instrument">
          Aucun paiement n'est encore associé à cette mission : il n'y a rien à contester.
        </p>
      )}

      {mission && paymentId && !loading && (
        <form onSubmit={handleSubmit} className="mt-6 flex flex-1 flex-col gap-5">
          {paymentStatus === "litige" && (
            <p className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E] font-instrument">
              Un litige est déjà en cours sur ce paiement ; un nouveau signalement sera refusé.
            </p>
          )}
          <fieldset>
            <legend className="font-instrument text-sm font-medium text-[#0F172A]">Quel est le motif ?</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {reasons.map((r) => {
                const active = reason === r.value;
                return (
                  <button
                    key={r.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setReason(r.value)}
                    className={`min-h-[44px] rounded-xl border px-3 text-sm font-medium font-instrument transition-colors ${
                      active
                        ? "border-[#9A4B2B] bg-[#FFF1EC] text-[#9A4B2B]"
                        : "border-[#CBD5E1] bg-white text-[#0F172A]"
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <label className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
            Expliquez la situation
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Décrivez précisément le problème rencontré afin que notre équipe puisse intervenir…"
              rows={5}
              required
              maxLength={1900}
              className="mt-1 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 font-normal text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A4B2B] focus:outline-none"
            />
          </label>

          <div className="flex gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4">
            <ShieldAlert size={20} className="mt-0.5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
            <div>
              <p className="font-jakarta text-sm font-semibold text-[#B91C1C]">Fonds gelés pendant l'examen</p>
              <p className="mt-1 text-xs leading-relaxed text-[#B91C1C] font-instrument">
                Aucun versement ne sera effectué à l'intervenant tant que le litige n'est pas résolu.
              </p>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-[#B91C1C] font-instrument">
              {error}
            </p>
          )}

          {!confirming ? (
            <button
              type="submit"
              disabled={paymentStatus === "litige"}
              className="mt-auto min-h-[52px] rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md disabled:opacity-60"
            >
              Envoyer le signalement
            </button>
          ) : (
            <div role="alertdialog" aria-label="Confirmer le signalement" className="mt-auto flex flex-col gap-3 rounded-2xl border border-[#FECACA] bg-white p-4">
              <p className="font-jakarta text-sm font-semibold text-[#0F172A]">Confirmer le signalement ?</p>
              <p className="text-xs leading-relaxed text-[#64748B] font-instrument">
                Le signalement gèle les {formatXof(missionAmountXof(mission))}. Vous ne pourrez pas
                revenir en arrière sans l'équipe de médiation.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white text-sm font-medium text-[#0F172A] font-instrument"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={busy}
                  className="min-h-[44px] rounded-xl bg-[#B91C1C] text-sm font-medium text-white font-instrument disabled:opacity-60"
                >
                  {busy ? "Envoi…" : "Confirmer"}
                </button>
              </div>
            </div>
          )}
        </form>
      )}
    </main>
  );
}
