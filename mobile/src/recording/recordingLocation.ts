import * as Location from 'expo-location';

import type { RecordingLocationService } from './recordingActions';
import { buildRecordingLocationOptions, RECORDING_TASK } from './recordingTask';

/** The tracker's location updates in the app: the task defined in `recordingTaskEntry.ts`. */
export const recordingLocationService: RecordingLocationService = {
  async start() {
    await Location.startLocationUpdatesAsync(RECORDING_TASK, buildRecordingLocationOptions());
  },
  async stop() {
    if (await Location.hasStartedLocationUpdatesAsync(RECORDING_TASK)) {
      await Location.stopLocationUpdatesAsync(RECORDING_TASK);
    }
  },
  isRunning() {
    return Location.hasStartedLocationUpdatesAsync(RECORDING_TASK);
  },
};
