import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, ShieldCheck } from "lucide-react";
import { api, ApiError } from "../api/client";
import {
  formatDateTimeFr,
  formatXof,
  missionTitle,
  type Mission,
  type PaymentReceipt,
} from "../lib/missions";

export default function Receipt() {
  const { id } = useParams();
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);
  const [mission, setMission] = useState<Mission | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notClosed, setNotClosed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!id) return;
      try {
        const { data } = await api.get("/missions/{id}", { params: { id } });
        const m = (data as { data?: Mission }).data ?? null;
        if (cancelled) return;
        setMission(m);
        const paymentId = m?.payment?.id;
        if (!paymentId) {
          setError("Aucun paiement associé à cette mission.");
          return;
        }
        try {
          const { data: r } = await api.get("/payments/{id}/receipt", {
            params: { id: paymentId },
          });
          if (!cancelled) setReceipt((r as { data?: PaymentReceipt }).data ?? null);
        } catch (err) {
          if (err instanceof ApiError && err.status === 409) {
            if (!cancelled) setNotClosed(true);
          } else {
            throw err;
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : "Reçu indisponible.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-4xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to={`/missions/${id}`} aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Reçu de paiement</h1>
      </header>

      {loading && <p className="text-sm text-[#64748B] font-instrument">Chargement…</p>}

      {error && (
        <p role="alert" className="text-sm text-[#B91C1C] font-instrument">{error}</p>
      )}

      {notClosed && !loading && (
        <section className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
          <p className="font-jakarta text-sm font-semibold text-[#0F172A]">
            Reçu pas encore disponible
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#64748B] font-instrument">
            Le reçu est émis une fois le paiement clôturé, après la confirmation des deux parties.
            {mission?.payment?.status ? ` Statut actuel : ${mission.payment.status}.` : ""}
          </p>
          <Link
            to={`/missions/${id}/paiement`}
            className="mt-4 flex min-h-[44px] items-center justify-center rounded-xl bg-[#1E40AF] px-4 text-sm font-medium text-white"
          >
            Suivre le paiement
          </Link>
        </section>
      )}

      {receipt && !loading && (
        <>
          <div className="flex flex-col items-center text-center">
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#ECFDF5] text-[#047857]">
              <Check size={36} strokeWidth={3} aria-hidden="true" />
            </span>
            <h2 className="mt-6 font-jakarta text-3xl font-semibold text-[#0F172A]">Paiement clôturé</h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#64748B] font-instrument">
              Les fonds ont été versés à {receipt.provider?.pseudo ?? "l'intervenant"}.
            </p>
          </div>

          <section className="mt-8 rounded-3xl bg-[#9A4B2B] p-5 text-white shadow-md">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wide text-white/80">
                  Réf. {receipt.reference ?? receipt.payment_id?.slice(0, 8)}
                </p>
                <p className="mt-1 font-jakarta text-base font-semibold">
                  {mission ? missionTitle(mission) : "Mission"}
                </p>
              </div>
              <p className="font-jakarta text-base font-semibold">{formatXof(receipt.amount_xof)}</p>
            </div>

            <dl className="mt-4 divide-y divide-white/30 border-t border-white/30 text-xs font-instrument">
              <div className="flex justify-between py-2">
                <dt className="text-white/80">Payeur</dt>
                <dd className="font-medium">{receipt.payer?.pseudo ?? "—"}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-white/80">Prestataire</dt>
                <dd className="font-medium">{receipt.provider?.pseudo ?? "—"}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-white/80">Confirmé par le client</dt>
                <dd className="font-medium">{formatDateTimeFr(receipt.client_confirmed_at)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-white/80">Réception confirmée</dt>
                <dd className="font-medium">{formatDateTimeFr(receipt.provider_confirmed_at)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-white/80">Émis le</dt>
                <dd className="font-medium">{formatDateTimeFr(receipt.issued_at)}</dd>
              </div>
            </dl>

            <div className="mt-4 flex items-start gap-3 rounded-xl bg-white p-3 text-xs text-[#047857] font-instrument">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#047857]" aria-hidden="true" />
              <span>Paiement clôturé · Protection acheteur appliquée</span>
            </div>
          </section>

          <div className="mt-auto flex flex-col gap-3 pt-8">
            <Link
              to={`/missions/${id}`}
              className="flex min-h-[52px] items-center justify-center rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md"
            >
              Suivre la mission
            </Link>
          </div>
        </>
      )}
    </main>
  );
}
