<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * `messages` : chat des missions. `body` contient la version masquée
     * uniquement : le texte original n'est jamais conservé (ADR-003).
     */
    public function up(): void
    {
        Schema::create('messages', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('mission_id');
            $table->uuid('sender_id');
            $table->text('body');
            $table->boolean('was_masked')->default(false);
            $table->uuid('detection_id')->nullable();
            $table->timestampTz('created_at')->useCurrent();

            $table->foreign('mission_id')->references('id')->on('missions');
            $table->foreign('sender_id')->references('id')->on('users');
            $table->foreign('detection_id')->references('id')->on('detections');
            $table->index(['mission_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('messages');
    }
};
