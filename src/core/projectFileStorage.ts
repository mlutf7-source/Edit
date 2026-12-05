// src/core/projectFileStorage.ts
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';

const PROJECTS_FOLDER = 'FinalplanProjects';

export interface StoredProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  data: unknown;
}

function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

async function ensureFolder(): Promise<void> {
  if (!isNative()) return;
  try {
    await Filesystem.mkdir({
      path: PROJECTS_FOLDER,
      directory: Directory.Documents,
      recursive: true,
    });
  } catch {
    // المجلد موجود مسبقًا
  }
}

export async function saveProjectFile(project: StoredProject): Promise<void> {
  if (!isNative()) return;
  try {
    await ensureFolder();
    await Filesystem.writeFile({
      path: `${PROJECTS_FOLDER}/project-${project.id}.json`,
      data: JSON.stringify(project),
      directory: Directory.Documents,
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
      directory: Directory.Documents,
    });
  } catch {
    // الملف غير موجود — تجاهل
  }
}

export async function loadAllProjectFiles(): Promise<StoredProject[]> {
  if (!isNative()) return [];
  try {
    await ensureFolder();
    const result = await Filesystem.readdir({
      path: PROJECTS_FOLDER,
      directory: Directory.Documents,
    });
    const projects: StoredProject[] = [];
    for (const file of result.files) {
      if (!file.name.startsWith('project-') || !file.name.endsWith('.json')) {
        continue;
      }
      try {
        const read = await Filesystem.readFile({
          path: `${PROJECTS_FOLDER}/${file.name}`,
          directory: Directory.Documents,
          encoding: Encoding.UTF8,
        });
        if (typeof read.data === 'string') {
          const parsed = JSON.parse(read.data) as StoredProject;
          if (parsed && parsed.id && parsed.name) {
            projects.push(parsed);
          }
        }
      } catch {
        // ملف تالف — تجاهل
      }
    }
    return projects;
  } catch (e) {
    console.warn('[ProjectFileStorage] list failed:', e);
    return [];
  }
}

export function isNativePlatform(): boolean {
  return isNative();
}
