param([int]$Keep = 30)

$ErrorActionPreference = 'Stop'
$ts = Get-Date -Format 'yyyyMMdd_HHmmss'
New-Item -ItemType Directory -Force -Path 'backups' | Out-Null

docker exec costforge-backup pg_dump -h db -U costforge -d costforge -Fc -f "/backups/manual_$ts.dump"
if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed' }

Write-Host "OK: backups/manual_$ts.dump"

# ротация: оставляем последние $Keep дампов
Get-ChildItem 'backups' -Filter *.dump -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTime -Descending |
  Select-Object -Skip $Keep |
  Remove-Item -Force -ErrorAction SilentlyContinue
