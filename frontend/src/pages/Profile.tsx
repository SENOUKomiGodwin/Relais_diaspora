import { Link, NavLink, useNavigate } from "react-router-dom";
import { ChevronRight, ClipboardList, CreditCard, Home, HelpCircle, LogOut, ShieldCheck, Star, User } from "lucide-react";
import { clearToken } from "../lib/api";

// Données de démonstration, remplacées par GET /api/v1/profile à l'étape suivante
const profile = {
  name: "Akouvi Mensah",
  role: "Client",
  since: "mars 2024",
  rating: "4,9",
  reviews: 14,
  initials: "AM",
};

const menu = [
  { label: "Mes missions", to: "/mes-demandes", icon: ClipboardList },
  { label: "Moyens de paiement", to: "/moyen-de-paiement", icon: CreditCard },
  // Pas encore de page dédiée à la confidentialité : renvoie vers l'aide en attendant
  { label: "Confidentialité", to: "/aide", icon: ShieldCheck },
  { label: "Aide", to: "/aide", icon: HelpCircle },
];

const navItemClass = (isActive: boolean) =>
  `flex flex-col items-center gap-1 py-2 ${isActive ? "font-medium text-[#1E40AF]" : "text-[#64748B]"}`;

export default function Profile() {
  const navigate = useNavigate();

  function handleLogout() {
    // Supprime le jeton de session, puis renvoie vers l'accueil public
    // À compléter avec l'appel de révocation côté API (POST /auth/logout) quand B l'aura prévu
    clearToken();
    navigate("/", { replace: true });
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-[#F8FAFC]">
      <div className="flex-1 overflow-y-auto px-6 pb-28 pt-10">
        <h1 className="font-jakarta text-3xl font-semibold text-[#0F172A]">Profil</h1>

        <section className="mt-6 flex flex-col items-center rounded-2xl border border-[#E2E8F0] bg-white p-6">
          <div
            className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#1E40AF] bg-[#EFF6FF] font-jakarta text-xl font-semibold text-[#1E40AF]"
            aria-hidden="true"
          >
            {profile.initials}
          </div>
          <h2 className="mt-4 font-jakarta text-xl font-semibold text-[#0F172A]">{profile.name}</h2>
          <p className="mt-1 text-sm text-[#64748B] font-instrument">
            {profile.role} · Membre depuis {profile.since}
          </p>
          <span className="mt-3 flex items-center gap-1 rounded-full bg-[#F1F5F9] px-3 py-1 text-sm text-[#0F172A] font-instrument">
            <Star size={14} className="fill-[#F97316] text-[#F97316]" aria-hidden="true" />
            {profile.rating} ({profile.reviews} avis)
          </span>
        </section>

        <ul className="mt-6 divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white">
          {menu.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.label}>
                <Link
                  to={item.to}
                  className="flex min-h-[52px] items-center justify-between px-4 py-3 text-[#0F172A] font-instrument"
                >
                  <span className="flex items-center gap-3 text-sm font-medium">
                    <Icon size={18} className="text-[#1E40AF]" aria-hidden="true" />
                    {item.label}
                  </span>
                  <ChevronRight size={18} className="text-[#64748B]" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={handleLogout}
              className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-sm font-medium text-[#B91C1C] font-instrument"
            >
              <LogOut size={18} aria-hidden="true" />
              Se déconnecter
            </button>
          </li>
        </ul>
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