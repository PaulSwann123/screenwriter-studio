import { useCallback, useEffect, useState } from 'react';
import type { Project, ProjectType } from './types';
import { defaultProject, parseFountain } from './lib/screenplay';
import {
  clearRecovery,
  deleteProject,
  deserializeProject,
  listProjects,
  readRecovery,
  saveProject,
  saveSnapshot,
  type RecoveryRecord,
} from './lib/storage';
import Dashboard from './components/Dashboard';
import Editor from './components/Editor';
import SettingsModal from './components/SettingsModal';
import { loadPreferences, savePreferences, type AppPreferences } from './lib/preferences';
import { I18nProvider } from './lib/i18n';
import { languageDirection, resolveLanguage, translate } from './lib/translations';

function preferredDark() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [recovery, setRecovery] = useState<RecoveryRecord | null>(() => readRecovery());
  const [preferences, setPreferences] = useState<AppPreferences>(() => loadPreferences());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const language = resolveLanguage(preferences.language);
  const t = useCallback((source: string, vars?: Record<string, string | number>) => translate(language, source, vars), [language]);

  useEffect(() => {
    void listProjects().then((items) => {
      setProjects(items);
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    const apply = () => {
      const dark = preferences.themeMode === 'dark' || (preferences.themeMode === 'system' && preferredDark());
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    document.documentElement.classList.toggle('high-contrast', preferences.highContrast);
    document.documentElement.classList.toggle('reduced-motion', preferences.reducedMotion);
    document.documentElement.classList.toggle('legible-font', preferences.legibleFont);
    document.documentElement.lang = language;
    document.documentElement.dir = languageDirection(language);
    document.body.style.zoom = String(preferences.interfaceScale / 100);
    savePreferences(preferences);
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    media?.addEventListener?.('change', apply);
    return () => media?.removeEventListener?.('change', apply);
  }, [preferences]);

  const updatePreferences = useCallback((patch: Partial<AppPreferences>) => {
    setPreferences((current) => {
      const next = { ...current, ...patch };
      if (patch.interfaceScale !== undefined) {
        next.interfaceScale = Math.min(120, Math.max(90, Math.round(Number(patch.interfaceScale) || current.interfaceScale)));
      }
      return next;
    });
  }, []);

  const reload = useCallback(async () => {
    setProjects(await listProjects());
  }, []);

  const persist = useCallback(async (project: Project, explicit = false) => {
    await saveProject(project);
    const recovery = readRecovery();
    if (!recovery || recovery.projectId !== project.id || recovery.project.updatedAt <= project.updatedAt) clearRecovery(project.id);
    if (explicit) {
      await saveSnapshot(project, `Manual save ${new Date().toLocaleString()}`, false);
    }
    setProjects((items) => {
      const exists = items.some((x) => x.id === project.id);
      const next = exists ? items.map((x) => x.id === project.id ? project : x) : [project, ...items];
      return next.sort((a, b) => b.updatedAt - a.updatedAt);
    });
  }, []);

  const createProject = useCallback(async (options: { title: string; author: string; genre: string; type: ProjectType; coverColor: string }) => {
    const project = defaultProject(options.type, options.title, options.author);
    project.genre = options.genre;
    project.coverColor = options.coverColor;
    await saveProject(project);
    await saveSnapshot(project, 'Initial project', true);
    await reload();
    setActiveProject(project);
  }, [reload]);

  const openProject = useCallback(async (project: Project) => {
    const opened = { ...project, lastOpenedAt: Date.now() };
    await saveProject(opened);
    setActiveProject(opened);
  }, []);

  const importFile = useCallback(async (file: File) => {
    const text = await file.text();
    let project: Project | null = null;
    if (file.name.endsWith('.spproj') || file.name.endsWith('.json')) {
      project = deserializeProject(text);
      if (!project) window.alert(t('This project file is not a valid Screenwriter Studio project.'));
    } else {
      project = parseFountain(text, file.name.replace(/\.(fountain|txt)$/i, '') || 'Imported Screenplay');
    }
    if (!project) return;
    project.id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    project.title = project.title || file.name;
    project.updatedAt = Date.now();
    await saveProject(project);
    await reload();
    setActiveProject(project);
  }, [reload, t]);

  const recover = useCallback(async (record: RecoveryRecord) => {
    await saveProject(record.project);
    await saveSnapshot(record.project, 'Recovered autosave', true);
    clearRecovery(record.projectId);
    setRecovery(null);
    await reload();
    setActiveProject(record.project);
  }, [reload]);

  if (!loaded) {
    return <div className="h-full grid place-items-center"><div className="muted">{t('Loading Screenwriter Studio…')}</div></div>;
  }

  if (activeProject) {
    return (
      <I18nProvider preference={preferences.language}>
        <Editor
          key={activeProject.id}
          initialProject={activeProject}
          onSave={persist}
          onBack={() => {
            setActiveProject(null);
            void reload();
          }}
          preferences={preferences}
          onPreferencesChange={updatePreferences}
        />
      </I18nProvider>
    );
  }

  return (
    <I18nProvider preference={preferences.language}>
      <Dashboard
        projects={projects}
        recovery={recovery}
        onCreateProject={(options) => void createProject(options)}
        onOpenProject={(project) => void openProject(project)}
        onImportFile={(file) => void importFile(file)}
        onTogglePin={(project) => void persist({ ...project, pinned: !project.pinned })}
        onToggleArchive={(project) => void persist({ ...project, archived: !project.archived })}
        onDeleteProject={(project) => {
          if (window.confirm(t('Permanently delete "{title}" and its local snapshots? This cannot be undone.', { title: project.title }))) {
            void deleteProject(project.id).then(reload);
          }
        }}
        onRecover={(record) => void recover(record)}
        onDismissRecovery={() => {
          if (recovery) clearRecovery(recovery.projectId);
          setRecovery(null);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      {settingsOpen && (
        <SettingsModal
          preferences={preferences}
          onPreferencesChange={updatePreferences}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </I18nProvider>
  );
}
