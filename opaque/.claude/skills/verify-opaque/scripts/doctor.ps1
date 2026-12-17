# Read-only: is the running Opaque worth driving? One line per check; exit 1 if any fails.
[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$skillDir = Split-Path -Parent $PSScriptRoot
$repo = (Resolve-Path (Join-Path $skillDir '..\..\..\..')).Path
$currentFile = Join-Path $repo '.workers\verify\current.json'

$failed = $false
function Write-Check([bool]$ok, [string]$message) {
	$status = if ($ok) { 'OK  ' } else { 'FAIL' }
	Write-Output "$status $message"
	if (-not $ok) { $script:failed = $true }
}

if (-not (Test-Path -LiteralPath $currentFile)) {
	Write-Output "FAIL no run recorded: run scripts\start.ps1 -Label <name>"
	exit 1
}
$run = Get-Content -LiteralPath $currentFile -Raw -Encoding utf8 | ConvertFrom-Json

# 1. Clean profile
$tempRoot = [IO.Path]::GetFullPath($env:TEMP)
$userDataDir = [IO.Path]::GetFullPath($run.userDataDir)
$devProfile = [IO.Path]::GetFullPath((Join-Path $env:USERPROFILE '.vscode-oss-dev'))
$underTemp = $userDataDir.StartsWith("$tempRoot\", [StringComparison]::OrdinalIgnoreCase)
$isDevProfile = $userDataDir.StartsWith($devProfile, [StringComparison]::OrdinalIgnoreCase)
Write-Check ($underTemp -and -not $isDevProfile) "profile is a throwaway under TEMP, not ~/.vscode-oss-dev: $userDataDir"

# 2. Our process
$ours = @(Get-CimInstance Win32_Process | Where-Object {
	$_.Name -in 'Opaque.exe', 'Code - OSS.exe' -and $null -ne $_.CommandLine -and $_.CommandLine.Contains($run.runDir)
})
Write-Check ($ours.Count -gt 0) "Opaque.exe (Code - OSS.exe) processes with our runDir: $($ours.Count)"

# 3. CDP port
$cdpUrl = "http://127.0.0.1:$($run.cdpPort)/json/version"
try {
	$version = Invoke-RestMethod -Uri $cdpUrl -TimeoutSec 5
	Write-Check $true "CDP answers on port $($run.cdpPort): $($version.Browser)"
} catch {
	Write-Check $false "CDP does not answer at $cdpUrl"
}

# 4. Build is not older than the sources
$srcDir = Join-Path $repo 'src\vs\workbench\contrib\opaque'
$outDir = Join-Path $repo 'out\vs\workbench\contrib\opaque'
$newestSource = Get-ChildItem -LiteralPath $srcDir -Recurse -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
$newestOut = $null
if (Test-Path -LiteralPath $outDir) {
	$newestOut = Get-ChildItem -LiteralPath $outDir -Recurse -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
}
if ($null -eq $newestOut -or $newestOut.LastWriteTime -lt $newestSource.LastWriteTime) {
	Write-Check $false "stale build: run pnpm run build-fast --client-only"
} else {
	Write-Check $true "build is current (newest source $($newestSource.Name), newest output $($newestOut.Name))"
}

if ($failed) { exit 1 }
