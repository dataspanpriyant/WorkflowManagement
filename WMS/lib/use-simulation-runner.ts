"use client";
import { useCallback, useMemo, useState } from "react";
import { createRunnerState, editRunner, isRunnerDirty, redoRunner, resetRunner, runRunner, undoRunner, type RunnerState } from "./simulation-runner";
export function useSimulationRunner<I, R>(initial: I, validate: (input: I) => string[], calculate: (input: I) => R) {
 const [state, setState] = useState<RunnerState<I, R>>(() => createRunnerState(initial));
 const errors = useMemo(() => validate(state.draft), [state.draft, validate]);
 return { ...state, errors, dirty: isRunnerDirty(state), edit: useCallback((draft: I, history = false) => setState((current) => editRunner(current, draft, history)), []), run: useCallback((ranAt?: string) => setState((current) => runRunner(current, validate, calculate, ranAt).state), [validate, calculate]), reset: useCallback(() => setState((current) => resetRunner(current, initial)), [initial]), undo: useCallback(() => setState(undoRunner), []), redo: useCallback(() => setState(redoRunner), []), compare: useCallback((open: boolean) => setState((current) => ({ ...current, compareOpen: !isRunnerDirty(current) && !!current.snapshot && open })), []), canRun: errors.length === 0, canCompare: !!state.snapshot && !isRunnerDirty(state), canExport: !!state.snapshot && !isRunnerDirty(state) };
}
