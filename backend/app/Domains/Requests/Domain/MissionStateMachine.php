<?php

namespace App\Domains\Requests\Domain;

/**
 * Machine à états de la mission : SEUL endroit qui décide si une
 * transition est autorisée. Les cas d'usage (DeclareStep,
 * GenerateDeliveryCode/ValidateDeliveryCode, CancelMission) la
 * consultent sous verrou `lockForUpdate` ; toute autre transition
 * est refusée en 409.
 *
 * Chaque règle porte un « canal » qui dit QUI et COMMENT la
 * transition se fait :
 * - `provider_step`     : l'intervenant déclare l'étape
 *                         (POST /missions/{id}/steps) ;
 * - `provider_step_proof` : idem, mais au moins une preuve jointe
 *                         est exigée (422 sinon) ;
 * - `client_cancel`     : le client annule (POST …/cancel) ;
 * - `delivery_code`     : UNIQUEMENT via le code de remise
 *                         (POST …/delivery-code/validate) ;
 * - `payment`           : réservée au paiement J6 — aucune route
 *                         ne l'expose dans cette version.
 */
final class MissionStateMachine
{
    /** @var array<string, array<string, string>> */
    private const TRANSITIONS = [
        'attribuee' => [
            'en_cours' => 'provider_step',
            'annulee' => 'client_cancel',
        ],
        'en_cours' => [
            'preuve_deposee' => 'provider_step_proof',
        ],
        'preuve_deposee' => [
            'en_route' => 'provider_step',
        ],
        'en_route' => [
            'livree' => 'delivery_code',
        ],
        'livree' => [
            'confirmee' => 'payment',
        ],
    ];

    /**
     * Canal de la transition `from → to`, ou NULL si elle n'existe
     * pas (saut d'étape, retour en arrière, état final…).
     */
    public static function channel(MissionStatus $from, MissionStatus $to): ?string
    {
        return self::TRANSITIONS[$from->value][$to->value] ?? null;
    }

    /** Vrai si l'intervenant peut déclarer cette étape. */
    public static function allowsStep(MissionStatus $from, MissionStatus $to): bool
    {
        return in_array(self::channel($from, $to), ['provider_step', 'provider_step_proof'], true);
    }

    /** Vrai si cette transition exige au moins une preuve jointe. */
    public static function requiresProof(MissionStatus $from, MissionStatus $to): bool
    {
        return self::channel($from, $to) === 'provider_step_proof';
    }

    /** Vrai si le client peut annuler depuis cet état (`attribuee` seulement). */
    public static function allowsCancel(MissionStatus $from): bool
    {
        return self::channel($from, MissionStatus::Annulee) === 'client_cancel';
    }

    /** Vrai si la mission peut passer à `livree` (code de remise valide). */
    public static function allowsDelivery(MissionStatus $from): bool
    {
        return self::channel($from, MissionStatus::Livree) === 'delivery_code';
    }

    /**
     * Vrai si la mission peut passer à `confirmee` — réservée au
     * paiement J6, documentée ici pour la complétude de la machine.
     */
    public static function allowsConfirmation(MissionStatus $from): bool
    {
        return self::channel($from, MissionStatus::Confirmee) === 'payment';
    }
}
