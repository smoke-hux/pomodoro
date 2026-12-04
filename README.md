# Pomodoro

A local-first focus timer for Ubuntu, built with Tauri, Rust, React and TypeScript. Plan your tasks, work in focused intervals, take regular breaks, and review the day's sessions and interruptions. Desktop sounds and notifications announce interval changes; an available system tray keeps the timer running with the window hidden.

It is a standalone desktop app. There is no account, no cloud, no sync and no network access at all. Active data lives in one JSON file in your home directory, with local recovery copies for imports and storage upgrades; you can also export it yourself.

[Install](#install-on-ubuntu) · [Ubuntu compatibility](#ubuntu-compatibility) · [Develop](#develop) · [Testing](docs/testing.md) · [Architecture](docs/architecture.md) · [Releasing](#releasing)

## What it does

**The workspace.** The timer takes the main area, with Tasks and Inbox in a separate panel and an expandable daily ledger below. The Inbox groups captured interruptions and desktop notifications. Task titles wrap, and the panels keep their drafts when you switch tabs. On narrow screens the workspace becomes a single scrolling column. Dark mode uses charcoal surfaces and clear phase accents; Light and System remain available.

**The timer.** A 25-minute focus, a 5-minute short break and a 15-minute long break after four rounds, all adjustable. Breaks can start by themselves when a focus ends, and the next focus can start by itself when a break ends. The backend uses an absolute deadline to reconcile the interval after minimising, screen locking or suspend. The visible countdown stops scheduling updates while hidden and catches up when the window returns. Ten timer faces — digits, ring, arc, analog, orbit, bar, blocks, pips, vessel and words — are under Settings → Appearance.

**Tasks.** Each task carries an estimate of how many focus sessions it needs and a count of how many it has had; a focus session credits the task it was started for. Tasks can be edited and deleted from their ⋯ menu, ticked off, reopened, and are grouped into _Completed today_ and _Completed earlier_. Estimating more than four sessions gets a gentle suggestion to split the work. A focus interval cannot start without a task selected, so every session is attributed to something.

**Interruptions.** Ctrl+I opens a one-line capture for whatever just came up — an email to send, a thought, a knock at the door — without touching the timer. Each note is tagged _internal_ or _external_ and lands in the interruption inbox for after the interval, where it can be marked handled, turned into a task, or deleted.

**Desktop notification capture.** Optionally, Pomodoro watches the desktop notification service and files a copy of what other applications send, so that a message which arrived mid-focus can be read afterwards instead of during. Off by default; see [Desktop notification capture](#desktop-notification-capture).

**Silence during focus.** Optionally, Pomodoro switches GNOME's own Do Not Disturb on for the length of each focus interval and back off at the end.

**The day's ledger.** Under the timer: how many sessions are planned across today's tasks against a full-day capacity, how many focus sessions are complete and how many minutes that is, how many interruptions were captured, and every session of the day with its outcome. It rolls over at midnight even when the window has been open since yesterday, and the toolbar shows the same totals at a glance.

**Sound and notifications.** When an interval runs out, Pomodoro plays your sound theme's "alarm clock elapsed" sound and shows a notification; when you tick a task off, it plays the theme's short "complete" chime and shows a notification naming the task. Both work with the window closed to the tray. See [Sound and notifications](#sound-and-notifications).

**The tray.** On a desktop with an active AppIndicator tray host, closing the window hides it; the tray menu shows it again, starts, pauses or resumes the timer — the item says which — skips the current interval, or quits. If the tray is unavailable, closing exits safely, pauses the timer and restores desktop banners. Only one copy of Pomodoro runs at a time; launching it again shows the existing window.

**Desktop appearance.** Neutral Ubuntu/GNOME surfaces follow the desktop's light or dark appearance and accent color, or stay on the theme you pick from the toolbar button or Settings → Appearance. Keyboard navigation throughout, with desktop high-contrast and reduced-motion preferences respected.

## A day with it

1. Add today's tasks with an estimate each; the ledger shows how the plan compares with a full day.
2. Select a task and start a focus.
3. When something comes up, press Ctrl+I, note it, and go back to work. If desktop notification capture is on, whatever other apps sent is waiting in the inbox too.
4. When the focus ends you hear it and see it; take the break.
5. During the break, go through the interruption inbox: handle, turn into a task, or delete.
6. After four focus sessions, take the long break.
7. At the end of the day, the ledger is the record of what was planned, what was done and what got in the way.

### Keyboard

| Key                      | Does                                                                           |
| ------------------------ | ------------------------------------------------------------------------------ |
| Space                    | Start, pause or resume the timer                                               |
| Ctrl+I                   | Capture an interruption                                                        |
| Ctrl+N                   | Add a task                                                                     |
| Ctrl+1 / Ctrl+2 / Ctrl+3 | Choose focus, short break or long break (while idle)                           |
| Ctrl+S                   | Skip the current interval (asks once before discarding a focus)                |
| Ctrl+,                   | Open Settings                                                                  |
| Escape                   | Close whatever is innermost: an open menu, then a dialog, then the task drawer |

Space belongs to whatever control has focus: tabbing to a button and pressing Space presses that button, not the timer. While a dialog is open, everything behind it is inert.

### Tasks in detail

The ⋯ menu on a task has **Edit** — title and estimate — and **Delete**. Several tasks can be open for editing at once, and a change the app refuses (an empty title, say) leaves the form open with what you typed. Ticking a task moves it under **Completed today**; tasks finished on an earlier day sit under **Completed earlier**. Either can be reopened, or deleted with the bin icon, which asks once first. Deleting a task removes its session count; the sessions already recorded in the ledger stay.

### Intervals in detail

Skipping a focus throws its elapsed time away, so the Skip button asks once first; skipping a break is a single click. Reset asks before restarting an active interval and explains that the ledger will record it as abandoned. Choose **Keep session** or press Escape to cancel. A running focus locks task selection, so a session cannot change owner halfway through.

Quitting from the tray pauses a running interval rather than letting it run out while the app is closed: the next launch shows it paused with the time it had left, and no session is recorded for time you were not there for. An interval that ran out while Pomodoro was not running at all — after a crash, say — is settled quietly at the next launch: the session is recorded as ending at its deadline, with no sound and no notification, and the next interval is left for you to start.

### Sound and notifications

Both can be switched off separately under Settings → Alerts. **Test sound** there plays the interval sound so you can hear it before relying on it, and tells you if nothing on the machine could play it.

The sound is played by Pomodoro itself rather than attached to the notification, for two reasons: it has to work with the window closed to the tray, and GNOME's Do Not Disturb — which Pomodoro can switch on for you during focus — silences a notification's own sound along with its banner. It comes from your sound theme, through `canberra-gtk-play` (part of every standard Ubuntu desktop), which follows the theme's inheritance the way the desktop does; failing that, the theme's file is played with `pw-play`, `gst-play-1.0` or `paplay`. If none of those is available the interval still ends and the notification still shows; there is just no sound. The `.deb` recommends, rather than requires, a player and the `freedesktop` sound theme.

An interval's alarm is never lost to a lesser sound: if it falls due while a task's chime is still playing, it plays next. Pomodoro's Sound setting is the only switch; it is not silenced by turning off the desktop's general "event sounds". Skipping or resetting an interval is not finishing one, so those are silent.

### Theme

The button beside the settings gear steps through **System**, **Light** and **Dark** and saves at once. On System, Pomodoro follows the desktop's appearance setting — GNOME's Dark style switch — and repaints while it is open, without a restart. Explicit Light and Dark choices take precedence over the desktop's color scheme. The remembered appearance is applied before the first paint and refreshed from the desktop after startup.

The desktop accent color carries through to focus controls and keyboard focus rings, with its brightness adjusted for readable contrast in each theme. High contrast and reduced motion also follow desktop preferences. These integrations read appearance settings without changing them; when native preferences are unavailable, the interface falls back to WebView/browser media preferences and its default Ubuntu accent.

## Desktop notification capture

Pomodoro can watch the desktop notification service and file a copy of what other applications send, so it can be read after a focus interval instead of during one. It is **off by default** and does nothing until you turn it on in Settings → Notification capture.

What it does and does not do:

- It **files a copy**. Filing is passive: Pomodoro observes the notification after the desktop has already accepted it.
- It **does not hide the banner**. Watching a notification cannot stop it. Banners still appear and sounds still play.
- **Silence banners during focus** is the setting that actually quiets the desktop. It switches GNOME's own Do Not Disturb on for the length of each focus interval and switches it back at the end. It is a separate, off-by-default toggle because it changes a setting that belongs to the desktop rather than to Pomodoro. Banners you had already turned off yourself are left alone, quitting from the tray puts the setting back, and if Pomodoro is killed mid-interval the next launch repairs it.

You choose what is worth keeping: a minimum urgency, whether to capture only during focus, a list of muted apps, and a list of priority apps that bypass the urgency and focus-only rules. Muted apps are always excluded, even if they also appear in the priority list. Pomodoro never captures its own notifications. A notification a sender updates in place — a download counting up, a call still ringing — stays one row in the inbox rather than one per update. The inbox keeps the newest 200 notifications.

The inbox shows each captured notification with its app, urgency, time and whether it arrived during focus. Each can be marked triaged (or moved back to pending), turned into a task, or deleted. Deleting removes the copy from the active data file; a task already made from it stays. Previously created backups and exports may still contain the text; use Settings → Backup and transfer → Open data folder to manage recovery copies.

Captured summaries and bodies routinely contain message text and one-time codes. They are written only to the local data file below, which Pomodoro keeps owner-only (`0600`, in a `0700` directory). They are never logged and never leave the machine. Settings → Data has an explicit, confirmed action for deleting every captured copy.

Capture needs a session bus that will hand out a monitor connection, which is the case on a standard Ubuntu GNOME desktop. If it cannot start, Settings and the inbox say so rather than showing an empty list as though nothing had arrived.

## Settings

The section index keeps Timer, Alerts, Capture, Appearance, Data and Keyboard within reach. Selecting a section scrolls to it and moves keyboard focus there; edits remain in place. Save and Cancel stay visible while the settings content scrolls.

| Section              | What is there                                                                    |
| -------------------- | -------------------------------------------------------------------------------- |
| Timing               | Focus, short break and long break lengths; rounds before a long break            |
| Flow                 | Start breaks automatically; start the next focus automatically                   |
| Alerts               | Desktop notifications; sound; Test sound                                         |
| Notification capture | The capture switch and its filters; silence banners during focus                 |
| Appearance           | Theme; timer face                                                                |
| Backup and transfer  | Export JSON; import with a preview; export sessions as CSV; open the data folder |
| Data                 | Clear session history; delete captured notifications — each asks first           |
| Keyboard             | The shortcuts above                                                              |

Edits belong to you until you press Save: a state change arriving from the timer mid-edit does not overwrite what you were typing, a save the app refuses leaves the dialog open with your edits, and Cancel discards them.

## Ubuntu compatibility

| Ubuntu release | Project coverage                                                                              |
| -------------- | --------------------------------------------------------------------------------------------- |
| 26.04 LTS      | Current desktop target; backend, headless desktop smoke and release package installation jobs |
| 24.04 LTS      | Backend, headless desktop smoke and release package installation jobs                         |
| 22.04 LTS      | Release build baseline inside an Ubuntu 22.04 container; manual desktop regression checks     |

Release packages target x86_64. Building on a newer Ubuntu release gives that local binary the newer system's library requirements; use the release workflow when retaining the 22.04 baseline matters.

On Ubuntu 26.04's GNOME 50 desktop, GTK and WebKit select the Wayland backend automatically. GNOME needs an AppIndicator extension for tray icons. If no active tray host can be confirmed, or the optional `gdbus` tool is missing, closing exits through the normal save and desktop-banner cleanup path.

The automated desktop tests use Xvfb. Native Wayland, fractional scaling, screen locking, suspend/resume, Orca and tray-extension behavior still require the [manual desktop checks](docs/testing.md#checks-requiring-a-real-desktop). Keep backend selection automatic for ordinary desktop use; the X11 override is specific to headless smoke testing.

## Install on Ubuntu

### With apt

Pomodoro is served from its own apt repository, so it installs and updates like anything else on the system. Add the repository once:

    sudo install -d -m 0755 /etc/apt/keyrings
    curl -fsSL https://smoke-hux.github.io/pomodoro/pomodoro.gpg \
        | sudo tee /etc/apt/keyrings/pomodoro.gpg > /dev/null
    sudo chmod a+r /etc/apt/keyrings/pomodoro.gpg
    echo "deb [signed-by=/etc/apt/keyrings/pomodoro.gpg] https://smoke-hux.github.io/pomodoro stable main" \
        | sudo tee /etc/apt/sources.list.d/pomodoro.list > /dev/null
    sudo apt update

Then:

    sudo apt install pomodoro

The key is made readable on purpose: apt verifies signatures as its own unprivileged user, and `sudo tee` would otherwise create the file under whatever umask you happen to have.

From then on `sudo apt upgrade` brings new versions with the rest of the system. The key is restricted to this one repository by `signed-by`, so it can never sign anything else on the machine. To remove Pomodoro and the repository:

    sudo apt remove pomodoro
    sudo rm /etc/apt/sources.list.d/pomodoro.list /etc/apt/keyrings/pomodoro.gpg

This is a third-party repository, not part of Ubuntu itself: `apt install pomodoro` works only after adding the repository above. The name is free — Ubuntu ships the unrelated `gnome-shell-pomodoro`, and nothing else in the archive is called `pomodoro`.

### From a single package

A release also attaches the `.deb` on its own, for a machine that should not carry a new apt source. It does not update itself:

    sudo apt install ./pomodoro_0.1.0_amd64.deb

Or, without administrator rights, extract it for your user alone. The native runtime libraries must already be installed; extraction does not resolve package dependencies. The package's files go under your home directory, and the launcher entry points at them:

    dpkg-deb -x pomodoro_0.1.0_amd64.deb /tmp/pomodoro-pkg
    install -Dm755 /tmp/pomodoro-pkg/usr/bin/pomodoro ~/.local/bin/pomodoro
    mkdir -p ~/.local/share/applications
    cp -r /tmp/pomodoro-pkg/usr/share/icons ~/.local/share/
    sed "s|^Exec=pomodoro$|Exec=$HOME/.local/bin/pomodoro|" \
        /tmp/pomodoro-pkg/usr/share/applications/Pomodoro.desktop \
        > ~/.local/share/applications/Pomodoro.desktop
    update-desktop-database ~/.local/share/applications
    rm -r /tmp/pomodoro-pkg

To remove a per-user install, delete those files. Do not keep both kinds of install at once.

Open Pomodoro from the application launcher. With an active tray host, closing the window hides it so an active timer can continue; choose Quit from the tray menu to exit completely. Without a tray host, closing exits and saves the timer as paused, so the app cannot become inaccessible in the background.

## Local data

Application data is stored beneath the standard Linux user data directory, normally:

    ~/.local/share/app.pomodoro.timer/pomodoro.json

The file holds captured notification text, so Pomodoro restricts it to its owner (`0600`) inside an owner-only directory (`0700`) on every save. A store written by an earlier build is tightened the next time the app saves. Session history is kept to the most recent 5,000 records.

If the file cannot be read at launch — truncated by a full disk, or edited by hand into something that will not parse — Pomodoro starts fresh and says so in the window. It does not save over the old file: it is kept beside `pomodoro.json` as `pomodoro.unreadable-<timestamp>.json`, owner-only like the store itself, so it can be repaired or mined by hand. If it cannot be moved aside either — a data folder that has become read-only, say — Pomodoro leaves it exactly where it is and saves nothing for that session, and the notice says so.

Removing the application does not remove this data file.

### Backups, export and import

Settings → Backup and transfer has four actions:

- **Export data** saves all tasks, settings, interruptions, captured notifications and retained session history to a JSON file chosen in a native file dialog. A running timer is saved as paused in the export. The current timer keeps running.
- **Export CSV** saves every retained session record, not just the recent history shown in the window. Dates use UTC; task text is quoted and formula-like values are escaped for spreadsheet use.
- **Choose import** reads and validates a JSON file, then shows its name and record counts. Nothing is replaced until you tick the confirmation and choose **Import and replace**. Reset a running or paused interval before importing. A running timer in the chosen file is paused with the time left at preview; waiting to confirm adds no time. Notification capture and desktop Do Not Disturb are switched off until you enable them on this machine. Settings stays open while a transfer is in progress and closes after a successful import, which replaces saved settings.
- **Open data folder** opens the folder containing `pomodoro.json` and its `backups/` subfolder.

Before import, a storage-format upgrade or clearing session history, Pomodoro saves a recovery copy. It keeps five copies in `backups/`, with the same owner-only permissions as the main store. Import refuses to replace data if the recovery copy or replacement cannot be written. These backups live on the same disk: export a copy to another location for protection against disk loss.

Exports and backups can contain message text and one-time codes. Deleting a notification or clearing the notification inbox changes the active store only; it does not erase older backups, exports or tasks created from those messages. Remove unneeded copies through your file manager. Pomodoro does not create an additional backup when deleting captured notifications.

JSON imports are limited to 32 MiB, 5,000 sessions and 200 captured notifications. Invalid files, duplicate or empty record IDs, unsupported settings and newer schema versions are rejected before replacement. An export that would exceed the import size limit is refused; CSV remains available for session history.

### Storage versions

The current disk format is `schemaVersion: 1`. Existing unversioned stores load as version 0 and migrate on their next successful save, with their original bytes backed up first. If that backup fails, the original stays unchanged and current changes remain unsaved. Pomodoro reports the failure and retries; restore write access to the data folder and its `backups/` folder so it can save. A newer schema encountered by an older application stays at its original path and is protected from writes; use a newer build to open it. Corrupt files still use the recovery behavior described above.

### Upgrading from the Kipindi build

This app was previously named Kipindi and used the bundle identifier `app.kipindi.timer`, which put its data at a different path. If you ran that build, carry your tasks, settings, and session history across once:

    mkdir -p ~/.local/share/app.pomodoro.timer
    cp ~/.local/share/app.kipindi.timer/kipindi.json \
       ~/.local/share/app.pomodoro.timer/pomodoro.json

The old directory is left in place. Remove it once the new build has started cleanly and your history looks right.

## Develop

Pomodoro is a [Tauri 2](https://tauri.app) application: a Rust backend (`src-tauri/`) that owns the timer, the store, the tray, notification capture and sound, and a React front end (`src/`) that draws it. The window counts the timer down locally from a deadline the backend gives it; the backend only speaks when something other than the clock changes.

Use the shared prerequisite script on Ubuntu 22.04, 24.04 or 26.04. It prints the package commands by default; installation is explicit:

    bash scripts/setup-linux.sh --print
    bash scripts/setup-linux.sh --install

The script installs the GTK 3, WebKitGTK 4.1, AppIndicator and build prerequisites used by CI. Ubuntu's Universe and normal updates/security repositories must be enabled. Install Node.js and Rust separately.

For desktop smoke testing, use `bash scripts/setup-linux.sh --install --desktop`; this adds Xvfb and D-Bus tools, plus `webkitgtk-webdriver` on Ubuntu 26.04 or `webkit2gtk-driver` on older LTS releases. See [Testing](docs/testing.md) for the driver, build and isolated-run commands.

Use Node.js 22.14 or newer (`.nvmrc` selects Node 22) and stable Rust. From the repository root, install the locked project dependencies and run the checks:

    npm ci
    npm run check
    cargo fmt --manifest-path src-tauri/Cargo.toml --all --check
    cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
    cargo test --locked --manifest-path src-tauri/Cargo.toml

`npm run check` runs linting, formatting, dependency-license checks, the TypeScript/production build and frontend tests. Build the frontend before running the Rust checks: Tauri's build script needs `dist/`. Use `npm run format` and `cargo fmt --manifest-path src-tauri/Cargo.toml` to apply formatting. Use `npm run test:watch` while working on frontend tests. CI also runs a real desktop smoke test in an isolated XDG directory and D-Bus session; see [Testing](docs/testing.md) for the required drivers and commands.

See [Contributing](CONTRIBUTING.md) for supported environments and review expectations, [Security](SECURITY.md) for private vulnerability reporting, and [Architecture](docs/architecture.md) for module responsibilities. Weekly dependency updates, advisory/license checks and CodeQL workflows are included; GitHub code-scanning results require the repository feature to be enabled.

The normal test suites use fixtures and do not play sounds, send real notifications or change desktop settings. Live desktop checks are marked `#[ignore]` and skipped by CI. They need a real GNOME session with a session bus, a notification daemon, `notify-send` and `gsettings`; they send real notifications and temporarily change the banner setting. Run them only in a dedicated Ubuntu desktop test session:

    cargo test --manifest-path src-tauri/Cargo.toml -- --ignored --nocapture --test-threads=1

They cover capture against the live bus, a notification arriving mid-focus being filed without disturbing the timer, Pomodoro's own alerts staying out of the inbox, banners being silenced and restored, and carrying a real `app.kipindi.timer` store across. The migration check reads an existing legacy store and writes its result to a temporary directory. These checks do not write to your live Pomodoro data; the banner check restores its original setting after the test.

Run the desktop app in development:

    npm run tauri dev

Run `npm run dev` and open `http://127.0.0.1:1420` in a browser to see the interface with sample data and no backend. The theme button works there; native commands and saving require the desktop app.

`public/theme-init.js` is the one script outside the bundle. It applies the remembered theme before the first paint, and it is a file rather than an inline script because the content security policy only allows the app's own scripts.

Build a Debian package:

    npm run tauri build -- --bundles deb

## Releasing

A release is a tag. Pushing `v0.1.1` starts the [release workflow](.github/workflows/release.yml):

1. Build the Debian package in an Ubuntu 22.04 container on an Ubuntu 26.04 runner, preserving the older library baseline.
2. Install the generated package on Ubuntu 24.04 and 26.04 and check for missing shared libraries.
3. Attach the package to a GitHub release only after those checks pass.
4. Rebuild and publish the signed apt repository, retaining packages from previous releases.

The workflow refuses to build unless the tag agrees with the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`.

    # set the same version in package.json, src-tauri/tauri.conf.json
    # and src-tauri/Cargo.toml first
    git tag v0.1.1
    git push origin v0.1.1

Re-running a tag's workflow is safe: it replaces the packages on the release that already exists rather than failing, so a publish that broke on its last step can be retried from the Actions tab.

The repository itself is built by `scripts/build-apt-repo.sh`, which takes an output directory and any number of `.deb` files, arranges them into a pool, writes the indexes, signs them, and exports the public key beside them. It runs anywhere apt does, so a repository can be built and tested locally before any of it is published:

    APT_SIGNING_KEY_ID=<key> scripts/build-apt-repo.sh /tmp/repo path/to/pomodoro_0.1.1_amd64.deb

Point apt at the result with a `file://` source to confirm it resolves before pushing a tag.

### Setting it up once

The published repository is a static site on GitHub Pages, signed by a GPG key that belongs to the project and nothing else.

1. Create the signing key, non-expiring and used for this repository alone: `gpg --quick-generate-key "Pomodoro packages <you@example.com>" ed25519 sign never`.
2. Keep the secret key somewhere safe outside the repository. Losing it means every user has to install a new key by hand.
3. Under Settings → Pages, set the source to GitHub Actions. This creates the `github-pages` environment.
4. Under Settings → Environments → github-pages, add `v*` to the deployment branch and tag rules. GitHub creates that environment restricted to the default branch, and a release is a tag, so without this every tagged release builds and publishes a release and then fails on its very last step.
5. In the same environment, add two environment secrets: `APT_SIGNING_KEY`, the armoured secret key from `gpg --armor --export-secret-keys <key>`, and `APT_SIGNING_PASSPHRASE`, its passphrase. Environment secrets, not repository secrets: the environment's rules then decide which runs may read them, so only a `v*` tag can sign. A repository secret can be read by a workflow on any branch that anyone with write access pushes.

Run the workflow by hand from the Actions tab to publish the repository without cutting a release; it rebuilds from the releases that already exist.
