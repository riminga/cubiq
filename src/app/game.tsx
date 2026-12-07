import { useRouter } from 'expo-router';

import { GameScreen } from '@/components/game/game-screen';

export default function Game() {
  const router = useRouter();
  return <GameScreen onExit={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}
