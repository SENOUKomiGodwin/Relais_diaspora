<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * `requests` : moteur unique des quatre types de demande.
     * Les champs communs sont des colonnes, les champs propres à un type
     * sont dans `details` (JSONB, ADR-002).
     */
    public function up(): void
    {
        Schema::create('requests', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('client_id');
            $table->string('type', 20);
            $table->string('title', 120);
            $table->text('description');
            $table->string('location_public', 120);
            $table->text('address_private')->nullable();
            $table->timestampTz('deadline_at')->nullable();
            $table->bigInteger('budget_max_xof')->nullable();
            $table->string('status', 20)->default('publiee');
            $table->jsonb('details')->default('{}');
            $table->timestampsTz();

            $table->foreign('client_id')->references('id')->on('users');
            $table->index(['type', 'status']);
            $table->index('client_id');
        });

        DB::statement("ALTER TABLE requests ADD CONSTRAINT requests_type_check
            CHECK (type IN ('course', 'service', 'maison', 'construction'))");
        DB::statement("ALTER TABLE requests ADD CONSTRAINT requests_status_check
            CHECK (status IN ('publiee', 'attribuee', 'cloturee', 'annulee'))");
        DB::statement('ALTER TABLE requests ADD CONSTRAINT requests_budget_check
            CHECK (budget_max_xof IS NULL OR budget_max_xof > 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('requests');
    }
};
