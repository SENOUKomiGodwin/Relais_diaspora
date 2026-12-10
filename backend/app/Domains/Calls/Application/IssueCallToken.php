<?php

namespace App\Domains\Calls\Application;

use App\Domains\Calls\Application\Events\CallRequested;
use App\Domains\Calls\Domain\LiveKitJwt;
use App\Models\CallSession;
use App\Models\Mission;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Cas d'usage : le participant d'une mission active demande un
 * jeton d'appel audio (POST /missions/{id}/call-token).
 *
 * - la policy a déjà vérifié participant + état actif ;
 * - UNE salle par mission : `call_sessions` sans `ended_at` —
 *   le premier demandeur la crée (nom = UUID non devinable),
 *   l'autre la rejoint ;
 * - le jeton LiveKit (HS256, 5 min) porte `sub` = id utilisateur,
 *   `name` = pseudonyme, droits audio seulement — jamais de
 *   numéro, e-mail ni donnée personnelle ;
 * - `CallRequested` n'est diffusé qu'à la CRÉATION de la salle
 *   (« appel entrant »), jamais aux demandes suivantes.
 */
class IssueCallToken
{
    /**
     * @return array{token: string, url: string, room: string, expires_in: int}
     */
    public function handle(Mission $mission, User $user): array
    {
        // Appel possible tant que la mission est ACTIVE : de
        // `attribuee` à `livree` (le règlement J6 ne coupe pas
        // forcément le contact). `confirmee`/`annulee` → 409.
        abort_if(
            in_array($mission->status->value, ['confirmee', 'annulee'], true),
            409,
            'Cette mission ne peut plus recevoir d\'appel.',
        );

        $apiKey = (string) config('services.livekit.api_key');
        $secret = (string) config('services.livekit.api_secret');
        $url = (string) config('services.livekit.url');
        abort_if($apiKey === '' || $secret === '' || $url === '', 503, 'Service d\'appel non configuré.');

        // Salle active existante ou création — dans une transaction
        // pour éviter deux sessions concurrentes sur la même mission.
        [$session, $created] = DB::transaction(function () use ($mission, $user) {
            $existing = CallSession::where('mission_id', $mission->id)
                ->whereNull('ended_at')
                ->orderByDesc('started_at')
                ->lockForUpdate()
                ->first();

            if ($existing !== null) {
                return [$existing, false];
            }

            /** @var CallSession $session */
            $session = CallSession::create([
                'id' => (string) Str::uuid(),
                'mission_id' => $mission->id,
                'room_name' => (string) Str::uuid(),
                'started_by' => $user->id,
                'started_at' => now(),
            ]);

            return [$session, true];
        });

        if ($created) {
            event(new CallRequested($mission, $user->id, $user->pseudo, $user->role->value));
        }

        return [
            'token' => LiveKitJwt::issueAccessToken($apiKey, $secret, $user->id, $user->pseudo, $session->room_name),
            'url' => $url,
            'room' => $session->room_name,
            'expires_in' => LiveKitJwt::ACCESS_TOKEN_TTL_SECONDS,
        ];
    }
}
