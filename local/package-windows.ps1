param([Parameter(Mandatory=$true)][string]$Destination)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$zip = [IO.Path]::GetFullPath($Destination)
Push-Location $root
try {
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Web build failed.' }
    npm.cmd run build:local
    if ($LASTEXITCODE -ne 0) { throw 'Local engine build failed.' }

    $stage = Join-Path $root ('local-dist/package-' + [Guid]::NewGuid())
    New-Item -ItemType Directory -Path "$stage/node_modules", "$stage/local-dist" -Force | Out-Null
    try {
        $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
        if (-not (Test-Path -LiteralPath $compiler)) {
            $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework/v4.0.30319/csc.exe'
        }
        & $compiler /nologo /target:winexe /reference:System.Windows.Forms.dll /reference:System.Drawing.dll ("/win32icon:" + (Resolve-Path -LiteralPath "local/CodePack.ico").Path) ("/out:" + (Join-Path $stage 'CodePack.exe')) (Resolve-Path -LiteralPath 'local/CodePack.cs').Path
        if ($LASTEXITCODE -ne 0) { throw 'Windows launcher build failed.' }
        Copy-Item -LiteralPath out,README.md -Destination $stage -Recurse
        Copy-Item -LiteralPath 'local/Start browser edition.cmd' -Destination $stage
        Copy-Item -LiteralPath local-dist/local,local-dist/core -Destination "$stage/local-dist" -Recurse
        Copy-Item -LiteralPath node_modules/ignore -Destination "$stage/node_modules" -Recurse
        Compress-Archive -Path "$stage/*" -DestinationPath $zip -Force
    } finally {
        $resolved = (Resolve-Path -LiteralPath $stage).Path
        $parent = (Resolve-Path -LiteralPath 'local-dist').Path
        if ([IO.Path]::GetDirectoryName($resolved) -eq $parent) {
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
} finally { Pop-Location }
