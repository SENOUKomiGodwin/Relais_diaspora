<?php

namespace App\Http\Controllers\Me;

use App\Http\Controllers\Controller;
use App\Http\Resources\MeResource;
use Illuminate\Http\Request;

/**
 * `GET /api/v1/me` : profil de l'utilisateur authentifié.
 * Vue dédiée (MeResource) : ni e-mail ni téléphone, contrairement
 * aux besoins internes du compte.
 */
class ShowMeController extends Controller
{
    public function __invoke(Request $request): MeResource
    {
        return new MeResource(
            $request->user()->loadMissing('providerProfile'),
        );
    }
}
