<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * `missions` : créée quand le client accepte une offre.
     * `client_id` et `provider_id` sont dénormalisés pour les contrôles
     * de droits sans jointure.
     */
    public function up(): void
    {
        Schema::create('missions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('request_id')->unique();
            $table->uuid('offer_id')->unique();
            $table->uuid('client_id');
            $table->uuid('provider_id');
            $table->string('status', 20);
            $table->string('delivery_code_hash')->nullable();
            $table->timestampTz('delivery_code_expires_at')->nullable();
            $table->smallInteger('delivery_code_attempts')->default(0);
            $table->timestampTz('delivered_at')->nullable();
            $table->timestampTz('confirmed_at')->nullable();
            $table->timestampTz('cancelled_at')->nullable();
            $table->timestampsTz();

            $table->foreign('request_id')->references('id')->on('requests');
            $table->foreign('offer_id')->references('id')->on('offers');
            $table->foreign('client_id')->references('id')->on('users');
            $table->foreign('provider_id')->references('id')->on('users');
        });

        DB::statement("ALTER TABLE missions ADD CONSTRAINT missions_status_check
            CHECK (status IN ('publiee', 'attribuee', 'en_cours', 'preuve_deposee',
                'en_route', 'livree', 'confirmee', 'annulee'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('missions');
    }
};
