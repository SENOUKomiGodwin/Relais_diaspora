<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * `mission_step_files` : liaison N-N entre une étape et ses
     * preuves. Le dictionnaire prévoit `mission_steps.proof_file_id`
     * (une seule preuve) ; le besoin J4 est `proofs[]` de 0 à 5
     * fichiers par étape — d'où cette table de liaison, demandée
     * par le cahier des charges et justifiée dans le rapport J4.
     * `proof_file_id` reste en place (première preuve historique).
     */
    public function up(): void
    {
        Schema::create('mission_step_files', function (Blueprint $table) {
            // PK uuid avec défaut PostgreSQL : la table de liaison
            // est remplie par belongsToMany->attach(), qui
            // n'envoie pas d'id applicatif.
            $table->uuid('id')->primary()->default(DB::raw('gen_random_uuid()'));
            $table->uuid('mission_step_id');
            $table->uuid('file_id');
            $table->timestampTz('created_at')->useCurrent();

            $table->foreign('mission_step_id')->references('id')->on('mission_steps');
            $table->foreign('file_id')->references('id')->on('files');

            $table->unique(['mission_step_id', 'file_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('mission_step_files');
    }
};
