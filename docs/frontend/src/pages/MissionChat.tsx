import { useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Phone, Send, TriangleAlert } from "lucide-react";

type Message = {
  id: number;
  from: "other" | "me" | "blocked";
  body: string;
  time?: string;
};

// Données de démonstration, remplacées par GET /api/v1/missions/{id}/messages à l'étape suivante
const initialMessages: Message[] = [
  { id: 1, from: "other", body: "Bonjour Akouvi, je prépare les courses pour votre famille.", time: "09:12" },
  { id: 2, from: "me", body: "Merci Kossi ! Pensez à joindre une photo du reçu, s'il vous plaît.", time: "09:14" },
  { id: 3, from: "other", body: "Bien reçu, je vous tiens au courant ici.", time: "09:15" },
  { id: 4, from: "blocked", body: "Poursuivez vos échanges dans l'application." },
];

export default function MissionChat() {
  const { id } = useParams();
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [draft, setDraft] = useState("");
  // Compteur simple pour les identifiants locaux (crypto.randomUUID n'est pas disponible partout)
  const nextId = useRef(initialMessages.length + 1);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    // Branchement à l'API à l'étape suivante : POST /api/v1/missions/{id}/messages
    // En cas de 422 contact_bloque, le serveur renverra l'alerte rouge
    setMessages((prev) => [
      ...prev,
      { id: nextId.current++, from: "me", body: text, time: "maintenant" },
    ]);
    setDraft("");
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white">
      <header className="flex items-center justify-between border-b border-[#0F172A] px-5 pb-4 pt-6">
        <div className="flex items-center gap-3">
          <Link to={`/missions/${id}`} aria-label="Retour" className="text-[#0F172A]">
            <ArrowLeft size={20} />
          </Link>
          <div>
            <p className="font-jakarta text-base font-semibold text-[#0F172A]">Kossi Mensah</p>
            <p className="text-xs text-[#64748B] font-instrument">Mission #{id} · Courses</p>
          </div>
        </div>
        <Link
          to={`/missions/${id}/audio-call`}
          aria-label="Appeler"
          className="text-[#0F172A]"
        >
          <Phone size={20} aria-hidden="true" />
        </Link>
      </header>

      <p className="mt-4 text-center text-xs font-semibold uppercase tracking-wide text-[#64748B] font-instrument">
        Aujourd'hui
      </p>

      <ul className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
        {messages.map((m) => {
          if (m.from === "blocked") {
            return (
              <li
                key={m.id}
                role="alert"
                className="flex gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 shadow-sm"
              >
                <TriangleAlert size={20} className="mt-0.5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                <div>
                  <p className="font-jakarta text-sm font-semibold text-[#B91C1C]">
                    Contact masqué — Échange interdit
                  </p>
                  <p className="mt-1 text-xs text-[#B91C1C] font-instrument">{m.body}</p>
                </div>
              </li>
            );
          }

          const mine = m.from === "me";
          return (
            <li
              key={m.id}
              className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm font-instrument ${
                mine
                  ? "self-end rounded-br-md bg-[#9A4B2B] text-white"
                  : "self-start rounded-bl-md bg-[#E2E8F0] text-[#0F172A]"
              }`}
            >
              <p>{m.body}</p>
              {m.time && (
                <p className={`mt-1 text-right text-xs ${mine ? "text-white/80" : "text-[#64748B]"}`}>
                  {m.time}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <form onSubmit={handleSubmit} className="flex items-center gap-3 border-t border-[#E2E8F0] px-5 py-4">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Votre message..."
          maxLength={2000}
          className="min-h-[48px] flex-1 rounded-xl border border-[#0F172A] bg-white px-4 font-instrument text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Envoyer"
          className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F172A] text-white"
        >
          <Send size={18} aria-hidden="true" />
        </button>
      </form>
    </main>
  );
}