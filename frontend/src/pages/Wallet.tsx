import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, Lock, Wallet as WalletIcon } from "lucide-react";

type Movement = {
  id: string;
  title: string;
  detail: string;
  amount: string;
  kind: "sequestre" | "entree" | "sortie";
};

// Données de démonstration, remplacées par GET /api/v1/wallet/intervenant à l'étape suivante
// Le solde disponible ne comprend que les fonds versés, jamais les montants en séquestre
const balance = "65 000 FCFA";
const escrow = "25 000 FCFA";

const movements: Movement[] = [
  {
    id: "1",
    title: "Mission #12 · Courses",
    detail: "En séquestre · Akouvi M.",
    amount: "25 000 FCFA (en attente)",
    kind: "sequestre",
  },
  {
    id: "2",
    title: "Mission #09 · Maison",
    detail: "14 juin · Fonds versés",
    amount: "+40 000 FCFA",
    kind: "entree",
  },
  {
    id: "3",
    title: "Retrait Flooz Togo",
    detail: "10 juin · Effectué",
    amount: "-30 000 FCFA",
    kind: "sortie",
  },
];

const style = {
  sequestre: {
    bg: "bg-[#EFF6FF]",
    border: "border-[#BFDBFE]",
    icon: "bg-white text-[#1E40AF]",
    amount: "text-[#1E40AF]",
    Icon: Lock,
  },
  entree: {
    bg: "bg-white",
    border: "border-[#E2E8F0]",
    icon: "bg-[#ECFDF5] text-[#047857]",
    amount: "text-[#047857]",
    Icon: ArrowDown,
  },
  sortie: {
    bg: "bg-[#FEF2F2]",
    border: "border-[#FECACA]",
    icon: "bg-white text-[#B91C1C]",
    amount: "text-[#B91C1C]",
    Icon: ArrowUp,
  },
} as const;

export default function Wallet() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-8 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-6xl lg:px-10">
      <header className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
            Espace intervenant
          </p>
          <h1 className="mt-2 font-jakarta text-3xl font-semibold text-[#0F172A]">Mon portefeuille</h1>
        </div>
        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]">
          <WalletIcon size={18} aria-hidden="true" />
        </span>
      </header>

      <section className="mt-6 rounded-2xl bg-[#9A4B2B] p-5 text-white shadow-md">
        <div className="flex items-center justify-between">
          <p className="text-sm text-white/90 font-instrument">Solde disponible (fonds versés)</p>
          <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-[#047857] font-instrument">
            Retrait prêt
          </span>
        </div>
        <p className="mt-2 font-jakarta text-3xl font-semibold">{balance}</p>
        <div className="mt-4 flex items-center justify-between border-t border-white/40 pt-3 text-sm font-instrument">
          <span className="text-white/90">En séquestre (non disponible)</span>
          <span className="font-semibold">{escrow}</span>
        </div>
      </section>

      {/* Retrait : à brancher avec POST /api/v1/wallet/withdrawals */}
      <button
        type="button"
        className="mt-4 min-h-[52px] rounded-xl bg-[#0F172A] px-4 py-3 text-base font-medium text-white font-instrument transition duration-200 hover:opacity-90 active:scale-[0.98]"
      >
        Retirer vers Flooz / Mixx (simulé)
      </button>

      <h2 className="mt-8 font-jakarta text-lg font-semibold text-[#0F172A]">Derniers mouvements</h2>

      <ul className="mt-3 flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-4 xl:grid-cols-3">
        {movements.map((m) => {
          const s = style[m.kind];
          return (
            <li
              key={m.id}
              className={`flex items-start gap-3 rounded-2xl border p-4 ${s.bg} ${s.border}`}
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${s.icon}`}
              >
                <s.Icon size={18} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 font-jakarta text-sm font-semibold text-[#0F172A]">
                    {m.title}
                  </p>
                  <p className={`shrink-0 text-right font-jakarta text-sm font-semibold ${s.amount}`}>
                    {m.amount}
                  </p>
                </div>
                <p className="mt-0.5 break-words text-xs text-[#64748B] font-instrument">{m.detail}</p>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto pt-8 text-center text-xs text-[#64748B] font-instrument">
        <Link to="/mes-demandes" className="font-medium text-[#9A4B2B]">
          Retour aux demandes
        </Link>
      </div>
    </main>
  );
}