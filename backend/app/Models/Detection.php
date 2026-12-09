<?php

namespace App\Models;

use App\Domains\Moderation\Domain\DetectionDecision;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Journal des décisions du moteur de détection (`detections`).
 * Un enregistrement par texte inspecté AVEC détection : seules
 * les règles déclenchées et le score sont conservés, jamais le
 * texte original.
 *
 * @property string $id
 * @property string $user_id
 * @property string $source_type
 * @property string|null $source_id
 * @property int $score
 * @property DetectionDecision $decision
 * @property list<string> $rules
 * @property Carbon|null $created_at
 * @property-read User $user
 */
#[Fillable([
    'user_id',
    'source_type',
    'source_id',
    'score',
    'decision',
    'rules',
])]
class Detection extends Model
{
    use HasUuids;

    public $timestamps = false;

    /** Utilisateur à l'origine du texte inspecté. */
    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    protected function casts(): array
    {
        return [
            'score' => 'integer',
            'decision' => DetectionDecision::class,
            'rules' => 'array',
            'created_at' => 'datetime',
        ];
    }
}
