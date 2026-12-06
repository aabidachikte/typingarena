import { useEffect, useState } from 'react';
import type { RoomPhase } from '../types';

interface CountdownBannerProps {
  phase: RoomPhase;
  countdownSeconds: number | null;
  countdownTargetAt: number | null;
  startedAt: number | null;
  clockOffsetMs: number;
}

const TOTAL_COUNTDOWN_MS = 3000;
const GO_FLASH_MS = 1100;

export function CountdownBanner({
  phase,
  countdownSeconds,
  countdownTargetAt,
  startedAt,
  clockOffsetMs,
}: CountdownBannerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (phase !== 'countdown' && phase !== 'racing') return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 50);
    return () => window.clearInterval(timer);
  }, [phase, countdownTargetAt, startedAt]);

  const serverNow = nowMs + clockOffsetMs;
  const showGoFlash =
    phase === 'racing' &&
    startedAt !== null &&
    serverNow - startedAt >= -150 &&
    serverNow - startedAt < GO_FLASH_MS;

  if (phase !== 'countdown' && !showGoFlash) return null;

  let activeDigit = countdownSeconds ?? 3;
  let remainingMs = activeDigit * 1000;

  if (phase === 'countdown' && countdownTargetAt !== null) {
    remainingMs = Math.max(0, countdownTargetAt - serverNow);
    activeDigit = Math.min(3, Math.max(1, Math.ceil(remainingMs / 1000)));
  }

  const isGo = phase === 'racing' || showGoFlash;
  const display = isGo ? 'GO!' : String(activeDigit);
  const progressPct = isGo
    ? 100
    : Math.min(
        100,
        Math.max(0, ((TOTAL_COUNTDOWN_MS - remainingMs) / TOTAL_COUNTDOWN_MS) * 100)
      );

  return (
    <div
      className="glass-panel"
      role="status"
      aria-live="assertive"
      style={{
        padding: '18px 24px',
        borderColor: isGo
          ? 'rgba(74, 222, 128, 0.55)'
          : 'rgba(0, 245, 212, 0.42)',
        background: isGo
          ? 'linear-gradient(90deg, rgba(74, 222, 128, 0.16), rgba(0, 245, 212, 0.14))'
          : 'linear-gradient(90deg, rgba(0, 245, 212, 0.14), rgba(56, 189, 248, 0.12))',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <div
            style={{
              fontSize: '0.78rem',
              textTransform: 'uppercase',
              letterSpacing: '0.12em',
              color: isGo ? '#4ade80' : 'var(--accent-mint)',
              fontWeight: 700,
            }}
          >
            {isGo ? 'Race Live — Start Typing!' : 'Server-Synced 3-2-1 Countdown'}
          </div>
          <div style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>
            {isGo
              ? 'Clock is running — type the passage below!'
              : `Hands on home row — race begins in ${(remainingMs / 1000).toFixed(1)}s`}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {/* 3-2-1-GO Traffic Steps */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {[3, 2, 1].map((step) => {
              const lit = !isGo && activeDigit === step;
              const passed = isGo || activeDigit < step;
              return (
                <span
                  key={step}
                  className="mono"
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    border: '1px solid',
                    borderColor: lit
                      ? '#ffd166'
                      : passed
                        ? '#4ade80'
                        : 'rgba(148, 163, 184, 0.25)',
                    background: lit
                      ? 'rgba(255, 209, 102, 0.22)'
                      : passed
                        ? 'rgba(74, 222, 128, 0.16)'
                        : 'rgba(7, 9, 14, 0.5)',
                    color: lit
                      ? '#ffd166'
                      : passed
                        ? '#4ade80'
                        : 'var(--text-muted)',
                  }}
                >
                  {step}
                </span>
              );
            })}
          </div>

          <div
            key={display}
            className="countdown-pop brand-title mono"
            style={{
              fontSize: '2.5rem',
              fontWeight: 700,
              color: isGo ? '#4ade80' : '#00f5d4',
              minWidth: 74,
              textAlign: 'center',
              textShadow: isGo
                ? '0 0 24px rgba(74, 222, 128, 0.5)'
                : '0 0 24px rgba(0, 245, 212, 0.45)',
            }}
          >
            {display}
          </div>
        </div>
      </div>

      {/* Smooth Server-Synced Countdown Bar */}
      <div
        style={{
          height: 5,
          borderRadius: 999,
          background: 'rgba(7, 9, 14, 0.65)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${progressPct}%`,
            background: isGo
              ? '#4ade80'
              : 'linear-gradient(90deg, #00f5d4, #ffd166)',
            transition: 'width 50ms linear',
          }}
        />
      </div>
    </div>
  );
}
