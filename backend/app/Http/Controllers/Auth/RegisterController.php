<?php

namespace App\Http\Controllers\Auth;

use App\Domains\Identity\Application\OtpService;
use App\Domains\Identity\Application\RegisterUser;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Resources\PublicUserResource;
use Illuminate\Http\JsonResponse;

/** `POST /api/v1/auth/register` : création de compte + OTP simulé. */
class RegisterController extends Controller
{
    public function __construct(
        private readonly RegisterUser $registerUser,
        private readonly OtpService $otp,
    ) {}

    public function __invoke(RegisterRequest $request): JsonResponse
    {
        $user = $this->registerUser->handle($request->validated());

        // Comme à la connexion, un OTP est émis (usage futur : vérification
        // du compte). Il n'est jamais renvoyé par l'API.
        $this->otp->issue($user);

        return response()->json([
            'user' => new PublicUserResource($user),
        ], 201);
    }
}
