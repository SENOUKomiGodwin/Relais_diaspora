import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";

/** Page 403 : le compte connecté n'a pas le rôle requis pour cette section. */
export default function Forbidden() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center justify-center bg-[#F8FAFC] px-6 text-center md:max-w-xl">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FEF2F2] text-[#B91C1C]">
        <ShieldAlert size={28} aria-hidden="true" />
      </div>
      <h1 className="mt-6 font-jakarta text-2xl font-bold text-[#0F172A]">Accès refusé</h1>
      <p className="mt-3 text-sm leading-relaxed text-[#64748B] font-instrument">
        Votre compte ne dispose pas des droits nécessaires pour ouvrir cette page.
      </p>
      <Link
        to="/accueil"
        className="mt-8 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#9A4B2B] to-[#B5643F] px-4 text-sm font-medium text-white font-instrument"
      >
        Retour à l'accueil
      </Link>
    </main>
  );
}
