import { useState, type ReactElement } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Camera, Lock, MessageSquare, Tag } from "lucide-react";

type Kind = "offre" | "chantier" | "paiement" | "message";

type Notification = {
  id: string;
  kind: Kind;
  title: string;
  body: string;
  time: string;
  group: "today" | "week";
  read: boolean;
};

// Données de démonstration, remplacées par GET /api/v1/notifications à l'étape suivante
const initial: Notification[] = [
  {
    id: "1",
    kind: "offre",
    title: "Nouvelle offre reçue",
    body: "Kossi Mensah propose 25 000 FCFA sous 24 h pour « Courses pour la famille ».",
    time: "09:15",
    group: "today",
    read: false,
  },
  {
    id: "2",
    kind: "chantier",
    title: "Photo de chantier ajoutée",
    body: "Étape 2/3 prête à être validée sur « Villa familiale — Agoè ».",
    time: "08:40",
    group: "today",
    read: false,
  },
  {
    id: "3",
    kind: "paiement",
    title: "Paiement en séquestre",
    body: "25 000 FCFA sécurisés pour la mission #12.",
    time: "18 juin",
    group: "week",
    read: true,
  },
  {
    id: "4",
    kind: "message",
    title: "Nouveau message",
    body: "Kossi Mensah : « Bien reçu, je vous tiens au courant ici. »",
    time: "17 juin",
    group: "week",
    read: true,
  },
];

const styles: Record<Kind, { icon: ReactElement; iconBg: string; cardBg: string; border: string }> = {
  offre: {
    icon: <Tag size={18} aria-hidden="true" />,
    iconBg: "bg-[#1E40AF] text-white",
    cardBg: "bg-[#EFF6FF]",
    border: "border-[#BFDBFE]",
  },
  chantier: {
    icon: <Camera size={18} aria-hidden="true" />,
    iconBg: "bg-[#9A4B2B] text-white",
    cardBg: "bg-[#FFF1EC]",
    border: "border-[#FECACA]",
  },
  paiement: {
    icon: <Lock size={18} aria-hidden="true" />,
    iconBg: "bg-[#ECFDF5] text-[#047857]",
    cardBg: "bg-white",
    border: "border-[#E2E8F0]",
  },
  message: {
    icon: <MessageSquare size={18} aria-hidden="true" />,
    iconBg: "bg-[#F1F5F9] text-[#334155]",
    cardBg: "bg-white",
    border: "border-[#E2E8F0]",
  },
};

export default function Notifications() {
  const [items, setItems] = useState<Notification[]>(initial);

  function markAllRead() {
    // Branchement à l'API à l'étape suivante : marquer les notifications comme lues
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  const today = items.filter((n) => n.group === "today");
  const week = items.filter((n) => n.group === "week");

  function renderGroup(label: string, list: Notification[]) {
    if (list.length === 0) return null;
    return (
      <section className="mt-6">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">{label}</h2>
        <ul className="mt-3 flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-4 xl:grid-cols-3">
          {list.map((n) => {
            const s = styles[n.kind];
            return (
              <li
                key={n.id}
                className={`flex gap-3 rounded-2xl border p-4 ${s.cardBg} ${s.border} ${n.read ? "opacity-80" : ""}`}
              >
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${s.iconBg}`}>
                  {s.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-jakarta text-sm font-semibold text-[#0F172A]">{n.title}</p>
                    <span className="shrink-0 text-xs text-[#64748B] font-instrument">{n.time}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B] font-instrument">{n.body}</p>
                </div>
                {!n.read && (
                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#1E40AF]">
                    <span className="sr-only">Non lue</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-5xl lg:px-10">
      <header className="flex items-center justify-between pb-2">
        <div className="flex items-center gap-3">
          <Link to="/accueil" aria-label="Retour" className="text-[#0F172A]">
            <ArrowLeft size={18} />
          </Link>
          <h1 className="font-jakarta text-xl font-semibold text-[#0F172A]">Notifications</h1>
        </div>
        <button type="button" onClick={markAllRead} className="text-sm font-medium text-[#9A4B2B] font-instrument">
          Tout lire
        </button>
      </header>

      {renderGroup("Aujourd'hui", today)}
      {renderGroup("Cette semaine", week)}

      {items.length === 0 && (
        <p className="mt-10 text-center text-sm text-[#64748B] font-instrument">
          Aucune notification pour le moment.
        </p>
      )}
    </main>
  );
}