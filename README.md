# NiteLite
Tagline: Let there be night.

[Website](https://nitelite.space.fast) · [Download](https://nitelite.space.fast/NiteLite.zip) · GPL-3.0

NiteLite is a lightweight, elegant macOS menubar app that does exactly one thing perfectly: toggles system Dark Mode with a single click.

It lives in your menu bar with a subtle icon indicating your current mode, making it frictionless to switch between Light and Dark.

## Features
- **Minimal**: Lives only in your menubar, no main window or dock icon
- **Smart Icons**: Shows a moon in Dark Mode, sun in Light Mode
- **One-Click Toggle**: Click the menubar icon or press ⌘⇧D anywhere
- **Five Transition Styles** (right-click the icon to choose):
  - Classic Film Iris
  - Left-Right Wipe
  - Old TV Turn-off
  - Venetian Blinds
  - Curtain Call
- **Native**: Built with Swift and SwiftUI for macOS

## Building & Installing

### Prerequisites
- macOS 13.0 or later
- Xcode 15.0 or later

### Install to /Applications
```bash
./build.sh install
```
Builds a Release copy, quits any running NiteLite, installs it to `/Applications/NiteLite.app`, and launches it.

### Other commands
| Command | What it does |
| --- | --- |
| `./build.sh` | Debug build and launch (for development) |
| `./build.sh release` | Release build to `dist/NiteLite.app` (universal: Apple silicon + Intel) |
| `./build.sh package` | Release build zipped to `dist/NiteLite.zip`, copied into `site/` for the download page, plus a versioned zip and Sparkle `appcast.xml` in `site/updates/` |
| `./build.sh clean` | Delete `build/` and `dist/` |

### Code signing
Builds are ad-hoc signed by default, so macOS asks for Automation permission again after every reinstall. To keep that permission across rebuilds, sign with a stable identity from your keychain:

```bash
NITELITE_SIGN_IDENTITY="Your Cert Name" ./build.sh install
```

List available identities with `security find-identity -v -p codesigning`.

### Updates
NiteLite updates itself with Sparkle from `https://nitelite.space.fast/updates/appcast.xml`. To ship a release: bump the version, write `release-notes/<version>.html`, commit, `./build.sh package`, `sf publish site`. The notes show in the update window and in the site's "What's new" dialog. Updates are signed with a key in the login keychain, so back it up. The full release flow, key backup and testing are in [docs/05-updates.md](docs/05-updates.md).

### Open at login
Right-click the menu bar icon and choose **Open at Login**. It uses `SMAppService`, so it shows up in System Settings → General → Login Items, and you can switch it off in either place.

## Website

The site lives in `site/` and is published at **https://nitelite.space.fast** (Spacefast, in Shaun's Team, public). It's one file (`site/index.html`, no build step), one scrolling page that works the same in Light and Dark Mode: a Mac workspace in the hero that flips with ⌘⇧D (or D, or a click), the five cuts drawn as the things that cause them (a lens for the iris, a slide switch for the wipe, a TV knob, a blind, a curtain rope), the menu, the film and the install steps. On a phone the main button is Send this to your Mac. Using any control plays that cut over the whole page on a `<canvas>` and swaps the theme at black, using the app's own timings. The cuts are ports of `OverlayAnimationWindow.swift`, so keep the two in sync when either changes.

The pictures (menu bar, NiteLite menu, Mac windows, cut drawings, install steps) are small web components defined as `<template id="c-…">` blocks near the end of `index.html`. The page remembers the visitor's mode and cut in `localStorage` and follows the system's mode until they pick one. What's new reads `updates/appcast.xml`. `film-poster.jpg` is a still from the film.

### Publish an update
```bash
./build.sh package    # rebuilds NiteLite.zip into site/, plus site/updates/ (update zip + appcast)
sf publish site       # publishes a new version to the same space, which also ships the app update
```

- `site/.spacefast/space.json` links the folder to the space; `state.json` next to it is local-only and gitignored.
- `site/NiteLite.zip` and `site/updates/*.zip` are gitignored; `site/updates/appcast.xml` is committed. Always run `./build.sh package` before publishing, or the page links to a stale build.
- When the app version changes, update the version and size in `site/index.html` ("Version 1.2" in the `c-download` template, "It's 1.4 MB" in `c-install-steps`, and the JSON-LD block).
- Public access is a Spacefast grant on `/**`. A `/*` pattern does not cover the homepage.

### SEO files
`robots.txt`, `sitemap.xml`, `404.html`, and the canonical/Open Graph URLs in `index.html` all point at `https://nitelite.space.fast/`. Update them together if the domain changes.

## App icon and share image

The app icon is a camera lens drawn in white lines on black, with a neon aperture, matching the website. Sources live in `design/`: `icon.svg` (full-bleed 1024px square; macOS applies the rounded-square mask, so don't add corners) and `og.html` (the 1200×630 share card). Regenerate everything with:

```bash
design/render.sh   # app icon sizes, site/og.png, site/icon-512.png (headless Chrome + sips)
```

Then rebuild the app (`./build.sh install`) and repackage the download (`./build.sh package`) so the new icon ships.

## Permissions
On first run, macOS asks for permission to control System Events. This is required for NiteLite to toggle Dark Mode.

### Troubleshooting
If the toggle doesn't work:

1. **Check Automation permission**: System Settings → Privacy & Security → Automation → make sure NiteLite can control "System Events".
2. **Reset a stale permission** (e.g. after reinstalling an ad-hoc signed build):
   ```bash
   tccutil reset AppleEvents com.shaunandrews.nitelite
   ```
   Then relaunch NiteLite and approve the prompt.
3. **Check Console.app** for NiteLite error messages.

## How it Works
When you toggle, NiteLite covers every display with a full-screen overlay, plays the transition until the screen is fully black, flips the system appearance, waits for macOS to confirm the change, then plays the reveal.

**Timing**: macOS reports the new appearance well before other apps finish redrawing, so NiteLite holds on black for 400ms after the switch before revealing. Without that hold you see the old theme come back, then flip. A full toggle takes about a second. The details and the measurement script are in [docs/04-animation-system.md](docs/04-animation-system.md).

**Dark Mode toggle methods** (tried in order):
1. **AppleScript** via `NSAppleScript` and System Events
2. **`osascript`** command-line fallback
3. **`defaults write -g AppleInterfaceStyle`** as a last resort

The menubar icon also updates when Dark Mode is changed elsewhere (System Settings, Control Center, etc.), and your animation choice persists between launches.

## Demo & Marketing

Check out the `/marketing` folder for:
- **Live Demo**: Interactive HTML page showcasing the app's light/dark mode toggling
- **Marketing Assets**: Recorded demo videos (mov/gif) showing the classic film iris transition in action

The marketing materials demonstrate the smooth animation and instant dark mode switching that makes NiteLite special.

## Project Structure
```
build.sh                         # Build / install / package script
scripts/measure-toggle.swift     # Screen-recording timing harness
site/                            # Download page (nitelite.space.fast)
NiteLite/
├── NiteLiteApp.swift            # Main app entry point
├── AppDelegate.swift            # Menubar setup, hotkey, and event handling
├── DarkModeManager.swift        # Dark mode toggle logic
├── OverlayAnimationWindow.swift # Transition animations (all styles)
├── Assets.xcassets              # App icon
├── Info.plist                   # App metadata
└── NiteLite.entitlements        # Required permissions
docs/                            # Architecture notes (05-updates.md: releases and Sparkle)
marketing/                       # Original placeholder demo page
```

## License
NiteLite is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License, version 3 or (at your option) any later version. See [LICENSE](LICENSE).

Copyright © 2026 Shaun Andrews.
