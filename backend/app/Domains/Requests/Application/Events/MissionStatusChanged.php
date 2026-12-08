<?php

namespace App\Domains\Requests\Application\Events;

use App\Http\Resources\MissionStepResource;
use App\Models\MissionStep;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Publié après chaque transition de mission validée, sur le canal
 * privé `mission.{id}` — les deux participants seulement
 * (autorisation dans routes/channels.php).
 *
 * `ShouldBroadcast` (et non `ShouldBroadcastNow`) : la diffusion
 * passe par la file Redis et le worker, jamais dans la requête.
 * Les cas d'usage l'appellent APRÈS le commit de la transaction,
 * donc jamais de statut éphémère ni de code de remise dans la
 * charge utile : seul le pas franchi et son statut sont diffusés.
 */
class MissionStatusChanged implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public readonly MissionStep $step,
        public readonly string $status,
    ) {}

    /** @return array<int, PrivateChannel> */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('mission.'.$this->step->mission_id)];
    }

    public function broadcastAs(): string
    {
        return 'mission.status_changed';
    }

    /** @return array{status: string, step: array<string, mixed>} */
    public function broadcastWith(): array
    {
        return [
            'status' => $this->status,
            'step' => (new MissionStepResource($this->step))->resolve(request()),
        ];
    }
}
