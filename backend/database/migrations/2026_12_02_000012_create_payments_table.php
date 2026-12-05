<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * `payments` : un paiement actif au plus par mission, garanti par
     * l'index unique partiel `one_active_payment_per_mission`. Les
     * paiements `echoue` ou `rembourse` restent en historique.
     */
    public function up(): void
    {
        Schema::create('payments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('mission_id');
            $table->uuid('payer_id');
            $table->bigInteger('amount_xof');
            $table->string('status', 30);
            $table->string('idempotency_key', 100)->unique();
            $table->string('psp_reference', 100)->nullable();
            $table->string('payout_reference', 100)->nullable();
            $table->timestampTz('client_confirmed_at')->nullable();
            $table->timestampTz('provider_confirmed_at')->nullable();
            $table->timestampTz('confirmation_deadline_at')->nullable();
            $table->timestampsTz();

            $table->foreign('mission_id')->references('id')->on('missions');
            $table->foreign('payer_id')->references('id')->on('users');
        });

        DB::statement('ALTER TABLE payments ADD CONSTRAINT payments_amount_check
            CHECK (amount_xof > 0)');
        DB::statement("ALTER TABLE payments ADD CONSTRAINT payments_status_check
            CHECK (status IN ('initie', 'attente_fonds', 'sequestre',
                'versement_envoye', 'attente_confirmation', 'cloture',
                'litige', 'rembourse', 'echoue'))");
        DB::statement("CREATE UNIQUE INDEX one_active_payment_per_mission
            ON payments (mission_id)
            WHERE status NOT IN ('echoue', 'rembourse')");
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
    }
};
