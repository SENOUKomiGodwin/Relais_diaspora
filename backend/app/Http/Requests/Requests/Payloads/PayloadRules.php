<?php

namespace App\Http\Requests\Requests\Payloads;

use Illuminate\Validation\Validator;

/**
 * Règles de validation propres à un type de demande (ADR-002 :
 * chaque type a sa propre classe de validation).
 *
 * Une implémentation décrit :
 * - `rules()` : les règles `details.*` (JSONB) et les champs
 *   conditionnels propres au type (ex. `items` pour une course) ;
 * - `allowedDetailKeys()` / `allowedItemKeys()` /
 *   `allowedMilestoneKeys()` : les clés acceptées, utilisées pour
 *   REFUSER en 422 toute clé inconnue au lieu de l'ignorer en silence.
 */
abstract class PayloadRules
{
    /**
     * Retourne le jeu de règles du type demandé, ou null si le type
     * est inconnu (la règle `type` du FormRequest le signalera déjà
     * en 422 ; on ne s'embête pas de valider `details` dans ce cas).
     */
    public static function for(?string $type): ?self
    {
        return match ($type) {
            'course' => new CoursePayloadRules,
            'service' => new ServicePayloadRules,
            'maison' => new HousePayloadRules,
            'construction' => new ConstructionPayloadRules,
            default => null,
        };
    }

    /** Règles propres au type, fusionnées à celles du FormRequest. */
    /** @return array<string, mixed> */
    abstract public function rules(): array;

    /** Clés autorisées dans `details` pour ce type. */
    /** @return list<string> */
    abstract public function allowedDetailKeys(): array;

    /** Clés autorisées dans chaque ligne de `items` (vide hors course). */
    /** @return list<string> */
    public function allowedItemKeys(): array
    {
        return [];
    }

    /** Clés autorisées dans chaque objet de `details.milestones`. */
    /** @return list<string> */
    public function allowedMilestoneKeys(): array
    {
        return [];
    }

    /**
     * Refuse les clés inconnues dans `details`, `items` et
     * `details.milestones`. Appelé en `after` par le FormRequest.
     */
    public function rejectUnknownKeys(Validator $validator): void
    {
        $data = $validator->getData();
        $details = $data['details'] ?? [];

        if (is_array($details)) {
            $unknown = array_diff(array_keys($details), $this->allowedDetailKeys());
            if ($unknown !== []) {
                $validator->errors()->add(
                    'details',
                    'Clés non autorisées pour ce type de demande : '.implode(', ', $unknown).'.',
                );
            }
        }

        foreach (($data['items'] ?? []) as $i => $item) {
            if (! is_array($item)) {
                continue;
            }
            $unknown = array_diff(array_keys($item), $this->allowedItemKeys());
            if ($unknown !== []) {
                $validator->errors()->add(
                    "items.{$i}",
                    'Clés non autorisées : '.implode(', ', $unknown).'.',
                );
            }
        }

        $milestones = $details['milestones'] ?? [];
        if (is_array($milestones)) {
            foreach ($milestones as $i => $milestone) {
                if (! is_array($milestone)) {
                    continue;
                }
                $unknown = array_diff(array_keys($milestone), $this->allowedMilestoneKeys());
                if ($unknown !== []) {
                    $validator->errors()->add(
                        "details.milestones.{$i}",
                        'Clés non autorisées : '.implode(', ', $unknown).'.',
                    );
                }
            }
        }
    }
}
