<?php

namespace App\Http\Resources;

use App\Models\ServiceRequest;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Vue d'une demande.
 *
 * `address_private` n'est incluse que pour le client auteur et pour
 * l'intervenant de la mission après attribution — jamais pour les
 * autres intervenants ni dans les offres en cours. La visibilité
 * est calculée ici (et non dans le modèle) pour garder la règle au
 * plus près de la sortie JSON.
 */
class RequestResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var ServiceRequest $model */
        $model = $this->resource;

        return [
            'id' => $model->id,
            'type' => $model->type->value,
            'title' => $model->title,
            'description' => $model->description,
            'location_public' => $model->location_public,
            // Clé omise (pas null) quand le lecteur n'y a pas droit.
            'address_private' => $this->when(
                $this->canSeeAddress($model, $request->user()),
                $model->address_private,
            ),
            'deadline_at' => $model->deadline_at?->toIso8601String(),
            'budget_max_xof' => $model->budget_max_xof,
            'status' => $model->status->value,
            'details' => $model->details,
            'items' => RequestItemResource::collection($this->whenLoaded('items')),
            'client' => $this->whenLoaded('client', fn () => new PublicUserResource($model->client)),
            'offers_count' => $this->whenCounted('offers'),
            'created_at' => $model->created_at?->toIso8601String(),
        ];
    }

    /**
     * Adresse exacte : client auteur toujours ; intervenant
     * uniquement s'il est le provider de la mission (donc après
     * attribution). Personne d'autre ne la voit.
     * `mission` est eager-loadée par les points d'entrée pour
     * éviter un N+1 sur les listes.
     */
    private function canSeeAddress(ServiceRequest $model, ?User $viewer): bool
    {
        if ($viewer === null) {
            return false;
        }

        if ($viewer->id === $model->client_id) {
            return true;
        }

        $mission = $model->mission;

        return $mission !== null && $mission->provider_id === $viewer->id;
    }
}
