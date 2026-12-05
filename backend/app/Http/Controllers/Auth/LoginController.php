<?php

namespace App\Http\Controllers\Auth;

use App\Domains\Identity\Application\OtpService;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Resources\PublicUserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Hash;

/**
 * `POST /api/v1/auth/login` : connexion en deux temps.
 *
 * - Sans `otp` : vérifie e-mail + mot de passe, émet un OTP simulé.
 * - Avec `otp` : revérifie les identifiants puis l'OTP, et délivre un
 *   jeton Sanctum révocable.
 *
 * Un même message d'erreur est renvoyé pour « identifiants invalides »
 * et « OTP invalide » : aucune énumération de comptes ni d'OTP.
 */
class LoginController extends Controller
{
    public function __construct(private readonly OtpService $otp) {}

    public function __invoke(LoginRequest $request): JsonResponse
    {
        $data = $request->validated();

        $user = User::where('email', $data['email'])->first();

        // Réponse identique que le compte existe ou non.
        if ($user === null || ! Hash::check($data['password'], $user->password)) {
            return $this->invalidCredentials();
        }

        if (! isset($data['otp'])) {
            $this->otp->issue($user);

            return response()->json([
                'otp_sent' => true,
                'expires_in' => $this->otp->ttlMinutes() * 60,
            ]);
        }

        if (! $this->otp->verify($user, $data['otp'])) {
            return $this->invalidCredentials();
        }

        // Jeton Sanctum nommé, révocable via POST /auth/logout.
        $token = $user->createToken('api')->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => new PublicUserResource($user),
        ]);
    }

    private function invalidCredentials(): JsonResponse
    {
        return response()->json(['message' => 'Identifiants invalides.'], 401);
    }
}
