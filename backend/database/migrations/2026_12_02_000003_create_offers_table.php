<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** `offers` : propositions des intervenants sur une demande. */
    public function up(): void
    {
        Schema::create('offers', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('request_id');
            $table->uuid('provider_id');
            $table->bigInteger('price_xof');
            $table->integer('delay_hours');
            $table->text('message')->nullable();
            $table->string('status', 20)->default('en_attente');
            $table->timestampsTz();

            $table->foreign('request_id')->references('id')->on('requests');
            $table->foreign('provider_id')->references('id')->on('users');
            $table->unique(['request_id', 'provider_id']);
        });

        DB::statement('ALTER TABLE offers ADD CONSTRAINT offers_price_check
            CHECK (price_xof > 0)');
        DB::statement('ALTER TABLE offers ADD CONSTRAINT offers_delay_check
            CHECK (delay_hours > 0)');
        DB::statement("ALTER TABLE offers ADD CONSTRAINT offers_status_check
            CHECK (status IN ('en_attente', 'acceptee', 'refusee', 'retiree'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('offers');
    }
};
