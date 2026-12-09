<?php

namespace App\Models;

use App\Domains\Identity\Domain\ProviderValidationStatus;
use App\Domains\Identity\Domain\UserRole;
use App\Domains\Identity\Domain\UserStatus;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\HasApiTokens;

/**
 * Compte utilisateur. `email` et `phone` sont privés : ils ne doivent
 * jamais apparaître dans une ressource JSON (voir PublicUserResource).
 *
 * @property string $id
 * @property string $pseudo
 * @property UserRole $role
 * @property UserStatus $status
 * @property Carbon|null $otp_expires_at
 * @property Carbon|null $consent_at
 * @property Carbon|null $chat_policy_accepted_at
 * @property Carbon|null $restricted_until
 * @property-read ProviderProfile|null $providerProfile
 */
#[Fillable([
    'pseudo',
    'email',
    'phone',
    'password',
    'role',
    'status',
    'otp_hash',
    'otp_expires_at',
    'consent_at',
    'chat_policy_accepted_at',
    'restricted_until',
])]
#[Hidden(['password', 'otp_hash', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasUuids, Notifiable;

    /**
     * Relation 1-1, présente uniquement pour les intervenants.
     *
     * @return HasOne<ProviderProfile, $this>
     */
    public function providerProfile(): HasOne
    {
        return $this->hasOne(ProviderProfile::class);
    }

    /**
     * Vrai si le compte est un intervenant dont le profil a été
     * validé par un responsable (`validation_status = valide`).
     * Condition exigée pour voir les demandes et déposer des offres.
     */
    public function isValidatedProvider(): bool
    {
        return $this->role === UserRole::Intervenant
            && $this->providerProfile?->validation_status === ProviderValidationStatus::Valide;
    }

    /** Vrai si l'utilisateur a accepté la politique anti-contournement du chat. */
    public function hasAcceptedChatPolicy(): bool
    {
        return $this->chat_policy_accepted_at !== null;
    }

    /**
     * Vrai si le compte est sous restriction ACTIVE : statut
     * `restreint` ET (`restricted_until` nul ou dans le futur).
     * Passé ce délai, les écritures de texte libre sont de nouveau
     * autorisées même si le statut n'a pas encore été levé par le
     * back-office (la relève reste tracée dans audit_logs).
     */
    public function isRestricted(): bool
    {
        return $this->status === UserStatus::Restreint
            && ($this->restricted_until === null || $this->restricted_until->isFuture());
    }

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'role' => UserRole::class,
            'status' => UserStatus::class,
            'otp_expires_at' => 'datetime',
            'consent_at' => 'datetime',
            'chat_policy_accepted_at' => 'datetime',
            'restricted_until' => 'datetime',
        ];
    }
}
