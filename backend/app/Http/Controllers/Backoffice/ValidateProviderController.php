<?php

namespace App\Http\Controllers\Backoffice;

use App\Domains\Identity\Domain\ProviderValidationStatus;
use App\Domains\Identity\Domain\UserRole;
use App\Domains\Identity\Domain\UserStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Backoffice\ValidateProviderRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * `POST /api/v1/backoffice/providers/{id}/validate` (réservé au
 * responsable) : valide ou refuse un intervenant.
 *
 * `{id}` est l'identifiant de l'utilisateur (pas du profil). La
 * décision est tracée dans `audit_logs`.
 */
class ValidateProviderController extends Controller
{
    public function __invoke(ValidateProviderRequest $request, string $id): JsonResponse
    {
        // Seuls les comptes `intervenant` ont un profil à valider.
        $user = User::where('role', UserRole::Intervenant->value)->findOrFail($id);
        $profile = $user->providerProfile;

        abort_if($profile === null, 404);

        $approved = $request->boolean('approved');
        $reason = $request->validated('reason');

        DB::transaction(function () use ($request, $user, $profile, $approved, $reason) {
            $profile->forceFill([
                'validation_status' => $approved
                    ? ProviderValidationStatus::Valide->value
                    : ProviderValidationStatus::Refuse->value,
                'validated_by' => $request->user()->id,
                'validated_at' => now(),
                'rejection_reason' => $approved ? null : $reason,
            ])->save();

            // Un intervenant validé peut activer son compte ; un refus
            // laisse le compte en attente.
            if ($approved) {
                $user->forceFill(['status' => UserStatus::Actif->value])->save();
            }

            DB::table('audit_logs')->insert([
                'actor_id' => $request->user()->id,
                'action' => $approved ? 'provider.validated' : 'provider.rejected',
                'subject_type' => 'user',
                'subject_id' => $user->id,
                'metadata' => json_encode([
                    'approved' => $approved,
                    'validation_status' => $profile->validation_status->value,
                ]),
                'created_at' => now(),
            ]);
        });

        return response()->json([
            'id' => $user->id,
            'pseudo' => $user->pseudo,
            'role' => $user->role->value,
            'validation_status' => $profile->validation_status->value,
            'user_status' => $user->status->value,
        ]);
    }
}
