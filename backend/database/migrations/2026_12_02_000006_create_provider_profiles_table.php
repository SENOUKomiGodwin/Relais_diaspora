<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * `provider_profiles` : relation 1-1 avec `users` pour les intervenants.
     * La clé primaire est `user_id` (pas de colonne `id`).
     */
    public function up(): void
    {
        Schema::create('provider_profiles', function (Blueprint $table) {
            $table->uuid('user_id')->primary();
            $table->string('kind', 20);
            $table->uuid('id_document_file_id')->nullable();
            $table->string('validation_status', 20)->default('en_attente');
            $table->uuid('validated_by')->nullable();
            $table->timestampTz('validated_at')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->timestampsTz();

            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('id_document_file_id')->references('id')->on('files');
            $table->foreign('validated_by')->references('id')->on('users');
        });

        DB::statement("ALTER TABLE provider_profiles ADD CONSTRAINT provider_profiles_kind_check
            CHECK (kind IN ('livreur', 'prestataire', 'gardien'))");
        DB::statement("ALTER TABLE provider_profiles ADD CONSTRAINT provider_profiles_status_check
            CHECK (validation_status IN ('en_attente', 'valide', 'refuse'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('provider_profiles');
    }
};
