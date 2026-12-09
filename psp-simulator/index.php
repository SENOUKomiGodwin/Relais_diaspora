<?php

// Simulateur de prestataire de paiement (J6). PHP 8.4, AUCUN framework :
// un seul fichier, servi par `php -S`. Il imite l'intégration PSP de
// production : le backend l'appelle pour initier le paiement ou envoyer
// le versement, puis le simulateur renvoie le résultat par webhook
// signé HMAC-SHA256, exactement comme un vrai prestataire le ferait.
//
//   POST /payments  -> le client paie : webhook `funds_received`
//                      (ou `failed` selon le scénario)
//   POST /payout    -> le séquestre est versé à l'intervenant :
//                      webhook `payout_sent`
//
// En PRODUCTION ce service serait remplacé par un acteur de paiement
// agréé : conserver l'argent de tiers (séquestre) est une activité
// réglementée, ce simulateur ne la remplit PAS.
//
// Configuration (variables d'environnement) :
//   PSP_WEBHOOK_URL       URL du webhook API (ex. http://nginx:8080/api/v1/webhooks/psp)
//   PSP_WEBHOOK_SECRET    secret partagé pour signer les webhooks
//   PSP_SCENARIO          success | failed | delayed | replay (défaut : success)
//   PSP_DELAY_SECONDS     délai avant webhook en scénario `delayed` (défaut : 5)
//   PSP_PORT              port d'écoute (défaut : 8080)

declare(strict_types=1);

$webhookUrl = getenv('PSP_WEBHOOK_URL') ?: '';
$secret = getenv('PSP_WEBHOOK_SECRET') ?: '';
$defaultScenario = getenv('PSP_SCENARIO') ?: 'success';
$delaySeconds = (int) (getenv('PSP_DELAY_SECONDS') ?: 5);

// --- Routage ---------------------------------------------------------------
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET' && $path === '/healthz') {
    // Sonde de santé — aucune donnée sensible.
    http_response_code(200);
    header('Content-Type: application/json');
    echo json_encode(['status' => 'ok']);
    exit;
}

if ($method !== 'POST' || ! in_array($path, ['/payments', '/payout'], true)) {
    http_response_code(404);
    echo json_encode(['error' => 'not_found']);
    exit;
}

// --- Parsing du corps -------------------------------------------------------
$rawBody = file_get_contents('php://input') ?: '';
$body = json_decode($rawBody, true);
if (! is_array($body)) {
    http_response_code(400);
    echo json_encode(['error' => 'invalid_json']);
    exit;
}

// Champs communs : le backend identifie le paiement et son montant.
$paymentId = isset($body['payment_id']) ? (string) $body['payment_id'] : '';
$amount = isset($body['amount_xof']) ? (int) $body['amount_xof'] : 0;
if ($paymentId === '' || $amount <= 0) {
    http_response_code(422);
    echo json_encode(['error' => 'missing_fields']);
    exit;
}

// Scénario : `scenario` du corps prime, sinon PSP_SCENARIO.
$scenario = is_string($body['scenario'] ?? null) ? $body['scenario'] : $defaultScenario;

// Référence PSP de l'opération (fonds ou versement).
$pspReference = isset($body['psp_reference']) && is_string($body['psp_reference'])
    ? $body['psp_reference']
    : 'psp-' . bin2hex(random_bytes(8));

// --- Réponse immédiate -------------------------------------------------------
// Le simulateur "accepte" l'opération et renverra le résultat par webhook.
// La suite s'exécute APRÈS la réponse (flush des tampons) : un webhook
// retardé ne bloque pas l'appel HTTP du backend.

http_response_code(202);
header('Content-Type: application/json');
echo json_encode([
    'accepted' => true,
    'psp_reference' => $pspReference,
    'scenario' => $scenario,
]);

if (function_exists('fastcgi_finish_request')) {
    fastcgi_finish_request();
} else {
    while (ob_get_level() > 0) {
        ob_end_flush();
    }
    flush();
}

$basePayload = [
    'payment_id' => $paymentId,
    'psp_reference' => $pspReference,
    'amount_xof' => $amount,
    'currency' => 'XOF',
    'scenario' => $scenario,
];

if ($path === '/payout') {
    // Versement du séquestre à l'intervenant : un seul webhook.
    sendWebhook($webhookUrl, $secret, 'payout_sent', $basePayload);
    exit;
}

// --- Scénarios de /payments ---------------------------------------------------
// Quatre scénarios, choisis par `scenario` (corps) ou PSP_SCENARIO :
//   success : funds_received immédiat (le payout est une opération
//             séparée, POST /payout, déclenchée par le backend).
//   failed  : funds_received puis `failed` ? Non — l'échec est une
//             alternative : seul `failed` est envoyé.
//   delayed : funds_received après PSP_DELAY_SECONDS.
//   replay  : funds_received envoyé DEUX fois avec le même event_id —
//             le second doit être ignoré par le backend (idempotence).

switch ($scenario) {
    case 'failed':
        sendWebhook($webhookUrl, $secret, 'failed', $basePayload);
        break;

    case 'replay':
        sendWebhook($webhookUrl, $secret, 'funds_received', $basePayload, true);
        // Rejeu : le MÊME event_id une seconde fois.
        sendWebhook($webhookUrl, $secret, 'funds_received', $basePayload, true);
        break;

    case 'delayed':
        sleep($delaySeconds);
        sendWebhook($webhookUrl, $secret, 'funds_received', $basePayload);
        break;

    default: // success (et toute valeur inconnue = succès prudent)
        sendWebhook($webhookUrl, $secret, 'funds_received', $basePayload);
        break;
}

exit;

// --- Envoi du webhook signé ---------------------------------------------------
// Signature : HMAC-SHA256 de `timestamp . '.' . corps_brut`, comme
// l'exige l'API (X-Signature + X-Timestamp, tolérance 5 min). Le secret
// n'est JAMAIS journalisé ni renvoyé.
//
// $replay : réutilise le même event_id que le webhook précédent pour
// simuler un rejeu côté PSP (le backend doit l'ignorer).

function sendWebhook(string $url, string $secret, string $type, array $payload, bool $replay = false): void
{
    if ($url === '' || $secret === '') {
        // Configuration absente : on journalise l'événement mais rien
        // n'est envoyé (utile en dev sans PSP).
        error_log('[psp-simulator] webhook non envoyé (config manquante) type=' . $type);
        return;
    }

    static $lastEventId = null;
    $eventId = $replay && $lastEventId !== null
        ? $lastEventId
        : 'evt-' . bin2hex(random_bytes(8));
    $lastEventId = $eventId;

    $body = json_encode([
        'event_id' => $eventId,
        'type' => $type,
        'payload' => $payload,
    ], JSON_UNESCAPED_SLASHES);

    $timestamp = (string) time();
    $signature = hash_hmac('sha256', $timestamp . '.' . $body, $secret);

    $context = stream_context_create([
        'http' => [
            'method' => 'POST',
            'header' => implode("\r\n", [
                'Content-Type: application/json',
                'X-Signature: ' . $signature,
                'X-Timestamp: ' . $timestamp,
            ]),
            'content' => $body,
            'timeout' => 10,
            'ignore_errors' => true,
        ],
    ]);

    $response = @file_get_contents($url, false, $context);
    error_log('[psp-simulator] webhook ' . $type . ' event=' . $eventId
        . ' status=' . (isset($http_response_header[0]) ? $http_response_header[0] : '?')
        . ' response=' . substr((string) $response, 0, 200));
}
