# Starts a clean Opaque for verification. Builds nothing: run `pnpm run build-fast --client-only` first.
# Writes <evidence>\run.json and .workers\verify\current.json, prints the evidence path.
[CmdletBinding()]
param(
	[Parameter(Mandatory = $true)]
	[string]$Label
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$skillDir = Split-Path -Parent $PSScriptRoot
$repo = (Resolve-Path (Join-Path $skillDir '..\..\..\..')).Path
$launch = Join-Path $repo '.agents\skills\launch\scripts\launch.ps1'

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$scratch = Join-Path $env:TEMP "opaque-verify-$stamp"
$workspace = Join-Path $scratch 'workspace'
$seed = Join-Path $scratch 'seed'
$evidence = Join-Path $repo ".workers\verify\$stamp-$Label"
$currentFile = Join-Path $repo '.workers\verify\current.json'

if (Test-Path -LiteralPath $currentFile) {
	throw "A run is already recorded in $currentFile. Run stop.ps1 first."
}

New-Item -ItemType Directory -Force -Path $workspace, (Join-Path $seed 'User'), $evidence | Out-Null
Copy-Item -Path (Join-Path $skillDir 'fixtures\*') -Destination $workspace -Recurse

# First-run screens off, so the window opens on an empty editor area.
$seedSettings = [ordered]@{
	'workbench.startupEditor'                           = 'none'
	'workbench.welcomePage.walkthroughs.openOnInstall'  = $false
	'workbench.welcomePage.experimentalOnboarding'      = $false
	'workbench.tips.enabled'                            = $false
	'update.mode'                                       = 'none'
	'extensions.ignoreRecommendations'                  = $true
}
$seedSettings | ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $seed 'User\settings.json')

Push-Location $repo
try {
	$output = & $launch --repo $repo --skip-prelaunch --disable-workspace-trust `
		--source-user-data-dir $seed --session-title "Opaque verify $Label" '--' $workspace
	if ($LASTEXITCODE -ne 0) {
		throw "launch.ps1 failed with exit code $LASTEXITCODE"
	}
} catch {
	Remove-Item -LiteralPath $scratch -Recurse -Force -ErrorAction SilentlyContinue
	throw
} finally {
	Pop-Location
}

$info = ($output | Select-Object -Last 1) | ConvertFrom-Json
$info | Add-Member -NotePropertyName scratch -NotePropertyValue $scratch
$info | Add-Member -NotePropertyName workspace -NotePropertyValue $workspace
$info | Add-Member -NotePropertyName evidence -NotePropertyValue $evidence

$json = $info | ConvertTo-Json -Depth 5
$json | Set-Content -Encoding utf8 (Join-Path $evidence 'run.json')
$json | Set-Content -Encoding utf8 $currentFile

Write-Output $evidence
