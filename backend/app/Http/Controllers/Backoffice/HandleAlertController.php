<?php

namespace App\Http\Controllers\Backoffice;

use App\Domains\Moderation\Application\HandleAlert;
use App\Http\Controllers\Controller;
use App\Http\Requests\Backoffice\HandleAlertPayload;
use App\Http\Resources\AlertResource;
use App\Models\Alert;
use Illuminate\Http\JsonResponse;

/**
 * `POST /api/v1/backoffice/alerts/{id}/handle` : un
 * responsable/admin fait passer une alerte à `en_cours` ou
 * `traitee`, avec une résolution (texte libre inspecté par
 * ContactGuard). Réservé au back-office via le middleware `role`.
 */
class HandleAlertController extends Controller
{
    public function __construct(private readonly HandleAlert $handleAlert) {}

    public function __invoke(HandleAlertPayload $request, string $id): JsonResponse
    {
        $alert = Alert::where('id', $id)->firstOrFail();

        $warnings = [];
        $alert = $this->handleAlert->handle(
            $alert,
            $request->user(),
            $request->validated('status'),
            $request->validated('resolution'),
            $warnings,
        );
        $alert->load(['user', 'detection', 'handler']);

        $response = (new AlertResource($alert))->response();
        if ($warnings !== []) {
            $response->setData(array_merge($response->getData(true), ['warnings' => $warnings]));
        }

        return $response;
    }
}
