import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input";
import "react-phone-number-input/style.css";
import { apiFetch, ApiError } from "../lib/api";

type Role = "client" | "intervenant";

export default function Register() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [pseudo, setPseudo] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState<string | undefined>(undefined);
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("client");
  const [consent, setConsent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!consent) {
      setError("Vous devez accepter la politique de confidentialité.");
      return;
    }

    if (!phone || !isValidPhoneNumber(phone)) {
      setError("Numéro de téléphone invalide. Vérifiez le pays et le numéro.");
      return;
    }

    // Intervenant : on passe à ECR-27 sans le mot de passe (il ne doit pas rester dans l'historique)
    if (role === "intervenant") {
      navigate("/inscription-prestataire", {
        state: { fullName, pseudo, email, phone, consent },
      });
      return;
    }

    setLoading(true);
    try {
      await apiFetch("/auth/register", {
        method: "POST",
        body: {
          full_name: fullName,
          pseudo,
          email,
          phone,
          password,
          role,
          consent,
        },
      });
      // codeSent indique à la page OTP d'afficher la confirmation d'envoi
      navigate("/verification", { state: { email, codeSent: true } });
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setError("Certaines informations sont invalides. Vérifiez le formulaire.");
      } else if (err instanceof ApiError && err.status === 429) {
        setError("Trop de tentatives. Réessayez dans quelques minutes.");
      } else {
        setError("Inscription impossible. Réessayez plus tard.");
      }
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "mt-1 min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-4 font-instrument font-normal text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A4B2B] focus:outline-none";

  const roleButton = (value: Role, label: string) => (
    <button
      type="button"
      onClick={() => setRole(value)}
      aria-pressed={role === value}
      className={`min-h-[48px] flex-1 rounded-xl border px-3 text-sm font-medium font-instrument transition-colors ${
        role === value
          ? "border-[#0F172A] bg-white text-[#9A4B2B] shadow-md"
          : "border-[#E2E8F0] bg-white text-[#0F172A]"
      }`}
    >
      {label}
    </button>
  );

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-10 pt-6">
      <header className="flex items-center justify-center pb-6">
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Créer un compte</h1>
      </header>

      <h2 className="font-jakarta text-2xl font-semibold text-[#0F172A]">Bienvenue chez vous.</h2>
      <p className="mt-1 text-sm text-[#64748B] font-instrument">
        Un relais de confiance, où que vous soyez.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        <label className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
          Nom complet
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Votre nom et prénom"
            className={inputClass}
            required
          />
        </label>

        <label className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
          Pseudonyme
          <input
            type="text"
            value={pseudo}
            onChange={(e) => setPseudo(e.target.value)}
            placeholder="Comment vous appeler ?"
            className={inputClass}
            required
          />
        </label>

        <label className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
          Adresse e-mail
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="exemple@email.com"
            className={inputClass}
            required
          />
        </label>

        <div className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
          Téléphone
          <div className="phone-field">
            <PhoneInput
              international
              defaultCountry="TG"
              value={phone}
              onChange={setPhone}
              placeholder="Numéro de téléphone"
            />
          </div>
          <span className="mt-1 text-xs font-normal text-[#64748B]">
            Choisissez le pays, puis saisissez le numéro.
          </span>
        </div>

        <div className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
          Mot de passe
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Créez un mot de passe"
              minLength={10}
              className={`${inputClass} pr-12`}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-[#64748B]"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <fieldset className="mt-2">
          <legend className="font-instrument text-sm font-medium text-[#0F172A]">Vous souhaitez…</legend>
          <div className="mt-2 flex gap-3">
            {roleButton("client", "Je suis Client")}
            {roleButton("intervenant", "Je suis Intervenant")}
          </div>
        </fieldset>

        <label className="flex items-start gap-3 font-instrument text-sm text-[#0F172A]">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#9A4B2B]"
          />
          <span>J'accepte la politique de confidentialité (loi n° 2019-014).</span>
        </label>

        {error && (
          <p role="alert" className="text-sm text-[#B91C1C] font-instrument">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-4 min-h-[52px] rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md disabled:opacity-60"
        >
          {loading ? "Inscription…" : role === "intervenant" ? "Continuer" : "S'inscrire"}
        </button>
      </form>

      <p className="mt-auto pt-8 text-center text-sm text-[#64748B] font-instrument">
        Déjà un compte ?{" "}
        <Link to="/connexion" className="font-semibold text-[#9A4B2B]">
          Se connecter
        </Link>
      </p>
    </main>
  );
}