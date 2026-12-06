import type { Passage, RoomSettings } from './types.js';

export const PASSAGES: Passage[] = [
  // --- Standard English Passages ---
  {
    id: 'eng-velocity-1',
    mode: 'english',
    title: 'Flow State at the Keyboard',
    source: 'Typing Arena Originals',
    difficulty: 'casual',
    text: 'Speed comes from rhythm rather than force. When your fingers glide cleanly between familiar keys, accuracy builds its own momentum and the screen turns into pure thought.',
  },
  {
    id: 'eng-systems-2',
    mode: 'english',
    title: 'Distributed Clocks',
    source: 'Engineering Notes',
    difficulty: 'standard',
    text: 'In distributed systems, two machines rarely agree on the exact instant an event occurred. Instead of trusting local clocks, reliable protocols rely on logical ordering and a single authoritative source of truth.',
  },
  {
    id: 'eng-sockets-3',
    mode: 'english',
    title: 'Full-Duplex Streams',
    source: 'Network Chronicles',
    difficulty: 'standard',
    text: 'Before persistent sockets, browsers had to ask the server repeatedly whether anything new had happened. With WebSockets, a single handshake opens a two-way lane where updates arrive the millisecond they are born.',
  },
  {
    id: 'eng-cosmos-4',
    mode: 'english',
    title: 'Pale Blue Dot Reflection',
    source: 'Astronomy Essays',
    difficulty: 'casual',
    text: 'Look up at a clear night sky and every point of light tells an ancient story. Photons that left distant stars centuries ago cross vast emptiness just to meet your eyes tonight.',
  },
  {
    id: 'eng-craft-5',
    mode: 'english',
    title: 'Precision Engineering',
    source: 'Workshop Manifesto',
    difficulty: 'intense',
    text: 'Great software feels effortless only because dozens of tiny edge cases were handled quietly underneath. Every crisp animation, clear error state, and sub-millisecond response is a deliberate decision made long before launch.',
  },
  {
    id: 'eng-race-6',
    mode: 'english',
    title: 'The Final Straightaway',
    source: 'Trackside Dispatch',
    difficulty: 'intense',
    text: 'Nobody wins a sprint in the first ten characters; races are decided in the middle stretch when fatigue creeps in and a single mistyped semicolon or comma breaks your cadence. Breathe, look two words ahead, and finish strong.',
  },

  // --- Code Mode Snippets ---
  {
    id: 'code-ts-throttle',
    mode: 'code',
    language: 'typescript',
    title: 'Throttled Emitter',
    source: 'TypeScript',
    difficulty: 'standard',
    text: `export function throttle<T extends unknown[]>(
  fn: (...args: T) => void,
  waitMs: number
) {
  let lastRun = 0;
  return (...args: T) => {
    const now = Date.now();
    if (now - lastRun >= waitMs) {
      lastRun = now;
      fn(...args);
    }
  };
}`,
  },
  {
    id: 'code-py-lru',
    mode: 'code',
    language: 'python',
    title: 'Rate Window Counter',
    source: 'Python',
    difficulty: 'casual',
    text: `from collections import deque

def allow_request(hits: deque[float], now: float, limit: int = 5) -> bool:
    while hits and now - hits[0] > 1.0:
        hits.popleft()
    if len(hits) >= limit:
        return False
    hits.append(now)
    return True`,
  },
  {
    id: 'code-rs-state',
    mode: 'code',
    language: 'rust',
    title: 'Race State Machine',
    source: 'Rust',
    difficulty: 'intense',
    text: `pub enum RacePhase {
    Lobby,
    Countdown(u8),
    Racing { started_at: u64 },
    Finished,
}

impl RacePhase {
    pub fn is_active(&self) -> bool {
        matches!(self, RacePhase::Racing { .. })
    }
}`,
  },
  {
    id: 'code-go-hub',
    mode: 'code',
    language: 'go',
    title: 'Broadcast Channel Loop',
    source: 'Go',
    difficulty: 'standard',
    text: `func (h *Hub) Run() {
	for {
		select {
		case client := <-h.register:
			h.clients[client] = true
		case msg := <-h.broadcast:
			for client := range h.clients {
				client.send <- msg
			}
		}
	}
}`.replace(/\t/g, '  '),
  },
  {
    id: 'code-js-wpm',
    mode: 'code',
    language: 'javascript',
    title: 'Net WPM Calculator',
    source: 'JavaScript',
    difficulty: 'casual',
    text: `export function calculateWpm(correctChars, elapsedMs) {
  if (elapsedMs <= 0 || correctChars <= 0) {
    return 0;
  }
  const minutes = elapsedMs / 60000;
  return Math.round(correctChars / 5 / minutes);
}`,
  },
  {
    id: 'code-sql-leaderboard',
    mode: 'code',
    language: 'sql',
    title: 'Top Racers Query',
    source: 'SQL',
    difficulty: 'standard',
    text: `SELECT player_name, wpm, accuracy, elapsed_ms
FROM race_results
WHERE room_code = 'ARENA7'
  AND accuracy >= 95.0
ORDER BY elapsed_ms ASC, wpm DESC
LIMIT 10;`,
  },
];

export function selectPassage(
  settings: Partial<RoomSettings>,
  excludeId?: string
): Passage {
  const mode = settings.mode ?? 'english';
  const language = settings.language ?? 'any';
  const difficulty = settings.difficulty ?? 'any';

  let candidates = PASSAGES.filter((p) => p.mode === mode);

  if (mode === 'code' && language !== 'any') {
    const langFiltered = candidates.filter((p) => p.language === language);
    if (langFiltered.length > 0) {
      candidates = langFiltered;
    }
  }

  if (difficulty !== 'any') {
    const diffFiltered = candidates.filter((p) => p.difficulty === difficulty);
    if (diffFiltered.length > 0) {
      candidates = diffFiltered;
    }
  }

  if (candidates.length > 1 && excludeId) {
    const withoutPrev = candidates.filter((p) => p.id !== excludeId);
    if (withoutPrev.length > 0) {
      candidates = withoutPrev;
    }
  }

  const index = Math.floor(Math.random() * candidates.length);
  return candidates[index] ?? PASSAGES[0];
}
