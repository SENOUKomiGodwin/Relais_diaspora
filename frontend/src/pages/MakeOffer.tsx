import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Lock, ShoppingCart, MapPin } from "lucide-react";

// Données de démonstration, remplacées par GET /api/v1/requests/{id} à l'étape suivante
const request = {
  reference: "MISSION #12 · COURSE",
  title: "Courses pour la famille",
  location: "Lomé · Adidogomé",
  maxBudget: 25000,
};

const delays = ["Sous 24 h", "Sous 48 h", "Sous 3 jours"];

function formatFcfa(value: number) {
  return value.toLocaleString("fr-FR").replace(/\s/g, " ");
}

export default function MakeOffer() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [price, setPrice] = useState(String(request.maxBudget));
  const [delay, setDelay] = useState(delays[0]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const value = Number(price);
    if (!Number.isFinite(value) || value <= 0) {
      setError("Indiquez un tarif supérieur à 0 FCFA.");
      return;
    }
    if (value > request.maxBudget) {
      setError(`Votre tarif ne peut pas dépasser le budget maximum (${formatFcfa(request.maxBudget)} FCFA).`);
      return;
    }

    // Branchement à l'API à l'étape suivante : POST /api/v1/requests/{id}/offers
    console.log({ id, price: value, delay, message });
    navigate(`/demande/${id}`);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-4xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to={`/demande/${id}`} aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Faire une offre</h1>
      </header>

      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
          {request.reference}
        </p>
        <div className="mt-1 flex items-start justify-between gap-3">
          <h2 className="font-jakarta text-base font-semibold text-[#0F172A]">{request.title}</h2>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#0F172A]">
            <ShoppingCart size={16} aria-hidden="true" />
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-xs font-instrument">
          <span className="flex items-center gap-1 text-[#0F172A]">
            <MapPin size={14} aria-hidden="true" />
            {request.location}
          </span>
          <span className="font-semibold text-[#1E40AF]">Max {formatFcfa(request.maxBudget)} FCFA</span>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="mt-6 flex flex-1 flex-col gap-5">
        <label className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
          Votre tarif proposé (FCFA)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={request.maxBudget}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            required
            className="mt-1 min-h-[48px] rounded-xl border border-[#CBD5E1] bg-white px-4 font-normal text-[#0F172A] focus:border-[#9A4B2B] focus:outline-none"
          />
          <span className="mt-1 text-xs font-normal text-[#64748B]">
            Budget max indiqué par le client : {formatFcfa(request.maxBudget)} FCFA
          </span>
        </label>

        <fieldset>
          <legend className="font-instrument text-sm font-medium text-[#0F172A]">Délai de réalisation</legend>
          <div className="mt-2 flex gap-2">
            {delays.map((d) => {
              const active = delay === d;
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDelay(d)}
                  className={`min-h-[44px] flex-1 rounded-xl border px-2 text-sm font-medium font-instrument transition-colors ${
                    active
                      ? "border-[#9A4B2B] bg-[#FFF1EC] text-[#9A4B2B]"
                      : "border-[#CBD5E1] bg-white text-[#9A4B2B]"
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </fieldset>

        <label className="flex flex-col font-instrument text-sm font-medium text-[#0F172A]">
          Message au client
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Présentez votre disponibilité ou précisez comment vous réaliserez les courses et la livraison…"
            rows={5}
            className="mt-1 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 font-normal text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A4B2B] focus:outline-none"
          />
        </label>

        <div className="flex gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
          <Lock size={20} className="mt-0.5 shrink-0 text-[#1E40AF]" aria-hidden="true" />
          <div>
            <p className="font-jakarta text-sm font-semibold text-[#1E40AF]">
              Fonds séquestrés — Versé à la livraison
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B] font-instrument">
              Dès que le client accepte votre offre, le montant est bloqué et vous est versé après envoi du reçu.
            </p>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-[#B91C1C] font-instrument">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="mt-auto min-h-[52px] rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md"
        >
          Envoyer mon offre
        </button>
      </form>
    </main>
  );
}