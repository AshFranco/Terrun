import * as Speech from 'expo-speech';

import { voiceCueText, type VoiceCue } from './voiceCues';

/**
 * Language without a region: expo-speech builds an Android `Locale` from the whole string, so
 * "es-DO" would never match a voice. If the phone has no Spanish voice it uses its own language.
 */
const VOICE_LANGUAGE = 'es';

/** Says a cue with the phone's voice (CTZ-78). It queues after whatever it is already saying. */
export function speakVoiceCue(cue: VoiceCue): void {
  Speech.speak(voiceCueText(cue), { language: VOICE_LANGUAGE });
}
