<?php

namespace App\Domains\Requests\Application;

use App\Domains\Requests\Application\Events\MissionStatusChanged;
use App\Domains\Requests\Domain\MissionStateMachine;
use App\Models\Mission;
use App\Models\MissionStep;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/**
 * Cas d'usage : l'intervenant saisit le code de remise.
 *
 * Succès : mission `livree` (via la machine à états, canal
 * `delivery_code`), `delivered_at` renseigné, hash effacé (usage
 * unique), étape créée — le tout dans une transaction verrouillée.
 *
 * Échecs : code faux ou expiré → 422 et compteur +1 ; au-delà de
 * `delivery_code.max_attempts` → 429 et le code est invalidé (le
 * client doit en générer un autre). Le code n'est jamais comparé
 * en clair et jamais journalisé.
 *
 * Les échecs sont COMMITÉS (le compteur doit survivre) : la
 * transaction renvoie un résultat, l'exception HTTP est levée
 * après coup — jamais `abort()` à l'intérieur.
 */
class ValidateDeliveryCode
{
    public function handle(Mission $mission, User $provider, string $code): Mission
    {
        /** @var array{ok: bool, mission?: Mission, step?: MissionStep, error?: array{status: int, message: string}} $result */
        $result = DB::transaction(function () use ($mission, $provider, $code) {
            $locked = Mission::whereKey($mission->id)->lockForUpdate()->firstOrFail();

            if (! MissionStateMachine::allowsDelivery($locked->status)) {
                abort(409, 'Cette mission ne peut pas être marquée livrée.');
            }

            $maxAttempts = DeliveryCodeConfig::maxAttempts();

            // Filet de sécurité : le code est invalidé dès que le
            // quota d'essais est atteint — il ne reste plus rien à
            // deviner.
            if ($locked->delivery_code_attempts >= $maxAttempts) {
                $this->invalidate($locked);

                return ['ok' => false, 'error' => ['status' => 429, 'message' => 'Trop de tentatives : le code a été invalidé, demandez-en un nouveau.']];
            }

            $valid = $locked->delivery_code_hash !== null
                && $locked->delivery_code_expires_at !== null
                && $locked->delivery_code_expires_at->isFuture()
                && Hash::check($code, $locked->delivery_code_hash);

            if (! $valid) {
                $locked->increment('delivery_code_attempts');

                if ($locked->delivery_code_attempts >= $maxAttempts) {
                    $this->invalidate($locked);

                    return ['ok' => false, 'error' => ['status' => 429, 'message' => 'Trop de tentatives : le code a été invalidé, demandez-en un nouveau.']];
                }

                return ['ok' => false, 'error' => ['status' => 422, 'message' => 'Code de remise invalide ou expiré.']];
            }

            $locked->forceFill([
                'status' => 'livree',
                'delivered_at' => now(),
                // Usage unique : le hash est effacé, un code déjà
                // utilisé ne peut plus jamais être représenté.
                'delivery_code_hash' => null,
                'delivery_code_expires_at' => null,
            ])->save();

            /** @var MissionStep $step */
            $step = $locked->steps()->create([
                'status' => 'livree',
                'actor_id' => $provider->id,
            ]);

            return ['ok' => true, 'mission' => $locked->fresh(), 'step' => $step];
        });

        if (! $result['ok']) {
            $error = $result['error'];

            if ($error['status'] === 429) {
                abort(429, $error['message']);
            }

            throw ValidationException::withMessages(['code' => $error['message']]);
        }

        /** @var Mission $missionModel */
        $missionModel = $result['mission'];
        /** @var MissionStep $step */
        $step = $result['step'];

        // Diffusion après commit, étape `livree` comme les autres.
        event(new MissionStatusChanged($step->load(['actor', 'files']), 'livree'));

        return $missionModel->load(['client', 'provider', 'offer.provider', 'request.client', 'request.items', 'request.mission', 'steps.actor', 'steps.files']);
    }

    /** Invalide le code sans toucher au reste de la mission. */
    private function invalidate(Mission $mission): void
    {
        $mission->forceFill([
            'delivery_code_hash' => null,
            'delivery_code_expires_at' => null,
        ])->save();
    }
}
