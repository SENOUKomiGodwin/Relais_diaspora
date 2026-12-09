<?php

namespace App\Domains\Payment\Application;

use App\Domains\Moderation\Application\ContactGuard;
use App\Domains\Payment\Domain\PaymentStatus;
use App\Models\Dispute;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Cas d'usage : ouverture d'un litige sur un paiement
 * (POST /payments/{id}/dispute).
 *
 * Qui peut contester, depuis quel état :
 * - le CLIENT depuis `sequestre` (les fonds sont bloqués, la
 *   remise n'est pas validée) ;
 * - le CLIENT ou l'INTERVENANT depuis `attente_confirmation`
 *   (le versement est parti, la réception est contestée).
 *
 * Le `reason` passe par ContactGuard (motif masqué si besoin,
 * `block` → 422, journalisation `detections` source_type
 * `dispute`) — le texte ORIGINAL n'est jamais conservé.
 *
 * La transition `→ litige` passe par la machine à états sous
 * `lockForUpdate`, dans la même transaction que la ligne
 * `disputes` (UN litige par paiement, contrainte UNIQUE).
 */
class OpenDispute
{
    public function __construct(private readonly ContactGuard $guard) {}

    public function handle(Payment $payment, User $user, string $reason, ?array &$warnings = null): Dispute
    {
        // Le motif est inspecté AVANT la transaction : un motif
        // bloquant rejette le litige entier et reste journalisé.
        $guarded = $this->guard->inspect($user, $reason, 'dispute');
        if ($guarded->blocked) {
            $this->guard->flush($user);
            throw ValidationException::withMessages([
                'reason' => 'Ce motif contient des coordonnées interdites.',
            ]);
        }

        $dispute = DB::transaction(function () use ($payment, $user, $guarded) {
            $locked = Payment::whereKey($payment->id)->lockForUpdate()->firstOrFail();
            $locked->loadMissing('mission');

            // Un litige par paiement : la contrainte UNIQUE le
            // garantit, on prévient proprement en 409 — avant même
            // le contrôle de rôle (l'état `litige` suffit).
            abort_if(
                Dispute::where('payment_id', $locked->id)->exists(),
                409,
                'Un litige existe déjà pour ce paiement.',
            );

            $this->ensureAllowed($locked, $user);

            $locked->forceFill(['status' => PaymentStatus::Litige->value])->save();

            return Dispute::create([
                'payment_id' => $locked->id,
                'opened_by' => $user->id,
                'reason' => $guarded->text,
                'status' => 'ouvert',
            ]);
        });

        // Rattache les détections éventuelles au litige créé.
        $this->guard->flush($user, $dispute->id);

        if ($guarded->wasMasked && $warnings !== null) {
            $warnings[] = 'reason : '.implode(', ', $guarded->labels).' masqué(s)';
        }

        return $dispute;
    }

    /** Rôle autorisé selon l'état du paiement. */
    private function ensureAllowed(Payment $payment, User $user): void
    {
        $mission = $payment->mission;
        $isClient = $user->id === $mission->client_id;
        $isProvider = $user->id === $mission->provider_id;

        $allowed = match ($payment->status) {
            PaymentStatus::Sequestre => $isClient,
            PaymentStatus::AttenteConfirmation => $isClient || $isProvider,
            default => false,
        };

        abort_unless($allowed, 403, 'Vous ne pouvez pas contester ce paiement.');
    }
}
