<?php

use App\Domains\Payment\Application\CheckPaymentDeadlines;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// J6 — alerte back-office pour les paiements en
// `attente_confirmation` au-delà de `dispute.delay_hours`
// sans confirmation de l'intervenant. Horaire : l'échéance
// est exprimée en heures.
Schedule::call(fn () => app(CheckPaymentDeadlines::class)->handle())
    ->hourly()
    ->name('payments.check-deadlines');
