// src/core/projectFileStorage.ts
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';

// ✅ مسار مرئي دائمًا في Documents الرئيسي
const PROJECTS_FOLDER = 'FinalplanProjects';
const BASE_DIRECTORY = Directory.ExternalStorage;

export interface StoredProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  data: unknown;
}

function isNative(): boolean {
  try { return Capacitor.isNativePlatform(); } catch { return false; }
}

export function isNativePlatform(): boolean { return isNative(); }

async function ensureFolder(): Promise<void> {
  if (!isNative()) return;
  try {
    await Filesystem.mkdir({
      path: PROJECTS_FOLDER,
      directory: BASE_DIRECTORY,
      recursive: true,
    });
  } catch { /* موجود */ }
}

export async function saveProjectFile(project: StoredProject): Promise<void> {
  if (!isNative()) return;
  try {
    await ensureFolder();
    await Filesystem.writeFile({
      path: `${PROJECTS_FOLDER}/project-${project.id}.json`,
      data: JSON.stringify(project),
      directory: BASE_DIRECTORY,
      encoding: Encoding.UTF8,
      recursive: true,
    });
  } catch (e) {
    console.error('[ProjectFileStorage] save failed:', e);
  }
}

export async function deleteProjectFile(id: string): Promise<void> {
  if (!isNative()) return;
  try {
    await Filesystem.deleteFile({
      path: `${PROJECTS_FOLDER}/project-${id}.json`,
      directory: BASE_DIRECTORY,
    });
  } catch { /* غير موجود */ }
}

export async function loadAllProjectFiles(): Promise<StoredProject[]> {
  if (!isNative()) return [];
  try {
    await ensureFolder();
    const result = await Filesystem.readdir({
      path: PROJECTS_FOLDER,
      directory: BASE_DIRECTORY,
    });
    const projects: StoredProject[] = [];
    for (const file of result.files) {
      if (!file.name.startsWith('project-') || !file.name.endsWith('.json')) continue;
      try {
        const read = await Filesystem.readFile({
          path: `${PROJECTS_FOLDER}/${file.name}`,
          directory: BASE_DIRECTORY,
          encoding: Encoding.UTF8,
        });
        if (typeof read.data === 'string') {
          const parsed = JSON.parse(read.data) as StoredProject;
          if (parsed && parsed.id && parsed.name) projects.push(parsed);
        }
      } catch { /* تالف */ }
    }
    return projects;
  } catch (e) {
    console.warn('[ProjectFileStorage] list failed:', e);
    return [];
  }
}

// ✅ قراءة ملف JSON من مسار محدد (يُستخدم في الاستيراد)
export async function readProjectFileAtPath(relativePath: string): Promise<string | null> {
  if (!isNative()) return null;
  try {
    const read = await Filesystem.readFile({
      path: relativePath,
      directory: BASE_DIRECTORY,
      encoding: Encoding.UTF8,
    });
    return typeof read.data === 'string' ? read.data : null;
  } catch {
    return null;
  }
}
