param(
  [Parameter(Mandatory = $true, Position = 0)]
  [string]$File
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path $File)) { throw "File not found: $File" }

Write-Warning "Restore will ERASE current data in costforge (--clean). File: $File"
$confirm = Read-Host 'Proceed? (y/N)'
if ($confirm -ne 'y') { Write-Host 'Aborted.'; exit 0 }

$name = Split-Path $File -Leaf
docker exec costforge-db pg_restore -U costforge -d costforge --clean --if-exists --no-owner "/backups/$name"
if ($LASTEXITCODE -ne 0) { throw 'pg_restore failed' }

Write-Host "OK: database restored from $name"
