import { useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Camera, ShieldCheck } from "lucide-react";

const CODE_LENGTH = 6;

// Données de démonstration, remplacées par GET /api/v1/missions/{id} à l'étape suivante
const mission = {
  reference: "MISSION #12 · COURSE",
  title: "Courses pour la famille",
  location: "Lomé, Adidogomé",
  amount: "25 000 FCFA",
};

export default function DeliveryValidation() {
  const { id } = useParams();
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const [photo, setPhoto] = useState<File | null>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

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

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const code = digits.join("");
    // Branchement à l'API à l'étape suivante : POST /api/v1/missions/{id}/delivery-code/validate
    // Et, si une photo est jointe : POST /api/v1/missions/{id}/steps (status: livree, proof)
    console.log({ id, code, photo });
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-3xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to={`/missions/${id}`} aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
            Espace intervenant
          </p>
          <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Valider la remise</h1>
        </div>
      </header>

      <section className="rounded-2xl bg-[#9A4B2B] p-4 text-white shadow-md">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-white/80 font-instrument">
              {mission.reference}
            </p>
            <p className="mt-1 font-jakarta text-sm font-semibold">{mission.title}</p>
          </div>
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#047857] font-instrument">
            En cours
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-white/40 pt-3 text-xs font-instrument">
          <span className="text-white/90">Bénéficiaire · {mission.location}</span>
          <span className="font-semibold">{mission.amount}</span>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="mt-5 flex flex-1 flex-col gap-5 lg:grid lg:grid-cols-2 lg:content-start">
        <div className="rounded-2xl border border-[#E7D9D2] bg-[#F7F0EC] p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-[#7A3E1F]" aria-hidden="true" />
            <h2 className="font-jakarta text-sm font-semibold text-[#0F172A]">Code de remise</h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#64748B] font-instrument">
            Demandez le code à 6 chiffres au bénéficiaire sur place et saisissez-le ci-dessous pour
            débloquer votre paiement.
          </p>
          <div className="mt-4 flex justify-between gap-2">
            {digits.map((digit, i) => (
              <input
                key={i}
                ref={(el) => {
                  inputs.current[i] = el;
                }}
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleChange(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                aria-label={`Chiffre ${i + 1}`}
                className="h-14 w-11 rounded-xl border border-[#7A3E1F] bg-white text-center font-mono text-xl text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#9A4B2B]"
              />
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-[#0F172A] font-instrument">Photo du reçu / preuve de livraison</p>
          <label className="mt-2 flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white text-sm font-medium text-[#0F172A] font-instrument">
            <Camera size={18} aria-hidden="true" />
            {photo ? photo.name : "Joindre une photo du reçu"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>

        <button
          type="submit"
          className="mt-auto min-h-[52px] rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md lg:col-span-2"
        >
          Confirmer la remise
        </button>
      </form>
    </main>
  );
}