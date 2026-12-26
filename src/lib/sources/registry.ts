import type { CustomSourceManifest, SourceInfo } from "../types";
import type { MangaSource } from "./base";
import { CustomRestSource } from "./custom";
import { KuroShowcaseSource } from "./kuro-showcase";
import { MangaDexSource } from "./mangadex";
import { SuwayomiSource } from "./suwayomi";
import { WebtoonsSource } from "./webtoons";
import { WeebCentralSource } from "./weebcentral";

const BUILTIN_SOURCES: MangaSource[] = [
  new WeebCentralSource(),
  new MangaDexSource({
    id: "mangadex",
    name: "MangaDex",
    icon: "MD",
    description: "Manga, Manhwa, and Manhua across all languages.",
  }),
  new MangaDexSource({
    id: "mangadex-manhwa",
    name: "MangaDex (Manhwa)",
    icon: "KR",
    originalLanguages: ["ko"],
    description: "Korean Manhwa & Webtoons.",
  }),
  new MangaDexSource({
    id: "mangadex-manhua",
    name: "MangaDex (Manhua)",
    icon: "ZH",
    originalLanguages: ["zh", "zh-hk"],
    description: "Chinese Manhua & Webcomics.",
  }),
  new MangaDexSource({
    id: "mangadex-manga",
    name: "MangaDex (Manga)",
    icon: "JP",
    originalLanguages: ["ja"],
    description: "Japanese Manga.",
  }),
  new MangaDexSource({
    id: "group-reset",
    name: "Reset Scans",
    icon: "RZ",
    groupId: "ea1459cf-278e-4b43-8322-09a82ab9f358",
    description: "Reset Scans releases.",
  }),
  new MangaDexSource({
    id: "group-rizz",
    name: "Rizz Fables",
    icon: "RF",
    groupId: "caa7cb3e-8a64-4b76-96ba-c632cac8b69f",
    description: "Rizz Fables releases.",
  }),
  new MangaDexSource({
    id: "group-flame",
    name: "Flame Comics",
    icon: "FC",
    groupId: "f91b5324-9151-466d-9758-1081aeee8c4d",
    description: "Flame Comics releases.",
  }),
  new MangaDexSource({
    id: "group-drake",
    name: "Drake Scans",
    icon: "DR",
    groupId: "50caf96d-fe2b-4638-9d13-4954b782e112",
    description: "Drake Scans releases.",
  }),
  new MangaDexSource({
    id: "group-vortex",
    name: "Vortex Scans",
    icon: "VX",
    groupId: "13e87775-f8b2-4d5f-a814-8dc245820e5a",
    description: "Vortex Scans releases.",
  }),
  new MangaDexSource({
    id: "group-temple",
    name: "Temple Scan",
    icon: "TS",
    groupId: "5cfa33f2-c6ea-4928-bf38-9279363bf580",
    description: "Temple Scan releases.",
  }),
  new MangaDexSource({
    id: "group-realm",
    name: "Realm Scans",
    icon: "RL",
    groupId: "eb888eff-7e36-4f24-bd5d-db0b1c774443",
    description: "Realm Scans releases.",
  }),
  new MangaDexSource({
    id: "group-kdt",
    name: "KDT Scans",
    icon: "KD",
    groupId: "151f8626-0ccd-4625-86f0-4421017ce04d",
    description: "KDT Scans releases.",
  }),
  new MangaDexSource({
    id: "group-stonescape",
    name: "StoneScape",
    icon: "SS",
    groupId: "2c6c02a1-1983-4444-84a8-c3da32661c39",
    description: "StoneScape releases.",
  }),
  new MangaDexSource({
    id: "group-manhuaplus",
    name: "Manhua Plus",
    icon: "MP",
    groupId: "74546d4d-9b9e-4603-8677-a01ba3d13a23",
    description: "Manhua Plus releases.",
  }),
  new MangaDexSource({
    id: "group-rokari",
    name: "Rokari Comics",
    icon: "RK",
    groupId: "c74cebee-e614-4e59-beab-1d6bec659bf1",
    description: "Rokari Comics releases.",
  }),
  new MangaDexSource({
    id: "group-bbl",
    name: "BBL Scans",
    icon: "BB",
    groupId: "93580c62-0eb2-43e1-96ba-2b6edcc7b067",
    description: "BBL Scans releases.",
  }),
  new MangaDexSource({
    id: "group-speedcat",
    name: "Speedcat",
    icon: "SC",
    groupId: "94f93c23-514e-4774-8984-ce37c8220789",
    description: "Speedcat releases.",
  }),
  new MangaDexSource({
    id: "group-rehashed",
    name: "Rehashed Scans",
    icon: "RH",
    groupId: "7b732453-78c6-43c4-9e07-75a201f97a8a",
    description: "Rehashed Scans releases.",
  }),
  new MangaDexSource({
    id: "group-reaper",
    name: "Reaper Scans",
    icon: "RS",
    groupId: "60cd2475-b73b-4347-ba3f-a91b913a965e",
    description: "Reaper Scans releases.",
  }),
  new MangaDexSource({
    id: "group-tcb",
    name: "TCB Scans",
    icon: "TC",
    groupId: "db85f2a1-d69b-4181-a7a0-aa37db4bcbcf",
    description: "TCB Scans releases.",
  }),
  new MangaDexSource({
    id: "group-lht",
    name: "LHTranslation",
    icon: "LH",
    groupId: "24adf288-d0e3-4d34-b342-bf8c189aacaa",
    description: "LHTranslation releases.",
  }),
  new MangaDexSource({
    id: "group-anonymous",
    name: "/a/nonymous",
    icon: "AN",
    groupId: "f19ee895-ecd8-4061-a655-3d8f5c3aa7df",
    description: "/a/nonymous releases.",
  }),
  new WebtoonsSource(),
  new SuwayomiSource(),
  new KuroShowcaseSource(),
];

export function listBuiltinSources(): SourceInfo[] {
  return BUILTIN_SOURCES.map((s) => s.info);
}

export function getSourceById(
  sourceId: string,
  customManifest?: CustomSourceManifest | null
): MangaSource | null {
  const builtin = BUILTIN_SOURCES.find((s) => s.info.id === sourceId);
  if (builtin) return builtin;

  if (customManifest && customManifest.id === sourceId) {
    return new CustomRestSource(customManifest);
  }
  return null;
}