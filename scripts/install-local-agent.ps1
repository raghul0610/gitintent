$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Push-Location $repoRoot

try {
    $nodeCommand = Get-Command node -ErrorAction SilentlyContinue
    if (-not $nodeCommand) {
        throw "Node.js 20 or later is required. Install it from https://nodejs.org/ and reopen PowerShell."
    }

    $nodeVersionText = (& node -p "process.versions.node").Trim()
    $nodeVersion = [version]$nodeVersionText
    if ($nodeVersion -lt [version]"20.0") {
        throw "Node.js 20 or later is required. Detected $nodeVersionText."
    }

    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        throw "Git is required. Install Git for Windows and reopen PowerShell."
    }

    $pnpmCommand = Get-Command pnpm -ErrorAction SilentlyContinue
    $useCorepack = -not [bool]$pnpmCommand
    if (-not $useCorepack) {
        & pnpm install --frozen-lockfile
        if ($LASTEXITCODE -ne 0) { throw "Dependency installation failed (exit $LASTEXITCODE)." }
        & pnpm --filter @gitintent/local-agent build
        if ($LASTEXITCODE -ne 0) { throw "Local Agent build failed (exit $LASTEXITCODE)." }
    } else {
        if (-not (Get-Command corepack -ErrorAction SilentlyContinue)) {
            throw "pnpm 9 or Corepack is required. Enable Corepack with 'corepack enable', then reopen PowerShell."
        }
        & corepack pnpm install --frozen-lockfile
        if ($LASTEXITCODE -ne 0) { throw "Dependency installation failed (exit $LASTEXITCODE)." }
        & corepack pnpm --filter @gitintent/local-agent build
        if ($LASTEXITCODE -ne 0) { throw "Local Agent build failed (exit $LASTEXITCODE)." }
    }

    Write-Host ""
    Write-Host "GitIntent Local Agent dependencies and build are ready." -ForegroundColor Green
    Write-Host "Starting GitIntent Local Agent. Keep this terminal open." -ForegroundColor Cyan
    Write-Host "Copy the one-time pairing token printed below into the GitIntent browser window." -ForegroundColor Cyan
    if ($useCorepack) {
        & corepack pnpm dev:agent
    } else {
        & pnpm dev:agent
    }
    if ($LASTEXITCODE -ne 0) { throw "Local Agent stopped with exit code $LASTEXITCODE." }
}
finally {
    Pop-Location
}
