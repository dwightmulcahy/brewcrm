# Credential encryption and recovery

## Enable encryption before upgrading

1. Stop BrewCRM and take a consistent copy of the entire data directory. Retain the old image tag and store the pre-upgrade backup in a restricted location: it may contain plaintext Gmail credentials.
2. Generate two independent random keys using `openssl rand -hex 16`. Set `CRM_TOKEN_ENCRYPTION_KEY` (Gmail) and, for the Docker deployment, `PB_ENCRYPTION_KEY` (PocketBase settings) in the protected environment. Store the keys separately from database backups, in a password manager or secret store. Do not log them.
3. Start BrewCRM and open Settings. Existing Gmail token JSON is encrypted on the first successful credential read. The Gmail OAuth flow requires a valid key before connecting. If encryption fails, preserve the stored value and investigate before reconnecting. A database backup taken before this migration is still sensitive.
4. Confirm mail and POS sync, and that Gmail remains connected. If key loss or mismatch occurs, restore the correct key rather than deleting tokens. The status API exposes `google.credential_error`.

PocketBase uses its native `--encryptionEnv` setting for SMTP and other persisted settings. The Docker entrypoint applies it to migration, superuser and server commands. For offline mode, pass the equivalent flag and export the environment key when invoking PocketBase manually. Follow PocketBase's documented settings-key migration/rotation procedure; the Gmail token rotation below does not rotate the PocketBase settings key.

## Rotate Gmail token key

Set `CRM_TOKEN_PREVIOUS_KEY` to the old Gmail token key and `CRM_TOKEN_ENCRYPTION_KEY` to the new one. Restart and open Settings or run Gmail sync. A successful read rewrites the value using the new key. Remove the previous-key environment variable after verifying Gmail connectivity and restarting again. Retain historical keys separately for backups taken before rotation.

## Backup and restore drill (operator procedure)

- Enable daily PocketBase backups (admin Settings > Backups), retaining at least seven; configure supported S3-compatible storage or replicate backups off NAS using QNAP HBS. Do not store encryption keys in the same backup location.
- Quarterly, restore a recent backup to an isolated directory and separate container on an internal network. Use the original application version and matching keys. Disable outbound mail and third-party API access during the drill to avoid duplicate automation. Never overwrite the production data directory while testing.
- Verify database integrity, sign-in, customer/deal/activity counts, and successful decryption in the isolated instance. Verify that you can return to the original production version and configuration if necessary.
- Record the backup time, restore time and discrepancies. A successful backup upload is not proof of a recoverable database.

## Automated recovery regression

Set `BACKUP_CRON` (for example `0 3 * * *`) and `BACKUP_KEEP` (default 7) to manage the native PocketBase backup schedule from the environment. Leave `BACKUP_CRON` empty to retain existing dashboard-managed settings. Configure S3-compatible storage in the dashboard or an off-NAS QNAP HBS job independently; verify its actual operation.

Run `PB_BIN=$(scripts/fetch-pocketbase.sh) npm run test:backup` on a development machine with `unzip` available. CI runs the same drill against the pinned PocketBase binary. It creates a disposable CRM database and encrypted mock Gmail connection, takes a native backup, extracts it into a separate data directory, checks records and credentials after restart, then verifies that an incorrect token key cannot read or change ciphertext. It never touches a production database or mailbox. This validates local backup recovery, not the availability or retention policy of a particular off-NAS provider.

## Credential-safe diagnostics

Provider errors expose the operation and HTTP status, not provider response bodies or transport exception details (which can echo credentials). The OAuth callback clears its query before native PocketBase request logging and accepts only a fixed denial status from the provider. The recovery drill also migrates a legacy plaintext token and verifies rotation followed by restart without the previous key. Historic backups and existing log files may still contain sensitive data: restrict access and apply your retention policy. Configure the public reverse proxy to omit OAuth callback query strings from its access logs; BrewCRM cannot control external proxy logging. The automated drill verifies local recovery, not an actual QNAP HBS or remote S3 backup destination.
