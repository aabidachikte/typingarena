import { useEffect, useState } from 'react';
import {
  Code2,
  Eye,
  Keyboard,
  Play,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import type {
  CodeLanguage,
  PassageDifficulty,
  PassageMode,
  PlayerRole,
  RoomSettings,
} from '../types';
import type { ConnectionState } from '../hooks/useArenaSocket';

interface HomeLobbyProps {
  initialRoomCode: string;
  connectionState: ConnectionState;
  errorMsg: string | null;
  onCreateRoom: (
    name: string,
    settings: Partial<RoomSettings>,
    role: PlayerRole
  ) => void;
  onJoinRoom: (code: string, name: string, role: PlayerRole) => void;
}

interface RoomPreview {
  code: string;
  phase: string;
  playerCount: number;
  settings: RoomSettings;
  roundNumber: number;
}

const LANGUAGES: Array<{ value: CodeLanguage | 'any'; label: string }> = [
  { value: 'any', label: 'Any Language' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'python', label: 'Python' },
  { value: 'rust', label: 'Rust' },
  { value: 'go', label: 'Go' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'sql', label: 'SQL' },
];

export function extractRoomCode(input: string): string {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/[?&]room=([A-Za-z0-9]{6})/i);
  if (urlMatch?.[1]) return urlMatch[1].toUpperCase();
  const pathMatch = trimmed.match(/\/room\/([A-Za-z0-9]{6})/i);
  if (pathMatch?.[1]) return pathMatch[1].toUpperCase();
  return trimmed
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function HomeLobby({
  initialRoomCode,
  connectionState,
  errorMsg,
  onCreateRoom,
  onJoinRoom,
}: HomeLobbyProps) {
  const [name, setName] = useState(
    () => window.localStorage.getItem('typingarena_name') ?? ''
  );
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [mode, setMode] = useState<PassageMode>('english');
  const [language, setLanguage] = useState<CodeLanguage | 'any'>('any');
  const [difficulty, setDifficulty] = useState<PassageDifficulty | 'any'>(
    'any'
  );
  const [joinAsSpectator, setJoinAsSpectator] = useState(false);
  const [roomPreview, setRoomPreview] = useState<RoomPreview | null>(null);

  useEffect(() => {
    window.localStorage.setItem('typingarena_name', name);
  }, [name]);

  useEffect(() => {
    if (joinCode.length !== 6) {
      setRoomPreview(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/rooms/${joinCode}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RoomPreview | null) => {
        if (!cancelled) setRoomPreview(data);
      })
      .catch(() => {
        if (!cancelled) setRoomPreview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [joinCode]);

  const effectiveName = name.trim() || 'Player';
  const isConnected = connectionState === 'connected';

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateRoom(
      effectiveName,
      { mode, language, difficulty },
      'racer'
    );
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.length !== 6) return;
    onJoinRoom(
      joinCode,
      effectiveName,
      joinAsSpectator ? 'spectator' : 'racer'
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {/* Hero Header */}
      <header
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          paddingTop: 12,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 12,
                background: 'linear-gradient(135deg, #00f5d4, #38bdf8)',
                color: '#061217',
                display: 'grid',
                placeItems: 'center',
                boxShadow: '0 8px 24px rgba(0, 245, 212, 0.25)',
              }}
            >
              <Keyboard size={22} strokeWidth={2.4} />
            </div>
            <div>
              <h1
                className="brand-title"
                style={{ margin: 0, fontSize: '1.85rem', lineHeight: 1.1 }}
              >
                TypingArena
              </h1>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.85rem',
                  color: 'var(--text-secondary)',
                }}
              >
                Server-authoritative multiplayer typing races over WebSockets
              </p>
            </div>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 12px',
              borderRadius: 999,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              fontSize: '0.78rem',
              color: isConnected ? '#4ade80' : '#ffd166',
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: isConnected ? '#4ade80' : '#ffd166',
                boxShadow: isConnected ? '0 0 8px #4ade80' : 'none',
              }}
            />
            {isConnected ? 'Arena Socket Online' : 'Connecting to Server...'}
          </div>
        </div>
      </header>

      {/* Shared Callsign Field */}
      <section
        className="glass-panel"
        style={{
          padding: '18px 22px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Sparkles size={18} color="#00f5d4" />
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>
              Your Racer Callsign
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Displayed on the live track, ghost cursors, and leaderboard
            </div>
          </div>
        </div>
        <div style={{ minWidth: 240, flex: '0 1 300px' }}>
          <input
            className="input-field"
            type="text"
            maxLength={20}
            placeholder="e.g. NeoType"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Player Callsign"
          />
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            borderRadius: 12,
            background: 'rgba(255, 92, 119, 0.14)',
            border: '1px solid rgba(255, 92, 119, 0.35)',
            color: '#ffb3c1',
            fontSize: '0.9rem',
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* Two-Column Action Cards */}
      <div
        className="grid-two-col"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 20,
        }}
      >
        {/* Create Room */}
        <form
          onSubmit={handleCreate}
          className="glass-panel"
          style={{
            padding: 24,
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Zap size={20} color="#00f5d4" />
            <h2
              className="brand-title"
              style={{ margin: 0, fontSize: '1.2rem' }}
            >
              Create a Race Room
            </h2>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label
              style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}
            >
              Arena Mode
            </label>
            <div className="pill-group" style={{ width: 'fit-content' }}>
              <button
                type="button"
                className={`pill-btn ${mode === 'english' ? 'active' : ''}`}
                onClick={() => setMode('english')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Keyboard size={14} /> English Prose
                </span>
              </button>
              <button
                type="button"
                className={`pill-btn ${mode === 'code' ? 'active' : ''}`}
                onClick={() => setMode('code')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Code2 size={14} /> Code Mode
                </span>
              </button>
            </div>
          </div>

          {mode === 'code' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label
                htmlFor="code-lang-select"
                style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}
              >
                Programming Language
              </label>
              <select
                id="code-lang-select"
                className="input-field"
                value={language}
                onChange={(e) =>
                  setLanguage(e.target.value as CodeLanguage | 'any')
                }
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang.value} value={lang.value}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label
              style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}
            >
              Difficulty
            </label>
            <div className="pill-group" style={{ width: 'fit-content' }}>
              {(['any', 'casual', 'standard', 'intense'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`pill-btn ${difficulty === d ? 'active' : ''}`}
                  onClick={() => setDifficulty(d)}
                  style={{ textTransform: 'capitalize' }}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 'auto', paddingTop: 8 }}>
            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={!isConnected}
            >
              <Play size={16} /> Create Arena & Get 6-Char Code
            </button>
          </div>
        </form>

        {/* Join Room */}
        <form
          onSubmit={handleJoin}
          className="glass-panel"
          style={{
            padding: 24,
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Users size={20} color="#38bdf8" />
            <h2
              className="brand-title"
              style={{ margin: 0, fontSize: '1.2rem' }}
            >
              Join via Room Code or Link
            </h2>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label
              htmlFor="room-code-input"
              style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}
            >
              6-Character Code (or paste invite URL)
            </label>
            <input
              id="room-code-input"
              className="input-field mono"
              style={{
                fontSize: '1.25rem',
                letterSpacing: '0.2em',
                textAlign: 'center',
                fontWeight: 700,
              }}
              placeholder="A7K9P2"
              value={joinCode}
              onChange={(e) => setJoinCode(extractRoomCode(e.target.value))}
            />
          </div>

          {roomPreview && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 10,
                background: 'rgba(56, 189, 248, 0.1)',
                border: '1px solid rgba(56, 189, 248, 0.25)',
                fontSize: '0.82rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>
                Round #{roomPreview.roundNumber} ·{' '}
                <strong style={{ textTransform: 'capitalize' }}>
                  {roomPreview.settings.mode}
                </strong>
              </span>
              <span style={{ color: '#38bdf8', fontWeight: 600 }}>
                {roomPreview.playerCount} online · {roomPreview.phase}
              </span>
            </div>
          )}

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              cursor: 'pointer',
              fontSize: '0.88rem',
              color: 'var(--text-secondary)',
              padding: '8px 12px',
              borderRadius: 10,
              background: 'rgba(7, 9, 14, 0.55)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <input
              type="checkbox"
              checked={joinAsSpectator}
              onChange={(e) => setJoinAsSpectator(e.target.checked)}
              style={{ accentColor: '#38bdf8' }}
            />
            <Eye size={16} color="#38bdf8" />
            <span>Join in Live Spectator Mode (watch ghost cursors live)</span>
          </label>

          <div style={{ marginTop: 'auto', paddingTop: 8 }}>
            <button
              type="submit"
              className="btn"
              style={{
                width: '100%',
                borderColor: 'rgba(56, 189, 248, 0.4)',
                background: 'rgba(56, 189, 248, 0.14)',
                color: '#7dd3fc',
              }}
              disabled={!isConnected || joinCode.length !== 6}
            >
              {joinAsSpectator ? (
                <>
                  <Eye size={16} /> Spectate Room {joinCode || '------'}
                </>
              ) : (
                <>
                  <Users size={16} /> Enter Arena {joinCode || '------'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Feature Highlights */}
      <footer
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 14,
          color: 'var(--text-secondary)',
          fontSize: '0.82rem',
        }}
      >
        <div className="glass-panel" style={{ padding: '14px 16px' }}>
          <strong style={{ color: 'var(--text-primary)' }}>
            Throttled WS Telemetry
          </strong>
          <div style={{ marginTop: 4 }}>
            Client batches rapid keystrokes on a 120ms cadence with instant finish
            flush.
          </div>
        </div>
        <div className="glass-panel" style={{ padding: '14px 16px' }}>
          <strong style={{ color: 'var(--text-primary)' }}>
            Colored Ghost Cursors
          </strong>
          <div style={{ marginTop: 4 }}>
            Watch rivals&apos; real-time carets race across the exact shared text.
          </div>
        </div>
        <div className="glass-panel" style={{ padding: '14px 16px' }}>
          <strong style={{ color: 'var(--text-primary)' }}>
            Code Mode Snippets
          </strong>
          <div style={{ marginTop: 4 }}>
            TypeScript, Python, Rust, Go, JS, and SQL with auto-indent on Enter.
          </div>
        </div>
      </footer>
    </div>
  );
}
