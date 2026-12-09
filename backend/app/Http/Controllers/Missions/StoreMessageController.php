<?php

namespace App\Http\Controllers\Missions;

use App\Domains\Moderation\Application\SendMessage;
use App\Http\Controllers\Controller;
use App\Http\Requests\Missions\StoreMessagePayload;
use App\Http\Resources\MessageResource;
use App\Models\Mission;
use Illuminate\Http\JsonResponse;

/**
 * `POST /api/v1/missions/{id}/messages` : un participant envoie
 * un message. La réponse contient la version MASQUÉE et, le cas
 * échéant, `warnings` listant les règles déclenchées.
 */
class StoreMessageController extends Controller
{
    public function __construct(private readonly SendMessage $sendMessage) {}

    public function __invoke(StoreMessagePayload $request, string $id): JsonResponse
    {
        $mission = Mission::where('id', $id)->firstOrFail();

        $this->authorize('sendMessage', $mission);

        $warnings = [];
        $message = $this->sendMessage->handle(
            $mission,
            $request->user(),
            $request->validated('body'),
            $warnings,
        );
        $message->load('sender');

        $response = (new MessageResource($message))->response()->setStatusCode(201);
        if ($warnings !== []) {
            $response->setData(array_merge($response->getData(true), ['warnings' => $warnings]));
        }

        return $response;
    }
}
