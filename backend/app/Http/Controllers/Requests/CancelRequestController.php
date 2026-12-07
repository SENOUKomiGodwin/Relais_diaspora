<?php

namespace App\Http\Controllers\Requests;

use App\Domains\Requests\Application\CancelRequest;
use App\Http\Controllers\Controller;
use App\Http\Resources\RequestResource;
use App\Models\ServiceRequest;
use Illuminate\Http\Request;

/** `POST /api/v1/requests/{id}/cancel` : le client auteur annule. */
class CancelRequestController extends Controller
{
    public function __construct(private readonly CancelRequest $cancel) {}

    public function __invoke(Request $request, string $id): RequestResource
    {
        $model = ServiceRequest::where('id', $id)->firstOrFail();

        $this->authorize('cancel', $model);

        $cancelled = $this->cancel->handle($model);
        $cancelled->load(['client', 'items', 'mission']);

        return new RequestResource($cancelled);
    }
}
