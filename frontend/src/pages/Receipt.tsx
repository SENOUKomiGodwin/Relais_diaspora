import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, Download, ShieldCheck } from "lucide-react";

// Données de démonstration, remplacées par GET /api/v1/payments/{id} à l'étape suivante
const receipt = {
  number: "RD-2026-0618",
  title: "Courses pour la famille",
  amount: "25 000 FCFA",
  mission: "#12 · Course",
  provider: "Kossi Mensah",
  date: "18 juin 2026 · 09:20",
  reference: "SEQUESTRE-9482",
};

export default function Receipt() {
  const { id } = useParams();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-4xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to={`/missions/${id}`} aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Confirmation et reçu</h1>
      </header>

      <div className="flex flex-col items-center text-center">
        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#ECFDF5] text-[#047857]">
          <Check size={36} strokeWidth={3} aria-hidden="true" />
        </span>
        <h2 className="mt-6 font-jakarta text-3xl font-semibold text-[#0F172A]">Paiement confirmé</h2>
        <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#64748B] font-instrument">
          Les fonds sont protégés en séquestre et seront versés à {receipt.provider} dès la livraison validée.
        </p>
      </div>

      <section className="mt-8 rounded-3xl bg-[#9A4B2B] p-5 text-white shadow-md">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wide text-white/80">Reçu #{receipt.number}</p>
            <p className="mt-1 font-jakarta text-base font-semibold">{receipt.title}</p>
          </div>
          <p className="font-jakarta text-base font-semibold">{receipt.amount}</p>
        </div>

        <dl className="mt-4 divide-y divide-white/30 border-t border-white/30 text-xs font-instrument">
          <div className="flex justify-between py-2">
            <dt className="text-white/80">Mission</dt>
            <dd className="font-medium">{receipt.mission}</dd>
          </div>
          <div className="flex justify-between py-2">
            <dt className="text-white/80">Prestataire</dt>
            <dd className="font-medium">{receipt.provider}</dd>
          </div>
          <div className="flex justify-between py-2">
            <dt className="text-white/80">Date</dt>
            <dd className="font-medium">{receipt.date}</dd>
          </div>
          <div className="flex justify-between py-2">
            <dt className="text-white/80">Référence</dt>
            <dd className="font-mono">{receipt.reference}</dd>
          </div>
        </dl>

        <div className="mt-4 flex items-start gap-3 rounded-xl bg-white p-3 text-xs text-[#047857] font-instrument">
          <ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#047857]" aria-hidden="true" />
          <span>Preuve de dépôt enregistrée · Protection acheteur active</span>
        </div>
      </section>

      <div className="mt-auto flex flex-col gap-3 pt-8">
        <Link
          to={`/missions/${id}`}
          className="flex min-h-[52px] items-center justify-center rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md"
        >
          Suivre la mission
        </Link>
        {/* Téléchargement du reçu à brancher quand le serveur génère le PDF */}
        <button
          type="button"
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-base font-medium text-[#0F172A] font-instrument"
        >
          <Download size={18} aria-hidden="true" />
          Enregistrer le reçu
        </button>
      </div>
    </main>
  );
}