<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** `disputes` : litiges sur un paiement (au plus un par paiement). */
    public function up(): void
    {
        Schema::create('disputes', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('payment_id')->unique();
            $table->uuid('opened_by');
            $table->text('reason');
            $table->string('status', 20)->default('ouvert');
            $table->string('decision', 10)->nullable();
            $table->uuid('decided_by')->nullable();
            $table->timestampTz('decided_at')->nullable();
            $table->text('comment')->nullable();
            $table->timestampTz('created_at')->useCurrent();

            $table->foreign('payment_id')->references('id')->on('payments');
            $table->foreign('opened_by')->references('id')->on('users');
            $table->foreign('decided_by')->references('id')->on('users');
        });

        DB::statement("ALTER TABLE disputes ADD CONSTRAINT disputes_status_check
            CHECK (status IN ('ouvert', 'tranche'))");
        DB::statement("ALTER TABLE disputes ADD CONSTRAINT disputes_decision_check
            CHECK (decision IS NULL OR decision IN ('release', 'refund'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('disputes');
    }
};
