import { Link } from "react-router-dom";
import { Clock, LogOut } from "lucide-react";
import { useAuth } from "../auth/AuthContext";

/** Écran affiché à un intervenant dont le profil attend la validation d'un responsable. */
export default function ProviderPending() {
  const { logout } = useAuth();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center justify-center bg-[#F8FAFC] px-6 text-center md:max-w-xl">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FFF1EC] text-[#9A4B2B]">
        <Clock size={28} aria-hidden="true" />
      </div>
      <h1 className="mt-6 font-jakarta text-2xl font-bold text-[#0F172A]">
        Compte en attente de validation
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-[#64748B] font-instrument">
        Votre inscription intervenant a bien été reçue. Un responsable examine votre
        dossier avant que vous puissiez répondre aux demandes. Vous serez prévenu
        dès que votre compte sera validé.
      </p>
      <div className="mt-8 flex w-full flex-col gap-3">
        <button
          type="button"
          onClick={() => void logout()}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-medium text-[#0F172A] font-instrument"
        >
          <LogOut size={16} aria-hidden="true" />
          Se déconnecter
        </button>
        <Link
          to="/aide"
          className="flex min-h-[48px] items-center justify-center rounded-xl px-4 text-sm font-medium text-[#9A4B2B] font-instrument"
        >
          Contacter l'aide
        </Link>
      </div>
    </main>
  );
}
