<?php

namespace App\Domains\Requests\Application;

use App\Domains\Requests\Domain\RequestStatus;
use App\Models\ServiceRequest;
use Illuminate\Support\Facades\DB;

/**
 * Cas d'usage : annulation d'une demande par son client auteur.
 * Autorisée uniquement au statut `publiee` — une demande attribuée
 * a déjà une mission en cours et ne s'annule pas ici (409 sinon).
 */
class CancelRequest
{
    public function handle(ServiceRequest $request): ServiceRequest
    {
        // La policy a déjà vérifié que l'appelant est l'auteur ; on
        // verrouille la ligne pour éviter une attribution concurrente.
        return DB::transaction(function () use ($request) {
            $locked = ServiceRequest::whereKey($request->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== RequestStatus::Publiee) {
                abort(409, 'Seule une demande publiée peut être annulée.');
            }

            $locked->forceFill(['status' => RequestStatus::Annulee->value])->save();

            return $locked;
        });
    }
}
