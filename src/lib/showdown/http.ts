import "server-only";
import { NextResponse } from "next/server";
import { GitHubError } from "../github/client";
import { ShowdownError } from "./service";

/** A showdown API failure as JSON the page can show. */
export function showdownFailure(error: unknown) {
  if (error instanceof ShowdownError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof GitHubError) {
    const status = error.kind === "unauthorized" ? 401 : error.kind === "rate-limited" ? 429 : 502;
    return NextResponse.json({ error: error.message }, { status });
  }
  console.error("showdown:", error);
  return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 });
}
