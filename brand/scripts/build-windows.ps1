# Build the branded Windows x64 installer into brand/dist. Not signed, and
# without in-app updates: for our own testing, not for users.
$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
$Out = Join-Path $Root "brand/out"
$Dist = Join-Path $Root "brand/dist"

function Invoke-Checked([scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "Failed ($LASTEXITCODE): $Command" }
}

Set-Location $Root
Invoke-Checked { node brand/scripts/apply.mjs }

# The app and its engine need the Visual C++ runtime, which a fresh Windows may
# lack. The installer hook picks these files up (see scripts/release-windows.ps1).
$vswhere = Join-Path ${env:ProgramFiles(x86)} "Microsoft Visual Studio\Installer\vswhere.exe"
$vs = & $vswhere -latest -products * -property installationPath
$crt = Get-ChildItem (Join-Path $vs "VC\Redist\MSVC\*\x64\Microsoft.VC*.CRT") -Directory |
    Where-Object { $_.Parent.Parent.Name -match '^\d+\.\d+\.\d+$' } |
    Sort-Object { [version]$_.Parent.Parent.Name } | Select-Object -Last 1
if (-not $crt) { throw "Visual C++ redistributable files not found under $vs" }
$vcrt = Join-Path $Out "src-tauri/windows/vcrt"
New-Item -ItemType Directory -Force $vcrt | Out-Null
Get-ChildItem $crt.FullName -File |
    Where-Object { $_.Name -match '^(msvcp140.*|vcruntime140.*|concrt140)\.dll$' } |
    Copy-Item -Destination $vcrt
foreach ($name in "msvcp140.dll", "vcruntime140.dll") {
    if (-not (Test-Path (Join-Path $vcrt $name))) { throw "$name is missing" }
}

# A short target path: nested C++ builds hit the Windows path limit otherwise.
$env:CARGO_TARGET_DIR = Join-Path $Root "src-tauri/target"
$bundle = Join-Path $env:CARGO_TARGET_DIR "release/bundle/nsis"
Set-Location $Out
try {
    Invoke-Checked { pnpm install --frozen-lockfile }
    Invoke-Checked { pnpm tauri build --bundles nsis }
} finally {
    Set-Location $Root
}

$brand = Get-Content (Join-Path $Root "brand/brand.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$installer = Join-Path $bundle "$($brand.name)_$($brand.version)_x64-setup.exe"
New-Item -ItemType Directory -Force $Dist | Out-Null
$public = Join-Path $Dist "$($brand.fileName)-$($brand.version)-Windows-x64.exe"
Copy-Item -LiteralPath $installer -Destination $public -Force
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $public).Hash.ToLower()
"$hash  $(Split-Path -Leaf $public)" | Out-File -Encoding ascii (Join-Path $Dist "SHA256SUMS")
Write-Host "$public"
