# Release notes

One file per version, named after `MARKETING_VERSION`: `1.2.html`. Write a plain HTML fragment (no `<html>` or `<body>`), usually a short `<ul>`.

`./build.sh package` refuses to package a version without its notes. It copies the file next to the update zip, and `generate_appcast` embeds it in `site/updates/appcast.xml`. From there Sparkle shows it in the update window, and the site's "What's new" dialog lists every release from the same feed.
