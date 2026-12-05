<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** `reviews` : avis après mission clôturée, un par (mission, auteur). */
    public function up(): void
    {
        Schema::create('reviews', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('mission_id');
            $table->uuid('author_id');
            $table->uuid('target_id');
            $table->smallInteger('rating');
            $table->text('comment')->nullable();
            $table->timestampTz('created_at')->useCurrent();

            $table->foreign('mission_id')->references('id')->on('missions');
            $table->foreign('author_id')->references('id')->on('users');
            $table->foreign('target_id')->references('id')->on('users');
            $table->unique(['mission_id', 'author_id']);
        });

        DB::statement('ALTER TABLE reviews ADD CONSTRAINT reviews_rating_check
            CHECK (rating BETWEEN 1 AND 5)');
    }

    public function down(): void
    {
        Schema::dropIfExists('reviews');
    }
};
