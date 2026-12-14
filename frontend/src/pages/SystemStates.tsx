import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ClipboardList, Plus, RotateCw } from "lucide-react";

type State = "Vide" | "Chargement" | "Erreur";

const states: State[] = ["Vide", "Chargement", "Erreur"];

function EmptyState() {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FFF1EC] text-[#9A4B2B]">
        <ClipboardList size={24} aria-hidden="true" />
      </span>
      <h2 className="mt-4 font-jakarta text-lg font-semibold text-[#0F172A]">
        Aucune mission pour le moment
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-[#64748B] font-instrument">
        Créez votre première demande pour confier une course, un entretien ou un suivi de chantier au pays.
      </p>
      <Link
        to="/nouvelle-mission"
        className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#9A4B2B] px-4 py-3 text-sm font-medium text-white font-instrument shadow-md"
      >
        <Plus size={16} aria-hidden="true" />
        Nouvelle mission
      </Link>
    </div>
  );
}

function LoadingState() {
  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4"
      aria-busy="true"
      aria-label="Chargement des missions"
    >
      {[0, 1].map((i) => (
        <div key={i} className="animate-pulse rounded-2xl bg-[#F1F5F9] p-5">
          <div className="h-4 w-1/2 rounded bg-[#E2E8F0]" />
          <div className="mt-3 h-3 w-3/4 rounded bg-[#E2E8F0]" />
          <div className="mt-2 h-3 w-1/3 rounded bg-[#E2E8F0]" />
        </div>
      ))}
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-6 text-center"
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#B91C1C]">
        <AlertTriangle size={24} aria-hidden="true" />
      </span>
      <h2 className="mt-4 font-jakarta text-lg font-semibold text-[#B91C1C]">
        Impossible de charger vos missions
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-[#64748B] font-instrument">
        Vérifiez votre connexion, puis réessayez. Vos données enregistrées restent disponibles.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#9A4B2B] bg-white px-4 py-3 text-sm font-medium text-[#9A4B2B] font-instrument"
      >
        <RotateCw size={16} aria-hidden="true" />
        Réessayer
      </button>
    </div>
  );
}

export default function SystemStates() {
  const [state, setState] = useState<State>("Vide");

  // Simule le chargement : après un court délai, on affiche l'état « Vide »
  // À remplacer par le vrai résultat de GET /api/v1/requests
  useEffect(() => {
    if (state !== "Chargement") return;
    const timer = setTimeout(() => setState("Vide"), 1500);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-10 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-5xl lg:px-10">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
        États système
      </p>
      <h1 className="mt-2 font-jakarta text-3xl font-semibold text-[#0F172A]">Mes demandes</h1>

      <div role="tablist" aria-label="État à afficher" className="mt-5 grid grid-cols-3 gap-2">
        {states.map((s) => {
          const active = state === s;
          return (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setState(s)}
              className={`min-h-[40px] rounded-lg border px-2 text-xs font-medium font-instrument transition-colors ${
                active
                  ? "border-[#9A4B2B] bg-[#9A4B2B] text-white"
                  : "border-[#CBD5E1] bg-white text-[#0F172A]"
              }`}
            >
              {s}
            </button>
          );
        })}
      </div>

      <div className="mt-6">
        {state === "Vide" && <EmptyState />}
        {state === "Chargement" && <LoadingState />}
        {state === "Erreur" && <ErrorState onRetry={() => setState("Chargement")} />}
      </div>
    </main>
  );
}