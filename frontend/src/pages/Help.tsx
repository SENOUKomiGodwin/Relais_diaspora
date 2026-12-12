import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronDown, Headset } from "lucide-react";

const faqs = [
  {
    id: "sequestre",
    question: "Comment fonctionne le séquestre ?",
    // Formulation alignée sur le cahier des charges : les fonds sont versés après confirmation de réception
    answer:
      "Votre paiement est conservé en sécurité jusqu'à la confirmation de la réception de la mission. Il est ensuite versé à l'intervenant. En cas de problème, vous pouvez signaler la mission : les fonds sont alors gelés jusqu'à résolution.",
  },
  {
    id: "numeros",
    question: "Pourquoi les numéros sont-ils masqués ?",
    answer:
      "Pour protéger la vie privée de chacun et garder les échanges dans l'application. Les appels audio passent par l'application, sans afficher de numéro. Ce masquage concerne les appels de l'application : il ne s'applique pas aux numéros que vous communiquez vous-même.",
  },
];

export default function Help() {
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [openFaq, setOpenFaq] = useState<string | null>("sequestre");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-5xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to="/accueil" aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Aide & Confidentialité</h1>
      </header>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
          Confidentialité & sécurité
        </h2>
        <div className="mt-3 divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0]">
          <div className="flex items-center justify-between p-4">
            <div>
              <p className="font-jakarta text-sm font-semibold text-[#0F172A]">Masquage du numéro</p>
              <p className="mt-1 text-xs text-[#64748B] font-instrument">Toujours actif lors des appels audio de l'application</p>
            </div>
            <span className="rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-medium text-[#047857] font-instrument">
              Actif
            </span>
          </div>

          <label className="flex cursor-pointer items-center justify-between p-4">
            <div>
              <p className="font-jakarta text-sm font-semibold text-[#0F172A]">Alertes par e-mail</p>
              <p className="mt-1 text-xs text-[#64748B] font-instrument">Nouvelles offres et preuves reçues</p>
            </div>
            {/* Préférence non encore enregistrée côté API : à brancher avec PUT /api/v1/profile */}
            <input
              type="checkbox"
              checked={emailAlerts}
              onChange={(e) => setEmailAlerts(e.target.checked)}
              className="h-5 w-5 accent-[#9A4B2B]"
            />
          </label>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
          Questions fréquentes
        </h2>
        <ul className="mt-3 flex flex-col gap-3 xl:grid xl:grid-cols-2 xl:gap-4">
          {faqs.map((f) => {
            const open = openFaq === f.id;
            return (
              <li key={f.id} className="rounded-2xl border border-[#E2E8F0] bg-white">
                <button
                  type="button"
                  onClick={() => setOpenFaq(open ? null : f.id)}
                  aria-expanded={open}
                  className="flex w-full items-center justify-between gap-3 p-4 text-left"
                >
                  <span className="font-jakarta text-sm font-semibold text-[#0F172A]">{f.question}</span>
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className={`shrink-0 text-[#0F172A] transition-transform ${open ? "rotate-180" : ""}`}
                  />
                </button>
                {open && (
                  <p className="px-4 pb-4 text-xs leading-relaxed text-[#64748B] font-instrument">{f.answer}</p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-auto pt-8">
        {/* Support : pas encore de route ni de canal défini */}
        <button
          type="button"
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-base font-medium text-[#0F172A] font-instrument"
        >
          <Headset size={18} aria-hidden="true" />
          Contacter le support
        </button>
      </div>
    </main>
  );
}