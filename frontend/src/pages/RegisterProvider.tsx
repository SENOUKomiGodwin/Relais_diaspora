import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Clock } from "lucide-react";
import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input";
import "react-phone-number-input/style.css";
import logo from "../assets/logo.png";
import { api, ApiError } from "../api/client";
import { fieldMessage, validationErrors } from "../api/errors";
import type { components } from "../api/schema";

type ProviderKind = components["schemas"]["RegisterInput"]["kind"];

const KINDS: { value: NonNullable<ProviderKind>; label: string }[] = [
  { value: "livreur", label: "Livreur" },
  { value: "prestataire", label: "Prestataire de services" },
  { value: "gardien", label: "Gardien" },
];

type RegisterState = {
  pseudo: string;
  email: string;
  phone: string;
  consent: boolean;
};

const MIN_PASSWORD_LENGTH = 10;

function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return <p className="mt-1 text-xs font-normal text-[#B91C1C] font-instrument">{message}</p>;
}

export default function RegisterProvider() {
  const navigate = useNavigate();
  const location = useLocation();
  const data = location.state as RegisterState | null;

  const [kind, setKind] = useState<NonNullable<ProviderKind>>("prestataire");
  const [phone, setPhone] = useState<string | undefined>(data?.phone || undefined);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]> | null>(null);
  const [loading, setLoading] = useState(false);

  if (!data) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center justify-center bg-white px-6 text-center md:max-w-2xl">
        <p className="text-sm text-[#64748B] font-instrument">Commencez par créer votre compte.</p>
        <Link to="/inscription" className="mt-4 font-semibold text-[#9A4B2B] font-instrument">
          Retour à l'inscription
        </Link>
      </main>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors(null);

    if (!phone || !isValidPhoneNumber(phone)) {
      setError("Numéro de téléphone invalide. Vérifiez le pays et le numéro.");
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`);
      return;
    }

    setLoading(true);
    try {
      // Contrat RegisterInput en JSON : `kind` = sous-type d'intervenant.
      // La pièce d'identité et la zone n'ont pas d'endpoint dédié —
      // elles sont demandées au back-office lors de la validation (F1).
      await api.post("/auth/register", {
        body: {
          pseudo: data!.pseudo,
          email: data!.email,
          phone,
          password,
          role: "intervenant",
          kind,
          consent: true,
        },
      });
      navigate("/connexion", { state: { registered: true } });
    } catch (err) {
      const fieldErrs = validationErrors(err);
      if (fieldErrs) {
        setFieldErrors(fieldErrs);
      } else if (err instanceof ApiError && err.status === 429) {
        setError("Trop de tentatives. Attendez quelques minutes avant de réessayer.");
      } else if (err instanceof ApiError && (err.status === 0 || err.status >= 500)) {
        setError("Serveur injoignable. Vérifiez votre connexion et réessayez.");
      } else {
        setError("Inscription impossible. Réessayez plus tard.");
      }
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "mt-1 min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-4 font-instrument font-normal text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A4B2B] focus:outline-none";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:grid md:max-w-none md:grid-cols-[minmax(0,7fr)_minmax(0,13fr)] md:grid-rows-[auto_minmax(0,1fr)] md:gap-0 md:p-0 lg:grid-cols-[minmax(0,4fr)_minmax(0,6fr)]">
      <header className="flex items-center gap-3 pb-6 md:col-start-2 md:row-start-1 md:mx-auto md:w-full md:max-w-2xl md:px-8 md:pb-4 md:pt-8 lg:px-12">
        <Link to="/inscription" aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-base font-medium text-[#0F172A]">Créer un compte</h1>
      </header>

      {/* Panneau marque : display:contents sur mobile, panneau terracotta sur tablette/Desktop */}
      <div className="contents md:col-start-1 md:row-start-1 md:row-span-2 md:flex md:flex-col md:items-center md:justify-center md:gap-6 md:bg-[#9A4B2B] md:px-8 md:pb-10 md:pt-8 md:text-center lg:gap-8 lg:px-16">
        <img
          src={logo}
          alt="Logo Relais Diaspora"
          className="logo-animate hidden h-40 w-40 rounded-full object-contain md:block lg:h-44 lg:w-44"
        />
        <h2 className="font-jakarta text-3xl font-semibold text-[#0F172A] md:text-4xl md:text-white">
          Devenir intervenant
        </h2>
        <p className="mt-1 text-sm text-[#64748B] font-instrument md:mt-0 md:text-base md:text-white/80 lg:text-xl">
          Un relais de confiance, vérifié avant votre première mission.
        </p>
      </div>

      {/* Colonne formulaire : display:contents sur mobile, panneau droit sur tablette/Desktop */}
      <div className="contents md:col-start-2 md:row-start-2 md:flex md:min-h-0 md:w-full md:max-w-2xl md:flex-col md:overflow-y-auto md:px-8 md:pb-8 md:pt-2 lg:mx-auto lg:px-12">
        <div className="mt-5 flex gap-3">
          <Link
            to="/inscription"
            className="flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium text-[#0F172A] font-instrument"
          >
            Je suis Client
          </Link>
          <span
            aria-current="true"
            className="flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-[#9A4B2B] bg-[#FFF1EC] text-sm font-medium text-[#9A4B2B] font-instrument"
          >
            Je suis Intervenant
          </span>
        </div>

      <form onSubmit={handleSubmit} className="mt-6 flex flex-1 flex-col gap-4 md:gap-5 lg:grid lg:grid-cols-2">
        <label className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
          Pseudonyme
          <input type="text" value={data!.pseudo} readOnly className={`${inputClass} bg-[#F8FAFC]`} />
          <FieldError message={fieldMessage(fieldErrors?.pseudo)} />
        </label>

        <fieldset className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
          <legend className="font-instrument text-sm font-medium text-[#0F172A]">
            Votre activité
          </legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <button
                key={k.value}
                type="button"
                onClick={() => setKind(k.value)}
                aria-pressed={kind === k.value}
                className={`min-h-[44px] rounded-xl border px-4 text-sm font-medium transition-colors ${
                  kind === k.value
                    ? "border-[#9A4B2B] bg-[#FFF1EC] text-[#9A4B2B]"
                    : "border-[#E2E8F0] bg-white text-[#0F172A]"
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
          Téléphone
          <div className="phone-field">
            <PhoneInput international defaultCountry="TG" value={phone} onChange={setPhone} placeholder="Numéro de téléphone" />
          </div>
          <FieldError message={fieldMessage(fieldErrors?.phone)} />
        </div>

        <label className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
          Mot de passe
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Créez un mot de passe"
            minLength={MIN_PASSWORD_LENGTH}
            className={inputClass}
            required
          />
          <span className="mt-1 text-xs font-normal text-[#64748B]">{MIN_PASSWORD_LENGTH} caractères minimum.</span>
          <FieldError message={fieldMessage(fieldErrors?.password)} />
        </label>

        <div className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 lg:col-span-2">
          <Clock size={18} className="mt-0.5 shrink-0 text-[#9A4B2B]" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-[#64748B] font-instrument">
            Après l'envoi, un responsable vérifie votre dossier avant activation.
            Votre compte restera en attente jusqu'à sa validation.
          </p>
        </div>

        {error && (
          <p role="alert" className="text-sm text-[#B91C1C] font-instrument lg:col-span-2">
            {error}
          </p>
        )}
        {fieldErrors?.kind && (
          <p role="alert" className="text-sm text-[#B91C1C] font-instrument lg:col-span-2">
            {fieldMessage(fieldErrors.kind)}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-auto min-h-[52px] rounded-2xl bg-gradient-to-r from-[#9A4B2B] to-[#B5643F] px-4 py-3 text-base font-medium text-white font-instrument shadow-md transition hover:opacity-90 active:scale-[0.98] disabled:opacity-60 lg:col-span-2"
        >
          {loading ? "Envoi du dossier…" : "Envoyer mon dossier"}
        </button>
      </form>
      </div>
    </main>
  );
}