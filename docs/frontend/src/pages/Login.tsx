import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff } from "lucide-react";
import logo from "../assets/logo.png";
import { apiFetch, setToken, ApiError } from "../lib/api";

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string }>("/auth/login", {
        method: "POST",
        body: { email, password },
      });
      setToken(res.token);
      navigate("/accueil");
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
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white">
      <header className="relative flex items-center justify-between rounded-b-3xl bg-gradient-to-br from-[#9A4B2B] to-[#B5643F] px-6 pb-10 pt-12 text-white">
        <div>
          <p className="font-jakarta text-lg font-bold">Relais Diaspora.</p>
          <p className="mt-1 text-sm text-white/80 font-instrument">
            Vos missions, à portée de main.
          </p>
        </div>
        <img
          src={logo}
          alt="Logo Relais Diaspora"
          className="logo-animate h-24 w-24 rounded-full  object-contain"
        />
      </header>

      <form onSubmit={handleSubmit} className="flex flex-1 flex-col px-6 pt-8 pb-10">
        <h1 className="font-jakarta text-2xl font-bold leading-tight text-[#9D5336]">
          Heureux de
          <br />
          vous retrouver.
        </h1>

        <div className="mt-8 flex flex-col gap-4">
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
        </div>

        <div className="mt-4 flex items-center justify-between text-sm font-instrument">
          <label className="flex items-center gap-2 text-[#0F172A]">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 accent-[#9A4B2B]"
            />
            Rester connecté
          </label>
          <Link to="/mot-de-passe-oublie" className="font-medium text-[#9A4B2B]">
            Mot de passe oublié ?
          </Link>
        </div>

        {error && (
          <p role="alert" className="mt-4 text-sm text-[#B91C1C] font-instrument">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-8 min-h-[52px] rounded-full bg-gradient-to-r from-[#9A4B2B] to-[#B5643F] px-4 py-3 text-base font-medium text-white font-instrument shadow-md disabled:opacity-60"
        >
          {loading ? "Connexion…" : "Se connecter"}
        </button>

        <p className="mt-auto pt-10 text-center text-sm text-[#0F172A] font-instrument">
          Pas encore de compte ?{" "}
          <Link to="/inscription" className="font-semibold text-[#9A4B2B]">
            S'inscrire
          </Link>
        </p>
      </form>
    </main>
  );
}