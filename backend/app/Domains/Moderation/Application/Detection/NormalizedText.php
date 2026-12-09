<?php

namespace App\Domains\Moderation\Application\Detection;

/**
 * Texte normalisé + table de correspondance vers l'original.
 *
 * Chaque caractère du texte normalisé connaît l'offset octet et la
 * longueur du caractère original qui l'a produit. Les règles
 * détectent sur le texte normalisé (minuscules, sans accents, sans
 * caractères invisibles, NFKC) puis convertissent leurs plages en
 * offsets de l'original pour le masquage — jamais l'inverse.
 */
final class NormalizedText
{
    /**
     * @param  array<int, int>  $charOffsets  index caractère → offset octet dans l'original
     * @param  array<int, int>  $charLengths  index caractère → longueur en octets du caractère original
     * @param  array<int, int>  $byteOffsets  index caractère → offset octet dans le texte normalisé
     */
    private function __construct(
        public readonly string $text,
        private readonly array $charOffsets,
        private readonly array $charLengths,
        private readonly array $byteOffsets,
    ) {}

    /**
     * @param  array<int, int>  $charOffsets
     * @param  array<int, int>  $charLengths
     */
    public static function fromMap(string $text, array $charOffsets, array $charLengths): self
    {
        $byteOffsets = [];
        $pos = 0;
        foreach (mb_str_split($text) as $char) {
            $byteOffsets[] = $pos;
            $pos += strlen($char);
        }

        return new self($text, $charOffsets, $charLengths, $byteOffsets);
    }

    /** Longueur du texte normalisé en caractères. */
    public function length(): int
    {
        return count($this->byteOffsets);
    }

    /**
     * Index du caractère normalisé contenant l'offset octet donné
     * (offsets de fin de plage inclus : on cherche le caractère
     * qui CONTIENT l'octet `byteOffset - 1` pour les fins).
     */
    public function charIndexAtByteOffset(int $byteOffset): int
    {
        // Recherche dichotomique sur byteOffsets (offsets croissants).
        $low = 0;
        $high = count($this->byteOffsets) - 1;
        while ($low < $high) {
            $mid = intdiv($low + $high + 1, 2);
            if ($this->byteOffsets[$mid] <= $byteOffset) {
                $low = $mid;
            } else {
                $high = $mid - 1;
            }
        }

        return $low;
    }

    /**
     * Convertit une plage `[start, end)` en offsets OCTETS de
     * l'original (demi-ouverte comme substr).
     *
     * @return array{0: int, 1: int}
     */
    public function toOriginalSpan(int $byteStart, int $byteEnd): array
    {
        if ($byteEnd <= $byteStart || $this->byteOffsets === []) {
            return [$byteStart, $byteStart];
        }

        $first = $this->charIndexAtByteOffset($byteStart);
        $last = $this->charIndexAtByteOffset($byteEnd - 1);

        return [
            $this->charOffsets[$first],
            $this->charOffsets[$last] + $this->charLengths[$last],
        ];
    }
}
