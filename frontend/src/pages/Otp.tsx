import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Mail, CheckCircle2, RotateCw, ShieldCheck } from "lucide-react";
import { api, ApiError } from "../api/client";
import { fieldMessage, validationErrors } from "../api/errors";
import { useAuth } from "../auth/AuthContext";
import { homeForRole, roleOf } from "../auth/session";
import logo from "../assets/logo.png";

const CODE_LENGTH = 6;
const RESEND_DELAY = 42;

// `password` est requis pour le login en deux temps : le 2e appel
// /auth/login rejoue {email, password, otp} et renvoie le jeton.
// `expiresIn` vient de la réponse réelle de l'étape 1 (secondes).
type OtpState = {
  email?: string;
  password?: string;
  codeSent?: boolean;
  expiresIn?: number;
} | null;

export default function Otp() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const state = location.state as OtpState;
  const email = state?.email ?? "";
  const password = state?.password ?? "";

  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const [seconds, setSeconds] = useState(RESEND_DELAY);
  const [error, setError] = useState<string | null>(null);
  // Durée de validité réelle annoncée par l'API (expires_in, en secondes)
  const [expiresIn, setExpiresIn] = useState<number | undefined>(state?.expiresIn);
  // Le message d'envoi n'apparaît que si l'étape 1 a réellement réussi
  const [info, setInfo] = useState<string | null>(
    state?.codeSent
      ? expiresIn
        ? `Code envoyé. Valable ${Math.max(1, Math.round(expiresIn / 60))} minute${Math.round(expiresIn / 60) > 1 ? "s" : ""}.`
        : "Code envoyé."
      : null
  );
  const [loading, setLoading] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  // Compte à rebours du bouton « Renvoyer »
  useEffect(() => {
    if (seconds <= 0) return;
    const id = setInterval(() => setSeconds((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [seconds]);

  // Sans e-mail ni mot de passe, le code ne peut pas être vérifié :
  // retour à la connexion. Placé après tous les hooks pour respecter
  // leur ordre à chaque rendu.
  if (!email || !password) {
    return <Navigate to="/connexion" replace />;
  }

  function handleChange(index: number, value: string) {
    const digit = value.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[index] = digit;
    setDigits(next);
    if (digit && index < CODE_LENGTH - 1) inputs.current[index + 1]?.focus();
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const code = digits.join("");
    if (code.length !== CODE_LENGTH) {
      setError("Saisissez les 6 chiffres du code.");
      return;
    }

    setLoading(true);
    try {
      // Étape 2 : même endpoint /auth/login, avec le code OTP en plus.
      const res = await api.post("/auth/login", {
        body: { email, password, otp: code },
      });
      if ("token" in res.data && res.data.token) {
        // login() charge GET /me : le rôle de destination vient du profil.
        const me = await login(res.data.token);
        navigate(homeForRole(roleOf(me)), { replace: true });
      } else {
        setError("Réponse inattendue du serveur. Réessayez.");
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        // Contrat : OTP invalide ou expiré → 422 errors.otp
        // (« Code invalide ou expiré. »), distinct du 401 de l'étape 1.
        setDigits(Array(CODE_LENGTH).fill(""));
        inputs.current[0]?.focus();
        setError(fieldMessage(validationErrors(err)?.otp) ?? "Code invalide ou expiré.");
      } else if (err instanceof ApiError && err.status === 401) {
        setError("Identifiants invalides.");
      } else if (err instanceof ApiError && err.status === 429) {
        setError("Trop de tentatives. Réessayez dans quelques minutes.");
      } else {
        setError("Vérification impossible. Réessayez plus tard.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setError(null);
    setInfo(null);
    try {
      // Pas d'endpoint de renvoi dédié : on relance l'étape 1,
      // qui ré-émet un OTP (même contrat que la première connexion).
      // Les identifiants restent en mémoire (location.state), jamais
      // écrits dans un stockage persistant.
      const res = await api.post("/auth/login", {
        body: { email, password },
      });
      const newExpires = "expires_in" in res.data ? res.data.expires_in : undefined;
      setExpiresIn(newExpires);
      setSeconds(RESEND_DELAY);
      setInfo(
        newExpires
          ? `Nouveau code envoyé. Valable ${Math.max(1, Math.round(newExpires / 60))} minute${Math.round(newExpires / 60) > 1 ? "s" : ""}.`
          : "Nouveau code envoyé."
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setError("Trop de demandes. Attendez quelques minutes avant de réessayer.");
      } else if (err instanceof ApiError && (err.status === 0 || err.status >= 500)) {
        setError("Serveur injoignable. Réessayez plus tard.");
      } else {
        setError("Renvoi impossible. Réessayez plus tard.");
      }
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-10 pt-6 md:max-w-xl md:px-8 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:gap-0 lg:p-0">
      <header className="flex items-center justify-between pb-6 lg:col-start-2 lg:row-start-1 lg:mx-auto lg:w-full lg:max-w-xl lg:pt-10">
        <Link
          to="/connexion"
          aria-label="Retour"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F1F5F9] text-[#0F172A]"
        >
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Vérification OTP</h1>
        <span className="rounded-full border border-[#E2E8F0] px-3 py-1 font-mono text-xs text-[#9A4B2B]">
          Étape 2/2
        </span>
      </header>

      {/* Panneau marque : Desktop uniquement */}
      <div className="hidden lg:col-start-1 lg:row-start-1 lg:row-span-3 lg:flex lg:min-h-dvh lg:flex-col lg:items-center lg:justify-center lg:gap-8 lg:bg-[#9A4B2B] lg:px-16 lg:text-center">
        <img src={logo} alt="Logo Relais Diaspora" className="logo-animate h-44 w-44 rounded-full object-contain" />
        <div>
          <p className="font-jakarta text-3xl font-bold text-white">Relais Diaspora.</p>
          <p className="mt-3 text-lg text-white/80 font-instrument">Vos missions, à portée de main.</p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-16 rounded-3xl border border-[#E7D9D2] bg-[#F7F0EC] p-5 lg:col-start-2 lg:row-start-2 lg:mx-auto lg:mt-8 lg:w-full lg:max-w-xl lg:self-center"
      >
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#7A3E1F] text-white">
            <Mail size={20} aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-jakarta text-lg font-semibold text-[#0F172A]">Code de confirmation</h2>
            <p className="text-xs text-[#64748B] font-instrument">
              Envoyé à <span className="font-semibold text-[#0F172A]">{email}</span>
            </p>
          </div>
        </div>

        {info && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[#ECFDF5] p-3 text-sm text-[#047857] font-instrument">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{info}</span>
          </div>
        )}

        {import.meta.env.DEV && (
          <p className="mt-4 rounded-xl bg-[#FFF7ED] p-3 text-xs text-[#9A3412] font-instrument">
            Développement : le code OTP est journalisé par l'API — lancez{" "}
            <code>scripts/otp.sh</code> (Git Bash) ou{" "}
            <code>scripts/otp.ps1</code> (PowerShell) depuis la racine du dépôt.
          </p>
        )}

        {error && (
          <p role="alert" className="mt-4 text-sm text-[#B91C1C] font-instrument">
            {error}
          </p>
        )}

        <p className="mt-5 text-sm font-medium text-[#0F172A] font-instrument">
          Saisissez les 6 chiffres
        </p>
        <div className="mt-2 flex justify-between gap-2">
          {digits.map((digit, i) => (
            <input
              key={i}
              ref={(el) => {
                inputs.current[i] = el;
              }}
              inputMode="numeric"
              autoComplete={i === 0 ? "one-time-code" : "off"}
              maxLength={1}
              value={digit}
              onChange={(e) => handleChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              aria-label={`Chiffre ${i + 1}`}
              className="h-14 w-11 rounded-xl border border-[#7A3E1F] bg-white text-center font-mono text-xl text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#9A4B2B]"
            />
          ))}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#7A3E1F] px-4 py-3 text-base font-medium text-white font-instrument disabled:opacity-60"
        >
          <ShieldCheck size={18} aria-hidden="true" />
          {loading ? "Vérification…" : "Vérifier"}
        </button>
      </form>

      <div className="mt-4 flex items-center justify-between rounded-full border border-[#E2E8F0] px-5 py-3 text-sm font-instrument lg:col-start-2 lg:row-start-3 lg:mx-auto lg:w-full lg:max-w-xl lg:pb-10">
        <span className="text-[#64748B]">Aucun code reçu ?</span>
        <button
          type="button"
          onClick={handleResend}
          disabled={seconds > 0}
          className="flex items-center gap-1 font-medium text-[#9A4B2B] disabled:text-[#94A3B8]"
        >
          <RotateCw size={14} aria-hidden="true" />
          Renvoyer {seconds > 0 && `(00:${String(seconds).padStart(2, "0")})`}
        </button>
      </div>
    </main>
  );
}