type H3Module = typeof import('h3-js');

let cachedH3: H3Module | null = null;

/**
 * Loads `h3-js` safely on Expo SDK 54 / Hermes (`D-89`).
 *
 * Emscripten's glue inside `h3-js` calls `new TextDecoder('utf-16le')` at module initialization
 * whenever `globalThis.TextDecoder` is defined, but Expo's winter runtime (`expo/src/winter/TextDecoder`)
 * only supports UTF-8 and throws `RangeError: Unknown encoding: utf-16le` — crashing Android APKs
 * on startup if `h3-js` is imported statically.
 *
 * `h3-js` falls back cleanly to pure JS loops when `TextDecoder` is undefined during init. We hide
 * a UTF-8-only `TextDecoder` only across the synchronous `require('h3-js')` call and restore it in
 * `finally` so the global remains untouched everywhere else.
 */
export function getH3(): H3Module {
  if (cachedH3) {
    return cachedH3;
  }

  const globalObj = globalThis as { TextDecoder?: typeof TextDecoder };
  const originalTextDecoder = globalObj.TextDecoder;
  let needsTemporaryHide = false;

  if (typeof originalTextDecoder === 'function') {
    try {
      new originalTextDecoder('utf-16le');
    } catch {
      needsTemporaryHide = true;
    }
  }

  if (needsTemporaryHide) {
    globalObj.TextDecoder = undefined;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedH3 = require('h3-js') as H3Module;
    return cachedH3;
  } finally {
    if (needsTemporaryHide) {
      globalObj.TextDecoder = originalTextDecoder;
    }
  }
}
