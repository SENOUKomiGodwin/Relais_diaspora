import { Link } from "react-router-dom";
import logo from "../assets/logo.png";

export default function Welcome() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col justify-between bg-[#9A4B2B] px-6 pb-10 pt-16">
      <div className="flex justify-center">
        <img src={logo} alt="Logo Relais Diaspora" className="logo-animate h-48 w-48 object-contain" />
      </div>

      <h1 className="font-jakarta text-2xl font-semibold leading-snug text-white">
        Confiez une mission au pays en toute confiance.
      </h1>

      <nav className="flex flex-col gap-4" aria-label="Premiers pas">
        <Link
          to="/connexion"
          className="flex min-h-[44px] items-center justify-center rounded-xl bg-white px-4 py-3 text-base font-medium text-[#9A4B2B] font-instrument shadow-md"
        >
          Se connecter
        </Link>
        <Link
          to="/inscription"
          className="flex min-h-[44px] items-center justify-center rounded-xl border-2 border-white bg-transparent px-4 py-3 text-base font-medium text-white font-instrument"
        >
          Créer un compte
        </Link>
      </nav>
    </main>
  );
}