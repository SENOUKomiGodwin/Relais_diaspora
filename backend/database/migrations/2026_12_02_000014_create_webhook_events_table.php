<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * `webhook_events` : notifications du simulateur de prestataire.
     * `event_id` unique garantit l'idempotence ; `processed_at` n'est
     * rempli qu'une seule fois.
     */
    public function up(): void
    {
        Schema::create('webhook_events', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('event_id', 100)->unique();
            $table->uuid('payment_id')->nullable();
            $table->string('type', 30);
            $table->jsonb('payload');
            $table->boolean('signature_valid');
            $table->timestampTz('received_at');
            $table->timestampTz('processed_at')->nullable();

            $table->foreign('payment_id')->references('id')->on('payments');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('webhook_events');
    }
};
