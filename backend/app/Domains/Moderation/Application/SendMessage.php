<?php

namespace App\Domains\Moderation\Application;

use App\Domains\Moderation\Application\Events\MessageSent;
use App\Domains\Requests\Domain\MissionStatus;
use App\Models\Message;
use App\Models\Mission;
use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * Cas d'usage : un participant envoie un message dans le chat de
 * sa mission (POST /missions/{id}/messages).
 *
 * Ordre des contrôles (chacun a son code HTTP) :
 * 1. politique chat acceptée → 428 sinon (premier message) ;
 * 2. mission dans un état de chat ouvert → 409 sinon
 *    (lecture seule après `confirmee`/`annulee`) ;
 * 3. ContactGuard : utilisateur non restreint (403), détection
 *    (masquage + journalisation, block → 422) ;
 * 4. enregistrement du texte MASQUÉ puis diffusion après coup.
 *
 * Le contexte du numéro découpé = les `detection.context_messages`
 * derniers messages du même expéditeur dans la même mission sur
 * `detection.context_window_minutes` minutes.
 */
class SendMessage
{
    /** États où le chat est ouvert à l'écriture. */
    private const CHAT_OPEN_STATES = [
        MissionStatus::Attribuee,
        MissionStatus::EnCours,
        MissionStatus::PreuveDeposee,
        MissionStatus::EnRoute,
        MissionStatus::Livree,
    ];

    public function __construct(private readonly ContactGuard $guard) {}

    /**
     * @param  array<int, string>|null  $warnings  rempli par
     *                                             référence quand un texte a été masqué.
     */
    public function handle(Mission $mission, User $sender, string $body, ?array &$warnings = null): Message
    {
        abort_unless($sender->hasAcceptedChatPolicy(), 428, 'Vous devez accepter la politique de confidentialité du chat avant votre premier message.');

        abort_unless(in_array($mission->status, self::CHAT_OPEN_STATES, true), 409, 'Le chat de cette mission est fermé.');

        $guarded = $this->guard->inspect($sender, $body, 'message', $this->contextMessages($mission, $sender));

        if ($guarded->blocked) {
            // La tentative est journalisée même si le message est refusé.
            $this->guard->flush($sender);
            throw ValidationException::withMessages([
                'body' => 'Ce message contient des coordonnées interdites.',
            ]);
        }

        $message = Message::create([
            'mission_id' => $mission->id,
            'sender_id' => $sender->id,
            'body' => $guarded->text,
            'was_masked' => $guarded->wasMasked,
        ]);

        $detections = $this->guard->flush($sender, $message->id);
        if ($detections !== []) {
            $message->forceFill(['detection_id' => $detections[0]->id])->save();
        }

        // `timestamps = false` : created_at vient du DEFAULT SQL,
        // il faut relire la ligne pour l'avoir en mémoire (réponse
        // et charge de l'événement).
        $message->refresh();

        if ($guarded->wasMasked && $warnings !== null) {
            $warnings[] = 'body : '.implode(', ', $guarded->labels).' masqué(s)';
        }

        // Diffusion après enregistrement : le worker Reverb ne peut
        // pas annoncer un message qui serait ensuite annulé.
        event(new MessageSent($message->load('sender')));

        return $message;
    }

    /**
     * Messages précédents du même expéditeur pour le numéro découpé.
     *
     * @return list<string>
     */
    private function contextMessages(Mission $mission, User $sender): array
    {
        return Message::where('mission_id', $mission->id)
            ->where('sender_id', $sender->id)
            ->where('created_at', '>=', now()->subMinutes(DetectionConfig::contextWindowMinutes()))
            ->orderByDesc('created_at')
            ->limit(DetectionConfig::contextMessages())
            ->pluck('body')
            ->reverse()
            ->values()
            ->all();
    }
}
