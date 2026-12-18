# 결정 사항 (설계안보다 이 항목이 우선)
- First login: offer to import guest progress into an empty account; keep the guest save.
- Save conflict: the server copy wins. Load it and tell the player. No overwrite screen.
- Sessions expire on browser close, 8 hours at most. Account mid-run save lives in sessionStorage.

# Dungeon Descent — Backend structure

**Keep the teammate’s assignment intact. Add `total_synergies` and `revision` to `user_progress`, make both auth calls awaitable, and keep guest saves separate from account saves.**

The proposed architecture needs one Express process, one MySQL connection pool, six tables, seven endpoints and one new client script.

I inspected the handoff and repository at `85a900e` on `main`. The local environment has Node 26.5.0 and Homebrew MySQL 8.4.11. This is a design review only. No files were changed, and no database or runtime tests were performed.

## 1. File tree and ownership

**T** = teammate, **S** = Srit's side, **Existing** = unchanged.

```text
Dungeon-Descent/
├── .gitignore                  T  Ignore credentials and installed dependencies.
├── index.html                  S  Account, ranking and sync status UI.
├── css/
│   └── style.css               S  Match the existing game menu and overlays.
├── js/
│   ├── account.js              S  NEW. API calls, account state, sync and ranking.
│   ├── progression.js          S  Separate guest persistence from account persistence.
│   ├── game.js                 S  Scope checkpoints and report completed runs.
│   ├── debug.js                S  Restrict debug sessions to guest mode.
│   └── remaining scripts       Existing. Keep gameplay and rendering independent.
├── images/                     Existing. Public game assets.
├── sounds/                     Existing. Public game assets.
└── server/
    ├── package.json            T  Express, mysql2 and bcrypt dependencies.
    ├── package-lock.json       T  Locked dependency versions.
    ├── .env.example            T  Document DB and public URL configuration.
    ├── .env                    T  Local configuration, never committed.
    ├── schema.sql              T  Create users and runs.
    ├── schema-progress.sql     S  NEW. Create our four tables.
    ├── db.js                   T  Export the shared promise-based connection pool.
    ├── index.js                T  Express startup, middleware, static files and routers.
    ├── auth.js                 S  Session creation, lookup, expiry and revocation.
    └── routes/
        ├── auth.js             T  Registration and login.
        ├── runs.js             T  Run submission and public ranking.
        └── progress.js         S  Account progress retrieval, saving and logout.
```

The scaffold already contains `.gitignore`, `.env.example`, `auth.js` and both package files. Avoid recreating them. The existing dependencies support this design without additional packages. `.gitignore:1-2`, `server/package.json:5-12`, `server/.env.example:1-6`.

Keep `account.js` as a classic script with one global namespace, `DDAccount`. Load it immediately before `progression.js`, after `content.js`. Start asynchronous account restoration after all scripts have loaded. The current order supports this insertion. `index.html:207-216`.

## 2. Schema and save-data audit

### What the draft misses

| Existing client data | Database representation |
|---|---|
| `soulShards`, `totalKills`, `totalBosses`, `runs`, `highestFloor`, `rebirths` | Corresponding `user_progress` columns |
| **`totalSynergies`** | **Missing. Add `total_synergies`.** |
| `upgrades` | One `user_upgrades` row per upgrade |
| `unlockedCharacters` | `user_unlocks`, kind `character` |
| `discoveredRelics`, `discoveredEnemies`, `discoveredBosses`, `discoveredEvents` | Kinds `relic`, `enemy`, `boss`, `event` |
| `unlockedAchievements` | Kind `achievement` |

This covers every declared permanent progression field. `js/progression.js:16-31,33-52`.

`totalSynergies` counts activations and contributes to the `synergy_master` achievement. Preserve that counter exactly. The per-run set of activated synergy IDs has a different lifetime. `js/progression.js:207,229-233`, `js/game.js:628-645,1053-1054`.

Add **`revision`** for concurrent saves. It is synchronization metadata, separate from gameplay.

Keep these outside account progression:

- `selectedCharacterId` is a menu selection initialized to `knight`. `js/progression.js:59-60`.
- Volume, sound categories and key bindings are device preferences. `js/sound.js:39,90-97`, `js/game.js:304`, `js/ui-theme.js:61`.
- Gold, current floor, player stats and owned relics belong to an individual run. `js/game.js:1384-1395`.

### Final table definitions

Put all four definitions in **`server/schema-progress.sql`**. Apply it after the teammate's `server/schema.sql`.

Use InnoDB and `utf8mb4`. All columns below are `NOT NULL`. Every `user_id` is `INT UNSIGNED` referencing `users(id) ON DELETE CASCADE`, matching the handoff's `users.id`.

| Table | Columns and constraints |
|---|---|
| `sessions` | `token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PK`, `user_id`, `expires_at DATETIME`, index on `expires_at` |
| `user_progress` | `user_id PK`, `soul_shards`, `total_kills`, `total_bosses`, `runs`, `highest_floor`, `rebirths`, `total_synergies`, `revision`, `updated_at` |
| `user_upgrades` | `user_id`, `upgrade_id VARCHAR(32)`, `level TINYINT UNSIGNED DEFAULT 0`, PK `(user_id, upgrade_id)`, CHECK `level <= 5` |
| `user_unlocks` | `user_id`, `kind ENUM('character','relic','enemy','boss','event','achievement')`, `item_id VARCHAR(64)`, PK `(user_id, kind, item_id)` |

For `user_progress`:

- All gameplay counters are `INT UNSIGNED DEFAULT 0`, except `highest_floor`, which defaults to `1`.
- `revision INT UNSIGNED DEFAULT 1`. Reserve revision `0` for accounts without a saved row.
- `updated_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`.
- Use UTC for database timestamps and session expiry.

Use case-sensitive ASCII IDs for upgrades and unlocks. Store all four upgrade levels, including zero. Current IDs are `vitality`, `might`, `fortune`, `ward`, each capped at five. `js/progression.js:62-67`.

A new account receives the existing client defaults, including the unlocked knight. Create its database rows on its first successful save. This avoids changing registration and preserves the distinction between a new account and an existing save.

## 3. Integration contracts

### Smallest correction to the sent handoff

The current stub returns an ordinary object and an ordinary number. Its comment promises callers will remain unchanged. `server/auth.js:1-14`.

A database lookup requires asynchronous callers. **Send the teammate this one correction before they implement their routes.**

```js
const { token, userId } = await createSession(user.id);
const userId = await requireUser(req);
```

These lines belong to different route handlers. Make both handlers `async`.

`await` also accepts the existing synchronous stub values, so the teammate can continue immediately. Without it, the real `requireUser()` returns a truthy Promise that can break authentication checks. [MDN await](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/await)

There is one harmless documentation discrepancy. The root `.gitignore` already exists with the requested entries. No further ownership or endpoint changes are necessary.

### Server module contracts

| Export | Contract |
|---|---|
| `createSession(userId)` | `Promise<{token: string, userId: number}>`. Insert a fresh session before returning. |
| `requireUser(req)` | `Promise<number \| null>`. Extract and validate the cookie. Return `null` for missing, invalid or expired sessions. |
| `destroySession(req)` | `Promise<void>`. Delete the current session if present. |
| `sessionCookie` | Shared `{name, options}` used for setting and clearing the cookie. |
| `db.js` | CommonJS `module.exports = pool`, created through `mysql2/promise`. |
| Each route file | CommonJS `module.exports = router`, using paths relative to `/api`. |

Database errors must propagate to Express error handling. An unavailable database should produce `503`, rather than quietly signing everyone out.

**What we need from the teammate:**

1. `db.js` exposes `pool.execute()` and `pool.getConnection()`. Progress writes need a dedicated connection for their transaction.
2. `index.js` loads configuration before importing modules, including `server/.env` through Node's built-in `process.loadEnvFile()`. [Node environment variables](https://nodejs.org/learn/command-line/how-to-read-environment-variables-from-nodejs)
3. `index.js` installs JSON parsing with a `32kb` limit, then mounts all three routers under `/api`.
4. `index.js` provides the static allowlist, origin checks and final JSON error handler.
5. The login route sets `res.cookie(sessionCookie.name, token, sessionCookie.options)` after session creation.

Add `PUBLIC_URL` to `.env.example`. It provides the externally visible origin and path, including the trailing slash.

### HTTP contracts

The four teammate endpoints remain exactly as assigned. The payloads below are proposed shared contracts because the handoff leaves their shapes unspecified. `handoff-ko.md:39-46,52-63`.

All bodies use JSON. All errors use `{ "error": "ERROR_CODE" }`.

| Owner | Endpoint | Request | Success |
|---|---|---|---|
| T | `POST /api/register` | `{username,password}` | `201 {user:{id,username}}` |
| T | `POST /api/login` | `{username,password}` | `200 {user:{id,username}}` plus cookie |
| T | `POST /api/runs` | `{character_id,floor_reached,kills,boss_kills,gold}` | `201 {id}` |
| T | `GET /api/ranking` | None | `200 {ranking:[{username,character_id,floor_reached,kills,boss_kills,gold,ended_at}]}` |
| S | `GET /api/progress` | None | `200 {user:{id,username},revision,progress}` |
| S | `PUT /api/progress` | `{revision,progress}` | `200 {revision,updatedAt}` |
| S | `POST /api/logout` | `{}` | `204`, clear cookie |

`GET /api/progress` doubles as the session check. For an authenticated account without a save, return `revision: 0, progress: null`.

All account-bound writes include `X-DD-User: <expected user id>`. Compare it against the authenticated session to prevent a stale tab writing into a newly logged-in account. The cookie alone determines authorization.

Use `400 INVALID_INPUT`, `401 UNAUTHENTICATED`, `409 USERNAME_TAKEN`, `409 REVISION_CONFLICT`, `409 ACCOUNT_CHANGED`, `429 RATE_LIMITED` and `503 SERVICE_UNAVAILABLE` as applicable. Return generic `401 INVALID_CREDENTIALS` on login failure.

The complete `progress` object uses the existing client naming:

```json
{
  "soulShards": 0,
  "totalKills": 0,
  "totalBosses": 0,
  "runs": 0,
  "highestFloor": 1,
  "rebirths": 0,
  "totalSynergies": 0,
  "upgrades": {"vitality": 0, "might": 0, "fortune": 0, "ward": 0},
  "unlockedCharacters": ["knight"],
  "discoveredRelics": [],
  "discoveredEnemies": [],
  "discoveredBosses": [],
  "discoveredEvents": [],
  "unlockedAchievements": []
}
```

Registration leaves the user logged out. Ranking returns the best **single run** per user, ordered by floor descending, kills descending, then run ID ascending for stable ties. Limit the result to 50. Separate `MAX()` calls could combine values from different runs.

### Atomic progression saves

1. Validate the entire snapshot before opening the transaction.
2. For revision `0`, insert the parent row at revision `1`. A duplicate parent means another device already initialized it.
3. Otherwise update the parent with `WHERE user_id = ? AND revision = ?`, incrementing the revision. Zero affected rows means conflict.
4. Replace that user's upgrade and unlock rows within the same transaction.
5. Commit and return the new revision. Roll back on failure and always release the connection.

Read the three tables in one consistent transaction so the response cannot combine different revisions. The dataset is small enough for full replacement. [MySQL consistent reads](https://dev.mysql.com/doc/refman/8.4/en/innodb-consistent-read.html)

### Cookies and deployment

| Setting | Local development | VPS |
|---|---|---|
| `PUBLIC_URL` | `http://localhost:3000/` | `https://<host>/dungeon/` |
| Cookie name | `dd_sid` | `dd_sid` |
| Path | `/` | `/dungeon/` |
| `HttpOnly` | `true` | `true` |
| `SameSite` | `Lax` | `Lax` |
| `Secure` | `false` | `true` |
| Domain | Omitted | Omitted |
| Browser lifetime | Session cookie | Session cookie |
| Server expiry | 8 hours absolute | 8 hours absolute |

Clear cookies with matching options. Generate 32 random bytes using Node crypto, encode as hex, and store only the SHA-256 digest. Validate expiry on every lookup. Periodically remove expired rows. [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) · [Express cookie API](https://expressjs.com/en/5x/api/response/)

Use relative client URLs such as `fetch("api/progress")` with same-origin credentials. Keep the existing relative asset paths. `index.html:8,17,207-216`.

Caddy should redirect `/dungeon` to `/dungeon/`, then use `handle_path /dungeon/*` to proxy to `127.0.0.1:3000`. Express continues receiving `/api/...` and `/js/...` internally. [Caddy handle_path](https://caddyserver.com/docs/caddyfile/directives/handle_path)

## 4. Client synchronization

### Startup and account state

Keep `loadMetaProgress()` synchronous. It initializes the global `metaProgress` immediately, and progression renders during script evaluation. Making it asynchronous would affect existing callers. `js/progression.js:33-60,353-354`.

Use four explicit client states: `guest`, `loading`, `account`, `conflict`.

1. Load guest progress immediately and render the menu.
2. Start `GET api/progress` asynchronously with a three-second timeout.
3. On `401` or network failure, remain in guest mode. Distinguish offline status from signed-out status.
4. On success, install account progress only while still at the menu and before any guest interaction. Otherwise offer an explicit account switch.
5. Reset `selectedCharacterId` to `knight`, refresh unlocks, rerender the menu and refresh the resume button.

Never replace `metaProgress` during a running game. Guard delayed responses with a client account-generation number that changes on login and logout.

### Guest versus account saves

| Situation | Recommended behavior |
|---|---|
| Guest plays | Keep writing `dungeonDescentMetaV1` synchronously. |
| First login, empty account | Offer **Import guest progress** or **Start fresh**. Save the chosen snapshot with revision `0`. |
| Existing account | Load its server snapshot. Preserve the guest save untouched. |
| Account plays | Keep progress in memory and send versioned snapshots to the server. |
| Logout | Restore the untouched guest save and clear account-specific state. |

Do not automatically add counters, merge achievement rewards or take maximum upgrade levels. Rebirth deliberately resets upgrades, and purchases spend shards. A naïve merge can undo those actions. `js/progression.js:291-318`.

Guest saves are scoped to the browser origin. Changing from a previous local server or port to the VPS will not transfer them automatically. [MDN localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage)

### Saving and conflicts

Route existing `saveMetaProgress()` calls through the current mode. Keep guest writes synchronous. Account writes mark the snapshot dirty and schedule a save after 750 ms.

Allow one progress request in flight. If further changes occur, send the latest snapshot after acknowledgement. Flush immediately after purchases, rebirth and game over.

This matters because discoveries and achievements can trigger several saves during one action. `js/progression.js:216-245,320-336`, `js/enemy.js:75-97`.

On `409 REVISION_CONFLICT`, stop automatic uploads. Retrieve the current server snapshot, show both summaries and recommend loading the server copy. Allow an explicit overwrite only after confirmation using the latest revision.

If an acknowledgement is lost, fetch the server snapshot before retrying. Matching contents mean the previous write succeeded.

### Offline behavior and shared school PCs

- Guest play remains completely independent of the API once the game assets have loaded.
- An already authenticated player can continue during an outage. Retain the dirty account snapshot in memory and show an unsaved indicator.
- Retry on reconnection using the original revision. Warn before closing a tab with unsaved account changes. Closing it can lose those changes.
- On logout, flush pending progress first. Offer retry or explicitly discard unsaved changes. Revoke the session, clear the cookie and account checkpoint, invalidate pending requests, then restore guest mode.
- If offline logout fails, clear the local account display immediately and warn that server logout remains incomplete. JavaScript cannot remove an `HttpOnly` cookie. Retry revocation when connectivity returns.

Never copy account progress into the guest key or store passwords or session tokens in browser storage.

### Active-run checkpoints

`dungeonDescentActiveRunV1` is a **local resume checkpoint**. Its current payload version is `3`, despite the key ending in `V1`. It contains floor, currency, kills, experience, player properties, enemies, items, relic IDs and a timestamp. `js/game.js:59,1384-1395`.

It saves at run start, floor transitions and every 600 eligible game-loop frames. Resume accepts versions 1–3 and restores the current floor or advances a pending transition. Game over removes the checkpoint. `js/game.js:409-453,999-1004,1173-1178,1402-1436,1593-1601`.

Keep the guest key unchanged. For accounts use `sessionStorage` under `dungeonDescentActiveRunV1:<userId>`. Route every checkpoint read, write and removal through one storage helper. Clear account checkpoints on logout.

Two existing details need attention:

- The resume button starts hidden, and startup does not call `updateResumeButton()`. Call it during startup and every account switch. `index.html:175`, `js/game.js:1397-1401,1613-1620`.
- The pause menu calls `returnToMainMenu()` directly, although `saveAndReturnToMenu()` exists. Connect the button to the saving wrapper to avoid losing changes since the last checkpoint. `index.html:136`, `js/game.js:248-269`.

Cross-device mid-run resume is outside this design.

### Finished-run reporting

Use the existing `gameOver()` guard and capture the values before restart can reset them. `js/game.js:999-1025,1031-1050`.

```text
character_id  ← player.characterId
floor_reached ← floor
kills         ← kills
boss_kills    ← bossKillsThisRun
gold          ← gold
```

`gold` means remaining gold. `kills` includes bosses. `js/game.js:866-873,1481-1485`.

Keep `recordRunProgress()` responsible for permanent rewards. Independently submit one `POST api/runs` for account runs. Never increment permanent counters again on the server.

The fixed `runs` table has no submission identifier. Avoid automatic retries after an ambiguous network failure because the first insert may have succeeded. Show ranking submission status separately from progress saving. Guest runs remain unranked.

## 5. Security priorities

1. **Allowlist public files.** Serve `/` and `/index.html` explicitly. Mount only `js/`, `css/`, `images/` and `sounds/` as static directories. Never expose the repository root. Deny dotfiles and return JSON 404s for unknown API routes.
2. **Protect account access.** Use parameterized queries, a restricted MySQL application account, bcrypt, generic login failures and login throttling. Reject passwords exceeding bcrypt's 72-byte input limit. [Express security guidance](https://expressjs.com/en/advanced/best-practice-security/) · [bcrypt documentation](https://github.com/kelektiv/node.bcrypt.js/blob/master/README.md)
3. **Protect browser requests.** Enforce the configured public origin on state-changing requests, require JSON bodies and avoid permissive CORS. Render usernames with `textContent`. Use `Cache-Control: no-store` on private responses. [OWASP CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
4. **Validate progression and scores.** Require bounded nonnegative integers, floor ≥ 1, boss kills ≤ kills, known IDs, unique unlocks and valid upgrade levels. Reject unknown fields. The current client spreads saved properties into its defaults, so server validation must use an explicit allowlist. `js/progression.js:37-51`.
5. **Keep the trust boundary honest.** Client-reported scores remain forgeable. Disable account synchronization and ranking submission during `?debug` sessions, which currently permit direct currency changes and floor jumps. `js/debug.js:1-3,51-57`.

The VPS should expose Caddy publicly and keep Node and MySQL private. Only host trusted applications on the same origin. A cookie path does not provide full isolation between applications. [MDN Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)

## 6. Build order and verification

These are proposed verification steps. None have been executed.

| Step | Work | Dependency | Verify |
|---|---|---|---|
| 1 | Agree on async calls and JSON contracts | Independent | Existing synchronous stub works with both awaited calls. |
| 2 | Write `schema-progress.sql` | Independent with a disposable matching `users` fixture | Create tables, test duplicate keys, invalid levels and cascading deletion. |
| 3 | Build `account.js` and separate guest storage | Independent | Simulate failed API requests. Guest purchases, refresh and rebirth retain their values. |
| 4 | Scope active-run checkpoints and fix resume startup | Independent | Reload mid-run, resume, switch identities and confirm checkpoints stay separated. |
| 5 | Implement real `auth.js` | Independent with a test pool and fixture | Valid, invalid, expired and revoked tokens produce the expected user IDs or `null`. |
| 6 | Implement progress GET, PUT and logout | Independent with fixtures | Round-trip every field. Force a child insert failure and confirm the old snapshot survives. |
| 7 | Integrate teammate's schema, pool, login and Express entry point | Requires T | Register, login, restore on refresh, logout and confirm subsequent progress requests return `401`. |
| 8 | Integrate run reporting and ranking | Requires T | Finish two runs, confirm two rows and one best ranking entry. Check duplicate game-over calls. |
| 9 | Exercise concurrent and offline behavior | Integrated | Two clients save the same revision. Exactly one succeeds. Disconnect the API and verify guest isolation. |
| 10 | Verify static boundaries and reverse proxy | Integrated, local first | Confirm game assets load under `/dungeon/`, cookie flags match, and `/server/auth.js`, `/.env`, `/server/schema.sql` return no file contents. |

Use the local Express server for functional testing before introducing Caddy. Test the prefix locally before moving to the VPS.

## 7. Owner decisions

| Decision | Recommendation |
|---|---|
| First-login migration | Explicit import into an empty account only. Preserve the guest save. |
| Concurrent device conflict | Reject stale writes and default to loading the server snapshot. |
| Shared-PC persistence | Eight-hour server sessions, session cookies and memory-only account progress between saves. |
| Offline score delivery | Accept occasional missing ranking entries. Avoid duplicate submissions without a unique run identifier. |
| Ranking presentation | Top 50 users, one best run each, clearly identified as client-reported records. |

**Deliberately excluded:** JWTs, Redis, an ORM, a frontend framework, a build pipeline, automatic save merging, persistent offline upload queues, cloud checkpoints, anti-cheat and a separate deployment service.

The highest-priority coordination item is the **two awaited auth calls**. Everything through step 6 can proceed without waiting for the teammate's completed backend.