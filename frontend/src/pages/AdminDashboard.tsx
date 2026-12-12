import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, IdCard, ShieldUser } from "lucide-react";

type Tab = "Comptes" | "Alertes" | "Litiges" | "Journal";

type Provider = {
  id: string;
  name: string;
  zone: string;
  document: string;
  status: "En attente";
};

// Données de démonstration, remplacées par GET /api/v1/backoffice/providers?status=pending à l'étape suivante
const providers: Provider[] = [
  {
    id: "p1",
    name: "Kossi Mensah",
    zone: "Lomé · Adidogomé",
    document: "Pièce d'identité (CNI)",
    status: "En attente",
  },
  {
    id: "p2",
    name: "Afiwa Koffi",
    zone: "Lomé · Bè",
    document: "Pièce d'identité (passeport)",
    status: "En attente",
  },
];

const tabs: Tab[] = ["Comptes", "Alertes", "Litiges", "Journal"];

export default function AdminDashboard() {
  const [tab, setTab] = useState<Tab>("Comptes");
  const [items, setItems] = useState(providers);

  // Branchement à l'API à l'étape suivante : POST /api/v1/backoffice/providers/{id}/validate
  // Pour l'instant la décision retire la carte côté client seulement : elle réapparaît après rechargement
  function decide(id: string, approved: boolean) {
    console.log({ id, approved });
    setItems((prev) => prev.filter((p) => p.id !== id));
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-5xl lg:px-10">
      <header className="flex items-start justify-between pb-6">
        <div className="flex items-center gap-3">
          <Link to="/accueil" aria-label="Retour" className="text-[#0F172A]">
            <ArrowLeft size={18} />
          </Link>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
              Modération & contrôle
            </p>
            <h1 className="mt-1 font-jakarta text-2xl font-semibold text-[#0F172A]">Espace responsable</h1>
          </div>
        </div>
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EFF6FF] text-[#1E40AF]">
          <ShieldUser size={20} aria-hidden="true" />
        </span>
      </header>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <p className="font-jakarta text-2xl font-semibold text-[#9A4B2B]">{items.length}</p>
          <p className="mt-1 text-xs text-[#64748B] font-instrument">Comptes en attente</p>
        </div>
        <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4">
          <p className="font-jakarta text-2xl font-semibold text-[#B91C1C]">1</p>
          <p className="mt-1 text-xs text-[#64748B] font-instrument">Alerte</p>
        </div>
        <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
          <p className="font-jakarta text-2xl font-semibold text-[#1E40AF]">1</p>
          <p className="mt-1 text-xs text-[#64748B] font-instrument">Litige</p>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Sections"
        className="mt-5 grid grid-cols-4 gap-1 rounded-xl border border-[#E2E8F0] p-1"
      >
        {tabs.map((t) => {
          const active = tab === t;
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t)}
              className={`min-h-[40px] rounded-lg px-1 text-xs font-medium font-instrument transition-colors ${
                active ? "bg-[#9A4B2B] text-white" : "bg-white text-[#0F172A]"
              }`}
            >
              {t}
            </button>
          );
        })}
      </div>

      {tab === "Comptes" ? (
        <ul className="mt-5 flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-5">
          {items.map((p) => (
            <li key={p.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
                    Validation intervenant
                  </p>
                  <p className="mt-1 font-jakarta text-base font-semibold text-[#0F172A]">{p.name}</p>
                  <p className="mt-0.5 text-xs text-[#64748B] font-instrument">{p.zone}</p>
                </div>
                <span className="rounded-full bg-[#FFF1EC] px-2 py-1 text-[10px] font-medium text-[#9A4B2B] font-instrument">
                  {p.status}
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <IdCard size={20} className="shrink-0 text-[#1E40AF]" aria-hidden="true" />
                  <p className="truncate text-xs font-medium text-[#0F172A] font-instrument">{p.document}</p>
                </div>
                {/* Aperçu du document : à brancher avec l'URL sécurisée renvoyée par l'API */}
                <button type="button" className="shrink-0 text-xs font-medium text-[#9A4B2B] font-instrument">
                  Aperçu
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => decide(p.id, false)}
                  className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white text-sm font-medium text-[#B91C1C] font-instrument"
                >
                  Refuser
                </button>
                <button
                  type="button"
                  onClick={() => decide(p.id, true)}
                  className="min-h-[44px] rounded-xl bg-[#9A4B2B] text-sm font-medium text-white font-instrument"
                >
                  Valider
                </button>
              </div>
            </li>
          ))}
          {items.length === 0 && (
            <li className="rounded-2xl border border-dashed border-[#CBD5E1] p-6 text-center text-sm text-[#64748B] font-instrument">
              Aucun compte en attente.
            </li>
          )}
        </ul>
      ) : (
        <p className="mt-8 text-center text-sm text-[#64748B] font-instrument">
          La section « {tab} » sera affichée dans la prochaine étape.
        </p>
      )}
    </main>
  );
}