// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TimerPanel } from "./TimerPanel";
import { defaultSnapshot } from "../types";
import type { TimerState } from "../types";

afterEach(cleanup);

function panelProps(timer: Partial<TimerState> = {}) {
  return {
    timer: { ...defaultSnapshot.timer, ...timer },
    activeTask: {
      id: "task",
      title: "Write the project brief",
      estimate: 2,
      completedPomodoros: 0,
      done: false,
      createdAt: 0,
      completedAt: null,
    },
    roundsBeforeLongBreak: 4,
    face: defaultSnapshot.settings.timerFace,
    onSetPhase: vi.fn(),
    onToggleTimer: vi.fn(),
    onReset: vi.fn(),
    onSkip: vi.fn(),
    onAddTask: vi.fn(),
    skipRequest: 0,
  };
}

function cycleCount(timer: Partial<TimerState>) {
  const { container } = render(
    <TimerPanel
      timer={{ ...defaultSnapshot.timer, ...timer }}
      activeTask={null}
      roundsBeforeLongBreak={4}
      face={defaultSnapshot.settings.timerFace}
      onSetPhase={vi.fn()}
      onToggleTimer={vi.fn()}
      onReset={vi.fn()}
      onSkip={vi.fn()}
      onAddTask={vi.fn()}
      skipRequest={0}
    />,
  );
  const element = container.querySelector(".cycle-count")!;
  return {
    announced: element.getAttribute("aria-label"),
    shown: element.querySelector("span")!.textContent,
  };
}

describe("the round count", () => {
  it.each([
    ["the first focus", { phase: "focus", completedInCycle: 0 }, "Round 1 of 4"],
    [
      "a short break after one round",
      { phase: "shortBreak", completedInCycle: 1 },
      "1 of 4 rounds",
    ],
    // The backend only resets the count after the long break, so this used to
    // be announced as "Round 5 of 4" over a screen reading "Cycle complete".
    ["the long break", { phase: "longBreak", completedInCycle: 4 }, "Cycle complete"],
  ] as const)("says what it shows during %s", (_name, timer, text) => {
    const { announced, shown } = cycleCount(timer);
    expect(shown).toBe(text);
    expect(announced).toBe(text);
  });
});

describe("skip requests", () => {
  it("ignores requests from before mount and handles the next press once", () => {
    const props = {
      timer: defaultSnapshot.timer,
      activeTask: null,
      roundsBeforeLongBreak: 4,
      face: defaultSnapshot.settings.timerFace,
      onSetPhase: vi.fn(),
      onToggleTimer: vi.fn(),
      onReset: vi.fn(),
      onSkip: vi.fn(),
      onAddTask: vi.fn(),
      skipRequest: 2,
    };
    const { rerender } = render(<TimerPanel {...props} />);
    expect(props.onSkip).not.toHaveBeenCalled();

    rerender(<TimerPanel {...props} skipRequest={3} />);
    expect(props.onSkip).toHaveBeenCalledTimes(1);

    rerender(<TimerPanel {...props} skipRequest={3} face="ring" />);
    expect(props.onSkip).toHaveBeenCalledTimes(1);
  });
});

describe("reset confirmation", () => {
  it.each(["running", "paused"] as const)(
    "requires an explicit confirmation before abandoning a %s focus",
    (status) => {
      const props = panelProps({ status, startedAt: 1_000 });
      render(<TimerPanel {...props} />);

      fireEvent.click(screen.getByRole("button", { name: "Reset" }));

      expect(props.onReset).not.toHaveBeenCalled();
      expect(screen.getByText(/recorded as abandoned without focus credit/)).toBeTruthy();
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep session" }));

      fireEvent.click(screen.getByRole("button", { name: "Restart interval" }));
      expect(props.onReset).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("group", { name: "Restart this interval?" })).toBeNull();
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: status === "running" ? "Pause" : "Resume" }),
      );
    },
  );

  it.each(["button", "Escape"])(
    "can keep the session with %s and restore Reset focus",
    (method) => {
      const props = panelProps({ status: "paused", startedAt: 1_000 });
      render(<TimerPanel {...props} />);
      const reset = screen.getByRole("button", { name: "Reset" });
      fireEvent.click(reset);
      const keep = screen.getByRole("button", { name: "Keep session" });

      if (method === "Escape") fireEvent.keyDown(keep, { key: "Escape" });
      else fireEvent.click(keep);

      expect(props.onReset).not.toHaveBeenCalled();
      expect(screen.queryByRole("group", { name: "Restart this interval?" })).toBeNull();
      expect(document.activeElement).toBe(reset);
    },
  );

  it.each([
    ["pause", { status: "paused" }],
    ["phase boundary", { phase: "shortBreak", status: "idle" }],
    ["replacement interval", { startedAt: 2_000 }],
  ] as const)("disarms when a %s arrives from the backend", (_name, change) => {
    const props = panelProps({ status: "running", startedAt: 1_000 });
    const { rerender } = render(<TimerPanel {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    rerender(<TimerPanel {...props} timer={{ ...props.timer, ...change }} />);

    expect(props.onReset).not.toHaveBeenCalled();
    expect(screen.queryByRole("group", { name: "Restart this interval?" })).toBeNull();
  });

  it("explains a break restart without warning about focus credit", () => {
    const props = panelProps({ phase: "shortBreak", status: "paused", startedAt: 1_000 });
    render(<TimerPanel {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    expect(props.onReset).not.toHaveBeenCalled();
    expect(screen.getByText(/The current break will be recorded as abandoned/)).toBeTruthy();
    expect(screen.queryByText(/focus credit/)).toBeNull();
  });

  it("dismisses reset confirmation when a skip request takes over", () => {
    const props = panelProps({ status: "paused", startedAt: 1_000 });
    const { rerender } = render(<TimerPanel {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    rerender(<TimerPanel {...props} skipRequest={1} />);

    expect(screen.queryByRole("group", { name: "Restart this interval?" })).toBeNull();
    expect(screen.getByRole("button", { name: "Discard session?" })).toBeTruthy();
    expect(props.onSkip).not.toHaveBeenCalled();
    expect(props.onReset).not.toHaveBeenCalled();
  });

  it("leaves Escape to an open dialog", () => {
    render(
      <>
        <TimerPanel {...panelProps({ status: "paused", startedAt: 1_000 })} />
        <div role="dialog" aria-label="Settings">
          <button type="button">Dialog control</button>
        </div>
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    const dialogControl = screen.getByRole("button", { name: "Dialog control" });
    dialogControl.focus();

    fireEvent.keyDown(dialogControl, { key: "Escape" });

    expect(screen.getByRole("group", { name: "Restart this interval?" })).toBeTruthy();
    expect(document.activeElement).toBe(dialogControl);
  });
});

describe("visible timer state", () => {
  it.each([
    ["idle", "focus", "Ready"],
    ["running", "focus", "Focusing"],
    ["running", "shortBreak", "On break"],
    ["running", "longBreak", "On break"],
    ["paused", "focus", "Paused"],
  ] as const)("labels %s %s as %s", (status, phase, expected) => {
    const { container } = render(<TimerPanel {...panelProps({ status, phase })} />);
    const label = container.querySelector(".timer-status")!;
    expect(label.textContent).toBe(expected);
    expect(label.getAttribute("aria-live")).toBe("polite");
    expect(container.querySelector(".timer-stage")?.hasAttribute("aria-live")).toBe(false);
    if (status === "paused") {
      expect(container.querySelector(".shortcut-hint")?.textContent).toContain("resume");
    }
  });
});

describe("the countdown it owns", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.title = "";
  });

  it("counts the window title and the progress bar down by itself while running", () => {
    vi.setSystemTime(60_000);
    const { container } = render(
      <TimerPanel
        timer={{
          ...defaultSnapshot.timer,
          status: "running",
          endsAt: 150_000,
          remainingSeconds: 90,
        }}
        activeTask={null}
        roundsBeforeLongBreak={4}
        face={defaultSnapshot.settings.timerFace}
        onSetPhase={vi.fn()}
        onToggleTimer={vi.fn()}
        onReset={vi.fn()}
        onSkip={vi.fn()}
        onAddTask={vi.fn()}
        skipRequest={0}
      />,
    );

    expect(document.title).toBe("2m · Focus · running — Pomodoro");
    const progress = () =>
      container.querySelector('[role="progressbar"]')!.getAttribute("aria-valuenow");
    expect(progress()).toBe("1410");

    act(() => void vi.advanceTimersByTime(60_000));

    expect(document.title).toBe("1m · Focus · running — Pomodoro");
    expect(progress()).toBe("1470");
  });
});
