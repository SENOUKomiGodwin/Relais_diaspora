<?php

namespace App\Domains\Moderation\Application\Detection;

use App\Domains\Moderation\Application\Detection\Rules\CircumventionRule;
use App\Domains\Moderation\Application\Detection\Rules\EmailRule;
use App\Domains\Moderation\Application\Detection\Rules\ManagerContactRule;
use App\Domains\Moderation\Application\Detection\Rules\PhoneNumberRule;
use App\Domains\Moderation\Application\Detection\Rules\SocialNetworkRule;
use App\Domains\Moderation\Application\Detection\Rules\UrlRule;
use App\Domains\Moderation\Domain\DetectionDecision;

/**
 * ContactDetector — moteur de détection de contacts par règles.
 *
 * Chaîne obligatoire : NORMALISER → RÈGLES+DICTIONNAIRE → SCORE →
 * DÉCIDER → (JOURNALISER, côté ContactGuard).
 *
 * - Chaque règle inspecte le texte normalisé et retourne des
 *   occurrences avec leurs plages dans l'original ;
 * - le score est la somme des poids des règles DISTINCTES
 *   déclenchées (une règle qui tire plusieurs fois ne compte
 *   qu'une fois), borné à 100 ;
 * - une règle dont toutes les plages sont déjà couvertes par une
 *   règle plus lourde n'est pas comptée deux fois (un e-mail
 *   « x@gmail.com » ne déclenche pas aussi « url » pour le score) ;
 * - décision : score ≥ 85 → block (422), ≥ 30 → mask, sinon pass.
 *   Par défaut on masque et on avertit ; le blocage est réservé
 *   aux textes à plusieurs vecteurs de contact.
 *
 * Le texte ORIGINAL n'est jamais journalisé : seules les règles
 * et le score le sont (detections.rules / detections.score).
 */
final class ContactDetector
{
    /** Seuil de blocage (rejet 422). */
    private const BLOCK_THRESHOLD = 85;

    /** Seuil de masquage (texte stocké caviardé + warning). */
    private const MASK_THRESHOLD = 30;

    /** @var list<Rule> */
    private array $rules;

    public function __construct()
    {
        $this->rules = [
            new PhoneNumberRule,
            new EmailRule,
            new UrlRule,
            new SocialNetworkRule,
            new ManagerContactRule,
            new CircumventionRule,
        ];
    }

    /**
     * @param  list<string>  $contextTexts  Textes précédents du même
     *                                      expéditeur (chat) pour le numéro découpé — déjà masqués
     *                                      à l'enregistrement, on n'en retient que les chiffres
     *                                      finaux.
     */
    public function inspect(string $text, array $contextTexts = []): DetectionResult
    {
        $normalized = Normalizer::normalize($text);
        $contextDigits = $this->contextDigits($contextTexts);

        $hits = [];
        foreach ($this->rules as $rule) {
            foreach ($rule->inspect($normalized, ['digits' => $contextDigits]) as $hit) {
                $hits[] = $hit;
            }
        }

        $counted = $this->dedupeSubsumed($hits);
        $score = min(100, array_sum(array_map(
            fn (Hit $hit) => $hit->weight,
            $counted,
        )));
        $decision = $this->decide($score);

        return new DetectionResult(
            score: $score,
            decision: $decision,
            maskedText: $decision === DetectionDecision::Mask ? $this->mask($text, $hits) : $text,
            rules: $this->ruleNames($hits),
            hits: $hits,
        );
    }

    /**
     * Chiffres de contexte pour le numéro découpé : les fragments
     * de chiffres en fin de chaque message précédent, dans l'ordre
     * chronologique (« 90 12 » puis « 34 56 » → « 9012 » + « 34 »…).
     *
     * @param  list<string>  $contextTexts
     */
    private function contextDigits(array $contextTexts): string
    {
        $digits = '';
        foreach ($contextTexts as $contextText) {
            $digits .= PhoneNumberRule::trailingDigits(Normalizer::normalize($contextText));
        }

        return substr($digits, -30);
    }

    /**
     * Retire les règles dont toutes les plages sont couvertes par
     * des règles plus lourges déjà retenues (évite de compter
     * « url » à l'intérieur d'un « email » détecté).
     *
     * @param  list<Hit>  $hits
     * @return list<Hit>
     */
    private function dedupeSubsumed(array $hits): array
    {
        usort($hits, fn (Hit $a, Hit $b) => $b->weight <=> $a->weight);

        $accepted = [];
        foreach ($hits as $hit) {
            $covered = true;
            foreach ($hit->spans as [$start, $end]) {
                $inside = false;
                foreach ($accepted as $kept) {
                    foreach ($kept->spans as [$kStart, $kEnd]) {
                        if ($start >= $kStart && $end <= $kEnd) {
                            $inside = true;
                            break 2;
                        }
                    }
                }
                if (! $inside) {
                    $covered = false;
                    break;
                }
            }
            if (! $covered) {
                $accepted[] = $hit;
            }
        }

        return $accepted;
    }

    private function decide(int $score): DetectionDecision
    {
        if ($score >= self::BLOCK_THRESHOLD) {
            return DetectionDecision::Block;
        }
        if ($score >= self::MASK_THRESHOLD) {
            return DetectionDecision::Mask;
        }

        return DetectionDecision::Pass;
    }

    /**
     * Remplace chaque plage détectée par l'étiquette de sa règle.
     * Les plages qui se chevauchent sont fusionnées (une seule
     * étiquette). Retourne le texte caviardé, jamais l'original.
     *
     * @param  list<Hit>  $hits
     */
    private function mask(string $text, array $hits): string
    {
        // [début, fin, libellé] en octets de l'original.
        $spans = [];
        foreach ($hits as $hit) {
            foreach ($hit->spans as [$start, $end]) {
                if ($end > $start) {
                    $spans[] = [$start, $end, '['.$this->labelFor($hit).']'];
                }
            }
        }
        if ($spans === []) {
            return '[contact masqué]';
        }

        usort($spans, fn (array $a, array $b) => $a[0] <=> $b[0]);

        // Fusionne les plages qui se chevauchent ou se touchent.
        $merged = [];
        foreach ($spans as [$start, $end, $label]) {
            $last = count($merged) - 1;
            if ($last >= 0 && $start <= $merged[$last][1]) {
                $merged[$last][1] = max($merged[$last][1], $end);
            } else {
                $merged[] = [$start, $end, $label];
            }
        }

        // Remplacement de la fin vers le début : les offsets
        // restent valides sans recalcul.
        $masked = $text;
        foreach (array_reverse($merged) as [$start, $end, $label]) {
            $masked = substr($masked, 0, $start).$label.substr($masked, $end);
        }

        return $masked;
    }

    private function labelFor(Hit $hit): string
    {
        return match ($hit->rule) {
            'phone_number' => 'numéro masqué',
            'email' => 'e-mail masqué',
            'url' => 'lien masqué',
            default => 'contact masqué',
        };
    }

    /** @param  list<Hit>  $hits  @return list<string> */
    private function ruleNames(array $hits): array
    {
        return array_values(array_unique(array_map(fn (Hit $hit) => $hit->rule, $hits)));
    }
}
