// src/components/Common/ProjectFolderPicker.tsx
import React, { useEffect, useState } from 'react';
import { Filesystem, Directory } from '@capacitor/filesystem';

interface Props {
  open: boolean;
  onClose: () => void;
  onPickProject: (relativePath: string) => void;
  onPickElsewhere: () => void;
}

const PROJECTS_FOLDER = 'FinalplanProjects';
const BASE_DIRECTORY = Directory.ExternalStorage;

interface ProjectFile {
  name: string;
  path: string;
  updatedAt?: number;
}

export const ProjectFolderPicker: React.FC<Props> = ({
  open, onClose, onPickProject, onPickElsewhere,
}) => {
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await Filesystem.readdir({
          path: PROJECTS_FOLDER,
          directory: BASE_DIRECTORY,
        });
        const list: ProjectFile[] = [];
        for (const f of result.files) {
          if (!f.name.endsWith('.json')) continue;
          list.push({
            name: f.name.replace(/^project-/, '').replace(/\.json$/, ''),
            path: `${PROJECTS_FOLDER}/${f.name}`,
            updatedAt: (f as any).mtime ?? 0,
          });
        }
        list.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
        setFiles(list);
      } catch (e) {
        console.warn(e);
        setError('تعذر الوصول إلى مجلد المشاريع');
      } finally {
        setLoading(false);
      }
    })();
  }, [open]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)',
        zIndex: 10000, display: 'flex', alignItems: 'center',
        justifyContent: 'center', padding: 16, boxSizing: 'border-box',
      }}
    >
      <div
        dir="rtl"
        onClick={e => e.stopPropagation()}
        style={{
          background: '#fff', borderRadius: 14, padding: 16,
          width: 'min(480px, 100%)', maxHeight: 'calc(100dvh - 32px)',
          display: 'flex', flexDirection: 'column', gap: 12,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: 16 }}>📂 اختر مشروعاً للاستيراد</strong>
          <button type="button" onClick={onClose} aria-label="إغلاق"
            style={{ border: 0, background: 'transparent', fontSize: 22, cursor: 'pointer' }}>
            ×
          </button>
        </div>

        <div style={{ fontSize: 12, color: '#666' }}>
          المجلد: <code>{PROJECTS_FOLDER}</code>
        </div>

        <div style={{
          flex: 1, overflowY: 'auto', minHeight: 140,
          border: '1px solid #e2e8f0', borderRadius: 8,
        }}>
          {loading && <div style={{ padding: 16, textAlign: 'center' }}>جارٍ التحميل…</div>}
          {error && <div style={{ padding: 16, color: '#b42338' }}>{error}</div>}
          {!loading && !error && files.length === 0 && (
            <div style={{ padding: 16, textAlign: 'center', color: '#888' }}>
              لا توجد ملفات في المجلد
            </div>
          )}
          {files.map(f => (
            <button
              key={f.path}
              type="button"
              onClick={() => onPickProject(f.path)}
              style={{
                display: 'block', width: '100%', textAlign: 'right',
                padding: '10px 12px', border: 0,
                borderBottom: '1px solid #f1f5f9',
                background: '#fff', cursor: 'pointer', fontSize: 14,
              }}
            >
              📄 {f.name}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onPickElsewhere}
          style={{
            padding: 12, borderRadius: 10,
            border: '2px solid #00509e',
            background: '#f0f8ff', color: '#00509e',
            fontWeight: 700, cursor: 'pointer',
          }}
        >
          📁 اختيار من مكان آخر
        </button>
      </div>
    </div>
  );
};
