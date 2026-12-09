<?php

namespace App\Domains\Moderation\Application;

use App\Domains\Identity\Domain\UserStatus;
use App\Domains\Moderation\Application\Detection\ContactDetector;
use App\Domains\Moderation\Application\Detection\DetectionResult;
use App\Domains\Moderation\Domain\AlertReason;
use App\Domains\Moderation\Domain\DetectionDecision;
use App\Models\Alert;
use App\Models\Detection;
use App\Models\User;

/**
 * ContactGuard — point d'entrée UNIQUE du moteur de détection
 * pour tous les textes libres de l'API (chat, demandes, offres,
 * notes d'étape, résolution d'alerte).
 *
 * Responsabilités :
 * - refuser les écritures d'un utilisateur RESTREINT (403) ;
 * - inspecter le texte via ContactDetector ;
 * - journaliser chaque détection dans `detections` (règles et
 *   score, JAMAIS le texte) via `flush()` ;
 * - créer les alertes `manager_contact`, `circumvention` et
 *   `recidive`, et appliquer la restriction temporaire au seuil ;
 * - la décision `block` est signalée à l'appelant qui rejette en
 *   422 après avoir journalisé la tentative.
 *
 * Le cycle de vie : `inspect()` peut être appelé plusieurs fois
 * (un champ par texte) puis `flush()` UNE fois avec l'identifiant
 * de l'objet créé — les détections sont alors rattachées à la
 * source et les alertes/récidives évaluées une seule fois.
 */
final class ContactGuard
{
    /** Règles qui déclenchent une alerte back-office. */
    private const ALERT_RULES = [
        'manager_contact' => AlertReason::ManagerContact,
        'circumvention' => AlertReason::Circumvention,
    ];

    /**
     * Détections en attente de `flush()` : une entrée par texte
     * inspecté avec détection (jamais les `pass`).
     *
     * @var list<array{user: User, sourceType: string, result: DetectionResult}>
     */
    private array $pending = [];

    public function __construct(private readonly ContactDetector $detector) {}

    /**
     * Inspecte un texte libre. Renvoie le texte à stocker (masqué
     * si besoin). 403 si l'utilisateur est restreint.
     *
     * @param  list<string>  $contextTexts  messages précédents du
     *                                      même expéditeur (numéro découpé, chat uniquement).
     */
    public function inspect(User $user, string $text, string $sourceType, array $contextTexts = []): GuardedText
    {
        $this->ensureNotRestricted($user);

        // Texte vide ou très court : rien à inspecter.
        if (trim($text) === '') {
            return new GuardedText($text, false, false, []);
        }

        $result = $this->detector->inspect($text, $contextTexts);

        if ($result->decision === DetectionDecision::Pass) {
            return new GuardedText($text, false, false, []);
        }

        $this->pending[] = ['user' => $user, 'sourceType' => $sourceType, 'result' => $result];

        return new GuardedText(
            text: $result->maskedText,
            wasMasked: $result->decision === DetectionDecision::Mask,
            blocked: $result->decision === DetectionDecision::Block,
            labels: $this->labelsOf($result),
        );
    }

    /**
     * Persiste les détections en attente pour cet utilisateur,
     * rattache `source_id`, crée les alertes et évalue la récidive.
     *
     * @return list<Detection> les détections créées (id à reporter
     *                         dans messages.detection_id le cas échéant).
     */
    public function flush(User $user, ?string $sourceId = null): array
    {
        $detections = [];

        foreach ($this->pending as $index => $item) {
            if ($item['user']->id !== $user->id) {
                continue;
            }
            /** @var DetectionResult $result */
            $result = $item['result'];
            $detections[] = Detection::create([
                'user_id' => $user->id,
                'source_type' => $item['sourceType'],
                'source_id' => $sourceId,
                'score' => $result->score,
                'decision' => $result->decision->value,
                'rules' => $result->rules,
            ]);
            unset($this->pending[$index]);
        }
        $this->pending = array_values($this->pending);

        if ($detections !== []) {
            $this->createAlerts($user, $detections);
            $this->checkRecidive($user);
        }

        return $detections;
    }

    /**
     * 403 si le compte est sous restriction active : interdit
     * l'envoi de messages et de textes libres (spec J5).
     */
    private function ensureNotRestricted(User $user): void
    {
        abort_if($user->isRestricted(), 403, 'Votre compte est temporairement restreint : vous ne pouvez plus publier de texte libre.');
    }

    /** @param  list<Detection>  $detections */
    private function createAlerts(User $user, array $detections): void
    {
        foreach ($detections as $detection) {
            // Une alerte par détection, priorité à la demande de
            // contact du responsable sur le contournement.
            $reason = null;
            foreach (self::ALERT_RULES as $rule => $alertReason) {
                if (in_array($rule, $detection->rules, true)) {
                    $reason = $alertReason;
                    break;
                }
            }
            if ($reason === null) {
                continue;
            }

            // Pas de doublon : une alerte ouverte/en cours pour la
            // même détection n'a pas de sens (détection = 1 alerte max).
            Alert::create([
                'detection_id' => $detection->id,
                'user_id' => $user->id,
                'reason' => $reason->value,
                'status' => 'ouverte',
            ]);
        }
    }

    /**
     * Récidive : au-delà de `detection.max_hits` détections sur
     * `detection.window_days`, restriction temporaire + alerte
     * `recidive` (une seule par fenêtre).
     */
    private function checkRecidive(User $user): void
    {
        $maxHits = DetectionConfig::maxHits();
        $windowDays = DetectionConfig::windowDays();
        $since = now()->subDays($windowDays);

        $hits = Detection::where('user_id', $user->id)
            ->where('created_at', '>=', $since)
            ->count();
        if ($hits < $maxHits) {
            return;
        }

        // Restriction temporaire : un humain (back-office) décide
        // ensuite de la lever ou de la confirmer (J5).
        if (! $user->isRestricted()) {
            $user->forceFill([
                'status' => UserStatus::Restreint->value,
                'restricted_until' => now()->addDays($windowDays),
            ])->save();
        }

        $recentAlert = Alert::where('user_id', $user->id)
            ->where('reason', AlertReason::Recidive->value)
            ->where('created_at', '>=', $since)
            ->exists();
        if ($recentAlert) {
            return;
        }

        Alert::create([
            'user_id' => $user->id,
            'reason' => AlertReason::Recidive->value,
            'status' => 'ouverte',
        ]);
    }

    /** Libellés uniques des règles déclenchées, pour `warnings`. */
    private function labelsOf(DetectionResult $result): array
    {
        $labels = [];
        foreach ($result->hits as $hit) {
            $labels[$hit->rule] = $hit->label;
        }

        return array_values($labels);
    }
}
