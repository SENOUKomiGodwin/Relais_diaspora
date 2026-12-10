<?php

namespace App\Domains\Calls\Application;

use App\Domains\Calls\Domain\LiveKitJwt;
use App\Models\CallSession;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

/**
 * Cas d'usage : webhook public LiveKit (POST /webhooks/livekit).
 *
 * Vérification selon la documentation officielle
 * (livekit/protocol `webhook/verifier.go`, consultée pour J7) :
 * l'en-tête `Authorization` contient un JWT HS256 signé avec le
 * secret API ; le claim `sha256` doit égaler base64(SHA256(corps
 * brut)) — comparaison en temps constant. Signature invalide →
 * 401, rien n'est modifié ni journalisé en base.
 *
 * Seul `room_finished` a un effet : `call_sessions.ended_at` est
 * renseigné pour la salle correspondante. Les autres événements
 * sont acquittés 200 sans effet (pas d'enregistrement audio,
 * T12 : seules les bornes de session sont consignées).
 */
class ProcessLiveKitWebhook
{
    /**
     * @return array{received: bool, ignored?: bool}
     */
    public function handle(Request $request): array
    {
        $rawBody = $request->getContent();
        $token = (string) $request->header('Authorization', '');

        $apiKey = (string) config('services.livekit.api_key');
        $secret = (string) config('services.livekit.api_secret');

        $claims = LiveKitJwt::verifyWebhookToken($token, $apiKey, $secret, $rawBody);
        abort_if($claims === null, 401, 'Signature LiveKit invalide.');

        $payload = json_decode($rawBody, true);
        abort_unless(is_array($payload), 422, 'Corps webhook invalide.');

        $event = $payload['event'] ?? null;
        $roomName = $payload['room']['name'] ?? null;

        if ($event !== 'room_finished' || ! is_string($roomName) || $roomName === '') {
            return ['received' => true, 'ignored' => true];
        }

        CallSession::where('room_name', $roomName)
            ->whereNull('ended_at')
            ->update(['ended_at' => now()]);

        Log::info('Webhook LiveKit room_finished', ['room' => $roomName]);

        return ['received' => true];
    }
}
