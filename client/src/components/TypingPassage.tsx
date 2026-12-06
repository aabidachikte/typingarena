import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Code2, Eye, Keyboard } from 'lucide-react';
import type { Passage, PlayerRole, PlayerState, RoomPhase } from '../types';
import type { TypingStats } from '../hooks/useTypingEngine';

interface TypingPassageProps {
  passage: Passage;
  phase: RoomPhase;
  countdownSeconds: number | null;
  role: PlayerRole;
  players: PlayerState[];
  localPlayerId: string | null;
  localColor: string;
  stats: TypingStats;
  onKeyInput: (
    key: string,
    modifiers: { ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean }
  ) => void;
}

export function TypingPassage({
  passage,
  phase,
  countdownSeconds,
  role,
  players,
  localPlayerId,
  localColor,
  stats,
  onKeyInput,
}: TypingPassageProps) {
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const [isFocused, setIsFocused] = useState(false);

  const isRacer = role === 'racer';
  const canType = isRacer && phase === 'racing' && !stats.completed;

  // Auto-focus typing surface when countdown transitions to racing.
  useEffect(() => {
    if (canType) {
      arenaRef.current?.focus();
    }
  }, [canType]);

  // Build index -> ghost players map for colored ghost cursors.
  const ghostsByIndex = useMemo(() => {
    const map = new Map<number, PlayerState[]>();
    if (phase !== 'racing' && phase !== 'finished') return map;

    for (const p of players) {
      if (p.role !== 'racer') continue;
      if (p.id === localPlayerId) continue;
      if (p.status !== 'racing') continue;
      const list = map.get(p.cursorIndex) ?? [];
      list.push(p);
      map.set(p.cursorIndex, list);
    }
    return map;
  }, [players, localPlayerId, phase]);

  const chars = useMemo(() => passage.text.split(''), [passage.text]);
  const lineCount = useMemo(
    () => (passage.mode === 'code' ? passage.text.split('\n').length : 0),
    [passage.mode, passage.text]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!canType) return;

    if (
      e.key === ' ' ||
      e.key === 'Backspace' ||
      e.key === 'Enter' ||
      e.key === 'Tab' ||
      e.key.length === 1
    ) {
      e.preventDefault();
    }

    onKeyInput(e.key, {
      ctrlKey: e.ctrlKey,
      altKey: e.altKey,
      metaKey: e.metaKey,
    });
  };

  return (
    <section
      className="glass-panel"
      style={{
        overflow: 'hidden',
        borderColor: canType
          ? isFocused
            ? 'rgba(0, 245, 212, 0.45)'
            : 'rgba(255, 209, 102, 0.45)'
          : 'var(--border-subtle)',
      }}
    >
      {/* Passage Header */}
      <div
        style={{
          padding: '12px 20px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'rgba(7, 9, 14, 0.55)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {passage.mode === 'code' ? (
            <Code2 size={16} color="#a78bfa" />
          ) : (
            <Keyboard size={16} color="#00f5d4" />
          )}
          <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>
            {passage.title}
          </span>
          <span
            style={{
              fontSize: '0.74rem',
              padding: '2px 8px',
              borderRadius: 999,
              background:
                passage.mode === 'code'
                  ? 'rgba(167, 139, 250, 0.16)'
                  : 'rgba(0, 245, 212, 0.12)',
              color: passage.mode === 'code' ? '#c4b5fd' : '#00f5d4',
              fontWeight: 600,
              textTransform: 'uppercase',
            }}
          >
            {passage.mode === 'code' ? passage.language ?? 'code' : 'english'}
          </span>
          <span
            style={{
              fontSize: '0.74rem',
              color: 'var(--text-muted)',
              textTransform: 'capitalize',
            }}
          >
            {passage.difficulty} · {passage.text.length} chars
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {passage.mode === 'code' && (
            <span
              className="mono"
              style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}
            >
              Enter ↵ auto-indents
            </span>
          )}
          {!isRacer && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: '0.76rem',
                color: '#7dd3fc',
                fontWeight: 600,
              }}
            >
              <Eye size={14} /> Spectator View (Live Ghost Cursors)
            </span>
          )}
        </div>
      </div>

      {/* Live Metrics Strip for Racer */}
      {isRacer && (
        <div
          className="mono"
          style={{
            padding: '10px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            fontSize: '0.82rem',
            background: 'rgba(15, 19, 29, 0.65)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <span>
              WPM:{' '}
              <strong style={{ color: '#00f5d4', fontSize: '0.96rem' }}>
                {stats.wpm}
              </strong>
            </span>
            <span>
              Accuracy:{' '}
              <strong style={{ color: 'var(--text-primary)' }}>
                {stats.accuracy.toFixed(1)}%
              </strong>
            </span>
            <span>
              Errors:{' '}
              <strong
                style={{
                  color: stats.errors > 0 ? '#ff8fa3' : 'var(--text-secondary)',
                }}
              >
                {stats.errors}
              </strong>
            </span>
          </div>

          {stats.wrongTail.length > 0 ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: '#ff8fa3',
                fontSize: '0.78rem',
                fontWeight: 600,
              }}
            >
              <AlertCircle size={14} /> Typo ({stats.wrongTail.length}) — press
              Backspace to fix
            </span>
          ) : canType && !isFocused ? (
            <span style={{ color: '#ffd166', fontSize: '0.78rem', fontWeight: 600 }}>
              Click passage below to resume typing
            </span>
          ) : (
            <span style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>
              {phase === 'lobby'
                ? 'Waiting in lobby...'
                : phase === 'countdown'
                  ? 'Get ready...'
                  : stats.completed
                    ? 'Passage complete!'
                    : 'Type directly — ghost cursors show live rivals'}
            </span>
          )}
        </div>
      )}

      {/* Passage Surface */}
      <div
        ref={arenaRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onClick={() => arenaRef.current?.focus()}
        className="passage-surface"
        aria-label="Typing arena passage"
        style={{
          padding: '28px 24px 24px',
          background:
            passage.mode === 'code' ? 'var(--bg-code)' : 'transparent',
          display: 'flex',
          gap: 16,
        }}
      >
        {phase === 'countdown' && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(7, 9, 14, 0.45)',
              backdropFilter: 'blur(1.5px)',
              display: 'grid',
              placeItems: 'center',
              zIndex: 10,
              pointerEvents: 'none',
            }}
          >
            <div
              key={countdownSeconds ?? 3}
              className="countdown-pop"
              style={{
                padding: '14px 28px',
                borderRadius: 16,
                background: 'rgba(15, 19, 29, 0.92)',
                border: '1px solid rgba(0, 245, 212, 0.45)',
                boxShadow: '0 16px 40px rgba(0, 0, 0, 0.55)',
                display: 'flex',
                alignItems: 'center',
                gap: 14,
              }}
            >
              <span
                className="mono"
                style={{
                  fontSize: '2.2rem',
                  fontWeight: 700,
                  color: '#00f5d4',
                  lineHeight: 1,
                }}
              >
                {countdownSeconds && countdownSeconds > 0 ? countdownSeconds : 1}
              </span>
              <span
                style={{
                  fontSize: '0.88rem',
                  color: 'var(--text-primary)',
                  fontWeight: 600,
                }}
              >
                Starting soon — input locked until GO!
              </span>
            </div>
          </div>
        )}
        {passage.mode === 'code' && (
          <div
            aria-hidden="true"
            className="mono"
            style={{
              color: 'var(--text-muted)',
              opacity: 0.45,
              fontSize: '0.98rem',
              lineHeight: 1.78,
              textAlign: 'right',
              userSelect: 'none',
              paddingRight: 10,
              borderRight: '1px solid var(--border-subtle)',
              flexShrink: 0,
            }}
          >
            {Array.from({ length: lineCount }, (_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>
        )}

        <div
          className={`passage-text ${
            passage.mode === 'code' ? 'code-mode' : ''
          }`}
          style={{ flex: 1 }}
        >
          {chars.map((char, idx) => {
            const isCorrect = idx < stats.correctPrefix;
            const isError =
              !isCorrect &&
              idx < stats.correctPrefix + stats.wrongTail.length;
            const hasLocalCaret =
              isRacer &&
              !stats.completed &&
              (phase === 'racing' || phase === 'countdown') &&
              idx === stats.correctPrefix;
            const ghosts = ghostsByIndex.get(idx);

            let cls = 'char-span char-pending';
            if (isCorrect) cls = 'char-span char-correct';
            else if (isError) cls = 'char-span char-error';

            const isNewline = char === '\n';

            return (
              <span key={idx} className={cls}>
                {hasLocalCaret && (
                  <span
                    className="local-caret"
                    style={
                      { '--caret-color': localColor } as React.CSSProperties
                    }
                  />
                )}

                {ghosts?.map((ghost, stackIdx) => (
                  <span key={ghost.id}>
                    <span
                      className="ghost-caret"
                      style={
                        { '--ghost-color': ghost.color } as React.CSSProperties
                      }
                    />
                    <span
                      className="ghost-tag"
                      style={
                        {
                          '--ghost-color': ghost.color,
                          top: `${-stackIdx * 17}px`,
                        } as React.CSSProperties
                      }
                    >
                      {ghost.name}
                    </span>
                  </span>
                ))}

                {isNewline && passage.mode === 'code' ? (
                  <>
                    <span style={{ opacity: 0.35, fontSize: '0.8em' }}>↵</span>
                    {'\n'}
                  </>
                ) : (
                  char
                )}
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}
