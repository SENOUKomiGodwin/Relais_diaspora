<?php

namespace App\Domains\Payment\Application;

use App\Models\LedgerEntry;
use App\Models\Payment;
use Illuminate\Support\Str;

/**
 * Journal d'écritures en double entrée (`ledger_entries`, ajout
 * seul — trigger PostgreSQL anti UPDATE/DELETE).
 *
 * Chaque mouvement comptable est écrit en DEUX lignes équilibrées :
 * - `funds_received` : débit `client`, crédit `escrow` ;
 * - `payout`         : débit `escrow`, crédit `provider` ;
 * - `refund`         : débit `escrow`, crédit `client`.
 *
 * Le solde d'un paiement soldé (`cloture` ou `rembourse`) est
 * toujours équilibré : Σ débits = Σ crédits (test dédié).
 */
final class Ledger
{
    /** Écrit le couple débit/crédit d'un mouvement, dans la transaction courante. */
    public static function record(Payment $payment, string $reason): void
    {
        [$debitAccount, $creditAccount] = match ($reason) {
            'funds_received' => ['client', 'escrow'],
            'payout' => ['escrow', 'provider'],
            'refund' => ['escrow', 'client'],
            default => throw new \InvalidArgumentException("Raison de journal inconnue : {$reason}"),
        };

        LedgerEntry::insert([
            [
                'id' => (string) Str::uuid(),
                'payment_id' => $payment->id,
                'account' => $debitAccount,
                'direction' => 'debit',
                'amount_xof' => $payment->amount_xof,
                'reason' => $reason,
                'created_at' => now(),
            ],
            [
                'id' => (string) Str::uuid(),
                'payment_id' => $payment->id,
                'account' => $creditAccount,
                'direction' => 'credit',
                'amount_xof' => $payment->amount_xof,
                'reason' => $reason,
                'created_at' => now(),
            ],
        ]);
    }
}
