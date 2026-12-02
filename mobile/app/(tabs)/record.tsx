import React from 'react';

import { TabScreenPlaceholder } from '@/components/TabScreenPlaceholder';
import { GpsProbeScreen } from '@/recording/probe/GpsProbeScreen';
import { isGpsProbeEnabled } from '@/recording/probe/probeConfig';

/** P-08. Until the CTZ-33 tracker exists, `preview` builds show the CTZ-20 GPS test screen here. */
export default function RecordScreen(): React.JSX.Element {
  if (isGpsProbeEnabled()) {
    return <GpsProbeScreen />;
  }
  return (
    <TabScreenPlaceholder titleKey="screens.record.title" subtitleKey="screens.record.subtitle" />
  );
}
