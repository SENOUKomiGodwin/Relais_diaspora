<?php

namespace App\Domains\Calls\Domain;

/**
 * JWT HS256 « maison » pour LiveKit — volontairement SANS bibliothèque
 * externe : la signature d'accès et la vérification de webhook ne
 * demandent que base64url + hash_hmac (quelques lignes, relues
 * ci-dessous). Format aligné sur `livekit/protocol` :
 *
 * - jeton d'accès : `iss` = clé API, `sub` = identité,
 *   `name` = pseudonyme, `video` = grant {roomJoin, room,
 *   canPublish, canSubscribe, canPublishSources} ;
 * - webhook : Authorization = JWT brut (sans « Bearer »), claim
 *   `sha256` = base64(SHA256(corps brut)), `iss` = clé API —
 *   vérifié par `webhook/verifier.go` côté LiveKit.
 */
final class LiveKitJwt
{
    /** Durée de vie du jeton d'accès : 5 minutes (spec J7). */
    public const ACCESS_TOKEN_TTL_SECONDS = 300;

    private function __construct() {}

    private static function base64Url(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private static function base64UrlDecode(string $data): string|false
    {
        $pad = strlen($data) % 4;

        return base64_decode(strtr($data, '-_', '+/').($pad === 0 ? '' : str_repeat('=', 4 - $pad)), true);
    }

    /**
     * Jeton d'accès LiveKit : rejoindre UNE salle, publier de
     * l'audio seulement (microphone), s'abonner — pas de vidéo,
     * pas de partage d'écran, pas d'administration.
     */
    public static function issueAccessToken(string $apiKey, string $secret, string $identity, string $name, string $room): string
    {
        $now = time();
        $header = self::base64Url((string) json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
        $payload = self::base64Url((string) json_encode([
            'iss' => $apiKey,
            'sub' => $identity,
            'name' => $name,
            'nbf' => $now,
            'iat' => $now,
            'exp' => $now + self::ACCESS_TOKEN_TTL_SECONDS,
            'video' => [
                'roomJoin' => true,
                'room' => $room,
                'canPublish' => true,
                'canSubscribe' => true,
                'canPublishSources' => ['microphone'],
            ],
        ]));
        $signature = self::base64Url(hash_hmac('sha256', $header.'.'.$payload, $secret, true));

        return $header.'.'.$payload.'.'.$signature;
    }

    /**
     * Vérifie un JWT de webhook LiveKit : signature HS256 avec le
     * secret, `iss` = clé API, `exp` non dépassée (tolérance 60 s
     * comme le SDK officiel) et claim `sha256` = base64 de
     * SHA256(corps brut). Renvoie les claims décodés ou NULL —
     * jamais d'exception, l'appelant répond 401.
     *
     * @return array<string, mixed>|null
     */
    public static function verifyWebhookToken(string $rawToken, string $apiKey, string $secret, string $rawBody): ?array
    {
        $parts = explode('.', $rawToken);
        if (count($parts) !== 3) {
            return null;
        }

        [$header, $payload, $signature] = $parts;
        $expected = self::base64Url(hash_hmac('sha256', $header.'.'.$payload, $secret, true));
        if (! hash_equals($expected, $signature)) {
            return null;
        }

        $headerData = json_decode((string) self::base64UrlDecode($header), true);
        $claims = json_decode((string) self::base64UrlDecode($payload), true);
        if (! is_array($headerData) || ! is_array($claims)) {
            return null;
        }

        if (($headerData['alg'] ?? null) !== 'HS256') {
            return null;
        }
        if (($claims['iss'] ?? null) !== $apiKey) {
            return null;
        }

        $now = time();
        if (isset($claims['exp']) && (int) $claims['exp'] + 60 < $now) {
            return null;
        }

        $bodyHash = base64_encode(hash('sha256', $rawBody, true));
        if (! isset($claims['sha256']) || ! hash_equals($bodyHash, (string) $claims['sha256'])) {
            return null;
        }

        return $claims;
    }
}
