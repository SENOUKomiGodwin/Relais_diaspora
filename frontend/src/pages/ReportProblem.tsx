import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ShieldAlert } from "lucide-react";

type Reason = "retard_important" | "recu_manquant" | "preuve_non_conforme" | "autre";

const reasons: { value: Reason; label: string }[] = [
  { value: "retard_important", label: "Retard important" },
  { value: "recu_manquant", label: "Reçu manquant" },
  { value: "preuve_non_conforme", label: "Preuve non conforme" },
  { value: "autre", label: "Autre motif" },
];

// Données de démonstration, remplacées par GET /api/v1/missions/{id} à l'étape suivante
const mission = {
  reference: "MISSION #12 · COURSE",
  title: "Courses pour la famille",
  amount: "25 000 FCFA",
};

export default function ReportProblem() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [reason, setReason] = useState<Reason>("retard_important");
  const [description, setDescription] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!description.trim()) {
      setError("Décrivez le problème avant d'envoyer le signalement.");
      return;
    }

    // Première validation : on demande confirmation, car le signalement gèle les fonds
    setConfirming(true);
  }

  function handleConfirm() {
    // Branchement à l'API à l'étape suivante : POST /api/v1/missions/{id}/disputes
    // Réponse 201 : litige ouvert, fonds gelés. Réponse 409 : litige déjà ouvert.
    console.log({ id, reason, description: description.trim() });
    navigate(`/missions/${id}`);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-4xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to={`/missions/${id}`} aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Signaler un problème</h1>
      </header>

      <section className="flex items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
            {mission.reference}
          </p>
          <p className="mt-1 font-jakarta text-sm font-semibold text-[#0F172A]">{mission.title}</p>
        </div>
        <p className="font-jakarta text-sm font-semibold text-[#1E40AF]">{mission.amount}</p>
      </section>

      <form onSubmit={handleSubmit} className="mt-6 flex flex-1 flex-col gap-5">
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
            className="mt-auto min-h-[52px] rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md"
          >
            Envoyer le signalement
          </button>
        ) : (
          <div role="alertdialog" aria-label="Confirmer le signalement" className="mt-auto flex flex-col gap-3 rounded-2xl border border-[#FECACA] bg-white p-4">
            <p className="font-jakarta text-sm font-semibold text-[#0F172A]">Confirmer le signalement ?</p>
            <p className="text-xs leading-relaxed text-[#64748B] font-instrument">
              Le signalement gèle les {mission.amount}. Vous ne pourrez pas revenir en arrière sans l'équipe de médiation.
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
                className="min-h-[44px] rounded-xl bg-[#B91C1C] text-sm font-medium text-white font-instrument"
              >
                Confirmer
              </button>
            </div>
          </div>
        )}
      </form>
    </main>
  );
}