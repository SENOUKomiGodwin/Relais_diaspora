<?php

namespace App\Domains\Payment\Application;

use App\Models\Payment;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Client HTTP du simulateur de prestataire de paiement.
 *
 * En production, ces appels iraient vers l'API d'un acteur de
 * paiement agréé — le simulateur reproduit la même interface :
 * `POST /payments` initie l'encaissement, `POST /payout` ordonne
 * le versement du séquestre. Dans les deux cas le RÉSULTAT ne
 * revient pas dans la réponse HTTP mais par webhook signé
 * (`ProcessPspWebhook`).
 *
 * `PSP_SIMULATOR_URL` vide (tests, dev sans simulateur) : les
 * appels sont des no-ops et le paiement reste dans le flux
 * attendu — les webhooks sont alors injectés directement par les
 * tests ou le scénario curl.
 */
final class PspClient
{
    private function url(): ?string
    {
        $url = config('services.psp.simulator_url');

        return is_string($url) && $url !== '' ? rtrim($url, '/') : null;
    }

    /**
     * Demande l'encaissement des fonds du client. Renvoie la
     * référence PSP attribuée par le simulateur, ou NULL si le
     * simulateur est injoignable / non configuré.
     */
    public function requestFunds(Payment $payment): ?string
    {
        return $this->post('/payments', $payment);
    }

    /**
     * Ordonne le versement du séquestre à l'intervenant (le
     * client a validé la remise par OTP). Renvoie la référence
     * de versement, ou NULL.
     */
    public function requestPayout(Payment $payment, string $payoutReference): ?string
    {
        return $this->post('/payout', $payment, [
            'psp_reference' => $payoutReference,
        ]);
    }

    /** @param  array<string, mixed>  $extra */
    private function post(string $path, Payment $payment, array $extra = []): ?string
    {
        $base = $this->url();
        if ($base === null) {
            return null;
        }

        try {
            $response = Http::timeout(5)->acceptJson()->post($base.$path, array_merge([
                'payment_id' => $payment->id,
                'amount_xof' => $payment->amount_xof,
                'currency' => 'XOF',
            ], $extra));
        } catch (\Throwable $e) {
            // Le simulateur est indisponible : le paiement reste en
            // `attente_fonds`, le webhook `funds_received` décidera.
            Log::warning('PSP injoignable', ['path' => $path, 'payment' => $payment->id, 'error' => $e->getMessage()]);

            return null;
        }

        if (! $response->successful()) {
            Log::warning('PSP a refusé la demande', ['path' => $path, 'payment' => $payment->id, 'status' => $response->status()]);

            return null;
        }

        $reference = $response->json('psp_reference');

        return is_string($reference) && $reference !== '' ? $reference : null;
    }
}
