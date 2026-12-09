<?php

namespace App\Http\Controllers\Webhooks;

use App\Domains\Payment\Application\ProcessPspWebhook;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * `POST /api/v1/webhooks/psp` : endpoint PUBLIC (pas de jeton
 * Sanctum) protégé par signature HMAC-SHA256 — `X-Signature` +
 * `X-Timestamp` (tolérance 5 min). Signature invalide → 401 ;
 * événement déjà traité (event_id unique) → 200 sans effet ;
 * événement valide pour une transition impossible → 200
 * enregistré sans changement de statut.
 */
class ProcessPspWebhookController extends Controller
{
    public function __construct(private readonly ProcessPspWebhook $process) {}

    public function __invoke(Request $request): JsonResponse
    {
        $result = $this->process->handle($request);

        return response()->json([
            'data' => [
                'received' => true,
                'duplicate' => $result['duplicate'],
            ],
        ]);
    }
}
