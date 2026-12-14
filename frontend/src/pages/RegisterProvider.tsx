import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle2, FileUp, IdCard } from "lucide-react";
import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input";
import "react-phone-number-input/style.css";
import logo from "../assets/logo.png";
import { apiFetch, ApiError } from "../lib/api";

type RegisterState = {
  fullName: string;
  pseudo: string;
  email: string;
  phone: string;
  consent: boolean;
};

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "application/pdf"];
const MIN_PASSWORD_LENGTH = 10;

export default function RegisterProvider() {
  const navigate = useNavigate();
  const location = useLocation();
  const data = location.state as RegisterState | null;

  const [fullName, setFullName] = useState(data?.fullName ?? "");
  const [zone, setZone] = useState("");
  const [phone, setPhone] = useState<string | undefined>(data?.phone || undefined);
  const [password, setPassword] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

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

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0] ?? null;
    setError(null);

    if (!selected) {
      setFile(null);
      return;
    }
    if (!ACCEPTED_TYPES.includes(selected.type)) {
      setFile(null);
      setError("Format non accepté. Joignez une image (JPG, PNG) ou un PDF.");
      return;
    }
    if (selected.size > MAX_FILE_SIZE) {
      setFile(null);
      setError("Fichier trop volumineux. Taille maximale : 5 Mo.");
      return;
    }
    setFile(selected);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!zone.trim()) {
      setError("Indiquez votre zone d'intervention.");
      return;
    }
    if (!phone || !isValidPhoneNumber(phone)) {
      setError("Numéro de téléphone invalide. Vérifiez le pays et le numéro.");
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`);
      return;
    }
    if (!file) {
      setError("Joignez votre pièce d'identité.");
      return;
    }

    const formData = new FormData();
    formData.append("full_name", fullName);
    formData.append("pseudo", data!.pseudo);
    formData.append("email", data!.email);
    formData.append("phone", phone);
    formData.append("password", password);
    formData.append("role", "intervenant");
    formData.append("consent", String(data!.consent));
    formData.append("zone", zone.trim());
    formData.append("document", file);

    setLoading(true);
    try {
      await apiFetch("/auth/register", { method: "POST", formData });
      navigate("/verification", { state: { email: data!.email, codeSent: true } });
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setError("Certaines informations sont invalides. Vérifiez le formulaire et la pièce jointe.");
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
          Nom complet
          <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} required />
        </label>

        <label className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
          Zone d'intervention
          <input
            type="text"
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            placeholder="Ex. : Lomé, Bè, Agoè"
            className={inputClass}
            required
          />
        </label>

        <div className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
          Téléphone
          <div className="phone-field">
            <PhoneInput international defaultCountry="TG" value={phone} onChange={setPhone} placeholder="Numéro de téléphone" />
          </div>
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
        </label>

        <div className="flex flex-col font-instrument text-sm font-medium text-[#0F172A] lg:col-span-2">
          Pièce d'identité (CNI ou Passeport)
          <div className="mt-1 flex flex-col gap-2">
            {file && (
              <div className="flex items-center gap-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-[#1E40AF]">
                  <IdCard size={20} aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-[#1E40AF]">{file.name}</p>
                  <p className="text-xs font-normal text-[#64748B]">Pièce jointe, prête pour validation</p>
                </div>
                <CheckCircle2 size={22} className="shrink-0 text-[#047857]" aria-label="Pièce jointe" />
              </div>
            )}

            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white text-sm font-medium text-[#0F172A]"
            >
              <FileUp size={18} aria-hidden="true" />
              {file ? "Remplacer le document" : "Ajouter le document"}
            </button>

            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              className="hidden"
              onChange={handleFile}
            />
          </div>
          <span className="mt-1 text-xs font-normal text-[#64748B]">JPG, PNG ou PDF, 5 Mo maximum.</span>
        </div>

        {error && (
          <p role="alert" className="text-sm text-[#B91C1C] font-instrument lg:col-span-2">
            {error}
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