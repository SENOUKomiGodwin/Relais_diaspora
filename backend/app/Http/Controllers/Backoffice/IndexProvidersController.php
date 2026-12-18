<?php

namespace App\Http\Controllers\Backoffice;

use App\Domains\Identity\Domain\ProviderValidationStatus;
use App\Domains\Identity\Domain\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Backoffice\ListProvidersPayload;
use App\Http\Resources\BackofficeProviderResource;
use App\Models\User;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * `GET /api/v1/backoffice/providers` : liste paginée des
 * intervenants filtrable par `validation_status` (défaut
 * `en_attente`), réservée responsable/admin.
 * Vue publique uniquement : jamais d'e-mail ni de téléphone.
 */
class IndexProvidersController extends Controller
{
    public function __invoke(ListProvidersPayload $request): AnonymousResourceCollection
    {
        $status = $request->validated('validation_status')
            ?? ProviderValidationStatus::EnAttente->value;

        $providers = User::query()
            ->where('role', UserRole::Intervenant->value)
            ->whereHas('providerProfile', fn ($query) => $query
                ->where('validation_status', $status))
            ->with('providerProfile')
            ->latest('created_at')
            ->paginate(20);

        return BackofficeProviderResource::collection($providers);
    }
}
