import { useState } from "react";
import { Link, NavLink, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ClipboardList, Home, Lock, User } from "lucide-react";

// Données de démonstration, remplacées par GET /api/v1/missions/{id} à l'étape suivante
const mission = {
  reference: "MISSION #12",
  title: "Courses pour la famille",
  provider: "Kossi Mensah",
  amount: 25000,
};

function formatFcfa(value: number) {
  return `${value.toLocaleString("fr-FR").replace(/\s/g, " ")} FCFA`;
}

const navItemClass = "flex flex-col items-center gap-1 py-2 text-[#9A4B2B]";

export default function Payment() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [paying, setPaying] = useState(false);

  function handlePay() {
    // Branchement à l'API à l'étape suivante : POST /api/v1/payments avec un en-tête Idempotency-Key
    // Puis le webhook du simulateur fait passer le paiement à « Séquestré »
    // Pour l'instant la page ne fait que rediriger : le statut n'est pas encore affiché
    setPaying(true);
    console.log({ missionId: id, amount: mission.amount });
    navigate(`/missions/${id}`);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white">
      <div className="flex flex-1 flex-col px-6 pb-8 pt-6">
        <header className="flex items-center gap-3 pb-8">
          <Link to={`/missions/${id}`} aria-label="Retour" className="text-[#0F172A]">
            <ArrowLeft size={18} />
          </Link>
          <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Paiement</h1>
        </header>

        <h2 className="font-jakarta text-3xl font-semibold leading-tight text-[#0F172A]">
          Réglez en toute
          <br />
          confiance.
        </h2>

        <section className="mt-8 rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
            {mission.reference}
          </p>
          <p className="mt-1 font-jakarta text-base font-semibold text-[#0F172A]">{mission.title}</p>
          <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-sm font-instrument">
            <span className="text-[#64748B]">Prestataire</span>
            <span className="font-medium text-[#0F172A]">{mission.provider}</span>
          </div>
        </section>

        <div className="mt-8 text-center">
          <p className="text-xs uppercase tracking-wide text-[#64748B] font-instrument">Montant à payer</p>
          <p className="mt-2 font-jakarta text-4xl font-semibold text-[#1E40AF]">
            {formatFcfa(mission.amount)}
          </p>
        </div>

        <div className="mt-8 flex gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
          <Lock size={20} className="mt-0.5 shrink-0 text-[#1E40AF]" aria-hidden="true" />
          <div>
            <p className="font-jakarta text-sm font-semibold text-[#1E40AF]">
              Fonds séquestrés — Versé à la livraison
            </p>
            <p className="mt-1 text-xs text-[#64748B] font-instrument">
              Votre argent reste protégé jusque-là.
            </p>
          </div>
        </div>

        <div className="mt-auto flex flex-col items-center gap-4 pt-8">
          <button
            type="button"
            onClick={handlePay}
            disabled={paying}
            className="min-h-[52px] w-full rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md disabled:opacity-60"
          >
            Payer {formatFcfa(mission.amount)}
          </button>
          <Link
            to={`/missions/${id}/report-problem`}
            className="min-h-[44px] text-sm font-medium text-[#1E40AF] font-instrument"
          >
            Signaler un problème
          </Link>
          <p className="text-[10px] text-[#64748B] font-instrument">
            (simulé : aucun argent réel n'est débité)
          </p>
        </div>
      </div>

      <nav
        aria-label="Navigation principale"
        className="sticky bottom-0 grid grid-cols-3 border-t border-[#E2E8F0] bg-white pb-[env(safe-area-inset-bottom)] pt-2 font-instrument text-xs"
      >
        <NavLink to="/accueil" className={navItemClass}>
          <Home size={20} aria-hidden="true" />
          Accueil
        </NavLink>
        <NavLink to="/mes-demandes" className={navItemClass}>
          <ClipboardList size={20} aria-hidden="true" />
          Missions
        </NavLink>
        <NavLink to="/profil" className={navItemClass}>
          <User size={20} aria-hidden="true" />
          Profil
        </NavLink>
      </nav>
    </main>
  );
}