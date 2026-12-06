import { CheckCircle2, Crown, Eye, Flag, WifiOff } from 'lucide-react';
import type { PlayerState } from '../types';

interface RaceTrackProps {
  players: PlayerState[];
  localPlayerId: string | null;
}

export function RaceTrack({ players, localPlayerId }: RaceTrackProps) {
  const racers = players.filter((p) => p.role === 'racer');
  const spectators = players.filter(
    (p) => p.role === 'spectator' && p.status !== 'disconnected'
  );

  const sortedRacers = [...racers].sort((a, b) => {
    if (a.placement !== null && b.placement !== null) {
      return a.placement - b.placement;
    }
    if (a.placement !== null) return -1;
    if (b.placement !== null) return 1;
    if (b.progress !== a.progress) return b.progress - a.progress;
    return a.joinedAt - b.joinedAt;
  });

  return (
    <section
      className="glass-panel"
      style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Flag size={16} color="#00f5d4" />
          <span
            className="brand-title"
            style={{ fontSize: '0.98rem', fontWeight: 700 }}
          >
            Live Race Track
          </span>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            ({racers.length} {racers.length === 1 ? 'racer' : 'racers'})
          </span>
        </div>

        {spectators.length > 0 && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.78rem',
              color: '#7dd3fc',
              background: 'rgba(56, 189, 248, 0.1)',
              border: '1px solid rgba(56, 189, 248, 0.22)',
              padding: '4px 10px',
              borderRadius: 999,
            }}
          >
            <Eye size={13} />
            Spectating: {spectators.map((s) => s.name).join(', ')}
          </div>
        )}
      </div>

      {sortedRacers.length === 0 ? (
        <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
          No active racers in the lane yet — switch to Racer to start!
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {sortedRacers.map((player) => {
            const isMe = player.id === localPlayerId;
            const isDisconnected = player.status === 'disconnected';
            const isFinished = player.status === 'finished';

            return (
              <div
                key={player.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  opacity: isDisconnected ? 0.52 : 1,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    fontSize: '0.85rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: player.color,
                        boxShadow: `0 0 8px ${player.color}`,
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ fontWeight: isMe ? 700 : 600 }}>
                      {player.name}
                    </span>
                    {isMe && (
                      <span
                        style={{
                          fontSize: '0.7rem',
                          padding: '1px 6px',
                          borderRadius: 999,
                          background: 'rgba(0, 245, 212, 0.14)',
                          color: '#00f5d4',
                          fontWeight: 600,
                        }}
                      >
                        YOU
                      </span>
                    )}
                    {player.isHost && (
                      <span
                        title="Room Host"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          fontSize: '0.7rem',
                          color: '#ffd166',
                        }}
                      >
                        <Crown size={12} /> Host
                      </span>
                    )}
                    {player.status === 'ready' && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: '0.72rem',
                          color: '#4ade80',
                          fontWeight: 600,
                        }}
                      >
                        <CheckCircle2 size={12} /> Ready
                      </span>
                    )}
                    {isFinished && player.placement !== null && (
                      <span
                        style={{
                          fontSize: '0.72rem',
                          padding: '1px 7px',
                          borderRadius: 999,
                          background: 'rgba(255, 209, 102, 0.16)',
                          color: '#ffd166',
                          fontWeight: 700,
                        }}
                      >
                        #{player.placement} ·{' '}
                        {((player.elapsedMs ?? 0) / 1000).toFixed(2)}s
                      </span>
                    )}
                    {isDisconnected && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: '0.72rem',
                          color: '#ff8fa3',
                        }}
                      >
                        <WifiOff size={12} /> Disconnected
                      </span>
                    )}
                  </div>

                  <div
                    className="mono"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                      fontSize: '0.8rem',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <span>
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {player.wpm}
                      </strong>{' '}
                      WPM
                    </span>
                    <span>{player.accuracy.toFixed(1)}%</span>
                    <span style={{ minWidth: 46, textAlign: 'right' }}>
                      {player.progress.toFixed(0)}%
                    </span>
                  </div>
                </div>

                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${Math.min(100, Math.max(0, player.progress))}%`,
                      background: isDisconnected
                        ? '#64748b'
                        : `linear-gradient(90deg, ${player.color}99, ${player.color})`,
                      boxShadow: isDisconnected
                        ? 'none'
                        : `0 0 12px ${player.color}66`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
