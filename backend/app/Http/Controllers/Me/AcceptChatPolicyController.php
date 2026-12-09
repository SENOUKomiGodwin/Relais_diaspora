<?php

namespace App\Http\Controllers\Me;

use App\Domains\Moderation\Application\AcceptChatPolicy;
use App\Http\Controllers\Controller;
use App\Http\Resources\PublicUserResource;
use Illuminate\Http\JsonResponse;

/**
 * `POST /api/v1/me/chat-policy/accept` : l'utilisateur authentifié
 * accepte la politique anti-contournement du chat (obligatoire
 * avant le premier message — sinon 428).
 */
class AcceptChatPolicyController extends Controller
{
    public function __construct(private readonly AcceptChatPolicy $accept) {}

    public function __invoke(): JsonResponse
    {
        $user = $this->accept->handle(request()->user());

        return response()->json([
            'user' => new PublicUserResource($user),
            'chat_policy_accepted_at' => $user->chat_policy_accepted_at?->toIso8601String(),
        ]);
    }
}
