#!/bin/bash
#
# NiteLite build script
#
#   ./build.sh            Debug build, then launch it (for development)
#   ./build.sh release    Release build → dist/NiteLite.app
#   ./build.sh install    Release build, then install to /Applications and launch
#   ./build.sh package    Release build → dist/NiteLite.zip, copied into site/ for download,
#                         plus site/updates/ (versioned zip + Sparkle appcast.xml).
#                         Needs release-notes/<version>.html for the current version.
#   ./build.sh clean      Remove build/ and dist/
#
# Signing: builds are ad-hoc signed by default, which means macOS asks for
# Automation permission again after every reinstall. To keep the permission
# across rebuilds, sign with a stable identity from your keychain:
#
#   NITELITE_SIGN_IDENTITY="My Cert Name" ./build.sh install
#
# List available identities with: security find-identity -v -p codesigning
#
# Updates: the app checks https://nitelite.space.fast/updates/appcast.xml with
# Sparkle. The build number is the git commit count, so every release built
# from a new commit is newer than the last; commit before packaging. Updates
# are signed with the EdDSA key in the login keychain (account "nitelite").
# Losing that key means installed copies can't update: back it up with
#
#   build/SourcePackages/artifacts/sparkle/Sparkle/bin/generate_keys --account nitelite -x nitelite-sparkle-key

set -euo pipefail

cd "$(dirname "$0")"

APP_NAME="NiteLite"
PROJECT="$APP_NAME.xcodeproj"
SCHEME="$APP_NAME"
DERIVED_DATA="build"
DIST_DIR="dist"
INSTALL_DIR="/Applications"
UPDATES_DIR="site/updates"
UPDATES_URL="https://nitelite.space.fast/updates/"
SPARKLE_BIN="$DERIVED_DATA/SourcePackages/artifacts/sparkle/Sparkle/bin"
BUILD_NUMBER=$(git rev-list --count HEAD)

build() {
    local configuration="$1"
    local sign_args=()

    if [[ -n "${NITELITE_SIGN_IDENTITY:-}" ]]; then
        echo "Signing with: $NITELITE_SIGN_IDENTITY"
        sign_args=(CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY="$NITELITE_SIGN_IDENTITY" DEVELOPMENT_TEAM="")
    fi

    echo "Building $APP_NAME ($configuration)..."
    xcodebuild \
        -project "$PROJECT" \
        -scheme "$SCHEME" \
        -configuration "$configuration" \
        -destination "generic/platform=macOS" \
        -derivedDataPath "$DERIVED_DATA" \
        -quiet \
        build CURRENT_PROJECT_VERSION="$BUILD_NUMBER" ${sign_args[@]+"${sign_args[@]}"}
}

product_path() {
    echo "$DERIVED_DATA/Build/Products/$1/$APP_NAME.app"
}

quit_running_app() {
    # Exact process-name match only — never a broad pattern.
    local pids
    pids=$(pgrep -x "$APP_NAME" || true)
    if [[ -n "$pids" ]]; then
        echo "Quitting running $APP_NAME (pid $pids)..."
        kill $pids
        sleep 0.5
    fi
}

release() {
    build Release
    rm -rf "$DIST_DIR"
    mkdir -p "$DIST_DIR"
    ditto "$(product_path Release)" "$DIST_DIR/$APP_NAME.app"
    echo "Built: $DIST_DIR/$APP_NAME.app"
}

case "${1:-run}" in
    run)
        build Debug
        quit_running_app
        open "$(product_path Debug)"
        ;;
    release)
        release
        ;;
    package)
        version=$(grep -m1 "MARKETING_VERSION = " "$PROJECT/project.pbxproj" | sed -E 's/.*= (.*);/\1/')
        notes="release-notes/$version.html"
        if [[ ! -f "$notes" ]]; then
            echo "Write $notes first: what's new in $version (see release-notes/README.md)"
            exit 1
        fi
        release
        ditto -c -k --keepParent "$DIST_DIR/$APP_NAME.app" "$DIST_DIR/$APP_NAME.zip"
        cp "$DIST_DIR/$APP_NAME.zip" "site/$APP_NAME.zip"
        echo "Packaged: $DIST_DIR/$APP_NAME.zip (copied to site/)"
        mkdir -p "$UPDATES_DIR"
        cp "$DIST_DIR/$APP_NAME.zip" "$UPDATES_DIR/$APP_NAME-$version-$BUILD_NUMBER.zip"
        # Notes named like each zip get embedded as that update's notes. generate_appcast
        # drops an update's notes when its file is missing, so copy them for every zip.
        for zip in "$UPDATES_DIR"/*.zip; do
            v=$(basename "$zip" .zip); v=${v#"$APP_NAME-"}; v=${v%-*}
            [[ -f "release-notes/$v.html" ]] && cp "release-notes/$v.html" "${zip%.zip}.html"
        done
        sed -i '' -E "s/\"softwareVersion\":\"[^\"]*\"/\"softwareVersion\":\"$version\"/" site/index.html
        mb=$(stat -f%z "$DIST_DIR/$APP_NAME.zip" | awk '{ printf "%.1f", $1 / 1000000 }')
        sed -i '' -E "s/\([0-9.]+ MB\)/($mb MB)/" site/index.html
        "$SPARKLE_BIN/generate_appcast" --account nitelite --download-url-prefix "$UPDATES_URL" \
            --maximum-deltas 0 --link "https://nitelite.space.fast" "$UPDATES_DIR"
        echo "Appcast: $UPDATES_DIR/appcast.xml ($version, build $BUILD_NUMBER)"
        echo "Publish the site with: sf publish site"
        ;;
    install)
        release
        quit_running_app
        rm -rf "$INSTALL_DIR/$APP_NAME.app"
        ditto "$DIST_DIR/$APP_NAME.app" "$INSTALL_DIR/$APP_NAME.app"
        echo "Installed: $INSTALL_DIR/$APP_NAME.app"
        open "$INSTALL_DIR/$APP_NAME.app"
        ;;
    clean)
        rm -rf "$DERIVED_DATA" "$DIST_DIR"
        echo "Cleaned."
        ;;
    *)
        echo "Usage: ./build.sh [run|release|install|package|clean]"
        exit 1
        ;;
esac
