import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { api, ApiError } from "../api/client";
import type { components } from "../api/schema";
import { fieldMessage, validationErrors } from "../api/errors";
import {
  REQUEST_TYPES,
  REQUEST_TYPE_LABELS,
  type RequestType,
} from "../lib/demandes";

const inputClass =
  "mt-1 min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-4 font-instrument font-normal text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A4B2B] focus:outline-none";

const labelClass = "flex flex-col font-instrument text-sm font-medium text-[#0F172A]";
const errorClass = "mt-1 text-xs font-normal text-[#B91C1C]";

type ItemDraft = { label: string; quantity: string; unitPrice: string };
type MilestoneDraft = { label: string; amount: string };

const emptyItem = (): ItemDraft => ({ label: "", quantity: "1", unitPrice: "" });
const emptyMilestone = (): MilestoneDraft => ({ label: "", amount: "" });

/** Erreur 422 de l'API pour une clé de champ (`details.x`, `items.0.y`…). */
function useFieldErrors(errors: Record<string, string[]> | null) {
  return (key: string): string | null => fieldMessage(errors?.[key]);
}

/** Message global pour une erreur d'envoi (réseau, 403, 409, 429, 5xx). */
function submitError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 429) return "Trop de demandes envoyées. Patientez une minute avant de réessayer.";
    if (err.status === 403) return "Votre compte ne peut pas publier de demande pour le moment.";
    if (err.status === 0) return err.message;
    return err.message || "La demande n'a pas pu être publiée. Réessayez.";
  }
  return "La demande n'a pas pu être publiée. Réessayez.";
}

export default function NewMission() {
  const navigate = useNavigate();
  const [type, setType] = useState<RequestType>("course");

  // Champs communs (RequestCommon)
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [deadline, setDeadline] = useState("");
  const [budget, setBudget] = useState("");
  const [addressPrivate, setAddressPrivate] = useState("");

  // Course
  const [pickup, setPickup] = useState("");
  const [dropoff, setDropoff] = useState("");
  const [storeHint, setStoreHint] = useState("");
  const [items, setItems] = useState<ItemDraft[]>([emptyItem()]);

  // Service
  const [category, setCategory] = useState("");
  const [appointment, setAppointment] = useState("");

  // Maison
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [checks, setChecks] = useState<string[]>([""]);

  // Construction
  const [workType, setWorkType] = useState("");
  const [quoteRequired, setQuoteRequired] = useState(true);
  const [milestones, setMilestones] = useState<MilestoneDraft[]>([]);

  const [errors, setErrors] = useState<Record<string, string[]> | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fieldError = useFieldErrors(errors);

  function updateItem(index: number, patch: Partial<ItemDraft>) {
    setItems((list) => list.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  }

  function updateMilestone(index: number, patch: Partial<MilestoneDraft>) {
    setMilestones((list) => list.map((m, i) => (i === index ? { ...m, ...patch } : m)));
  }

  /** datetime-local → ISO-8601 ; chaîne vide → undefined (champ omis). */
  function isoOrUndefined(value: string): string | undefined {
    if (!value) return undefined;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }

  function intOrUndefined(value: string): number | undefined {
    if (value.trim() === "") return undefined;
    const n = Number(value);
    return Number.isInteger(n) ? n : undefined;
  }

  /** Corps JSON exact du contrat pour le type choisi — aucune clé inconnue. */
  function buildPayload() {
    const common = {
      title: title.trim(),
      description: description.trim(),
      location_public: location.trim(),
      ...(isoOrUndefined(deadline) ? { deadline_at: isoOrUndefined(deadline) } : {}),
      ...(intOrUndefined(budget) !== undefined ? { budget_max_xof: intOrUndefined(budget) } : {}),
      ...(addressPrivate.trim() ? { address_private: addressPrivate.trim() } : {}),
    };

    switch (type) {
      case "course":
        return {
          ...common,
          type: "course" as const,
          budget_max_xof: intOrUndefined(budget) ?? 0,
          items: items.map((it) => ({
            label: it.label.trim(),
            quantity: intOrUndefined(it.quantity) ?? 0,
            ...(intOrUndefined(it.unitPrice) !== undefined
              ? { unit_price_max_xof: intOrUndefined(it.unitPrice) }
              : {}),
          })),
          details: {
            pickup_place: pickup.trim(),
            delivery_place: dropoff.trim(),
            ...(storeHint.trim() ? { store_hint: storeHint.trim() } : {}),
          },
        };
      case "service":
        return {
          ...common,
          type: "service" as const,
          details: {
            category: category.trim(),
            ...(isoOrUndefined(appointment) ? { appointment_at: isoOrUndefined(appointment) } : {}),
          },
        };
      case "maison":
        return {
          ...common,
          type: "maison" as const,
          address_private: addressPrivate.trim(),
          details: {
            period_start: isoOrUndefined(periodStart) ?? "",
            period_end: isoOrUndefined(periodEnd) ?? "",
            ...(checks.filter((c) => c.trim() !== "").length > 0
              ? { checks: checks.map((c) => c.trim()).filter((c) => c !== "") }
              : {}),
          },
        };
      case "construction":
        return {
          ...common,
          type: "construction" as const,
          details: {
            work_type: workType.trim(),
            quote_required: quoteRequired,
            ...(milestones.length > 0
              ? {
                  milestones: milestones.map((m) => ({
                    label: m.label.trim(),
                    amount_xof: intOrUndefined(m.amount) ?? 0,
                  })),
                }
              : {}),
          },
        };
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrors(null);
    setWarnings([]);
    setGlobalError(null);
    try {
      // Le schéma OpenAPI intersecte `details` (Record<string, never>
      // hérité de RequestCommon) avec le sous-schéma du type : le type
      // généré est inexploitable pour `details`, d'où le cast unique.
      // Le corps envoyé est exactement celui du contrat.
      const { warnings: w } = await api.post("/requests", {
        body: buildPayload() as unknown as components["schemas"]["RequestInput"],
      });
      setWarnings(w);
      navigate("/mes-demandes");
    } catch (err) {
      setErrors(validationErrors(err));
      setGlobalError(submitError(err));
    } finally {
      setSubmitting(false);
    }
  }

  const err = (key: string) => {
    const message = fieldError(key);
    return message ? <p className={errorClass}>{message}</p> : null;
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-10 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-4xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to="/accueil" aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Nouvelle demande</h1>
      </header>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <fieldset>
          <legend className="font-instrument text-sm font-medium text-[#0F172A]">
            De quoi avez-vous besoin ?
          </legend>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {REQUEST_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setType(t);
                  setErrors(null);
                }}
                aria-pressed={type === t}
                className={`min-h-[48px] rounded-xl border px-3 text-sm font-medium font-instrument transition-colors ${
                  type === t
                    ? "border-[#9A4B2B] bg-[#FFF1EC] text-[#9A4B2B]"
                    : "border-[#E2E8F0] bg-white text-[#9A4B2B]"
                }`}
              >
                {REQUEST_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
        </fieldset>

        <label className={labelClass}>
          Titre de la demande
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex. : Courses marché samedi"
            required
            maxLength={120}
            aria-invalid={Boolean(fieldError("title"))}
            className={inputClass}
          />
          {err("title")}
        </label>

        <label className={labelClass}>
          Description
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Décrivez votre demande et vos attentes..."
            rows={4}
            required
            maxLength={5000}
            aria-invalid={Boolean(fieldError("description"))}
            className={`${inputClass} py-3`}
          />
          {err("description")}
        </label>

        <label className={labelClass}>
          Lieu public (quartier ou ville)
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Ex. : Cotonou, Akpakpa"
            required
            maxLength={120}
            aria-invalid={Boolean(fieldError("location_public"))}
            className={inputClass}
          />
          {err("location_public")}
        </label>

        <label className={labelClass}>
          Date limite souhaitée <span className="font-normal text-[#64748B]">(facultatif)</span>
          <input
            type="datetime-local"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            aria-invalid={Boolean(fieldError("deadline_at"))}
            className={inputClass}
          />
          {err("deadline_at")}
        </label>

        <label className={labelClass}>
          Budget maximum en FCFA {type !== "course" && <span className="font-normal text-[#64748B]">(facultatif)</span>}
          <input
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            placeholder="Ex. : 25 000"
            required={type === "course"}
            aria-invalid={Boolean(fieldError("budget_max_xof"))}
            className={inputClass}
          />
          {err("budget_max_xof")}
        </label>

        <label className={labelClass}>
          Adresse exacte {type === "maison" ? "" : <span className="font-normal text-[#64748B]">(facultatif)</span>}
          <input
            type="text"
            value={addressPrivate}
            onChange={(e) => setAddressPrivate(e.target.value)}
            placeholder={type === "maison" ? "Ex. : Villa Kpalimé, rue 12" : "Ex. : rue et repère précis"}
            required={type === "maison"}
            maxLength={2000}
            aria-invalid={Boolean(fieldError("address_private"))}
            className={inputClass}
          />
          <span className="mt-1 text-xs font-normal text-[#64748B]">
            {type === "maison"
              ? "Obligatoire pour ce type de demande."
              : "Visible uniquement par le client et l'intervenant dont l'offre est retenue."}
          </span>
          {err("address_private")}
        </label>

        {/* ---- Course ---- */}
        {type === "course" && (
          <>
            <label className={labelClass}>
              Lieu de ramassage
              <input
                type="text"
                value={pickup}
                onChange={(e) => setPickup(e.target.value)}
                placeholder="Ex. : Marché de Be-Kpota"
                required
                maxLength={120}
                aria-invalid={Boolean(fieldError("details.pickup_place"))}
                className={inputClass}
              />
              {err("details.pickup_place")}
            </label>
            <label className={labelClass}>
              Lieu de livraison
              <input
                type="text"
                value={dropoff}
                onChange={(e) => setDropoff(e.target.value)}
                placeholder="Ex. : Domicile, Akpakpa"
                required
                maxLength={120}
                aria-invalid={Boolean(fieldError("details.delivery_place"))}
                className={inputClass}
              />
              {err("details.delivery_place")}
            </label>
            <label className={labelClass}>
              Indice de magasin <span className="font-normal text-[#64748B]">(facultatif)</span>
              <input
                type="text"
                value={storeHint}
                onChange={(e) => setStoreHint(e.target.value)}
                placeholder="Ex. : le supermarché en face de la pharmacie"
                maxLength={120}
                aria-invalid={Boolean(fieldError("details.store_hint"))}
                className={inputClass}
              />
              {err("details.store_hint")}
            </label>

            <fieldset>
              <legend className="font-instrument text-sm font-medium text-[#0F172A]">
                Articles à acheter
              </legend>
              <div className="mt-2 flex flex-col gap-3">
                {items.map((item, i) => (
                  <div key={i} className="rounded-xl border border-[#E2E8F0] p-3">
                    <div className="flex items-start gap-2">
                      <label className={`${labelClass} flex-1`}>
                        Article {i + 1}
                        <input
                          type="text"
                          value={item.label}
                          onChange={(e) => updateItem(i, { label: e.target.value })}
                          placeholder="Ex. : Riz 25kg"
                          required
                          maxLength={120}
                          className={inputClass}
                        />
                        {err(`items.${i}.label`)}
                      </label>
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setItems((list) => list.filter((_, j) => j !== i))}
                          aria-label={`Retirer l'article ${i + 1}`}
                          className="mt-7 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#B91C1C]"
                        >
                          <Trash2 size={18} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <label className={labelClass}>
                        Quantité
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          step={1}
                          value={item.quantity}
                          onChange={(e) => updateItem(i, { quantity: e.target.value })}
                          required
                          className={inputClass}
                        />
                        {err(`items.${i}.quantity`)}
                      </label>
                      <label className={labelClass}>
                        Prix plafond unitaire (FCFA, facultatif)
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          step={1}
                          value={item.unitPrice}
                          onChange={(e) => updateItem(i, { unitPrice: e.target.value })}
                          className={inputClass}
                        />
                        {err(`items.${i}.unit_price_max_xof`)}
                      </label>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setItems((list) => [...list, emptyItem()])}
                className="mt-3 flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] px-4 text-sm font-medium text-[#9A4B2B] font-instrument"
              >
                <Plus size={16} aria-hidden="true" />
                Ajouter un article
              </button>
              {err("items")}
            </fieldset>
          </>
        )}

        {/* ---- Service ---- */}
        {type === "service" && (
          <>
            <label className={labelClass}>
              Catégorie du service
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Ex. : ménage, plomberie, jardinage"
                required
                maxLength={60}
                aria-invalid={Boolean(fieldError("details.category"))}
                className={inputClass}
              />
              {err("details.category")}
            </label>
            <label className={labelClass}>
              Rendez-vous souhaité <span className="font-normal text-[#64748B]">(facultatif)</span>
              <input
                type="datetime-local"
                value={appointment}
                onChange={(e) => setAppointment(e.target.value)}
                aria-invalid={Boolean(fieldError("details.appointment_at"))}
                className={inputClass}
              />
              {err("details.appointment_at")}
            </label>
          </>
        )}

        {/* ---- Maison ---- */}
        {type === "maison" && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                Début de la période
                <input
                  type="datetime-local"
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  required
                  aria-invalid={Boolean(fieldError("details.period_start"))}
                  className={inputClass}
                />
                {err("details.period_start")}
              </label>
              <label className={labelClass}>
                Fin de la période
                <input
                  type="datetime-local"
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  required
                  aria-invalid={Boolean(fieldError("details.period_end"))}
                  className={inputClass}
                />
                {err("details.period_end")}
              </label>
            </div>
            <fieldset>
              <legend className="font-instrument text-sm font-medium text-[#0F172A]">
                Tâches de visite <span className="font-normal text-[#64748B]">(facultatif)</span>
              </legend>
              <div className="mt-2 flex flex-col gap-2">
                {checks.map((check, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={check}
                      onChange={(e) =>
                        setChecks((list) => list.map((c, j) => (j === i ? e.target.value : c)))
                      }
                      placeholder="Ex : arrosage, sortir les poubelles"
                      maxLength={120}
                      className={`${inputClass} mt-0 flex-1`}
                    />
                    {checks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setChecks((list) => list.filter((_, j) => j !== i))}
                        aria-label={`Retirer la tâche ${i + 1}`}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#B91C1C]"
                      >
                        <Trash2 size={18} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setChecks((list) => [...list, ""])}
                className="mt-2 flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] px-4 text-sm font-medium text-[#9A4B2B] font-instrument"
              >
                <Plus size={16} aria-hidden="true" />
                Ajouter une tâche
              </button>
              {err("details.checks")}
            </fieldset>
          </>
        )}

        {/* ---- Construction ---- */}
        {type === "construction" && (
          <>
            <label className={labelClass}>
              Type de travaux
              <input
                type="text"
                value={workType}
                onChange={(e) => setWorkType(e.target.value)}
                placeholder="Ex. : gros œuvre,Second œuvre, rénovation"
                required
                maxLength={120}
                aria-invalid={Boolean(fieldError("details.work_type"))}
                className={inputClass}
              />
              {err("details.work_type")}
            </label>
            <fieldset>
              <legend className="font-instrument text-sm font-medium text-[#0F172A]">
                Devis préalable exigé
              </legend>
              <div className="mt-2 flex gap-2">
                {([true, false] as const).map((value) => (
                  <button
                    key={String(value)}
                    type="button"
                    aria-pressed={quoteRequired === value}
                    onClick={() => setQuoteRequired(value)}
                    className={`min-h-[44px] flex-1 rounded-xl border px-3 text-sm font-medium font-instrument transition-colors ${
                      quoteRequired === value
                        ? "border-[#9A4B2B] bg-[#FFF1EC] text-[#9A4B2B]"
                        : "border-[#E2E8F0] bg-white text-[#9A4B2B]"
                    }`}
                  >
                    {value ? "Oui" : "Non"}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="font-instrument text-sm font-medium text-[#0F172A]">
                Jalons de paiement <span className="font-normal text-[#64748B]">(facultatif)</span>
              </legend>
              <div className="mt-2 flex flex-col gap-3">
                {milestones.map((m, i) => (
                  <div key={i} className="rounded-xl border border-[#E2E8F0] p-3">
                    <div className="flex items-start gap-2">
                      <label className={`${labelClass} flex-1`}>
                        Jalon {i + 1}
                        <input
                          type="text"
                          value={m.label}
                          onChange={(e) => updateMilestone(i, { label: e.target.value })}
                          placeholder="Ex. : Fondations"
                          required={milestones.length > 0}
                          maxLength={120}
                          className={inputClass}
                        />
                        {err(`details.milestones.${i}.label`)}
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setMilestones((list) => list.filter((_, j) => j !== i))
                        }
                        aria-label={`Retirer le jalon ${i + 1}`}
                        className="mt-7 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#B91C1C]"
                      >
                        <Trash2 size={18} aria-hidden="true" />
                      </button>
                    </div>
                    <label className={`${labelClass} mt-2`}>
                      Montant (FCFA)
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        step={1}
                        value={m.amount}
                        onChange={(e) => updateMilestone(i, { amount: e.target.value })}
                        required={milestones.length > 0}
                        className={inputClass}
                      />
                      {err(`details.milestones.${i}.amount_xof`)}
                    </label>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setMilestones((list) => [...list, emptyMilestone()])}
                className="mt-3 flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] px-4 text-sm font-medium text-[#9A4B2B] font-instrument"
              >
                <Plus size={16} aria-hidden="true" />
                Ajouter un jalon
              </button>
            </fieldset>
          </>
        )}

        {err("details")}
        {err("type")}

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
          className="mt-4 min-h-[52px] rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md disabled:opacity-60"
        >
          {submitting ? "Publication…" : "Publier la demande"}
        </button>
      </form>
    </main>
  );
}
