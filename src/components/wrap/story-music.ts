"use client";

import { createContext } from "react";

/** Silences the story's soundtrack until the returned function is called (used while a video records). */
export const StoryMusic = createContext<{ hold: () => () => void }>({ hold: () => () => undefined });
