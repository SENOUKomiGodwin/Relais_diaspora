<?php

namespace App\Http\Controllers\Payments;

use App\Domains\Payment\Application\InitiatePayment;
use App\Http\Controllers\Controller;
use App\Http\Requests\Payments\StorePaymentPayload;
use App\Http\Resources\PaymentResource;
use App\Models\Mission;
use App\Models\Payment;
use Illuminate\Http\JsonResponse;

/**
 * `POST /api/v1/payments` : le client lance le paiement d'une
 * mission. `Idempotency-Key` obligatoire ; montant = prix de
 * l'offre retenue (serveur). 201 à la création, 200 avec la
 * MÊME réponse si la clé a déjà été vue ; 409 si un paiement
 * actif existe déjà pour la mission.
 */
class StorePaymentController extends Controller
{
    public function __construct(private readonly InitiatePayment $initiate) {}

    public function __invoke(StorePaymentPayload $request): JsonResponse|PaymentResource
    {
        $mission = Mission::where('id', $request->validated('mission_id'))->firstOrFail();

        $this->authorize('create', [Payment::class, $mission]);

        ['payment' => $payment, 'created' => $created] = $this->initiate->handle(
            $mission,
            $request->user(),
            (string) $request->header('Idempotency-Key'),
        );

        $payment->load(['payer', 'dispute']);

        $resource = new PaymentResource($payment);
        if (! $created) {
            return $resource->response()->setStatusCode(200);
        }

        return $resource->response()->setStatusCode(201);
    }
}
