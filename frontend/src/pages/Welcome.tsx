import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import logo from "../assets/logo.png";
import { api, ApiError } from "../api/client";

export default function Welcome() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      // Étape 1 : l'API émet un OTP, le jeton arrive à l'étape 2.
      const res = await api.post("/auth/login", {
        body: { email, password },
      });
      if ("otp_sent" in res.data && res.data.otp_sent) {
        navigate("/verification", {
          state: { email, password, mode: "login", expiresIn: res.data.expires_in },
        });
      } else {
        setError("Réponse inattendue du serveur. Réessayez.");
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError("E-mail ou mot de passe incorrect.");
      } else {
        setError("Connexion impossible. Réessayez plus tard.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col justify-between bg-[#9A4B2B] px-6 pb-10 pt-16 md:max-w-none md:bg-[#9A4B2B] md:px-8 md:pb-0 lg:grid lg:min-h-dvh lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:grid-rows-[1fr_auto] lg:gap-0 lg:bg-white lg:p-0">
      <div className="flex justify-center lg:col-start-1 lg:row-start-1 lg:flex-col lg:items-center lg:justify-center lg:bg-[#9A4B2B]">
        <img
          src={logo}
          alt="Logo Relais Diaspora"
          className="logo-animate h-48 w-48 object-contain md:h-56 md:w-56 lg:h-64 lg:w-64"
        />
      </div>

      <h1 className="font-jakarta text-2xl font-semibold leading-snug text-white md:text-3xl lg:col-start-1 lg:row-start-2 lg:bg-[#9A4B2B] lg:px-16 lg:pb-16 lg:pt-8 lg:text-5xl lg:leading-tight">
        Confiez une mission au pays en toute confiance.
      </h1>

      <div className="flex flex-col gap-4 md:-mx-8 md:bg-white md:px-8 md:pb-16 md:pt-12 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:m-0 lg:self-center lg:bg-transparent lg:px-12 lg:py-0">
        {/* Formulaire de connexion : Desktop uniquement */}
        <form
          onSubmit={handleSubmit}
          className="hidden w-full max-w-md flex-col gap-4 self-center lg:mx-auto lg:flex"
        >
          <h2 className="font-jakarta text-2xl font-bold leading-tight text-[#9D5336]">
            Heureux de
            <br />
            vous retrouver.
          </h2>

          <label className="flex min-h-[48px] items-center gap-3 rounded-full border border-[#9A4B2B] bg-[#FFF1EC] px-4 font-instrument">
            <Mail size={18} className="text-[#0F172A]" aria-hidden="true" />
            <input
              type="email"
              autoComplete="email"
              placeholder="exemple@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="flex-1 bg-transparent text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
            />
          </label>

          <label className="flex min-h-[48px] items-center gap-3 rounded-full bg-[#FFF1EC] px-4 font-instrument">
            <Lock size={18} className="text-[#0F172A]" aria-hidden="true" />
            <input
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Saisissez votre mot de passe"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="flex-1 bg-transparent text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              className="text-[#0F172A]"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </label>

          <div className="flex items-center justify-end text-sm font-instrument">
            <Link to="/mot-de-passe-oublie" className="font-medium text-[#9A4B2B]">
              Mot de passe oublié ?
            </Link>
          </div>

          {error && (
            <p role="alert" className="text-sm text-[#B91C1C] font-instrument">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[52px] items-center justify-center rounded-2xl bg-gradient-to-r from-[#9A4B2B] to-[#B5643F] px-4 py-3 text-base font-medium text-white font-instrument shadow-md transition hover:opacity-90 active:scale-[0.98] disabled:opacity-60"
          >
            {loading ? "Connexion…" : "Se connecter"}
          </button>

          <Link
            to="/inscription"
            className="flex min-h-[52px] items-center justify-center rounded-2xl border-2 border-[#9A4B2B] bg-transparent px-4 py-3 text-base font-medium text-[#9A4B2B] font-instrument transition hover:bg-[#FFF1EC] active:scale-[0.98]"
          >
            Créer un compte
          </Link>
        </form>

        {/* Boutons d'action : Mobile et tablette */}
        <nav className="flex flex-col gap-4 lg:hidden" aria-label="Premiers pas">
          <Link
            to="/connexion"
            state={{ authMode: "login" }}
            className="flex min-h-[44px] items-center justify-center rounded-2xl bg-white px-4 py-3 text-base font-medium text-[#9A4B2B] font-instrument shadow-md transition hover:opacity-90 active:scale-[0.98] md:mx-auto md:w-full md:max-w-md"
          >
            Se connecter
          </Link>
          <Link
            to="/inscription"
            className="flex min-h-[44px] items-center justify-center rounded-2xl border-2 border-white bg-transparent px-4 py-3 text-base font-medium text-white font-instrument transition hover:bg-white/10 active:scale-[0.98] md:mx-auto md:w-full md:max-w-md md:border-[#9A4B2B] md:text-[#9A4B2B] md:hover:bg-[#FFF1EC]"
          >
            Créer un compte
          </Link>
        </nav>
      </div>
    </main>
  );
}
