import { Link, NavLink } from "react-router-dom";
import { Home, ClipboardList, User, ShoppingCart, MapPin, House, Plus, Wallet } from "lucide-react";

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

const navItemClass = (isActive: boolean) =>
  `flex flex-col items-center gap-1 py-2 ${isActive ? "text-[#1E40AF] font-medium" : "text-[#9A4B2B]"}`;

export default function ClientHome() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white">
      <div className="flex-1 overflow-y-auto px-6 pb-28 pt-10">
        <p className="font-jakarta text-xs font-semibold uppercase tracking-wide text-[#1E40AF]">
          Relais Diaspora
        </p>
        <h1 className="mt-2 font-jakarta text-3xl font-semibold text-[#0F172A]">
          Bonjour Akouvi !
        </h1>
        <p className="mt-1 text-sm text-[#64748B] font-instrument">
          Gardez un œil sur vos projets au pays.
        </p>

        <div className="mt-8 flex items-center justify-between">
          <h2 className="font-jakarta text-xl font-semibold text-[#0F172A]">Mes missions</h2>
          <span className="text-xs text-[#64748B] font-instrument">{missions.length} missions</span>
        </div>

        <ul className="mt-4 flex flex-col gap-4">
          {missions.map((m) => {
            const Icon = icons[m.type];
            return (
              <li key={m.id}>
                <Link
                  to={`/missions/${m.id}`}
                  className="block rounded-2xl bg-[#9A4B2B] p-5 text-white shadow-md"
                >
                  <div className="flex items-center gap-2">
                    <Icon size={18} aria-hidden="true" />
                    <h3 className="font-jakarta text-base font-semibold">{m.title}</h3>
                  </div>
                  <p className="mt-2 text-sm text-white/90 font-instrument">{m.description}</p>
                  <p className="mt-2 flex items-center gap-1 text-xs text-white/90 font-instrument">
                    <MapPin size={14} aria-hidden="true" />
                    {m.location}
                  </p>
                  <div className="mt-4 flex items-center justify-between border-t border-white/60 pt-4">
                    <span className="font-jakarta text-base font-semibold">{m.amount}</span>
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
            className="flex min-h-[48px] items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-5 py-3 text-sm font-medium text-[#0F172A] font-instrument"
          >
            <Wallet size={16} aria-hidden="true" />
            Portefeuille
          </Link>
          <Link
            to="/nouvelle-mission"
            className="flex min-h-[48px] items-center gap-2 rounded-full bg-[#9A4B2B] px-6 py-3 text-sm font-medium text-white shadow-md font-instrument"
          >
            <Plus size={16} aria-hidden="true" />
            Nouvelle mission
          </Link>
        </div>
      </div>

      <nav
        aria-label="Navigation principale"
        className="sticky bottom-0 grid grid-cols-3 border-t border-[#E2E8F0] bg-white pb-[env(safe-area-inset-bottom)] pt-2 font-instrument text-xs"
      >
        <NavLink to="/accueil" className={({ isActive }) => navItemClass(isActive)}>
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