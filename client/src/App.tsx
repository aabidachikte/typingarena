import { useEffect, useState } from 'react';
import { HomeLobby, extractRoomCode } from './components/HomeLobby';
import { RaceRoom } from './components/RaceRoom';
import { useArenaSocket } from './hooks/useArenaSocket';

function getInitialCodeFromUrl(): string {
  const fromQuery = new URLSearchParams(window.location.search).get('room');
  if (fromQuery) return extractRoomCode(fromQuery);
  const pathMatch = window.location.pathname.match(/\/room\/([A-Za-z0-9]{6})/i);
  if (pathMatch?.[1]) return pathMatch[1].toUpperCase();
  return '';
}

export function App() {
  const [initialRoomCode] = useState(getInitialCodeFromUrl);
  const arena = useArenaSocket();

  // Keep shareable URL synced cleanly when inside a room.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (arena.room?.code) {
      url.searchParams.set('room', arena.room.code);
      window.history.replaceState({}, '', url.toString());
    } else if (url.searchParams.has('room') && !initialRoomCode) {
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    }
  }, [arena.room?.code, initialRoomCode]);

  return (
    <main className="app-shell">
      {!arena.room ? (
        <HomeLobby
          initialRoomCode={initialRoomCode}
          connectionState={arena.connectionState}
          errorMsg={arena.errorMsg}
          onCreateRoom={arena.createRoom}
          onJoinRoom={arena.joinRoom}
        />
      ) : (
        <RaceRoom
          room={arena.room}
          playerId={arena.playerId}
          connectionState={arena.connectionState}
          latencyMs={arena.latencyMs}
          clockOffsetMs={arena.clockOffsetMs}
          throttleStats={arena.throttleStats}
          errorMsg={arena.errorMsg}
          onLeave={arena.leaveRoom}
          onSetReady={arena.setReady}
          onStartRace={arena.startRace}
          onUpdateSettings={arena.updateSettings}
          onSwitchRole={arena.switchRole}
          onNextRound={arena.nextRound}
          onEmitProgress={arena.emitProgress}
        />
      )}
    </main>
  );
}

export default App;
