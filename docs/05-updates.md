# Updates (Sparkle)

## Overview

NiteLite updates itself with [Sparkle 2](https://sparkle-project.org). The update feed and the update zips live on the website, https://nitelite.space.fast, in `site/updates/`. No other server is involved: an update ships when you publish the site.

```
┌──────────────────────┐   checks daily    ┌──────────────────────────────────────────┐
│ NiteLite (installed) │ ────────────────▶ │ nitelite.space.fast/updates/appcast.xml  │
│  Sparkle.framework   │                   │   newest version + build number          │
└──────────┬───────────┘                   │   zip URL + EdDSA signature              │
           │  newer build?                 └──────────────────────────────────────────┘
           ▼
   download NiteLite-<version>-<build>.zip
   verify signature with SUPublicEDKey
   install on quit (or when the user clicks Install)
```

## Shipping a release

1. **Bump the version.** Set `MARKETING_VERSION` in the Xcode project (both Debug and Release). The build number takes care of itself.
2. **Write the release notes** in `release-notes/<version>.html`: a plain HTML fragment, usually a short `<ul>` (see `release-notes/README.md`). `./build.sh package` stops if the file is missing. These notes show up in Sparkle's update window and in the site's "What's new" dialog.
3. **Commit.** The build number is `git rev-list --count HEAD`. Sparkle compares build numbers, so a build made from uncommitted changes reuses the last commit's number and won't count as newer.
4. **Package:**
   ```bash
   ./build.sh package
   ```
   This builds Release, zips it to `dist/NiteLite.zip`, copies it to `site/NiteLite.zip` (the homepage download), and copies a versioned zip to `site/updates/NiteLite-<version>-<build>.zip`. It copies each version's release notes next to its zip, sets the version (JSON-LD) and download size (install dialog) in `site/index.html`, then runs Sparkle's `generate_appcast` over `site/updates/` to add the new version to `appcast.xml`, embed the notes, and sign it.
5. **Commit the generated changes** (`site/updates/appcast.xml`, `site/index.html`).
6. **Publish:**
   ```bash
   sf publish site
   ```
7. **Check it's live:**
   ```bash
   curl -s https://nitelite.space.fast/updates/appcast.xml | grep -E "sparkle:(version|shortVersionString)"
   ```
   Then open https://nitelite.space.fast, click **What's new** in the footer, and check the new version is at the top.

## Release notes

`release-notes/<version>.html` is the only place release notes live. Everything else reads them from the appcast:

- **In the app:** `generate_appcast` embeds each notes file in that version's `<description>`, and Sparkle shows it in the update window.
- **On the site:** the footer's **What's new** button opens a dialog that fetches `updates/appcast.xml` and lists every release, newest first, with its date. There's no separate copy to keep in sync.

Edit an old version's notes and repackage, and the change reaches both places. `generate_appcast` drops an update's notes if its `.html` file is missing on a later run, so `build.sh` copies the notes for every zip in `site/updates/` each time. The copies are gitignored; the source is `release-notes/`.

## The signing key

Every update zip is signed with an EdDSA private key stored in the **login keychain** (account `nitelite`). The matching public key is `SUPublicEDKey` in `NiteLite/Info.plist`. Sparkle refuses any update whose signature doesn't match.

- **Lose the key and installed copies can never update again.** They'd need a manual download of a build with a new public key. Back it up somewhere safe, like 1Password:
  ```bash
  build/SourcePackages/artifacts/sparkle/Sparkle/bin/generate_keys --account nitelite -x ~/nitelite-sparkle-key
  ```
- **Restore the key on a new Mac:**
  ```bash
  build/SourcePackages/artifacts/sparkle/Sparkle/bin/generate_keys --account nitelite -f ~/nitelite-sparkle-key
  ```
- **Print the public key** to check it matches Info.plist:
  ```bash
  build/SourcePackages/artifacts/sparkle/Sparkle/bin/generate_keys --account nitelite -p
  ```

The Sparkle tools (`generate_keys`, `generate_appcast`, `sign_update`) come with the Swift package. They show up under `build/SourcePackages/artifacts/sparkle/Sparkle/bin/` after the first build.

## How it's wired

| Piece | Where | What it does |
| --- | --- | --- |
| Sparkle package | Xcode project (Swift Package, `upToNextMajor` from 2.10.1) | Linked and embedded in `Contents/Frameworks/`. The resolved version is pinned in `NiteLite.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved` |
| `SUFeedURL` | `NiteLite/Info.plist` | `https://nitelite.space.fast/updates/appcast.xml` |
| `SUPublicEDKey` | `NiteLite/Info.plist` | Public half of the signing key |
| `SUEnableAutomaticChecks` | `NiteLite/Info.plist` | `true`: checks in the background (once a day by default) without first asking permission |
| `SPUStandardUpdaterController` | `AppDelegate.swift` | Starts the updater at launch |
| "Check for Updates…" | Right-click menu, `AppDelegate.swift` | Activates the app first: a menubar-only app isn't frontmost, so Sparkle's window would open behind other windows |
| `disable-library-validation` | `NiteLite/NiteLite.entitlements` | Required, see below |
| `CURRENT_PROJECT_VERSION` | `build.sh` | Set to the git commit count on every build |
| `site/updates/appcast.xml` | Committed | The feed. `generate_appcast` edits it in place |
| `site/updates/*.zip` | Gitignored | Update archives, rebuilt by `./build.sh package` |
| `release-notes/<version>.html` | Committed | Release notes, embedded in the appcast by `./build.sh package` |
| `site/updates/*.html` | Gitignored | Copies of the release notes, named like each zip |

### Why library validation is off

NiteLite is ad-hoc signed and uses the hardened runtime. Under the hardened runtime, macOS only loads frameworks signed by the same team. `Sparkle.framework` keeps Sparkle's own Developer ID signature, and an ad-hoc app has no team. Without `com.apple.security.cs.disable-library-validation`, the app dies at launch with:

```
Library not loaded: @rpath/Sparkle.framework/Versions/B/Sparkle
... mapping process and mapped file (non-platform) have different Team IDs
```

If NiteLite is ever signed with a real Developer ID and the framework is re-signed with it, this entitlement can go.

## Testing an update end to end

This installs an old build, lets Sparkle find the live release, and installs it on quit. It was run on 2026-10-28 and took build 1 to 1.1 (build 54).

1. Build an "old" copy and install it:
   ```bash
   xcodebuild -project NiteLite.xcodeproj -scheme NiteLite -configuration Release \
     -destination "generic/platform=macOS" -derivedDataPath build -quiet build CURRENT_PROJECT_VERSION=1
   rm -rf /Applications/NiteLite.app && ditto build/Build/Products/Release/NiteLite.app /Applications/NiteLite.app
   ```
2. Make Sparkle check right away and install silently:
   ```bash
   defaults write com.shaunandrews.nitelite SUHasLaunchedBefore -bool true
   defaults write com.shaunandrews.nitelite SULastCheckTime -date "2020-01-01 00:00:00 +0000"
   defaults write com.shaunandrews.nitelite SUAutomaticallyUpdate -bool true
   ```
3. Launch it, wait ~20 seconds, then quit it properly so Sparkle installs:
   ```bash
   open /Applications/NiteLite.app
   osascript -e 'tell application id "com.shaunandrews.nitelite" to quit'
   ```
4. Check the build number went up, then clean up:
   ```bash
   defaults read /Applications/NiteLite.app/Contents/Info CFBundleVersion
   defaults delete com.shaunandrews.nitelite SUAutomaticallyUpdate
   ```

Or test by hand: install the old build, right-click the menubar icon, and choose **Check for Updates…**.

**Verify a live zip against its signature:**
```bash
curl -s https://nitelite.space.fast/updates/NiteLite-1.1-54.zip -o /tmp/u.zip
build/SourcePackages/artifacts/sparkle/Sparkle/bin/sign_update --account nitelite --verify /tmp/u.zip "<edSignature from appcast.xml>"
```

## Gotchas

- **1.0 can't update.** Copies of 1.0 predate Sparkle, so those users have to download 1.1+ from the site once.
- **Never republish a zip under the same name with different bytes.** The appcast signature belongs to the exact file. If a cache serves the old bytes, the update fails verification. Ship fixes as a new commit, which gives a new build number and a new file name.
- **Snapshot publishes replace the whole site.** Zips that aren't in `site/updates/` locally (for example in a fresh checkout) disappear from the site. That's fine, since only the newest version matters, but run `./build.sh package` before every publish so the zip the appcast points at exists.
- **No delta updates.** `--maximum-deltas 0` keeps `site/updates/` to full zips only. They're ~1.4 MB.
