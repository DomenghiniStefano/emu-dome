#!/usr/bin/env sh
# Builds the Azahar libretro core (3DS) from the source cores.lock pins (EmuDome's cleaned copy of the
# unified source tarball of 2126.2, with every library it bundles: the patches of patches/azahar/
# applied, the key and ClCertA files and LibreSSL removed; downloaded from the EmuDome release, else
# made from the official tarball by scripts/azahar-source.mjs) for Android (installed into
# cores/android/<abi>/; --platform windows-x86_64 is built on Windows, with build-azahar.ps1) and
# installs it only if its sha256 is the one cores.lock pins and it holds none of the bytes
# scripts/core-forbidden.mjs lists.
# EmuDome builds it because upstream's libretro builds compile in the 3DS AES keys and Nintendo's
# ClCertA certificate and key, and link LibreSSL (licence rules 4 and 2; cores.lock build.about).
# Usage, from the repo root, on Linux, WSL or Git Bash:
#   sh scripts/build-azahar.sh [--platform android-arm64-v8a] [--jobs 2] [--work-dir DIR]
# Needs Node, git (to apply the patches), xz and the Android NDK (NDK_HOME, or <sdk>/ndk/<version>).
# Every step: scripts/core-build.mjs. cores.lock's built.toolchain names the toolchain the pin came
# from (Windows); the NDK of another host may give other bytes.
set -eu
platform=android-arm64-v8a
jobs=2
work_dir=''
while [ $# -gt 0 ]; do
	case "$1" in
		--platform) platform=$2; shift 2 ;;
		--jobs) jobs=$2; shift 2 ;;
		--work-dir) work_dir=$2; shift 2 ;;
		*) echo "unknown argument: $1 (usage: --platform P --jobs N --work-dir DIR)" >&2; exit 2 ;;
	esac
done
script="$(dirname "$0")/cores.mjs"
if [ -n "$work_dir" ]; then
	exec node "$script" build --platform "$platform" --cores azahar --jobs "$jobs" --work-dir "$work_dir"
fi
exec node "$script" build --platform "$platform" --cores azahar --jobs "$jobs"
