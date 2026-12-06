import type { RoomPhase } from '../types';

interface CountdownBannerProps {
  phase: RoomPhase;
  countdownSeconds: number | null;
}

export function CountdownBanner({
  phase,
  countdownSeconds,
}: CountdownBannerProps) {
  if (phase !== 'countdown') return null;

  const display =
    countdownSeconds && countdownSeconds > 0 ? String(countdownSeconds) : 'GO!';

  return (
    <div
      className="glass-panel"
      style={{
        padding: '16px 24px',
        borderColor: 'rgba(0, 245, 212, 0.42)',
        background:
          'linear-gradient(90deg, rgba(0, 245, 212, 0.14), rgba(56, 189, 248, 0.12))',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
      }}
    >
      <div>
        <div
          style={{
            fontSize: '0.78rem',
            textTransform: 'uppercase',
            letterSpacing: '0.12em',
            color: 'var(--accent-mint)',
            fontWeight: 700,
          }}
        >
          Server-Synced Start
        </div>
        <div style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>
          Hands on home row — typing unlocks automatically at zero
        </div>
      </div>

      <div
        key={display}
        className="countdown-pop brand-title mono"
        style={{
          fontSize: '2.4rem',
          fontWeight: 700,
          color: '#00f5d4',
          minWidth: 64,
          textAlign: 'center',
          textShadow: '0 0 24px rgba(0, 245, 212, 0.45)',
        }}
      >
        {display}
      </div>
    </div>
  );
}
