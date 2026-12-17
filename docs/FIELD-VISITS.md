# Field visits

The Field visits page plots stored account and new-lead coordinates locally, with area filters and an accessible list. Unmapped records remain visible but cannot be added to a driving route. Select stops in visit order, remove them as required, and explicitly open Google Maps for driving directions. Only selected coordinates are shared with the external navigation provider when you open that link. This is a relative coordinate plot, not a road map, and does not optimize stop order or calculate drive times. No background location access or map tiles are used. Routes are temporary and not persisted. Offline visit queue and optional location-biased search are separate work under #50.

## Optional nearby lead search
On Leads, explicitly select Search near my location, then grant browser permission. Coordinates are rounded to 0.01 degrees and sent only on the next search (and its requested pagination) as a 10 km Google Places bias, not a restriction. No continuous tracking, server-side storage of the user's location, or browser persistence is added. Clear location cancels the bias and pagination. If denied or unavailable, use the existing area field. HTTPS or localhost is required. Permissions-Policy permits geolocation only for the same origin; camera and microphone remain denied.

Clear location also cancels a pending permission request in the app. A late browser response cannot reinstate a cleared location or affect a newly opened page. Escape closes native dialogs and returns keyboard focus to the invoking control.

Under Product history, open Prepare for visit to see recent sales and outstanding deliveries. Managers can also review balances. If the ledger is unavailable, verify commitments separately before proposing more stock. Visit preparation does not store receipt history in offline drafts.
