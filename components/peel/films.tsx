"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./peel.module.css";
import { Sheet, type FilmState } from "./sheet";

export type { FilmState };

const Sheets = createContext<Sheet | null>(null);

/**
 * Whatever is inside can wear a protective film (`useFilm`). All of them are drawn on one viewport-wide canvas in front
 * of everything else.
 */
export function Films({ children }: { children: ReactNode }) {
  const [sheet] = useState(() => new Sheet());
  const air = useRef<HTMLCanvasElement>(null);
  useEffect(() => sheet.mount(air.current!), [sheet]);
  return (
    <Sheets value={sheet}>
      {children}
      <canvas ref={air} className={styles.sheet} aria-hidden />
    </Sheets>
  );
}

/**
 * Puts a film on the element the returned ref is given to, cut to its size, with the pull tab at that end. Take
 * the tab and pull: the film peels off where it is pulled from, hangs from the pointer, and falls out of the
 * viewport when let go. What is under it works the whole time, film or no film. `onState` hears "on", "part" or
 * "off" as the film comes away. `nudge` shakes the tab to invite the hand to take hold of it.
 */
export function useFilm<T extends HTMLElement>(
  tab: "left" | "right" = "right",
  onState?: (state: FilmState) => void,
) {
  const ref = useRef<T>(null), sheet = useContext(Sheets);
  const report = useRef(onState);
  useEffect(() => {
    report.current = onState;
  });
  useEffect(() => {
    if (sheet && ref.current) return sheet.add(ref.current, tab, (state) => report.current?.(state));
  }, [sheet, tab]);
  const nudge = useCallback(() => {
    if (sheet && ref.current) sheet.nudge(ref.current);
  }, [sheet]);
  return { ref, nudge };
}
