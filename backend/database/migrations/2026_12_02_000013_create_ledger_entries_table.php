<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * `ledger_entries` : journal d'écritures en ajout seul (ADR-004).
     * Un trigger PostgreSQL refuse tout UPDATE et DELETE : le journal
     * sert de preuve en cas de litige.
     */
    public function up(): void
    {
        Schema::create('ledger_entries', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('payment_id');
            $table->string('account', 20);
            $table->string('direction', 6);
            $table->bigInteger('amount_xof');
            $table->string('reason', 50);
            $table->timestampTz('created_at')->useCurrent();

            $table->foreign('payment_id')->references('id')->on('payments');
        });

        DB::statement("ALTER TABLE ledger_entries ADD CONSTRAINT ledger_entries_account_check
            CHECK (account IN ('client', 'escrow', 'provider'))");
        DB::statement("ALTER TABLE ledger_entries ADD CONSTRAINT ledger_entries_direction_check
            CHECK (direction IN ('debit', 'credit'))");
        DB::statement('ALTER TABLE ledger_entries ADD CONSTRAINT ledger_entries_amount_check
            CHECK (amount_xof > 0)');

        // Ajout seul : aucune modification ni suppression autorisée.
        // Une instruction PDO = une commande : fonction et triggers séparés.
        DB::statement(<<<'SQL'
            CREATE OR REPLACE FUNCTION ledger_entries_refuse_mutation()
            RETURNS trigger AS $$
            BEGIN
                RAISE EXCEPTION 'ledger_entries est en ajout seul : % interdit', TG_OP;
            END;
            $$ LANGUAGE plpgsql
        SQL);
        DB::statement('CREATE TRIGGER ledger_entries_no_update
            BEFORE UPDATE ON ledger_entries
            FOR EACH ROW EXECUTE FUNCTION ledger_entries_refuse_mutation()');
        DB::statement('CREATE TRIGGER ledger_entries_no_delete
            BEFORE DELETE ON ledger_entries
            FOR EACH ROW EXECUTE FUNCTION ledger_entries_refuse_mutation()');
    }

    public function down(): void
    {
        DB::statement('DROP TRIGGER IF EXISTS ledger_entries_no_update ON ledger_entries');
        DB::statement('DROP TRIGGER IF EXISTS ledger_entries_no_delete ON ledger_entries');
        DB::statement('DROP FUNCTION IF EXISTS ledger_entries_refuse_mutation');
        Schema::dropIfExists('ledger_entries');
    }
};
