<?php

namespace App\Http\Controllers\Requests;

use App\Domains\Requests\Application\RequestQueries;
use App\Http\Controllers\Controller;
use App\Http\Requests\Requests\ListRequestsPayload;
use App\Http\Resources\RequestResource;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/** `GET /api/v1/requests` : liste paginée, filtrée par rôle. */
class IndexRequestsController extends Controller
{
    public function __construct(private readonly RequestQueries $queries) {}

    public function __invoke(ListRequestsPayload $request): AnonymousResourceCollection
    {
        $paginator = $this->queries
            ->visibleTo($request->user(), $request->validated())
            ->paginate(15);

        return RequestResource::collection($paginator);
    }
}
