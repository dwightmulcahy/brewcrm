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

This PR adds token encryption, lazy legacy migration, rotation, configuration validation and regression tests. Automated real-backup/restore CI and managed off-NAS scheduling remain part of #41.
