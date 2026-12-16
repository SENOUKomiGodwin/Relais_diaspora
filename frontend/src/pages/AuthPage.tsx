import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Mail, Lock, Eye, EyeOff } from "lucide-react";
import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input";
import "react-phone-number-input/style.css";
import logo from "../assets/logo.png";
import { api, ApiError } from "../api/client";
import { allFieldMessages, fieldMessage, validationErrors } from "../api/errors";

type Role = "client" | "intervenant";

const EASE = "[transition-timing-function:cubic-bezier(0.65,0,0.35,1)]";

function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return <p className="mt-1 text-xs font-normal text-[#B91C1C] font-instrument">{message}</p>;
}

export default function AuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const isRegister = location.pathname === "/inscription";

  // Mode d'affichage mobile : "welcome" (écran d'accueil terracotta) ou "login" (formulaire)
  // Sur mobile, /connexion affiche d'abord l'accueil ; /inscription et le desktop vont direct au formulaire.
  const [mode, setMode] = useState<"welcome" | "login">(() => {
    const authMode = (location.state as { authMode?: string } | null)?.authMode;
    if (authMode === "welcome") return "welcome";
    if (authMode === "login") return "login";
    if (location.pathname === "/inscription") return "login";
    return window.matchMedia("(max-width: 767px)").matches ? "welcome" : "login";
  });
  const showWelcome = !isRegister && mode === "welcome";
  const [prevPath, setPrevPath] = useState(location.pathname);

  function goWelcome() {
    if (isRegister) {
      navigate("/connexion", { state: { authMode: "welcome" } });
    } else {
      setMode("welcome");
    }
  }

  // Changement de route : /inscription affiche le formulaire d'inscription,
  // /connexion revient au formulaire de connexion (sauf demande explicite de welcome)
  if (location.pathname !== prevPath) {
    setPrevPath(location.pathname);
    if (location.pathname === "/connexion") {
      const authMode = (location.state as { authMode?: string } | null)?.authMode;
      setMode(authMode === "welcome" ? "welcome" : "login");
    }
  }

  // Bloquer le scroll de fond pendant l'écran d'accueil mobile
  useEffect(() => {
    document.body.style.overflow = showWelcome ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [showWelcome]);

  // --- État partagé : connexion ---
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  // Message affiché après une inscription réussie (retour à /connexion)
  const registered = (location.state as { registered?: boolean } | null)?.registered === true;

  // --- État : inscription ---
  const [pseudo, setPseudo] = useState("");
  const [registerEmail, setRegisterEmail] = useState("");
  const [phone, setPhone] = useState<string | undefined>(undefined);
  const [registerPassword, setRegisterPassword] = useState("");
  const [role, setRole] = useState<Role>("client");
  const [consent, setConsent] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registerFieldErrors, setRegisterFieldErrors] = useState<Record<string, string[]> | null>(null);
  const [registerLoading, setRegisterLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      // Étape 1 de la connexion : l'API émet un OTP, le jeton
      // n'arrive qu'à l'étape 2 (page /verification).
      const res = await api.post("/auth/login", {
        body: { email, password },
      });
      if ("otp_sent" in res.data && res.data.otp_sent) {
        navigate("/verification", {
          state: { email, password, mode: "login", expiresIn: res.data.expires_in },
        });
      } else {
        setLoginError("Réponse inattendue du serveur. Réessayez.");
      }
    } catch (err) {
      // 401 : même message que le compte inexistant ou le mauvais mot de
      // passe — ne jamais révéler si le compte existe.
      if (err instanceof ApiError && err.status === 401) {
        setLoginError("Identifiants invalides. Vérifiez votre e-mail et votre mot de passe.");
      } else if (err instanceof ApiError && err.status === 429) {
        setLoginError("Trop de tentatives. Attendez quelques minutes avant de réessayer.");
      } else if (err instanceof ApiError && (err.status === 0 || err.status >= 500)) {
        setLoginError("Serveur injoignable. Vérifiez votre connexion et réessayez.");
      } else {
        setLoginError("Connexion impossible. Réessayez plus tard.");
      }
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setRegisterError(null);
    setRegisterFieldErrors(null);

    if (!consent) {
      setRegisterError("Vous devez accepter la politique de confidentialité.");
      return;
    }

    if (!phone || !isValidPhoneNumber(phone)) {
      setRegisterError("Numéro de téléphone invalide. Vérifiez le pays et le numéro.");
      return;
    }

    // Intervenant : l'écran dédié ajoute le sous-type (kind) exigé par le contrat
    if (role === "intervenant") {
      navigate("/inscription-prestataire", {
        state: { pseudo, email: registerEmail, phone, consent },
      });
      return;
    }

    setRegisterLoading(true);
    try {
      // Contrat RegisterInput : pas de `full_name` — le pseudo est le
      // seul nom public (écart signalé dans le rapport F1).
      await api.post("/auth/register", {
        body: {
          pseudo,
          email: registerEmail,
          phone,
          password: registerPassword,
          role: "client",
          consent: true,
        },
      });
      navigate("/connexion", { state: { registered: true } });
    } catch (err) {
      const fieldErrs = validationErrors(err);
      if (fieldErrs) {
        // 422 : erreurs par champ affichées sous chaque champ du formulaire
        setRegisterFieldErrors(fieldErrs);
      } else if (err instanceof ApiError && err.status === 429) {
        setRegisterError("Trop de tentatives. Attendez quelques minutes avant de réessayer.");
      } else if (err instanceof ApiError && (err.status === 0 || err.status >= 500)) {
        setRegisterError("Serveur injoignable. Vérifiez votre connexion et réessayez.");
      } else {
        setRegisterError("Inscription impossible. Réessayez plus tard.");
      }
    } finally {
      setRegisterLoading(false);
    }
  }

  /** Erreurs 422 des champs sans affichage dédié (role, kind, consent…). */
  const INLINE_FIELDS = new Set(["pseudo", "email", "phone", "password"]);
  const otherFieldErrors = registerFieldErrors
    ? allFieldMessages(
        Object.fromEntries(
          Object.entries(registerFieldErrors).filter(([f]) => !INLINE_FIELDS.has(f))
        )
      )
    : [];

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

  // Sur mobile (<md), le formulaire inactif sort du flux (absolute) pour éviter
  // tout vide blanc : la hauteur du conteneur = hauteur du formulaire actif.
  // Sur tablette/desktop (md+), les deux formulaires partagent la même cellule de grille.
  const formStateClass = (active: boolean) =>
    `col-start-1 row-start-1 w-full transition-all duration-500 ${EASE} ${
      active
        ? "translate-x-0 opacity-100"
        : "pointer-events-none invisible translate-x-8 opacity-0 max-md:absolute max-md:inset-x-0 max-md:top-0"
    }`;

  return (
    <main className="flex min-h-dvh w-full flex-col bg-white md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-cols-2">
      {/* Écran d'accueil mobile : plein écran terracotta, glisse vers le formulaire */}
      <div
        className={`fixed inset-0 z-50 flex min-h-[100dvh] flex-col justify-between overflow-y-auto bg-[#9A4B2B] px-6 py-10 text-white transition-[transform,opacity] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] md:hidden ${
          showWelcome
            ? "translate-y-0 opacity-100"
            : "pointer-events-none invisible -translate-y-full opacity-0"
        }`}
        aria-hidden={!showWelcome}
      >
        <div className="flex flex-1 flex-col items-center justify-center">
          <img
            src={logo}
            alt="Logo Relais Diaspora"
            className="logo-animate mx-auto h-36 w-36 object-contain"
          />
        </div>
        <div>
          <p className="mb-6 w-full text-left font-jakarta text-2xl font-bold leading-snug">
            Confiez une mission au pays en toute confiance.
          </p>
          <div className="flex flex-col">
            <button
              type="button"
              onClick={() => setMode("login")}
              className="mb-3 min-h-[52px] w-full rounded-xl bg-white px-4 py-3.5 text-base font-semibold text-[#9A4B2B] font-instrument shadow-md transition hover:opacity-90 active:scale-[0.98]"
            >
              Se connecter
            </button>
            <Link
              to="/inscription"
              className="flex min-h-[52px] w-full items-center justify-center rounded-xl border-2 border-white bg-transparent px-4 py-3.5 text-base font-semibold text-white font-instrument transition hover:bg-white/10 active:scale-[0.98]"
            >
              Créer un compte
            </Link>
          </div>
        </div>
      </div>

      {/* En-tête terracotta compact : mobile uniquement */}
      <header className="relative shrink-0 rounded-b-3xl bg-[#9A4B2B] px-5 pb-5 pt-4 text-white md:hidden">
        {!showWelcome && (
          <button
            type="button"
            onClick={goWelcome}
            aria-label="Retour à l'accueil"
            className="absolute left-4 top-4 flex h-10 w-10 items-center justify-center rounded-full text-white transition hover:bg-white/10 active:scale-95"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
        )}
        <img
          src={logo}
          alt="Logo Relais Diaspora"
          className="logo-animate mx-auto mb-2 h-14 w-14 object-contain"
        />
        <div className="relative grid text-center">
          <p
            className={`col-start-1 row-start-1 text-sm font-semibold leading-snug transition-all duration-500 ${EASE} ${
              isRegister ? "invisible opacity-0" : "opacity-100"
            }`}
          >
            Confiez une mission au pays en toute confiance.
          </p>
          <p
            className={`col-start-1 row-start-1 text-sm font-semibold leading-snug transition-all duration-500 ${EASE} ${
              isRegister ? "opacity-100" : "invisible translate-y-2 opacity-0"
            }`}
          >
            Bienvenue chez vous. Un relais de confiance, où que vous soyez.
          </p>
        </div>
      </header>

      {/* Panneau marque desktop : brand-slide-track */}
      <div
        className={`relative hidden overflow-hidden bg-[#9A4B2B] px-6 py-10 text-white transition-[border-radius] duration-700 ${EASE} md:col-start-1 md:row-start-1 md:flex md:min-h-dvh md:flex-col md:justify-center md:px-10 md:py-16 lg:px-16 ${
          isRegister ? "rounded-r-[80px]" : "rounded-r-[56px]"
        }`}
      >
        <div
          className={`flex w-[200%] transition-transform duration-700 ${EASE}`}
          style={{ transform: isRegister ? "translateX(-50%)" : "translateX(0)" }}
        >
          <section className="flex w-1/2 shrink-0 flex-col items-center gap-6 text-center">
            <img
              src={logo}
              alt="Logo Relais Diaspora"
              className="logo-animate h-32 w-32 rounded-full object-contain"
            />
            <h2 className="font-jakarta text-3xl font-bold xl:text-4xl">
              Confiez une mission
              <br />
              au pays en toute confiance.
            </h2>
          </section>
          <section className="flex w-1/2 shrink-0 flex-col items-center gap-6 text-center">
            <img
              src={logo}
              alt="Logo Relais Diaspora"
              className="logo-animate h-32 w-32 rounded-full object-contain"
            />
            <div>
              <h2 className="font-jakarta text-3xl font-bold xl:text-4xl">Bienvenue chez vous.</h2>
              <p className="mt-3 text-lg text-white/80 font-instrument xl:text-xl">
                Un relais de confiance, où que vous soyez.
              </p>
            </div>
          </section>
        </div>
      </div>

      {/* Zone formulaires : les deux formulaires occupent la même cellule de grille,
          centrés verticalement et horizontalement (défilement sécurisé si l'écran est petit) */}
      <div className="flex flex-1 flex-col md:col-start-2 md:row-start-1 lg:col-start-2 lg:row-start-1">
        <div className="flex-1 overflow-y-auto px-6 py-4 md:px-8 md:py-6 lg:px-16 lg:py-12">
          <div className="mx-auto flex min-h-full w-full max-w-xl flex-col">
            <div className="relative my-auto w-full md:grid">
            {/* Formulaire de connexion */}
            <form
              onSubmit={handleLogin}
              className={`${formStateClass(!isRegister)} mx-auto flex max-w-md flex-col justify-center`}
              aria-hidden={isRegister}
            >
              <h1 className="font-jakarta text-2xl font-bold leading-tight text-[#9D5336] lg:text-3xl">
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

              <div className="mt-4 flex items-center justify-end text-sm font-instrument">
                <Link to="/mot-de-passe-oublie" className="font-medium text-[#9A4B2B]">
                  Mot de passe oublié ?
                </Link>
              </div>

              {registered && (
                <p className="mt-4 rounded-xl bg-[#ECFDF5] p-3 text-sm text-[#047857] font-instrument">
                  Compte créé avec succès. Connectez-vous pour continuer.
                </p>
              )}

              {loginError && (
                <p role="alert" className="mt-4 text-sm text-[#B91C1C] font-instrument">
                  {loginError}
                </p>
              )}

              <button
                type="submit"
                disabled={loginLoading}
                className="mt-8 min-h-[52px] w-full rounded-2xl bg-gradient-to-r from-[#9A4B2B] to-[#B5643F] px-4 py-3 text-base font-medium text-white font-instrument shadow-md transition hover:opacity-90 active:scale-[0.98] disabled:opacity-60"
              >
                {loginLoading ? "Connexion…" : "Se connecter"}
              </button>

              <p className="mt-8 text-center text-sm text-[#0F172A] font-instrument">
                Pas encore de compte ?{" "}
                <Link to="/inscription" className="font-semibold text-[#9A4B2B]">
                  S'inscrire
                </Link>
              </p>
            </form>

            {/* Formulaire d'inscription */}
            <form
              onSubmit={handleRegister}
              className={`${formStateClass(isRegister)} mx-auto max-w-lg`}
              aria-hidden={!isRegister}
            >
              <h1 className="font-jakarta text-2xl font-bold leading-tight text-[#9D5336] lg:text-3xl">
                Créer un
                <br />
                compte.
              </h1>

              <div className="mt-8 flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:gap-5">
                <label className="flex flex-col font-instrument text-sm font-medium text-[#0F172A] lg:col-span-2">
                  Pseudonyme
                  <input
                    type="text"
                    value={pseudo}
                    onChange={(e) => setPseudo(e.target.value)}
                    placeholder="Comment vous appeler ?"
                    className={inputClass}
                    required
                  />
                  <FieldError message={fieldMessage(registerFieldErrors?.pseudo)} />
                </label>

                <label className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
                  Adresse e-mail
                  <input
                    type="email"
                    autoComplete="email"
                    value={registerEmail}
                    onChange={(e) => setRegisterEmail(e.target.value)}
                    placeholder="exemple@email.com"
                    className={inputClass}
                    required
                  />
                  <FieldError message={fieldMessage(registerFieldErrors?.email)} />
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
                  <FieldError message={fieldMessage(registerFieldErrors?.phone)} />
                </div>

                <div className="flex flex-col font-instrument text-sm font-medium text-[#0F172A] lg:col-span-2">
                  Mot de passe
                  <div className="relative">
                    <input
                      type={showRegisterPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={registerPassword}
                      onChange={(e) => setRegisterPassword(e.target.value)}
                      placeholder="Créez un mot de passe"
                      minLength={10}
                      className={`${inputClass} pr-12`}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegisterPassword((v) => !v)}
                      aria-label={
                        showRegisterPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"
                      }
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-[#64748B]"
                    >
                      {showRegisterPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  <FieldError message={fieldMessage(registerFieldErrors?.password)} />
                </div>

                <fieldset className="mt-2 lg:col-span-2 lg:mt-0">
                  <legend className="font-instrument text-sm font-medium text-[#0F172A]">
                    Vous souhaitez…
                  </legend>
                  <div className="mt-2 flex gap-3">
                    {roleButton("client", "Je suis Client")}
                    {roleButton("intervenant", "Je suis Intervenant")}
                  </div>
                </fieldset>

                <label className="flex items-start gap-3 font-instrument text-sm text-[#0F172A] lg:col-span-2">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#9A4B2B]"
                  />
                  <span>J'accepte la politique de confidentialité (loi n° 2019-014).</span>
                </label>

                {otherFieldErrors.length > 0 && (
                  <ul role="alert" className="flex flex-col gap-1 text-sm text-[#B91C1C] font-instrument lg:col-span-2">
                    {otherFieldErrors.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}

                {registerError && (
                  <p role="alert" className="text-sm text-[#B91C1C] font-instrument lg:col-span-2">
                    {registerError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={registerLoading}
                  className="mt-4 min-h-[52px] rounded-2xl bg-gradient-to-r from-[#9A4B2B] to-[#B5643F] px-4 py-3 text-base font-medium text-white font-instrument shadow-md transition hover:opacity-90 active:scale-[0.98] disabled:opacity-60 lg:col-span-2"
                >
                  {registerLoading
                    ? "Inscription…"
                    : role === "intervenant"
                      ? "Continuer"
                      : "S'inscrire"}
                </button>

                <p className="mt-4 text-center text-sm text-[#64748B] font-instrument lg:col-span-2">
                  Déjà un compte ?{" "}
                  <Link to="/connexion" className="font-semibold text-[#9A4B2B]">
                    Se connecter
                  </Link>
                </p>
              </div>
            </form>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
