import { Activity, Wifi, WifiOff } from 'lucide-react';
import type {
  ConnectionState,
  ThrottleTelemetry,
} from '../hooks/useArenaSocket';

interface TelemetryPillProps {
  connectionState: ConnectionState;
  latencyMs: number | null;
  throttleStats: ThrottleTelemetry;
}

export function TelemetryPill({
  connectionState,
  latencyMs,
  throttleStats,
}: TelemetryPillProps) {
  const isOnline = connectionState === 'connected';
  const savedPct =
    throttleStats.keystrokesBuffered > 0
      ? Math.max(
          0,
          Math.round(
            (1 -
              throttleStats.framesSent / throttleStats.keystrokesBuffered) *
              100
          )
        )
      : 0;

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        padding: '6px 12px',
        borderRadius: 999,
        border: '1px solid var(--border-subtle)',
        background: 'rgba(7, 9, 14, 0.72)',
        fontSize: '0.76rem',
        color: 'var(--text-secondary)',
      }}
      title="Client throttles WebSocket updates to ~8.3Hz (120ms) instead of sending every keystroke"
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          color: isOnline ? '#4ade80' : '#ff5c77',
          fontWeight: 600,
        }}
      >
        {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
        {isOnline ? `${latencyMs ?? '--'}ms` : connectionState}
      </span>

      <span style={{ opacity: 0.35 }}>|</span>

      <span
        className="mono"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
      >
        <Activity size={13} color="#38bdf8" />
        {throttleStats.keystrokesBuffered} keys → {throttleStats.framesSent} WS
        frames
        {throttleStats.keystrokesBuffered > 4 && (
          <span style={{ color: '#00f5d4', fontWeight: 600 }}>
            (-{savedPct}%)
          </span>
        )}
      </span>
    </div>
  );
}
