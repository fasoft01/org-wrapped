import "server-only";
import { NextResponse } from "next/server";
import { AccessError } from "../data";
import { GitHubError } from "../github/client";
import { ShowdownError } from "./service";

/** A showdown API failure as JSON the page can show. */
export function showdownFailure(error: unknown) {
  if (error instanceof ShowdownError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof AccessError) {
    if (error.reason === "user-not-found") return NextResponse.json({ error: "There's no GitHub user with that name." }, { status: 404 });
    if (error.reason === "lookup-busy")
      return NextResponse.json({ error: "Lots of lookups right now. Try again in a minute, or sign in." }, { status: 429 });
    if (error.reason === "lookup-off")
      return NextResponse.json({ error: "Joining by username isn't available here. Sign in instead." }, { status: 503 });
  }
  if (error instanceof GitHubError) {
    const status = error.kind === "unauthorized" ? 401 : error.kind === "rate-limited" ? 429 : 502;
    return NextResponse.json({ error: error.message }, { status });
  }
  console.error("showdown:", error);
  return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 });
}
