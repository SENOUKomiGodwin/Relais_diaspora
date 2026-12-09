<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Simulateur de prestataire de paiement (J6)
    |--------------------------------------------------------------------------
    |
    | `simulator_url` : URL interne du conteneur psp-simulator (réseau
    | `app`, aucun port publié). Vide = aucun appel sortant (tests,
    | environnements sans simulateur).
    | `webhook_secret` : secret HMAC partagé pour signer/vérifier les
    | webhooks (`X-Signature` = HMAC-SHA256 du corps brut).
    |
    */

    'psp' => [
        'simulator_url' => env('PSP_SIMULATOR_URL'),
        'webhook_secret' => env('PSP_WEBHOOK_SECRET'),
    ],

];
