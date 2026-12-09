<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Écriture du journal en double entrée (`ledger_entries`).
 *
 * Table en ajout seul : un trigger PostgreSQL refuse UPDATE et
 * DELETE. Pour un paiement soldé, Σ débits = Σ crédits — chaque
 * mouvement comptable est donc écrit en DEUX lignes
 * (débit/crédit) par `Ledger::record()`.
 *
 * @property string $id
 * @property string $payment_id
 * @property string $account
 * @property string $direction
 * @property int $amount_xof
 * @property string $reason
 * @property Carbon|null $created_at
 * @property-read Payment $payment
 */
#[Fillable([
    'payment_id',
    'account',
    'direction',
    'amount_xof',
    'reason',
])]
class LedgerEntry extends Model
{
    use HasUuids;

    public $timestamps = false;

    /** @return BelongsTo<Payment, $this> */
    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class, 'payment_id');
    }

    protected function casts(): array
    {
        return [
            'amount_xof' => 'integer',
            'created_at' => 'datetime',
        ];
    }
}
