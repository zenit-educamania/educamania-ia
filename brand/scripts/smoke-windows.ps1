# Install the built package silently, check it, open it, and uninstall it.
$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
$brand = Get-Content (Join-Path $Root "brand/brand.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$setup = Join-Path $Root "brand/dist/$($brand.fileName)-$($brand.version)-Windows-x64.exe"
$dir = Join-Path $env:LOCALAPPDATA $brand.name
if (Test-Path -LiteralPath $dir) { throw "$dir already exists. Uninstall it first." }

$run = Start-Process $setup -ArgumentList "/S" -Wait -PassThru
if ($run.ExitCode -ne 0) { throw "Installer exited $($run.ExitCode)" }
try {
    $exe = Join-Path $dir "$($brand.slug).exe"
    foreach ($file in $exe, "$dir\msvcp140.dll", "$dir\vcruntime140.dll", "$dir\resources\legal\REBOST-LICENSE.txt") {
        if (-not (Test-Path -LiteralPath $file)) { throw "Missing $file" }
    }
    if (-not (Get-ChildItem -LiteralPath $dir -Recurse -Filter "*cpu-*.zip")) { throw "Missing the CPU engine" }
    $app = Start-Process $exe -PassThru
    Start-Sleep 10
    if ($app.HasExited) { throw "The app closed on its own ($($app.ExitCode))" }
    Stop-Process -Id $app.Id -Force
    $app.WaitForExit()
} finally {
    Start-Process (Join-Path $dir "uninstall.exe") -ArgumentList "/S" -Wait
}
Write-Host "Installs, opens and uninstalls."
