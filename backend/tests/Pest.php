<?php

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| Tests Pest —socle API Relais Diaspora
|--------------------------------------------------------------------------
|
| Les tests Feature tournent sur PostgreSQL (base relais_test, voir
| phpunit.xml) avec RefreshDatabase : chaque test repart d'un schéma
| propre, migrations comprises (trigger ledger_entries inclus).
|
*/

uses(TestCase::class, RefreshDatabase::class)->in('Feature');
