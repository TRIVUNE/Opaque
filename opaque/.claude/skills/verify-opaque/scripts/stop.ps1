# Stops only this run's processes, deletes the scratch folder, keeps the evidence.
[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$skillDir = Split-Path -Parent $PSScriptRoot
$repo = (Resolve-Path (Join-Path $skillDir '..\..\..\..')).Path
$cleanup = Join-Path $repo '.agents\skills\launch\scripts\cleanup\cleanup.ps1'
$currentFile = Join-Path $repo '.workers\verify\current.json'

if (-not (Test-Path -LiteralPath $currentFile)) {
	Write-Output 'Nothing to stop: no current run.'
	exit 0
}
$run = Get-Content -LiteralPath $currentFile -Raw -Encoding utf8 | ConvertFrom-Json

# The launcher's cleanup.ps1 only stops processes named "Code - OSS.exe". Opaque's product
# name makes the executable "Opaque.exe", so stop every process of this run first, found by
# its unique runDir in the command line (never by name alone).
for ($attempt = 0; $attempt -lt 5; $attempt++) {
	$ours = @(Get-CimInstance Win32_Process | Where-Object {
		$null -ne $_.CommandLine -and $_.CommandLine.Contains($run.runDir)
	})
	if ($ours.Count -eq 0) { break }
	foreach ($process in $ours) {
		Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
	}
	Start-Sleep -Milliseconds 500
}

if (Test-Path -LiteralPath $run.runDir) {
	& $cleanup -RunDir $run.runDir | Out-Null
}
Remove-Item -LiteralPath $run.scratch -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath $currentFile -Force

Write-Output "Evidence kept: $($run.evidence)"
