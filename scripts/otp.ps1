# otp.ps1 — affiche le dernier code OTP de connexion journalisé par l'API.
#
# Le code n'est écrit dans les logs du service `api` qu'en APP_ENV=local
# (comportement volontaire : jamais de code en production).
#
# Usage : .\scripts\otp.ps1   (depuis la racine du dépôt, pile démarrée)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

$logs = docker compose logs api --since 15m 2>$null
$match = [regex]::Matches($logs, 'OTP de connexion[^:]*: (\d+)')

if ($match.Count -eq 0) {
  Write-Error "Aucun code OTP récent dans les logs de l'API. Vérifiez que la pile tourne (docker compose ps) et que APP_ENV=local."
  exit 1
}

$match[$match.Count - 1].Groups[1].Value
