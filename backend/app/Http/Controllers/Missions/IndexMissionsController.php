<?php

namespace App\Http\Controllers\Missions;

use App\Http\Controllers\Controller;
use App\Http\Requests\Missions\ListMissionsPayload;
use App\Http\Resources\MissionResource;
use App\Models\Mission;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * `GET /api/v1/missions` : MES missions (client ou intervenant),
 * paginées, filtrables par `status` — alimente le mode hors
 * connexion de la PWA.
 */
class IndexMissionsController extends Controller
{
    public function __invoke(ListMissionsPayload $request): AnonymousResourceCollection
    {
        $user = $request->user();

        $missions = Mission::with([
            'client',
            'provider',
            'offer.provider',
            'request.client',
            'request.items',
            'request.mission',
            'steps.actor',
            'steps.files',
            'activePayment',
        ])
            ->where(fn ($query) => $query
                ->where('client_id', $user->id)
                ->orWhere('provider_id', $user->id))
            ->when(
                $request->validated('status'),
                fn ($query, string $status) => $query->where('status', $status),
            )
            ->latest()
            ->paginate(20);

        return MissionResource::collection($missions);
    }
}
