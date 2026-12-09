<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * J5 — chat de mission : l'utilisateur doit accepter la politique
 * anti-contournement AVANT son premier message (428 sinon).
 * Une seule colonne nullable suffit : NULL = pas encore acceptée.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->timestampTz('chat_policy_accepted_at')->nullable()->after('consent_at');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('chat_policy_accepted_at');
        });
    }
};
