import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import {
  MISSION_STATUS_LABELS,
  formatXof,
  missionAmountXof,
  missionTitle,
  type Mission,
} from "../lib/missions";
import { subscribeMission } from "../lib/realtime";

const CODE_LENGTH = 6;

export default function DeliveryValidation() {
  const { id } = useParams();
  const { role } = useAuth();
  const [mission, setMission] = useState<Mission | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const load = async () => {
    if (!id) return;
    try {
      const { data } = await api.get("/missions/{id}", { params: { id } });
      setMission((data as { data?: Mission }).data ?? null);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "Impossible de charger la mission.");
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Le statut peut changer pendant la saisie (annulation, autre appareil).
  useEffect(() => {
    if (!id) return;
    const sub = subscribeMission(id, { onStatusChanged: () => void load() });
    return () => sub.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function handleChange(index: number, value: string) {
    const digit = value.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[index] = digit;
    setDigits(next);
    setError(null);
    if (digit && index < CODE_LENGTH - 1) inputs.current[index + 1]?.focus();
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const code = digits.join("");
    if (code.length !== CODE_LENGTH || !id) return;
    setBusy(true);
    setError(null);
    try {
      await api.post("/missions/{id}/delivery-code/validate", {
        params: { id },
        body: { code },
      });
      setDone(true);
      setDigits(Array(CODE_LENGTH).fill(""));
      await load();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setError("Code invalide ou expiré. Demandez un nouveau code au client.");
          setDigits(Array(CODE_LENGTH).fill(""));
          inputs.current[0]?.focus();
        } else if (err.status === 429) {
          setError("Trop de tentatives : le code a été invalidé. Un nouveau code doit être généré.");
        } else {
          setError(err.message);
        }
      } else {
        setError("Validation impossible.");
      }
    } finally {
      setBusy(false);
    }
  }

  const isClient = role === "client";
  const canValidate = !isClient && mission?.status === "en_route";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-3xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to={`/missions/${id}`} aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
            {isClient ? "Espace client" : "Espace intervenant"}
          </p>
          <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Remise de la mission</h1>
        </div>
      </header>

      {loadError && (
        <p role="alert" className="text-sm text-[#B91C1C] font-instrument">{loadError}</p>
      )}

      {mission && (
        <section className="rounded-2xl bg-[#9A4B2B] p-4 text-white shadow-md">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-white/80 font-instrument">
                Mission #{id?.slice(0, 8)}
                {mission.request?.type ? ` · ${mission.request.type}` : ""}
              </p>
              <p className="mt-1 font-jakarta text-sm font-semibold">{missionTitle(mission)}</p>
            </div>
            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#047857] font-instrument">
              {mission.status ? MISSION_STATUS_LABELS[mission.status] : "—"}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-white/40 pt-3 text-xs font-instrument">
            <span className="text-white/90">
              {mission.request?.location_public ?? ""}
            </span>
            <span className="font-semibold">{formatXof(missionAmountXof(mission))}</span>
          </div>
        </section>
      )}

      {isClient ? (
        <section className="mt-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
          <h2 className="font-jakarta text-sm font-semibold text-[#0F172A]">Code de remise</h2>
          <p className="mt-2 text-xs leading-relaxed text-[#64748B] font-instrument">
            Lorsque la mission est « En route », générez le code à 6 chiffres depuis la fiche de la
            mission et communiquez-le à l'intervenant au moment de la remise. Le code n'est affiché
            qu'une seule fois.
          </p>
          <Link
            to={`/missions/${id}`}
            className="mt-4 flex min-h-[44px] items-center justify-center rounded-xl bg-[#9A4B2B] px-4 text-sm font-medium text-white"
          >
            Retour à la mission
          </Link>
        </section>
      ) : canValidate ? (
        <form onSubmit={handleSubmit} className="mt-5 flex flex-1 flex-col gap-5">
          <div className="rounded-2xl border border-[#E7D9D2] bg-[#F7F0EC] p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-[#7A3E1F]" aria-hidden="true" />
              <h2 className="font-jakarta text-sm font-semibold text-[#0F172A]">Code de remise</h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#64748B] font-instrument">
              Demandez le code à 6 chiffres au bénéficiaire sur place et saisissez-le ci-dessous pour
              marquer la mission comme livrée.
            </p>
            <div className="mt-4 flex justify-between gap-2">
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
                  className="h-14 w-11 rounded-xl border border-[#7A3E1F] bg-white text-center font-mono text-xl text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#9A4B2B]"
                />
              ))}
            </div>
          </div>

          <div aria-live="polite">
            {error && (
              <p role="alert" className="text-sm text-[#B91C1C] font-instrument">{error}</p>
            )}
            {done && (
              <p role="status" className="text-sm text-[#047857] font-instrument">
                Remise validée : la mission est marquée « Livrée ».
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={busy || digits.some((d) => !d)}
            className="mt-auto min-h-[52px] rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md disabled:opacity-60"
          >
            {busy ? "Validation…" : "Confirmer la remise"}
          </button>
        </form>
      ) : (
        <p className="mt-5 text-sm text-[#64748B] font-instrument">
          {mission?.status === "en_route"
            ? "La mission n'est plus « En route » : la remise ne peut plus être validée ici."
            : "La remise pourra être validée lorsque la mission sera « En route »."}
        </p>
      )}
    </main>
  );
}
