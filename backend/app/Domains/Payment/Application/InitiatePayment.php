<?php

namespace App\Domains\Payment\Application;

use App\Domains\Payment\Domain\PaymentStateMachine;
use App\Domains\Payment\Domain\PaymentStatus;
use App\Models\Mission;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Cas d'usage : le client lance le paiement d'une mission
 * (POST /payments, en-tête `Idempotency-Key` obligatoire).
 *
 * - Montant = prix de l'offre retenue (`missions.offer.price_xof`),
 *   JAMAIS fourni par le client ;
 * - mission payable tant qu'elle n'est ni `annulee` ni
 *   `confirmee` (le séquestre couvre toute la prestation) ;
 * - un seul paiement ACTIF par mission (index unique partiel) ;
 * - idempotence : la même clé renvoie le MÊME paiement (200),
 *   sans aucun nouvel effet — y compris en double clic
 *   simultané (la contrainte UNIQUE rattrape la course).
 *
 * Le paiement naît `initie` puis passe à `attente_fonds` quand la
 * demande est envoyée au simulateur PSP — la machine à états est
 * la seule à autoriser la transition, sous `lockForUpdate`.
 */
class InitiatePayment
{
    public function __construct(private readonly PspClient $psp) {}

    /**
     * @return array{payment: Payment, created: bool}
     */
    public function handle(Mission $mission, User $client, string $idempotencyKey): array
    {
        // Idempotence : la clé détermine le paiement, quel que soit
        // l'état d'avancement de la mission.
        $existing = Payment::where('idempotency_key', $idempotencyKey)->first();
        if ($existing !== null) {
            abort_if($existing->payer_id !== $client->id, 409, 'Cette clé d\'idempotence est déjà utilisée.');

            return ['payment' => $existing, 'created' => false];
        }

        $amount = (int) $mission->offer->price_xof;

        try {
            $payment = DB::transaction(function () use ($mission, $client, $idempotencyKey, $amount) {
                $locked = Mission::whereKey($mission->id)->lockForUpdate()->firstOrFail();

                $this->ensurePayable($locked);

                // Course entre deux clés différentes sur la même
                // mission : l'index unique partiel le rattrape.
                $this->ensureNoActivePayment($locked);

                /** @var Payment $payment */
                $payment = Payment::create([
                    'id' => (string) Str::uuid(),
                    'mission_id' => $locked->id,
                    'payer_id' => $client->id,
                    'amount_xof' => $amount,
                    'status' => PaymentStatus::Initie->value,
                    'idempotency_key' => $idempotencyKey,
                ]);

                return $payment;
            });
        } catch (QueryException $e) {
            // Contrainte UNIQUE violée : soit la clé d'idempotence
            // (double envoi simultané), soit le paiement actif
            // unique par mission. On distingue à la relecture.
            $byKey = Payment::where('idempotency_key', $idempotencyKey)->first();
            if ($byKey !== null) {
                abort_if($byKey->payer_id !== $client->id, 409, 'Cette clé d\'idempotence est déjà utilisée.');

                return ['payment' => $byKey, 'created' => false];
            }

            abort(409, 'Un paiement est déjà en cours pour cette mission.');
        }

        // `initie → attente_fonds` est COMMITÉ avant l'appel PSP :
        // le simulateur peut répondre (et émettre son webhook
        // funds_received) plus vite que la suite de la requête —
        // le webhook ne doit jamais voir un paiement encore `initie`.
        DB::transaction(function () use ($payment) {
            $locked = Payment::whereKey($payment->id)->lockForUpdate()->firstOrFail();

            if ($locked->status === PaymentStatus::Initie
                && PaymentStateMachine::allows(PaymentStatus::Initie, PaymentStatus::AttenteFonds)) {
                $locked->forceFill(['status' => PaymentStatus::AttenteFonds->value])->save();
            }
        });

        // Demande envoyée au simulateur APRÈS le commit : la
        // référence PSP est conservée sur le paiement ; le webhook
        // `funds_received` fera `attente_fonds → sequestre`.
        $pspReference = $this->psp->requestFunds($payment->fresh());

        if ($pspReference !== null) {
            $payment->forceFill(['psp_reference' => $pspReference])->save();
        }

        return ['payment' => $payment->fresh(), 'created' => true];
    }

    /** La mission doit être en cours et non soldée. */
    private function ensurePayable(Mission $mission): void
    {
        abort_if(
            in_array($mission->status->value, ['annulee', 'confirmee'], true),
            409,
            'Cette mission ne peut plus être payée.',
        );
    }

    /** Un seul paiement actif par mission (index unique partiel). */
    private function ensureNoActivePayment(Mission $mission): void
    {
        $active = Payment::where('mission_id', $mission->id)
            ->whereNotIn('status', [PaymentStatus::Echoue->value, PaymentStatus::Rembourse->value])
            ->exists();

        abort_if($active, 409, 'Un paiement est déjà en cours pour cette mission.');
    }
}
