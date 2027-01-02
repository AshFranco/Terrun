import { createMemoryRecordingStore } from './memoryRecordingStore';
import { describeRecordingStoreContract } from './recordingStore.contract';

describeRecordingStoreContract('in memory', createMemoryRecordingStore);
