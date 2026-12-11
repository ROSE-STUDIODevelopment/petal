# Petal for Pterodactyl

Petal is a visual theme and interface enhancement suite for Pterodactyl Panel. The release includes the Petal admin editor, six theme presets, dashboard organization tools, server views, account appearance preferences, and console and file-management improvements.

## What is included

- **Six visual presets:** Sakura Bloom, Midnight Orchid, Matcha Moss, Frost Lotus, Solar Flare, and Cyber Petal.
- **Theme Studio:** preview presets, customize four color tokens, corner radius, glass blur, navigation layout, login layout, and panel title.
- **Existing Petal editor:** branding, announcements, styling, navigation links, layouts, dashboard widgets, component choices, colors, SEO, social links, mail, and advanced settings.
- **Client dashboard:** selectable server card styles, persisted ordering, folders, filtering, bulk selection, and server actions.
- **Client tools:** command palette with Ctrl+K/Cmd+K, activity history, compact and privacy modes, panel sounds, reduced animation setting, and light/dark appearance controls.
- **Server tools:** console and resource graphs, power controls, SFTP details, file operations, databases, backups, schedules, startup variables, and subuser management.
- **Operations:** local installation, safe update snapshots, diagnostics, theme switching, JSON export/import, and reset with a snapshot.

## Development

Petal is maintained as a panel overlay, so this repository does not include a standalone Artisan app or frontend package manifest. See [CONTRIBUTING.md](CONTRIBUTING.md) for the repository map, local checks, panel integration commands, and contribution checklist.

## Install

For the interactive Arix-style manager on a server with Git and PHP installed, run:

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/Axolqt/petal/main/petal.sh)
```

The manager checks `/var/www/pterodactyl` first, or prompts for the panel path. Specify another checkout with `--path=/path/to/pterodactyl`. It shows the local and GitHub commit versions and opens the interactive menu. Use `--install`, `--update`, `--uninstall`, `--repair`, or `--doctor` to select a non-interactive action; `--force` skips confirmation and `--branch=BRANCH` selects an update branch. The compatibility bootstrapper `install.sh` starts the same manager in install mode.

Before installing, Petal stores a timestamped backup of every panel file it may replace, plus the frontend manifests and compiled assets, under `storage/app/petal/backups/`. It does not back up or overwrite `.env` or user storage data. The installer installs missing frontend packages, applies migrations, builds production assets, refreshes caches, exits maintenance mode, and repairs storage/cache/asset permissions. Run a database backup as well; uninstall deliberately leaves database tables and server data untouched.

After installation, sign in as a panel administrator, open `/admin/petal/theme`, choose a preset, and save. Existing editor sections are available in the Petal navigation. Client appearance controls are under Account settings.

## Upgrade and backup

```bash
php artisan petal:export storage/app/petal-backup.json
php artisan petal:update
```

`petal:update` fetches the selected branch from GitHub (default `main`), backs up Petal settings and every file it will replace under `storage/app/petal/backups/`, installs dependencies, migrates, rebuilds assets, refreshes caches, restarts queue workers, exits maintenance mode, and repairs permissions. On migration or build failure it restores the prior files and saved Petal settings. Use `--branch=BRANCH` to select another branch. Review and retain backups outside the panel host according to your backup policy.

### Interactive manager

Run `php artisan petal` in a terminal to open the color-coded menu. It offers install, update, uninstall/restore, repair, diagnostics, and preset switching. For scripted use, the equivalent actions are `php artisan petal --install`, `--update`, `--uninstall`, `--repair`, and `--doctor`. Uninstall restores the recorded stock backup; if no backup exists, it only downloads an official Pterodactyl archive when the exact panel version can be detected. It never guesses a release and never changes the database.

## Artisan command reference

| Command | Behavior |
| --- | --- |
| `petal:install` | Validate prerequisites, install missing frontend packages, migrate, build assets, refresh caches, exit maintenance mode, and repair permissions. Supports `--dry-run`, `--skip-build`, and `--force`. |
| `petal:update` | Fetch a selected Git branch, snapshot and update Petal files/settings, install dependencies, migrate, rebuild assets, refresh caches, restart queues, and roll back changed files/settings after a failure. Supports `--branch` and `--force`. |
| `petal` | Open the interactive Petal manager, or select an action with `--install`, `--update`, `--uninstall`, `--repair`, or `--doctor`. Supports `--force`, `--branch`, and `--preset`. |
| `petal:theme --preset=sakura-bloom` | Persist and activate one of the six presets. Omitting `--preset` prompts interactively. |
| `petal:doctor` | Report PHP, runtime tooling, file permissions, database table, asset, and old-brand identifier checks. |
| `petal:export [path]` | Export Petal configuration and database settings as JSON. Defaults to `petal-export.json`. |
| `petal:import path.json --force` | Validate an export and transactionally replace saved Petal settings. Without `--force`, asks before replacement. |
| `petal:reset --force` | Save a pre-reset export, clear database overrides, and restore the Sakura Bloom preset. |

Use `php artisan list petal` to see commands registered by the target panel version. Do not run these commands against a production panel before reviewing the backup and the command plan.

## Configuration

`config/petalTheme.php` is the canonical theme configuration. The installed release includes the same file under `petal/v1.0.0/config/` so it can be copied into a panel installation.

- `brand`: panel label, dark/light logo, favicon, and copyright.
- `preset`: default preset ID; `PETAL_PRESET` can override it.
- `presets`: six named `primary`, `surface`, `glass`, and `accent` color tokens.
- `colors`: optional environment color overrides (`PETAL_PRIMARY`, `PETAL_SURFACE`, `PETAL_GLASS`, `PETAL_ACCENT`).
- `appearance`: corner radius, glass blur, background image/video, custom styling slots, and default login layout.
- `layout`: sidebar style, navigation link list, and footer columns.
- `announcements`: enabled state, banner type/content, dismiss behavior, and schedule fields.
- `maintenance`: message, schedule, and bypass permissions.
- `widgets`: Discord server, node status, billing CTA, and knowledgebase link configuration.

The admin Theme Studio stores live theme choices in the `petal_settings` table. The user-editable settings are validated by `PetalSettingsRequest`; custom CSS and JavaScript should only be supplied by trusted administrators and must follow your panel's content security policy.

## Troubleshooting

- Run `php artisan petal:doctor` to see failed prerequisite checks.
- Run `php artisan optimize:clear` after changing configuration manually.
- If asset compilation fails, inspect the panel's Yarn/Node versions and run its documented production build command directly.
- If the admin editor returns an error, confirm `petal/v1.0.0/database/migrations/2026_12_11_000001_create_petal_settings_table.php` ran and the panel database is reachable.
- Keep a verified database and filesystem backup before updating or resetting Petal.
