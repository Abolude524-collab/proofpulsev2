import { useCallback, useEffect, useRef, useState } from "react";

import { analyzeStream, type AnalyzeParams } from "../services/api";
import type {
  AnalyzeErrorPayload,
  AnalyzeStage,
  EvidenceReport,
} from "../shared/types";

/**
 * Lifecycle of a single analysis:
 *
 * idle → submitting → streaming → done
 *             ↓            ↓
 *           error ←────────┘
 *             ↓
 *           idle (reset)
 *
 * `submitting` covers the request being sent and the pipeline starting up.
 * The first `stage` event moves the machine to `streaming`, which is what a
 * progress UI should key its animation on.
 */
export type AnalysisState = "idle" | "submitting" | "streaming" | "done" | "error";

/** Re-exported so screens can type their draft input without importing the service. */
export type { AnalyzeParams };

export interface UseAnalysisReturn {
  submit: (params: AnalyzeParams) => void;
  cancel: () => void;
  reset: () => void;
  state: AnalysisState;
  stage: AnalyzeStage | null;
  report: EvidenceReport | null;
  error: AnalyzeErrorPayload | null;
}

export function useAnalysis(): UseAnalysisReturn {
  const [state, setState] = useState<AnalysisState>("idle");
  const [stage, setStage] = useState<AnalyzeStage | null>(null);
  const [report, setReport] = useState<EvidenceReport | null>(null);
  const [error, setError] = useState<AnalyzeErrorPayload | null>(null);

  /** Non-null only while a request is in flight, and the single-flight guard. */
  const controllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, []);

  const submit = useCallback((params: AnalyzeParams) => {
    // One request at a time: a second submit while streaming would double the
    // work and make the reported stage ambiguous.
    if (controllerRef.current !== null) return;

    const controller = new AbortController();
    controllerRef.current = controller;

    setStage(null);
    setReport(null);
    setError(null);
    setState("submitting");

    analyzeStream(
      params,
      {
        onStage: (nextStage) => {
          if (!mountedRef.current) return;
          setStage(nextStage);
          setState((current) =>
            current === "submitting" || current === "streaming"
              ? "streaming"
              : current,
          );
        },
        onResult: (nextReport) => {
          controllerRef.current = null;
          if (!mountedRef.current) return;
          setReport(nextReport);
          setState("done");
        },
        onError: (payload) => {
          controllerRef.current = null;
          if (!mountedRef.current) return;
          setError(payload);
          setState("error");
        },
      },
      controller.signal,
    );
  }, []);

  const cancel = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;

    controllerRef.current = null;
    controller.abort();
    setStage(null);
    setState("idle");
  }, []);

  const reset = useCallback(() => {
    const controller = controllerRef.current;
    controllerRef.current = null;
    controller?.abort();

    setState("idle");
    setStage(null);
    setReport(null);
    setError(null);
  }, []);

  return { submit, cancel, reset, state, stage, report, error };
}
