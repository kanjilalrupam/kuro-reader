"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  Check,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  LogOut,
  RefreshCw,
  Upload,
  User,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  checkPasswordStrength,
  validateEmail,
  validateUsername,
} from "@/lib/auth-validation";
import { getAniListOAuthUrl } from "@/lib/anilist";
import { importCsvTrackingData, useAniListAuth, useAuth, useSourceConfig } from "@/lib/storage";
import type { SourceInfo } from "@/lib/types";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const {
    user,
    username,
    loading,
    syncing,
    signIn,
    signUp,
    signInWithGoogle,
    updateUsername,
    signOut,
    syncNow,
  } = useAuth();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [usernameInput, setUsernameInput] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState("");

  const { enabledIds, customSources } = useSourceConfig();
  const { aniListSession, importing: aniImporting, saveAniListSession, importAniListNow, disconnectAniList } = useAniListAuth();
  const [aniMsg, setAniMsg] = useState<string | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [csvProgress, setCsvProgress] = useState<string | null>(null);

  async function runCsvImport(raw: string) {
    if (!raw.trim()) return;
    setAniMsg(null);
    setCsvProgress("Starting import...");
    try {
      const res = await importCsvTrackingData(
        raw,
        aniListSession?.token,
        (done, total) => setCsvProgress(`Importing ${done} / ${total}...`)
      );
      setCsvProgress(null);
      setCsvText("");
      setCsvOpen(false);
      setAniMsg(
        `Imported ${res.imported} titles into Collection & History${
          res.aniListSynced > 0 ? ` & synced ${res.aniListSynced} to AniList!` : "!"
        }`
      );
    } catch (err) {
      setCsvProgress(null);
      setError(err instanceof Error ? err.message : "CSV import failed");
    }
  }


  const [builtinSources, setBuiltinSources] = useState<SourceInfo[]>([]);

  useEffect(() => {
    if (!user) return;
    fetch("/api/sources")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.sources)) setBuiltinSources(d.sources);
      })
      .catch(() => {});
  }, [user]);

  const activeSources = [
    ...builtinSources.filter((s) => enabledIds.length === 0 || enabledIds.includes(s.id)),
    ...customSources.map((c) => ({ id: c.id, name: c.name, lang: c.lang })),
  ];

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash.includes("anilist_token=")) {
      const params = new URLSearchParams(window.location.hash.slice(1));
      const token = params.get("anilist_token");
      if (token) {
        saveAniListSession({
          token,
          name: params.get("anilist_name") || "AniList User",
          avatar: params.get("anilist_avatar") || undefined,
        });
        window.history.replaceState(null, "", window.location.pathname);
      }
    }
    const qs = new URLSearchParams(window.location.search);
    const err = qs.get("anilist_error");
    if (err) {
      void Promise.resolve().then(() => setError(err));
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [saveAniListSession]);

  const pwCheck = checkPasswordStrength(password);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }

    if (mode === "signup") {
      const nameErr = validateUsername(usernameInput);
      if (nameErr) {
        setError(nameErr);
        return;
      }
      if (!pwCheck.valid) {
        setError(
          "Password must be at least 8 characters with uppercase, lowercase, and a number."
        );
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    } else if (!password) {
      setError("Enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "signin") {
        await signIn(email, password);
        setPassword("");
        setMessage("Signed in and synced!");
      } else {
        await signUp(email, password, usernameInput);
        setUsernameInput("");
        setPassword("");
        setConfirmPassword("");
        setShowPassword(false);
        setMode("signin");
        setMessage(
          "Account created! Check your email for the confirmation link, then sign in."
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    setMessage(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Google Sign-In failed"
      );
    }
  }

  async function handleSaveUsername(e: FormEvent) {
    e.preventDefault();
    const err = validateUsername(newName);
    if (err) {
      void Promise.resolve().then(() => setError(err));
      return;
    }
    setError(null);
    try {
      await updateUsername(newName);
      setEditingName(false);
      setMessage("Username updated!");
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : "Could not update username");
    }
  }

  return (
    <AppShell>
      <div className="max-w-md mx-auto py-8 space-y-6">
        <div className="flex items-center gap-2.5">
          <User className="w-6 h-6 text-indigo-400" />
          <h1 className="text-2xl font-bold text-white">Account &amp; Sync</h1>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16 text-zinc-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
            Checking session...
          </div>
        ) : user ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full bg-indigo-600 flex items-center justify-center text-lg font-bold text-white shrink-0">
                {(username || user.email || "U")[0].toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-base font-bold text-white truncate">
                  @{username ?? "reader"}
                </p>
                <p className="text-xs text-zinc-400 truncate">{user.email}</p>
                <p className="text-xs text-emerald-400 flex items-center gap-1.5 mt-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Synced across Web &amp; Android
                </p>
              </div>
            </div>

            {editingName ? (
              <form onSubmit={handleSaveUsername} className="flex gap-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="New username (3-20 chars)"
                  className="flex-1 h-9 px-3 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-indigo-500/60"
                />
                <button
                  type="submit"
                  className="px-3 h-9 rounded-lg bg-indigo-600 text-xs font-semibold text-white"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingName(false)}
                  className="px-3 h-9 rounded-lg bg-zinc-800 text-xs text-zinc-300"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <button
                onClick={() => {
                  setNewName(username ?? "");
                  setEditingName(true);
                }}
                className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
              >
                Change username
              </button>
            )}

            {error && <p className="text-xs text-red-400">{error}</p>}
            {message && <p className="text-xs text-emerald-400">{message}</p>}

            <div className="flex flex-col gap-2.5">
              <button
                disabled={syncing}
                onClick={() => void syncNow()}
                className="w-full h-10 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-60 transition"
              >
                <RefreshCw
                  className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`}
                />
                {syncing ? "Syncing..." : "Sync Now"}
              </button>

              <button
                onClick={() => void signOut()}
                className="w-full h-10 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-sm font-semibold text-red-400 flex items-center justify-center gap-2 transition"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>

            <div className="pt-4 border-t border-zinc-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-400" />
                  <span className="text-sm font-semibold text-white">
                    Active Sources &amp; Scanlations
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-semibold text-emerald-400">
                    {activeSources.length} Active
                  </span>
                  <Link
                    href="/sources"
                    className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
                  >
                    Manage
                  </Link>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeSources.map((src) => (
                  <span
                    key={src.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px] font-medium text-zinc-200"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    {src.name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
            <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/25 p-3.5 flex items-start gap-2.5 text-xs text-indigo-200 leading-relaxed">
              <Cloud className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              <span>
                Sign in with Google or your KuroReader account to sync your
                Library and reading progress across Web and Android.
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleGoogle()}
              className="w-full h-11 rounded-xl bg-white hover:bg-zinc-100 border border-zinc-200 text-zinc-900 text-sm font-semibold flex items-center justify-center gap-2.5 transition"
            >
              <span className="font-bold text-base">G</span>
              Continue with Google
            </button>

            <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-zinc-500">
              <div className="flex-1 h-px bg-zinc-800" />
              <span>or with email</span>
              <div className="flex-1 h-px bg-zinc-800" />
            </div>

            <div className="grid grid-cols-2 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition ${
                  mode === "signin"
                    ? "bg-zinc-800 text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition ${
                  mode === "signup"
                    ? "bg-zinc-800 text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === "signup" && (
                <input
                  type="text"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Username (3-20 chars, letters/numbers/_)"
                  required
                  className="w-full h-11 px-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60"
                />
              )}

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                required
                className="w-full h-11 px-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60"
              />

              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === "signup"
                      ? "Password (8+ chars, upper, lower, number)"
                      : "Password"
                  }
                  required
                  className="w-full h-11 pl-3.5 pr-10 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>

              {mode === "signup" && (
                <>
                  <input
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm password"
                    required
                    className="w-full h-11 px-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60"
                  />

                  <div className="grid grid-cols-2 gap-1.5 text-[11px] pt-0.5">
                    {[
                      [pwCheck.minLength, "8+ characters"],
                      [pwCheck.hasUpper, "Uppercase (A-Z)"],
                      [pwCheck.hasLower, "Lowercase (a-z)"],
                      [pwCheck.hasNumber, "Number (0-9)"],
                    ].map(([ok, label]) => (
                      <div
                        key={String(label)}
                        className={`flex items-center gap-1 ${
                          ok ? "text-emerald-400" : "text-zinc-500"
                        }`}
                      >
                        <Check className="w-3 h-3" />
                        <span>{label}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {error && (
                <div className="space-y-1.5">
                  <p className="text-xs text-red-400">{error}</p>
                  {error.toLowerCase().includes("not confirmed") && email.trim() && (
                    <button
                      type="button"
                      onClick={async () => {
                        const { error: rErr } = await supabase.auth.resend({ type: "signup", email: email.trim() });
                        if (rErr) setError(rErr.message);
                        else setMessage("Confirmation email resent! Check your inbox.");
                      }}
                      className="text-xs font-semibold text-indigo-400 hover:text-indigo-300"
                    >
                      Resend confirmation email
                    </button>
                  )}
                </div>
              )}
              {message && <p className="text-xs text-emerald-400">{message}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white disabled:opacity-60 transition"
              >
                {submitting
                  ? "Please wait..."
                  : mode === "signin"
                  ? "Sign In"
                  : "Create Account"}
              </button>
            </form>
          </div>
        )}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white">AniList Tracking</h2>
            {aniListSession && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-semibold text-emerald-400">
                Connected
              </span>
            )}
          </div>
          {aniListSession ? (
            <div className="space-y-3">
              <p className="text-xs text-zinc-300">
                Signed in as <span className="font-bold text-white">{aniListSession.name}</span> — chapters read are automatically synced to your AniList.
              </p>
              {aniMsg && <p className="text-xs text-emerald-400">{aniMsg}</p>}
              <button
                type="button"
                disabled={aniImporting}
                onClick={async () => {
                  setAniMsg(null);
                  const count = await importAniListNow();
                  setAniMsg(`Imported ${count} titles into Collection & History!`);
                }}
                className="w-full h-10 rounded-xl bg-sky-600 hover:bg-sky-500 text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-60 transition"
              >
                <RefreshCw className={`w-4 h-4 ${aniImporting ? "animate-spin" : ""}`} />
                {aniImporting ? "Importing..." : "Import Collection & History"}
              </button>
              <button
                type="button"
                onClick={disconnectAniList}
                className="w-full h-10 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-sm font-semibold text-red-400 transition"
              >
                Disconnect AniList
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-zinc-400 leading-relaxed">
                Connect your AniList account to automatically sync reading progress across your manga &amp; manhwa.
              </p>
              <a
                href={getAniListOAuthUrl("web")}
                className="w-full h-10 rounded-xl bg-sky-600 hover:bg-sky-500 text-sm font-semibold text-white flex items-center justify-center transition"
              >
                Connect AniList
              </a>
            </div>
          )}
          <div className="pt-3 border-t border-zinc-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-300">
                CSV Import (Collection + AniList)
              </span>
              <button
                type="button"
                onClick={() => setCsvOpen((v) => !v)}
                className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
              >
                {csvOpen ? "Hide paste" : "Paste CSV"}
              </button>
            </div>
            <label className="w-full h-10 rounded-xl bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 cursor-pointer transition">
              <Upload className="w-4 h-4 text-indigo-400" />
              {csvProgress ?? "Upload CSV File"}
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                disabled={Boolean(csvProgress)}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === "string") {
                      void runCsvImport(reader.result);
                    }
                  };
                  reader.readAsText(file);
                  e.target.value = "";
                }}
              />
            </label>
            {csvOpen && (
              <div className="space-y-2">
                <textarea
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="Paste CSV (title,chapter,folder,url_mal,url_al,url_mu)..."
                  rows={4}
                  className="w-full p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60"
                />
                <button
                  type="button"
                  disabled={Boolean(csvProgress) || !csvText.trim()}
                  onClick={() => void runCsvImport(csvText)}
                  className="w-full h-9 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white disabled:opacity-50 transition"
                >
                  {csvProgress ?? "Import Pasted CSV"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}