# Wayline — browser-only live bus tracking

Wayline is a standalone, static Vite application. The browser connects directly to the existing JTrack tracking-details and vehicle-location APIs; there is no application backend, serverless proxy, or Node.js process in production. Google Maps JavaScript API displays the map, a directional bus, a green session trail, and observed state-history markers.

## Important security trade-off

At the project owner's request, the existing JTrack API configuration is embedded in `src/api/config.js`. **This archive, the source repository, and the generated site contain the actual credentials.** The app connects automatically on page load; no form or per-session entry is required.

A frontend-only app cannot keep these credentials private. **Anyone who can download this archive, inspect the repository, view the deployed JavaScript or browser network requests, or access request logs can recover and reuse the keys.** GitHub Pages is publicly accessible even if the repository is private in many setups; check GitHub's current rules before publishing. The JTrack response may contain more vehicle/owner information than the UI shows. Publish only if you accept that exposure and are authorised to do so. If the keys are exposed beyond your intended audience, rotate/revoke them with the provider. A provider-issued, limited read-only browser token or authenticated server-side proxy is safer; the latter is incompatible with the frontend-only requirement.

Both existing JTrack endpoints returned `Access-Control-Allow-Origin: *` when tested, and direct requests worked from a browser. CORS is controlled by JTrack and may change; permissive CORS does not secure credentials.

## Quick start

Requires Node.js 20+, npm, internet, and a WebGL-capable browser for development. Production uses only static files; no backend server or Node process is needed after deployment.

```sh
npm install
npm run dev
```

Open the Vite address printed in the terminal, normally `http://localhost:5173/`. The app automatically connects using `src/api/config.js`. **Disconnect** pauses tracking; the reconnect button resumes it. Reloading starts a new connection without asking for credentials.

The internal vehicle ID is sent as `vehicle_number` to the tracking-details endpoint and `vehicle_id` to the vehicle endpoint, matching the original integration. The registration shown on the dashboard is returned by the API and is not the internal ID.

## Build and GitHub Pages deployment

```sh
npm run build
```

The `dist/` folder is a standalone static build. Its relative asset paths support both a root site and a repository subpath such as `https://USERNAME.github.io/REPOSITORY/`.

To publish, with the credential exposure above understood:

1. Create a GitHub repository and upload this project, including `src/api/config.js` and `.github/workflows/deploy.yml`, but excluding `node_modules/` and `dist/`. **Including the config publishes the keys to repository readers; Pages also publishes them in the JavaScript bundle.**
2. Push to the `main` branch. In the repository's **Settings → Pages**, select **GitHub Actions** as the source. If necessary, run the **Deploy static site to GitHub Pages** workflow manually from Actions after enabling Pages.
3. Wait for the workflow's build and deploy jobs, then open the Pages URL shown in the deployment job. Tracking starts automatically; no credentials need to be entered.

The workflow uses `npm ci`, runs unit tests, builds the static site, uploads the Pages artifact, and deploys it. This project has been tested under a local repository-style subpath, but the actual `github.io` URL must be tested after you enable and deploy Pages in your account.

## How tracking works

- **States:** Idle is blue, Moving is green, Parking is yellow, and Offline is black. Unknown values are shown as unknown rather than guessed. The upstream `STATUS` must be exactly one of these names, case-insensitively; ask the provider about other status values.
- **Direct polling:** Each cycle checks JTrack's tracking details first. A confirmed expired tracking session stops subsequent polling. Otherwise the vehicle endpoint is requested. HTTP failures, malformed responses, and invalid GPS data are shown as connection or stale-data issues, not invented Offline states. Requests are serial and use a 5-second delay between completed polls.
- **Location:** Invalid coordinates and older timestamped fixes do not enter the trail or move the bus. Last-known positions may be shown as stale. A GPS timestamp older than two minutes or more than five minutes in the future is treated as stale; an explicitly reported Offline state may still be observed at a last-known location. Naive API timestamps are interpreted in `Asia/Kolkata`; adjust `parseApiTime` in `src/api/jtrack.js` if your provider uses another timezone.
- **Heading:** A valid Moving fix at least eight metres from the last heading anchor produces a new geographic bearing. The icon smoothly rotates toward it; stationary/insufficient fixes retain the previous reliable heading. The first heading defaults north until enough movement is observed.
- **Trail:** The green line uses valid positions received in the current page session and does not change colour with the state. Duplicate consecutive fixes are skipped. Refresh clears the trail. It connects GPS samples; it is not a road-matched reconstruction or an archive.
- **History and stopwatch:** The app records the time a state is **first observed** and when a change is **observed**, not the exact time the bus changed state. Idle shows an elapsed stopwatch; Parking and Offline do not. When Idle, Parking, or Offline ends, an interval and its starting location, if known, are stored. Hover, focus, or tap a marker for details; select an item in the sidebar for details and to view its position. Closely located markers are offset visually for selection, while their stored positions remain unchanged. No location is manufactured when unavailable.
- **Gaps:** A connection failure, unknown status, stale fix, or page refresh marks an active interval uncertain. The Idle stopwatch pauses while updates are unconfirmed; after reconnection an approximate marker indicates an observation gap. A displayed duration is the span between observations, not a claim of exact time spent in a state; actual times and durations may differ, especially across gaps. A network failure alone is never treated as Offline.
- **Persistence:** Completed intervals and the active observation are saved in the browser's `localStorage`, separated by a hash of the configured user/vehicle IDs. They persist across refreshes in the same browser/profile and origin, but are not shared across devices. Clearing site data removes them. The trail is intentionally not persisted.
- **Recentre:** ON follows the bus and preserves the user's zoom; panning temporarily is possible, but the map returns to the bus. OFF allows free pan and zoom without following. Turning it on again resumes follow. Choosing a history item turns it off so the selected location can be inspected.

## Map and external services

The map is supplied by the Google Maps JavaScript API. It uses the browser key found in your original HTML, configured in `src/map/googleConfig.js`. The browser downloads the Google Maps API and map imagery directly from Google. Google map attribution must remain visible. Enable the Maps JavaScript API, configure billing if required, and restrict the key by website origin and API in Google Cloud. Include your local preview and GitHub Pages origins in the allowed referrers. Browser keys are visible to site visitors and are not secrets; usage can incur Google charges. If the map displays an authorization error or a development watermark, check key restrictions, API enablement, billing, quotas, and the browser console. JTrack also requires internet, CORS, and valid tracking credentials. There is no offline map caching or remote history sync.

## Testing

```sh
npm test
npm run build
```

Optional browser tests require Chromium and a running development server:

```sh
npx playwright install chromium
# In one terminal: npm run dev
# In another:
npm run test:browser
```

The automated browser tests use explicitly mocked test-only coordinates and statuses; the application itself has no simulated tracking source. They exercise all four colours, heading, trail, stopwatch, historical markers with hover/tap, follow and zoom, failure handling, and refresh persistence. The production static build was also exercised with the actual JTrack service from a local repository-style subpath. A real moving bus, provider-side historical transition times, a published GitHub Pages URL, and long-duration operation have not been independently verified.

## Project structure

```text
LiveBusPages/
├── .github/workflows/deploy.yml  # Static Pages deployment
├── index.html                   # Application shell
├── package.json / package-lock.json
├── vite.config.js               # Relative asset base
├── src/
│   ├── api/                     # Browser-to-JTrack polling and embedded configuration
│   ├── tracking/                # State history, GPS and history-key utilities
│   ├── map/                     # Google Maps, browser key, bus, markers and trail
│   ├── ui/                      # Dashboard and responsive styles
│   └── main.js                  # Application coordination
└── tests/                       # Unit and browser tests
```
