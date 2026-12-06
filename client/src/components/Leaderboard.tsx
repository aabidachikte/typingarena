import { RotateCcw, Trophy, UserPlus } from 'lucide-react';
import type { PlayerRole, PlayerState } from '../types';

interface LeaderboardProps {
  players: PlayerState[];
  localPlayerId: string | null;
  localRole: PlayerRole;
  isHost: boolean;
  roundNumber: number;
  onNextRound: () => void;
  onSwitchToRacer: () => void;
}

export function Leaderboard({
  players,
  localPlayerId,
  localRole,
  isHost,
  roundNumber,
  onNextRound,
  onSwitchToRacer,
}: LeaderboardProps) {
  const racers = players.filter((p) => p.role === 'racer');
  const ranked = [...racers].sort((a, b) => {
    if (a.placement !== null && b.placement !== null) {
      return a.placement - b.placement;
    }
    if (a.placement !== null) return -1;
    if (b.placement !== null) return 1;
    if (a.status === 'disconnected' && b.status !== 'disconnected') return 1;
    if (b.status === 'disconnected' && a.status !== 'disconnected') return -1;
    return b.progress - a.progress;
  });

  const canAdvance = isHost || localRole === 'racer';

  return (
    <section
      className="glass-panel"
      style={{
        padding: 24,
        borderColor: 'rgba(255, 209, 102, 0.32)',
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Trophy size={20} color="#ffd166" />
          <div>
            <h2
              className="brand-title"
              style={{ margin: 0, fontSize: '1.25rem' }}
            >
              Round #{roundNumber} Official Leaderboard
            </h2>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Finish times and rankings recorded authoritatively by the server
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {localRole === 'spectator' && (
            <button
              type="button"
              className="btn"
              onClick={onSwitchToRacer}
              style={{
                borderColor: 'rgba(56, 189, 248, 0.4)',
                color: '#7dd3fc',
              }}
            >
              <UserPlus size={15} /> Join Next Round as Racer
            </button>
          )}
          {canAdvance && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={onNextRound}
            >
              <RotateCcw size={15} /> Play Next Round
            </button>
          )}
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '0.9rem',
          }}
        >
          <thead>
            <tr
              style={{
                borderBottom: '1px solid var(--border-subtle)',
                color: 'var(--text-muted)',
                fontSize: '0.76rem',
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                textAlign: 'left',
              }}
            >
              <th style={{ padding: '10px 12px' }}>Place</th>
              <th style={{ padding: '10px 12px' }}>Player</th>
              <th style={{ padding: '10px 12px' }}>Official Time</th>
              <th style={{ padding: '10px 12px' }}>Net WPM</th>
              <th style={{ padding: '10px 12px' }}>Raw WPM</th>
              <th style={{ padding: '10px 12px' }}>Accuracy</th>
              <th style={{ padding: '10px 12px' }}>Errors</th>
              <th style={{ padding: '10px 12px' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((player) => {
              const isMe = player.id === localPlayerId;
              const placeLabel =
                player.placement === 1
                  ? '1st'
                  : player.placement === 2
                    ? '2nd'
                    : player.placement === 3
                      ? '3rd'
                      : player.placement !== null
                        ? `#${player.placement}`
                        : 'DNF';

              return (
                <tr
                  key={player.id}
                  style={{
                    borderBottom: '1px solid rgba(148, 163, 184, 0.08)',
                    background: isMe
                      ? 'rgba(0, 245, 212, 0.06)'
                      : 'transparent',
                  }}
                >
                  <td
                    className="mono"
                    style={{
                      padding: '12px',
                      fontWeight: 700,
                      color:
                        player.placement === 1
                          ? '#ffd166'
                          : player.placement === 2
                            ? '#e2e8f0'
                            : player.placement === 3
                              ? '#fb923c'
                              : 'var(--text-muted)',
                    }}
                  >
                    {placeLabel}
                  </td>
                  <td style={{ padding: '12px' }}>
                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                    >
                      <span
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: '50%',
                          background: player.color,
                        }}
                      />
                      <span style={{ fontWeight: isMe ? 700 : 600 }}>
                        {player.name}
                      </span>
                      {isMe && (
                        <span
                          style={{
                            fontSize: '0.68rem',
                            color: '#00f5d4',
                            fontWeight: 700,
                          }}
                        >
                          (YOU)
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="mono" style={{ padding: '12px' }}>
                    {player.elapsedMs !== null
                      ? `${(player.elapsedMs / 1000).toFixed(2)}s`
                      : `${player.progress.toFixed(0)}%`}
                  </td>
                  <td
                    className="mono"
                    style={{
                      padding: '12px',
                      fontWeight: 700,
                      color: '#00f5d4',
                    }}
                  >
                    {player.wpm}
                  </td>
                  <td
                    className="mono"
                    style={{ padding: '12px', color: 'var(--text-secondary)' }}
                  >
                    {player.rawWpm}
                  </td>
                  <td className="mono" style={{ padding: '12px' }}>
                    {player.accuracy.toFixed(1)}%
                  </td>
                  <td
                    className="mono"
                    style={{
                      padding: '12px',
                      color:
                        player.errors > 0
                          ? '#ff8fa3'
                          : 'var(--text-secondary)',
                    }}
                  >
                    {player.errors}
                  </td>
                  <td style={{ padding: '12px', fontSize: '0.82rem' }}>
                    {player.status === 'finished' ? (
                      <span style={{ color: '#4ade80' }}>Finished</span>
                    ) : player.status === 'disconnected' ? (
                      <span style={{ color: '#ff8fa3' }}>Disconnected</span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>
                        Unfinished
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
