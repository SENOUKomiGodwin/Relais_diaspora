<?php

namespace App\Http\Controllers\Backoffice;

use App\Http\Controllers\Controller;
use App\Http\Requests\Backoffice\ListDisputesPayload;
use App\Http\Resources\DisputeResource;
use App\Models\Dispute;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * `GET /api/v1/backoffice/disputes` : liste paginée des litiges
 * (filtre `status` optionnel), réservée responsable/admin.
 * Chaque litige est renvoyé avec son paiement résumé.
 */
class IndexDisputesController extends Controller
{
    public function __invoke(ListDisputesPayload $request): AnonymousResourceCollection
    {
        $query = Dispute::query()
            ->with(['opener', 'decider', 'payment.payer', 'payment.mission.provider'])
            ->latest('created_at');

        if ($status = $request->validated('status')) {
            $query->where('status', $status);
        }

        return DisputeResource::collection($query->paginate(20));
    }
}
