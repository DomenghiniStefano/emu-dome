# Rebuilds emudome-test.gb from test.asm with RGBDS (MIT, https://rgbds.gbdev.io, 1.0.4 or later).
# Usage: ./build.ps1 [-Rgbds <folder with rgbasm, rgblink and rgbfix>]
param([string]$Rgbds = "")

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if ($Rgbds -ne "") { $env:PATH = "$Rgbds;$env:PATH" }
$obj = Join-Path ([System.IO.Path]::GetTempPath()) "emudome-gb-test.o"
$out = Join-Path $here "emudome-test.gb"

& rgbasm -o $obj (Join-Path $here "test.asm")
if ($LASTEXITCODE -ne 0) { throw "rgbasm failed" }
& rgblink -p 0x00 -o $out $obj
if ($LASTEXITCODE -ne 0) { throw "rgblink failed" }
# No -v / -f l: the Nintendo logo is never written (the logo area stays empty).
# -f hg: header and global checksums; -c: Game Boy Color compatible (flag $80); -m ROM: no MBC.
& rgbfix -f hg -c -m ROM -t "EMUDOME GB" -p 0xFF $out
if ($LASTEXITCODE -ne 0) { throw "rgbfix failed" }
Remove-Item $obj
Write-Host "built $out"
