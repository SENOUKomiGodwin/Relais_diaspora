<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;

/** `GET /api/v1/health` : sonde de santé publique, sans données. */
class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json(['status' => 'ok']);
    }
}
