<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * `call_sessions` : sessions d'appel LiveKit. Le jeton n'est pas stocké.
     * Pas de `created_at` : le dictionnaire ne prévoit que `started_at`
     * et `ended_at`.
     */
    public function up(): void
    {
        Schema::create('call_sessions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('mission_id');
            $table->string('room_name', 100);
            $table->uuid('started_by');
            $table->timestampTz('started_at');
            $table->timestampTz('ended_at')->nullable();

            $table->foreign('mission_id')->references('id')->on('missions');
            $table->foreign('started_by')->references('id')->on('users');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('call_sessions');
    }
};
