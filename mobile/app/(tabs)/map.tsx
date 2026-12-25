import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';

import { BaseMap } from '@/map/base';

/**
 * P-07 (`CTZ-21`, `RF-19`, `D-87`): base territory map tab.
 * H3 zone layers (`CTZ-43`) and neighborhood overlays (`CTZ-95`) plug directly into `<BaseMap>`.
 */
export default function MapScreen(): React.JSX.Element {
  const [focusGeneration, setFocusGeneration] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setFocusGeneration((current) => current + 1);
    }, []),
  );

  return <BaseMap refreshTrigger={focusGeneration} />;
}
