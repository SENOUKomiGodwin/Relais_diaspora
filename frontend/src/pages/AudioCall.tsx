import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Mic, MicOff, Phone, PhoneOff, ShieldCheck } from "lucide-react";
import { Room, RoomEvent, Track } from "livekit-client";
import { api, ApiError } from "../api/client";
import { missionTitle, missionType, type Mission } from "../lib/missions";

type Phase = "loading" | "connected" | "ended" | "error";

function formatDuration(total: number) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 403) return "Vous ne participez pas à cette mission.";
    if (err.status === 409) return "Cette mission ne peut plus recevoir d'appel.";
    if (err.status === 503) return "Le service d'appel n'est pas configuré.";
    return err.message || "Impossible de démarrer l'appel.";
  }
  return "Impossible de démarrer l'appel.";
}

const TYPE_LABELS: Record<string, string> = {
  course: "Course",
  service: "Service à domicile",
  maison: "Entretien de maison",
  construction: "Construction",
};

export default function AudioCall() {
  const { id } = useParams<{ id: string }>();
  const missionId = id ?? "";
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [peerJoined, setPeerJoined] = useState(false);
  const [peerName, setPeerName] = useState<string | null>(null);
  const [mission, setMission] = useState<Mission | null>(null);

  const roomRef = useRef<Room | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Connexion : jeton LiveKit puis salle — une seule fois par visite.
  useEffect(() => {
    if (!missionId) return;
    let cancelled = false;
    let room: Room | null = null;

    async function start() {
      try {
        const [tokenRes, missionRes] = await Promise.allSettled([
          api.post("/missions/{id}/call-token", { params: { id: missionId } }),
          api.get("/missions/{id}", { params: { id: missionId } }),
        ]);
        if (missionRes.status === "fulfilled") setMission(missionRes.value.data.data ?? null);
        if (tokenRes.status === "rejected") throw tokenRes.reason;

        const payload = (tokenRes.value.data as { data?: { token?: string; url?: string } })
          .data;
        if (!payload?.token || !payload.url) {
          throw new ApiError(0, "Réponse d'appel invalide.");
        }

        room = new Room();
        roomRef.current = room;

        room.on(RoomEvent.TrackSubscribed, (track) => {
          if (track.kind === Track.Kind.Audio && audioRef.current) {
            track.attach(audioRef.current);
            void audioRef.current.play().catch(() => undefined);
          }
        });
        room.on(RoomEvent.TrackUnsubscribed, (track) => {
          track.detach();
        });
        room.on(RoomEvent.ParticipantConnected, (participant) => {
          setPeerJoined(true);
          setPeerName(participant.name || participant.identity || null);
        });
        room.on(RoomEvent.ParticipantDisconnected, () => {
          setPeerJoined(false);
          setPeerName(null);
        });
        room.on(RoomEvent.Disconnected, () => {
          if (!cancelled) setPhase("ended");
        });

        await room.connect(payload.url, payload.token);
        try {
          await room.localParticipant.setMicrophoneEnabled(true);
        } catch {
          // Micro refusé : l'appel reste possible en écoute seule.
          setMuted(true);
        }
        if (!cancelled) {
          setPhase("connected");
          setSeconds(0);
        }
      } catch (err) {
        if (!cancelled) {
          setError(errorMessage(err));
          setPhase("error");
        }
      }
    }

    void start();
    return () => {
      cancelled = true;
      roomRef.current = null;
      void room?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missionId]);

  // Chronomètre une fois l'appel connecté.
  useEffect(() => {
    if (phase !== "connected") return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [phase]);

  async function toggleMute() {
    const room = roomRef.current;
    if (!room) return;
    const next = !muted;
    try {
      await room.localParticipant.setMicrophoneEnabled(!next);
      setMuted(next);
    } catch {
      setMuted((m) => !m);
    }
  }

  function hangup() {
    void roomRef.current?.disconnect();
    roomRef.current = null;
    setPhase("ended");
  }

  const type = missionType(mission ?? undefined);
  const title = missionTitle(mission ?? undefined);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center bg-[#9A4B2B] px-6 pb-10 pt-8 text-white md:max-w-2xl lg:max-w-3xl">
      <audio ref={audioRef} autoPlay />

      {phase !== "error" && (
        <span className="flex items-center gap-2 rounded-full border border-white/40 bg-white/10 px-4 py-2 text-xs font-medium font-instrument">
          <ShieldCheck size={14} aria-hidden="true" />
          Appel sécurisé · Numéro masqué
        </span>
      )}
      <p className="mt-2 text-[11px] uppercase tracking-wide text-white/80 font-instrument">
        Mission #{missionId}
        {type ? ` · ${TYPE_LABELS[type] ?? type}` : ""}
      </p>

      {phase === "loading" && (
        <div className="mt-24 flex flex-col items-center gap-4" aria-busy="true">
          <span className="flex h-40 w-40 items-center justify-center rounded-full border-4 border-white/40">
            <Phone size={40} className="animate-pulse text-white/80" aria-hidden="true" />
          </span>
          <p className="text-sm text-white/80 font-instrument">Connexion à l'appel…</p>
        </div>
      )}

      {phase === "error" && (
        <div className="mt-20 flex w-full flex-col items-center gap-4 text-center">
          <p role="alert" className="max-w-xs rounded-2xl bg-white px-5 py-4 text-sm text-[#B91C1C] font-instrument">
            {error}
          </p>
          <Link
            to={`/missions/${missionId}/chat`}
            className="flex min-h-[48px] items-center justify-center rounded-xl border border-white/60 px-6 text-sm font-medium text-white font-instrument"
          >
            Retour à la discussion
          </Link>
        </div>
      )}

      {(phase === "connected" || phase === "ended") && (
        <>
          <div className="relative mt-14">
            <span className="flex h-40 w-40 items-center justify-center rounded-full border-4 border-white bg-white/10">
              <Phone size={44} aria-hidden="true" />
            </span>
            {peerJoined && (
              <span
                aria-label="Participant connecté"
                className="absolute bottom-2 right-2 h-5 w-5 rounded-full border-2 border-white bg-[#047857]"
              />
            )}
          </div>

          <h1 className="mt-6 font-jakarta text-2xl font-semibold">
            {peerJoined ? (peerName ?? "Participant connecté") : "En attente de l'autre participant…"}
          </h1>
          <p className="mt-1 text-sm text-white/80 font-instrument">
            {phase === "ended" ? "Appel terminé" : title !== "Mission" ? title : "Appel audio"}
          </p>
          {phase === "connected" && (
            <p className="mt-4 font-jakarta text-2xl font-semibold tabular-nums" aria-live="off">
              {formatDuration(seconds)}
            </p>
          )}

          <p className="mt-6 max-w-xs rounded-2xl bg-white px-5 py-4 text-center text-sm text-[#B91C1C] font-instrument">
            Vos numéros personnels restent privés. Restez dans l'application pour vos échanges.
          </p>

          <div className="mt-auto flex w-full items-end justify-around pt-12">
            {phase === "connected" && (
              <button
                type="button"
                onClick={() => void toggleMute()}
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
            )}

            <Link
              to={`/missions/${missionId}/chat`}
              onClick={hangup}
              className="flex flex-col items-center gap-2 text-xs font-instrument"
            >
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#B91C1C] text-white shadow-lg">
                <PhoneOff size={28} aria-hidden="true" />
              </span>
              {phase === "ended" ? "Retour" : "Raccrocher"}
            </Link>

            {phase === "connected" && <span className="w-16" aria-hidden="true" />}
          </div>
        </>
      )}
    </main>
  );
}
