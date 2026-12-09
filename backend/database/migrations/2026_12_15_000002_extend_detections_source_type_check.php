<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * J5 — la résolution d'une alerte back-office est un texte libre
 * qui passe aussi par le moteur de détection : on ajoute la valeur
 * `alert_resolution` à la contrainte CHECK de `detections.source_type`
 * (la migration d'origine n'est pas modifiée, règle du projet).
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE detections DROP CONSTRAINT detections_source_type_check');
        DB::statement("ALTER TABLE detections ADD CONSTRAINT detections_source_type_check
            CHECK (source_type IN ('message', 'request', 'offer', 'profile',
                'comment', 'step_note', 'alert_resolution'))");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE detections DROP CONSTRAINT detections_source_type_check');
        DB::statement("ALTER TABLE detections ADD CONSTRAINT detections_source_type_check
            CHECK (source_type IN ('message', 'request', 'offer', 'profile',
                'comment', 'step_note'))");
    }
};
