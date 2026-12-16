# rebuild-front.ps1 — reconstruit l'image Nginx (PWA) et redémarre le WAF.
#
# À utiliser après toute modification de frontend/ quand la pile
# tourne via Docker. Le redémarrage du WAF est nécessaire : ModSecurity
# résout l'upstream nginx une seule fois au démarrage.
#
# Usage : .\scripts\rebuild-front.ps1   (depuis la racine du dépôt)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

Write-Host "[rebuild-front] build de l'image frontend…"
docker compose up -d --build nginx

Write-Host "[rebuild-front] attente de l'état sain de nginx…"
$healthy = $false
foreach ($i in 1..30) {
  $status = docker inspect -f '{{.State.Health.Status}}' relais-diaspora-nginx-1 2>$null
  if ($status -eq 'healthy') { $healthy = $true; break }
  Start-Sleep -Seconds 2
}
if (-not $healthy) { Write-Warning "nginx n'est pas encore healthy — le WAF est tout de même redémarré." }

Write-Host "[rebuild-front] redémarrage du WAF (upstream nginx résolu au boot)…"
docker compose restart waf

Write-Host "[rebuild-front] terminé. Vérifiez : curl.exe -s -o NUL -w '%{http_code}' http://localhost:8080/"
