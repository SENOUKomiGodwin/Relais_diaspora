import { Link } from "react-router-dom";
import { WifiOff } from "lucide-react";

/**
 * Page plein écran affichée pour TOUTE navigation sans réseau, sauf
 * `/mission-offline/*` (la seule page conçue pour le hors connexion,
 * lecture seule). Aucune action d'écriture n'y est possible : les
 * formulaires, le chat, le paiement et les appels sont injoignables.
 */
export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center justify-center bg-[#F8FAFC] px-6 text-center">
      <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#E2E8F0] text-[#334155]">
        <WifiOff size={36} aria-hidden="true" />
      </span>
      <h1 className="mt-6 font-jakarta text-2xl font-semibold text-[#0F172A]">
        Vous êtes hors connexion
      </h1>
      <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#64748B] font-instrument">
        Les missions enregistrées restent consultables en lecture seule.
        Les actions (offre, message, paiement, appel) reprendront dès que
        la connexion sera rétablie.
      </p>
      <Link
        to="/mission-offline"
        className="mt-8 flex min-h-[48px] items-center justify-center rounded-xl bg-[#0F172A] px-6 text-sm font-medium text-white font-instrument"
      >
        Voir les missions enregistrées
      </Link>
    </main>
  );
}
