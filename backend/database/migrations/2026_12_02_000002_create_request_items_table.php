<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** `request_items` : lignes d'articles pour les courses. */
    public function up(): void
    {
        Schema::create('request_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('request_id');
            $table->string('label', 120);
            $table->integer('quantity');
            $table->bigInteger('unit_price_max_xof')->nullable();
            $table->timestampTz('created_at')->useCurrent();

            $table->foreign('request_id')->references('id')->on('requests')
                ->cascadeOnDelete();
        });

        DB::statement('ALTER TABLE request_items ADD CONSTRAINT request_items_quantity_check
            CHECK (quantity > 0)');
        DB::statement('ALTER TABLE request_items ADD CONSTRAINT request_items_unit_price_check
            CHECK (unit_price_max_xof IS NULL OR unit_price_max_xof > 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('request_items');
    }
};
