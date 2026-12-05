<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Table `users` du dictionnaire de données : comptes de tous les rôles.
     * `email` et `phone` sont privés : aucune ressource JSON ne les expose.
     */
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('pseudo', 40)->unique();
            $table->string('email')->unique();
            $table->string('phone', 20)->unique();
            $table->string('password');
            $table->string('role', 20);
            $table->string('status', 20)->default('en_attente');
            $table->string('otp_hash')->nullable();
            $table->timestampTz('otp_expires_at')->nullable();
            $table->timestampTz('consent_at');
            $table->timestampTz('restricted_until')->nullable();
            $table->timestampsTz();
        });

        // Énumérations vérifiées en base (voir dictionnaire, section 7).
        DB::statement("ALTER TABLE users ADD CONSTRAINT users_role_check
            CHECK (role IN ('client', 'intervenant', 'responsable', 'admin'))");
        DB::statement("ALTER TABLE users ADD CONSTRAINT users_status_check
            CHECK (status IN ('en_attente', 'actif', 'restreint', 'suspendu'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('users');
    }
};
