import { Directory, File, Paths } from 'expo-file-system';

import { analyzeProbe, type ProbePoint, type ProbeSummary } from './probeAnalysis';

/**
 * File storage for the GPS probe (CTZ-20). Every batch the OS delivers is written to its own file,
 * so a batch is never rewritten and a killed app keeps everything received before it died.
 * The real tracker (CTZ-33) uses SQLite instead (LLD §5.1).
 */

export type ProbeDevice = {
  platform: string;
  osVersion: string;
  brand: string | null;
  model: string | null;
};

export type ProbeSession = {
  startedAt: number;
  endedAt: number | null;
  /** 0–1, or null when the OS does not report it. */
  batteryStart: number | null;
  batteryEnd: number | null;
  /** Android battery optimization ("doze") for the app: a common cause of background gaps. */
  batteryOptimizationEnabled: boolean | null;
  device: ProbeDevice;
  /**
   * Whether the location service was still running when the tester tapped Stop. `false` means
   * Android stopped it during the run: the key evidence of CTZ-20. Null while recording.
   */
  serviceAliveAtStop: boolean | null;
  /** When the run was last exported, so starting a new run does not silently delete it. */
  exportedAt: number | null;
};

export type ProbeTaskError = { at: number; message: string };

export type ProbeReport = {
  format: 'terrun-gps-probe';
  version: 1;
  /** Expo execution environment: "bare" for an EAS build, "storeClient" for Expo Go. */
  runtime: string | null;
  session: ProbeSession;
  summary: ProbeSummary | null;
  taskErrors: ProbeTaskError[];
  unreadableBatches: number;
  points: ProbePoint[];
};

const DIRECTORY_NAME = 'gps-probe';
const SESSION_FILE = 'session.json';
const BATCH_PREFIX = 'batch-';
const ERROR_PREFIX = 'error-';

function probeDirectory(): Directory {
  const directory = new Directory(Paths.document, DIRECTORY_NAME);
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }
  return directory;
}

function uniqueName(prefix: string): string {
  return `${prefix}${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
}

function writeNewFile(prefix: string, content: unknown): void {
  const file = new File(probeDirectory(), uniqueName(prefix));
  file.create();
  file.write(JSON.stringify(content));
}

export function saveBatch(points: readonly ProbePoint[]): void {
  if (points.length > 0) {
    writeNewFile(BATCH_PREFIX, points);
  }
}

export function saveTaskError(message: string): void {
  writeNewFile(ERROR_PREFIX, { at: Date.now(), message } satisfies ProbeTaskError);
}

function isProbePoint(value: unknown): value is ProbePoint {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.timestamp === 'number' &&
    typeof candidate.latitude === 'number' &&
    typeof candidate.longitude === 'number'
  );
}

/** Parses the batch files; a corrupt file is counted instead of breaking the whole report. */
export function parseBatches(contents: readonly string[]): {
  points: ProbePoint[];
  unreadable: number;
} {
  const points: ProbePoint[] = [];
  let unreadable = 0;
  for (const content of contents) {
    try {
      const parsed: unknown = JSON.parse(content);
      if (!Array.isArray(parsed)) {
        unreadable += 1;
        continue;
      }
      points.push(...parsed.filter(isProbePoint));
    } catch {
      unreadable += 1;
    }
  }
  return { points, unreadable };
}

function filesWithPrefix(prefix: string): File[] {
  return probeDirectory()
    .list()
    .filter((entry): entry is File => entry instanceof File && entry.name.startsWith(prefix));
}

export function readPoints(): { points: ProbePoint[]; unreadable: number } {
  return parseBatches(filesWithPrefix(BATCH_PREFIX).map((file) => file.textSync()));
}

export function readTaskErrors(): ProbeTaskError[] {
  return filesWithPrefix(ERROR_PREFIX).flatMap((file) => {
    try {
      return [JSON.parse(file.textSync()) as ProbeTaskError];
    } catch {
      return [];
    }
  });
}

export function writeSession(session: ProbeSession): void {
  const file = new File(probeDirectory(), SESSION_FILE);
  if (!file.exists) {
    file.create();
  }
  file.write(JSON.stringify(session));
}

export function readSession(): ProbeSession | null {
  const file = new File(probeDirectory(), SESSION_FILE);
  if (!file.exists) {
    return null;
  }
  try {
    return JSON.parse(file.textSync()) as ProbeSession;
  } catch {
    return null;
  }
}

export function markExported(): void {
  const session = readSession();
  if (session) {
    writeSession({ ...session, exportedAt: Date.now() });
  }
}

/** Deletes the previous run before a new one starts. */
export function clearProbe(): void {
  const directory = new Directory(Paths.document, DIRECTORY_NAME);
  if (directory.exists) {
    directory.delete();
  }
}

export function buildReport(
  session: ProbeSession,
  points: ProbePoint[],
  unreadableBatches: number,
  taskErrors: ProbeTaskError[],
  runtime: string | null,
): ProbeReport {
  const summary =
    session.endedAt === null
      ? null
      : analyzeProbe(points, { startedAt: session.startedAt, endedAt: session.endedAt });
  return {
    format: 'terrun-gps-probe',
    version: 1,
    runtime,
    session,
    summary,
    taskErrors,
    unreadableBatches,
    points: [...points].sort((a, b) => a.timestamp - b.timestamp),
  };
}

function exportFileName(startedAt: number): string {
  const stamp = new Date(startedAt).toISOString().slice(0, 16).replace(/[-:T]/g, '');
  return `terrun-gps-probe-${stamp}.json`;
}

/** Writes the report to the cache directory and returns its URI for the share sheet. */
export function writeExportFile(report: ProbeReport): string {
  const file = new File(Paths.cache, exportFileName(report.session.startedAt));
  if (file.exists) {
    file.delete();
  }
  file.create();
  file.write(JSON.stringify(report, null, 2));
  return file.uri;
}
