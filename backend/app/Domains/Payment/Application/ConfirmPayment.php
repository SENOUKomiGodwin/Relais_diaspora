<?php

namespace App\Domains\Payment\Application;

use App\Domains\Payment\Domain\PaymentStateMachine;
use App\Domains\Payment\Domain\PaymentStatus;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Cas d'usage : confirmation OTP d'un paiement
 * (POST /payments/{id}/confirm, champ `otp`).
 *
 * Deux confirmations distinctes, toujours par OTP vérifié par
 * `PaymentOtp` AVANT la transaction (le code est à usage unique) :
 *
 * - `sequestre → versement_envoye` : le CLIENT valide la remise
 *   (mission `livree` exigée) — le versement est ensuite ordonné
 *   au simulateur PSP (`/payout`) qui répondra par webhook
 *   `payout_sent` ;
 * - `attente_confirmation → cloture` : l'INTERVENANT confirme la
 *   réception — le paiement est soldé (journal `payout`) et la
 *   mission `livree` passe à `confirmee` (canal `payment` de
 *   MissionStateMachine — SEUL point d'entrée de cette
 *   transition).
 *
 * `cloture` n'est JAMAIS atteinte directement ni par un autre
 * chemin : ni `initie`, ni `attente_fonds`, ni `sequestre`, ni
 * `versement_envoye` n'y mènent — la machine à états le garantit
 * (test dédié).
 */
class ConfirmPayment
{
    public function __construct(
        private readonly PaymentOtp $otp,
        private readonly PspClient $psp,
        private readonly Ledger $ledger,
        private readonly SettleMission $settleMission,
    ) {}

    public function handle(Payment $payment, User $user, string $code): Payment
    {
        // L'OTP est vérifié (et consommé) avant la transaction :
        // un code invalide ne doit pas retenir le verrou.
        $this->otp->verify($payment, $user, $code);

        $result = DB::transaction(function () use ($payment, $user) {
            $locked = Payment::whereKey($payment->id)->lockForUpdate()->firstOrFail();
            $locked->loadMissing('mission');

            $target = match ($locked->status) {
                PaymentStatus::Sequestre => $this->confirmRelease($locked, $user),
                PaymentStatus::AttenteConfirmation => $this->confirmReceipt($locked, $user),
                default => abort(409, 'Ce paiement n\'attend aucune confirmation.'),
            };

            return [$locked, $target];
        });

        /** @var Payment $paymentModel */
        [$paymentModel, $target] = $result;
        $paymentModel = $paymentModel->fresh();

        // Effets de bord APRÈS le commit : le versement est ordonné
        // au PSP (sa réponse `payout_sent` arrivera par webhook) et
        // la mission soldée est clôturée.
        if ($target === PaymentStatus::VersementEnvoye) {
            $this->psp->requestPayout($paymentModel, (string) $paymentModel->payout_reference);
        }
        if ($target === PaymentStatus::Cloture) {
            $this->settleMission->handle($paymentModel);
        }

        return $paymentModel;
    }

    /**
     * Le client valide la remise : séquestre → versement_envoye.
     * Le versement est ordonné au PSP APRÈS le commit (la réponse
     * viendra par webhook `payout_sent`).
     */
    private function confirmRelease(Payment $payment, User $user): PaymentStatus
    {
        $mission = $payment->mission;
        abort_if($user->id !== $mission->client_id, 403, 'Seul le client peut valider la remise.');
        abort_unless(
            $mission->status->value === 'livree',
            409,
            'La remise doit d\'abord être validée (mission livrée).',
        );

        $this->transition($payment, PaymentStatus::VersementEnvoye, [
            'client_confirmed_at' => now(),
        ]);

        return PaymentStatus::VersementEnvoye;
    }

    /**
     * L'intervenant confirme la réception :
     * attente_confirmation → cloture + journal `payout`.
     */
    private function confirmReceipt(Payment $payment, User $user): PaymentStatus
    {
        $mission = $payment->mission;
        abort_if($user->id !== $mission->provider_id, 403, 'Seul l\'intervenant peut confirmer la réception.');

        $this->transition($payment, PaymentStatus::Cloture, [
            'provider_confirmed_at' => now(),
        ]);

        $this->ledger->record($payment->fresh(), 'payout');

        return PaymentStatus::Cloture;
    }

    /**
     * Passage à `versement_envoye` : la référence du versement est
     * générée ici et transmise au simulateur — le webhook
     * `payout_sent` la conservera sur le paiement.
     */
    private function transition(Payment $payment, PaymentStatus $target, array $attributes = []): void
    {
        if (! PaymentStateMachine::allows($payment->status, $target)) {
            abort(409, 'Transition de paiement non autorisée.');
        }

        if ($target === PaymentStatus::VersementEnvoye) {
            $attributes['payout_reference'] = 'pay-'.Str::lower(Str::random(16));
        }

        $payment->forceFill(array_merge(
            ['status' => $target->value],
            $attributes,
        ))->save();
    }
}
