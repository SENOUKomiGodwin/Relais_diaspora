<?php

namespace App\Domains\Calls\Application\Events;

use App\Models\Mission;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * « Appel entrant » : diffusé sur le canal privé `mission.{id}`
 * quand le PREMIER participant obtient son jeton — les deux
 * participants seulement (routes/channels.php). La charge ne
 * contient que l'appelant via PublicUserResource (id, pseudo,
 * rôle) : ni numéro, ni e-mail, ni donnée de salle.
 */
class CallRequested implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public readonly Mission $mission,
        public readonly string $callerId,
        public readonly string $callerPseudo,
        public readonly string $callerRole,
    ) {}

    /** @return array<int, PrivateChannel> */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('mission.'.$this->mission->id)];
    }

    public function broadcastAs(): string
    {
        return 'call.requested';
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        return [
            'caller' => [
                'id' => $this->callerId,
                'pseudo' => $this->callerPseudo,
                'role' => $this->callerRole,
            ],
        ];
    }
}
