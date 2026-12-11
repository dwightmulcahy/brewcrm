# BrewCRM implementation roadmap

The GitHub issue queue is the source of truth for implementation, acceptance criteria and dependencies. The latest verified baseline is v0.3.1 (2026-12-08). The first release, 90% coverage gates, offline packaging, multi-architecture publishing and What's New dialog are already implemented.

| Phase | Priority | Issue | Scope |
|---|---|---|---|
| 1 | P0 | [#39](https://github.com/dwightmulcahy/brewcrm/issues/39) | Repository alignment and roadmap |
| 2 | P0 | [#40](https://github.com/dwightmulcahy/brewcrm/issues/40) | Authentication, authorization and admin access |
| 3 | P0 | [#41](https://github.com/dwightmulcahy/brewcrm/issues/41) | Credential encryption and backup/restore |
| 4 | P1 | [#42](https://github.com/dwightmulcahy/brewcrm/issues/42) | Backend modules and API contracts |
| 5 | P1 | [#43](https://github.com/dwightmulcahy/brewcrm/issues/43) | Coverage and container integration tests |
| 6 | P1 | [#44](https://github.com/dwightmulcahy/brewcrm/issues/44) | Sales dashboard and analytics |
| 7 | P1 | [#45](https://github.com/dwightmulcahy/brewcrm/issues/45) | English/Spanish localization |
| 8 | P1 | [#46](https://github.com/dwightmulcahy/brewcrm/issues/46) | Follow-ups and communication |
| 9 | P1 | [#47](https://github.com/dwightmulcahy/brewcrm/issues/47) | Catalog, pricing and customer product history |
| 10 | P1 | [#48](https://github.com/dwightmulcahy/brewcrm/issues/48) | CSV, duplicate detection and search |
| 11 | P1 | [#49](https://github.com/dwightmulcahy/brewcrm/issues/49) | BrewForecast integration |
| 12 | P2 | [#50](https://github.com/dwightmulcahy/brewcrm/issues/50) | Mobile, maps and offline logging |
| 13 | P2 | [#51](https://github.com/dwightmulcahy/brewcrm/issues/51) | Wholesale ordering and keg tracking |

## Additional engineering notes

- Keep the existing PocketBase deployment and release architecture. See [template alignment](TEMPLATE-ALIGNMENT.md).
- Land security and data-protection work before broadening access or integrating external systems.
- Keep existing CI coverage gates; target at least 95% for critical auth, financial and integration logic.
- Preserve the offline edition, QNAP compatibility, and existing data through migrations.
- Evaluate attachments, WhatsApp Business integration, and optional Google Calendar support within the relevant issues; do not introduce external services without an explicit configuration path.
