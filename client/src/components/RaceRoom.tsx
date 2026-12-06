import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  Keyboard,
  Link2,
  Play,
  Shuffle,
  UserCheck,
} from 'lucide-react';
import type {
  CodeLanguage,
  PassageDifficulty,
  PassageMode,
  PlayerRole,
  ProgressPayload,
  RoomSettings,
  RoomSnapshot,
} from '../types';
import type { ConnectionState, ThrottleTelemetry } from '../hooks/useArenaSocket';
import { useTypingEngine } from '../hooks/useTypingEngine';
import { CountdownBanner } from './CountdownBanner';
import { Leaderboard } from './Leaderboard';
import { RaceTrack } from './RaceTrack';
import { TelemetryPill } from './TelemetryPill';
import { TypingPassage } from './TypingPassage';

interface RaceRoomProps {
  room: RoomSnapshot;
  playerId: string | null;
  connectionState: ConnectionState;
  latencyMs: number | null;
  clockOffsetMs: number;
  throttleStats: ThrottleTelemetry;
  errorMsg: string | null;
  onLeave: () => void;
  onSetReady: (ready: boolean) => void;
  onStartRace: () => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onSwitchRole: (role: PlayerRole) => void;
  onNextRound: () => void;
  onEmitProgress: (payload: ProgressPayload) => void;
}

export function RaceRoom({
  room,
  playerId,
  connectionState,
  latencyMs,
  clockOffsetMs,
  throttleStats,
  errorMsg,
  onLeave,
  onSetReady,
  onStartRace,
  onUpdateSettings,
  onSwitchRole,
  onNextRound,
  onEmitProgress,
}: RaceRoomProps) {
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const localPlayer = room.players.find((p) => p.id === playerId) ?? null;
  const localRole: PlayerRole = localPlayer?.role ?? 'racer';
  const isHost = Boolean(localPlayer?.isHost);
  const isReady = localPlayer?.status === 'ready';

  const { stats, handleKeyInput } = useTypingEngine({
    passage: room.passage,
    phase: room.phase,
    roundNumber: room.roundNumber,
    startedAt: room.startedAt,
    enabled: localRole === 'racer',
    onProgress: onEmitProgress,
  });

  const shareUrl = `${window.location.origin}/?room=${room.code}`;
  const activeRacers = room.players.filter(
    (p) => p.role === 'racer' && p.status !== 'disconnected'
  );

  const handleCopy = async (kind: 'code' | 'link') => {
    const value = kind === 'code' ? room.code : shareUrl;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Fallback ignored if clipboard permissions unavailable
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top Header Bar */}
      <header
        className="glass-panel"
        style={{
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onLeave}
            style={{ padding: '8px 12px' }}
          >
            <ArrowLeft size={15} /> Lobby
          </button>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 12px',
              borderRadius: 10,
              background: 'rgba(0, 245, 212, 0.08)',
              border: '1px solid rgba(0, 245, 212, 0.25)',
            }}
          >
            <span
              style={{
                fontSize: '0.72rem',
                textTransform: 'uppercase',
                color: 'var(--text-secondary)',
              }}
            >
              Room
            </span>
            <span
              className="mono"
              style={{
                fontWeight: 700,
                fontSize: '1.05rem',
                letterSpacing: '0.14em',
                color: '#00f5d4',
              }}
            >
              {room.code}
            </span>
            <button
              type="button"
              onClick={() => handleCopy('code')}
              title="Copy 6-character code"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                padding: 2,
                display: 'inline-flex',
              }}
            >
              {copiedType === 'code' ? (
                <Check size={14} color="#4ade80" />
              ) : (
                <Copy size={14} />
              )}
            </button>
          </div>

          <button
            type="button"
            className="btn"
            onClick={() => handleCopy('link')}
            style={{ padding: '7px 12px', fontSize: '0.82rem' }}
          >
            {copiedType === 'link' ? (
              <>
                <Check size={14} color="#4ade80" /> Invite Link Copied
              </>
            ) : (
              <>
                <Link2 size={14} /> Share Link
              </>
            )}
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <span
            className="mono"
            style={{
              fontSize: '0.78rem',
              padding: '5px 10px',
              borderRadius: 999,
              background: 'rgba(148, 163, 184, 0.1)',
              color: 'var(--text-secondary)',
            }}
          >
            Round #{room.roundNumber} · {room.phase.toUpperCase()}
          </span>

          <TelemetryPill
            connectionState={connectionState}
            latencyMs={latencyMs}
            throttleStats={throttleStats}
          />
        </div>
      </header>

      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: '10px 16px',
            borderRadius: 10,
            background: 'rgba(255, 92, 119, 0.14)',
            border: '1px solid rgba(255, 92, 119, 0.35)',
            color: '#ffb3c1',
            fontSize: '0.88rem',
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* Lobby Configuration & Ready Bar */}
      {room.phase === 'lobby' && (
        <section
          className="glass-panel"
          style={{
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 14,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            {/* Role Toggle */}
            <div className="pill-group">
              <button
                type="button"
                className={`pill-btn ${localRole === 'racer' ? 'active' : ''}`}
                onClick={() => onSwitchRole('racer')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <UserCheck size={13} /> Racer
                </span>
              </button>
              <button
                type="button"
                className={`pill-btn ${
                  localRole === 'spectator' ? 'active' : ''
                }`}
                onClick={() => onSwitchRole('spectator')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Eye size={13} /> Spectator
                </span>
              </button>
            </div>

            {/* Host Mode & Passage Controls */}
            {isHost && (
              <>
                <div className="pill-group">
                  <button
                    type="button"
                    className={`pill-btn ${
                      room.settings.mode === 'english' ? 'active' : ''
                    }`}
                    onClick={() =>
                      onUpdateSettings({ mode: 'english' as PassageMode })
                    }
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Keyboard size={13} /> English
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`pill-btn ${
                      room.settings.mode === 'code' ? 'active' : ''
                    }`}
                    onClick={() =>
                      onUpdateSettings({ mode: 'code' as PassageMode })
                    }
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Code2 size={13} /> Code Mode
                    </span>
                  </button>
                </div>

                {room.settings.mode === 'code' && (
                  <select
                    className="input-field"
                    style={{ width: 'auto', padding: '7px 10px', fontSize: '0.82rem' }}
                    value={room.settings.language}
                    onChange={(e) =>
                      onUpdateSettings({
                        language: e.target.value as CodeLanguage | 'any',
                      })
                    }
                    aria-label="Code language filter"
                  >
                    <option value="any">Any Lang</option>
                    <option value="typescript">TypeScript</option>
                    <option value="python">Python</option>
                    <option value="rust">Rust</option>
                    <option value="go">Go</option>
                    <option value="javascript">JavaScript</option>
                    <option value="sql">SQL</option>
                  </select>
                )}

                <select
                  className="input-field"
                  style={{ width: 'auto', padding: '7px 10px', fontSize: '0.82rem' }}
                  value={room.settings.difficulty}
                  onChange={(e) =>
                    onUpdateSettings({
                      difficulty: e.target.value as PassageDifficulty | 'any',
                    })
                  }
                  aria-label="Difficulty filter"
                >
                  <option value="any">Any Difficulty</option>
                  <option value="casual">Casual</option>
                  <option value="standard">Standard</option>
                  <option value="intense">Intense</option>
                </select>

                <button
                  type="button"
                  className="btn"
                  style={{ padding: '7px 12px', fontSize: '0.82rem' }}
                  onClick={() => onUpdateSettings({})}
                >
                  <Shuffle size={14} /> New Passage
                </button>
              </>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {localRole === 'racer' && (
              <button
                type="button"
                className={`btn ${isReady ? 'btn-ready' : ''}`}
                onClick={() => onSetReady(!isReady)}
              >
                <CheckCircle2 size={16} />
                {isReady ? 'Ready! (Click to Unready)' : 'Ready Up'}
              </button>
            )}

            {isHost && activeRacers.length >= 1 && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={onStartRace}
              >
                <Play size={16} />
                {activeRacers.length === 1 ? 'Start Solo Race' : 'Start Now'}
              </button>
            )}
          </div>
        </section>
      )}

      {/* Synced 3-2-1 Countdown */}
      <CountdownBanner
        phase={room.phase}
        countdownSeconds={room.countdownSeconds}
        countdownTargetAt={room.countdownTargetAt}
        startedAt={room.startedAt}
        clockOffsetMs={clockOffsetMs}
      />

      {/* Live Race Track */}
      <RaceTrack players={room.players} localPlayerId={playerId} />

      {/* Post-Race Leaderboard */}
      {room.phase === 'finished' && (
        <Leaderboard
          players={room.players}
          localPlayerId={playerId}
          localRole={localRole}
          isHost={isHost}
          roundNumber={room.roundNumber}
          onNextRound={onNextRound}
          onSwitchToRacer={() => onSwitchRole('racer')}
        />
      )}

      {/* Typing Arena & Ghost Cursors */}
      <TypingPassage
        passage={room.passage}
        phase={room.phase}
        countdownSeconds={room.countdownSeconds}
        role={localRole}
        players={room.players}
        localPlayerId={playerId}
        localColor={localPlayer?.color ?? '#00f5d4'}
        stats={stats}
        onKeyInput={handleKeyInput}
      />
    </div>
  );
}
