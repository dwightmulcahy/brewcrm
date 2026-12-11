# Follow-up reminders

Configure SMTP, APP_URL and CRM_REMINDERS=1. Each verified CRM user must
also enable Email reminders under Follow-ups. Saving stores their chosen
hour (0–23), UTC or Costa Rica time and current UI language. Clear the
checkbox to opt out. Temporary-password users are skipped. No customer
receives mail. The digest counts owned account and open deal follow-ups
separately, plus owned accounts whose last purchase exceeds DORMANT_DAYS.

The job checks every quarter hour during the selected hour. A unique
digest:userId:localDate entry in the protected kv collection reserves
delivery before SMTP. A sent value confirms SMTP acceptance. A reserved
value after a logged error needs operator review of SMTP logs. Automatic
retries after an ambiguous failure could deliver twice, so wait for the
next daily run. No names or credentials are written to the error log.

Complete clears the displayed deadline. Reschedule changes just that
deadline. If an account and deal both have deadlines, the earliest is
shown first and the other remains available.

## Optional Calendar design

Calendar is off. A future integration should request separate per-user
consent for an app-created calendar, encrypt its own refresh token, map a
stable follow-up ID to an event ID, and reconcile reschedules and deletes.
Revocation must stop writes, remove local credentials and offer explicit
cleanup of managed events before disconnect. Never infer Calendar consent
from Gmail access or from digest opt-in.
