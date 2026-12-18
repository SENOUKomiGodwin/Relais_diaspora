import { Link, Navigate } from "react-router-dom";
import { Clock, LogOut, RefreshCw, ShieldX } from "lucide-react";
import { useAuth } from "../auth/AuthContext";

/** Écran affiché à un intervenant dont le profil n'est pas validé
 *  (`validation_status` lu dans GET /me : en_attente ou refuse). */
export default function ProviderPending() {
  const { logout, providerStatus, refreshMe, role } = useAuth();
  const refused = providerStatus === "refuse";

  // Compte validé entre-temps (Actualiser) → accueil ; non-intervenant → 403.
  if (role === "intervenant" && providerStatus === "valide") {
    return <Navigate to="/accueil" replace />;
  }
  if (role !== null && role !== "intervenant") {
    return <Navigate to="/403" replace />;
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center justify-center bg-[#F8FAFC] px-6 text-center md:max-w-xl">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FFF1EC] text-[#9A4B2B]">
        {refused ? (
          <ShieldX size={28} aria-hidden="true" />
        ) : (
          <Clock size={28} aria-hidden="true" />
        )}
      </div>
      <h1 className="mt-6 font-jakarta text-2xl font-bold text-[#0F172A]">
        {refused ? "Compte non validé" : "Compte en attente de validation"}
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-[#64748B] font-instrument">
        {refused
          ? "Votre inscription intervenant a été examinée et n'a pas été retenue. Contactez l'aide si vous pensez qu'il s'agit d'une erreur."
          : "Votre inscription intervenant a bien été reçue. Un responsable examine votre dossier avant que vous puissiez répondre aux demandes. Vous serez prévenu dès que votre compte sera validé."}
      </p>
      <div className="mt-8 flex w-full flex-col gap-3">
        <button
          type="button"
          onClick={() => void refreshMe()}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-medium text-[#0F172A] font-instrument"
        >
          <RefreshCw size={16} aria-hidden="true" />
          Actualiser mon statut
        </button>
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
