"use client";

import { useEffect, useRef, useState } from "react";
import {
  Download,
  Plus,
  Puzzle,
  Trash2,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  exportBackupJson,
  importBackupJson,
  useSourceConfig,
} from "@/lib/storage";
import type { SourceInfo } from "@/lib/types";

export default function SourcesPage() {
  const {
    enabledIds,
    customSources,
    toggleSource,
    addCustomSource,
    removeCustomSource,
  } = useSourceConfig();

  const [builtin, setBuiltin] = useState<SourceInfo[]>([]);
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [lang, setLang] = useState("EN");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetch("/api/sources")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.sources)) setBuiltin(d.sources);
      })
      .catch(() => {});
  }, []);

  function handleAddCustom(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !baseUrl.trim()) return;
    const id = `custom-${name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}`;
    addCustomSource({
      id,
      name: name.trim(),
      lang: lang.trim() || "EN",
      baseUrl: baseUrl.trim(),
    });
    setName("");
    setBaseUrl("");
    setStatusMsg(`Added custom source "${name.trim()}"`);
  }

  function handleExport() {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kuro-reader-backup-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        importBackupJson(String(reader.result));
        setStatusMsg("Backup restored successfully!");
      } catch {
        setStatusMsg("Invalid backup JSON file.");
      }
    };
    reader.readAsText(file);
  }

  return (
    <AppShell>
      <div className="space-y-8 max-w-4xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <Puzzle className="w-6 h-6 text-indigo-400" />
              Sources &amp; Extensions
            </h1>
            <p className="text-sm text-zinc-400 mt-0.5">
              Enable sources, connect custom REST/JSON adapters, and back up your
              library
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExport}
              className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              Export Backup
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 flex items-center gap-1.5 transition"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Backup
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImport}
              className="hidden"
            />
          </div>
        </div>

        {statusMsg && (
          <div className="rounded-xl bg-indigo-500/15 border border-indigo-500/30 px-4 py-3 text-xs text-indigo-200">
            {statusMsg}
          </div>
        )}

        {/* Built-in Sources */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
            Built-in Extensions
          </h2>
          <div className="divide-y divide-zinc-800/80 rounded-2xl border border-zinc-800 bg-zinc-900/40 overflow-hidden">
            {builtin.map((src) => {
              const enabled = enabledIds.includes(src.id);
              return (
                <div
                  key={src.id}
                  className="flex items-center justify-between gap-4 p-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-zinc-800 border border-zinc-700 flex items-center justify-center font-bold text-xs text-indigo-300 shrink-0">
                      {src.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-white">
                          {src.name}
                        </h3>
                        <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] font-medium text-zinc-400">
                          {src.lang}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">
                        {src.description}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => toggleSource(src.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition shrink-0 ${
                      enabled
                        ? "bg-indigo-600 text-white"
                        : "bg-zinc-800 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {enabled ? "Enabled" : "Disabled"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Custom Sources */}
        <section className="space-y-4">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
              Custom REST / JSON Sources
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              Connect any self-hosted source server exposing{" "}
              <code className="text-zinc-300">/browse</code>,{" "}
              <code className="text-zinc-300">/manga/:id</code>, and{" "}
              <code className="text-zinc-300">/chapter/:id</code>.
            </p>
          </div>

          <form
            onSubmit={handleAddCustom}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-2xl border border-zinc-800 bg-zinc-900/40"
          >
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Source Name (e.g. MyKomga)"
              required
              className="h-10 px-3 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60"
            />
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://source.example.com/api"
              required
              className="sm:col-span-2 h-10 px-3 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={lang}
                onChange={(e) => setLang(e.target.value)}
                placeholder="EN"
                className="w-16 h-10 px-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-100 text-center focus:outline-none"
              />
              <button
                type="submit"
                className="flex-1 h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
          </form>

          {customSources.length > 0 && (
            <div className="divide-y divide-zinc-800/80 rounded-2xl border border-zinc-800 bg-zinc-900/40 overflow-hidden">
              {customSources.map((src) => {
                const enabled = enabledIds.includes(src.id);
                return (
                  <div
                    key={src.id}
                    className="flex items-center justify-between gap-4 p-4"
                  >
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-white">
                        {src.name}{" "}
                        <span className="text-xs font-normal text-zinc-500">
                          ({src.lang})
                        </span>
                      </h3>
                      <p className="text-xs text-zinc-400 truncate">
                        {src.baseUrl}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => toggleSource(src.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                          enabled
                            ? "bg-indigo-600 text-white"
                            : "bg-zinc-800 text-zinc-400"
                        }`}
                      >
                        {enabled ? "Enabled" : "Disabled"}
                      </button>
                      <button
                        onClick={() => removeCustomSource(src.id)}
                        className="p-2 rounded-lg bg-zinc-900 hover:bg-red-500/15 border border-zinc-800 text-zinc-400 hover:text-red-300 transition"
                        title="Remove custom source"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}