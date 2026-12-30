import React from "react";

/**
 * The one round button at the end of the input box, as Grok Bot does it:
 *   - Claude is answering → stop;
 *   - there's something to send → send;
 *   - the box is empty → start a voice call.
 * Typing swaps call → send; clearing swaps back. During a call the call bar
 * is the control, so the button stays send. While dictating it's send too:
 * one tap finishes the take and sends it. Shared by desktop and the phone.
 */

export type SendButtonMode = "stop" | "send" | "call";

export function sendButtonMode(opts: { generating: boolean; hasContent: boolean; inCall: boolean; sendWhileGenerating?: boolean; dictating?: boolean }): SendButtonMode {
  if (opts.dictating) return "send";
  // Where Return doesn't send, the button is the only way to queue a follow-up.
  if (opts.generating) return opts.sendWhileGenerating && opts.hasContent ? "send" : "stop";
  if (opts.hasContent || opts.inCall) return "send";
  return "call";
}

/**
 * Pressing the button must not take focus from the message box. On the phone,
 * losing focus closes the keyboard, the input card drops with it, and the tap
 * lands on nothing: the first tap only closed the keyboard. Keeping focus
 * where it is lets the one tap reach the button.
 */
function keepFocus(e: React.PointerEvent | React.MouseEvent) {
  e.preventDefault();
}

export function SendButton({
  mode,
  onSend,
  onStop,
  onCall,
  disabled,
}: {
  mode: SendButtonMode;
  onSend: () => void;
  onStop: () => void;
  onCall: () => void;
  /** Greys out send while a take is being transcribed. */
  disabled?: boolean;
}) {
  if (mode === "stop") {
    return (
      <button className="hyo-send-btn hyo-stop" title="Stop generation" aria-label="Stop generation" onClick={onStop} onPointerDown={keepFocus} onMouseDown={keepFocus}>
        <svg width="16" height="16" viewBox="0 0 16 16">
          <rect x="3" y="3" width="10" height="10" rx="1" fill="currentColor" />
        </svg>
      </button>
    );
  }
  if (mode === "call") {
    return (
      <button className="hyo-send-btn hyo-call" title="Start a voice call" aria-label="Start a voice call" onClick={onCall} onPointerDown={keepFocus} onMouseDown={keepFocus}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 10v4" />
          <path d="M7.5 6.5v11" />
          <path d="M12 3.5v17" />
          <path d="M16.5 7.5v9" />
          <path d="M21 10v4" />
        </svg>
      </button>
    );
  }
  return (
    <button className="hyo-send-btn" title="Send (Enter)" aria-label="Send" onClick={onSend} onPointerDown={keepFocus} onMouseDown={keepFocus} disabled={disabled}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <path d="M8 14V2M8 2L3 7M8 2L13 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
