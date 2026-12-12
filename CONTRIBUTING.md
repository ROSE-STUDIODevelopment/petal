# Contributing to Petal

Thanks for helping improve Petal. This repository is a **theme overlay**, not a complete Pterodactyl checkout: it intentionally has no root `artisan`, Composer manifest, frontend `package.json`, or installed panel dependencies.

## Repository layout

- `app/Console/Commands/` contains the Petal Artisan commands shipped at the repository root.
- `config/petalTheme.php` is the canonical theme configuration.
- `petal/v1.0.0/` is the versioned panel overlay. Its `app/`, `config/`, `routes/`, `resources/`, and `database/` directories are copied into a Pterodactyl panel root during installation.
- `petal.sh` bootstraps the release and starts the manager; `install.sh` remains a compatibility entry point.

When a change affects both a shipped Artisan command and the versioned panel overlay, update the corresponding files in both locations where applicable. Keep user-owned `.env`, storage, panel data, and database contents outside installer/update file operations.

## Local checks

Run the repository checks from its root:

```bash
bash scripts/dev-check.sh
```

The script checks PHP syntax, bootstrap shell syntax, Laravel command helper-name collisions, framework-extension dependencies, and diff whitespace. The package does not vendor the panel runtime, so `php artisan list`, Laravel integration tests, and a production frontend build must be run from a compatible Pterodactyl checkout.

## Testing local work in a panel checkout

Use a disposable panel copy; do not test changes against a production installation. Preview what would be copied:

```bash
bash scripts/dev-overlay.sh --panel=/srv/pterodactyl-dev
```

Apply the current uncommitted local overlay after reviewing the preview:

```bash
bash scripts/dev-overlay.sh --panel=/srv/pterodactyl-dev --apply
```

The script copies `app/`, `config/`, and `petal/v1.0.0/`, backs up replaced files under the target panel's `storage/app/petal/dev-overlays/`, refuses symlink destinations, and skips `.env` and storage paths. It does not migrate or build automatically; run only the checks relevant to your change after applying:

```bash
cd /srv/pterodactyl-dev
php artisan list petal
php artisan route:list --path=admin/petal
php artisan migrate --pretend
yarn build:production
```

The migration preview is read-only. Apply migrations against disposable development data only after reviewing their impact. To restore an individual file after a test, copy its saved version from the printed backup directory; files absent from the backup did not previously exist.

In a disposable panel checkout with the Petal overlay applied, useful checks include:

```bash
php artisan list
php artisan list petal
php artisan route:list --path=admin/petal
php artisan petal:doctor
yarn build:production
```

Use the panel's own dependency lockfile and documented Node/Yarn versions for frontend validation. Do not add a competing root `package.json` or Composer setup to this overlay repository.

## Change guidelines

- Preserve existing Pterodactyl behavior unless a change explicitly targets it.
- Keep PHP strict types and follow nearby Laravel/React patterns.
- Validate user input at the request boundary; keep database settings and route changes aligned.
- For installer/update changes, verify backup, failure, rollback, and preservation behavior using temporary panel directories. Never validate destructive flows on a production panel.
- Keep Petal independent from third-party framework extensions: resources must not require extension imports or Blade views.
- Add or update focused tests when behavior can be tested without a full panel checkout.
- Document new commands, flags, and operational changes in `README.md`.
- Prefer small feature branches and focused commits so two-person review can isolate behavior changes.
- Before pushing a branch, run `bash scripts/dev-check.sh`; after pushing, verify the expected commit is on the remote.

## Pull request checklist

- [ ] Run `bash scripts/dev-check.sh`.
- [ ] Run relevant checks in a compatible panel checkout when frontend, routes, migrations, or Artisan registration changed.
- [ ] Confirm install/update/uninstall changes preserve `.env`, storage, and user data.
- [ ] Update documentation and keep the versioned overlay consistent.
