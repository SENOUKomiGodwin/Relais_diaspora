import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Camera, CheckCircle2, Home, MessageSquare } from "lucide-react";

type StepState = "versee" | "a_valider" | "a_venir";

const steps: { label: string; detail: string; amount: string; state: StepState }[] = [
  { label: "1. Fondations & dalle", detail: "350 000 FCFA · Validée", amount: "Versé", state: "versee" },
  { label: "2. Élévation des murs", detail: "300 000 FCFA · Photo reçue", amount: "À valider", state: "a_valider" },
  { label: "3. Charpente & toiture", detail: "350 000 FCFA · En séquestre", amount: "À venir", state: "a_venir" },
];

// Données de démonstration, remplacées par GET /api/v1/missions/{id} à l'étape suivante
const project = {
  title: "Villa familiale — Phase gros œuvre",
  location: "Lomé · Agoè-Nyivé",
  progress: 65,
  funds: "650 000 / 1 000 000 FCFA",
  photo: "/chantier.jpg", // doit être dans public/, ou à remplacer par l'URL de l'API
};

function StepIcon({ state }: { state: StepState }) {
  if (state === "versee")
    return (
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ECFDF5] text-[#047857]">
        <CheckCircle2 size={20} aria-hidden="true" />
      </span>
    );
  if (state === "a_valider")
    return (
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1E40AF] text-white">
        <Camera size={18} aria-hidden="true" />
      </span>
    );
  return (
    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F1F5F9] text-[#64748B]">
      <Home size={18} aria-hidden="true" />
    </span>
  );
}

export default function ConstructionTracking() {
  const { id } = useParams();
  const toValidate = steps.find((s) => s.state === "a_valider");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-5xl lg:px-10">
      <header className="flex items-center justify-between pb-6">
        <div className="flex items-center gap-3">
          <Link to="/mes-demandes" aria-label="Retour" className="text-[#0F172A]">
            <ArrowLeft size={18} />
          </Link>
          <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Suivi de construction</h1>
        </div>
        <span className="rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-medium text-[#047857] font-instrument">
          En cours
        </span>
      </header>

      <section className="rounded-2xl border border-[#E2E8F0] p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
          Mission #{id} · Construction
        </p>
        <h2 className="mt-1 font-jakarta text-lg font-semibold text-[#0F172A]">{project.title}</h2>
        <p className="mt-1 text-xs text-[#64748B] font-instrument">{project.location}</p>

        <img
          src={project.photo}
          alt="Chantier de la villa familiale"
          className="mt-4 h-40 w-full rounded-xl object-cover"
        />

        <div className="mt-4 flex items-center justify-between text-sm font-instrument">
          <span className="text-[#0F172A]">Avancement global</span>
          <span className="font-semibold text-[#9A4B2B]">{project.progress} %</span>
        </div>
        <div
          className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]"
          role="progressbar"
          aria-valuenow={project.progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="h-full rounded-full bg-[#9A4B2B]" style={{ width: `${project.progress}%` }} />
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-sm font-instrument">
          <span className="text-[#64748B]">Fonds débloqués</span>
          <span className="font-semibold text-[#1E40AF]">{project.funds}</span>
        </div>
      </section>

      <div className="mt-6 flex items-center justify-between">
        <h3 className="font-jakarta text-base font-semibold text-[#0F172A]">Étapes du chantier</h3>
        <span className="text-xs text-[#64748B] font-instrument">{steps.length} étapes</span>
      </div>

      <ul className="mt-3 flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-4 xl:grid-cols-3">
        {steps.map((s) => (
          <li
            key={s.label}
            className={`flex items-center gap-3 rounded-2xl border p-4 ${
              s.state === "a_valider" ? "border-[#BFDBFE] bg-[#EFF6FF]" : "border-[#E2E8F0] bg-white"
            }`}
          >
            <StepIcon state={s.state} />
            <div className="flex-1">
              <p className="font-jakarta text-sm font-semibold text-[#0F172A]">{s.label}</p>
              <p className="mt-0.5 text-xs text-[#64748B] font-instrument">{s.detail}</p>
            </div>
            <span
              className={`text-xs font-medium font-instrument ${
                s.state === "versee"
                  ? "text-[#047857]"
                  : s.state === "a_valider"
                  ? "text-[#1E40AF]"
                  : "text-[#64748B]"
              }`}
            >
              {s.amount}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-col gap-3 pt-8">
        {/* Validation d'étape : pas encore de route dédiée, à brancher avec B */}
        {toValidate && (
          <button
            type="button"
            className="min-h-[52px] rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md"
          >
            Valider l'étape 2
          </button>
        )}
        <Link
          to={`/missions/${id}/chat`}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-base font-medium text-[#0F172A] font-instrument"
        >
          <MessageSquare size={18} aria-hidden="true" />
          Contacter l'intervenant
        </Link>
      </div>
    </main>
  );
}