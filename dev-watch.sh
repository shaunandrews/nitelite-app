#!/bin/bash

# Development watch script for NiteLite
# Watches Swift files for changes, rebuilds, and relaunches app

PROJECT_DIR="$HOME/Developer/Projects/ui-nitelite"
APP_NAME="NiteLite"
APP_PATH="$PROJECT_DIR/build/Build/Products/Debug/$APP_NAME.app"

echo "🔍 Watching for changes in $PROJECT_DIR..."
echo "💡 Edit Swift files and save to trigger rebuild + relaunch"
echo "Press Ctrl+C to stop\n"

# Function to build and launch
build_and_launch() {
    echo "\n📦 Building $APP_NAME..."
    
    # Kill existing instance
    killall "$APP_NAME" 2>/dev/null
    
    # Build
    xcodebuild -project NiteLite.xcodeproj \
               -scheme NiteLite \
               -configuration Debug \
               -derivedDataPath build \
               build 2>&1 | grep -E "(error:|warning:|Build succeeded)"
    
    if [ ${PIPESTATUS[0]} -eq 0 ]; then
        echo "✅ Build successful! Launching..."
        open "$APP_PATH"
        echo "⏳ Watching for changes...\n"
    else
        echo "❌ Build failed. Fix errors and save to retry.\n"
    fi
}

# Initial build
build_and_launch

# Watch for Swift file changes
fswatch -o "$PROJECT_DIR/NiteLite/"*.swift | while read change
do
    build_and_launch
done
