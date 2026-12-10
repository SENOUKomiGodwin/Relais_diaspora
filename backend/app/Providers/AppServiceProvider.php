<?php

namespace App\Providers;

use App\Models\File;
use App\Policies\MissionFilePolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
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
        // La policy des fichiers privés s'appelle MissionFilePolicy
        // (décision J4) : Laravel devine « FilePolicy » depuis le
        // modèle File, on fait le lien explicitement.
        Gate::policy(File::class, MissionFilePolicy::class);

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

        // Déclaration d'étapes avec preuves (upload multipart) :
        // 10 par minute et par utilisateur — chaque appel peut
        // transférer jusqu'à 5 images de 5 Mo, la limite protège
        // la bande passante et le disque.
        RateLimiter::for('steps', function (Request $request) {
            return Limit::perMinute(10)->by('steps|'.$request->user()?->id);
        });

        // Validation du code de remise : 10 par minute et par
        // utilisateur. Le quota métier (delivery_code.max_attempts)
        // reste la vraie barrière contre la force brute ; ce limiteur
        // protège la route elle-même.
        RateLimiter::for('delivery-code', function (Request $request) {
            return Limit::perMinute(10)->by('delivery-code|'.$request->user()?->id);
        });

        // Messages du chat de mission : 30 par minute et par
        // utilisateur (spec J5) — un échange rapide reste possible,
        // pas de spam ni de balayage pour glisser des coordonnées.
        RateLimiter::for('messages', function (Request $request) {
            return Limit::perMinute(30)->by('messages|'.$request->user()?->id);
        });

        // J6 — paiements : 10 par minute et par utilisateur pour
        // l'initiation et l'ouverture de litige (une opération
        // n'est jamais urgente, le séquestre absorbe le délai).
        RateLimiter::for('payments', function (Request $request) {
            return Limit::perMinute(10)->by('payments|'.$request->user()?->id);
        });

        // Demande d'OTP de paiement : 10 par minute et par
        // utilisateur et par paiement.
        RateLimiter::for('payment-otp', function (Request $request) {
            return Limit::perMinute(10)->by('payotp|'.$request->user()?->id.'|'.$request->route('id'));
        });

        // Vérification de l'OTP : 10 par minute et par
        // utilisateur et par paiement — la vraie barrière reste
        // le code à 6 chiffres haché et à usage unique.
        RateLimiter::for('payment-confirm', function (Request $request) {
            return Limit::perMinute(10)->by('payconfirm|'.$request->user()?->id.'|'.$request->route('id'));
        });

        // J7 — jetons d'appel LiveKit : 10 par minute et par
        // utilisateur (un appel = quelques jetons de 5 min ; la
        // limite bloque la demande en rafale, pas l'usage normal).
        RateLimiter::for('call-token', function (Request $request) {
            return Limit::perMinute(10)->by('calltoken|'.$request->user()?->id);
        });

        // Webhooks PSP publics : 60 par minute et par IP — un
        // PSP légitime émet peu d'événements, la limite bloque
        // le balayage et les rejeux en rafale.
        RateLimiter::for('webhooks', function (Request $request) {
            return Limit::perMinute(60)->by('webhooks|'.$request->ip());
        });
    }
}
