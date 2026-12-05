<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** `alerts` : signalements issus du moteur de détection. */
    public function up(): void
    {
        Schema::create('alerts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('detection_id')->nullable();
            $table->uuid('user_id');
            $table->string('reason', 30);
            $table->string('status', 20)->default('ouverte');
            $table->uuid('handled_by')->nullable();
            $table->timestampTz('handled_at')->nullable();
            $table->text('resolution')->nullable();
            $table->timestampTz('created_at')->useCurrent();

            $table->foreign('detection_id')->references('id')->on('detections');
            $table->foreign('user_id')->references('id')->on('users');
            $table->foreign('handled_by')->references('id')->on('users');
        });

        DB::statement("ALTER TABLE alerts ADD CONSTRAINT alerts_reason_check
            CHECK (reason IN ('contact', 'manager_contact', 'circumvention', 'recidive'))");
        DB::statement("ALTER TABLE alerts ADD CONSTRAINT alerts_status_check
            CHECK (status IN ('ouverte', 'en_cours', 'traitee'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('alerts');
    }
};
