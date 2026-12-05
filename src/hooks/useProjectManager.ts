// src/hooks/useProjectManager.ts
import { useState, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { initializeProjectPrices } from '../components/Calculator/pricesData';
import {
  saveProjectFile,
  deleteProjectFile,
  loadAllProjectFiles,
  type StoredProject,
} from '../core/projectFileStorage';

export interface ProjectData {
  walls: any[];
  columns: any[];
  windows: any[];
  doors: any[];
  texts: any[];
  regions: any[];
  stairs: any[];
  northArrows: any[];
  dimensions: any[];
  clipFrame?: any;
  dimensionFontSize?: number;
  globalTextSize?: number;
  globalFontFamily?: string;
}

function migrateProjectData(oldData: any): ProjectData {
  const defaults: ProjectData = {
    walls: [],
    columns: [],
    windows: [],
    doors: [],
    texts: [],
    regions: [],
    stairs: [],
    northArrows: [],
    dimensions: [],
    clipFrame: null,
  };
  return { ...defaults, ...oldData, clipFrame: oldData.clipFrame ?? null };
}

export function useProjectManager() {
  const [projects, setProjects] = useState<any[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);

  const loadProjectsFromStorage = useCallback(() => {
    try {
      const stored = localStorage.getItem('architect_projects');
      if (stored) {
        const parsed = JSON.parse(stored);
        const migrated = parsed.map((p: any) => ({
          ...p,
          data: migrateProjectData(p.data),
        }));
        for (const project of migrated) {
          if (typeof project.id === 'string') initializeProjectPrices(project.id);
        }
        setProjects(migrated);
        localStorage.setItem('architect_projects', JSON.stringify(migrated));
        return migrated;
      }
    } catch (error) {
      console.error('Error loading projects:', error);
    }
    return [];
  }, []);

  const saveProjectsToStorage = useCallback((updatedProjects: any[]) => {
    try {
      localStorage.setItem('architect_projects', JSON.stringify(updatedProjects));
    } catch (error) {
      console.error('Error saving projects:', error);
    }
  }, []);

  const getNextProjectName = useCallback((): string => {
    const used = projects
      .map(project => /^مشروع\s+(\d+)$/.exec(String(project.name).trim()))
      .filter((match): match is RegExpExecArray => match !== null)
      .map(match => Number(match[1]));
    return `مشروع ${Math.max(0, ...used) + 1}`;
  }, [projects]);

  const saveProject = useCallback((name: string, data: ProjectData) => {
    const migratedData = migrateProjectData(data);
    const newProjects = [...projects];
    let projectId = currentProjectId;

    if (projectId) {
      const existingIndex = newProjects.findIndex(p => p.id === projectId);
      if (existingIndex !== -1) {
        const existingProject = newProjects[existingIndex];
        if (existingProject.name === name) {
          const updated = { ...existingProject, name, data: migratedData, updatedAt: Date.now() };
          newProjects[existingIndex] = updated;
          setProjects(newProjects);
          saveProjectsToStorage(newProjects);
          void saveProjectFile(updated as StoredProject); // ← حفظ في ملف الهاتف
          return projectId;
        } else {
          projectId = uuidv4();
          initializeProjectPrices(projectId);
          const newProject = {
            id: projectId, name, data: migratedData,
            createdAt: Date.now(), updatedAt: Date.now(),
          };
          newProjects.push(newProject);
          setProjects(newProjects);
          saveProjectsToStorage(newProjects);
          setCurrentProjectId(projectId);
          void saveProjectFile(newProject as StoredProject); // ← حفظ في ملف الهاتف
          return projectId;
        }
      }
    }

    projectId = uuidv4();
    initializeProjectPrices(projectId);
    const newProject = {
      id: projectId, name, data: migratedData,
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    newProjects.push(newProject);
    setProjects(newProjects);
    saveProjectsToStorage(newProjects);
    setCurrentProjectId(projectId);
    void saveProjectFile(newProject as StoredProject); // ← حفظ في ملف الهاتف
    return projectId;
  }, [projects, currentProjectId, saveProjectsToStorage]);

  const loadProject = useCallback((id: string) => {
    const project = projects.find(p => p.id === id);
    if (project) {
      initializeProjectPrices(id);
      const migratedData = migrateProjectData(project.data);
      setCurrentProjectId(id);
      return migratedData;
    }
    return null;
  }, [projects]);

  const deleteProject = useCallback((id: string) => {
    const newProjects = projects.filter(p => p.id !== id);
    setProjects(newProjects);
    saveProjectsToStorage(newProjects);
    void deleteProjectFile(id); // ← حذف الملف من الهاتف
    if (currentProjectId === id) setCurrentProjectId(null);
  }, [projects, currentProjectId, saveProjectsToStorage]);

  const createNewProject = useCallback(() => {
    setCurrentProjectId(null);
  }, []);

  const init = useCallback(async () => {
    // 1) تحميل فوري من localStorage (متزامن — لعرض فوري)
    const localProjects = loadProjectsFromStorage();

    // 2) تحميل غير متزامن من ملفات الهاتف (إن وُجدت)
    try {
      const fileProjects = await loadAllProjectFiles();
      if (fileProjects.length > 0) {
        // دمج: أولوية للملفات (أحدث updatedAt)
        const byId = new Map<string, any>();
        for (const p of localProjects) byId.set(p.id, p);
        for (const p of fileProjects) {
          const existing = byId.get(p.id);
          if (!existing || (p.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
            byId.set(p.id, { ...p, data: migrateProjectData(p.data) });
          }
        }
        const merged = Array.from(byId.values());
        setProjects(merged);
        saveProjectsToStorage(merged);
      }
    } catch (e) {
      console.warn('File projects load failed:', e);
    }
  }, [loadProjectsFromStorage, saveProjectsToStorage]);

  return {
    projects,
    currentProjectId,
    getNextProjectName,
    saveProject,
    loadProject,
    deleteProject,
    createNewProject,
    init,
  };
}
