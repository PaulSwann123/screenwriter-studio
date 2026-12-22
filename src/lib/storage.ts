import { openDB, type IDBPDatabase } from 'idb';
import type { Project, Snapshot } from '../types';
import { uid } from './screenplay';

const DB_NAME = 'screenwriter-studio';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase> | null = null;

function db() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains('projects')) database.createObjectStore('projects', { keyPath: 'id' });
        if (!database.objectStoreNames.contains('snapshots')) database.createObjectStore('snapshots', { keyPath: 'id' });
        if (!database.objectStoreNames.contains('settings')) database.createObjectStore('settings');
      },
    });
  }
  return dbPromise;
}

export async function saveProject(project: Project): Promise<void> {
  await (await db()).put('projects', { ...project, updatedAt: Date.now() });
}

export async function listProjects(): Promise<Project[]> {
  const projects = await (await db()).getAll('projects') as Project[];
  return projects.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getProject(id: string): Promise<Project | undefined> {
  return (await db()).get('projects', id) as Promise<Project | undefined>;
}

export async function deleteProject(id: string): Promise<void> {
  const database = await db();
  await database.delete('projects', id);
  const snapshots = await database.getAll('snapshots') as Snapshot[];
  await Promise.all(snapshots.filter((s) => s.projectId === id).map((s) => database.delete('snapshots', s.id)));
}

export async function saveSnapshot(project: Project, name: string, automatic = false): Promise<Snapshot> {
  const snapshot: Snapshot = { id: uid(), projectId: project.id, name, createdAt: Date.now(), data: JSON.parse(JSON.stringify(project)) as Project, automatic };
  await (await db()).put('snapshots', snapshot);
  return snapshot;
}

export async function listSnapshots(projectId: string): Promise<Snapshot[]> {
  const snapshots = await (await db()).getAll('snapshots') as Snapshot[];
  return snapshots.filter((s) => s.projectId === projectId).sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteSnapshot(id: string): Promise<void> {
  await (await db()).delete('snapshots', id);
}

const RECOVERY_KEY = 'screenwriter-studio-recovery';

export interface RecoveryRecord {
  projectId: string;
  savedAt: number;
  project: Project;
}

export function storeRecovery(project: Project): void {
  try {
    localStorage.setItem(RECOVERY_KEY, JSON.stringify({ projectId: project.id, savedAt: Date.now(), project } satisfies RecoveryRecord));
  } catch {
    // localStorage can fill; recovery is best-effort and never blocks writing.
  }
}

export function readRecovery(): RecoveryRecord | null {
  try {
    const raw = localStorage.getItem(RECOVERY_KEY);
    return raw ? JSON.parse(raw) as RecoveryRecord : null;
  } catch {
    return null;
  }
}

export function clearRecovery(projectId?: string): void {
  const current = readRecovery();
  if (!projectId || current?.projectId === projectId) localStorage.removeItem(RECOVERY_KEY);
}

export function downloadText(filename: string, text: string, mime = 'text/plain'): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  downloadBlob(filename, blob);
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function serializeProject(project: Project): string {
  return JSON.stringify({ format: 'screenwriter-studio-project', version: 1, project }, null, 2);
}

export function deserializeProject(text: string): Project | null {
  try {
    const parsed = JSON.parse(text) as { format?: string; project?: Project };
    if (parsed.format === 'screenwriter-studio-project' && parsed.project?.id) return parsed.project;
    return null;
  } catch {
    return null;
  }
}
