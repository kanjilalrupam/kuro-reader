import { NextResponse } from "next/server";
import { listBuiltinSources } from "@/lib/sources/registry";

export async function GET() {
  return NextResponse.json({ sources: listBuiltinSources() });
}