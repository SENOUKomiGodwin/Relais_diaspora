import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, Circle, Image as ImageIcon, Lock, AlertTriangle, Receipt as ReceiptIcon } from "lucide-react";

type StepState = "done" | "current" | "todo";

const steps: { label: string; detail: string; state: StepState }[] = [
  { label: "Publiée", detail: "18 juin · 08:30", state: "done" },
  { label: "Attribuée", detail: "Kossi Mensah · 09:00", state: "done" },
  { label: "En cours", detail: "Les courses sont en préparation", state: "current" },
  { label: "Livrée", detail: "En attente de livraison", state: "todo" },
  { label: "Confirmée", detail: "Après votre confirmation", state: "todo" },
];

// Données de démonstration, remplacées par GET /api/v1/missions/{id} à l'étape suivante
const mission = {
  title: "Courses pour la famille",
  provider: "Kossi Mensah",
  amount: "25 000 FCFA",
  deliveryCode: "4826",
};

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
  return <span className="h-6 w-6 rounded-full border border-[#CBD5E1] bg-[#F1F5F9]" />;
}

export default function MissionDetail() {
  const { id } = useParams();
  const base = `/missions/${id}`;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-4xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to="/mes-demandes" aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Mission #{id}</h1>
      </header>

      <section>
        <h2 className="font-jakarta text-xl font-semibold text-[#0F172A]">{mission.title}</h2>
        <p className="mt-1 text-sm text-[#64748B] font-instrument">
          {mission.provider} · {mission.amount}
        </p>
      </section>

      <ol className="mt-6" aria-label="Étapes de la mission">
        {steps.map((s, i) => (
          <li key={s.label} className="relative flex gap-4 pb-6 last:pb-0">
            {i < steps.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute left-3 top-6 h-[calc(100%-1.5rem)] w-px bg-[#CBD5E1]"
              />
            )}
            <Dot state={s.state} />
            <div>
              <p
                className={`font-jakarta text-sm font-semibold ${
                  s.state === "current"
                    ? "text-[#1E40AF]"
                    : s.state === "todo"
                    ? "text-[#64748B]"
                    : "text-[#0F172A]"
                }`}
              >
                {s.label}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B] font-instrument">{s.detail}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-8 flex flex-col gap-3">
        {/* Pas encore de route pour la preuve de livraison : à brancher avec B */}
        <button
          type="button"
          className="flex min-h-[60px] items-center gap-3 rounded-2xl bg-[#9A4B2B] px-4 py-3 text-left text-white shadow-md"
        >
          <ImageIcon size={20} aria-hidden="true" />
          <span>
            <span className="block font-jakarta text-sm font-semibold">Preuve de livraison</span>
            <span className="block text-xs text-white/90 font-instrument">En attente de l'intervenant</span>
          </span>
        </button>

        <div className="flex min-h-[60px] items-center justify-between rounded-2xl border border-[#E2E8F0] bg-[#F1F5F9] px-4 py-3">
          <div>
            <p className="text-xs text-[#64748B] font-instrument">Code de remise</p>
            <p className="text-xs text-[#64748B] font-instrument">À partager à la livraison</p>
          </div>
          <p className="flex items-center gap-2 font-mono text-xl font-semibold tracking-[0.3em] text-[#0F172A]">
            <Lock size={14} aria-hidden="true" className="tracking-normal" />
            {mission.deliveryCode}
          </p>
        </div>

        {/* Hypothèse : la confirmation mène au paiement. À vérifier avec ECR-12 */}
        <Link
          to={`${base}/paiement`}
          className="flex min-h-[52px] items-center justify-center rounded-xl bg-[#047857] px-4 py-3 text-base font-medium text-white font-instrument shadow-md"
        >
          Confirmer réception
        </Link>

        <Link
          to={`${base}/chat`}
          className="flex min-h-[44px] items-center justify-center text-sm font-medium text-[#0F172A] font-instrument"
        >
          Contacter
        </Link>

        <Link
          to={`${base}/recu`}
          className="flex min-h-[44px] items-center justify-center gap-2 text-sm font-medium text-[#1E40AF] font-instrument"
        >
          <ReceiptIcon size={16} aria-hidden="true" />
          Voir le reçu
        </Link>

        <Link
          to={`${base}/report-problem`}
          className="flex min-h-[44px] items-center justify-center gap-2 text-sm font-medium text-[#B91C1C] font-instrument"
        >
          <AlertTriangle size={16} aria-hidden="true" />
          Signaler un problème
        </Link>
      </div>
    </main>
  );
}