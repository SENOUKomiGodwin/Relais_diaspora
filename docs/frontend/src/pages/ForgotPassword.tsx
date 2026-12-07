import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Mail, RotateCcw } from "lucide-react";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    // Branchement à l'API à l'étape suivante : POST /api/v1/auth/forgot-password
    // Le message de confirmation est le même que le compte existe ou non (ne pas révéler les comptes)
    console.log({ email });
    setSent(true);
    setLoading(false);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-10 pt-6">
      <header className="flex items-center gap-3 pb-8">
        <Link to="/connexion" aria-label="Retour à la connexion" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-base font-medium text-[#0F172A]">Réinitialisation</h1>
      </header>

      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FFF1EC] text-[#9A4B2B]">
        <RotateCcw size={22} aria-hidden="true" />
      </div>

      <h2 className="mt-5 font-jakarta text-2xl font-semibold text-[#0F172A]">Mot de passe oublié ?</h2>

      {sent ? (
        <div role="status" className="mt-6 flex gap-3 rounded-2xl border border-[#BBF7D0] bg-[#ECFDF5] p-4">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-[#047857]" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-[#047857] font-instrument">
            Si un compte existe pour cette adresse, un lien de réinitialisation vient d'être envoyé. Pensez à vérifier vos courriers indésirables.
          </p>
        </div>
      ) : (
        <>
          <p className="mt-2 text-sm leading-relaxed text-[#64748B] font-instrument">
            Saisissez votre adresse e-mail pour recevoir un lien sécurisé et choisir un nouveau mot de passe.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
            <label className="flex flex-col gap-1 font-instrument text-sm font-medium text-[#0F172A]">
              Adresse e-mail
              <span className="flex min-h-[48px] items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4">
                <Mail size={18} className="text-[#0F172A]" aria-hidden="true" />
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="exemple@email.com"
                  required
                  className="flex-1 bg-transparent font-normal text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                />
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 min-h-[52px] rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md disabled:opacity-60"
            >
              {loading ? "Envoi…" : "Envoyer le lien"}
            </button>
          </form>
        </>
      )}

      <p className="mt-auto pt-10 text-center text-sm text-[#64748B] font-instrument">
        Vous vous en souvenez ?{" "}
        <Link to="/connexion" className="font-semibold text-[#9A4B2B]">
          Se connecter
        </Link>
      </p>
    </main>
  );
}