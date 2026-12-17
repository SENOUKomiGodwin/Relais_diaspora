<?php

use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\Auth\LogoutController;
use App\Http\Controllers\Auth\RegisterController;
use App\Http\Controllers\Backoffice\DecideDisputeController;
use App\Http\Controllers\Backoffice\HandleAlertController;
use App\Http\Controllers\Backoffice\IndexAlertsController;
use App\Http\Controllers\Backoffice\IndexDisputesController;
use App\Http\Controllers\Backoffice\IndexProvidersController;
use App\Http\Controllers\Backoffice\SetUserRestrictionController;
use App\Http\Controllers\Backoffice\ValidateProviderController;
use App\Http\Controllers\Files\ShowFileController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\Me\AcceptChatPolicyController;
use App\Http\Controllers\Me\DeleteMeController;
use App\Http\Controllers\Me\ShowMeController;
use App\Http\Controllers\Missions\CancelMissionController;
use App\Http\Controllers\Missions\GenerateDeliveryCodeController;
use App\Http\Controllers\Missions\IndexMessagesController;
use App\Http\Controllers\Missions\IndexMissionsController;
use App\Http\Controllers\Missions\IssueCallTokenController;
use App\Http\Controllers\Missions\ShowMissionController;
use App\Http\Controllers\Missions\StoreMessageController;
use App\Http\Controllers\Missions\StoreStepController;
use App\Http\Controllers\Missions\ValidateDeliveryCodeController;
use App\Http\Controllers\Payments\ConfirmPaymentController;
use App\Http\Controllers\Payments\IssuePaymentOtpController;
use App\Http\Controllers\Payments\OpenDisputeController;
use App\Http\Controllers\Payments\ShowPaymentController;
use App\Http\Controllers\Payments\ShowPaymentReceiptController;
use App\Http\Controllers\Payments\StorePaymentController;
use App\Http\Controllers\Requests\AcceptOfferController;
use App\Http\Controllers\Requests\CancelRequestController;
use App\Http\Controllers\Requests\IndexOffersController;
use App\Http\Controllers\Requests\IndexRequestsController;
use App\Http\Controllers\Requests\ShowRequestController;
use App\Http\Controllers\Requests\StoreOfferController;
use App\Http\Controllers\Requests\StoreRequestController;
use App\Http\Controllers\Webhooks\ProcessLiveKitWebhookController;
use App\Http\Controllers\Webhooks\ProcessPspWebhookController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // Sonde de santé publique (WAF → Nginx → php-fpm).
    Route::get('/health', HealthController::class);

    Route::post('/auth/register', RegisterController::class);

    // Limitation de débit (Redis en production) sur la connexion et la
    // vérification de l'OTP : voir RateLimiter::for('auth') dans
    // AppServiceProvider.
    Route::post('/auth/login', LoginController::class)->middleware('throttle:auth');

    // J6 — webhook PSP public : pas de jeton Sanctum, protégé par
    // signature HMAC-SHA256 (X-Signature + X-Timestamp) et limité
    // en débit par IP.
    Route::post('/webhooks/psp', ProcessPspWebhookController::class)
        ->middleware('throttle:webhooks');

    // J7 — webhook LiveKit public : authentifié par le JWT de
    // l'en-tête Authorization (claim sha256 du corps brut).
    Route::post('/webhooks/livekit', ProcessLiveKitWebhookController::class)
        ->middleware('throttle:webhooks');

    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/auth/logout', LogoutController::class);

        // Back-office : file des intervenants à valider et
        // validation (responsable/admin).
        Route::get('/backoffice/providers', IndexProvidersController::class)
            ->middleware('role:responsable,admin');
        Route::post('/backoffice/providers/{id}/validate', ValidateProviderController::class)
            ->middleware('role:responsable,admin')
            ->whereUuid('id');

        // J5 — back-office des alertes du moteur de détection et
        // restrictions utilisateurs (responsable/admin uniquement).
        Route::get('/backoffice/alerts', IndexAlertsController::class)
            ->middleware('role:responsable,admin');
        Route::post('/backoffice/alerts/{id}/handle', HandleAlertController::class)
            ->middleware('role:responsable,admin')
            ->whereUuid('id');
        Route::post('/backoffice/users/{id}/restriction', SetUserRestrictionController::class)
            ->middleware('role:responsable,admin')
            ->whereUuid('id');

        // J6 — litiges de paiement : liste et décision
        // (release/refund + commentaire obligatoire, auditée).
        Route::get('/backoffice/disputes', IndexDisputesController::class)
            ->middleware('role:responsable,admin');
        Route::post('/backoffice/disputes/{id}/decide', DecideDisputeController::class)
            ->middleware('role:responsable,admin')
            ->whereUuid('id');

        // Profil de l'utilisateur courant : ni e-mail ni téléphone.
        Route::get('/me', ShowMeController::class);

        // J5 — politique chat (acceptation obligatoire avant le
        // premier message) et chat de mission.
        Route::post('/me/chat-policy/accept', AcceptChatPolicyController::class);

        // J7 — droit à l'effacement : anonymise le compte de
        // l'appelant (données personnelles remplacées, jetons
        // révoqués ; historique et journal préservés).
        Route::delete('/me', DeleteMeController::class);

        // J3 — moteur de demandes, offres et attribution.
        // whereUuid : un identifiant non-UUID est une 404, pas une 500.
        Route::post('/requests', StoreRequestController::class)
            ->middleware(['role:client', 'throttle:requests']);
        Route::get('/requests', IndexRequestsController::class);
        Route::get('/requests/{id}', ShowRequestController::class)->whereUuid('id');
        Route::post('/requests/{id}/cancel', CancelRequestController::class)->whereUuid('id');
        Route::post('/requests/{id}/offers', StoreOfferController::class)
            ->middleware(['role:intervenant', 'throttle:offers'])
            ->whereUuid('id');
        Route::get('/requests/{id}/offers', IndexOffersController::class)->whereUuid('id');
        Route::post('/requests/{id}/offers/{offerId}/accept', AcceptOfferController::class)
            ->middleware('role:client')
            ->whereUuid('id')
            ->whereUuid('offerId');
        Route::get('/missions/{id}', ShowMissionController::class)->whereUuid('id');

        // J4 — suivi de mission : étapes avec preuves, code de
        // remise, annulation, fichiers privés.
        Route::get('/missions', IndexMissionsController::class);
        Route::post('/missions/{id}/steps', StoreStepController::class)
            ->middleware('throttle:steps')
            ->whereUuid('id');
        Route::post('/missions/{id}/delivery-code', GenerateDeliveryCodeController::class)
            ->whereUuid('id');
        Route::post('/missions/{id}/delivery-code/validate', ValidateDeliveryCodeController::class)
            ->middleware('throttle:delivery-code')
            ->whereUuid('id');
        Route::post('/missions/{id}/cancel', CancelMissionController::class)
            ->whereUuid('id');

        // J5 — chat de mission : historique chronologique paginé et
        // envoi (30/min, participants uniquement, politique acceptée).
        Route::get('/missions/{id}/messages', IndexMessagesController::class)
            ->whereUuid('id');
        Route::post('/missions/{id}/messages', StoreMessageController::class)
            ->middleware('throttle:messages')
            ->whereUuid('id');

        // J7 — appel audio LiveKit : jeton 5 min, audio seulement,
        // participants d'une mission active (attribuee → livree).
        Route::post('/missions/{id}/call-token', IssueCallTokenController::class)
            ->middleware('throttle:call-token')
            ->whereUuid('id');

        // J6 — paiement avec séquestre simulé : initiation
        // idempotente, OTP client/intervenant, litige, reçu.
        Route::post('/payments', StorePaymentController::class)
            ->middleware(['role:client', 'throttle:payments']);
        Route::get('/payments/{id}', ShowPaymentController::class)
            ->whereUuid('id');
        Route::post('/payments/{id}/otp', IssuePaymentOtpController::class)
            ->middleware('throttle:payment-otp')
            ->whereUuid('id');
        Route::post('/payments/{id}/confirm', ConfirmPaymentController::class)
            ->middleware('throttle:payment-confirm')
            ->whereUuid('id');
        Route::post('/payments/{id}/dispute', OpenDisputeController::class)
            ->middleware('throttle:payments')
            ->whereUuid('id');
        Route::get('/payments/{id}/receipt', ShowPaymentReceiptController::class)
            ->whereUuid('id');

        Route::get('/files/{id}', ShowFileController::class)->whereUuid('id');
    });
});
