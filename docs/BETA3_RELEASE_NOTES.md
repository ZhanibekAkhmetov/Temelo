# Temelo Beta 3

Version 0.3.0. The third Android beta of Temelo, and the first that isn't
only on your phone: a timetable can now be shared as a link, and the same app
runs in a browser at **https://temelo.zhanik.workers.dev**.

Temelo is a local-first timetable app for school and university students.
You describe your academic day once, and after that adding a class takes
three steps: tap an empty slot, type a name, save. Your timetables stay on
your device, and the app works with no account and no internet connection.

## What's new

### Share a timetable as a link

- Open your timetable, then **Share / Export → Share link**. Temelo makes a
  link you can copy, or send in any chat with **Share link**.
- Whoever opens the link sees a preview of the timetable and can import a
  copy. Their copy is theirs: nothing you change later reaches it, and
  nothing they change reaches you.
- A link works for two weeks. It shares that one timetable as it was when you
  made the link, and nothing else.
- Tap a link on an Android phone with Temelo installed and it opens straight
  in Temelo. Without Temelo, it opens in the browser, which works too.
- A link someone sent you can also be pasted: **Import → Open share link**.
- Share links need an internet connection. Everything else in Temelo still
  works offline. If nobody has used links for a while, the first one can take
  up to a minute while the server wakes up.

### Temelo in a browser

- The same app, with the same timetable model, runs at
  **https://temelo.zhanik.workers.dev** on a computer, a tablet or an
  iPhone.
- On a computer it has a desktop layout: the menu as a sidebar, and dialogs
  over the week.
- On an iPhone, open it in Safari and choose **Share → Add to Home Screen**.
  It then opens full screen with its own icon, like an app.
- The browser keeps its own timetables, on that device. Move one between the
  browser and your phone with a share link or a `.temelo` file.
- Reminders are phone-only.

### One menu for everything

- The **≡** button on the week opens the menu. It has a month to jump to any
  date, your timetable and all timetables, the days shown, the layout,
  appearance, language, the default reminder, and About.
- The separate Settings screen is gone; every setting is in the menu.
- **Delete all data** is now in **About**.

### Smaller improvements

- Setting up a new timetable is redesigned: a welcome on first launch, clear
  steps, and the days shown as tappable chips.
- Long class names break with a hyphen ("Mathemat-ics") instead of in the
  middle of a word.
- Long Russian labels in the menu's choices fit instead of being cut off.

## Updating from Beta 2

Install Beta 3 over Beta 2 and your timetables are kept. It's the same app,
signed with the same key, so Android updates it in place. Don't uninstall
Beta 2 first, because uninstalling deletes your data.

Nothing about your data changes: Beta 3 uses the same local database and the
same `.temelo` file format as Beta 2, so files move freely between the two.

Make a `.temelo` backup before you update anyway. It's a good habit with any
beta.

## Beta limitations

- **The Android app is an APK, not on Google Play.** Android asks you to
  allow installation from your browser or files app.
- **No iPhone app.** On an iPhone, use the web version.
- **No accounts and no cloud sync.** Your timetables exist only on the device
  or in the browser where you made them. A share link is a copy, not a sync.
- **Share links run on free hosting.** They can be slow to wake and may be
  limited if too many links are made in a short time.
- **Calendar export is one-way.** An exported `.ics` file doesn't update when
  the timetable changes. Export again to refresh it.
- **Uninstalling removes everything.** Export first.

## Installing

1. Download `Temelo-Beta-3.apk` from this release.
2. Open it. If Android asks, allow installs from the app you downloaded it
   with, then continue.
3. If Beta 2 is installed, Beta 3 updates it and keeps your timetables.

## Feedback

Issues and suggestions: https://github.com/ZhanibekAkhmetov/Temelo/issues
