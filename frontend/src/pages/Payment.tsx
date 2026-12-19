import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Lock, ShieldCheck } from "lucide-react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import {
  PAYMENT_STATUS_LABELS,
  formatDateTimeFr,
  formatXof,
  missionAmountXof,
  missionTitle,
  type Mission,
  type Payment,
} from "../lib/missions";
import { subscribeMission } from "../lib/realtime";

const OTP_LENGTH = 6;

/** Saisie OTP à 6 cases (même interaction que la connexion). */
function OtpInput({ onSubmit, busy }: { onSubmit: (otp: string) => void; busy: boolean }) {
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  function handleChange(index: number, value: string) {
    const digit = value.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[index] = digit;
    setDigits(next);
    if (digit && index < OTP_LENGTH - 1) inputs.current[index + 1]?.focus();
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const otp = digits.join("");
        if (otp.length === OTP_LENGTH) onSubmit(otp);
      }}
      className="mt-4"
    >
      <div className="flex justify-between gap-2">
        {digits.map((digit, i) => (
          <input
            key={i}
            ref={(el) => {
              inputs.current[i] = el;
            }}
            inputMode="numeric"
            maxLength={1}
            value={digit}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            aria-label={`Chiffre ${i + 1}`}
            className="h-12 w-10 rounded-xl border border-[#0F172A] bg-white text-center font-mono text-lg text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
          />
        ))}
      </div>
      <button
        type="submit"
        disabled={busy || digits.some((d) => !d)}
        className="mt-3 min-h-[44px] w-full rounded-xl bg-[#1E40AF] px-4 text-sm font-medium text-white disabled:opacity-60"
      >
        {busy ? "Vérification…" : "Confirmer avec le code"}
      </button>
    </form>
  );
}

export default function Payment() {
  const { id } = useParams();
  const { role } = useAuth();
  const isClient = role === "client";

  const [mission, setMission] = useState<Mission | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  // Clé d'idempotence stable pour toute la vie de la page : un retry
  // réseau ou un double-clic renvoie le même paiement (200), pas un doublon.
  const idempotencyKey = useRef<string>(crypto.randomUUID());

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const { data } = await api.get("/missions/{id}", { params: { id } });
      const m = (data as { data?: Mission }).data ?? null;
      setMission(m);
      const paymentId = m?.payment?.id;
      if (paymentId) {
        const { data: p } = await api.get("/payments/{id}", { params: { id: paymentId } });
        setPayment((p as { data?: Payment }).data ?? null);
      } else {
        setPayment(null);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger le paiement.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  // Le statut du paiement peut évoluer côté serveur (webhook PSP,
  // confirmation de l'autre partie) : on recharge à chaque événement.
  useEffect(() => {
    if (!id) return;
    const sub = subscribeMission(id, { onStatusChanged: () => void load() });
    return () => sub.stop();
  }, [id, load]);

  async function initiatePayment() {
    if (!id || !mission) return;
    setBusy(true);
    setError(null);
    try {
      await api.post("/payments", {
        body: { mission_id: id },
        headers: { "Idempotency-Key": idempotencyKey.current },
      });
      await load();
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 409
          ? "Un paiement est déjà actif pour cette mission."
          : err instanceof ApiError
            ? err.message
            : "Lancement du paiement impossible.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function requestOtp() {
    if (!payment?.id) return;
    setBusy(true);
    setError(null);
    try {
      await api.post("/payments/{id}/otp", { params: { id: payment.id } });
      setOtpSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Envoi du code impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmWithOtp(otp: string) {
    if (!payment?.id) return;
    setBusy(true);
    setError(null);
    try {
      await api.post("/payments/{id}/confirm", {
        params: { id: payment.id },
        body: { otp },
      });
      setOtpSent(false);
      await load();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setError("Code invalide ou expiré. Demandez un nouveau code.");
        } else if (err.status === 429) {
          setError("Trop de tentatives. Réessayez plus tard.");
        } else {
          setError(err.message);
        }
      } else {
        setError("Confirmation impossible.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6">
        <p className="text-sm text-[#64748B] font-instrument">Chargement…</p>
      </main>
    );
  }

  if (!mission) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6">
        <header className="flex items-center gap-3 pb-6">
          <Link to={`/missions/${id}`} aria-label="Retour" className="text-[#0F172A]">
            <ArrowLeft size={18} />
          </Link>
          <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Paiement</h1>
        </header>
        <p role="alert" className="text-sm text-[#B91C1C] font-instrument">{error ?? "Mission introuvable."}</p>
      </main>
    );
  }

  const status = payment?.status;
  const amount = payment?.amount_xof ?? missionAmountXof(mission);
  const canInitiate = isClient && !payment && mission.status !== "annulee" && mission.status !== "confirmee";
  // Le client confirme la remise une fois les fonds séquestrés et la
  // mission livrée ; l'intervenant confirme la réception quand le
  // versement est envoyé.
  const canConfirm =
    !!payment &&
    ((isClient && status === "sequestre" && mission.status === "livree") ||
      (!isClient && status === "attente_confirmation"));
  const isClosed = status === "cloture" || status === "rembourse";
  const isLitige = status === "litige" || !!payment?.dispute;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white md:max-w-2xl lg:max-w-3xl">
      <div className="flex-1 overflow-y-auto px-6 pb-8 pt-6 md:mx-auto md:w-full md:max-w-xl md:px-8 lg:max-w-2xl lg:px-10">
        <header className="flex items-center gap-3 pb-8">
          <Link to={`/missions/${id}`} aria-label="Retour" className="text-[#0F172A]">
            <ArrowLeft size={18} />
          </Link>
          <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Paiement</h1>
        </header>

        <h2 className="font-jakarta text-3xl font-semibold leading-tight text-[#0F172A]">
          Réglez en toute
          <br />
          confiance.
        </h2>

        <section className="mt-8 rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
            Mission #{id?.slice(0, 8)}
          </p>
          <p className="mt-1 font-jakarta text-base font-semibold text-[#0F172A]">{missionTitle(mission)}</p>
          <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-sm font-instrument">
            <span className="text-[#64748B]">{isClient ? "Intervenant" : "Client"}</span>
            <span className="font-medium text-[#0F172A]">
              {(isClient ? mission.provider?.pseudo : mission.client?.pseudo) ?? "—"}
            </span>
          </div>
          {payment && (
            <div className="mt-2 flex items-center justify-between text-sm font-instrument">
              <span className="text-[#64748B]">Statut du paiement</span>
              <span
                className={`font-medium ${isLitige ? "text-[#B91C1C]" : isClosed ? "text-[#047857]" : "text-[#1E40AF]"}`}
              >
                {status ? (PAYMENT_STATUS_LABELS[status] ?? status) : "—"}
              </span>
            </div>
          )}
        </section>

        <div className="mt-8 text-center">
          <p className="text-xs uppercase tracking-wide text-[#64748B] font-instrument">Montant</p>
          <p className="mt-2 font-jakarta text-4xl font-semibold text-[#1E40AF]">{formatXof(amount)}</p>
        </div>

        <div className="mt-8 flex gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
          <Lock size={20} className="mt-0.5 shrink-0 text-[#1E40AF]" aria-hidden="true" />
          <div>
            <p className="font-jakarta text-sm font-semibold text-[#1E40AF]">
              Fonds séquestrés — Versé à la livraison
            </p>
            <p className="mt-1 text-xs text-[#64748B] font-instrument">
              Votre argent reste protégé jusque-là. (simulateur : aucun débit réel)
            </p>
          </div>
        </div>

        <div aria-live="polite">
          {error && (
            <p role="alert" className="mt-4 text-sm text-[#B91C1C] font-instrument">{error}</p>
          )}
        </div>

        <div className="mt-8 flex flex-col gap-4">
          {canInitiate && (
            <button
              type="button"
              onClick={initiatePayment}
              disabled={busy}
              className="min-h-[52px] w-full rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md disabled:opacity-60"
            >
              {busy ? "Paiement…" : `Payer ${formatXof(amount)}`}
            </button>
          )}

          {payment && !isClient && status === "attente_confirmation" && !otpSent && (
            <button
              type="button"
              onClick={requestOtp}
              disabled={busy}
              className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#047857] px-4 py-3 text-base font-medium text-white font-instrument shadow-md disabled:opacity-60"
            >
              <ShieldCheck size={18} aria-hidden="true" /> Confirmer la réception
            </button>
          )}

          {canConfirm && !otpSent && (
            <button
              type="button"
              onClick={requestOtp}
              disabled={busy}
              className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#047857] px-4 py-3 text-base font-medium text-white font-instrument shadow-md disabled:opacity-60"
            >
              <ShieldCheck size={18} aria-hidden="true" />
              {isClient ? "Valider la remise (code OTP)" : "Confirmer la réception (code OTP)"}
            </button>
          )}

          {otpSent && payment && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <p className="font-jakarta text-sm font-semibold text-[#0F172A]">
                Code de confirmation envoyé
              </p>
              <p className="mt-1 text-xs text-[#64748B] font-instrument">
                Saisissez le code à 6 chiffres (valable quelques minutes, usage unique).
              </p>
              <OtpInput onSubmit={confirmWithOtp} busy={busy} />
            </div>
          )}

          {isClosed && (
            <Link
              to={`/missions/${id}/recu`}
              className="flex min-h-[52px] items-center justify-center rounded-xl bg-[#1E40AF] px-4 py-3 text-base font-medium text-white font-instrument"
            >
              Voir le reçu
            </Link>
          )}

          {payment?.created_at && (
            <p className="text-center text-xs text-[#64748B] font-instrument">
              Paiement initié le {formatDateTimeFr(payment.created_at)}
            </p>
          )}
        </div>

        <div className="mt-auto pt-8">
          <Link
            to={`/missions/${id}/report-problem`}
            className="flex min-h-[44px] items-center justify-center text-sm font-medium text-[#1E40AF] font-instrument"
          >
            Signaler un problème
          </Link>
        </div>
      </div>
    </main>
  );
}
