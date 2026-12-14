import { useMemo } from "react";
import { CheckCircle2, House, RefreshCw, ShoppingCart, WifiOff } from "lucide-react";

type CachedMission = {
  id: string;
  type: "course" | "maison";
  title: string;
  description: string;
  amount: string;
  highlighted: boolean;
};

// Données enregistrées localement (IndexedDB), remplacées par la lecture du cache à l'étape suivante
const missions: CachedMission[] = [
  {
    id: "1",
    type: "course",
    title: "Courses pour la famille",
    description: "Riz, huile et légumes frais · Lomé · Adidogomé",
    amount: "25 000 FCFA",
    highlighted: true,
  },
  {
    id: "2",
    type: "maison",
    title: "Entretien de maison",
    description: "Nettoyer la cour et les pièces · Lomé · Bè",
    amount: "40 000 FCFA",
    highlighted: false,
  },
];

const icons = { course: ShoppingCart, maison: House };

export default function OfflineMissions() {
  // Heure de la barre de statut, calculée à l'affichage et non écrite en dur
  const time = useMemo(
    () => new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
    []
  );

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white md:max-w-3xl lg:max-w-5xl">
      <div className="flex items-center justify-between bg-[#0F172A] px-5 py-2 text-xs text-white font-instrument">
        <span className="flex items-center gap-2">
          <WifiOff size={14} aria-hidden="true" />
          Hors connexion · Données enregistrées
        </span>
        <span>{time}</span>
      </div>

      <div className="flex flex-1 flex-col px-6 pb-8 pt-6 md:px-8 md:pb-12 lg:px-10">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
          Mode hors ligne
        </p>
        <h1 className="mt-2 font-jakarta text-3xl font-semibold text-[#0F172A]">
          Missions enregistrées
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#64748B] font-instrument">
          Vous pouvez consulter vos missions enregistrées sans réseau. Les offres seront envoyées dès le retour de la connexion.
        </p>

        <ul className="mt-6 flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-5 xl:grid-cols-3">
          {missions.map((m) => {
            const Icon = icons[m.type];
            return (
              <li
                key={m.id}
                className={`rounded-2xl p-5 ${
                  m.highlighted
                    ? "bg-[#9A4B2B] text-white shadow-md"
                    : "border border-[#E2E8F0] bg-white text-[#0F172A]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon size={18} aria-hidden="true" />
                    <h2 className="font-jakarta text-base font-semibold">{m.title}</h2>
                  </div>
                  <CheckCircle2
                    size={18}
                    aria-label="Mission enregistrée"
                    className={m.highlighted ? "text-white" : "text-[#1E40AF]"}
                  />
                </div>
                <p
                  className={`mt-2 text-sm font-instrument ${m.highlighted ? "text-white/90" : "text-[#64748B]"}`}
                >
                  {m.description}
                </p>
                <div
                  className={`mt-4 flex items-center justify-between border-t pt-4 ${
                    m.highlighted ? "border-white/60" : "border-[#E2E8F0]"
                  }`}
                >
                  <span className="font-jakarta text-base font-semibold">{m.amount}</span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium font-instrument ${
                      m.highlighted ? "bg-white text-[#0F172A]" : "bg-[#F1F5F9] text-[#334155]"
                    }`}
                  >
                    En cache
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        {/* Les cartes ne sont pas cliquables : il faut définir ce qu'affiche une mission hors ligne */}

        <div className="mt-auto flex flex-col gap-3 pt-8">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-base font-medium text-[#0F172A] font-instrument"
          >
            <RefreshCw size={18} aria-hidden="true" />
            Actualiser la connexion
          </button>
        </div>
      </div>
    </main>
  );
}