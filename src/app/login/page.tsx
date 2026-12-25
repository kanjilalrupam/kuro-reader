"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Cloud, Loader2, LogOut, RefreshCw, User } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/lib/storage";

export default function LoginPage() {
  const { user, loading, syncing, signIn, signUp, signOut, syncNow } =
    useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter both email and password.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      if (mode === "signin") {
        await signIn(email, password);
        setMessage("Signed in and synced!");
      } else {
        await signUp(email, password);
        setMessage(
          "Account created! Check your email if confirmation is required, or sign in."
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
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
              <div className="w-12 h-12 rounded-full bg-indigo-600 flex items-center justify-center text-lg font-bold text-white">
                {(user.email ?? "U")[0].toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">
                  {user.email}
                </p>
                <p className="text-xs text-emerald-400 flex items-center gap-1.5 mt-0.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Cloud sync active across Web &amp; Android
                </p>
              </div>
            </div>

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
                className="w-full h-10 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-sm font-semibold text-red-300 flex items-center justify-center gap-2 transition"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
            <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/25 p-3.5 flex items-start gap-2.5 text-xs text-indigo-200 leading-relaxed">
              <Cloud className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              <span>
                Sign in with your KuroReader account to sync your Library, read
                chapters, and page progress across Web and Android.
              </span>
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
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                required
                className="w-full h-11 px-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
                required
                minLength={6}
                className="w-full h-11 px-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60"
              />

              {error && <p className="text-xs text-red-400">{error}</p>}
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
      </div>
    </AppShell>
  );
}