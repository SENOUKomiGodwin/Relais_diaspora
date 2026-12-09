<?php

namespace App\Domains\Moderation\Application;

use App\Domains\Moderation\Domain\AlertStatus;
use App\Models\Alert;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Cas d'usage : un responsable/admin traite une alerte
 * (POST /backoffice/alerts/{id}/handle).
 *
 * La résolution est un texte libre : elle passe par ContactGuard
 * AVANT la transaction (le texte est masqué et journalisé dans
 * `detections` avec source_type `alert_resolution`). Si elle
 * contient des coordonnées bloquantes, l'alerte n'est PAS traitée.
 *
 * Cycle de vie : `ouverte` → `en_cours` ou `traitee` (une alerte
 * `traitee` est terminale ; `en_cours` pourra passer `traitee`
 * plus tard — l'API n'expose que le passage explicitement demandé).
 */
class HandleAlert
{
    public function __construct(private readonly ContactGuard $guard) {}

    /**
     * @param  array<int, string>|null  $warnings  rempli par
     *                                             référence quand la résolution a été masquée.
     */
    public function handle(Alert $alert, User $handler, string $status, ?string $resolution = null, ?array &$warnings = null): Alert
    {
        if (! in_array($status, [AlertStatus::EnCours->value, AlertStatus::Traitee->value], true)) {
            throw ValidationException::withMessages([
                'status' => 'Le statut doit être en_cours ou traitee.',
            ]);
        }
        abort_if($alert->status === AlertStatus::Traitee, 409, 'Cette alerte est déjà traitée.');

        // Le texte de résolution passe par le moteur AVANT la
        // transaction : une résolution bloquante rejette sans
        // toucher à l'alerte (sa détection est journalisée).
        $maskedResolution = null;
        if ($resolution !== null && trim($resolution) !== '') {
            $guarded = $this->guard->inspect($handler, $resolution, 'alert_resolution');
            if ($guarded->blocked) {
                $this->guard->flush($handler);
                throw ValidationException::withMessages([
                    'resolution' => 'La résolution contient des coordonnées interdites.',
                ]);
            }
            $maskedResolution = $guarded->text;
            if ($guarded->wasMasked && $warnings !== null) {
                $warnings[] = 'resolution : '.implode(', ', $guarded->labels).' masqué(s)';
            }
        }

        $handled = DB::transaction(function () use ($alert, $handler, $status, $maskedResolution) {
            $locked = Alert::whereKey($alert->id)->lockForUpdate()->firstOrFail();
            $locked->forceFill([
                'status' => $status,
                'handled_by' => $handler->id,
                'handled_at' => now(),
                'resolution' => $maskedResolution,
            ])->save();

            return $locked;
        });

        // Journalise la détection de la résolution et la rattache
        // à l'alerte traitée.
        $this->guard->flush($handler, $alert->id);

        return $handled;
    }
}
