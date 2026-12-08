<?php

use App\Domains\Requests\Domain\MissionStateMachine;
use App\Domains\Requests\Domain\MissionStatus;

/*
|--------------------------------------------------------------------------
| MissionStateMachine — transitions autorisées et canaux
|--------------------------------------------------------------------------
*/

it('autorise les transitions prévues avec leur canal', function (string $from, string $to, string $expected) {
    expect(MissionStateMachine::channel(MissionStatus::from($from), MissionStatus::from($to)))
        ->toBe($expected);
})->with([
    'attribuée → en_cours (intervenant)' => ['attribuee', 'en_cours', 'provider_step'],
    'attribuée → annulée (client)' => ['attribuee', 'annulee', 'client_cancel'],
    'en_cours → preuve_deposee (preuve exigée)' => ['en_cours', 'preuve_deposee', 'provider_step_proof'],
    'preuve_deposee → en_route' => ['preuve_deposee', 'en_route', 'provider_step'],
    'en_route → livree (code de remise)' => ['en_route', 'livree', 'delivery_code'],
    'livree → confirmee (paiement J6)' => ['livree', 'confirmee', 'payment'],
]);

it('refuse les sauts d\'étapes, les retours en arrière et les états initiaux', function (string $from, string $to) {
    expect(MissionStateMachine::channel(MissionStatus::from($from), MissionStatus::from($to)))
        ->toBeNull();
})->with([
    'attribuée → livree (saut)' => ['attribuee', 'livree'],
    'attribuée → en_route (saut)' => ['attribuee', 'en_route'],
    'en_cours → livree (saut)' => ['en_cours', 'livree'],
    'en_route → en_cours (retour)' => ['en_route', 'en_cours'],
    'livree → en_route (retour)' => ['livree', 'en_route'],
    'annulée → en_cours (état final)' => ['annulee', 'en_cours'],
    'confirmee → livree (état final)' => ['confirmee', 'livree'],
    'publiee → attribuee (hors machine)' => ['publiee', 'attribuee'],
    'en_cours → annulee (annulation tardive)' => ['en_cours', 'annulee'],
]);

it('n\'expose la confirmation que depuis livree', function () {
    expect(MissionStateMachine::allowsConfirmation(MissionStatus::Livree))->toBeTrue()
        ->and(MissionStateMachine::allowsConfirmation(MissionStatus::EnRoute))->toBeFalse();
});
