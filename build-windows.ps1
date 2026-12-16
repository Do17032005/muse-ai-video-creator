# Run in Windows PowerShell on a Windows x64 machine with Node.js 22+ and npm.
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$MuseAsar,
  [Parameter(Mandatory=$true)][string]$FfmpegFolder
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if ((Get-FileHash -LiteralPath $MuseAsar -Algorithm SHA256).Hash -ne '2eb4ba5e9755df3b31a8d991fad93bd034f3bd8b6d32b14ccab4ff08bb1d4e90') {
    throw 'This build targets Muse Studio Standard 1.2.0. The supplied archive does not match.'
}
foreach ($tool in 'ffmpeg.exe', 'ffprobe.exe') {
    if (-not (Test-Path -LiteralPath (Join-Path $FfmpegFolder $tool))) { throw "Missing $tool" }
}
$root = Join-Path $PSScriptRoot ('build\Muse-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -Path $root -ItemType Directory | Out-Null
$runtime = Join-Path $root 'runtime.zip'
Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/electron/electron/releases/download/v40.10.6/electron-v40.10.6-win32-x64.zip' -OutFile $runtime
if ((Get-FileHash -LiteralPath $runtime -Algorithm SHA256).Hash -ne '072480360a5d5e3ec0d4173b1f9d7d0bca435098567d7e6bb5829638072febfd') {
    throw 'Electron checksum mismatch'
}
$target = Join-Path $root 'Muse AI Video Creator'
Expand-Archive -LiteralPath $runtime -DestinationPath $target
Rename-Item -LiteralPath (Join-Path $target 'electron.exe') -NewName 'Muse AI Video Creator.exe'
Copy-Item -LiteralPath $MuseAsar -Destination (Join-Path $target 'resources\MuseStudio.asar')
$bin = Join-Path $target 'resources\bin'
$code = Join-Path $target 'resources\app'
New-Item -Path $bin,$code -ItemType Directory | Out-Null
foreach ($tool in 'ffmpeg.exe', 'ffprobe.exe') { Copy-Item -LiteralPath (Join-Path $FfmpegFolder $tool) -Destination $bin }
foreach ($item in 'web','engine','fonts','desktop.cjs','preload.cjs','package.json','package-lock.json') {
    Copy-Item -LiteralPath $item -Destination $code -Recurse
}
Copy-Item -LiteralPath 'NOTICE.md','HUONG-DAN.txt' -Destination $target
Push-Location -LiteralPath $code
try {
    npm.cmd ci --ignore-scripts --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw 'Could not install the renderer' }
} finally { Pop-Location }
Write-Output "Build complete. See $target"
