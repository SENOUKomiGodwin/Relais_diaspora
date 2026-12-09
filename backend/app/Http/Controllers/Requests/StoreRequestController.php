<?php

namespace App\Http\Controllers\Requests;

use App\Domains\Requests\Application\PublishRequest;
use App\Http\Controllers\Controller;
use App\Http\Requests\Requests\StoreRequestPayload;
use App\Http\Resources\RequestResource;
use App\Models\ServiceRequest;
use Illuminate\Http\JsonResponse;

/** `POST /api/v1/requests` : un client publie une demande. */
class StoreRequestController extends Controller
{
    public function __construct(private readonly PublishRequest $publish) {}

    public function __invoke(StoreRequestPayload $request): JsonResponse
    {
        $this->authorize('create', ServiceRequest::class);

        $warnings = [];
        $model = $this->publish->handle($request->user(), $request->validated(), $warnings);
        $model->load(['client', 'items', 'mission']);

        $response = (new RequestResource($model))->response()->setStatusCode(201);
        if ($warnings !== []) {
            $response->setData(array_merge($response->getData(true), ['warnings' => $warnings]));
        }

        return $response;
    }
}
