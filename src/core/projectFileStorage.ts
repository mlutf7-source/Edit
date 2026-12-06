// src/core/projectFileStorage.ts
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';

const PROJECTS_FOLDER = 'FinalplanProjects';

// دالة مساعدة: هل التطبيق يعمل على هاتف (Native)؟
function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export interface StoredProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  data: unknown;
}

// دالة داخلية لتحديد المجلد المناسب حسب البيئة
function getBaseDirectory(): Directory {
  if (isNativePlatform()) {
    // على الهاتف: نستخدم ExternalStorage (يتطلب إذن MANAGE_EXTERNAL_STORAGE)
    return Directory.ExternalStorage;
  } else {
    // في المتصفح: نستخدم Documents (يعتمد على IndexedDB)
    return Directory.Documents;
  }
}

async function ensureFolder(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await Filesystem.mkdir({
      path: PROJECTS_FOLDER,
      directory: getBaseDirectory(),
      recursive: true,
    });
  } catch { /* المجلد موجود */ }
}

export async function saveProjectFile(project: StoredProject): Promise<void> {
  try {
    await ensureFolder();
    await Filesystem.writeFile({
      path: `${PROJECTS_FOLDER}/project-${project.id}.json`,
      data: JSON.stringify(project),
      directory: getBaseDirectory(),
      encoding: Encoding.UTF8,
      recursive: true,
    });
  } catch (e) {
    console.error('[ProjectFileStorage] save failed:', e);
  }
}

export async function deleteProjectFile(id: string): Promise<void> {
  try {
    await Filesystem.deleteFile({
      path: `${PROJECTS_FOLDER}/project-${id}.json`,
      directory: getBaseDirectory(),
    });
  } catch { /* غير موجود */ }
}

export async function loadAllProjectFiles(): Promise<StoredProject[]> {
  try {
    await ensureFolder();
    const result = await Filesystem.readdir({
      path: PROJECTS_FOLDER,
      directory: getBaseDirectory(),
    });
    const projects: StoredProject[] = [];
    for (const file of result.files) {
      if (!file.name.startsWith('project-') || !file.name.endsWith('.json')) continue;
      try {
        const read = await Filesystem.readFile({
          path: `${PROJECTS_FOLDER}/${file.name}`,
          directory: getBaseDirectory(),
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
  try {
    const read = await Filesystem.readFile({
      path: relativePath,
      directory: getBaseDirectory(),
      encoding: Encoding.UTF8,
    });
    return typeof read.data === 'string' ? read.data : null;
  } catch {
    return null;
  }
}

// ✅ دالة لطلب أذونات التخزين على الهاتف (للإصدارات 10 وما دون)
export async function requestStoragePermissions(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const permissions = await Filesystem.requestPermissions();
    console.log('Storage permissions:', permissions);
  } catch (e) {
    console.warn('Failed to request permissions:', e);
  }
}
