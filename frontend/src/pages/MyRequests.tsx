import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, MapPin, ShoppingCart, Hammer, House } from "lucide-react";

type Status = "En cours" | "Terminée";
type Filter = "Toutes" | "En cours" | "Terminées";

type Request = {
  id: string;
  type: "course" | "construction" | "maison";
  title: string;
  description: string;
  location: string;
  amount: string;
  status: Status;
};

// Données de démonstration, remplacées par GET /api/v1/requests à l'étape suivante
const requests: Request[] = [
  {
    id: "1",
    type: "course",
    title: "Course · Courses pour la famille",
    description: "Riz, huile et légumes frais · Kossi Mensah",
    location: "Lomé · Adidogomé",
    amount: "25 000 FCFA",
    status: "En cours",
  },
  {
    id: "2",
    type: "construction",
    title: "Construction · Villa familiale",
    description: "Étape 2/3 : Élévation des murs (65 %)",
    location: "Lomé · Agoè-Nyivé",
    amount: "1 000 000 FCFA",
    status: "En cours",
  },
  {
    id: "3",
    type: "maison",
    title: "Maison · Entretien familial",
    description: "Nettoyage complet et jardin · Reçu validé",
    location: "Lomé · Bè",
    amount: "40 000 FCFA",
    status: "Terminée",
  },
];

const icons = { course: ShoppingCart, construction: Hammer, maison: House };

const filters: Filter[] = ["Toutes", "En cours", "Terminées"];

// Un chantier s'ouvre sur son suivi (ECR-15), les autres sur le détail de la mission (ECR-09)
function routeFor(r: Request) {
  return r.type === "construction" ? `/chantiers/${r.id}` : `/missions/${r.id}`;
}

function matchesFilter(r: Request, filter: Filter) {
  if (filter === "Toutes") return true;
  if (filter === "En cours") return r.status === "En cours";
  return r.status === "Terminée";
}

export default function MyRequests() {
  const [filter, setFilter] = useState<Filter>("Toutes");
  const visible = requests.filter((r) => matchesFilter(r, filter));

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white md:max-w-3xl lg:max-w-5xl">
      <div className="flex-1 overflow-y-auto px-6 pb-28 pt-10 md:px-8 md:pb-12 lg:px-10">
        <header className="flex items-start justify-between">
          <div>
            <p className="font-jakarta text-xs font-semibold uppercase tracking-wide text-[#1E40AF]">
              Relais Diaspora
            </p>
            <h1 className="mt-1 font-jakarta text-3xl font-semibold text-[#0F172A]">Mes demandes</h1>
          </div>
          <Link
            to="/nouvelle-mission"
            className="flex min-h-[40px] items-center gap-1 rounded-full bg-[#9A4B2B] px-4 py-2 text-sm font-medium text-white font-instrument"
          >
            <Plus size={14} aria-hidden="true" />
            Nouvelle
          </Link>
        </header>

        <div className="mt-6 flex gap-2" role="tablist" aria-label="Filtrer les demandes">
          {filters.map((f) => {
            const count = requests.filter((r) => matchesFilter(r, f)).length;
            const active = filter === f;
            return (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f)}
                className={`min-h-[40px] rounded-full border px-4 text-sm font-medium font-instrument transition-colors ${
                  active
                    ? "border-[#9A4B2B] bg-[#9A4B2B] text-white"
                    : "border-[#9A4B2B] bg-white text-[#9A4B2B]"
                }`}
              >
                {f === "Toutes" ? `Toutes (${count})` : `${f} (${count})`}
              </button>
            );
          })}
        </div>

        <ul className="mt-6 flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-5 xl:grid-cols-3">
          {visible.map((r) => {
            const Icon = icons[r.type];
            const isActive = r.status === "En cours";
            return (
              <li key={r.id}>
                <Link
                  to={routeFor(r)}
                  className={`block rounded-2xl p-5 shadow-md ${
                    isActive ? "bg-[#9A4B2B] text-white" : "border border-[#E2E8F0] bg-white text-[#0F172A]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon size={18} aria-hidden="true" />
                    <h2 className="font-jakarta text-base font-semibold">{r.title}</h2>
                  </div>
                  <p className={`mt-2 text-sm font-instrument ${isActive ? "text-white/90" : "text-[#64748B]"}`}>
                    {r.description}
                  </p>
                  <p
                    className={`mt-2 flex items-center gap-1 text-xs font-instrument ${
                      isActive ? "text-white/90" : "text-[#64748B]"
                    }`}
                  >
                    <MapPin size={14} aria-hidden="true" />
                    {r.location}
                  </p>
                  <div
                    className={`mt-4 flex items-center justify-between border-t pt-4 ${
                      isActive ? "border-white/60" : "border-[#E2E8F0]"
                    }`}
                  >
                    <span className="font-jakarta text-base font-semibold">{r.amount}</span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium font-instrument ${
                        isActive ? "bg-white text-[#047857]" : "bg-[#F1F5F9] text-[#334155]"
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}