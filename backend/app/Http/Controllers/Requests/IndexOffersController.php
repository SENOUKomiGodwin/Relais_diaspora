<?php

namespace App\Http\Controllers\Requests;

use App\Http\Controllers\Controller;
use App\Http\Resources\OfferResource;
use App\Models\Offer;
use App\Models\ServiceRequest;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * `GET /api/v1/requests/{id}/offers` :
 * le client auteur voit toutes les offres ; un intervenant ne voit
 * que les siennes ; le back-office voit tout.
 */
class IndexOffersController extends Controller
{
    public function __invoke(Request $request, string $id): AnonymousResourceCollection
    {
        $model = ServiceRequest::where('id', $id)->firstOrFail();

        $this->authorize('viewAny', [Offer::class, $model]);

        $query = $model->offers()->with('provider')->latest();

        // Un intervenant ne voit que ses propres offres.
        $user = $request->user();
        if ($user instanceof User && $user->role->value === 'intervenant') {
            $query->where('provider_id', $user->id);
        }

        return OfferResource::collection($query->paginate(50));
    }
}
