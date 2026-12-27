"use client";

import * as React from "react";
import {
  commitNumericDraft,
  sanitizeNumericDraft,
} from "@/lib/video/editor-math";

interface NumericInputProps {
  value: number;
  min: number;
  max?: number;
  decimals?: number;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  onCommit: (nextValue: number) => void;
}

/**
 * Controlled numeric input designed for mobile/desktop NLE parameters:
 * - Keeps a local draft string while focused so clearing the field never snaps to 0
 * - Auto-selects all text on focus
 * - Strips redundant leading zeros ("08" -> "8") while preserving valid decimals ("0.5")
 * - Commits parsed, clamped value on blur, Enter, or unmount (closing a mobile sheet)
 */
export function NumericInput({
  value,
  min,
  max,
  decimals = 1,
  ariaLabel,
  disabled = false,
  className,
  onCommit,
}: NumericInputProps) {
  const formatVal = React.useCallback(
    (n: number) => {
      const safe = Number.isFinite(n) ? n : min;
      return String(Number(safe.toFixed(decimals)));
    },
    [min, decimals]
  );

  const [focused, setFocused] = React.useState(false);
  const [draft, setDraft] = React.useState(() => formatVal(value));
  const draftRef = React.useRef(draft);
  const focusedRef = React.useRef(false);
  const dirtyRef = React.useRef(false);
  const latestCommitRef = React.useRef(onCommit);
  const latestBoundsRef = React.useRef({ min, max, fallback: value, decimals });

  latestCommitRef.current = onCommit;
  latestBoundsRef.current = { min, max, fallback: value, decimals };

  // Sync external value changes only when NOT actively editing
  React.useEffect(() => {
    if (!focused) {
      const nextStr = formatVal(value);
      setDraft(nextStr);
      draftRef.current = nextStr;
      dirtyRef.current = false;
    }
  }, [value, focused, formatVal]);

  const flushCommit = React.useCallback(() => {
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    const bounds = latestBoundsRef.current;
    const committed = commitNumericDraft(draftRef.current, bounds);
    const formatted = formatVal(committed);
    setDraft(formatted);
    draftRef.current = formatted;
    latestCommitRef.current(committed);
  }, [formatVal]);

  // Commit any pending typed value if the parent Bottom Sheet closes while focused
  React.useEffect(() => {
    return () => {
      if (focusedRef.current && dirtyRef.current) {
        flushCommit();
      }
    };
  }, [flushCommit]);

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      disabled={disabled}
      value={draft}
      onFocus={(e) => {
        setFocused(true);
        focusedRef.current = true;
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const sanitized = sanitizeNumericDraft(e.target.value);
        setDraft(sanitized);
        draftRef.current = sanitized;
        dirtyRef.current = true;
      }}
      onBlur={() => {
        setFocused(false);
        focusedRef.current = false;
        flushCommit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          flushCommit();
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          dirtyRef.current = false;
          const reset = formatVal(value);
          setDraft(reset);
          draftRef.current = reset;
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
}
