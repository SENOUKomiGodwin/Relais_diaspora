<?php

namespace App\Http\Controllers\Backoffice;

use App\Http\Controllers\Controller;
use App\Http\Requests\Backoffice\ListAlertsPayload;
use App\Http\Resources\AlertResource;
use App\Models\Alert;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * `GET /api/v1/backoffice/alerts` : liste paginée des alertes du
 * moteur de détection, filtrable par `status` et `reason`.
 * Contexte minimal exposé : règles, score, dates — jamais de
 * texte (ni original ni masqué).
 */
class IndexAlertsController extends Controller
{
    public function __invoke(ListAlertsPayload $request): AnonymousResourceCollection
    {
        $alerts = Alert::with(['user', 'detection', 'handler'])
            ->when(
                $request->validated('status'),
                fn ($query, string $status) => $query->where('status', $status),
            )
            ->when(
                $request->validated('reason'),
                fn ($query, string $reason) => $query->where('reason', $reason),
            )
            ->latest()
            ->paginate(20);

        return AlertResource::collection($alerts);
    }
}
