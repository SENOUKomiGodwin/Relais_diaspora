import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, HelpCircle, LogOut, ShieldCheck } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import {
  accountStatusLabel,
  providerKindLabel,
  roleLabel,
  validationStatusLabel,
} from "../lib/identite";
import { formatDateFr } from "../lib/demandes";

const menu = [
  // Pas encore de page dédiée à la confidentialité : renvoie vers l'aide en attendant
  { label: "Confidentialité", to: "/aide", icon: ShieldCheck },
  { label: "Aide", to: "/aide", icon: HelpCircle },
];

export default function Profile() {
  const navigate = useNavigate();
  const { logout, me, role, restricted } = useAuth();

  async function handleLogout() {
    // Révoque le jeton côté API (POST /auth/logout) puis purge la session locale
    await logout();
    navigate("/", { replace: true });
  }

  const initials = (me?.pseudo ?? "?")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-[#F8FAFC] md:max-w-3xl lg:max-w-5xl">
      <div className="flex-1 overflow-y-auto px-6 pb-28 pt-10 md:px-8 md:pb-12 lg:px-10">
        <h1 className="font-jakarta text-3xl font-semibold text-[#0F172A]">Profil</h1>

        {restricted && (
          <p role="alert" className="mt-4 rounded-xl bg-[#FFFBEB] px-4 py-3 text-sm text-[#92400E] font-instrument">
            Votre compte est restreint{me?.restricted_until ? ` jusqu'au ${formatDateFr(me.restricted_until)}` : ""}.
          </p>
        )}

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <section className="flex flex-col items-center rounded-2xl border border-[#E2E8F0] bg-white p-6">
            <div
              className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#1E40AF] bg-[#EFF6FF] font-jakarta text-xl font-semibold text-[#1E40AF]"
              aria-hidden="true"
            >
              {initials || "?"}
            </div>
            <h2 className="mt-4 font-jakarta text-xl font-semibold text-[#0F172A]">
              {me?.pseudo ?? "…"}
            </h2>
            <p className="mt-1 text-center text-sm text-[#64748B] font-instrument">
              {roleLabel(me?.role ?? role)}
            </p>
          </section>

          <div className="flex flex-col gap-6">
            <dl className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-[#64748B] font-instrument">
                  Statut du compte
                </dt>
                <dd className="mt-1 text-sm font-medium text-[#0F172A] font-instrument">
                  {accountStatusLabel(me?.status)}
                </dd>
              </div>
              {role === "intervenant" && (
                <>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-[#64748B] font-instrument">
                      Validation
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-[#0F172A] font-instrument">
                      {validationStatusLabel(me?.validation_status)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-[#64748B] font-instrument">
                      Activité
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-[#0F172A] font-instrument">
                      {providerKindLabel(me?.kind)}
                    </dd>
                  </div>
                </>
              )}
            </dl>

            <ul className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white">
              {menu.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.label}>
                    <Link
                      to={item.to}
                      className="flex min-h-[52px] items-center justify-between px-4 py-3 text-[#0F172A] font-instrument transition-colors hover:bg-[#F8FAFC]"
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
                  className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-sm font-medium text-[#B91C1C] font-instrument transition-colors hover:bg-[#FEF2F2]"
                >
                  <LogOut size={18} aria-hidden="true" />
                  Se déconnecter
                </button>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </main>
  );
}
