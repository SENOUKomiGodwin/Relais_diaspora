<?php

namespace App\Domains\Moderation\Application\Detection;

use Normalizer as IntlNormalizer;

/**
 * Normalisation du texte avant détection — étape 1 de la chaîne
 * obligatoire NORMALISER → RÈGLES → SCORE → DÉCIDER → JOURNALISER.
 *
 * Appliqué caractère par caractère pour conserver la table de
 * correspondance vers l'original :
 * - minuscules ;
 * - NFKC par caractère (chiffres pleine chasse, ligatures…) ;
 * - suppression des marques diacritiques (é → e) et des caractères
 *   de format/invisibles (width nulle, ZWSP, BOM…) ;
 * - les confusions de caractères (O→0, l→1…) ne sont PAS faites ici :
 *   elles ne s'appliquent que dans les suites qui ressemblent à des
 *   chiffres (règle PhoneNumberRule), pas au texte entier.
 */
final class Normalizer
{
    public static function normalize(string $text): NormalizedText
    {
        preg_match_all('/./us', $text, $matches, PREG_OFFSET_CAPTURE);

        $chars = [];
        $offsets = [];
        $lengths = [];

        foreach ($matches[0] as [$char, $byteOffset]) {
            // Caractères de format (Cf) : espaces de largeur nulle,
            // ZWJ, BOM, soft hyphen… ils n'ont aucune valeur
            // sémantique et servent à contourner la détection.
            if (preg_match('/\p{Cf}/u', $char) === 1) {
                continue;
            }

            // NFKC puis décomposition canonique : 'é' → 'e' +
            // diacritique, puis on retire les diacritiques (\p{Mn}).
            $n = IntlNormalizer::normalize($char, IntlNormalizer::FORM_KC);
            if ($n === false) {
                $n = $char;
            }
            $decomposed = IntlNormalizer::normalize($n, IntlNormalizer::FORM_KD);
            if ($decomposed !== false) {
                $n = (string) preg_replace('/\p{Mn}/u', '', $decomposed);
            }

            // Minuscules en dernier : certains caractères se
            // décomposent en plusieurs lettres (ex. 'İ').
            $n = mb_strtolower($n);

            // Un caractère original peut produire plusieurs
            // caractères normalisés (ligature 'ﬁ' → 'fi') : tous
            // pointent vers le même caractère source.
            preg_match_all('/./us', $n, $out);
            foreach ($out[0] as $normalizedChar) {
                $chars[] = $normalizedChar;
                $offsets[] = $byteOffset;
                $lengths[] = strlen($char);
            }
        }

        return NormalizedText::fromMap(implode('', $chars), $offsets, $lengths);
    }
}
