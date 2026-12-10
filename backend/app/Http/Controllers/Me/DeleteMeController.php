<?php

namespace App\Http\Controllers\Me;

use App\Domains\Identity\Application\AnonymizeAccount;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * `DELETE /api/v1/me` : anonymise le compte de l'appelant
 * (droit à l'effacement, loi n° 2019-014). Le compte reste en
 * base pour préserver missions, historique et journal ; les
 * données personnelles sont remplacées et les jetons révoqués.
 */
class DeleteMeController extends Controller
{
    public function __construct(private readonly AnonymizeAccount $anonymize) {}

    public function __invoke(Request $request): JsonResponse
    {
        $this->anonymize->handle($request->user());

        return response()->json(['data' => ['deleted' => true]]);
    }
}
