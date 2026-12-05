<#
.SYNOPSIS
  Automated PostgreSQL backup script (v2.0 Disaster Recovery).
  Usage: $env:DATABASE_URL="postgresql://..."; .\scripts\backup-db.ps1
#>
param(
  [string]$BackupDir = ".\backups",
  [int]$RetentionDays = 30
)

if (-not $env:DATABASE_URL) {
  Write-Error "DATABASE_URL environment variable is required."
  exit 1
}

if (-not (Test-Path $BackupDir)) {
  New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$outFile = Join-Path $BackupDir "patrol_db_$timestamp.dump"

Write-Host "Creating custom-format PostgreSQL dump: $outFile"
pg_dump $env:DATABASE_URL --format=custom --no-owner --no-acl --file="$outFile"
if ($LASTEXITCODE -ne 0) {
  Write-Error "pg_dump failed."
  exit 1
}

# Prune old local backups beyond RetentionDays
$cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupDir -Filter "patrol_db_*.dump" | Where-Object { $_.LastWriteTime -lt $cutoff } | Remove-Item -Force

Write-Host "Backup completed successfully: $outFile"
