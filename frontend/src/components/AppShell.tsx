import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { ClipboardList, Home, Search, User } from "lucide-react";
import logo from "../assets/logo.png";
import { useAuth } from "../auth/AuthContext";
import { formatDateFr } from "../lib/demandes";
import BottomNav from "./BottomNav";

const sidebarItems = [
  { to: "/accueil", label: "Accueil", icon: Home },
  { to: "/mes-demandes", label: "Missions", icon: ClipboardList },
  { to: "/profil", label: "Profil", icon: User },
];

const sidebarLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center justify-center gap-3 rounded-xl px-3 py-2.5 text-sm font-instrument transition-colors md:justify-center lg:justify-start ${
    isActive
      ? "bg-white font-medium text-[#9A4B2B]"
      : "text-white/80 hover:bg-white/10 hover:text-white"
  }`;

function Sidebar() {
  const { role } = useAuth();
  // « Missions » = les demandes du client ; pour l'intervenant,
  // l'équivalent est la file des demandes ouvertes.
  const items = sidebarItems.map((item) =>
    item.to === "/mes-demandes" && role === "intervenant"
      ? { ...item, to: "/demandes", label: "Demandes", icon: Search }
      : item,
  );
  return (
    <aside className="sticky top-0 hidden h-dvh w-20 shrink-0 flex-col items-center gap-1 border-r border-[#7A3A22] bg-[#9A4B2B] py-4 lg:flex lg:w-64 lg:items-stretch lg:px-4">
      <Link to="/accueil" className="mb-4 flex flex-col items-center gap-2 lg:flex-row lg:px-3">
        <img src={logo} alt="Logo Relais Diaspora" className="h-11 w-11 rounded-full object-contain" />
        <span className="hidden font-jakarta text-base font-bold text-white lg:inline">
          Relais Diaspora
        </span>
      </Link>
      <nav aria-label="Navigation principale" className="flex w-full flex-col gap-1">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} title={label} className={sidebarLinkClass}>
            <Icon size={20} aria-hidden="true" className="shrink-0" />
            <span className="hidden lg:inline">{label}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}

function FocusBar() {
  return (
    <header className="sticky top-0 z-40 hidden h-14 items-center justify-between border-b border-[#E2E8F0] bg-white px-6 lg:flex">
      <Link to="/accueil" className="flex items-center gap-3">
        <img src={logo} alt="Logo Relais Diaspora" className="h-8 w-8 rounded-full object-contain" />
        <span className="font-jakarta text-sm font-bold text-[#9A4B2B]">Relais Diaspora</span>
      </Link>
      <Link to="/accueil" className="text-sm font-medium text-[#9A4B2B] font-instrument">
        Quitter le mode focus
      </Link>
    </header>
  );
}

type AppShellProps = {
  variant?: "default" | "focus";
};

export default function AppShell({ variant = "default" }: AppShellProps) {
  const location = useLocation();
  const { restricted, me } = useAuth();

  const restrictionBanner = restricted ? (
    <div
      role="alert"
      className="border-b border-[#FDE68A] bg-[#FFFBEB] px-4 py-2 text-center text-xs font-medium text-[#92400E] font-instrument"
    >
      Compte restreint{me?.restricted_until ? ` jusqu'au ${formatDateFr(me.restricted_until)}` : ""} —
      certaines actions sont suspendues.
    </div>
  ) : null;

  if (variant === "focus") {
    return (
      <div className="flex min-h-dvh flex-col bg-white">
        <FocusBar />
        <div key={location.pathname} className="page-enter flex min-w-0 flex-1 flex-col">
          <Outlet />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh bg-white md:bg-[#F8FAFC]">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        {restrictionBanner}
        <div key={location.pathname} className="page-enter flex min-w-0 flex-1 flex-col">
          <Outlet />
        </div>
        <div className="lg:hidden">
          <BottomNav />
        </div>
      </div>
    </div>
  );
}
