<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * `mission_steps` : historique des étapes, table en ajout seul.
     * La première étape `attribuee` est créée avec la mission, dans la
     * même transaction.
     */
    public function up(): void
    {
        Schema::create('mission_steps', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('mission_id');
            $table->string('status', 20);
            $table->uuid('actor_id');
            $table->text('note')->nullable();
            $table->uuid('proof_file_id')->nullable();
            $table->timestampTz('created_at')->useCurrent();

            $table->foreign('mission_id')->references('id')->on('missions');
            $table->foreign('actor_id')->references('id')->on('users');
            $table->foreign('proof_file_id')->references('id')->on('files');
        });

        DB::statement("ALTER TABLE mission_steps ADD CONSTRAINT mission_steps_status_check
            CHECK (status IN ('publiee', 'attribuee', 'en_cours', 'preuve_deposee',
                'en_route', 'livree', 'confirmee', 'annulee'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('mission_steps');
    }
};
