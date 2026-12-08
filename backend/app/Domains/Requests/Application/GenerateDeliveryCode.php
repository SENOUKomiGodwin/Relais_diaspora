<?php

namespace App\Domains\Requests\Application;

use App\Models\Mission;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * Cas d'usage : le CLIENT génère le code de remise (6 chiffres).
 *
 * Pourquoi le client et pas l'intervenant : le code est ce que le
 * DESTINATAIRE communique à l'intervenant au moment de la remise —
 * il doit donc être connu du client, pas du livreur.
 *
 * Le code en clair n'existe que le temps de cette réponse : il est
 * stocké haché (comme un mot de passe), avec sa date d'expiration
 * et le compteur d'essais remis à zéro. Générer un nouveau code
 * invalide l'ancien. Aucune journalisation, aucune diffusion.
 */
class GenerateDeliveryCode
{
    /**
     * @return string le code en clair — à renvoyer UNE SEULE FOIS
     */
    public function handle(Mission $mission, User $client): string
    {
        return DB::transaction(function () use ($mission, $client) {
            $locked = Mission::whereKey($mission->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status->value === 'en_route', 409, 'Le code de remise n\'est générable que pendant la livraison.');
            abort_unless($locked->client_id === $client->id, 403);

            $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);

            $locked->forceFill([
                'delivery_code_hash' => Hash::make($code),
                'delivery_code_expires_at' => now()->addHours(DeliveryCodeConfig::ttlHours()),
                'delivery_code_attempts' => 0,
            ])->save();

            return $code;
        });
    }
}
