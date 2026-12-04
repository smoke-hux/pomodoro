import { memo, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import type { FocusTask, Phase, TimerFace as TimerFaceId, TimerState } from "../types";
import { useCountdown } from "../lib/useCountdown";
import { TimerFace } from "./TimerFace";

const phaseLabels: Record<Phase, string> = {
  focus: "Focus",
  shortBreak: "Short break",
  longBreak: "Long break",
};

interface TimerPanelProps {
  timer: TimerState;
  activeTask: FocusTask | null;
  roundsBeforeLongBreak: number;
  face: TimerFaceId;
  onSetPhase: (phase: Phase) => void;
  onToggleTimer: () => void;
  onReset: () => void;
  onSkip: () => void;
  onAddTask: () => void;
  /** Ctrl+S raises this counter; reacting to it runs the same skip flow as the button. */
  skipRequest: number;
}

function TimerPanelComponent({
  timer,
  activeTask,
  roundsBeforeLongBreak,
  face,
  onSetPhase,
  onToggleTimer,
  onReset,
  onSkip,
  onAddTask,
  skipRequest,
}: TimerPanelProps) {
  // The countdown lives here, not in the snapshot. The backend sends a
  // deadline and this panel counts down to it locally; the snapshot only
  // changes when something other than the clock does. Owning the tick keeps
  // the once-a-second render inside this memoised panel.
  const remainingSeconds = useCountdown(timer);

  const minutesLeft = Math.ceil(remainingSeconds / 60);
  useEffect(() => {
    document.title = `${minutesLeft}m · ${timer.phase === "focus" ? "Focus" : "Break"} · ${timer.status} — Pomodoro`;
  }, [minutesLeft, timer.phase, timer.status]);

  const progress =
    timer.durationSeconds > 0
      ? ((timer.durationSeconds - remainingSeconds) / timer.durationSeconds) * 100
      : 0;
  const needsTask = timer.phase === "focus" && !activeTask;

  // Skipping a break costs nothing. Skipping a focus interval throws away the
  // elapsed work — and the control sits next to Reset with the same styling, so
  // it asks once first. Breaks stay a single click.
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  const timerButtonRef = useRef<HTMLButtonElement>(null);
  const skipButtonRef = useRef<HTMLButtonElement>(null);
  const keepSessionRef = useRef<HTMLButtonElement>(null);
  const resetConfirmationRef = useRef<HTMLDivElement>(null);
  const skipDiscardsCredit = timer.phase === "focus" && timer.status !== "idle";

  useEffect(() => {
    setConfirmSkip(false);
    // A confirmation belongs to one interval and state. A tray action or a
    // phase boundary must not leave an old confirmation armed for new work.
    if (resetConfirmationRef.current?.contains(document.activeElement)) {
      const target = resetButtonRef.current?.disabled
        ? timerButtonRef.current
        : resetButtonRef.current;
      target?.focus();
    }
    setConfirmReset(false);
  }, [timer.phase, timer.status, timer.startedAt]);

  useEffect(() => {
    if (!confirmReset) return;
    keepSessionRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      // Dialogs and row menus own Escape while they are open. Otherwise the
      // inline confirmation can be dismissed even after tabbing past it.
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        (event.target instanceof HTMLElement && event.target.closest('[role="dialog"]')) ||
        document.querySelector("details.row-menu[open]")
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setConfirmReset(false);
      resetButtonRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [confirmReset]);

  useEffect(() => {
    if (!confirmSkip) return;
    const timeout = window.setTimeout(() => setConfirmSkip(false), 4_000);
    return () => window.clearTimeout(timeout);
  }, [confirmSkip]);

  const handleSkip = () => {
    if (resetConfirmationRef.current?.contains(document.activeElement)) {
      skipButtonRef.current?.focus();
    }
    setConfirmReset(false);
    if (skipDiscardsCredit && !confirmSkip) {
      setConfirmSkip(true);
      return;
    }
    setConfirmSkip(false);
    onSkip();
  };

  const cancelReset = () => {
    setConfirmReset(false);
    resetButtonRef.current?.focus();
  };

  const requestReset = () => {
    setConfirmSkip(false);
    if (timer.status !== "idle") {
      setConfirmReset(true);
      return;
    }
    onReset();
  };

  // Ctrl+S raises this counter. The latest handleSkip goes in a ref so the
  // effect can depend on just the counter: depending on handleSkip would rerun
  // it on every confirmSkip change and confirm and skip in the same press.
  const handleSkipRef = useRef(handleSkip);
  useEffect(() => {
    handleSkipRef.current = handleSkip;
  });
  const lastSkipRequest = useRef(skipRequest);
  useEffect(() => {
    if (skipRequest === lastSkipRequest.current) return;
    lastSkipRequest.current = skipRequest;
    handleSkipRef.current();
  }, [skipRequest]);

  // Said and shown from the same string. The label used to be worked out
  // separately, unclamped and blind to the phase: "Round 5 of 4" was announced
  // over a screen reading "Cycle complete".
  const cycleText =
    timer.phase === "focus"
      ? `Round ${Math.min(timer.completedInCycle + 1, roundsBeforeLongBreak)} of ${roundsBeforeLongBreak}`
      : timer.phase === "longBreak"
        ? "Cycle complete"
        : `${timer.completedInCycle} of ${roundsBeforeLongBreak} rounds`;

  const actionLabel =
    timer.status === "running"
      ? "Pause"
      : timer.status === "paused"
        ? "Resume"
        : timer.phase === "focus"
          ? "Start focus"
          : "Start break";
  const statusLabel =
    timer.status === "paused"
      ? "Paused"
      : timer.status === "idle"
        ? "Ready"
        : timer.phase === "focus"
          ? "Focusing"
          : "On break";

  return (
    <section className={`timer-panel phase-${timer.phase}`} aria-labelledby="timer-heading">
      <div className="phase-tabs" role="group" aria-label="Timer mode">
        {(Object.keys(phaseLabels) as Phase[]).map((phase) => (
          <button
            key={phase}
            type="button"
            aria-pressed={timer.phase === phase}
            disabled={timer.status !== "idle"}
            onClick={() => onSetPhase(phase)}
          >
            {phaseLabels[phase]}
          </button>
        ))}
      </div>

      <div className="cycle-count" aria-label={cycleText}>
        <span>{cycleText}</span>
        <span className="round-marks" aria-hidden="true">
          {Array.from({ length: roundsBeforeLongBreak }, (_, index) => (
            <i key={index} className={index < timer.completedInCycle ? "filled" : ""} />
          ))}
        </span>
      </div>

      <div className="timer-stage">
        <h1 id="timer-heading" className="visually-hidden">
          {phaseLabels[timer.phase]} timer
        </h1>
        <p className="timer-status" role="status" aria-live="polite" aria-atomic="true">
          {statusLabel}
        </p>
        <TimerFace
          face={face}
          phase={timer.phase}
          remainingSeconds={remainingSeconds}
          durationSeconds={timer.durationSeconds}
          phaseLabel={phaseLabels[timer.phase]}
        />
        {face === "ring" || face === "bar" ? null : (
          <div
            className="progress-track"
            role="progressbar"
            aria-label={`${phaseLabels[timer.phase]} progress`}
            aria-valuemin={0}
            aria-valuemax={timer.durationSeconds}
            aria-valuenow={Math.round(timer.durationSeconds - remainingSeconds)}
          >
            <span
              style={{
                transform: `scaleX(${Math.min(100, Math.max(0, progress)) / 100})`,
              }}
            />
          </div>
        )}

        <div className="session-task">
          {timer.phase === "focus" ? (
            activeTask ? (
              <>
                <strong>{activeTask.title}</strong>
                <span>
                  session {activeTask.completedPomodoros + 1} of {activeTask.estimate}
                </span>
              </>
            ) : (
              <>
                <strong>No task selected</strong>
                <button type="button" className="inline-action" onClick={onAddTask}>
                  Add a task to begin
                </button>
              </>
            )
          ) : (
            <>
              <strong>
                {timer.phase === "longBreak" ? "Take a proper break" : "Step away for a moment"}
              </strong>
              <span>Look away from the screen, move, and reset.</span>
            </>
          )}
        </div>

        <div className="timer-controls">
          <button
            ref={timerButtonRef}
            className="primary-control"
            type="button"
            onClick={onToggleTimer}
            disabled={needsTask}
          >
            {timer.status === "running" ? (
              <Pause aria-hidden="true" size={18} />
            ) : (
              <Play aria-hidden="true" size={18} fill="currentColor" />
            )}
            {actionLabel}
          </button>
          <button
            ref={resetButtonRef}
            className="secondary-control"
            type="button"
            onClick={requestReset}
            disabled={timer.status === "idle" && remainingSeconds === timer.durationSeconds}
            title="Reset this interval"
            aria-expanded={confirmReset}
            aria-controls={confirmReset ? "reset-confirmation" : undefined}
          >
            <RotateCcw aria-hidden="true" size={17} /> Reset
          </button>
          <button
            ref={skipButtonRef}
            className={`secondary-control${confirmSkip ? " confirming" : ""}`}
            type="button"
            onClick={handleSkip}
            title={timer.phase === "focus" ? "End focus without credit" : "Skip this break"}
          >
            <SkipForward aria-hidden="true" size={17} /> {confirmSkip ? "Discard session?" : "Skip"}
          </button>
        </div>
        {confirmReset && (
          <div
            className="reset-confirmation"
            id="reset-confirmation"
            ref={resetConfirmationRef}
            role="group"
            aria-label="Restart this interval?"
            aria-describedby="reset-consequence"
          >
            <p id="reset-consequence">
              {timer.phase === "focus"
                ? "Restart this focus? The current session will be recorded as abandoned without focus credit."
                : "Restart this break? The current break will be recorded as abandoned."}
            </p>
            <div className="reset-confirmation-actions">
              <button
                className="danger-button"
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  timerButtonRef.current?.focus();
                  onReset();
                }}
              >
                Restart interval
              </button>
              <button
                ref={keepSessionRef}
                className="secondary-control"
                type="button"
                onClick={cancelReset}
              >
                Keep session
              </button>
            </div>
          </div>
        )}
        <p className="shortcut-hint">
          <kbd>Space</kbd>{" "}
          {timer.status === "running" ? "pause" : timer.status === "paused" ? "resume" : "start"}
          <span aria-hidden="true">·</span>
          <kbd>Ctrl I</kbd> capture a distraction
          <span aria-hidden="true">·</span>
          <kbd>Ctrl S</kbd> skip
        </p>
      </div>
    </section>
  );
}

/**
 * Memoised: this panel owns the countdown and the rest of the window does
 * not. Its other props are stable callbacks and slices of the snapshot, so
 * the once-a-second tick re-renders nothing outside this panel.
 */
export const TimerPanel = memo(TimerPanelComponent);
