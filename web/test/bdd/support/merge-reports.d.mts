export const PARTS_DIR: string;
export const REPORT_FILE: string;
export interface Part {
  file: string;
  runId: string;
  projects: string[];
  shard: string;
  writtenAt: string;
  entries: unknown[];
}
export function readParts(dir?: string): Part[];
export function mergeParts(o?: { dir?: string; out?: string; runId?: string }): {
  runId: string;
  parts: string[];
  out: string;
};
