"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { isValidName } from "@/lib/github/validate";
import { providerName, type Provider } from "@/lib/provider";

/** "Open a teammate's wrap": pick an org (GitLab: a group), type a username, go. */
export function OpenWrapForm({ orgs, provider = "github" }: { orgs: string[]; provider?: Provider }) {
  const site = providerName(provider);
  const router = useRouter();
  const [org, setOrg] = useState(orgs[0] ?? "");
  const [login, setLogin] = useState("");
  const [error, setError] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = login.trim().replace(/^@/, "");
    if (!isValidName(name, provider, "user")) {
      setError(`That doesn't look like a ${site} username.`);
      return;
    }
    setError("");
    router.push(`/org/${encodeURIComponent(org)}/${encodeURIComponent(name)}`);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        {orgs.length > 1 && (
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {provider === "gitlab" ? "Group" : "Organization"}
            <select
              value={org}
              onChange={(e) => setOrg(e.target.value)}
              className="h-12 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-base"
            >
              {orgs.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium">
          {site} username
          <input
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            placeholder="e.g. octocat"
            autoComplete="off"
            spellCheck={false}
            className="h-12 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 text-base"
          />
        </label>
        <button className="h-12 self-end rounded-full bg-vermilion px-6 font-semibold text-white">Unwrap</button>
      </div>
      <p role="status" className="min-h-5 text-sm text-vermilion">
        {error}
      </p>
    </form>
  );
}
