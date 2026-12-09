<?php

namespace App\Http\Controllers\Missions;

use App\Http\Controllers\Controller;
use App\Http\Resources\MessageResource;
use App\Models\Mission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * `GET /api/v1/missions/{id}/messages` : historique du chat,
 * paginé par ordre chronologique (page 1 = plus anciens),
 * réservé aux deux participants de la mission.
 */
class IndexMessagesController extends Controller
{
    public function __invoke(Request $request, string $id): AnonymousResourceCollection
    {
        $mission = Mission::where('id', $id)->firstOrFail();

        $this->authorize('viewMessages', $mission);

        $messages = $mission->messages()
            ->with('sender')
            ->orderBy('created_at')
            ->orderBy('id')
            ->paginate(20);

        return MessageResource::collection($messages);
    }
}
