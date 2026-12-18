import { NavLink } from "react-router-dom";
import { ClipboardList, Home, Search, User } from "lucide-react";
import { useAuth } from "../auth/AuthContext";

const navItemClass = (isActive: boolean) =>
  `flex flex-col items-center gap-1 py-2 ${isActive ? "font-medium text-[#1E40AF]" : "text-[#64748B]"}`;

export default function BottomNav() {
  const { role } = useAuth();
  // Client : « Missions » = ses demandes ; intervenant : la file ouverte.
  const middle =
    role === "intervenant"
      ? { to: "/demandes", label: "Demandes", icon: Search }
      : { to: "/mes-demandes", label: "Missions", icon: ClipboardList };
  const MiddleIcon = middle.icon;

  return (
    <nav
      aria-label="Navigation principale"
      className="sticky bottom-0 grid grid-cols-3 border-t border-[#E2E8F0] bg-white pb-[env(safe-area-inset-bottom)] pt-2 font-instrument text-xs"
    >
      <NavLink to="/accueil" className={({ isActive }) => navItemClass(isActive)}>
        <Home size={20} aria-hidden="true" />
        Accueil
      </NavLink>
      <NavLink to={middle.to} className={({ isActive }) => navItemClass(isActive)}>
        <MiddleIcon size={20} aria-hidden="true" />
        {middle.label}
      </NavLink>
      <NavLink to="/profil" className={({ isActive }) => navItemClass(isActive)}>
        <User size={20} aria-hidden="true" />
        Profil
      </NavLink>
    </nav>
  );
}
