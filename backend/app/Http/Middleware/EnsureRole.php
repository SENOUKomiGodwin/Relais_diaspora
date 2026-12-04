<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Restreint une route à une liste de rôles.
 * Usage : ->middleware('role:responsable,admin')
 */
class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();
        $role = $user?->role;

        // `role` est casté en enum : on compare sur la valeur string.
        $roleValue = $role instanceof \BackedEnum ? $role->value : $role;

        abort_unless($roleValue !== null && in_array($roleValue, $roles, true), 403);

        return $next($request);
    }
}
