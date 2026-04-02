import type { Questionnaire, SystemModel } from "./types";

export interface DataManifest {
  questionnaires: string[];
  systemModels: string[];
}

let manifestCache: DataManifest | null = null;

export async function loadManifest(): Promise<DataManifest> {
  if (manifestCache) return manifestCache;
  const res = await fetch("/data/manifest.json");
  if (!res.ok) throw new Error("无法加载 data/manifest.json");
  manifestCache = (await res.json()) as DataManifest;
  return manifestCache;
}

export async function loadQuestionnaire(file: string): Promise<Questionnaire> {
  const res = await fetch(`/data/questionnaires/${file}`);
  if (!res.ok) throw new Error(`问卷加载失败: ${file}`);
  return res.json() as Promise<Questionnaire>;
}

export async function loadSystemModel(file: string): Promise<SystemModel> {
  const res = await fetch(`/data/system-models/${file}`);
  if (!res.ok) throw new Error(`模型加载失败: ${file}`);
  return res.json() as Promise<SystemModel>;
}
