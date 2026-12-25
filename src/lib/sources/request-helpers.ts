import type { NextRequest } from "next/server";
import type { CustomSourceManifest } from "../types";

export function parseCustomSourceHeader(
  req: NextRequest
): CustomSourceManifest | null {
  const raw = req.headers.get("x-custom-source");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CustomSourceManifest;
  } catch {
    return null;
  }
}

export function parseCustomSourcesHeader(
  req: NextRequest
): CustomSourceManifest[] {
  const raw = req.headers.get("x-custom-sources");
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomSourceManifest[]) : [];
  } catch {
    return [];
  }
}