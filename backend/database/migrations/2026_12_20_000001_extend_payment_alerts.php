<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * J6 — litiges et alertes de retard de paiement :
     * - `detections.source_type` accepte `dispute` (motif de litige
     *   passé au moteur de détection de contacts) ;
     * - `alerts.reason` accepte `litige` (retard de confirmation
     *   d'un paiement, tâche planifiée) ;
     * - `alerts.payment_id` relie l'alerte au paiement concerné
     *   (idempotence de la tâche planifiée : une alerte par
     *   paiement et par échéance).
     */
    public function up(): void
    {
        DB::statement('ALTER TABLE detections DROP CONSTRAINT detections_source_type_check');
        DB::statement("ALTER TABLE detections ADD CONSTRAINT detections_source_type_check
            CHECK (source_type IN ('message', 'request', 'offer', 'profile',
                'comment', 'step_note', 'alert_resolution', 'dispute'))");

        DB::statement('ALTER TABLE alerts DROP CONSTRAINT alerts_reason_check');
        DB::statement("ALTER TABLE alerts ADD CONSTRAINT alerts_reason_check
            CHECK (reason IN ('contact', 'manager_contact', 'circumvention',
                'recidive', 'litige'))");

        Schema::table('alerts', function (Blueprint $table) {
            $table->uuid('payment_id')->nullable()->after('user_id');
            $table->foreign('payment_id')->references('id')->on('payments');
        });
    }

    public function down(): void
    {
        Schema::table('alerts', function (Blueprint $table) {
            $table->dropForeign(['payment_id']);
            $table->dropColumn('payment_id');
        });

        DB::statement('ALTER TABLE alerts DROP CONSTRAINT alerts_reason_check');
        DB::statement("ALTER TABLE alerts ADD CONSTRAINT alerts_reason_check
            CHECK (reason IN ('contact', 'manager_contact', 'circumvention', 'recidive'))");

        DB::statement('ALTER TABLE detections DROP CONSTRAINT detections_source_type_check');
        DB::statement("ALTER TABLE detections ADD CONSTRAINT detections_source_type_check
            CHECK (source_type IN ('message', 'request', 'offer', 'profile',
                'comment', 'step_note', 'alert_resolution'))");
    }
};
