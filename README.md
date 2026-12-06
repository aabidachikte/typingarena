# TypingArena

**A real-time, server-authoritative multiplayer typing race arena built with TypeScript, React, Express, and WebSockets.**

Players create or join private race rooms using an unambiguous 6-character code or shareable URL, race head-to-head through synchronized English prose or real programming snippets (**Code Mode**), watch rivals' **colored ghost cursors** sprint across the text in real time, and compete for official server-recorded finish times.

---

## Table of Contents

1. [Key Features](#key-features)
2. [Architecture & Project Layout](#architecture--project-layout)
3. [Server-Authoritative Race Lifecycle](#server-authoritative-race-lifecycle)
4. [WebSocket & HTTP Protocol Reference](#websocket--http-protocol-reference)
5. [Engineering Highlights](#engineering-highlights)
6. [Getting Started](#getting-started)
7. [Testing & Verification](#testing--verification)
8. [Configuration & Environment](#configuration--environment)
9. [License](#license)

---

## Key Features

### Core Multiplayer Engine
- **6-Character Room Codes & Shareable Links**: Rooms are assigned unambiguous uppercase codes (excluding visually ambiguous characters such as `0`/`O` and `1`/`I`) alongside one-click copyable invite links (`/?room=CODE`). Joining by URL auto-populates the join screen and fetches live room metadata (`/api/rooms/:code`).
- **Live WebSocket Progress Sync**: Real-time broadcast of every racer's progress percentage, net WPM, raw WPM, accuracy, error count, and placement across all connected clients.
- **Server-Authoritative Race Lifecycle**: All phase transitions (`lobby` → `countdown` → `racing` → `finished`), 3-2-1 countdown ticks, race start timestamps, and official finish durations (`elapsedMs`) are governed exclusively by the server.
- **Graceful Disconnect Handling & Host Migration**:
  - If a racer disconnects mid-race, their lane remains visible on the track and post-race leaderboard marked `Disconnected` instead of disappearing.
  - If no active racers remain in a race after a disconnect, the room transitions cleanly to `finished`.
  - If the room host leaves during any phase, host privileges are automatically promoted to the earliest-joined connected participant (prioritizing racers).
- **Post-Race Leaderboard & Multi-Round Flow**: Ranked podium table displaying official server time, net/raw WPM, accuracy, and errors, with one-click **Play Next Round** support that rotates to a fresh passage while keeping the lobby intact.

### Advanced Capabilities
- **Throttled Client-to-Server Sync (~8.3 Hz)**: Instead of emitting a WebSocket frame on every keystroke, `useArenaSocket` batches rapid keystrokes inside a `120ms` trailing throttle window—while flushing **immediately** upon race completion so official finish timestamps incur zero artificial delay. A live telemetry pill in the arena displays real-time RTT latency and frame reduction savings (`keys → WS frames`).
- **Code Mode (6 Languages)**: Race through curated programming snippets in **TypeScript, Python, Rust, Go, JavaScript, and SQL** alongside English prose passages, complete with monospace IDE layout, line-number gutters, visible `↵` newline indicators, and smart `Enter` auto-indentation across leading spaces.
- **Colored Ghost Cursors**: Each racer is assigned a distinct high-contrast color. Other racers' live `cursorIndex` positions render directly inside the shared passage text as colored vertical carets with floating name tags.
- **Live Spectator Mode**: Join any room explicitly as a spectator (or get automatically routed to spectator mode when joining an in-progress race) to watch live progress lanes, countdowns, and ghost cursors without blocking start/finish conditions. Spectators can switch to Racer between rounds.

---

## Architecture & Project Layout

```mermaid
flowchart LR
  subgraph Client["React + Vite Client"]
    UI["HomeLobby / RaceRoom / TypingPassage"]
    Engine["useTypingEngine (Error Buffer + Code Auto-Indent)"]
    SocketHook["useArenaSocket (120ms Throttle + Instant Finish Flush)"]
    UI --> Engine --> SocketHook
  end

  subgraph Server["Node.js + Express + ws Server"]
    HTTP["REST API (/api/health, /api/rooms/:code, /api/passages)"]
    WS["wsHandler (JSON Validation, Heartbeat, Room Pub/Sub)"]
    RM["RoomManager (State Machine, Timers, Host Migration)"]
    Metrics["metrics.ts (Authoritative WPM, Accuracy, Completion Guard)"]
    WS --> RM --> Metrics
  end

  SocketHook <-->|"Full-Duplex WebSocket (/ws)"| WS
  UI -->|"Room Preview Fetch"| HTTP
```

### Directory Structure

```text
typingarena/
├── client/
│   ├── index.html                        # App shell & typography (Space Grotesk, Inter, JetBrains Mono)
│   └── src/
│       ├── App.tsx                       # URL room-code hydration & view routing
│       ├── index.css                     # Dark arena styling, animations, ghost cursor layers
│       ├── types.ts                      # Client re-export of shared protocol types
│       ├── hooks/
│       │   ├── useArenaSocket.ts         # WebSocket lifecycle, RTT ping, 120ms progress throttling
│       │   └── useTypingEngine.ts        # Keystroke validation, typo buffer, Code Mode auto-indent
│       └── components/
│           ├── HomeLobby.tsx             # Room creation, 6-char/URL join, spectator opt-in, live preview
│           ├── RaceRoom.tsx              # Arena container, shareable links, host controls, role switcher
│           ├── RaceTrack.tsx             # Real-time racer lanes, WPM/accuracy readouts, spectator list
│           ├── TypingPassage.tsx         # Passage text, local caret, colored ghost cursors, code gutter
│           ├── CountdownBanner.tsx       # Server-synchronized 3-2-1-GO banner
│           ├── Leaderboard.tsx           # Official post-race standings & next-round controls
│           └── TelemetryPill.tsx         # RTT latency & WebSocket throttle efficiency readout
├── server/
│   ├── index.ts                          # Express HTTP server, SPA static serving, createArenaServer()
│   ├── roomManager.ts                    # Authoritative room registry, finite state machine, cleanup TTL
│   ├── wsHandler.ts                      # WebSocket message router, error handling, 25s ping/pong heartbeat
│   └── metrics.ts                        # Server-side WPM, raw WPM, accuracy, clamping & leaderboard ranking
├── shared/
│   ├── types.ts                          # Shared TypeScript interfaces for client/server WS protocol
│   └── passages.ts                       # Curated English prose & multi-language Code Mode snippet bank
├── tests/
│   ├── metrics.test.ts                   # Unit tests for WPM/accuracy math, completion guard & ranking
│   ├── roomManager.test.ts               # State machine tests (codes, auto-start, disconnects, host migration)
│   └── wsIntegration.test.ts             # Multi-client WebSocket integration tests (racers + spectator)
├── package.json
├── tsconfig.json
├── tsconfig.server.json
└── vite.config.ts
```

---

## Server-Authoritative Race Lifecycle

Rooms follow a strict server-controlled finite state machine:

```text
  [lobby] ──(2+ racers ready OR host start_race)──▶ [countdown (3..2..1)]
     ▲                                                        │
     │                                             (3s server timer elapsed)
     │                                                        ▼
  (next_round) ◀────────────── [finished] ◀─────────── [racing]
                                             (all active racers finish or disconnect)
```

| Phase | Allowed Actions | Server Guarantees |
| :--- | :--- | :--- |
| **`lobby`** | Ready/unready, switch role (`racer` ↔ `spectator`), host mode/language/difficulty/passage changes | Changing passage or settings resets all `ready` flags so every player confirms on the same text. |
| **`countdown`** | Spectators may join; typing remains locked | Server emits `countdown_tick` (`3`, `2`, `1`) anchored to `targetAt`. |
| **`racing`** | Racers submit throttled `progress_update` payloads; late joiners become spectators | Server computes `wpm`, `rawWpm`, `accuracy`, `progress`, validates `cursorIndex === length`, and records official `elapsedMs`. |
| **`finished`** | View official leaderboard; host or racers trigger `next_round`; spectators may switch to Racer | Disconnected players from the finished round are pruned when advancing to `Round N+1`. |

---

## WebSocket & HTTP Protocol Reference

### REST Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Returns `{ status: "ok", activeRooms, passagesCount, timestamp }` |
| `GET` | `/api/passages` | Lists all built-in English and Code Mode passages |
| `GET` | `/api/rooms/:code` | Lightweight room preview (`code`, `phase`, `settings`, `playerCount`, `roundNumber`) |

### WebSocket Endpoint (`/ws`)

#### Client → Server Messages

| Message `type` | Payload Fields | Purpose |
| :--- | :--- | :--- |
| `create_room` | `name`, `role?`, `settings?` | Creates a new room and assigns sender as Host |
| `join_room` | `code`, `name`, `role?` | Joins an existing 6-char room code (auto-spectates if race is active) |
| `set_ready` | `ready` | Toggles racer readiness; auto-starts countdown when 2+ racers are all ready |
| `start_race` | — | Host-triggered countdown start (supports solo practice or immediate multiplayer start) |
| `update_settings` | `settings`, `passageId?` | Host updates `mode`, `language`, `difficulty`, or shuffles the passage |
| `switch_role` | `role` | Switches between `racer` and `spectator` in `lobby` or `finished` phases |
| `progress_update` | `cursorIndex`, `correctChars`, `totalKeystrokes`, `correctKeystrokes`, `errors`, `completed` | Throttled progress telemetry during `racing` |
| `next_round` | — | Transitions a `finished` room back to `lobby` with a fresh passage |
| `ping` | `clientTime` | Application-level RTT latency probe |

#### Server → Client Messages

| Message `type` | Payload Summary |
| :--- | :--- |
| `welcome` | `{ playerId, room }` sent to the joining/creating client |
| `room_state` | Full `RoomSnapshot` broadcast on membership, settings, or phase changes |
| `countdown_tick` | `{ code, remaining, targetAt, serverTime }` during `countdown` |
| `race_started` | `{ code, startedAt, serverTime }` unlocking client input |
| `player_progress` | Compact delta update (`playerId`, `cursorIndex`, `progress`, `wpm`, `rawWpm`, `accuracy`, `errors`, `status`, `placement`, `finishedAt`, `elapsedMs`) |
| `race_finished` | Final `RoomSnapshot` with official server placements and elapsed times |
| `error` | Structured `{ code, message }` error payload |
| `pong` | `{ clientTime, serverTime }` RTT response |

---

## Engineering Highlights

1. **Strict Error-Buffer Typing Mechanics**: Rather than advancing progress on mistyped characters, `useTypingEngine` tracks a contiguous `correctPrefix` plus an uncorrected typo tail (up to 8 characters) highlighted in crimson. Racers must press `Backspace` (or `Alt/Ctrl+Backspace` to clear the entire typo tail) before advancing, ensuring `cursorIndex` and ghost cursors stay deterministic and eliminating blind keymashing.
2. **Server-Side Anti-Inflation & Completion Verification**: `computeServerMetrics` clamps `cursorIndex` and `correctChars` to `[0, passageLength]`, prevents sub-second WPM spikes via a `500ms` floor while racing, and refuses to mark a player `finished` unless `completed === true` **and** both `correctChars` and `cursorIndex` equal the exact passage length.
3. **Automatic Empty-Room Cleanup**: When all connected participants leave a room, `RoomManager` schedules a `60s` grace timer (`emptyRoomGraceMs`) before disposing the room and clearing its timers, allowing accidental page refreshes without leaking memory.

---

## Getting Started

### Prerequisites
- **Node.js** `>= 20` (tested on `v24.13.1`)
- **npm** `>= 10` (tested on `11.8.0`)

### 1. Clone & Install

```bash
git clone https://github.com/aabidachikte/typingarena.git
cd typingarena
npm install
```

### 2. Development Mode (Hot Reload)

Starts both the Express/WebSocket server (`:3001`) and the Vite React dev server (`:5173`, proxying `/api` and `/ws`):

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in two browser tabs (or share the generated invite link) to race in real time.

### 3. Production Build & Serve

Builds the Vite frontend bundle to `dist/client` and compiles the TypeScript server to `dist/server`, then serves everything from a single Node process:

```bash
npm run build
npm start
```

By default, the production server listens on `http://localhost:3001`.

---

## Testing & Verification

Run the automated test suite and static typechecks:

```bash
# Run unit tests + live multi-client WebSocket integration tests
npm test

# Run strict TypeScript typechecking for both client and server
npm run typecheck
```

### Test Coverage Summary
- **`tests/metrics.test.ts`**: Validates net/raw WPM math, accuracy rounding, premature completion rejection, exact completion detection, and leaderboard ranking (`placement` > active `progress` > `disconnected`).
- **`tests/roomManager.test.ts`**: Validates 6-char room creation, case-insensitive joins, `ROOM_NOT_FOUND` errors, 2+ racer auto-countdown, mid-race joiner spectator routing, mid-race disconnect preservation & race completion, host migration, and `next_round` cleanup.
- **`tests/wsIntegration.test.ts`**: Spins up a real HTTP + WebSocket server (`createArenaServer`), connects 2 racers and 1 spectator over live `ws` sockets, verifies REST health/preview routes, synced `race_started` events, ghost-cursor `player_progress` broadcasts, and official `race_finished` placements.

---

## Configuration & Environment

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `3001` | HTTP & WebSocket server listening port |
| `NODE_ENV` | `development` | Set to `production` to serve built static assets from `dist/client` |

---

## License

Licensed under the [Apache License 2.0](LICENSE).
