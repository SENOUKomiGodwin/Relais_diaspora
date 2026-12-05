<?php

use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\Auth\LogoutController;
use App\Http\Controllers\Auth\RegisterController;
use App\Http\Controllers\Backoffice\ValidateProviderController;
use App\Http\Controllers\HealthController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // Sonde de santé publique (WAF → Nginx → php-fpm).
    Route::get('/health', HealthController::class);

    Route::post('/auth/register', RegisterController::class);

    // Limitation de débit (Redis en production) sur la connexion et la
    // vérification de l'OTP : voir RateLimiter::for('auth') dans
    // AppServiceProvider.
    Route::post('/auth/login', LoginController::class)->middleware('throttle:auth');

    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/auth/logout', LogoutController::class);

        // Back-office : validation des intervenants (responsable/admin).
        Route::post('/backoffice/providers/{id}/validate', ValidateProviderController::class)
            ->middleware('role:responsable,admin')
            ->whereUuid('id');
    });
});
