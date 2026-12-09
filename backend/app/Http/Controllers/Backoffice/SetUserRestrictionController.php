<?php

namespace App\Http\Controllers\Backoffice;

use App\Domains\Moderation\Application\SetUserRestriction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Backoffice\SetRestrictionPayload;
use App\Http\Resources\PublicUserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;

/**
 * `POST /api/v1/backoffice/users/{id}/restriction` : un
 * responsable/admin confirme ou lève une restriction utilisateur.
 * La décision est humaine et tracée dans `audit_logs`.
 */
class SetUserRestrictionController extends Controller
{
    public function __construct(private readonly SetUserRestriction $setRestriction) {}

    public function __invoke(SetRestrictionPayload $request, string $id): JsonResponse
    {
        $target = User::where('id', $id)->firstOrFail();

        $user = $this->setRestriction->handle(
            $target,
            $request->user(),
            $request->validated('action'),
            $request->validated('motif'),
            $request->validated('until'),
        );

        return (new PublicUserResource($user))->response();
    }
}
