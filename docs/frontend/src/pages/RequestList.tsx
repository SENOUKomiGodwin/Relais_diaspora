import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { ClipboardList, Home, House, Search, ShoppingCart, MapPin, User } from "lucide-react";

type Filter = "Toutes" | "Moins chères";

type Request = {
  id: string;
  type: "course" | "maison";
  title: string;
  description: string;
  location: string;
  amount: number;
  deadline: string;
};

// Données de démonstration, remplacées par GET /api/v1/requests à l'étape suivante
const requests: Request[] = [
  {
    id: "1",
    type: "course",
    title: "Courses pour la famille",
    description: "Acheter des produits alimentaires et les livrer à domicile.",
    location: "Lomé · Adidogomé",
    amount: 25000,
    deadline: "Sous 24 h",
  },
  {
    id: "2",
    type: "maison",
    title: "Entretien de maison",
    description: "Nettoyer la cour et les pièces de la maison familiale.",
    location: "Lomé · Bè",
    amount: 40000,
    deadline: "Sous 3 jours",
  },
];

const icons = { course: ShoppingCart, maison: House };

// « Proches » est retiré : il faudrait une distance renvoyée par l'API pour le trier
const filters: Filter[] = ["Toutes", "Moins chères"];

const navItemClass = (isActive: boolean) =>
  `flex flex-col items-center gap-1 py-2 ${isActive ? "font-medium text-[#1E40AF]" : "text-[#64748B]"}`;

function formatFcfa(value: number) {
  return `${value.toLocaleString("fr-FR").replace(/\s/g, " ")} FCFA`;
}

export default function RequestList() {
  const [filter, setFilter] = useState<Filter>("Toutes");
  const [query, setQuery] = useState("");

  // Copie avant tri pour ne pas modifier le tableau d'origine
  const visible = requests
    .filter((r) => r.title.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (filter === "Moins chères" ? a.amount - b.amount : 0));

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white">
      <div className="flex-1 overflow-y-auto px-6 pb-28 pt-10">
        <p className="font-jakarta text-xs font-semibold uppercase tracking-wide text-[#1E40AF]">
          Espace intervenant
        </p>
        <h1 className="mt-2 font-jakarta text-3xl font-semibold text-[#0F172A]">
          Demandes disponibles
        </h1>

        <label className="mt-6 flex min-h-[48px] items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4">
          <Search size={18} className="text-[#0F172A]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une mission"
            className="flex-1 bg-transparent font-instrument text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
          />
        </label>

        <div className="mt-4 flex gap-2" role="tablist" aria-label="Trier les demandes">
          {filters.map((f) => {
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
                {f}
              </button>
            );
          })}
        </div>

        <p className="mt-4 text-sm text-[#64748B] font-instrument">
          {visible.length} missions à découvrir
        </p>

        <ul className="mt-3 flex flex-col gap-4">
          {visible.map((r) => {
            const Icon = icons[r.type];
            return (
              <li key={r.id} className="rounded-2xl bg-[#9A4B2B] p-5 text-white shadow-md">
                <div className="flex items-center gap-2">
                  <Icon size={18} aria-hidden="true" />
                  <h2 className="font-jakarta text-base font-semibold">{r.title}</h2>
                </div>
                <p className="mt-2 text-sm text-white/90 font-instrument">{r.description}</p>
                <p className="mt-2 flex items-center gap-1 text-xs text-white/90 font-instrument">
                  <MapPin size={14} aria-hidden="true" />
                  {r.location}
                </p>
                <p className="mt-3 text-right text-xs text-white/90 font-instrument">{r.deadline}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="font-jakarta text-base font-semibold">{formatFcfa(r.amount)}</span>
                  <Link
                    to={`/demande/${r.id}`}
                    className="flex min-h-[40px] items-center rounded-xl bg-[#0F172A] px-5 py-2 text-sm font-medium text-white font-instrument"
                  >
                    Voir détail
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <nav
        aria-label="Navigation principale"
        className="sticky bottom-0 grid grid-cols-3 border-t border-[#E2E8F0] bg-white pb-[env(safe-area-inset-bottom)] pt-2 font-instrument text-xs"
      >
        <NavLink to="/demandes" className={({ isActive }) => navItemClass(isActive)}>
          <Home size={20} aria-hidden="true" />
          Accueil
        </NavLink>
        <NavLink to="/mes-demandes" className={({ isActive }) => navItemClass(isActive)}>
          <ClipboardList size={20} aria-hidden="true" />
          Missions
        </NavLink>
        <NavLink to="/profil" className={({ isActive }) => navItemClass(isActive)}>
          <User size={20} aria-hidden="true" />
          Profil
        </NavLink>
      </nav>
    </main>
  );
}