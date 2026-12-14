"use client";

import { useContext, useEffect, useRef, useState } from "react";
import type { Wrap } from "@/lib/wrap/types";
import { shareText } from "./cards";
import { recordReel, reelFormat, type ReelResult } from "./reel";
import { StoryMusic } from "./story-music";

type State =
  | { step: "idle" }
  | { step: "recording"; progress: number }
  | { step: "done"; reel: ReelResult; url: string }
  | { step: "failed"; message: string };

/** "Save as video": records the wrap as a short vertical reel with its soundtrack, in the browser. */
export function ReelMaker({ wrap, cardUrl, fileName }: { wrap: Wrap; cardUrl: string; fileName: string }) {
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<State>({ step: "idle" });
  const storyMusic = useContext(StoryMusic);
  const release = useRef<(() => void) | null>(null);

  // The story's music is silenced while the reel records with its own track, and comes back
  // (as it was, muted or not) once the video screen is closed.
  const close = () => {
    release.current?.();
    release.current = null;
    setState({ step: "idle" });
  };
  useEffect(() => () => release.current?.(), []);

  // Feature detection has to wait for the browser; the server can't know.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading a browser capability once, after mount
    setSupported(reelFormat() !== null);
  }, []);
  useEffect(() => () => void (state.step === "done" && URL.revokeObjectURL(state.url)), [state]);

  if (!supported) return null;

  const record = async () => {
    release.current ??= storyMusic.hold();
    setState({ step: "recording", progress: 0 });
    try {
      const reel = await recordReel(wrap, cardUrl, (progress) => setState({ step: "recording", progress }));
      setState({ step: "done", reel, url: URL.createObjectURL(reel.blob) });
    } catch (error) {
      setState({ step: "failed", message: error instanceof Error ? error.message : "Recording failed." });
    }
  };

  const share = async (reel: ReelResult) => {
    const file = new File([reel.blob], `${fileName}.${reel.extension}`, { type: reel.blob.type });
    // The caption travels with the video where the app keeps it (chats, X, Telegram...).
    const caption = `${shareText(wrap)} Make yours: ${window.location.origin}`;
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: caption }).catch(() => undefined);
  };

  return (
    <>
      <button
        onClick={record}
        className="flex h-[11cqw] min-h-11 items-center justify-center gap-[2cqw] rounded-full border border-white/30 text-[4cqw] font-semibold"
      >
        <svg viewBox="0 0 24 24" className="size-[4.6cqw]" fill="currentColor" aria-hidden="true">
          <path d="M4 6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v2.5l4-2.5v12l-4-2.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
        </svg>
        Save as video
      </button>

      {state.step !== "idle" && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-[4cqw] bg-ink p-[7cqw] text-center">
          {state.step === "recording" && (
            <>
              <div className="display text-[9cqw]">Recording your reel</div>
              <p className="text-[3.8cqw] text-paper/70">Your soundtrack included. Keep this tab open: it takes about 15 seconds.</p>
              <div
                className="h-[2.4cqw] w-full overflow-hidden rounded-full bg-white/10"
                role="progressbar"
                aria-valuenow={Math.round(state.progress * 100)}
              >
                <div
                  className="h-full rounded-full bg-vermilion transition-[width] duration-200"
                  style={{ width: `${state.progress * 100}%` }}
                />
              </div>
              <div className="font-mono text-[3.6cqw] text-paper/60">{Math.round(state.progress * 100)}%</div>
            </>
          )}
          {state.step === "done" && (
            <>
              <video src={state.url} autoPlay loop muted playsInline className="max-h-[58%] rounded-[3cqw] shadow-2xl" />
              <div className="grid w-full grid-cols-2 gap-[2cqw]">
                <button
                  onClick={() => share(state.reel)}
                  className="h-[12cqw] min-h-11 rounded-full bg-vermilion text-[4.2cqw] font-bold text-white"
                >
                  Share video
                </button>
                <a
                  href={state.url}
                  download={`${fileName}.${state.reel.extension}`}
                  className="flex h-[12cqw] min-h-11 items-center justify-center rounded-full bg-paper text-[4.2cqw] font-bold text-ink"
                >
                  Download
                </a>
              </div>
              <button onClick={close} className="text-[3.6cqw] text-paper/70 underline underline-offset-4">
                Close
              </button>
            </>
          )}
          {state.step === "failed" && (
            <>
              <div className="display text-[8cqw]">That didn&apos;t record</div>
              <p className="text-[3.8cqw] text-paper/70">{state.message} Save the image instead, or try another browser.</p>
              <button onClick={close} className="h-[12cqw] min-h-11 rounded-full bg-paper px-[8cqw] text-[4.2cqw] font-bold text-ink">
                Back
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
