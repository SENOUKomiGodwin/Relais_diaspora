<?php

namespace App\Domains\Requests\Application;

use App\Domains\Moderation\Application\ContactGuard;
use App\Domains\Requests\Domain\RequestStatus;
use App\Models\ServiceRequest;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Cas d'usage : publication d'une demande par un client.
 *
 * La demande démarre au statut `publiee` (défaut de la colonne) ;
 * le client_id vient de l'utilisateur authentifié, jamais de la
 * requête. Les lignes `items` (courses) sont créées dans la même
 * transaction que la demande.
 *
 * J5 : TOUS les textes libres de la demande (titre, description,
 * `details.*` et `items.*.label`) passent par ContactGuard :
 * masqués si nécessaire, jamais stockés à l'original, blocage en
 * 422 si coordonnées interdites. `location_public` et
 * `address_private` sont des champs structurés : non inspectés.
 */
class PublishRequest
{
    public function __construct(private readonly ContactGuard $guard) {}

    /**
     * @param  array<string, mixed>  $data  Sortie validée du FormRequest.
     * @param  array<int, string>|null  $warnings  rempli par
     *                                             référence quand un texte a été masqué.
     */
    public function handle(User $client, array $data, ?array &$warnings = null): ServiceRequest
    {
        // Inspection AVANT l'écriture : un texte bloquant rejette la
        // demande entière (sa détection est journalisée).
        $masked = $this->inspectTexts($client, $data, $warnings);

        $request = DB::transaction(function () use ($client, $masked) {
            $request = ServiceRequest::create([
                'client_id' => $client->id,
                'type' => $masked['type'],
                'title' => $masked['title'],
                'description' => $masked['description'],
                'location_public' => $masked['location_public'],
                'address_private' => $masked['address_private'] ?? null,
                'deadline_at' => $masked['deadline_at'] ?? null,
                'budget_max_xof' => $masked['budget_max_xof'] ?? null,
                'status' => RequestStatus::Publiee->value,
                'details' => $masked['details'],
            ]);

            // Les articles ne concernent que les courses ; pour les
            // autres types la clé `items` n'est pas validée et ignorée.
            foreach ($masked['items'] ?? [] as $item) {
                $request->items()->create([
                    'label' => $item['label'],
                    'quantity' => $item['quantity'],
                    'unit_price_max_xof' => $item['unit_price_max_xof'] ?? null,
                ]);
            }

            return $request;
        });

        // Rattache les détections à la demande créée.
        $this->guard->flush($client, $request->id);

        return $request;
    }

    /**
     * Inspecte chaque texte libre et renvoie une copie de `$data`
     * avec les versions masquées.
     *
     * @param  array<string, mixed>  $data
     * @param  array<int, string>|null  $warnings
     * @return array<string, mixed>
     */
    private function inspectTexts(User $client, array $data, ?array &$warnings): array
    {
        $masked = $data;
        foreach ($this->textFields($data) as $path => $text) {
            $guarded = $this->guard->inspect($client, $text, 'request');
            if ($guarded->blocked) {
                $this->guard->flush($client);
                throw ValidationException::withMessages([
                    $path => 'Ce texte contient des coordonnées interdites.',
                ]);
            }
            data_set($masked, $path, $guarded->text);
            if ($guarded->wasMasked && $warnings !== null) {
                $warnings[] = $path.' : '.implode(', ', $guarded->labels).' masqué(s)';
            }
        }

        return $masked;
    }

    /**
     * Liste des chemins `pointé.par.le.tableau` contenant du texte
     * libre : `title`, `description`, toutes les chaînes de
     * `details` (récursif) et `items.*.label`.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, string>
     */
    private function textFields(array $data): array
    {
        $fields = [];

        foreach (['title', 'description'] as $key) {
            if (isset($data[$key]) && is_string($data[$key])) {
                $fields[$key] = $data[$key];
            }
        }

        foreach (['details', 'items'] as $section) {
            if (! isset($data[$section]) || ! is_array($data[$section])) {
                continue;
            }
            foreach ($this->collectStrings($data[$section], $section) as $path => $text) {
                $fields[$path] = $text;
            }
        }

        return $fields;
    }

    /**
     * Ramasse récursivement les chaînes d'un tableau imbriqué.
     *
     * @param  array<mixed>  $values
     * @return array<string, string>
     */
    private function collectStrings(array $values, string $prefix): array
    {
        $fields = [];
        foreach ($values as $key => $value) {
            $path = $prefix.'.'.$key;
            if (is_string($value)) {
                $fields[$path] = $value;
            } elseif (is_array($value)) {
                $fields += $this->collectStrings($value, $path);
            }
        }

        return $fields;
    }
}
