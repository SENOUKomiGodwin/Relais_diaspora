import { Link } from "react-router-dom";
import { ShoppingCart, MapPin, House, Plus, Wallet } from "lucide-react";

type Mission = {
  id: string;
  type: "course" | "maison";
  title: string;
  description: string;
  location: string;
  amount: string;
  status: "En cours" | "Terminée";
};

// Données de démonstration, remplacées par GET /api/v1/missions à l'étape suivante
const missions: Mission[] = [
  {
    id: "1",
    type: "course",
    title: "Course",
    description: "Courses alimentaires pour la famille",
    location: "Lomé · Adidogomé",
    amount: "25 000 FCFA",
    status: "En cours",
  },
  {
    id: "2",
    type: "maison",
    title: "Maison",
    description: "Entretien de la maison familiale",
    location: "Lomé · Bè",
    amount: "40 000 FCFA",
    status: "Terminée",
  },
];

const icons = { course: ShoppingCart, maison: House };

export default function ClientHome() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white md:max-w-3xl lg:max-w-6xl">
      <div className="flex-1 overflow-y-auto px-6 pb-28 pt-10 md:px-8 md:pb-12 lg:px-10">
        <p className="font-jakarta text-xs font-semibold uppercase tracking-wide text-[#1E40AF]">
          Relais Diaspora
        </p>
        <h1 className="mt-2 font-jakarta text-3xl font-semibold text-[#0F172A] md:text-4xl">
          Bonjour Akouvi !
        </h1>
        <p className="mt-1 text-sm text-[#64748B] font-instrument">Gardez un œil sur vos projets au pays.</p>

        <div className="mt-8 flex items-center justify-between">
          <h2 className="font-jakarta text-xl font-semibold text-[#0F172A]">Mes missions</h2>
          <span className="text-xs text-[#64748B] font-instrument">{missions.length} missions</span>
        </div>

        <ul className="mt-4 flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-5 xl:grid-cols-3">
          {missions.map((m) => {
            const Icon = icons[m.type];
            return (
              <li key={m.id}>
                <Link
                  to={`/missions/${m.id}`}
                  className="block rounded-2xl bg-[#9A4B2B] p-5 text-white shadow-md transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <h3 className="font-jakarta text-base font-semibold">{m.title}</h3>
                  </div>
                  <p className="mt-3 text-sm text-white/90 font-instrument">{m.description}</p>
                  <p className="mt-2 flex items-center gap-1 text-xs text-white/90 font-instrument">
                    <MapPin size={14} aria-hidden="true" />
                    {m.location}
                  </p>
                  <div className="mt-4 flex items-center justify-between border-t border-white/60 pt-4">
                    <span className="font-jakarta text-lg font-semibold">{m.amount}</span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium font-instrument ${
                        m.status === "En cours" ? "bg-white text-[#047857]" : "bg-white text-[#334155]"
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/portefeuille"
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-5 py-3 text-sm font-medium text-[#0F172A] font-instrument transition hover:border-[#9A4B2B] hover:text-[#9A4B2B] sm:flex-none"
          >
            <Wallet size={16} aria-hidden="true" />
            Portefeuille
          </Link>
          <Link
            to="/nouvelle-mission"
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#9A4B2B] px-6 py-3 text-sm font-medium text-white shadow-md font-instrument transition hover:opacity-90 active:scale-[0.98] sm:flex-none"
          >
            <Plus size={16} aria-hidden="true" />
            Nouvelle mission
          </Link>
        </div>
      </div>
    </main>
  );
}