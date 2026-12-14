import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Mic, MicOff, PhoneOff, ShieldCheck, Volume2 } from "lucide-react";

// Photo de démonstration : doit être dans public/kossi.jpg
const avatar = "/kossi.jpg";

function formatDuration(total: number) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function AudioCall() {
  const { id } = useParams();
  // Démarre à 00:00 : l'appel vient d'être lancé
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);

  // Chronomètre de l'appel
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center bg-[#9A4B2B] px-6 pb-10 pt-8 text-white md:max-w-2xl lg:max-w-3xl">
      <span className="flex items-center gap-2 rounded-full border border-white/40 bg-white/10 px-4 py-2 text-xs font-medium font-instrument">
        <ShieldCheck size={14} aria-hidden="true" />
        Appel sécurisé · Numéro masqué
      </span>
      <p className="mt-2 text-[11px] uppercase tracking-wide text-white/80 font-instrument">
        Mission #{id} · Courses
      </p>

      <div className="relative mt-16">
        <img
          src={avatar}
          alt="Photo de Kossi Mensah"
          className="h-40 w-40 rounded-full border-4 border-white object-cover"
        />
        <span
          aria-label="En ligne"
          className="absolute bottom-2 right-2 h-5 w-5 rounded-full border-2 border-white bg-[#047857]"
        />
      </div>

      <h1 className="mt-6 font-jakarta text-2xl font-semibold">Kossi Mensah</h1>
      <p className="mt-1 text-sm text-white/80 font-instrument">Intervenant vérifié · Lomé</p>
      <p className="mt-4 font-jakarta text-2xl font-semibold tabular-nums" aria-live="off">
        {formatDuration(seconds)}
      </p>

      <p className="mt-6 max-w-xs rounded-2xl bg-white px-5 py-4 text-center text-sm text-[#B91C1C] font-instrument">
        Vos numéros personnels restent privés. Restez dans l'application pour vos échanges.
      </p>

      <div className="mt-auto flex w-full items-end justify-around pt-12">
        <button
          type="button"
          onClick={() => setMuted((v) => !v)}
          aria-pressed={muted}
          className="flex flex-col items-center gap-2 text-xs font-instrument"
        >
          <span
            className={`flex h-16 w-16 items-center justify-center rounded-full ${
              muted ? "bg-white text-[#9A4B2B]" : "bg-white/20 text-white"
            }`}
          >
            {muted ? <MicOff size={24} aria-hidden="true" /> : <Mic size={24} aria-hidden="true" />}
          </span>
          Micro
        </button>

        <Link to={`/missions/${id}/chat`} className="flex flex-col items-center gap-2 text-xs font-instrument">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#B91C1C] text-white shadow-lg">
            <PhoneOff size={28} aria-hidden="true" />
          </span>
          Raccrocher
        </Link>

        <button
          type="button"
          onClick={() => setSpeaker((v) => !v)}
          aria-pressed={speaker}
          className="flex flex-col items-center gap-2 text-xs font-instrument"
        >
          <span
            className={`flex h-16 w-16 items-center justify-center rounded-full ${
              speaker ? "bg-white text-[#9A4B2B]" : "bg-white/20 text-white"
            }`}
          >
            <Volume2 size={24} aria-hidden="true" />
          </span>
          Haut-parleur
        </button>
      </div>
    </main>
  );
}