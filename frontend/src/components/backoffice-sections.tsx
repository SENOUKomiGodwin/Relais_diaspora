import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import {
  ALERT_REASON_LABELS,
  ALERT_STATUS_LABELS,
  DISPUTE_DECISION_LABELS,
  DISPUTE_STATUS_LABELS,
  PROVIDER_KIND_LABELS,
  PROVIDER_STATUS_LABELS,
  formatDateFr,
  formatDateTimeFr,
  formatXof,
  userLabel,
  type Alert,
  type AlertStatus,
  type BackofficeProvider,
  type Dispute,
  type ProviderValidationStatus,
} from "../lib/backoffice";

type DisputeStatus = "ouvert" | "tranche";

/** La pagination (`meta`) n'est pas typée dans le contrat : accès défensif. */
export type Paged<T> = {
  data?: T[];
  meta?: { current_page?: number; last_page?: number; total?: number };
};

export function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 403) return "Droit insuffisant pour cette action.";
    if (err.status === 409) return "Action impossible : l'objet a déjà été traité.";
    if (err.status === 422 && err.errors) {
      return Object.values(err.errors).flat().join(" ") || fallback;
    }
    return err.message || fallback;
  }
  return fallback;
}

// --- Onglet Comptes : file de validation des intervenants -------------------

export function ProvidersTab({ onChanged }: { onChanged: () => void }) {
  const [status, setStatus] = useState<ProviderValidationStatus>("en_attente");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<BackofficeProvider[]>([]);
  const [meta, setMeta] = useState<Paged<BackofficeProvider>["meta"]>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refusing, setRefusing] = useState<{ id: string; motif: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get("/backoffice/providers", {
        query: { validation_status: status, page },
      });
      const body = res.data as Paged<BackofficeProvider>;
      setItems(body.data ?? []);
      setMeta(body.meta);
    } catch (err) {
      setError(errorMessage(err, "Impossible de charger les intervenants."));
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(provider: BackofficeProvider, approved: boolean, reason?: string) {
    setBusyId(provider.id!);
    setError(null);
    setNotice(null);
    try {
      await api.post("/backoffice/providers/{id}/validate", {
        params: { id: provider.id! },
        body: { approved, ...(reason ? { reason } : {}) },
      });
      setNotice(
        approved
          ? `${userLabel(provider)} a été validé.`
          : `${userLabel(provider)} a été refusé.`,
      );
      setRefusing(null);
      await load();
      onChanged();
    } catch (err) {
      setError(errorMessage(err, "La décision n'a pas pu être enregistrée."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-label="Validation des intervenants">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="provider-status" className="text-xs font-medium text-[#64748B] font-instrument">
          Statut de validation
        </label>
        <select
          id="provider-status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as ProviderValidationStatus);
            setPage(1);
          }}
          className="min-h-[40px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] font-instrument"
        >
          <option value="en_attente">En attente</option>
          <option value="valide">Validés</option>
          <option value="refuse">Refusés</option>
        </select>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C] font-instrument">
          {error}
        </p>
      )}
      {notice && (
        <p aria-live="polite" className="mt-4 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#047857] font-instrument">
          {notice}
        </p>
      )}

      {loading ? (
        <p className="mt-6 text-sm text-[#64748B] font-instrument" aria-busy="true">
          Chargement…
        </p>
      ) : items.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-[#CBD5E1] p-6 text-center text-sm text-[#64748B] font-instrument">
          Aucun intervenant avec ce statut.
        </p>
      ) : (
        <ul className="mt-5 flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-5">
          {items.map((p) => (
            <li key={p.id!} className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-jakarta text-base font-semibold text-[#0F172A]">{userLabel(p)}</p>
                  <p className="mt-0.5 text-xs text-[#64748B] font-instrument">
                    {p.kind ? PROVIDER_KIND_LABELS[p.kind as keyof typeof PROVIDER_KIND_LABELS] ?? p.kind : "Intervenant"}
                    {" · "}Inscrit le {formatDateFr(p.created_at)}
                  </p>
                </div>
                <span className="rounded-full bg-[#FFF1EC] px-2 py-1 text-[10px] font-medium text-[#9A4B2B] font-instrument">
                  {PROVIDER_STATUS_LABELS[p.validation_status as ProviderValidationStatus] ?? p.validation_status}
                </span>
              </div>

              {p.validation_status === "en_attente" && (
                <div className="mt-4">
                  {refusing?.id === p.id! ? (
                    <form
                      className="flex flex-col gap-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (refusing.motif.trim()) void decide(p, false, refusing.motif.trim());
                      }}
                    >
                      <label htmlFor={`refuse-${p.id!}`} className="text-xs font-medium text-[#64748B] font-instrument">
                        Motif du refus (obligatoire)
                      </label>
                      <textarea
                        id={`refuse-${p.id!}`}
                        value={refusing.motif}
                        onChange={(e) => setRefusing({ id: p.id!, motif: e.target.value })}
                        maxLength={1000}
                        rows={2}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] font-instrument"
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setRefusing(null)}
                          className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white text-sm font-medium text-[#0F172A] font-instrument"
                        >
                          Annuler
                        </button>
                        <button
                          type="submit"
                          disabled={busyId === p.id! || !refusing.motif.trim()}
                          className="min-h-[44px] rounded-xl bg-[#B91C1C] text-sm font-medium text-white font-instrument disabled:opacity-50"
                        >
                          Confirmer le refus
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setRefusing({ id: p.id!, motif: "" })}
                        disabled={busyId === p.id!}
                        className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white text-sm font-medium text-[#B91C1C] font-instrument disabled:opacity-50"
                      >
                        Refuser
                      </button>
                      <button
                        type="button"
                        onClick={() => void decide(p, true)}
                        disabled={busyId === p.id!}
                        className="min-h-[44px] rounded-xl bg-[#9A4B2B] text-sm font-medium text-white font-instrument disabled:opacity-50"
                      >
                        Valider
                      </button>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {meta && meta.last_page !== undefined && meta.last_page > 1 && (
        <div className="mt-5 flex items-center justify-between">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="min-h-[44px] rounded-xl border border-[#CBD5E1] px-4 text-sm font-medium text-[#0F172A] font-instrument disabled:opacity-40"
          >
            Précédent
          </button>
          <span className="text-xs text-[#64748B] font-instrument">
            Page {meta.current_page ?? page} / {meta.last_page}
          </span>
          <button
            type="button"
            disabled={page >= meta.last_page}
            onClick={() => setPage((p) => p + 1)}
            className="min-h-[44px] rounded-xl border border-[#CBD5E1] px-4 text-sm font-medium text-[#0F172A] font-instrument disabled:opacity-40"
          >
            Suivant
          </button>
        </div>
      )}
    </section>
  );
}

// --- Onglet Alertes : moteur de détection -----------------------------------

export function AlertsTab({ onChanged }: { onChanged: () => void }) {
  const [status, setStatus] = useState<AlertStatus>("ouverte");
  const [items, setItems] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resolving, setResolving] = useState<{ id: string; resolution: string } | null>(null);
  const [restricting, setRestricting] = useState<{ userId: string; motif: string } | null>(null);
  const [restrictMsg, setRestrictMsg] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get("/backoffice/alerts", { query: { status } });
      setItems((res.data as Paged<Alert>).data ?? []);
    } catch (err) {
      setError(errorMessage(err, "Impossible de charger les alertes."));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handle(alert: Alert, next: "en_cours" | "traitee", resolution?: string) {
    setBusyId(alert.id!);
    setError(null);
    setNotice(null);
    setWarnings([]);
    try {
      const res = await api.post("/backoffice/alerts/{id}/handle", {
        params: { id: alert.id! },
        body: { status: next, ...(resolution ? { resolution } : {}) },
      });
      if (res.warnings.length > 0) setWarnings(res.warnings);
      setNotice(
        next === "en_cours"
          ? "Alerte marquée « en cours »."
          : "Alerte marquée « traitée ».",
      );
      setResolving(null);
      await load();
      onChanged();
    } catch (err) {
      setError(errorMessage(err, "Le traitement de l'alerte a échoué."));
    } finally {
      setBusyId(null);
    }
  }

  async function restrict(userId: string, action: "confirmer" | "lever") {
    if (!restricting || restricting.userId !== userId) return;
    const motif = restricting.motif.trim();
    if (!motif) return;
    setRestrictMsg((m) => ({ ...m, [userId]: "" }));
    try {
      await api.post("/backoffice/users/{id}/restriction", {
        params: { id: userId },
        body: { action, motif },
      });
      setRestrictMsg((m) => ({
        ...m,
        [userId]: action === "confirmer" ? "Restriction confirmée." : "Restriction levée.",
      }));
      setRestricting(null);
    } catch (err) {
      setRestrictMsg((m) => ({
        ...m,
        [userId]: errorMessage(err, "L'action sur la restriction a échoué."),
      }));
    }
  }

  return (
    <section aria-label="Alertes de modération">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="alert-status" className="text-xs font-medium text-[#64748B] font-instrument">
          Statut
        </label>
        <select
          id="alert-status"
          value={status}
          onChange={(e) => setStatus(e.target.value as AlertStatus)}
          className="min-h-[40px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] font-instrument"
        >
          <option value="ouverte">Ouvertes</option>
          <option value="en_cours">En cours</option>
          <option value="traitee">Traitées</option>
        </select>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C] font-instrument">
          {error}
        </p>
      )}
      {warnings.map((w) => (
        <p key={w} className="mt-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2 text-xs text-[#92400E] font-instrument">
          {w}
        </p>
      ))}
      {notice && (
        <p aria-live="polite" className="mt-4 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#047857] font-instrument">
          {notice}
        </p>
      )}

      {loading ? (
        <p className="mt-6 text-sm text-[#64748B] font-instrument" aria-busy="true">
          Chargement…
        </p>
      ) : items.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-[#CBD5E1] p-6 text-center text-sm text-[#64748B] font-instrument">
          Aucune alerte avec ce statut.
        </p>
      ) : (
        <ul className="mt-5 flex flex-col gap-4">
          {items.map((a) => {
            const open = a.status !== "traitee";
            return (
              <li key={a.id!} className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-jakarta text-base font-semibold text-[#0F172A]">
                      {ALERT_REASON_LABELS[a.reason as keyof typeof ALERT_REASON_LABELS] ?? a.reason}
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B] font-instrument">
                      {userLabel(a.user)} · {a.detection?.source_type ?? "—"} · {formatDateTimeFr(a.created_at)}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#FFF1EC] px-2 py-1 text-[10px] font-medium text-[#9A4B2B] font-instrument">
                    {ALERT_STATUS_LABELS[a.status as AlertStatus] ?? a.status}
                  </span>
                </div>

                {a.detection && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#64748B] font-instrument">
                    <span className="rounded-full bg-[#F1F5F9] px-2 py-1">
                      Score {a.detection.score}/100 · {a.detection.decision === "block" ? "bloqué" : "masqué"}
                    </span>
                    {(a.detection.rules ?? []).map((r) => (
                      <span key={r} className="rounded-full bg-[#EFF6FF] px-2 py-1 text-[#1E40AF]">
                        {r}
                      </span>
                    ))}
                  </div>
                )}

                {a.resolution && (
                  <p className="mt-3 rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs text-[#334155] font-instrument">
                    Résolution : {a.resolution}
                    {a.handled_by ? ` — ${userLabel(a.handled_by)}` : ""}
                    {a.handled_at ? ` le ${formatDateTimeFr(a.handled_at)}` : ""}
                  </p>
                )}

                {open && (
                  <div className="mt-4 flex flex-col gap-3">
                    {resolving?.id === a.id! ? (
                      <form
                        className="flex flex-col gap-3"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const resolution = resolving.resolution.trim();
                          if (resolution) void handle(a, "traitee", resolution);
                        }}
                      >
                        <label htmlFor={`res-${a.id!}`} className="text-xs font-medium text-[#64748B] font-instrument">
                          Résolution (obligatoire, inspectée par le moteur)
                        </label>
                        <textarea
                          id={`res-${a.id!}`}
                          value={resolving.resolution}
                          onChange={(e) => setResolving({ id: a.id!, resolution: e.target.value })}
                          maxLength={1000}
                          rows={2}
                          className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] font-instrument"
                        />
                        <div className="grid grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() => setResolving(null)}
                            className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white text-sm font-medium text-[#0F172A] font-instrument"
                          >
                            Annuler
                          </button>
                          <button
                            type="submit"
                            disabled={busyId === a.id! || !resolving.resolution.trim()}
                            className="min-h-[44px] rounded-xl bg-[#9A4B2B] text-sm font-medium text-white font-instrument disabled:opacity-50"
                          >
                            Confirmer « traitée »
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        {a.status === "ouverte" && (
                          <button
                            type="button"
                            onClick={() => void handle(a, "en_cours")}
                            disabled={busyId === a.id!}
                            className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white text-sm font-medium text-[#0F172A] font-instrument disabled:opacity-50"
                          >
                            Prendre en charge
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setResolving({ id: a.id!, resolution: "" })}
                          disabled={busyId === a.id!}
                          className={`min-h-[44px] rounded-xl text-sm font-medium font-instrument disabled:opacity-50 ${
                            a.status === "ouverte"
                              ? "bg-[#9A4B2B] text-white"
                              : "border border-[#CBD5E1] bg-white text-[#0F172A]"
                          }`}
                        >
                          Marquer traitée
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {a.user?.id && (
                  <RestrictionBox
                    userId={a.user.id}
                    label={userLabel(a.user)}
                    restricting={restricting}
                    setRestricting={setRestricting}
                    onRestrict={restrict}
                    message={restrictMsg[a.user.id]}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function RestrictionBox({
  userId,
  label,
  restricting,
  setRestricting,
  onRestrict,
  message,
}: {
  userId: string;
  label: string;
  restricting: { userId: string; motif: string } | null;
  setRestricting: (v: { userId: string; motif: string } | null) => void;
  onRestrict: (userId: string, action: "confirmer" | "lever") => void;
  message?: string;
}) {
  const active = restricting?.userId === userId;
  return (
    <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
      <p className="text-xs font-medium text-[#334155] font-instrument">
        Restriction du compte — {label}
      </p>
      {message && (
        <p aria-live="polite" className="mt-2 text-xs text-[#047857] font-instrument">
          {message}
        </p>
      )}
      {active ? (
        <form
          className="mt-2 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onRestrict(userId, "confirmer");
          }}
        >
          <label htmlFor={`motif-${userId}`} className="text-xs text-[#64748B] font-instrument">
            Motif (obligatoire, inspecté par le moteur)
          </label>
          <textarea
            id={`motif-${userId}`}
            value={restricting.motif}
            onChange={(e) => setRestricting({ userId, motif: e.target.value })}
            maxLength={500}
            rows={2}
            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] font-instrument"
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setRestricting(null)}
              className="min-h-[40px] rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F172A] font-instrument"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={!restricting.motif.trim()}
              className="min-h-[40px] rounded-lg bg-[#B91C1C] text-xs font-medium text-white font-instrument disabled:opacity-50"
            >
              Confirmer la restriction
            </button>
          </div>
          <button
            type="button"
            onClick={() => onRestrict(userId, "lever")}
            className="min-h-[40px] rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F172A] font-instrument"
          >
            Lever la restriction existante
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setRestricting({ userId, motif: "" })}
          className="mt-2 min-h-[40px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-medium text-[#B91C1C] font-instrument"
        >
          Restreindre / lever la restriction
        </button>
      )}
    </div>
  );
}

// --- Onglet Litiges : décisions de paiement ---------------------------------

export function DisputesTab({ onChanged }: { onChanged: () => void }) {
  const [status, setStatus] = useState<DisputeStatus>("ouvert");
  const [items, setItems] = useState<Dispute[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get("/backoffice/disputes", { query: { status } });
      setItems((res.data as Paged<Dispute>).data ?? []);
    } catch (err) {
      setError(errorMessage(err, "Impossible de charger les litiges."));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(dispute: Dispute, decision: "release" | "refund") {
    const comment = (comments[dispute.id!] ?? "").trim();
    if (!comment) {
      setError("Un commentaire de justification est obligatoire pour trancher un litige.");
      return;
    }
    setBusyId(dispute.id!);
    setError(null);
    setNotice(null);
    try {
      await api.post("/backoffice/disputes/{id}/decide", {
        params: { id: dispute.id! },
        body: { decision, comment },
      });
      setNotice(
        decision === "release"
          ? "Litige tranché : versement à l'intervenant."
          : "Litige tranché : remboursement du client.",
      );
      await load();
      onChanged();
    } catch (err) {
      setError(errorMessage(err, "La décision n'a pas pu être enregistrée."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-label="Litiges de paiement">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="dispute-status" className="text-xs font-medium text-[#64748B] font-instrument">
          Statut
        </label>
        <select
          id="dispute-status"
          value={status}
          onChange={(e) => setStatus(e.target.value as DisputeStatus)}
          className="min-h-[40px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] font-instrument"
        >
          <option value="ouvert">Ouverts</option>
          <option value="tranche">Tranchés</option>
        </select>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C] font-instrument">
          {error}
        </p>
      )}
      {notice && (
        <p aria-live="polite" className="mt-4 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#047857] font-instrument">
          {notice}
        </p>
      )}

      {loading ? (
        <p className="mt-6 text-sm text-[#64748B] font-instrument" aria-busy="true">
          Chargement…
        </p>
      ) : items.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-[#CBD5E1] p-6 text-center text-sm text-[#64748B] font-instrument">
          Aucun litige avec ce statut.
        </p>
      ) : (
        <ul className="mt-5 flex flex-col gap-4">
          {items.map((d) => {
            const open = d.status === "ouvert";
            return (
              <li key={d.id!} className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-jakarta text-base font-semibold text-[#0F172A]">
                      {formatXof(d.payment?.amount_xof ?? null)}
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B] font-instrument">
                      Payeur : {userLabel(d.payment?.payer)} · ouvert par {userLabel(d.opened_by)} ·{" "}
                      {formatDateTimeFr(d.created_at)}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#FFF1EC] px-2 py-1 text-[10px] font-medium text-[#9A4B2B] font-instrument">
                    {DISPUTE_STATUS_LABELS[d.status as DisputeStatus] ?? d.status}
                  </span>
                </div>

                {d.reason && (
                  <p className="mt-3 rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs text-[#334155] font-instrument">
                    Motif : {d.reason}
                  </p>
                )}

                {d.decision && (
                  <p className="mt-3 rounded-xl bg-[#EFF6FF] px-3 py-2 text-xs text-[#1E40AF] font-instrument">
                    Décision : {DISPUTE_DECISION_LABELS[d.decision as keyof typeof DISPUTE_DECISION_LABELS] ?? d.decision}
                    {d.comment ? ` — ${d.comment}` : ""}
                    {d.decided_by ? ` (${userLabel(d.decided_by)})` : ""}
                    {d.decided_at ? ` le ${formatDateTimeFr(d.decided_at)}` : ""}
                  </p>
                )}

                {open && (
                  <div className="mt-4 flex flex-col gap-3">
                    <label htmlFor={`comment-${d.id!}`} className="text-xs font-medium text-[#64748B] font-instrument">
                      Commentaire de justification (obligatoire)
                    </label>
                    <textarea
                      id={`comment-${d.id!}`}
                      value={comments[d.id!] ?? ""}
                      onChange={(e) => setComments((c) => ({ ...c, [d.id!]: e.target.value }))}
                      maxLength={2000}
                      rows={2}
                      className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] font-instrument"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => void decide(d, "refund")}
                        disabled={busyId === d.id!}
                        className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white text-sm font-medium text-[#B91C1C] font-instrument disabled:opacity-50"
                      >
                        Rembourser
                      </button>
                      <button
                        type="button"
                        onClick={() => void decide(d, "release")}
                        disabled={busyId === d.id!}
                        className="min-h-[44px] rounded-xl bg-[#047857] text-sm font-medium text-white font-instrument disabled:opacity-50"
                      >
                        Verser
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
