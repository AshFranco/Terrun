import { useEffect } from 'react';
import { BackHandler } from 'react-native';

/** Android back button for a step inside a screen. With `null` it leaves the screen as usual. */
export function useBackPress(onBack: (() => void) | null): void {
  useEffect(() => {
    if (!onBack) {
      return undefined;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);
}
