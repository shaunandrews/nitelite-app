# NiteLite — Overview

## What Is This?

NiteLite is a macOS menubar app that toggles system Dark Mode with a single click. What makes it special are the cinematic transition animations — iris wipes, curtain calls, left-right wipes — that make switching modes feel delightful instead of jarring.

Built with Swift and SwiftUI, it runs as an LSUIElement (menubar-only, no dock icon). It uses a three-tier fallback strategy for the actual toggle (AppleScript → osascript → shell defaults) with verification polling, and supports multi-monitor overlay animations.

## Architecture

- **Swift / SwiftUI** — Native macOS menubar app
- **AppDelegate** — Menubar lifecycle, status item, global hotkey (⌘⇧D)
- **DarkModeManager** — Three-tier dark mode toggle with verification
- **OverlayAnimationWindow** — Full-screen overlay animations, multi-monitor support
- **AnimationPreferences** — Persisted user preference for animation style

Key patterns: Carbon `RegisterEventHotKey` for global shortcuts, `DistributedNotificationCenter` for external appearance change detection, 16ms polling for toggle verification.

## Links

- **Repo:** `~/Developer/Projects/ui-nitelite/`
- **Xcode Project:** `NiteLite.xcodeproj`

## Key People

- **Shaun Andrews** — Creator, design engineer

## What's Next

- Ongoing animation experimentation (cloth physics, iris, wipe variants)
- Polish and potential App Store release
