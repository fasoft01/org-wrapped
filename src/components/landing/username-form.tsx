"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { lookupLogin, lookupPath } from "@/lib/lookup";
import { providerName, type Provider } from "@/lib/provider";

/**
 * "Just type a username": a public wrap, no sign-in. Styled as the prompt it imitates. With
 * `gitlab`, a switch picks whether the username is on GitHub or GitLab.
 */
export function UsernameForm({
  label = "Or just type a username, no sign-in:",
  autoFocus = false,
  gitlab = false,
}: {
  label?: string;
  autoFocus?: boolean;
  /** GitLab username lookups are on here. */
  gitlab?: boolean;
}) {
  const router = useRouter();
  const [provider, setProvider] = useState<Provider>("github");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [going, setGoing] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // "/" jumps to the prompt, as it does to search on GitHub.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || target.closest("input, textarea, [contenteditable]")) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const login = lookupLogin(value, provider);
    if (!login) {
      setError(`That isn't a ${providerName(provider)} username.`);
      return;
    }
    setError(null);
    setGoing(true);
    router.push(lookupPath(login, provider));
  };

  return (
    <form onSubmit={submit} className="mt-6 max-w-xl" aria-label={`Unwrap any ${gitlab ? "GitHub or GitLab" : "GitHub"} username`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="unwrap-login" className="text-sm font-semibold">
          {label}
        </label>
        {gitlab && (
          <div
            role="radiogroup"
            aria-label="Where the username is"
            className="inline-flex rounded-full border border-current/25 p-0.5 text-sm"
          >
            {(["github", "gitlab"] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={provider === p}
                onClick={() => {
                  setProvider(p);
                  setError(null);
                  input.current?.focus();
                }}
                className={`rounded-full px-3 py-1 font-semibold transition ${provider === p ? "bg-vermilion text-white" : "opacity-70 hover:opacity-100"}`}
              >
                {providerName(p)}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="mt-2 flex items-center gap-2 rounded-2xl bg-ink p-2 pl-4 font-mono text-paper shadow-[0_10px_30px_-15px_rgba(0,0,0,.6)] ring-1 ring-white/10 focus-within:ring-2 focus-within:ring-vermilion">
        <span className="shrink-0 text-vermilion select-none" aria-hidden="true">
          $
        </span>
        <span className="hidden shrink-0 text-paper/60 select-none sm:inline" aria-hidden="true">
          git wrap
        </span>
        <span className="shrink-0 text-sun select-none" aria-hidden="true">
          @
        </span>
        <input
          ref={input}
          autoFocus={autoFocus}
          id="unwrap-login"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={gitlab ? `${providerName(provider)} username` : "username"}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="h-11 min-w-0 flex-1 bg-transparent text-base text-paper outline-none placeholder:text-paper/35 focus-visible:outline-none"
        />
        <kbd
          className="hidden h-6 shrink-0 place-items-center rounded border border-white/20 px-1.5 font-mono text-xs text-paper/50 lg:grid"
          title="Press / to type a username"
        >
          /
        </kbd>
        <button
          type="submit"
          disabled={going}
          className="h-11 shrink-0 rounded-xl bg-vermilion px-4 font-sans font-semibold text-white transition hover:brightness-110 disabled:opacity-70"
        >
          {going ? "Unwrapping…" : "Unwrap"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-vermilion">
          {error}
        </p>
      )}
    </form>
  );
}
