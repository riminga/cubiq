import { useRouter } from 'expo-router';

import { Tutorial } from '@/components/tutorial';
import { Screen } from '@/components/ui';

export default function TutorialScreen() {
  const router = useRouter();
  return (
    <Screen>
      <Tutorial onDone={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </Screen>
  );
}
