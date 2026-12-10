/**
 * Queue boundary placeholder. The pg-boss consumer and the ffmpeg ladder land in
 * Phase 2 (ADR-0002, ADR-0007). No runtime behavior exists in Phase 1.
 */
export const WORKER_QUEUE = "dpa-default" as const;

export type WorkerJobName = "transcode";
