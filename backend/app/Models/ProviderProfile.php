<?php

namespace App\Models;

use App\Domains\Identity\Domain\ProviderKind;
use App\Domains\Identity\Domain\ProviderValidationStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Profil d'intervenant, relation 1-1 avec `users`.
 * La clé primaire est `user_id` : pas de colonne `id`.
 *
 * @property string $user_id
 * @property ProviderKind $kind
 * @property ProviderValidationStatus $validation_status
 */
#[Fillable([
    'user_id',
    'kind',
    'id_document_file_id',
    'validation_status',
    'validated_by',
    'validated_at',
    'rejection_reason',
])]
class ProviderProfile extends Model
{
    protected $table = 'provider_profiles';

    protected $primaryKey = 'user_id';

    public $incrementing = false;

    protected $keyType = 'string';

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /** Responsable ayant pris la décision de validation. */
    public function validatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'validated_by');
    }

    protected function casts(): array
    {
        return [
            'kind' => ProviderKind::class,
            'validation_status' => ProviderValidationStatus::class,
            'validated_at' => 'datetime',
        ];
    }
}
