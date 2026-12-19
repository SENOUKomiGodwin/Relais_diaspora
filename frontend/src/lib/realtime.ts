import Echo from "laravel-echo";
import Pusher from "pusher-js";
import { getToken } from "../api/client";
import type { ChatMessage } from "./missions";

/**
 * Temps réel Reverb (protocole Pusher) via Laravel Echo.
 *
 * - Le serveur Reverb est exposé par Nginx sous `/app/` (même origine
 *   que la PWA) ; Echo s'y connecte en WebSocket.
 * - Les canaux privés `private-mission.{id}` sont autorisés par
 *   `POST /api/v1/broadcasting/auth` (Sanctum, Bearer).
 * - La clé applicative Reverb est PUBLIQUE par conception (protocole
 *   Pusher) : `VITE_REVERB_APP_KEY` doit être égal à `REVERB_APP_KEY`.
 *   Le repli reprend la valeur de `.env` du dépôt.
 * - Événements écoutés : `message.sent` (payload = Message) et
 *   `mission.status_changed` (payload = { status, step }).
 */

// pusher-js est requis par le connecteur « reverb » d'Echo.
(window as unknown as { Pusher: typeof Pusher }).Pusher = Pusher;

export const REVERB_APP_KEY =
  (import.meta.env.VITE_REVERB_APP_KEY as string | undefined) ||
  "8b1afed76cdd6f18a9f7d7df1bc590f37b0d879741771f95";

export type MissionStatusPayload = {
  status: string;
  step?: { status?: string; note?: string | null; created_at?: string };
};

export type CallRequestedPayload = {
  caller: { id: string; pseudo: string; role: string };
};

export type MissionRealtimeHandlers = {
  onMessage?: (message: ChatMessage) => void;
  onStatusChanged?: (payload: MissionStatusPayload) => void;
  onCallRequested?: (payload: CallRequestedPayload) => void;
};

type Subscription = {
  stop: () => void;
};

let echo: Echo<"reverb"> | null = null;
let refCount = 0;

function ensureEcho(): Echo<"reverb"> | null {
  if (echo) return echo;
  const token = getToken();
  if (!token) return null;

  const port = window.location.port ? Number(window.location.port) : undefined;
  const secure = window.location.protocol === "https:";

  echo = new Echo<"reverb">({
    broadcaster: "reverb",
    key: REVERB_APP_KEY,
    wsHost: window.location.hostname,
    wsPort: port ?? (secure ? 443 : 80),
    wssPort: 443,
    forceTLS: secure,
    enabledTransports: ["ws", "wss"],
    authEndpoint: "/api/v1/broadcasting/auth",
    auth: { headers: { Authorization: `Bearer ${token}` } },
  });
  return echo;
}

/**
 * Abonne le canal privé `mission.{id}`. Renvoie une fonction de
 * désabonnement ; sans jeton ou sans canal, aucun abonnement n'est
 * créé (le chat reste utilisable en repli sur le polling GET).
 */
export function subscribeMission(
  missionId: string,
  handlers: MissionRealtimeHandlers,
): Subscription {
  const instance = ensureEcho();
  if (!instance) return { stop: () => undefined };

  refCount += 1;
  const channel = instance.private(`mission.${missionId}`);
  const bound: Array<[string, (payload: never) => void]> = [];

  const wrap =
    <T>(fn: ((payload: T) => void) | undefined) =>
    (payload: unknown) => {
      if (fn) fn(payload as T);
    };

  if (handlers.onMessage) {
    const cb = wrap<ChatMessage>(handlers.onMessage);
    channel.listen(".message.sent", cb);
    bound.push([".message.sent", cb]);
  }
  if (handlers.onStatusChanged) {
    const cb = wrap<MissionStatusPayload>(handlers.onStatusChanged);
    channel.listen(".mission.status_changed", cb);
    bound.push([".mission.status_changed", cb]);
  }
  if (handlers.onCallRequested) {
    const cb = wrap<CallRequestedPayload>(handlers.onCallRequested);
    channel.listen(".call.requested", cb);
    bound.push([".call.requested", cb]);
  }

  let stopped = false;
  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      refCount = Math.max(0, refCount - 1);
      for (const [event, cb] of bound) {
        channel.stopListening(event, cb as (payload: ChatMessage) => void);
      }
      instance.leave(`mission.${missionId}`);
      if (refCount === 0) {
        instance.disconnect();
        echo = null;
      }
    },
  };
}
