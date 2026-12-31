import { capacitorKeyboard, removeListener } from "./components/platform-internals";

/** On the drawer that hosts Hyo while someone types in Hyo with the on-screen
 *  keyboard up. styles.css closes the space Obsidian keeps for its own buttons. */
const TYPING = "hyo-keyboard-up";
const LIFTED = "hyo-keyboard-lifted";
/** A hardware keyboard still reports a height, but only its accessory bar's. */
const MIN_KEYBOARD = 140;
/** Clear space between the message box and the keyboard. */
const GAP = 8;

const TEXT_ENTRY = "textarea, input, [contenteditable='true']";

/**
 * How far the panel has to rise for its message box to clear the keyboard, given
 * where the box sits now. 0 when Obsidian has already made the room.
 */
export function liftFor(cardBottom: number, windowHeight: number, keyboardHeight: number): number {
  if (keyboardHeight < MIN_KEYBOARD) return 0;
  const overlap = Math.round(cardBottom - (windowHeight - keyboardHeight) + GAP);
  return overlap > 4 ? overlap : 0;
}

/**
 * Keeps Hyo's message box on top of the on-screen keyboard (iOS Obsidian).
 *
 * The keyboard overlays the webview and doesn't show in visualViewport or
 * innerHeight, so its height comes from Capacitor's keyboard events. What
 * Obsidian does about it depends on the layout: a docked panel shrinks with the
 * app, a panel that slides over the note doesn't. It also shrinks after
 * keyboardWillShow, so one measurement then lifts a box that is about to move
 * anyway. The box is therefore measured again whenever the panel changes size,
 * and lifted only by what is still covered.
 *
 * Returns the function that stops it.
 */
export function keepAboveKeyboard(el: HTMLElement): () => void {
  let keyboardHeight = 0;
  let typing = false;
  let drawer: HTMLElement | null = null;

  const update = () => {
    const active = typing && keyboardHeight >= MIN_KEYBOARD;
    const host = active ? el.closest<HTMLElement>(".workspace-drawer") : null;
    if (drawer !== host) drawer?.removeClass(TYPING);
    host?.addClass(TYPING);
    drawer = host;

    // Measure where the box rests without a lift.
    el.removeClass(LIFTED);
    if (!active) return;
    const card = el.querySelector<HTMLElement>(".hyo-input-card");
    if (!card) return;
    const lift = liftFor(card.getBoundingClientRect().bottom, el.win.innerHeight, keyboardHeight);
    if (!lift) return;
    // The lift replaces the panel's own bottom padding, so carry that over.
    const own = parseFloat(el.win.getComputedStyle(el).paddingBottom) || 0;
    el.setCssProps({ "--hyo-keyboard-lift": `${lift + own}px` });
    el.addClass(LIFTED);
  };

  const setKeyboard = (height: number) => {
    keyboardHeight = height;
    if (height) typing = isTextEntry(el.doc.activeElement) && el.contains(el.doc.activeElement);
    update();
  };

  // The keyboard can stay up while the cursor moves between Hyo and another box.
  // Leaving a box isn't acted on: tapping a button in Hyo does that too, and the
  // button would move out from under the finger.
  const onFocusIn = (e: FocusEvent) => {
    const target = e.target as Element | null;
    if (!isTextEntry(target)) return;
    const inHyo = el.contains(target);
    if (inHyo === typing) return;
    typing = inHyo;
    update();
  };

  const observer = new ResizeObserver(update);
  if (el.parentElement) observer.observe(el.parentElement);
  // Folded, the panel can live in its own window, so listen on Hyo as well as
  // the main window, where every other box is.
  const main = window.document;
  main.addEventListener("focusin", onFocusIn);
  el.addEventListener("focusin", onFocusIn);

  const stop = [
    () => observer.disconnect(),
    () => main.removeEventListener("focusin", onFocusIn),
    () => el.removeEventListener("focusin", onFocusIn),
  ];

  const keyboard = capacitorKeyboard();
  if (keyboard) {
    const registrations = [
      // The reported height is used as it is: a hardware keyboard reports 0.
      keyboard.addListener("keyboardWillShow", (info) => setKeyboard(info?.keyboardHeight ?? 0)),
      keyboard.addListener("keyboardWillHide", () => setKeyboard(0)),
    ];
    stop.push(() => registrations.forEach(removeListener));
  } else {
    // No keyboard events: go by focus on the message box, with an estimate.
    const isInput = (t: EventTarget | null) => !!t && (t as Element).classList.contains("hyo-input");
    const onIn = (e: FocusEvent) => {
      if (isInput(e.target)) setKeyboard(Math.min(Math.round(el.win.innerHeight * 0.42), 360));
    };
    const onOut = (e: FocusEvent) => {
      if (isInput(e.target)) setKeyboard(0);
    };
    el.addEventListener("focusin", onIn);
    el.addEventListener("focusout", onOut);
    stop.push(
      () => el.removeEventListener("focusin", onIn),
      () => el.removeEventListener("focusout", onOut),
    );
  }

  return () => {
    stop.forEach((fn) => fn());
    drawer?.removeClass(TYPING);
    el.removeClass(LIFTED);
  };
}

function isTextEntry(target: Element | null): boolean {
  return !!target?.matches(TEXT_ENTRY);
}
