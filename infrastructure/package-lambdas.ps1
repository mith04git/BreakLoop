<#
.SYNOPSIS
  Package BreakLoop Python 3.12 ARM64 AWS Lambda artifacts without Docker.

.DESCRIPTION
  Builds a shared `.aws-sam/build/bundle` directory containing `backend/src`
  (excluding local-dev-only server/auth entrypoints) and Linux ARM64
  (`manylinux2014_aarch64`) Python 3.12 (`cp312`) binary wheels from
  `backend/requirements.txt`, then generates `.aws-sam/build/template.yaml`
  pointing all SAM functions at the packaged bundle.
#>

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$BackendSrc = Join-Path $RepoRoot "backend\src"
$RequirementsFile = Join-Path $RepoRoot "backend\requirements.txt"
$SourceTemplate = Join-Path $RepoRoot "infrastructure\template.yaml"
$BuildRoot = Join-Path $RepoRoot ".aws-sam\build"
$BundleDir = Join-Path $BuildRoot "bundle"
$PackagedTemplate = Join-Path $BuildRoot "template.yaml"
$PipExe = Join-Path $RepoRoot "backend\.venv\Scripts\pip.exe"

if (-not (Test-Path $PipExe)) {
    throw "Virtual environment pip not found at $PipExe"
}

Write-Host "Cleaning previous SAM build output at $BuildRoot..."
if (Test-Path $BuildRoot) {
    Remove-Item -Recurse -Force $BuildRoot
}
New-Item -ItemType Directory -Force -Path $BundleDir | Out-Null

Write-Host "Copying backend source modules into $BundleDir..."
Copy-Item -Path (Join-Path $BackendSrc "breakloop") -Destination (Join-Path $BundleDir "breakloop") -Recurse
Copy-Item -Path (Join-Path $BackendSrc "handlers") -Destination (Join-Path $BundleDir "handlers") -Recurse

# Remove dev-only entrypoints and local bytecode caches from Lambda artifacts.
$DevOnlyFiles = @(
    (Join-Path $BundleDir "handlers\local_auth.py")
)
foreach ($f in $DevOnlyFiles) {
    if (Test-Path $f) {
        Remove-Item -Force $f
    }
}
Get-ChildItem -Path $BundleDir -Directory -Recurse -Filter "__pycache__" | Remove-Item -Recurse -Force

Write-Host "Installing Linux ARM64 Python 3.12 wheels from $RequirementsFile..."
& $PipExe install `
    --no-cache-dir `
    --platform manylinux2014_aarch64 `
    --python-version 3.12 `
    --implementation cp `
    --only-binary=:all: `
    --upgrade `
    --target $BundleDir `
    -r $RequirementsFile

if ($LASTEXITCODE -ne 0) {
    throw "pip wheel installation for manylinux2014_aarch64 cp312 failed."
}

# Clean up pip bytecode/dist caches that inflate Lambda archive size.
Get-ChildItem -Path $BundleDir -Directory -Recurse -Filter "__pycache__" | Remove-Item -Recurse -Force

# Verify binary extension architecture (must contain aarch64 cp312 .so and zero .pyd/.dll).
$WindowsBinaries = Get-ChildItem -Path $BundleDir -Recurse -Include "*.pyd", "*.dll", "*.exe"
if ($WindowsBinaries) {
    throw "Found incompatible Windows binaries inside Lambda bundle: $($WindowsBinaries.FullName -join ', ')"
}

$LinuxArmSo = Get-ChildItem -Path $BundleDir -Recurse -Filter "*.so"
$UnexpectedArch = $LinuxArmSo | Where-Object { $_.Name -notmatch "aarch64-linux-gnu" -or $_.Name -notmatch "cpython-312" }
if ($UnexpectedArch) {
    throw "Found unexpected shared library architecture in bundle: $($UnexpectedArch.FullName -join ', ')"
}
if (-not $LinuxArmSo) {
    throw "Expected compiled pydantic_core aarch64 cpython-312 .so inside bundle, found none."
}

Write-Host "Verified Linux ARM64 Python 3.12 binary extensions:"
$LinuxArmSo | ForEach-Object { Write-Host "  - $($_.Name)" }

Write-Host "Generating packaged SAM template at $PackagedTemplate..."
$TemplateContent = Get-Content -Path $SourceTemplate -Raw
$PackagedContent = $TemplateContent -replace "CodeUri:\s*\.\./backend/src/", "CodeUri: ./bundle/"
Set-Content -Path $PackagedTemplate -Value $PackagedContent -Encoding UTF8

$SamCmd = Get-Command sam -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (-not $SamCmd) {
    $DefaultSam = "C:\Program Files\Amazon\AWSSAMCLI\bin\sam.cmd"
    if (Test-Path $DefaultSam) {
        $SamCmd = $DefaultSam
    }
}

if ($SamCmd) {
    Write-Host "Validating packaged SAM template with $SamCmd..."
    $env:SAM_CLI_TELEMETRY = "0"
    & $SamCmd validate --lint -t $PackagedTemplate
    if ($LASTEXITCODE -ne 0) {
        throw "SAM validation failed for $PackagedTemplate"
    }
}

$TotalBytes = (Get-ChildItem -Path $BundleDir -Recurse -File | Measure-Object -Property Length -Sum).Sum
$SizeMb = [Math]::Round($TotalBytes / 1MB, 2)
Write-Host "Packaging complete. Uncompressed bundle size: $SizeMb MB ($BundleDir)"
