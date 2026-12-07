<?php

namespace App\Domains\Requests\Application;

use App\Domains\Requests\Domain\RequestStatus;
use App\Models\ServiceRequest;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Cas d'usage : publication d'une demande par un client.
 *
 * La demande démarre au statut `publiee` (défaut de la colonne) ;
 * le client_id vient de l'utilisateur authentifié, jamais de la
 * requête. Les lignes `items` (courses) sont créées dans la même
 * transaction que la demande.
 */
class PublishRequest
{
    /**
     * @param  array<string, mixed>  $data  Sortie validée du FormRequest.
     */
    public function handle(User $client, array $data): ServiceRequest
    {
        return DB::transaction(function () use ($client, $data) {
            $request = ServiceRequest::create([
                'client_id' => $client->id,
                'type' => $data['type'],
                'title' => $data['title'],
                'description' => $data['description'],
                'location_public' => $data['location_public'],
                'address_private' => $data['address_private'] ?? null,
                'deadline_at' => $data['deadline_at'] ?? null,
                'budget_max_xof' => $data['budget_max_xof'] ?? null,
                'status' => RequestStatus::Publiee->value,
                'details' => $data['details'],
            ]);

            // Les articles ne concernent que les courses ; pour les
            // autres types la clé `items` n'est pas validée et ignorée.
            foreach ($data['items'] ?? [] as $item) {
                $request->items()->create([
                    'label' => $item['label'],
                    'quantity' => $item['quantity'],
                    'unit_price_max_xof' => $item['unit_price_max_xof'] ?? null,
                ]);
            }

            return $request;
        });
    }
}
