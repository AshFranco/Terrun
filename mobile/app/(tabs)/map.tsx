import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';

import { BaseMap } from '@/map/base';

/**
 * P-07 (`CTZ-21`, `RF-19`, `D-87`): base territory map tab.
 * H3 zone layers (`CTZ-43`) and neighborhood overlays (`CTZ-95`) plug directly into `<BaseMap>`.
 */
export default function MapScreen(): React.JSX.Element {
  const [isFocused, setIsFocused] = useState(true);
  const [focusGeneration, setFocusGeneration] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      setFocusGeneration((current) => current + 1);
      return () => {
        setIsFocused(false);
      };
    }, []),
  );

  return <BaseMap isFocused={isFocused} refreshTrigger={focusGeneration} />;
}
