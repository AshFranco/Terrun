// App entry point. Background tasks are defined here, before the router, so they exist even when
// Android relaunches the JS runtime in the background without mounting any screen (CTZ-20).
// `runtimeOrigin` goes first: it notes when this runtime started, before anything can write a run.
import './src/recording/runtimeOrigin';
import './src/recording/probe/probeTask';
import './src/recording/recordingTaskEntry';
import 'expo-router/entry';
