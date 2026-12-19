import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Circle,
  Image as ImageIcon,
  Lock,
  AlertTriangle,
  Receipt as ReceiptIcon,
  MessageSquare,
  Ban,
  ShieldCheck,
  Phone,
} from "lucide-react";
import { api, ApiError, downloadFile, postForm } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import {
  MISSION_ORDER,
  MISSION_STATUS_LABELS,
  formatDateTimeFr,
  formatXof,
  missionAmountXof,
  missionTitle,
  providerNextSteps,
  type Mission,
  type MissionStatus,
  type MissionStep,
} from "../lib/missions";
import { REQUEST_TYPE_LABELS } from "../lib/demandes";
import { subscribeMission } from "../lib/realtime";

type StepState = "done" | "current" | "todo" | "annulee";

/** Une preuve privée : le blob est chargé à la demande (jeton Bearer). */
function ProofImage({ fileId }: { fileId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    downloadFile(fileId)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId]);

  if (failed) {
    return (
      <span className="flex h-16 w-16 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#94A3B8]">
        <ImageIcon size={18} aria-hidden="true" />
      </span>
    );
  }
  if (!url) {
    return <span className="block h-16 w-16 animate-pulse rounded-lg bg-[#E2E8F0]" aria-hidden="true" />;
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block">
      <img src={url} alt="Preuve jointe" className="h-16 w-16 rounded-lg object-cover" />
    </a>
  );
}

function Dot({ state }: { state: StepState }) {
  if (state === "done")
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#047857] text-white">
        <Check size={14} aria-hidden="true" />
      </span>
    );
  if (state === "current")
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1E40AF] text-white">
        <Circle size={8} fill="currentColor" aria-hidden="true" />
      </span>
    );
  if (state === "annulee")
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#B91C1C] text-white">
        <Ban size={12} aria-hidden="true" />
      </span>
    );
  return <span className="h-6 w-6 rounded-full border border-[#CBD5E1] bg-[#F1F5F9]" />;
}

/** Déclaration d'étape par l'intervenant (multipart + preuves). */
function StepForm({ missionId, targets, onDone }: {
  missionId: string;
  targets: MissionStatus[];
  onDone: (warnings: string[]) => void;
}) {
  const [status, setStatus] = useState<MissionStatus>(targets[0]);
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const needsProof = status === "preuve_deposee";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set("status", status);
    if (note.trim()) form.set("note", note.trim());
    for (const file of files) form.append("proofs[]", file);
    try {
      const { warnings } = await postForm("post", "/missions/{id}/steps", form, {
        params: { id: missionId },
      });
      setNote("");
      setFiles([]);
      if (fileInput.current) fileInput.current.value = "";
      onDone(warnings);
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        const first = err.errors ? Object.values(err.errors).flat()[0] : null;
        setError(first ?? err.message);
      } else {
        setError(err instanceof ApiError ? err.message : "Envoi impossible.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
      <h3 className="font-jakarta text-sm font-semibold text-[#0F172A]">Déclarer une étape</h3>
      <label className="flex flex-col gap-1 text-xs font-medium text-[#334155] font-instrument">
        Étape visée
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as MissionStatus)}
          className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
        >
          {targets.map((t) => (
            <option key={t} value={t}>{MISSION_STATUS_LABELS[t]}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-[#334155] font-instrument">
        Note (facultatif)
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={1000}
          rows={2}
          className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
        />
      </label>
      <div>
        <p className="text-xs font-medium text-[#334155] font-instrument">
          Preuves photo{needsProof ? " (obligatoire pour cette étape)" : " (facultatif, 5 max)"}
        </p>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 5))}
          className="mt-1 block w-full text-sm text-[#334155] file:mr-3 file:rounded-lg file:border-0 file:bg-[#EFF6FF] file:px-3 file:py-2 file:text-sm file:font-medium file:text-[#1E40AF]"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-[#B91C1C] font-instrument">{error}</p>
      )}
      <button
        type="submit"
        disabled={busy || (needsProof && files.length === 0)}
        className="min-h-[44px] rounded-xl bg-[#0F172A] px-4 text-sm font-medium text-white disabled:opacity-50"
      >
        {busy ? "Envoi…" : "Envoyer l'étape"}
      </button>
    </form>
  );
}

export default function MissionDetail() {
  const { id } = useParams();
  const { role } = useAuth();
  const base = `/missions/${id}`;

  const [mission, setMission] = useState<Mission | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [deliveryCode, setDeliveryCode] = useState<string | null>(null);
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [incomingCall, setIncomingCall] = useState<{ pseudo: string } | null>(null);

  const isClient = role === "client";
  const isProvider = role === "intervenant";

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const { data } = await api.get("/missions/{id}", { params: { id } });
      const m = (data as { data?: Mission }).data;
      setMission(m ?? null);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger la mission.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  // Temps réel : statut ou nouvelle étape → rechargement du détail.
  useEffect(() => {
    if (!id) return;
    const sub = subscribeMission(id, {
      onStatusChanged: () => {
        void load();
      },
      onCallRequested: (payload) => {
        setIncomingCall({ pseudo: payload.caller.pseudo });
      },
    });
    return () => sub.stop();
  }, [id, load]);

  async function generateDeliveryCode() {
    if (!id) return;
    setCodeBusy(true);
    setCodeError(null);
    try {
      const { data } = await api.post("/missions/{id}/delivery-code", { params: { id } });
      const code = (data as { delivery_code?: string }).delivery_code;
      setDeliveryCode(code ?? null);
    } catch (err) {
      setCodeError(
        err instanceof ApiError && err.status === 409
          ? "Le code ne peut être généré que lorsque la mission est « En route »."
          : err instanceof ApiError
            ? err.message
            : "Génération impossible.",
      );
    } finally {
      setCodeBusy(false);
    }
  }

  async function cancelMission() {
    if (!id) return;
    setCancelBusy(true);
    try {
      await api.post("/missions/{id}/cancel", { params: { id } });
      setCancelConfirm(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Annulation impossible.");
      setCancelConfirm(false);
    } finally {
      setCancelBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6">
        <p className="text-sm text-[#64748B] font-instrument">Chargement de la mission…</p>
      </main>
    );
  }

  if (error || !mission) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6">
        <header className="flex items-center gap-3 pb-6">
          <Link to={isClient ? "/mes-demandes" : "/accueil"} aria-label="Retour" className="text-[#0F172A]">
            <ArrowLeft size={18} />
          </Link>
          <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Mission</h1>
        </header>
        <p role="alert" className="text-sm text-[#B91C1C] font-instrument">
          {error ?? "Mission introuvable."}
        </p>
      </main>
    );
  }

  const status = mission.status;
  const currentIndex = status && status !== "annulee" ? MISSION_ORDER.indexOf(status) : -1;
  const steps: MissionStep[] = mission.steps ?? [];
  const latestProofs = [...steps].reverse().find((s) => (s.proofs ?? []).length > 0)?.proofs ?? [];
  const providerName = isClient ? mission.provider?.pseudo : mission.client?.pseudo;
  const counterparty = isClient ? "Intervenant" : "Client";
  const nextTargets = isProvider ? providerNextSteps(status) : [];
  const canCancel = isClient && status === "attribuee";
  const showCodePanel = isClient && status === "en_route";
  const hasPayment = !!mission.payment;
  const paymentDone = mission.payment?.status === "cloture" || mission.payment?.status === "rembourse";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-4xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to={isClient ? "/mes-demandes" : "/accueil"} aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Mission #{id?.slice(0, 8)}</h1>
      </header>

      {incomingCall && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3"
        >
          <p className="flex items-center gap-2 text-sm font-medium text-[#1E40AF] font-instrument">
            <Phone size={16} aria-hidden="true" />
            {incomingCall.pseudo} vous appelle…
          </p>
          <div className="flex items-center gap-2">
            <Link
              to={`${base}/audio-call`}
              className="flex min-h-[40px] items-center rounded-xl bg-[#1E40AF] px-3 text-xs font-medium text-white font-instrument"
            >
              Répondre
            </Link>
            <button
              type="button"
              onClick={() => setIncomingCall(null)}
              aria-label="Ignorer l'appel"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-[#1E40AF]"
            >
              ×
            </button>
          </div>
        </div>
      )}

      <section>
        <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
          {mission.request?.type ? REQUEST_TYPE_LABELS[mission.request.type] : "Mission"}
        </p>
        <h2 className="mt-1 font-jakarta text-xl font-semibold text-[#0F172A]">{missionTitle(mission)}</h2>
        <p className="mt-1 text-sm text-[#64748B] font-instrument">
          {counterparty} : {providerName ?? "—"} · {formatXof(missionAmountXof(mission))}
        </p>
        <p className="mt-1 text-xs text-[#64748B] font-instrument">
          Statut : {status ? MISSION_STATUS_LABELS[status] : "—"}
          {mission.request?.location_public ? ` · ${mission.request.location_public}` : ""}
        </p>
      </section>

      <ol className="mt-6" aria-label="Étapes de la mission">
        {MISSION_ORDER.map((step, i) => {
          const state: StepState =
            status === "annulee"
              ? step === "annulee"
                ? "annulee"
                : "todo"
              : i < currentIndex
                ? "done"
                : i === currentIndex
                  ? "current"
                  : "todo";
          const stepRecord = [...steps].reverse().find((s) => s.status === step);
          return (
            <li key={step} className="relative flex gap-4 pb-6 last:pb-0">
              {i < MISSION_ORDER.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute left-3 top-6 h-[calc(100%-1.5rem)] w-px bg-[#CBD5E1]"
                />
              )}
              <Dot state={state} />
              <div>
                <p
                  className={`font-jakarta text-sm font-semibold ${
                    state === "current"
                      ? "text-[#1E40AF]"
                      : state === "todo"
                        ? "text-[#64748B]"
                        : "text-[#0F172A]"
                  }`}
                >
                  {MISSION_STATUS_LABELS[step]}
                </p>
                {stepRecord && (
                  <p className="mt-0.5 text-xs text-[#64748B] font-instrument">
                    {stepRecord.actor?.pseudo ?? ""}
                    {stepRecord.created_at ? ` · ${formatDateTimeFr(stepRecord.created_at)}` : ""}
                  </p>
                )}
                {stepRecord?.note && (
                  <p className="mt-0.5 text-xs italic text-[#475569] font-instrument">« {stepRecord.note} »</p>
                )}
              </div>
            </li>
          );
        })}
        {status === "annulee" && (
          <li className="flex gap-4">
            <Dot state="annulee" />
            <p className="font-jakarta text-sm font-semibold text-[#B91C1C]">Annulée</p>
          </li>
        )}
      </ol>

      {latestProofs.length > 0 && (
        <section className="mt-4" aria-label="Preuves déposées">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#64748B] font-instrument">
            Preuves déposées
          </h3>
          <div className="mt-2 flex gap-2">
            {latestProofs.slice(0, 5).map((f) =>
              f.id ? <ProofImage key={f.id} fileId={f.id} /> : null,
            )}
          </div>
        </section>
      )}

      <div aria-live="polite">
        {warnings.length > 0 && (
          <ul className="mt-4 flex flex-col gap-1 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E] font-instrument">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        )}
        {error && (
          <p role="alert" className="mt-4 text-sm text-[#B91C1C] font-instrument">{error}</p>
        )}
      </div>

      <div className="mt-8 flex flex-col gap-3">
        {showCodePanel && (
          <div className="rounded-2xl border border-[#E7D9D2] bg-[#F7F0EC] p-4">
            <p className="flex items-center gap-2 font-jakarta text-sm font-semibold text-[#0F172A]">
              <Lock size={16} aria-hidden="true" /> Code de remise
            </p>
            {deliveryCode ? (
              <>
                <p className="mt-2 font-mono text-2xl font-semibold tracking-[0.3em] text-[#0F172A]">
                  {deliveryCode}
                </p>
                <p role="alert" className="mt-2 text-xs text-[#9A4B2B] font-instrument">
                  Communiquez ce code à l'intervenant sur place. Il n'est affiché qu'une seule fois
                  et expire sous 24 h.
                </p>
              </>
            ) : (
              <>
                <p className="mt-1 text-xs text-[#64748B] font-instrument">
                  La mission est en route : générez le code à communiquer à l'intervenant lors de la remise.
                </p>
                {codeError && (
                  <p role="alert" className="mt-2 text-xs text-[#B91C1C] font-instrument">{codeError}</p>
                )}
                <button
                  type="button"
                  onClick={generateDeliveryCode}
                  disabled={codeBusy}
                  className="mt-3 min-h-[44px] rounded-xl bg-[#9A4B2B] px-4 text-sm font-medium text-white disabled:opacity-60"
                >
                  {codeBusy ? "Génération…" : "Générer le code de remise"}
                </button>
              </>
            )}
          </div>
        )}

        {isProvider && nextTargets.length > 0 && (
          <StepForm
            missionId={id ?? ""}
            targets={nextTargets}
            onDone={(w) => {
              setWarnings(w);
              void load();
            }}
          />
        )}

        {isProvider && status === "en_route" && (
          <Link
            to={`${base}/validation-livraison`}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md"
          >
            <ShieldCheck size={18} aria-hidden="true" /> Valider la remise
          </Link>
        )}

        {isClient && status === "livree" && hasPayment && mission.payment?.status === "sequestre" && (
          <Link
            to={`${base}/paiement`}
            className="flex min-h-[52px] items-center justify-center rounded-xl bg-[#047857] px-4 py-3 text-base font-medium text-white font-instrument shadow-md"
          >
            Confirmer la réception
          </Link>
        )}
        {isClient && status !== "livree" && status !== "confirmee" && hasPayment && (
          <Link
            to={`${base}/paiement`}
            className="flex min-h-[52px] items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-base font-medium text-[#0F172A] font-instrument"
          >
            Suivre le paiement
          </Link>
        )}

        {canCancel &&
          (cancelConfirm ? (
            <div role="alertdialog" aria-label="Confirmer l'annulation" className="flex flex-col gap-3 rounded-2xl border border-[#FECACA] bg-white p-4">
              <p className="font-jakarta text-sm font-semibold text-[#0F172A]">Annuler la mission ?</p>
              <p className="text-xs text-[#64748B] font-instrument">
                L'intervenant sera prévenu. Cette action est définitive.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCancelConfirm(false)}
                  className="min-h-[44px] rounded-xl border border-[#CBD5E1] text-sm font-medium text-[#0F172A]"
                >
                  Retour
                </button>
                <button
                  type="button"
                  onClick={cancelMission}
                  disabled={cancelBusy}
                  className="min-h-[44px] rounded-xl bg-[#B91C1C] text-sm font-medium text-white disabled:opacity-60"
                >
                  {cancelBusy ? "Annulation…" : "Confirmer"}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCancelConfirm(true)}
              className="flex min-h-[44px] items-center justify-center gap-2 text-sm font-medium text-[#B91C1C] font-instrument"
            >
              <Ban size={16} aria-hidden="true" /> Annuler la mission
            </button>
          ))}

        <Link
          to={`${base}/chat`}
          className="flex min-h-[44px] items-center justify-center gap-2 text-sm font-medium text-[#0F172A] font-instrument"
        >
          <MessageSquare size={16} aria-hidden="true" /> Contacter {isClient ? "l'intervenant" : "le client"}
        </Link>

        {paymentDone && (
          <Link
            to={`${base}/recu`}
            className="flex min-h-[44px] items-center justify-center gap-2 text-sm font-medium text-[#1E40AF] font-instrument"
          >
            <ReceiptIcon size={16} aria-hidden="true" /> Voir le reçu
          </Link>
        )}

        <Link
          to={`${base}/report-problem`}
          className="flex min-h-[44px] items-center justify-center gap-2 text-sm font-medium text-[#B91C1C] font-instrument"
        >
          <AlertTriangle size={16} aria-hidden="true" /> Signaler un problème
        </Link>
      </div>
    </main>
  );
}

