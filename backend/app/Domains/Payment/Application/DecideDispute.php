<?php

namespace App\Domains\Payment\Application;

use App\Domains\Payment\Domain\PaymentStateMachine;
use App\Domains\Payment\Domain\PaymentStatus;
use App\Models\Dispute;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Cas d'usage back-office : décision sur un litige
 * (POST /backoffice/disputes/{id}/decide, `release`|`refund`
 * + commentaire obligatoire).
 *
 * - `release` : le responsable « verse » — le paiement passe
 *   `litige → cloture`, le journal enregistre le `payout` et la
 *   mission est soldée (`SettleMission`) ;
 * - `refund`  : le responsable « rembourse » — `litige →
 *   rembourse`, le journal enregistre le `refund`.
 *
 * Tout se fait sous `lockForUpdate` dans une transaction ; la
 * décision est tracée dans `disputes` ET `audit_logs`.
 * Un litige déjà tranché ne peut pas l'être deux fois (409).
 */
class DecideDispute
{
    public function __construct(
        private readonly Ledger $ledger,
        private readonly SettleMission $settleMission,
    ) {}

    public function handle(Dispute $dispute, User $backoffice, string $decision, string $comment): Dispute
    {
        abort_unless(in_array($decision, ['release', 'refund'], true), 422, 'Décision invalide.');

        $result = DB::transaction(function () use ($dispute, $backoffice, $decision, $comment) {
            $locked = Dispute::whereKey($dispute->id)->lockForUpdate()->firstOrFail();

            abort_if($locked->status !== 'ouvert', 409, 'Ce litige a déjà été tranché.');

            $payment = Payment::whereKey($locked->payment_id)->lockForUpdate()->firstOrFail();

            $target = $decision === 'release'
                ? PaymentStatus::Cloture
                : PaymentStatus::Rembourse;

            if (! PaymentStateMachine::allows(PaymentStatus::Litige, $target)) {
                abort(409, 'Transition de paiement non autorisée.');
            }

            $payment->forceFill(['status' => $target->value])->save();

            $this->ledger->record($payment->fresh(), $decision === 'release' ? 'payout' : 'refund');

            $locked->forceFill([
                'status' => 'tranche',
                'decision' => $decision,
                'decided_by' => $backoffice->id,
                'decided_at' => now(),
                'comment' => $comment,
            ])->save();

            DB::table('audit_logs')->insert([
                'actor_id' => $backoffice->id,
                'action' => 'dispute.'.$decision,
                'subject_type' => 'dispute',
                'subject_id' => $locked->id,
                'metadata' => json_encode([
                    'payment_id' => $payment->id,
                    'decision' => $decision,
                    'comment' => $comment,
                ]),
                'created_at' => now(),
            ]);

            return [$locked->fresh(), $payment];
        });

        /** @var Dispute $disputeModel */
        /** @var Payment $paymentModel */
        [$disputeModel, $paymentModel] = $result;

        if ($decision === 'release') {
            $this->settleMission->handle($paymentModel);
        }

        return $disputeModel;
    }
}
