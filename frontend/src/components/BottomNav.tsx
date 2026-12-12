import { NavLink } from "react-router-dom";
import { ClipboardList, Home, User } from "lucide-react";

const navItemClass = (isActive: boolean) =>
  `flex flex-col items-center gap-1 py-2 ${isActive ? "font-medium text-[#1E40AF]" : "text-[#64748B]"}`;

export default function BottomNav() {
  return (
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
  );
}
