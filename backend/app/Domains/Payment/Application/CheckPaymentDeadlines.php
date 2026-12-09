<?php

namespace App\Domains\Payment\Application;

use App\Domains\Moderation\Domain\AlertReason;
use App\Domains\Moderation\Domain\AlertStatus;
use App\Models\Alert;
use App\Models\Payment;
use Illuminate\Support\Facades\DB;

/**
 * Tâche planifiée (schedule:work, horaire) : alerte le
 * back-office quand un paiement en `attente_confirmation`
 * dépasse `confirmation_deadline_at` (= `dispute.delay_hours`
 * après le webhook `payout_sent`) sans confirmation de
 * l'intervenant.
 *
 * Idempotence : une alerte `litige` par paiement — la ligne
 * `alerts.payment_id` garantit qu'on ne notifie pas deux fois
 * pour la même échéance. L'alerte vise l'intervenant
 * (`user_id` = provider), qui est celui qui doit confirmer.
 */
class CheckPaymentDeadlines
{
    public function handle(): int
    {
        $overdue = Payment::where('status', 'attente_confirmation')
            ->whereNotNull('confirmation_deadline_at')
            ->where('confirmation_deadline_at', '<', now())
            ->get();

        $created = 0;
        foreach ($overdue as $payment) {
            $created += DB::transaction(function () use ($payment) {
                // Verrou + relecture : un webhook ou une décision
                // a pu changer l'état entre la liste et le traitement.
                $locked = Payment::whereKey($payment->id)->lockForUpdate()->first();
                if ($locked === null
                    || $locked->status->value !== 'attente_confirmation'
                    || $locked->confirmation_deadline_at === null
                    || $locked->confirmation_deadline_at->isFuture()) {
                    return 0;
                }

                $exists = Alert::where('payment_id', $locked->id)
                    ->where('reason', AlertReason::Litige->value)
                    ->exists();
                if ($exists) {
                    return 0;
                }

                Alert::create([
                    'user_id' => $locked->mission->provider_id,
                    'payment_id' => $locked->id,
                    'reason' => AlertReason::Litige->value,
                    'status' => AlertStatus::Ouverte->value,
                ]);

                return 1;
            });
        }

        return $created;
    }
}
