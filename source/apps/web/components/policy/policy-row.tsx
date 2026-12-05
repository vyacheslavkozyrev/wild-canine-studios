"use client";

import { useEffect, useRef, type ReactNode } from "react";

// The policy list as a row on a phone (F-06 AC-026, screen 12): it scrolls
// sideways, and on load it is scrolled so the current policy is fully in
// view at the end of the row, with the one before it cut at the left edge as
// the cue that the row scrolls. The links are server-rendered children; only
// the scroll needs this component. From 1024 px the list is a column with no
// sideways overflow, so nothing moves.
export function PolicyRow({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const row = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const list = row.current;
    const current = list?.querySelector('[aria-current="page"]') ?? null;
    if (list === null || current === null) {
      return;
    }
    const end =
      list.getBoundingClientRect().right -
      parseFloat(getComputedStyle(list).paddingRight || "0");
    const overflow = current.getBoundingClientRect().right - end;
    if (overflow > 0) {
      list.scrollLeft += overflow;
    }
  }, []);

  return (
    <ul ref={row} className={className}>
      {children}
    </ul>
  );
}
