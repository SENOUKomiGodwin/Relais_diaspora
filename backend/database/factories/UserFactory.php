<?php

namespace Database\Factories;

use App\Domains\Identity\Domain\UserRole;
use App\Domains\Identity\Domain\UserStatus;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    protected $model = User::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'pseudo' => fake()->unique()->userName(),
            'email' => fake()->unique()->safeEmail(),
            'phone' => '+2289'.fake()->numerify('#######'),
            'password' => Hash::make('password'),
            'role' => UserRole::Client->value,
            'status' => UserStatus::Actif->value,
            'consent_at' => now(),
        ];
    }

    public function intervenant(): static
    {
        return $this->state(fn () => [
            'role' => UserRole::Intervenant->value,
            'status' => UserStatus::EnAttente->value,
        ]);
    }

    public function responsable(): static
    {
        return $this->state(fn () => ['role' => UserRole::Responsable->value]);
    }

    public function admin(): static
    {
        return $this->state(fn () => ['role' => UserRole::Admin->value]);
    }
}
