<?php

namespace App\Http\Controllers\Backoffice;

use App\Domains\Payment\Application\DecideDispute;
use App\Http\Controllers\Controller;
use App\Http\Requests\Backoffice\DecideDisputePayload;
use App\Http\Resources\DisputeResource;
use App\Models\Dispute;
use Illuminate\Http\JsonResponse;

/**
 * `POST /api/v1/backoffice/disputes/{id}/decide` : le
 * responsable tranche — `release` (verse au prestataire,
 * paiement `cloture`) ou `refund` (rembourse le client,
 * paiement `rembourse`) — commentaire obligatoire, décision
 * tracée dans `disputes` et `audit_logs`. 409 si déjà tranché.
 */
class DecideDisputeController extends Controller
{
    public function __construct(private readonly DecideDispute $decide) {}

    public function __invoke(DecideDisputePayload $request, string $id): JsonResponse
    {
        $dispute = Dispute::where('id', $id)->firstOrFail();

        $dispute = $this->decide->handle(
            $dispute,
            $request->user(),
            $request->validated('decision'),
            $request->validated('comment'),
        );

        return (new DisputeResource($dispute->load(['opener', 'decider'])))->response();
    }
}
