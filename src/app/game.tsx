import { useLocalSearchParams, useRouter } from 'expo-router';

import { GameScreen } from '@/components/game/game-screen';
import type { GameMode } from '@/game/game';

const MODES: GameMode[] = ['classic', 'timed', 'daily', 'puzzle'];

export default function Game() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; level?: string }>();
  const mode = MODES.find((m) => m === params.mode) ?? 'classic';
  const level = Math.max(1, Number(params.level) || 1);
  return (
    <GameScreen
      key={`${mode}-${level}`}
      mode={mode}
      level={level}
      onExit={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
