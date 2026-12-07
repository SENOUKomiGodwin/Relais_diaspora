<?php

namespace App\Http\Controllers\Requests;

use App\Http\Controllers\Controller;
use App\Http\Resources\RequestResource;
use App\Models\ServiceRequest;
use Illuminate\Http\Request;

/** `GET /api/v1/requests/{id}` : détail selon les règles de visibilité. */
class ShowRequestController extends Controller
{
    public function __invoke(Request $request, string $id): RequestResource
    {
        $model = ServiceRequest::with(['client', 'items', 'offers.provider', 'mission.provider'])
            ->where('id', $id)
            ->firstOrFail();

        $this->authorize('view', $model);

        return new RequestResource($model);
    }
}
