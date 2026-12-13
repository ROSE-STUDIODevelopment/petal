# Petal — Theme and Addon Pack for Pterodactyl

Petal is a visual theme and addon pack for Pterodactyl Panel. It includes a Petal-branded client experience, an admin Theme Studio, appearance presets, Minecraft server tools, and Artisan commands for installation and maintenance.

> **Before installing:** this repository is a theme overlay, not a complete Pterodactyl Panel installation. You need an existing, working panel checkout. Back up the panel and database before installing or updating, and review the [license](LICENSE) before using Petal.

## Contents

- [Highlights](#highlights)
- [Minecraft tools](#minecraft-tools)
- [Release layout](#release-layout)
- [Requirements](#requirements)
- [Install Petal](#install-petal)
- [Update Petal](#update-petal)
- [Interactive manager](#interactive-manager)
- [Artisan command reference](#artisan-command-reference)
- [Theme presets](#theme-presets)
- [Configuration and persistence](#configuration-and-persistence)
- [Client and admin experience](#client-and-admin-experience)
- [Backups, rollback, and uninstall](#backups-rollback-and-uninstall)
- [Developer guide](#developer-guide)
- [Troubleshooting](#troubleshooting)
- [Security and operations](#security-and-operations)
- [License](#license)

## Highlights

| Area | Petal capabilities |
| --- | --- |
| Branding | Petal lotus logo, theme colors, panel title, favicon, metadata and footer configuration |
| Appearance | Fifteen built-in presets, custom presets, live token overrides, background image, login layouts, radius and glass settings |
| Admin | Theme Studio and Petal configuration sections for styling, colors, navigation, announcements, widgets, social links, mail and advanced options |
| Dashboard | Server organization, card/table presentation, filtering, favorites/folders, ordering and quick actions |
| Server pages | Console enhancements, resource views, file tools, databases, backups, schedules, startup variables, subuser tools and Minecraft integrations |
| Operations | Interactive manager, install/update/repair/diagnostics, preset switching, settings export/import and reset |
| Compatibility | Petal frontend resources and Blade layouts run without framework-extension dependencies |

The exact set of controls displayed depends on the target panel version, user permissions, installed dependencies and enabled Petal settings.

## Minecraft tools

The Minecraft tools are server-side integrations. They appear only when enabled by a panel administrator and when the server is allowed by its egg or nest settings.

| Tool | What it does |
| --- | --- |
| **Marketplace** | One page for searching and installing plugins, mods, modpacks, or datapacks. Select the content type from the page's Type filter, search for a project, choose an available release, then install it to the displayed destination. |
| **Minecraft Config Editor** | Edit supported Minecraft server configuration files in the panel. |
| **Minecraft Version Changer** | Browse supported PaperMC and MCJars server software, versions, and builds. |
| **Minecraft Server Icon** | Upload a PNG image; Petal resizes it to the Minecraft server icon dimensions. |
| **Server Splitter** | Create and manage child servers from resources available to the parent server, subject to administrator configuration and panel permissions. |

The Marketplace's project sources and available releases depend on the selected type and provider support. CurseForge-backed features require `CURSEFORGE_API_KEY` in the panel's `.env`. MCJars downloads are restricted to HTTPS JAR URLs on `mcjars.app` and its subdomains. If a Marketplace category, release, or tool is missing, ask the panel administrator to verify its configuration and the server's egg or nest eligibility.

Administrators can enable or disable Petal addons, restrict them by egg or nest, customize supported sidebar labels and icons, and configure which eggs child servers may use. Disabling an addon hides its server UI while preserving its configuration.

## Release layout

The repository is deliberately an overlay rather than a fork of the complete panel:

```text
.
├── app/Console/Commands/   # Petal operations commands
├── config/petalTheme.php   # Canonical theme defaults
├── petal.sh                # Remote bootstrapper and manager launcher
├── install.sh              # Compatibility bootstrapper
├── scripts/dev-check.sh    # Repository checks for contributors
└── petal/v1.0.0/           # Versioned panel release overlay
    ├── app/
    ├── config/
    ├── database/
    ├── resources/
    └── routes/
```

During installation, the versioned release directories are overlaid into the panel root. Panel-specific files outside Petal's managed paths remain in place. The bootstrap process does not overwrite `.env` or existing panel storage data; it writes Petal metadata and backups under `storage/app/petal/`.

## Requirements

### Panel host

- A compatible Pterodactyl Panel checkout with a working `artisan` command.
- PHP 8.2 or newer for the Petal command suite.
- A database connection configured by the panel.
- `curl`, Git and PHP CLI for the remote bootstrap scripts.
- Node.js and Yarn for frontend dependency installation and production builds.
- Write access to the panel paths being updated. The manager also attempts to set ownership for a detected web-server user (`www-data`, `nginx`, `apache`, or `http`).

The panel's own documented PHP, Node.js, Yarn and database requirements continue to apply. Use the versions supported by your installed panel release.

### Repository checkout

The source checkout itself intentionally has no panel `artisan` executable, Composer manifest, `package.json`, or `node_modules`. For linting and repository-level checks, use [the developer checks](#developer-guide). For a real Artisan listing or frontend build, work inside a compatible panel checkout with the Petal overlay applied.

## Install Petal

### Interactive install

On the panel host, use the remote bootstrapper:

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/Axolqt/petal/main/petal.sh)
```

The script:

1. Checks `/var/www/pterodactyl` by default, or accepts an explicit panel path.
2. Clones the selected Petal branch into a temporary directory.
3. Shows the installed Petal commit (when recorded) and the fetched GitHub commit.
4. Saves a timestamped stock-file snapshot before replacing files on a new installation.
5. Stages the Petal manager and release overlay, then opens `php artisan petal`.

When the panel is installed elsewhere, pass its root explicitly:

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/Axolqt/petal/main/petal.sh) \
  --path=/srv/pterodactyl
```

The menu's **Install Petal Theme** action checks PHP, Node/Yarn, writable storage/cache paths, database connectivity and the release source. It backs up managed panel files, installs missing Petal frontend dependencies, runs migrations, builds production assets, refreshes caches, brings the panel out of maintenance mode and repairs permissions.

Run the bootstrapper as a system account that can write the panel files and run the required panel commands. Do not run it against a production panel until you have a separate, restorable database and filesystem backup. The installer does not overwrite `.env` or existing panel storage data, but it changes managed panel files, frontend dependencies, database schema, and compiled assets.

### Non-interactive install

Select an action without opening the menu:

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/Axolqt/petal/main/petal.sh) \
  --path=/var/www/pterodactyl --install --force
```

The compatibility `install.sh` starts the same manager in install mode:

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/Axolqt/petal/main/install.sh) \
  --path=/var/www/pterodactyl --force
```

Alternatively, after the release has been staged in a panel checkout:

```bash
cd /var/www/pterodactyl
php artisan petal:install --dry-run
php artisan petal:install
```

`--dry-run` prints prerequisite checks and the planned work without installing files or changing settings. `--skip-build` skips frontend dependency installation/build when assets are handled by your deployment pipeline. `--force` skips the confirmation prompt.

### After installation

1. Sign in as a panel administrator.
2. Open `/admin/petal/theme`.
3. Select a preset and save the desired branding and appearance settings.
4. Review the Petal admin sections, including addon settings, and enable the tools you want clients to use.
5. For Minecraft Marketplace features backed by CurseForge, add `CURSEFORGE_API_KEY` to the panel `.env` if needed, then clear the config cache with `php artisan config:clear`.
6. Check the browser console and panel logs for errors after the first page load.

## Update Petal

From the interactive menu choose **Update Petal Theme**, or run:

```bash
cd /var/www/pterodactyl
php artisan petal:update
```

The update command accepts:

```bash
php artisan petal:update --branch=main --force
```

It snapshots saved Petal settings, backs up files it will replace, fetches the requested branch from `https://github.com/Axolqt/petal.git`, syncs the release and command files, reconciles Petal's declared frontend packages, runs migrations, builds assets, clears and warms caches, restarts queue workers, exits maintenance mode and repairs permissions.

If dependency installation, migrations or the production build fails, the updater reports the error and restores the pre-update files and saved Petal settings where possible. Update backup material is written under `storage/app/petal/backups/`. Keep an independent database and filesystem backup as well; the Petal snapshot is not a substitute for panel-level backups.

## Interactive manager

Run the command from a terminal in the panel root:

```bash
php artisan petal
```

The menu provides:

| Menu option | What it does |
| --- | --- |
| **Install Petal Theme** | Runs pre-flight checks, snapshots stock files, stages Petal, migrates, builds assets and repairs permissions |
| **Update Petal Theme** | Fetches a Petal branch and runs the backup/update/rebuild flow |
| **Uninstall & Restore Stock Pterodactyl** | Restores a recorded stock snapshot, or attempts an exact-version official panel release restore |
| **Repair / Rebuild Assets & Permissions** | Re-stages local Petal files when available, reconciles dependencies, rebuilds and checks health |
| **Theme Preset & Diagnostics** | Runs health diagnostics and offers preset switching |
| **Exit** | Closes the manager without changes |

For automation, the same manager actions are available as flags:

```bash
php artisan petal --install --force
php artisan petal --update --branch=main --force
php artisan petal --repair --force
php artisan petal --doctor
php artisan petal --preset=midnight-orchid
```

Uninstall requires confirmation unless `--force` is provided. Review [Backups, rollback, and uninstall](#backups-rollback-and-uninstall) before using it.

## Artisan command reference

| Command | Purpose and options |
| --- | --- |
| `php artisan petal` | Interactive menu; supports `--install`, `--update`, `--uninstall`, `--repair`, `--doctor`, `--preset=ID`, `--branch=BRANCH` and `--force` |
| `php artisan petal:install` | Installs the staged release, runs migrations, refreshes caches and optionally builds assets; supports `--dry-run`, `--skip-build` and `--force` |
| `php artisan petal:update` | Backs up and fetches updated files, dependencies, migrations, assets and caches; supports `--branch=BRANCH` and `--force` |
| `php artisan petal:doctor` | Reports PHP/runtime, Petal package/config, writable paths, database table, asset, preset and legacy-identifier checks |
| `php artisan petal:theme --preset=sakura-bloom` | Activates one of the configured presets and refreshes theme configuration |
| `php artisan petal:export [path]` | Writes Petal configuration and saved settings as JSON; default path is `petal-export.json` |
| `php artisan petal:import path.json` | Validates and transactionally imports a Petal settings export; supports `--force` |
| `php artisan petal:reset` | Exports a pre-reset snapshot and clears Petal overrides; supports `--force` |

To see which commands Laravel has registered in the installed panel:

```bash
php artisan list petal
```

## Theme presets

Petal ships fifteen color-token presets. Each has `primary`, `surface`, `glass` and `accent` values:

| Preset | Primary | Surface | Glass | Accent |
| --- | --- | --- | --- | --- |
| Sakura Bloom | `#F06A8A` | `#17131A` | `#241B24` | `#FFB3C6` |
| Midnight Orchid | `#A855F7` | `#0D0C16` | `#17132B` | `#C4B5FD` |
| Matcha Moss | `#34D399` | `#101917` | `#172420` | `#A7F3D0` |
| Frost Lotus | `#6366F1` | `#EEF2FF` | `#FFFFFF` | `#38BDF8` |
| Solar Flare | `#F59E0B` | `#17130F` | `#261E16` | `#FB923C` |
| Cyber Petal | `#22D3EE` | `#08111F` | `#0B1C30` | `#E879F9` |
| Oceanic Jade | `#2DD4BF` | `#0B1719` | `#102729` | `#86EFAC` |
| Ember Rose | `#FB7185` | `#1B1116` | `#2A171F` | `#FDBA74` |
| Arctic Blue | `#60A5FA` | `#101722` | `#192638` | `#A5F3FC` |
| Twilight Plum | `#C084FC` | `#17121F` | `#261B32` | `#F0ABFC` |
| Glacier Mint | `#5EEAD4` | `#111B1B` | `#1A2B29` | `#BAF7D0` |
| Desert Dusk | `#F4A261` | `#201711` | `#332419` | `#E9C46A` |
| Rose Quartz | `#E879A9` | `#1E141B` | `#30202B` | `#FBCFE8` |
| Forest Fern | `#84CC16` | `#141A12` | `#222D1C` | `#D9F99D` |
| Lunar Silver | `#CBD5E1` | `#151A22` | `#232B36` | `#93C5FD` |

Switch presets in the admin Theme Studio, the interactive manager, or directly with Artisan:

```bash
php artisan petal:theme --preset=cyber-petal
```

The default preset is `sakura-bloom`. `PETAL_PRESET` can set an environment default; an active saved theme setting takes precedence in the theme runtime. The Theme Studio includes a live, resizable panel preview that reflects unsaved token and layout changes. It also supports custom presets: create or duplicate one from the current colors, rename or delete it, and import/export a JSON file to share it with another Petal panel. Custom presets are stored with the global theme settings in `petal_settings`.

The Theme Studio also previews selectable system, serif, and monospace fonts, ambient aurora or petal effects, radius, blur, colors, navigation, and login layout. Those options apply to the live panel when saved. Locale files are compiled during install and update; the locale endpoint falls back to source language files if a compiled namespace is not present.

## Configuration and persistence

`config/petalTheme.php` is the canonical default configuration. The matching copy in `petal/v1.0.0/config/petalTheme.php` is shipped with the versioned overlay. Keep them synchronized when changing defaults.

| Configuration key | Purpose |
| --- | --- |
| `brand` | Brand name, logo paths, favicon and copyright label |
| `license` | Optional `PETAL_LICENSE_KEY` value |
| `preset` / `presets` | Default preset ID and fifteen built-in token palettes |
| `colors` | Optional environment token overrides: `PETAL_PRIMARY`, `PETAL_SURFACE`, `PETAL_GLASS`, `PETAL_ACCENT` |
| `appearance` | Default border radius, glass blur, font family, ambient effect, HTTPS background image and login layout |
| `layout` | Default sidebar style, custom navigation links and footer columns |
| `announcements` | Default announcement enabled state, type, message, dismiss behavior and schedule |
| `maintenance` | Default maintenance message, schedule and bypass roles |
| `widgets` | Discord guild ID, node status strip, billing CTA and knowledgebase links |

### Example environment defaults

Set environment values in the panel's `.env`, not in this overlay repository:

```dotenv
PETAL_PRESET=sakura-bloom
PETAL_PRIMARY=#F06A8A
PETAL_SURFACE=#17131A
PETAL_GLASS=#241B24
PETAL_ACCENT=#FFB3C6
```

After changing environment configuration, refresh the panel's cached configuration:

```bash
php artisan config:clear
php artisan view:clear
```

The admin Theme Studio persists its saved choices in the `petal_settings` table. Installing the release runs its migrations. Client-side appearance preferences are stored separately by the frontend and do not replace the administrator's global defaults.

Exports contain the current Petal config and saved settings. Treat export files as configuration backups: review them before importing into another panel, and do not publish private URLs, custom scripts, or sensitive values.

## Client and admin experience

### Client-facing areas

- Dashboard server presentation, organization and search tools.
- User appearance options, including Petal presets and terminal display preferences.
- Server navigation, console views and resource charts.
- File, database, backup, schedule, startup-variable and subuser workflows.
- Minecraft Marketplace with a Type filter for plugins, mods, modpacks, and datapacks, plus configuration editing, version changing, server icons, and Server Splitter when enabled.
- Account and activity-related views included in the release.

### Administrator areas

- Petal Theme Studio at `/admin/petal/theme`.
- Preset, color and general theme settings.
- Navigation/layout links, announcement, dashboard and component settings.
- Mail, social, metadata and advanced configuration areas.

Available routes and controls can vary by target Pterodactyl version and administrator permissions. Use `php artisan route:list --path=admin/petal` in the panel to inspect registered admin endpoints.

## Backups, rollback, and uninstall

### Backup locations

Petal writes operational snapshots below:

```text
storage/app/petal/
├── backups/                 # Update snapshots, settings exports, and stock backups
├── install-backups/         # Files overwritten by direct petal:install
├── install.json             # Installed Petal commit metadata
└── stock-backup-current     # Relative path to the recorded stock snapshot
```

Stock snapshots contain the managed panel files that would be replaced, applicable frontend manifests, and compiled assets. `.env` and `storage/` contents are excluded. Existing files are restored from the stock snapshot during uninstall; files that did not exist before the installation are removed.

### Uninstall

Start with the manager menu or run:

```bash
php artisan petal --uninstall
```

The manager restores a recorded snapshot when available. If no snapshot exists, it will only try the official Pterodactyl release archive when it can determine an exact panel version. It refuses to guess a version. Review the target and keep a separate panel backup before confirming.

Uninstall removes Petal's files and refreshes/rebuilds panel assets. It intentionally does **not** drop Petal database tables, delete servers, remove users, or alter server data. Database cleanup can be done separately after confirming no panel components depend on Petal settings.

### Failure recovery

- `petal:update` keeps pre-update file and settings snapshots and attempts restoration when migrations or asset compilation fail.
- `petal:install` records overwritten files before copying and attempts to restore its snapshot on installation failure.
- The interactive initial install records a stock snapshot to support a later uninstall.
- Keep independent off-host database and filesystem backups. Automatic rollback is not a substitute for a tested disaster-recovery plan.

## Developer guide

See [CONTRIBUTING.md](CONTRIBUTING.md) for the architecture map, contribution workflow, panel integration checks and pull request checklist.

Run the repository-level validation script:

```bash
bash scripts/dev-check.sh
```

It checks PHP syntax, bootstrap shell syntax, Laravel command helper-name collisions, framework-extension dependencies and diff whitespace. Run it before submitting changes.

### Panel integration checks

Because this repository has no full panel runtime or frontend dependency manifest, run integration checks from a compatible, disposable panel checkout after applying the overlay:

```bash
php artisan list
php artisan list petal
php artisan route:list --path=admin/petal
php artisan petal:doctor
yarn build:production
```

Use the panel's lockfile and official Node/Yarn instructions. Do not add a competing root `package.json` or Composer setup here.

### Apply uncommitted work to a disposable panel

To try the current local working tree in a separate development panel, first preview the files:

```bash
bash scripts/dev-overlay.sh --panel=/srv/pterodactyl-dev
```

After checking the target and file count, apply it explicitly:

```bash
bash scripts/dev-overlay.sh --panel=/srv/pterodactyl-dev --apply
```

The helper saves replaced files below the panel's `storage/app/petal/dev-overlays/`, refuses symlink destinations, and never copies `.env` or storage content. It does not run migrations or builds for you. See [CONTRIBUTING.md](CONTRIBUTING.md) for the developer test loop and recovery notes.

### Useful source map

| Change area | Main paths |
| --- | --- |
| Operator commands | `app/Console/Commands/Petal*.php` |
| Default theme schema | `config/petalTheme.php`, `petal/v1.0.0/config/petalTheme.php` |
| Admin routes and controllers | `petal/v1.0.0/routes/admin.php`, `petal/v1.0.0/app/Http/Controllers/Admin/Petal/` |
| Client API routes/controllers | `petal/v1.0.0/routes/api-client.php`, `petal/v1.0.0/app/Http/Controllers/Api/Client/` |
| React client/admin UI | `petal/v1.0.0/resources/scripts/` |
| Blade templates | `petal/v1.0.0/resources/views/` |
| Database changes | `petal/v1.0.0/database/migrations/` |
| Bootstrap scripts | `petal.sh`, `install.sh` |
| Contributor validation | `scripts/dev-check.sh` |

### Contribution expectations

- Follow nearby PHP, Laravel, TypeScript and React patterns.
- Keep request validation, controller behavior, routes, and frontend API calls consistent.
- Keep root command files and the versioned overlay aligned where appropriate.
- Preserve stock panel behavior and avoid overwriting `.env`, storage, and user data.
- Keep Petal independent from third-party framework extensions; do not add required extension imports or Blade includes.
- Add focused tests or reproducible integration instructions for behavior changes.
- Document new flags, configuration keys, routes or operational requirements.

## Troubleshooting

### `artisan` is missing

The Petal source checkout is not a panel root. Run Artisan from the installed Pterodactyl directory, such as `/var/www/pterodactyl`:

```bash
cd /var/www/pterodactyl
php artisan list petal
```

### A command is not registered

Confirm the Petal release was staged into the correct panel and that its command files are under `app/Console/Commands/`. Then run:

```bash
php artisan optimize:clear
composer dump-autoload
php artisan list petal
```

Check PHP syntax with `php -l` on the affected command. If the panel still fails during boot, inspect `storage/logs/laravel.log`.

### Frontend build fails

1. Confirm Node.js and Yarn meet the target panel's requirements.
2. Check that the panel-root `package.json` and lockfile are valid and writable.
3. Run the dependency installation and build from the panel root.
4. Review the first TypeScript/Webpack error; later errors may be cascading.
5. Use the panel's supported dependency versions. Petal installs its missing declared packages but does not replace the panel's build configuration.

### Minecraft Marketplace is empty or has no releases

- Confirm the Marketplace addon is enabled in the Petal admin settings and the server's egg or nest is allowed.
- Select the desired content type with the Marketplace **Type** filter; each type has its own search and release results.
- Check that the selected project has releases supported by the server's Minecraft version and software.
- For CurseForge-backed content, verify `CURSEFORGE_API_KEY` is set in the panel `.env`, then run `php artisan config:clear`.
- Review the panel log for provider or API errors. Provider availability and project releases can change independently of Petal.

### Theme settings do not appear

- Run `php artisan migrate --force` and verify `petal_settings` exists.
- Run `php artisan config:clear`, `php artisan view:clear`, and `php artisan optimize`.
- Confirm the logged-in user has the required administrator permissions for Theme Studio.
- Inspect the browser network response for `/admin/petal/api/theme` and the panel log for API or database errors.

### Permission problems

Use the manager's **Repair / Rebuild Assets & Permissions** action or inspect ownership and writable status for `storage/`, `bootstrap/cache/`, and `public/assets/`. Avoid applying broad permissions such as `chmod -R 777`.

### Maintenance mode remains enabled

From the panel root, run:

```bash
php artisan up
```

If installation failed, inspect the command output before retrying and restore from the latest verified backup if required.

## Security and operations

- Review remote scripts and repository changes before running them with elevated privileges.
- Do not paste secrets into issue reports, exports, logs or pull requests.
- Use an administrator account only when editing global Petal settings.
- Allow only trusted HTTPS hosts for the optional remote background image; clients load that image directly from its host.
- Take database and filesystem backups before installing, updating, importing settings or uninstalling.
- Test upgrades and restores on a disposable panel clone before production.
- Keep the panel, PHP, Node.js/Yarn and dependency lockfiles updated using their upstream maintenance guidance.

## License

Petal is distributed under the custom terms in [`LICENSE`](LICENSE), not under an open-source license. The license grants purchasers a perpetual, worldwide, non-exclusive, non-transferable right to install and use their purchased copy on their own Pterodactyl panel instance(s), and to modify it for their own use. It prohibits purchasers from reselling, sublicensing, publishing, or redistributing Petal or substantial portions of its source or assets. Access to this source repository does not grant additional rights. Third-party components and assets are governed by their own licenses. Read the complete license before installing or distributing Petal; the root `LICENSE` is also included in the versioned release overlay.
