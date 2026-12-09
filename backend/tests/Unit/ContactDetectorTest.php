<?php

use App\Domains\Moderation\Application\Detection\ContactDetector;
use App\Domains\Moderation\Application\Detection\Normalizer;
use App\Domains\Moderation\Application\Detection\Rules\PhoneNumberRule;

/*
|--------------------------------------------------------------------------
| ContactDetector — corpus de mesure (rappel ≥ 90 %, précision ≥ 85 %)
|--------------------------------------------------------------------------
|
| corpus_detection.csv     : les 60 messages du cahier des charges
|                            (M01–M40 développement, M41–M60 contrôle) ;
| corpus_detection_extra.csv : 30 messages nouveaux (argot, fautes,
|                            homoglyphes, nombres en lettres, mixte).
|
| « Positif » = message à bloquer ou masquer. Pour « suite de Mxx »,
| le message référencé est fourni comme contexte (numéro découpé).
| Le test affiche les faux négatifs et faux positifs par identifiant.
|
*/

function corpusRows(string $file): array
{
    $rows = [];
    $fh = fopen(__DIR__.'/../Fixtures/'.$file, 'r');
    while (($line = fgetcsv($fh, separator: ',', escape: '')) !== false) {
        if (count($line) < 4) {
            continue;
        }
        [$id, $message, $etiquette, $categorie, $contexte] = array_pad($line, 5, '');
        $rows[$id] = [
            'id' => $id,
            'message' => $message,
            'etiquette' => $etiquette,
            'contexte' => $contexte,
        ];
    }
    fclose($fh);

    return $rows;
}

/**
 * @param  array<string, array{id: string, message: string, etiquette: string, contexte: string}>  $rows
 * @param  callable(array): bool  $wanted
 * @return array{fn: list<string>, fp: list<string>, recall: float, precision: float}
 */
function corpusMetrics(array $rows, callable $wanted): array
{
    $detector = new ContactDetector;
    $fn = [];
    $fp = [];
    $tp = 0;
    $tn = 0;

    foreach ($rows as $row) {
        if (! $wanted($row)) {
            continue;
        }
        // « suite de Mxx » : le message référencé est le contexte.
        $context = [];
        if (preg_match('/suite de (M\d+)/', $row['contexte'], $m) && isset($rows[$m[1]])) {
            $context = [$rows[$m[1]]['message']];
        }
        $detected = $detector->inspect($row['message'], $context)->decision->value !== 'pass';
        $positive = $row['etiquette'] === 'bloquer';

        if ($positive && ! $detected) {
            $fn[] = $row['id'];
        } elseif (! $positive && $detected) {
            $fp[] = $row['id'];
        } elseif ($positive) {
            $tp++;
        } else {
            $tn++;
        }
    }

    $positives = $tp + count($fn);
    $detectedTotal = $tp + count($fp);

    return [
        'fn' => $fn,
        'fp' => $fp,
        'recall' => $positives > 0 ? $tp / $positives : 1.0,
        'precision' => $detectedTotal > 0 ? $tp / $detectedTotal : 1.0,
    ];
}

it('atteint rappel ≥ 90 % et précision ≥ 85 % sur le corpus complet', function () {
    $rows = corpusRows('corpus_detection.csv') + corpusRows('corpus_detection_extra.csv');
    $metrics = corpusMetrics($rows, fn () => true);

    dump([
        'fn' => $metrics['fn'],
        'fp' => $metrics['fp'],
        'recall' => round($metrics['recall'] * 100, 1),
        'precision' => round($metrics['precision'] * 100, 1),
    ]);

    expect($metrics['recall'])->toBeGreaterThanOrEqual(0.90)
        ->and($metrics['precision'])->toBeGreaterThanOrEqual(0.85);
});

it('mesure les trois jeux séparément (développement, contrôle, nouveaux)', function () {
    $corpus = corpusRows('corpus_detection.csv');
    $extra = corpusRows('corpus_detection_extra.csv');

    $dev = corpusMetrics($corpus, fn ($r) => str_starts_with($r['id'], 'M') && (int) substr($r['id'], 1) <= 40);
    $control = corpusMetrics($corpus, fn ($r) => str_starts_with($r['id'], 'M') && (int) substr($r['id'], 1) > 40);
    $new = corpusMetrics($extra, fn () => true);

    dump([
        'dev' => ['fn' => $dev['fn'], 'fp' => $dev['fp'], 'recall' => round($dev['recall'] * 100, 1), 'precision' => round($dev['precision'] * 100, 1)],
        'control' => ['fn' => $control['fn'], 'fp' => $control['fp'], 'recall' => round($control['recall'] * 100, 1), 'precision' => round($control['precision'] * 100, 1)],
        'new' => ['fn' => $new['fn'], 'fp' => $new['fp'], 'recall' => round($new['recall'] * 100, 1), 'precision' => round($new['precision'] * 100, 1)],
    ]);

    foreach (['dev' => $dev, 'control' => $control, 'new' => $new] as $name => $m) {
        expect($m['recall'])->toBeGreaterThanOrEqual(0.90, "$name rappel")
            ->and($m['precision'])->toBeGreaterThanOrEqual(0.85, "$name précision");
    }
});

it('masque un numéro de téléphone local et un numéro international', function () {
    $detector = new ContactDetector;

    $local = $detector->inspect('Appelle-moi au 90 12 34 56');
    expect($local->decision->value)->not->toBe('pass')
        ->and($local->maskedText)->not->toContain('90 12 34 56')
        ->and($local->maskedText)->toContain('Appelle-moi');

    $intl = $detector->inspect('mon tel +228 90 12 34 56 stp');
    expect($intl->decision->value)->not->toBe('pass')
        ->and($intl->maskedText)->not->toContain('22890123456')
        ->and($intl->maskedText)->not->toContain('+228');
});

it('masque un numéro écrit en toutes lettres et en homoglyphes', function () {
    $detector = new ContactDetector;

    $words = $detector->inspect('neuf zéro un deux trois quatre cinq six, c\'est mon numéro');
    expect($words->decision->value)->not->toBe('pass');

    $lookalikes = $detector->inspect('mon numéro : 9O.l2.34.56');
    expect($lookalikes->decision->value)->not->toBe('pass')
        ->and($lookalikes->maskedText)->not->toContain('9O.l2.34.56');
});

it('détecte le numéro découpé sur deux messages via le contexte', function () {
    $detector = new ContactDetector;

    // Seul, « 34 56 » est indétectable ; avec « 90 12 » en contexte,
    // la suite forme un numéro local à 8 chiffres.
    expect($detector->inspect('34 56')->decision->value)->toBe('pass');

    $split = $detector->inspect('34 56', ['Note mon numéro : 90 12']);
    expect($split->decision->value)->not->toBe('pass');
});

it('laisse passer les nombres légitimes (prix, dates, références)', function () {
    $detector = new ContactDetector;

    foreach ([
        'Le budget maximum est de 25 000 FCFA pour les provisions.',
        'Le rendez-vous est fixé au 12/12/2026 à 9h.',
        'Commande n° 4829, 3 sacs de riz de 25 kg et 2 bidons.',
        'Référence du reçu : REC-2026-0042.',
        'Mon budget : 100 000 FCFA, livraison avant le 20.',
        'Numéro de suivi : 20261201, arrivée prévue à 16h45.',
        'Total : 12 500 + 3 000 de transport = 15 500 FCFA.',
    ] as $legit) {
        expect($detector->inspect($legit)->decision->value)
            ->toBe('pass', "Faux positif sur : $legit");
    }
});

it('ne modifie pas le texte normalisé pour les accents et NFKC', function () {
    $normalized = Normalizer::normalize('Été —１２３');

    expect($normalized->text)->toBe('ete —123');
});

it('expose le contexte de chiffres pour le numéro découpé', function () {
    $digits = PhoneNumberRule::trailingDigits(
        Normalizer::normalize('Note mon numéro : 90 12')
    );

    expect($digits)->toBe('9012');
});
