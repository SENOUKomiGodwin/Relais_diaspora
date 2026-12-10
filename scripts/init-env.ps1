# init-env.ps1 — prépare .env pour un démarrage depuis un clone (Windows).
# Copie .env.example -> .env si absent et génère les secrets vides.
# AUTO_MIGRATE=true / AUTO_SEED_DEMO=true sont dans .env.example.
#
# Usage : powershell -ExecutionPolicy Bypass -File scripts\init-env.ps1

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root '.env'
$example = Join-Path $root '.env.example'

if (Test-Path $envFile) {
    Write-Host '.env existe déjà — rien à faire.'
    exit 0
}

Copy-Item $example $envFile
Write-Host '.env créé depuis .env.example'

function New-Hex([int]$bytes) {
    $b = New-Object byte[] $bytes
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    return ([BitConverter]::ToString($b) -replace '-', '').ToLower()
}
function New-B64 {
    $b = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    return [Convert]::ToString($b, [System.Base64FormattingOptions]::None)
}
function Set-Env([string]$key, [string]$value) {
    $content = Get-Content $envFile -Raw
    if ($content -match "(?m)^$key=.*$") {
        $content = $content -replace "(?m)^$key=.*$", "$key=$value"
    } else {
        $content = $content.TrimEnd() + "`n$key=$value`n"
    }
    Set-Content $envFile $content -NoNewline
}

$lines = Get-Content $envFile
if (-not ($lines | Where-Object { $_ -match '^APP_KEY=base64:' })) {
    Set-Env 'APP_KEY' "base64:$(New-B64)"
}
Set-Env 'DB_PASSWORD' (New-Hex 24)
Set-Env 'REDIS_PASSWORD' (New-Hex 24)
Set-Env 'REVERB_APP_KEY' (New-Hex 20)
Set-Env 'REVERB_APP_SECRET' (New-Hex 20)
Set-Env 'LIVEKIT_API_KEY' (New-Hex 20)
Set-Env 'LIVEKIT_API_SECRET' (New-Hex 32)
Set-Env 'PSP_WEBHOOK_SECRET' (New-Hex 32)

Write-Host 'Secrets générés. Prochaines étapes :'
Write-Host '  docker compose up -d --build'
Write-Host '  ./scripts/smoke-test.sh   # recette complète'
