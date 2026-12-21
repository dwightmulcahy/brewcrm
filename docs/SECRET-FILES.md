# File-backed credentials and a private CA

The shell-free BrewCRM image launches as UID/GID 1000 by default. Mount each
credential as a read-only file readable by that UID or its designated group.
Keep the source directory private to the operator and service identity. On a
NAS, verify effective permissions including ACLs. With Docker Compose
file-backed secrets, ownership and mode may come from the host bind source
rather than the Compose `uid`, `gid`, and `mode` options. Do not make
production secrets world-readable.

For each credential, **remove the direct variable** from `environment`,
`env_file`, and other container settings when using its `_FILE` form. A
defined-but-empty direct value still conflicts. The launcher refuses
unreadable, non-regular, empty, oversized (over 16 KiB), multiline, or invalid
UTF-8 files before migrating data. One final LF or CRLF is allowed. Interior
spaces and password symbols are preserved; control characters are not.

| Supported credential | `_FILE` environment variable |
| --- | --- |
| PocketBase administrator | `PB_ADMIN_EMAIL_FILE`, `PB_ADMIN_PASSWORD_FILE` |
| Separate BrewCRM administrator | `CRM_ADMIN_EMAIL_FILE`, `CRM_ADMIN_PASSWORD_FILE` |
| PocketBase settings encryption | `PB_ENCRYPTION_KEY_FILE` |
| Gmail credential encryption and optional rotation key | `CRM_TOKEN_ENCRYPTION_KEY_FILE`, `CRM_TOKEN_PREVIOUS_KEY_FILE` |
| BrewForecast wholesale service token | `BREWFORECAST_WHOLESALE_TOKEN_FILE` |
| Loyverse credentials | `LOYVERSE_ACCESS_TOKEN_FILE` |
| Google Places and OAuth credentials | `GOOGLE_PLACES_API_KEY_FILE`, `GOOGLE_CLIENT_ID_FILE`, `GOOGLE_CLIENT_SECRET_FILE` |
| SMTP credentials | `SMTP_USERNAME_FILE`, `SMTP_PASSWORD_FILE` |

Example Compose fragment using one of the supported credentials:

```yaml
services:
  brewcrm:
    environment:
      BREWFORECAST_WHOLESALE_TOKEN_FILE: /run/secrets/wholesale_token
    secrets: [wholesale_token]
secrets:
  wholesale_token:
    file: ${CRM_WHOLESALE_TOKEN_PATH:?set a path to the protected token file}
```

When explicitly provisioning an administrator, set both its email and password.
The email can remain a direct value when its password is file-backed. If no
separate CRM administrator is configured, the existing PocketBase credential
fallback still applies. File-backed PocketBase credentials are provisioned in
PocketBase, not passed as process arguments. Other file-backed application
credentials do not get copied into the process environment, except the
PocketBase settings key needed by the upstream `--encryptionEnv` interface.
Do not expose process inspection or Docker control to untrusted users.

When adopting encrypted data, move the **same key bytes** into the secret
files. Do not generate replacements for existing keys. For key rotation,
backup, and recovery, see [Credential and backup recovery](CREDENTIAL-RECOVERY.md).
After replacing bind-mounted secret sources, recreate the container so it
opens the new files and startup validation runs again.

## Trust a private BrewForecast CA without replacing public trust

Mount a read-only directory containing **CA certificates only** (PEM files,
not private keys), and set `SSL_CERT_DIR` to that directory. Leave
`SSL_CERT_FILE` unset so the container continues to load its bundled public
root certificates from `/etc/ssl/certs/ca-certificates.crt`. The configured
CA also applies to other outbound connections made by this PocketBase
process; use a dedicated, controlled CA.

Set `BREWFORECAST_URL` to the private HTTPS origin whose hostname appears
in the server certificate. BrewCRM uses TLS and hostname verification;
installing a CA does not disable certificate validation. Ensure the private
hostname resolves from inside the CRM container. Do not use the test-only
loopback HTTP exception in production.
