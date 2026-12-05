<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Limitation de débit des tentatives de connexion / vérification
        // d'OTP : 5 tentatives par minute et par IP + e-mail.
        // Le stockage est Redis en production (CACHE_STORE=redis),
        // ce qui la rend cohérente entre les processus php-fpm.
        RateLimiter::for('auth', function (Request $request) {
            $email = strtolower((string) $request->input('email', ''));

            return Limit::perMinute(5)->by($request->ip().'|'.$email);
        });

        // Publication de demandes : 10 par minute et par utilisateur.
        // Volontairement plus large que `auth` (5/min) : un client
        // peut légitimement publier plusieurs demandes de suite,
        // mais pas inonder le moteur ni la file de modération.
        RateLimiter::for('requests', function (Request $request) {
            return Limit::perMinute(10)->by('requests|'.$request->user()?->id);
        });

        // Dépôt d'offres : 20 par minute et par intervenant — il peut
        // répondre à plusieurs demandes publiées en peu de temps.
        RateLimiter::for('offers', function (Request $request) {
            return Limit::perMinute(20)->by('offers|'.$request->user()?->id);
        });
    }
}
