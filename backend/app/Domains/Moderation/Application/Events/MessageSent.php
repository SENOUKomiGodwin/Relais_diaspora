<?php

namespace App\Domains\Moderation\Application\Events;

use App\Http\Resources\PublicUserResource;
use App\Models\Message;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Publié après l'enregistrement d'un message de chat, sur le canal
 * privé `mission.{id}` — les deux participants seulement
 * (autorisation dans routes/channels.php).
 *
 * La charge utile ne contient QUE la version masquée (`body`),
 * `was_masked` et l'expéditeur via PublicUserResource — jamais le
 * texte original ni les coordonnées (règle absolue du projet).
 * Appelé APRÈS l'écriture : ShouldBroadcast passe par la file
 * Redis et le worker, jamais dans la requête.
 */
class MessageSent implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public readonly Message $message) {}

    /** @return array<int, PrivateChannel> */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('mission.'.$this->message->mission_id)];
    }

    public function broadcastAs(): string
    {
        return 'message.sent';
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        return [
            'id' => $this->message->id,
            'sender' => (new PublicUserResource($this->message->sender))->resolve(request()),
            'body' => $this->message->body,
            'was_masked' => $this->message->was_masked,
            'created_at' => $this->message->created_at?->toIso8601String(),
        ];
    }
}
