<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** `files` : fichiers privés, servis uniquement après contrôle des droits. */
    public function up(): void
    {
        Schema::create('files', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('owner_id');
            $table->uuid('mission_id')->nullable();
            $table->string('kind', 20);
            $table->string('disk_path', 255);
            $table->string('mime_type', 100);
            $table->integer('size_bytes');
            $table->char('sha256', 64);
            $table->timestampTz('created_at')->useCurrent();

            $table->foreign('owner_id')->references('id')->on('users');
            $table->foreign('mission_id')->references('id')->on('missions');
        });

        DB::statement("ALTER TABLE files ADD CONSTRAINT files_kind_check
            CHECK (kind IN ('proof', 'receipt', 'id_document', 'report'))");
        DB::statement('ALTER TABLE files ADD CONSTRAINT files_size_check
            CHECK (size_bytes > 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('files');
    }
};
