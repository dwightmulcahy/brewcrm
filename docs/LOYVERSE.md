# Loyverse customer review and recovery

Managers and administrators can open **Accounts → Loyverse Customers**. Searching and sorting apply to the complete cursor scan. The browser shows 25 customers per page and keeps selections across filters. Check the selected count and review every row in Preview. Opening the directory creates no CRM accounts.

- Choose **Import as new** only for business customers. A possible match requires a separate confirmation. Imports create an account with the supplied phone and a contact for the supplied email. Existing links are skipped on retry.
- Choose **Link or reassign** for one customer and an available account. Check the account ID when names coincide. Reassignment transfers all stored Loyverse orders and refunds, recalculates both accounts and schedules a backfill. It leaves manual activity, negotiated deals and the wholesale ledger in place. Check any stale wholesale matches before reconciling deliveries.
- Choose **Exclude** to keep retail customers out of imports. Filter by **Excluded** and choose **Reconsider** to restore them.
- Salespeople can still link an unassociated customer or unlink from an account. Unlinking archives the imported receipts in restricted audit storage and clears their contribution to account totals. To keep older history on a different account, reassign directly.

Name comparison ignores case, punctuation and diacritics. Local eight-digit phones also match +506 numbers. Contact emails and previously stored customer codes provide other signals. High confidence means multiple signals agree. Only the provider ID establishes ownership.

## Upgrade

Back up the PocketBase data directory before upgrading. The migration moves every duplicate ID into pos_pending on all claiming accounts before creating the partial unique index. Receipts stay in place. Sync pauses until a manager chooses the correct destination for each Conflict entry under Potential duplicate. Missing provider entries appear by ID. Use the account IDs shown in the match list to select the destination. Each change records the actor, time and action in superuser-only kv records with the pos:audit: prefix. Restrict access to backups as these can contain customer data.

## Sync

The hourly scan and **Sync now** overlap the previous successful watermark by one hour. **Reconcile lookback** rescans the window configured by LOYVERSE_LOOKBACK_DAYS (default 365). **Refresh receipts** on a linked account scans the same window and applies changes involving that account without advancing the shared watermark. Loyverse has no account filter on this endpoint. Cancellations must be reported by the provider. Absence from an incremental page does not imply cancellation.

Reload Settings to check the latest job state, pages and scanned receipts. A failed scan can leave completed pages visible until retry finishes recalculating totals. Retry from the last successful watermark using Sync now, or repeat the original account or lookback action. Receipt numbers make replay idempotent. The database lease expires five minutes after the last renewal if the worker exits. A superseded worker cannot commit another page. Credentials and raw provider errors are excluded from job status.

### Cancelling a running scan

An administrator can open Settings in a second signed-in tab, refresh the
page, and choose Cancel sync for the displayed job. The server checks that
job ID inside a transaction. An in-flight provider request can finish, but
the cancelled worker cannot commit a new page or publish a success marker.
Earlier pages remain stored. Treat totals as incomplete until Sync now
finishes successfully. Repeat the same account refresh or reconciliation
if that broader scan was cancelled.

Before the first provider call, the worker records the earliest unfinished
updated-at boundary in server-only storage. A retry starts from page one at
that boundary or earlier, even after a container restart or a shorter
lookback configuration. The next scheduled global scan recovers interrupted
global reconciliations. Retry a single-account operation on that account.
Separate keys keep account refreshes from consuming global work. Completion
clears the boundary in the same transaction as totals. This deliberately
replays committed pages rather than trusting a potentially expired cursor.

The directory also flags repeated normalized names, phone numbers, emails
and customer codes across Loyverse pages before any selection is applied.
Counts refer to other provider IDs sharing that field. A shared phone or
name is evidence for review only. Importing such a row as a new account
requires explicit confirmation, even when no matching CRM account exists.

With a valid CRM_TOKEN_ENCRYPTION_KEY, review reuses an encrypted server
snapshot for up to five minutes. The snapshot is partitioned into bounded
ciphertext records in the server-only key/value collection and scoped to
the provider endpoint and access token. Key changes require a fresh read.
Refresh from Loyverse bypasses the cache. All modifications fetch current
provider data before validating the preview. CRM matches and exclusions
are recalculated from live records. Without an encryption key the directory
reads directly from Loyverse. Hourly cleanup removes expired snapshots.
Protect backups as they can retain prior encrypted snapshots.

### Full reconciliation

Administrators can choose Reconcile all available history in Settings.
This requests receipts updated since 1970-01-01 UTC independently of the
usual lookback. The provider can still restrict retention. A rejected
request fails without advancing the success watermark. A retry of an
interrupted global scan retains its original boundary. Only explicit
cancellations and corrections remove or move existing records. Missing
receipts are never treated as proof of cancellation.
