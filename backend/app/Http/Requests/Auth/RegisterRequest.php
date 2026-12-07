<?php

namespace App\Http\Requests\Auth;

use App\Domains\Identity\Domain\ProviderKind;
use App\Domains\Identity\Domain\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validation de `POST /api/v1/auth/register`.
 * Seuls `client` et `intervenant` peuvent créer un compte : les rôles
 * `responsable` et `admin` sont provisionnés par un administrateur.
 */
class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'pseudo' => is_string($this->pseudo) ? mb_strtolower(trim($this->pseudo)) : $this->pseudo,
            'email' => is_string($this->email) ? mb_strtolower(trim($this->email)) : $this->email,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'pseudo' => ['required', 'string', 'min:3', 'max:40', 'alpha_dash', 'unique:users,pseudo', Rule::notIn(['admin', 'root'])],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'phone' => ['required', 'string', 'max:20', 'unique:users,phone'],
            'password' => ['required', 'string', 'min:10'],
            'role' => ['required', Rule::in([UserRole::Client->value, UserRole::Intervenant->value])],
            // Type d'intervenant : optionnel, utile seulement pour un
            // compte `intervenant` (défaut : prestataire).
            'kind' => ['sometimes', Rule::enum(ProviderKind::class)],
            // Consentement exigé par la loi 2019-014.
            'consent' => ['required', 'accepted'],
        ];
    }
}
