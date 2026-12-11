# PocketBase hook maintenance

Keep route and cron imports on the crm.js facade. Its modules load through
the PocketBase __hooks path in each isolated JSVM. Shared settings, storage,
encryption, HTTP and logging live in shared.js. Authentication and provider
modules must avoid circular imports and runtime dependencies on Node.
Run npm run test:unit for dependency lint and synthetic provider contracts.

For upgrades, inspect upstream JSVM and migration changes before changing
PB_VERSION in Dockerfile. Compare the Linux amd64 and arm64 archive digests
against the upstream release checksums independently. Both the Docker build
and scripts/fetch-pocketbase.sh check the named archive against checksums.txt.
A mismatched or missing digest blocks the upgrade. Keep the old image and
a tested pre-upgrade database backup. Run the real PocketBase suite and
backup drill on disposable data before accepting the change. Restore the
old image and matching backup together if an upgrade fails.

The unit job reads coverage-unit/lcov.info (locally coverage/unit/lcov.info)
and requires 95% lines separately for auth, shared credentials and HTTP,
Gmail, Places and Loyverse including POS order and refund calculations.
Missing modules fail the job. Keep new financial modules in this list.
