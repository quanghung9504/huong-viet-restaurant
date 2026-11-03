# ==============================================================================
# Automated PostgreSQL Backup & Dry-Run Restore Verification Script (Windows)
# ==============================================================================

[CmdletBinding()]
param(
    [string]$DbHost = "localhost",
    [int]$DbPort = 5432,
    [string]$DbUser = "postgres",
    [string]$DbName = "restaurant_db",
    [string]$BackupDir = "server\backups",
    [int]$MinFreeSpaceMB = 500,
    [int]$RetentionDays = 7
)

$ErrorActionPreference = "Stop"

function Write-Log {
    param([string]$Message, [string]$Level = "INFO")
    $timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    Write-Host "[$timestamp] [$Level] $Message"
}

Write-Log "=== STARTING AUTOMATED DATABASE BACKUP AND VERIFICATION ==="

# 1. Check disk space
try {
    $resolvedBackupDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($BackupDir)
    $driveLetter = [System.IO.Path]::GetPathRoot($resolvedBackupDir).TrimEnd('\')
    $drive = Get-PSDrive -Name ($driveLetter.TrimEnd(':')) -ErrorAction SilentlyContinue
    if ($drive) {
        $freeSpaceMB = [math]::Round($drive.Free / 1MB, 2)
        Write-Log "Free disk space on $driveLetter : $freeSpaceMB MB"
        if ($freeSpaceMB -lt $MinFreeSpaceMB) {
            Write-Log "CRITICAL ALERT: Free disk space ($freeSpaceMB MB) is below minimum threshold ($MinFreeSpaceMB MB)!" "ERROR"
            exit 1
        }
    }
} catch {
    Write-Log "Disk space check warning: $_" "WARN"
}

# 2. Ensure backup folder exists
if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
    Write-Log "Created backup directory: $BackupDir"
}

$timestamp = (Get-Date).ToString("yyyyMMdd_HHmmss")
$dumpFileName = "${DbName}_${timestamp}.dump"
$dumpFilePath = Join-Path $BackupDir $dumpFileName
$shaFilePath = "${dumpFilePath}.sha256"

# 3. Execute pg_dump
Write-Log "Executing pg_dump for database [$DbName]..."
$pgDumpPath = "C:\Program Files\PostgreSQL\16\bin\pg_dump.exe"
if (-not (Test-Path $pgDumpPath)) {
    $pgDumpPath = "pg_dump"
}

& $pgDumpPath -h $DbHost -p $DbPort -U $DbUser -F c -b -v -f $dumpFilePath $DbName
$dumpExitCode = $LASTEXITCODE

if ($dumpExitCode -ne 0) {
    Write-Log "CRITICAL ERROR: pg_dump failed with exit code $dumpExitCode!" "ERROR"
    if (Test-Path $dumpFilePath) { Remove-Item -Path $dumpFilePath -Force }
    exit 1
}

# Check dump file size
$dumpItem = Get-Item $dumpFilePath
$dumpSizeBytes = $dumpItem.Length
Write-Log "pg_dump successful. File size: $dumpSizeBytes bytes"

if ($dumpSizeBytes -lt 10240) {
    Write-Log "CRITICAL ERROR: Dump file is suspiciously small ($dumpSizeBytes bytes). Aborting!" "ERROR"
    Remove-Item -Path $dumpFilePath -Force
    exit 1
}

# 4. Generate SHA-256 Checksum
$hashResult = (Get-FileHash -Path $dumpFilePath -Algorithm SHA256).Hash
Set-Content -Path $shaFilePath -Value "$hashResult  $dumpFileName"
Write-Log "SHA-256 Checksum: $hashResult (written to $shaFilePath)"

# 5. DRY-RUN RESTORE VERIFICATION (Verify Table of Contents)
Write-Log "Verifying backup TOC integrity via pg_restore --list..."
$pgRestorePath = "C:\Program Files\PostgreSQL\16\bin\pg_restore.exe"
if (-not (Test-Path $pgRestorePath)) {
    $pgRestorePath = "pg_restore"
}

$tocList = & $pgRestorePath --list $dumpFilePath
$restoreExitCode = $LASTEXITCODE

if ($restoreExitCode -ne 0 -or $tocList.Count -lt 10) {
    Write-Log "CRITICAL VERIFICATION ERROR: pg_restore failed to decode TOC from $dumpFilePath!" "ERROR"
    exit 1
}

Write-Log "TOC Verification SUCCESS: Validated $($tocList.Count) database objects in dump."

# 6. Retention cleanup (Delete backups older than RetentionDays)
Write-Log "Checking for backups older than $RetentionDays days..."
$cutoffDate = (Get-Date).AddDays(-$RetentionDays)
$oldFiles = Get-ChildItem -Path $BackupDir -File | Where-Object {
    ($_.Extension -eq ".dump" -or $_.Extension -eq ".sha256") -and $_.LastWriteTime -lt $cutoffDate
}

foreach ($oldFile in $oldFiles) {
    Remove-Item -Path $oldFile.FullName -Force
    Write-Log "Pruned expired backup: $($oldFile.Name)"
}

Write-Log "=== AUTOMATED BACKUP AND VERIFICATION COMPLETED SUCCESSFULLY (100%) ==="
exit 0
