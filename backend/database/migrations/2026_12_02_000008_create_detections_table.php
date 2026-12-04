<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * `detections` : journal des décisions du moteur de détection.
     * Ne conserve pas le texte original, seulement les règles déclenchées.
     */
    public function up(): void
    {
        Schema::create('detections', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('user_id');
            $table->string('source_type', 20);
            $table->uuid('source_id')->nullable();
            $table->smallInteger('score');
            $table->string('decision', 10);
            $table->jsonb('rules')->default('[]');
            $table->timestampTz('created_at')->useCurrent();

            $table->foreign('user_id')->references('id')->on('users');
            // Compter les récidives sur 7 jours.
            $table->index(['user_id', 'created_at']);
        });

        DB::statement("ALTER TABLE detections ADD CONSTRAINT detections_source_type_check
            CHECK (source_type IN ('message', 'request', 'offer', 'profile',
                'comment', 'step_note'))");
        DB::statement('ALTER TABLE detections ADD CONSTRAINT detections_score_check
            CHECK (score BETWEEN 0 AND 100)');
        DB::statement("ALTER TABLE detections ADD CONSTRAINT detections_decision_check
            CHECK (decision IN ('pass', 'mask', 'block'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('detections');
    }
};
