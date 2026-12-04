import { memo, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useModalFocus } from "../lib/useModalFocus";
import { AlertTriangle, X } from "lucide-react";
import type {
  CaptureStatus,
  NotificationFilter,
  Settings,
  TimerFace as TimerFaceId,
} from "../types";
import { TimerFace } from "./TimerFace";
import { DataSettings } from "./DataSettings";

/**
 * Previewed at 15:00 of a 25:00 interval so every face shows a partial state —
 * a full or empty ring tells the user nothing about how the face behaves.
 */
const PREVIEW_DURATION = 25 * 60;
const PREVIEW_REMAINING = 15 * 60;

const SETTINGS_SECTIONS = [
  { id: "timer", label: "Timer" },
  { id: "alerts", label: "Alerts" },
  { id: "capture", label: "Capture" },
  { id: "appearance", label: "Appearance" },
  { id: "data", label: "Data" },
  { id: "keyboard", label: "Keyboard" },
] as const;

const TIMER_FACES: { id: TimerFaceId; name: string; note: string }[] = [
  { id: "digits", name: "Digits", note: "Exact to the second" },
  { id: "ring", name: "Ring", note: "Proportion at a glance" },
  { id: "arc", name: "Arc", note: "A half-circle gauge" },
  { id: "analog", name: "Analog", note: "A wind-up kitchen dial" },
  { id: "orbit", name: "Orbit", note: "One dot, one revolution" },
  { id: "bar", name: "Bar", note: "A single depleting line" },
  { id: "blocks", name: "Blocks", note: "Twelve fixed segments" },
  { id: "pips", name: "Pips", note: "One mark per minute" },
  { id: "vessel", name: "Vessel", note: "A quantity draining" },
  { id: "words", name: "Words", note: "No numerals at all" },
];

interface SettingsDialogProps {
  open: boolean;
  settings: Settings;
  captureStatus: CaptureStatus;
  notificationCount: number;
  onClose: () => void;
  /** Keeps parent close routes, including Escape, locked during data transfer. */
  onBusyChange?: (busy: boolean) => void;
  /** Resolves to whether the settings were saved. A refused save keeps the dialog and the edits. */
  onSave: (settings: Settings) => Promise<boolean>;
  /** Plays the interval-finished sound once, so it can be heard before relying on it. Resolves when it has played or failed. */
  onPreviewSound: () => Promise<boolean>;
  onClearHistory: () => Promise<void>;
  onClearNotifications: () => Promise<void>;
}

// A named list of app names, added one at a time and removed by chip. Matching
// on the backend is case-insensitive, so a duplicate that differs only in case
// is silently folded into the existing entry rather than listed twice.
function AppListEditor({
  id,
  label,
  hint,
  items,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  items: string[];
  disabled: boolean;
  onChange: (items: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const cleaned = draft.trim();

  const add = () => {
    if (!cleaned) return;
    const known = items.some((item) => item.toLowerCase() === cleaned.toLowerCase());
    if (!known) onChange([...items, cleaned]);
    setDraft("");
  };

  return (
    <div className={`app-list ${disabled ? "setting-disabled" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <small id={`${id}-hint`}>{hint}</small>
      <div className="app-list-entry">
        <input
          id={id}
          type="text"
          value={draft}
          disabled={disabled}
          maxLength={64}
          placeholder="App name"
          aria-describedby={`${id}-hint`}
          onChange={(event) => setDraft(event.target.value)}
          // A name typed and never added was dropped by Save without a word,
          // leaving the app believed muted. Leaving the field adds it, and
          // every way of reaching Save leaves the field first.
          onBlur={add}
          onKeyDown={(event) => {
            // The dialog is one big form. Enter here means "add", not "save".
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
        />
        <button
          className="secondary-control"
          type="button"
          disabled={disabled || !cleaned}
          onClick={add}
        >
          Add
        </button>
      </div>
      {items.length > 0 && (
        <ul className="app-chips">
          {items.map((item, index) => (
            // Keyed and removed by position: a stored list written before this
            // editor existed may hold two entries that differ only in case, and
            // removing by value would take both.
            <li key={`${index}-${item}`}>
              <span>{item}</span>
              <button
                type="button"
                disabled={disabled}
                aria-label={`Remove ${item} from ${label.toLowerCase()}`}
                onClick={() => onChange(items.filter((_, position) => position !== index))}
              >
                <X aria-hidden="true" size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NumberSetting({
  id,
  label,
  value,
  min,
  max,
  suffix = "minutes",
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  // What is in the field while it is being typed in, which is not always a
  // valid value yet. Clamping on every keystroke made some values impossible
  // to type: with a minimum of 5, the "1" of "15" became 5 and the next key
  // made it 55; emptying a field to retype it snapped it to the minimum first.
  // The text is the user's until they leave the field; only a value already in
  // range is passed up as they type, and leaving the field settles the rest.
  const [text, setText] = useState(String(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setText(String(value));
  }, [value, editing]);

  const settle = () => {
    setEditing(false);
    const typed = Number(text);
    const settled =
      text.trim() === "" || !Number.isFinite(typed)
        ? value
        : Math.min(max, Math.max(min, Math.round(typed)));
    setText(String(settled));
    if (settled !== value) onChange(settled);
  };

  return (
    <div className="setting-row">
      <label htmlFor={id}>{label}</label>
      <div className="number-setting">
        <input
          id={id}
          type="number"
          value={text}
          min={min}
          max={max}
          onFocus={() => setEditing(true)}
          onBlur={settle}
          onKeyDown={(event) => {
            // Enter saves the form without leaving the field, so it settles
            // here first; otherwise the save took whatever in-range value was
            // last passed up — 15 for a typed 150. Flushed, so the save that
            // follows sees it.
            if (event.key === "Enter") flushSync(settle);
          }}
          onChange={(event) => {
            setEditing(true);
            setText(event.target.value);
            const typed = Number(event.target.value);
            if (
              event.target.value.trim() !== "" &&
              Number.isInteger(typed) &&
              typed >= min &&
              typed <= max
            ) {
              onChange(typed);
            }
          }}
        />
        <span>{suffix}</span>
      </div>
    </div>
  );
}

/**
 * Turns the monitor's reported health into something to show the user, or
 * `null` when the toggle and reality already agree and there is nothing to say.
 *
 * `saved` is the filter as the backend has it, not the unsaved draft: a checkbox
 * the user just ticked says nothing about a monitor that has not been asked to
 * start yet.
 */
function describeCapture(
  status: CaptureStatus,
  saved: boolean,
): { tone: "warning" | "info"; text: string } | null {
  if (status.state === "failed") {
    return {
      tone: "warning",
      text: `Capture is switched on but nothing is being watched. The desktop notification service refused the connection${
        status.detail ? `: ${status.detail}` : "."
      }`,
    };
  }
  if (status.state === "starting") {
    return { tone: "info", text: "Connecting to the desktop notification service…" };
  }
  if (saved && status.state === "off") {
    return {
      tone: "warning",
      text: "Capture is switched on but the watcher is not running. Turn it off and on again to retry.",
    };
  }
  return null;
}

function SettingsDialogComponent({
  open,
  settings,
  captureStatus,
  notificationCount,
  onClose,
  onBusyChange,
  onSave,
  onPreviewSound,
  onClearHistory,
  onClearNotifications,
}: SettingsDialogProps) {
  const [draft, setDraft] = useState(settings);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmClearNotifications, setConfirmClearNotifications] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dataBusy, setDataBusy] = useState(false);
  const dataBusyRef = useRef(false);
  const [previewing, setPreviewing] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  useModalFocus(open, dialogRef);

  // Every snapshot the backend broadcasts — a phase ending, a notification
  // being filed — carries a new `settings` object. Seeding the draft from
  // that object on each change wiped whatever the user was in the middle of
  // typing. The draft is seeded once, when the dialog opens, and belongs to the
  // user until they save or cancel.
  const latestSettings = useRef(settings);
  latestSettings.current = settings;
  useEffect(() => {
    if (!open) return;
    setDraft(latestSettings.current);
    setConfirmClear(false);
    setConfirmClearNotifications(false);
    setSaving(false);
  }, [open]);

  if (!open) return null;

  const close = () => {
    if (!dataBusyRef.current) onClose();
  };
  const changeDataBusy = (busy: boolean) => {
    dataBusyRef.current = busy;
    setDataBusy(busy);
    onBusyChange?.(busy);
  };
  const filter = draft.notificationFilter;
  const setFilter = (patch: Partial<NotificationFilter>) =>
    setDraft({ ...draft, notificationFilter: { ...filter, ...patch } });
  const captureOff = !filter.enabled;
  // What is really happening on the bus, which is not the same as what the
  // checkbox asks for: the session bus can refuse to hand out a monitor.
  const captureNotice = describeCapture(captureStatus, settings.notificationFilter.enabled);
  const jumpToSection = (id: (typeof SETTINGS_SECTIONS)[number]["id"]) => {
    const section = dialogRef.current?.querySelector<HTMLElement>(`#settings-section-${id}`);
    // Moving focus as well as the scroll position means the next Tab enters
    // the chosen section. Keeping every section mounted preserves drafts and
    // pending import previews when the user moves between them.
    section?.scrollIntoView({ block: "start" });
    section?.focus({ preventScroll: true });
  };

  return (
    <div
      className="dialog-backdrop settings-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section
        className="dialog settings-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <header className="dialog-header">
          <h2 id="settings-title">Settings</h2>
          <button
            className="icon-button"
            type="button"
            onClick={close}
            disabled={dataBusy}
            aria-label="Close settings"
          >
            <X aria-hidden="true" size={19} />
          </button>
        </header>
        <nav className="settings-navigation" aria-label="Settings sections">
          {SETTINGS_SECTIONS.map((section) => (
            <a
              key={section.id}
              href={`#settings-section-${section.id}`}
              onClick={(event) => {
                event.preventDefault();
                jumpToSection(section.id);
              }}
            >
              {section.label}
            </a>
          ))}
        </nav>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (saving || dataBusyRef.current) return;
            setSaving(true);
            // Only a save that happened closes the dialog. Closing on a refused
            // one discarded every edit along with the error that explained why.
            void onSave(draft).then((saved) => {
              setSaving(false);
              if (saved) close();
            });
          }}
        >
          <div className="settings-scroll">
            <fieldset id="settings-section-timer" tabIndex={-1}>
              <legend>Timing</legend>
              <NumberSetting
                id="focus-minutes"
                label="Focus"
                value={draft.focusMinutes}
                min={1}
                max={120}
                onChange={(focusMinutes) => setDraft({ ...draft, focusMinutes })}
              />
              <NumberSetting
                id="short-minutes"
                label="Short break"
                value={draft.shortBreakMinutes}
                min={1}
                max={45}
                onChange={(shortBreakMinutes) => setDraft({ ...draft, shortBreakMinutes })}
              />
              <NumberSetting
                id="long-minutes"
                label="Long break"
                value={draft.longBreakMinutes}
                min={5}
                max={60}
                onChange={(longBreakMinutes) => setDraft({ ...draft, longBreakMinutes })}
              />
              <NumberSetting
                id="round-count"
                label="Rounds before a long break"
                value={draft.roundsBeforeLongBreak}
                min={2}
                max={8}
                suffix="rounds"
                onChange={(roundsBeforeLongBreak) => setDraft({ ...draft, roundsBeforeLongBreak })}
              />
            </fieldset>

            <fieldset>
              <legend>Flow</legend>
              <label className="toggle-row">
                <span>
                  <strong>Start breaks automatically</strong>
                  <small>Move straight into recovery when focus ends.</small>
                </span>
                <input
                  type="checkbox"
                  checked={draft.autoStartBreaks}
                  onChange={(event) =>
                    setDraft({ ...draft, autoStartBreaks: event.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>
                  <strong>Start focus automatically</strong>
                  <small>Begin the next selected task when a break ends.</small>
                </span>
                <input
                  type="checkbox"
                  checked={draft.autoStartFocus}
                  onChange={(event) => setDraft({ ...draft, autoStartFocus: event.target.checked })}
                />
              </label>
            </fieldset>

            <fieldset id="settings-section-alerts" tabIndex={-1}>
              <legend>Alerts</legend>
              <label className="toggle-row">
                <span>
                  <strong>Desktop notifications</strong>
                  <small>
                    Show a desktop notification when an interval ends or a task is completed.
                  </small>
                </span>
                <input
                  type="checkbox"
                  checked={draft.notifications}
                  onChange={(event) => setDraft({ ...draft, notifications: event.target.checked })}
                />
              </label>
              <label className="toggle-row">
                <span>
                  <strong>Sound</strong>
                  <small>
                    Play a sound from the desktop’s sound theme when an interval ends or a task is
                    completed — also while this window is hidden in the tray.
                  </small>
                </span>
                <input
                  type="checkbox"
                  checked={draft.sound}
                  onChange={(event) => setDraft({ ...draft, sound: event.target.checked })}
                />
              </label>
              <div className="setting-row">
                <span className="setting-hint">Hear the interval-finished sound now.</span>
                <button
                  className="text-button"
                  type="button"
                  disabled={previewing}
                  onClick={() => {
                    setPreviewing(true);
                    void onPreviewSound().finally(() => setPreviewing(false));
                  }}
                >
                  {previewing ? "Playing…" : "Test sound"}
                </button>
              </div>
            </fieldset>

            <fieldset id="settings-section-capture" tabIndex={-1}>
              <legend>Notification capture</legend>
              <p className="fieldset-note">
                Pomodoro can watch the desktop notification service and file a copy of what other
                apps send, so it can be read after the interval instead of during it. Watching does
                not hide anything: banners still appear and sounds still play unless you also
                silence them below. Captured text stays in Pomodoro’s local data on this machine. It
                is never sent anywhere, and the app makes no network requests. Capture stays off
                until you turn it on here.
              </p>
              <label className="toggle-row">
                <span>
                  <strong>Capture desktop notifications</strong>
                  <small>Off by default. Nothing is watched until this is on.</small>
                </span>
                <input
                  type="checkbox"
                  checked={filter.enabled}
                  onChange={(event) => setFilter({ enabled: event.target.checked })}
                />
              </label>
              {captureNotice && (
                <p className={`capture-status ${captureNotice.tone}`} role="status">
                  {captureNotice.tone === "warning" && (
                    <AlertTriangle aria-hidden="true" size={15} />
                  )}
                  <span>{captureNotice.text}</span>
                </p>
              )}
              <div className={`setting-row ${captureOff ? "setting-disabled" : ""}`}>
                <label htmlFor="min-urgency">Minimum urgency</label>
                <select
                  id="min-urgency"
                  value={String(filter.minUrgency)}
                  disabled={captureOff}
                  onChange={(event) =>
                    setFilter({
                      minUrgency: Number(event.target.value) as NotificationFilter["minUrgency"],
                    })
                  }
                >
                  <option value="0">Low and above</option>
                  <option value="1">Normal and above</option>
                  <option value="2">Urgent only</option>
                </select>
              </div>
              <label className={`toggle-row ${captureOff ? "setting-disabled" : ""}`}>
                <span>
                  <strong>Only during focus</strong>
                  <small>Ignore anything that arrives outside a focus interval.</small>
                </span>
                <input
                  type="checkbox"
                  checked={filter.focusOnly}
                  disabled={captureOff}
                  onChange={(event) => setFilter({ focusOnly: event.target.checked })}
                />
              </label>
              <AppListEditor
                id="muted-apps"
                label="Muted apps"
                hint="Never captured. Muting wins over priority."
                items={filter.mutedApps}
                disabled={captureOff}
                onChange={(mutedApps) => setFilter({ mutedApps })}
              />
              <AppListEditor
                id="priority-apps"
                label="Priority apps"
                hint="Always captured, ignoring minimum urgency and the focus-only rule."
                items={filter.priorityApps}
                disabled={captureOff}
                onChange={(priorityApps) => setFilter({ priorityApps })}
              />
              <label className="toggle-row">
                <span>
                  <strong>Silence banners during focus</strong>
                  <small>
                    Switches the desktop’s own Do Not Disturb on for the length of each focus
                    interval and switches it back afterwards. This changes a GNOME setting outside
                    Pomodoro, so it is off by default. Banners you had already turned off are left
                    alone.
                  </small>
                </span>
                <input
                  type="checkbox"
                  checked={draft.silenceBannersDuringFocus}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      silenceBannersDuringFocus: event.target.checked,
                    })
                  }
                />
              </label>
            </fieldset>

            <fieldset id="settings-section-appearance" tabIndex={-1}>
              <legend>Appearance</legend>
              <div className="setting-row">
                <label htmlFor="theme">Theme</label>
                <select
                  id="theme"
                  value={draft.theme}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      theme: event.target.value as Settings["theme"],
                    })
                  }
                >
                  <option value="system">System</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </div>
              <p className="setting-hint">
                System follows your desktop’s light or dark appearance. Accent color, high contrast
                and reduced motion follow the desktop in every theme.
              </p>

              <div className="setting-stack">
                <span className="setting-stack-label" id="timer-face-label">
                  Timer face
                </span>
                <p className="setting-hint">
                  How the remaining time is drawn. Each one trades precision for calm differently.
                </p>
                <div className="face-picker" role="group" aria-labelledby="timer-face-label">
                  {TIMER_FACES.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={draft.timerFace === option.id}
                      className={`face-option${draft.timerFace === option.id ? " selected" : ""}`}
                      onClick={() => setDraft({ ...draft, timerFace: option.id })}
                    >
                      <span className="face-preview" aria-hidden="true">
                        <TimerFace
                          face={option.id}
                          phase="focus"
                          remainingSeconds={PREVIEW_REMAINING}
                          durationSeconds={PREVIEW_DURATION}
                          phaseLabel="Focus"
                        />
                      </span>
                      <span className="face-name">{option.name}</span>
                      <span className="face-note">{option.note}</span>
                    </button>
                  ))}
                </div>
              </div>
            </fieldset>

            <div id="settings-section-data" tabIndex={-1} role="group" aria-label="Backup and data">
              <DataSettings onImported={close} onBusyChange={changeDataBusy} />
            </div>

            <fieldset>
              <legend>Data</legend>
              <div className="data-row">
                <span>
                  <strong>Session history</strong>
                  <small>
                    Tasks stay in place. A recovery copy is saved before session records are
                    cleared.
                  </small>
                </span>
                {confirmClear ? (
                  <span className="clear-confirm">
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => setConfirmClear(false)}
                    >
                      Cancel
                    </button>
                    <button
                      className="danger-button"
                      type="button"
                      onClick={() => void onClearHistory()}
                    >
                      Confirm clear
                    </button>
                  </span>
                ) : (
                  <button
                    className="secondary-control"
                    type="button"
                    onClick={() => setConfirmClear(true)}
                  >
                    Clear history
                  </button>
                )}
              </div>
              <div className="data-row">
                <span>
                  <strong>Captured notifications</strong>
                  <small>
                    {notificationCount === 0
                      ? "Nothing is filed right now."
                      : `Removes all ${notificationCount} copies from the active data file. Tasks already made from them stay. Older backups and exports may still contain the message text.`}
                  </small>
                </span>
                {confirmClearNotifications ? (
                  <span className="clear-confirm">
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => setConfirmClearNotifications(false)}
                    >
                      Cancel
                    </button>
                    <button
                      className="danger-button"
                      type="button"
                      onClick={() => void onClearNotifications()}
                    >
                      Confirm clear
                    </button>
                  </span>
                ) : (
                  <button
                    className="secondary-control"
                    type="button"
                    disabled={notificationCount === 0}
                    onClick={() => setConfirmClearNotifications(true)}
                  >
                    Clear captured
                  </button>
                )}
              </div>
            </fieldset>

            <fieldset id="settings-section-keyboard" tabIndex={-1}>
              <legend>Keyboard</legend>
              <dl className="shortcut-list">
                <div>
                  <dt>
                    <kbd>Space</kbd>
                  </dt>
                  <dd>Start or pause</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Ctrl I</kbd>
                  </dt>
                  <dd>Capture interruption</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Ctrl N</kbd>
                  </dt>
                  <dd>Add task</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Ctrl S</kbd>
                  </dt>
                  <dd>Skip interval</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Ctrl 1–3</kbd>
                  </dt>
                  <dd>Choose timer mode</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Ctrl ,</kbd>
                  </dt>
                  <dd>Open settings</dd>
                </div>
              </dl>
            </fieldset>
          </div>
          <div className="dialog-actions settings-actions">
            <button className="text-button" type="button" onClick={close} disabled={dataBusy}>
              Cancel
            </button>
            <button className="small-primary" type="submit" disabled={dataBusy || saving}>
              {saving ? "Saving…" : "Save settings"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

/**
 * Memoised: the window re-renders every second while the timer runs, and this
 * component has nothing to do with the countdown. Its props are stable
 * callbacks and slices of the snapshot, so it only re-renders when something
 * it shows actually changed.
 */
export const SettingsDialog = memo(SettingsDialogComponent);
