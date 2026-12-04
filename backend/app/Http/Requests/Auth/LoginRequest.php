<?php

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validation de `POST /api/v1/auth/login`.
 *
 * Connexion en deux temps sur une même route :
 * 1. `{email, password}` sans `otp` → envoie un OTP simulé.
 * 2. `{email, password, otp}` → vérifie l'OTP et délivre le jeton.
 */
class LoginRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
            'otp' => ['sometimes', 'digits:6'],
        ];
    }
}
