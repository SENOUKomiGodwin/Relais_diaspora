import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, CreditCard, Lock, Plus, Smartphone, Wallet } from "lucide-react";

type Method = {
  id: string;
  kind: "card" | "phone" | "wallet";
  label: string;
  detail: string;
  primary?: boolean;
};

// Données fictives et masquées, marquées « Simulé » (cahier : aucun argent réel)
const methods: Method[] = [
  { id: "visa", kind: "card", label: "Carte Visa (simulée)", detail: "Se terminant par 4821 · Simulé", primary: true },
  { id: "flooz", kind: "phone", label: "Flooz (simulé)", detail: "Numéro masqué · Simulé" },
  { id: "mixx", kind: "wallet", label: "Mixx by Yas (simulé)", detail: "Numéro masqué · Simulé" },
];

const icons = { card: CreditCard, phone: Smartphone, wallet: Wallet };

export default function PaymentMethods() {
  const [selected, setSelected] = useState("visa");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-5xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to="/profil" aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-xl font-semibold text-[#0F172A]">Moyens de paiement</h1>
      </header>

      <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">Enregistrés</p>

      <ul className="mt-3 flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-4 xl:grid-cols-3">
        {methods.map((m) => {
          const Icon = icons[m.kind];
          const active = selected === m.id;
          return (
            <li key={m.id}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(m.id)}
                className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition-colors ${
                  active ? "border-2 border-[#9A4B2B] bg-white" : "border-[#E2E8F0] bg-white"
                }`}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#1E40AF]">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="flex-1">
                  <span className="flex items-center gap-2">
                    <span className="font-jakarta text-sm font-semibold text-[#0F172A]">{m.label}</span>
                    {m.primary && (
                      <span className="rounded-full bg-[#FFF1EC] px-2 py-0.5 text-[10px] font-medium text-[#9A4B2B] font-instrument">
                        Principal
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block text-xs text-[#64748B] font-instrument">{m.detail}</span>
                </span>
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                    active ? "border-[#9A4B2B] bg-[#9A4B2B] text-white" : "border-[#CBD5E1] bg-white"
                  }`}
                  aria-hidden="true"
                >
                  {active && <Check size={14} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-5 flex gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
        <Lock size={20} className="mt-0.5 shrink-0 text-[#1E40AF]" aria-hidden="true" />
        <p className="text-xs leading-relaxed text-[#1E40AF] font-instrument">
          Vos paiements transitent par notre compte séquestre sécurisé. Aucun débit n'est versé avant votre validation.
        </p>
      </div>

      <div className="mt-auto pt-8">
        {/* Ajout d'un moyen de paiement : pas encore de route dédiée, à définir */}
        <button
          type="button"
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md"
        >
          <Plus size={18} aria-hidden="true" />
          Ajouter un moyen de paiement
        </button>
      </div>
    </main>
  );
}