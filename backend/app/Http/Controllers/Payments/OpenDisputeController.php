<?php

namespace App\Http\Controllers\Payments;

use App\Domains\Payment\Application\OpenDispute;
use App\Http\Controllers\Controller;
use App\Http\Requests\Payments\OpenDisputePayload;
use App\Http\Resources\DisputeResource;
use App\Models\Payment;
use Illuminate\Http\JsonResponse;

/**
 * `POST /api/v1/payments/{id}/dispute` : ouvre un litige —
 * client depuis `sequestre`, client ou intervenant depuis
 * `attente_confirmation`. Le motif passe par ContactGuard
 * (masquage + journalisation, jamais l'original conservé).
 */
class OpenDisputeController extends Controller
{
    public function __construct(private readonly OpenDispute $openDispute) {}

    public function __invoke(OpenDisputePayload $request, string $id): JsonResponse
    {
        $payment = Payment::where('id', $id)->firstOrFail();

        $this->authorize('act', $payment);

        $warnings = [];
        $dispute = $this->openDispute->handle(
            $payment,
            $request->user(),
            $request->validated('reason'),
            $warnings,
        );

        $response = (new DisputeResource($dispute->load(['opener', 'decider'])))->response()->setStatusCode(201);
        if ($warnings !== []) {
            $response->setData(array_merge($response->getData(true), ['warnings' => $warnings]));
        }

        return $response;
    }
}
