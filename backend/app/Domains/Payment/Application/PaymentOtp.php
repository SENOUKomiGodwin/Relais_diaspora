<?php

namespace App\Domains\Payment\Application;

use App\Domains\Payment\Domain\PaymentStatus;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

/**
 * OTP de paiement simulé — distinct de l'OTP de connexion
 * (`OtpService`), qui est par utilisateur. Ici le code est
 * rattaché à un PAIEMENT et à une FINALITÉ :
 *
 * - `release`  : le client valide la remise (séquestre →
 *                versement_envoye) ;
 * - `receipt`  : l'intervenant confirme la réception
 *                (attente_confirmation → cloture).
 *
 * Le code à 6 chiffres est généré côté serveur, stocké HACHÉ
 * dans le cache (Redis en production) avec la durée de vie
 * `otp.ttl_minutes` — jamais en clair, jamais journalisé hors
 * des environnements local/testing (comme OtpService). L'API
 * ne le renvoie jamais : en réel il partirait par SMS.
 */
final class PaymentOtp
{
    public const PURPOSE_RELEASE = 'release';

    public const PURPOSE_RECEIPT = 'receipt';

    /**
     * Génère et stocke l'OTP adapté à l'état courant du
     * paiement. 409 si l'état n'attend aucune confirmation.
     */
    public function issue(Payment $payment, User $user): void
    {
        $purpose = $this->purposeFor($payment, $user);

        $code = str_pad((string) random_int(0, 999_999), 6, '0', STR_PAD_LEFT);

        Cache::put(
            $this->key($payment, $purpose),
            Hash::make($code),
            now()->addMinutes(PaymentConfig::otpTtlMinutes()),
        );

        if (app()->environment(['local', 'testing'])) {
            Log::info("OTP paiement {$purpose} pour le paiement {$payment->id} : {$code}");
        }
    }

    /**
     * Vérifie le code pour la finalité attendue à l'état courant.
     * Usage unique : le hash est effacé après succès.
     */
    public function verify(Payment $payment, User $user, string $code): void
    {
        $purpose = $this->purposeFor($payment, $user);
        $key = $this->key($payment, $purpose);

        $hash = Cache::get($key);
        if (! is_string($hash) || ! Hash::check($code, $hash)) {
            throw ValidationException::withMessages([
                'otp' => 'Code de confirmation invalide ou expiré.',
            ]);
        }

        Cache::forget($key);
    }

    /**
     * Finalité OTP attendue selon l'état du paiement et le rôle
     * de l'utilisateur. 403 si ce n'est pas son rôle, 409 si
     * l'état n'attend aucune confirmation.
     */
    private function purposeFor(Payment $payment, User $user): string
    {
        return match ($payment->status) {
            PaymentStatus::Sequestre => $this->requireRole($payment, $user, 'client', self::PURPOSE_RELEASE),
            PaymentStatus::AttenteConfirmation => $this->requireRole($payment, $user, 'provider', self::PURPOSE_RECEIPT),
            default => abort(409, 'Ce paiement n\'attend aucune confirmation.'),
        };
    }

    private function requireRole(Payment $payment, User $user, string $role, string $purpose): string
    {
        $mission = $payment->mission;
        $expectedId = $role === 'client' ? $mission->client_id : $mission->provider_id;

        abort_if($user->id !== $expectedId, 403, 'Seul le '.($role === 'client' ? 'client' : 'intervenant').' concerné peut confirmer ce paiement.');

        return $purpose;
    }

    private function key(Payment $payment, string $purpose): string
    {
        return "payotp:{$payment->id}:{$purpose}";
    }
}
