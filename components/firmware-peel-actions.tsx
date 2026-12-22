"use client";

import Link from "next/link";
import { buttonVariants } from "@heroui/styles";
import { Download, Radio } from "lucide-react";
import { useRef, useState, type MouseEvent } from "react";

import { Films, useFilm } from "@/components/peel/films";
import { cn } from "@/lib/utils";
import styles from "./firmware-peel-actions.module.css";

/** After this many held-back presses, the next press goes through so nobody stays stuck behind the film. */
const RELEASE_AFTER = 2;

/** Puts a film on an action; until it is off, presses are held back and the film's tab gives a little shake instead. */
function usePeelGate<T extends HTMLElement>(tab: "left" | "right") {
  const [peeled, setPeeled] = useState(false);
  const blockedPresses = useRef(0);
  const { ref, nudge } = useFilm<T>(tab, (state) => {
    if (state === "off") setPeeled(true);
  });
  const onClick = (e: MouseEvent<T>) => {
    if (peeled) return;
    blockedPresses.current += 1;
    if (blockedPresses.current > RELEASE_AFTER) return;
    e.preventDefault();
    e.stopPropagation();
    nudge();
  };
  return { ref, peeled, onClick };
}

/**
 * The firmware page's two actions (flash, download). Both arrive with a protective film on: take the tab and peel
 * it off. A press before the film is off does nothing but shake the film's tab. A film that is let go falls out of
 * the bottom of the viewport.
 */
export function FirmwarePeelActions({ firmwareId }: { firmwareId: string }) {
  return (
    <Films>
      <PeelActions firmwareId={firmwareId} />
    </Films>
  );
}

function PeelActions({ firmwareId }: { firmwareId: string }) {
  const flash = usePeelGate<HTMLAnchorElement>("right");
  const download = usePeelGate<HTMLAnchorElement>("right");

  return (
    <>
      <Link
        ref={flash.ref}
        href={`/firmware/${firmwareId}/flash`}
        aria-disabled={flash.peeled ? undefined : true}
        onClick={flash.onClick}
        className={cn(
          buttonVariants({ variant: "primary", size: "md" }),
          "h-13 justify-center rounded-full px-7 text-base",
          styles.action,
        )}
      >
        <Radio className="size-5" />
        在线烧录
      </Link>
      <a
        ref={download.ref}
        href={`/api/firmware/${firmwareId}`}
        aria-disabled={download.peeled ? undefined : true}
        onClick={download.onClick}
        className={cn(
          buttonVariants({ variant: "outline", size: "md" }),
          "h-13 justify-center rounded-full px-7 text-base",
          styles.action,
        )}
      >
        <Download className="size-5" />
        下载固件
      </a>
    </>
  );
}
