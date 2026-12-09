<?php

namespace App\Domains\Payment\Application;

use App\Domains\Payment\Domain\PaymentStateMachine;
use App\Domains\Payment\Domain\PaymentStatus;
use App\Models\Payment;
use App\Models\WebhookEvent;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Cas d'usage : webhook public du PSP (POST /webhooks/psp).
 *
 * Sécurité :
 * - `X-Signature` = HMAC-SHA256 de `X-Timestamp . '.' . corps_brut`
 *   avec `PSP_WEBHOOK_SECRET`, comparé en temps constant
 *   (`hash_equals`) ; `X-Timestamp` toléré à ±5 minutes ;
 * - signature ou horodatage invalide → 401, RIEN n'est modifié
 *   ni journalisé en base ;
 * - `event_id` UNIQUE dans `webhook_events` : un événement déjà
 *   vu répond 200 sans aucun effet (rejeu).
 *
 * Traitement : l'événement est ENREGISTRÉ d'abord (preuve), puis
 * la transition correspondante est appliquée sous
 * `lockForUpdate` via PaymentStateMachine. Un événement valide
 * pour une transition impossible (payment inconnu, mauvais état)
 * est acquitté 200 et marqué `processed_at` SANS changement de
 * statut — décision « à confirmer » : un PSP malveillant ou
 * buggé ne doit pas casser le cycle, mais la trace reste.
 *
 * Le secret n'apparaît jamais dans les journaux.
 */
class ProcessPspWebhook
{
    /** Tolérance d'horodatage : ±5 minutes (anti-rejeu). */
    private const TIMESTAMP_TOLERANCE_SECONDS = 300;

    /**
     * @return array{duplicate: bool}
     */
    public function handle(Request $request): array
    {
        $rawBody = $request->getContent();
        $timestamp = (string) $request->header('X-Timestamp', '');
        $signature = (string) $request->header('X-Signature', '');

        $this->verifySignature($rawBody, $timestamp, $signature);

        $payload = json_decode($rawBody, true);
        abort_unless(is_array($payload), 422, 'Corps webhook invalide.');

        $eventId = $payload['event_id'] ?? null;
        $type = $payload['type'] ?? null;
        $body = $payload['payload'] ?? null;

        abort_unless(
            is_string($eventId) && $eventId !== '' && strlen($eventId) <= 100
                && is_string($type) && in_array($type, ['funds_received', 'payout_sent', 'failed'], true)
                && is_array($body),
            422,
            'Evenement webhook invalide.',
        );

        $paymentId = isset($body['payment_id']) && is_string($body['payment_id']) && Str::isUuid($body['payment_id'])
            ? $body['payment_id']
            : null;

        // Le paiement est résolu AVANT l'enregistrement : un
        // payment_id inexistant violerait la clé étrangère — on
        // l'enregistre alors avec payment_id NULL (preuve conservée).
        $payment = $paymentId !== null
            ? Payment::whereKey($paymentId)->first()
            : null;

        return DB::transaction(function () use ($eventId, $type, $payload, $payment) {
            // Enregistrement d'abord : un event_id déjà présent
            // = rejeu → 200 sans aucun effet. La transaction
            // IMBRIQUÉE crée un savepoint PostgreSQL : l'échec
            // d'UNIQUE ne doit pas avorter la transaction
            // englobante (sinon tout le reste échouerait).
            try {
                $event = DB::transaction(fn () => WebhookEvent::create([
                    'id' => (string) Str::uuid(),
                    'event_id' => $eventId,
                    'payment_id' => $payment?->id,
                    'type' => $type,
                    'payload' => $payload,
                    'signature_valid' => true,
                    'received_at' => now(),
                ]));
            } catch (QueryException $e) {
                // 23505 = violation d'unicité : c'est le rejeu.
                // Toute autre erreur SQL est relancée.
                if ($e->getCode() !== '23505') {
                    throw $e;
                }

                return ['duplicate' => true];
            }

            if ($payment !== null) {
                $locked = Payment::whereKey($payment->id)->lockForUpdate()->first();
                if ($locked !== null) {
                    $this->apply($locked, $type);
                }
            }

            $event->forceFill(['processed_at' => now()])->save();

            return ['duplicate' => false];
        });
    }

    /** Vérifie signature HMAC et horodatage. 401 sinon. */
    private function verifySignature(string $rawBody, string $timestamp, string $signature): void
    {
        $secret = config('services.psp.webhook_secret');
        abort_unless(is_string($secret) && $secret !== '', 401, 'Webhook non configuré.');
        abort_unless($signature !== '' && $timestamp !== '', 401, 'Signature manquante.');
        abort_unless(ctype_digit($timestamp), 401, 'Horodatage invalide.');
        abort_if(
            abs(time() - (int) $timestamp) > self::TIMESTAMP_TOLERANCE_SECONDS,
            401,
            'Horodatage hors tolérance.',
        );

        $expected = hash_hmac('sha256', $timestamp.'.'.$rawBody, $secret);
        abort_unless(hash_equals($expected, $signature), 401, 'Signature invalide.');
    }

    /** Applique la transition correspondant au type d'événement. */
    private function apply(Payment $payment, string $type): void
    {
        $target = match ($type) {
            'funds_received' => PaymentStatus::Sequestre,
            'payout_sent' => PaymentStatus::AttenteConfirmation,
            'failed' => PaymentStatus::Echoue,
            default => null,
        };

        if ($target === null || ! PaymentStateMachine::allows($payment->status, $target)) {
            return; // transition impossible : événement enregistré, statut inchangé.
        }

        $attributes = ['status' => $target->value];

        if ($type === 'payout_sent') {
            // Le versement est confirmé par le PSP : le délai de
            // confirmation de l'intervenant démarre maintenant
            // (`dispute.delay_hours` → `confirmation_deadline_at`).
            $attributes['confirmation_deadline_at'] = now()
                ->addHours(PaymentConfig::disputeDelayHours());
        }

        $payment->forceFill($attributes)->save();

        if ($type === 'funds_received') {
            app(Ledger::class)->record($payment->fresh(), 'funds_received');
        }
    }
}
