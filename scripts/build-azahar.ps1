# Builds the Azahar libretro core (3DS) for Android from the source cores.lock pins (EmuDome's cleaned
# copy of the unified source tarball of 2126.2, with every library it bundles: the patches of
# patches/azahar/ applied, the key and ClCertA files and LibreSSL removed; downloaded from the EmuDome
# release, else made from the official tarball by scripts/azahar-source.mjs) and installs it into cores/android/<abi>/ only if its sha256 is the one cores.lock pins and it
# holds none of the bytes scripts/core-forbidden.mjs lists.
# EmuDome builds it because upstream's libretro builds compile in the 3DS AES keys and Nintendo's
# ClCertA certificate and key, and link LibreSSL (licence rules 4 and 2; cores.lock build.about).
# Usage (PowerShell, from the repo root):
#   ./scripts/build-azahar.ps1 [-Platform android-arm64-v8a] [-Jobs 2] [-WorkDir <short path>]
# Needs Node, git (to apply the patches), xz (Git for Windows has one; or set XZ) and the Android
# NDK (cores.lock names the version the pin came from). CMake: CMAKE, else the Android SDK's, else
# PATH. Every step: scripts/core-build.mjs. A large C++ build: about 2 GB of disk in the work folder.
# fetch-cores-android.ps1 downloads the pinned build from EmuDome's GitHub release instead, and calls
# this same build only when that download fails or with -Build.

param(
    [ValidateSet("android-arm64-v8a")]
    [string]$Platform = "android-arm64-v8a",
    # Parallel compile jobs: 2 by default, so the build leaves the machine usable.
    [int]$Jobs = 2,
    # Download and build folder (default <temp>\emudome-cb). Keep it short.
    [string]$WorkDir = ""
)

# Not "Stop": CMake writes its warnings on stderr, and Windows PowerShell 5.1 would turn them into a
# terminating error whenever the output is redirected. The exit code says whether the build worked.
$ErrorActionPreference = "Continue"
$script = Join-Path $PSScriptRoot "cores.mjs"
$arguments = @($script, "build", "--platform", $Platform, "--cores", "azahar", "--jobs", "$Jobs")
if ($WorkDir -ne "") { $arguments += @("--work-dir", $WorkDir) }
& node @arguments
exit $LASTEXITCODE
