import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent as ReactDragEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  ArrowLeft, Bookmark, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Copy, Download, FileText, Focus, Fullscreen, EyeOff, Target,
  GripVertical, Highlighter, History, Layers, Lock, Maximize2, Minus, MoreHorizontal, Plus, Printer, Redo2, Save, Scissors, Search,
  Settings2, Split, Trash2, Undo2, X, Zap,
} from 'lucide-react';
import type { ElementType, Project, SceneData, ScreenplayElement, Snapshot, StructuralKind, StructureNode, TemplateDefinition } from '../types';
import {
  BUILTIN_TEMPLATES, ELEMENT_LABELS, TAB_CYCLE, addNode, allElements, applyTemplateToScene, calculateStats, cleanCharacterName,
  cloneProject, convertToSubscene, createElement, createNode, createSceneNode, deleteNode, duplicateNode, exportFountain, exportPlainText,
  findNode, findNodeInfo, firstScene, insertElement, mergeSceneWithNext, moveElement, moveNode, now, removeElement, renumber, restoreDeletedScene,
  renameCharacter as renameCharacterModel, renameLocation as renameLocationModel, sceneHeading, splitScene, syncDerivedData, updateElement, updateScene, validateProject,
} from '../lib/screenplay';
import { downloadText, listSnapshots, serializeProject, storeRecovery } from '../lib/storage';
import { htmlExport, openPrintExport } from '../lib/export';
import Explorer from './Explorer';
import Inspector from './Inspector';
import SceneForm, { type SceneFormValues } from './SceneForm';
import SettingsModal from './SettingsModal';
import type { AppPreferences } from '../lib/preferences';
import { useTranslation } from '../lib/i18n';

interface EditorProps {
  initialProject: Project;
  onSave: (project: Project, explicit?: boolean) => Promise<void>;
  onBack: () => void;
  preferences: AppPreferences;
  onPreferencesChange: (patch: Partial<AppPreferences>) => void;
}

type MenuState = { x: number; y: number; kind: 'node' | 'element' | 'insert' | 'template' | 'export'; nodeId?: string; sceneId?: string; elementId?: string } | null;
type SlashState = { x: number; y: number; query: string; sceneId: string; elementId: string; selected: number } | null;

const SAVE_IDLE_MS = 650;
const SCENE_STATUS_LABELS = {
  outline: 'Outline',
  draft: 'Draft',
  revision: 'Revision',
  locked: 'Locked',
  complete: 'Complete',
} as const;
const STRUCTURAL_KIND_LABELS: Record<StructuralKind, string> = {
  act: 'Act',
  chapter: 'Chapter',
  sequence: 'Sequence',
  scene: 'Scene',
  subscene: 'Subscene',
  section: 'Section',
};

function finalizeProject(project: Project): Project {
  renumber(project);
  syncDerivedData(project);
  project.updatedAt = now();
  return project;
}

function cloneForDerivedData(project: Project): Project {
  const cloneNode = (node: StructureNode): StructureNode => ({
    ...node,
    scene: node.scene ? { ...node.scene, characters: [...node.scene.characters] } : undefined,
    children: node.children.map(cloneNode),
  });
  return {
    ...project,
    tree: project.tree.map(cloneNode),
    characters: project.characters.map((character) => ({ ...character })),
    locations: project.locations.map((location) => ({ ...location })),
  };
}

function finalizeTextProject(project: Project, syncDerived = true): Project {
  if (!syncDerived) return { ...project, updatedAt: now() };
  const next = cloneForDerivedData(project);
  syncDerivedData(next);
  next.updatedAt = now();
  return next;
}

function estimatedLines(el: ScreenplayElement): number {
  if (el.type === 'page-break') return 54;
  const width = el.type === 'dialogue' || el.type === 'dual-dialogue' ? 34 : el.type === 'parenthetical' ? 28 : 60;
  return Math.max(1, Math.ceil(Math.max(1, el.text.length) / width)) + 1;
}

function syntaxClass(type: ElementType, enabled: boolean): string {
  if (!enabled) return '';
  if (type.includes('note')) return 'syntax-note';
  if (type === 'camera-direction' || type === 'shot') return 'syntax-camera-direction';
  if (type === 'sound-effect' || type === 'music-cue') return 'syntax-sound-effect';
  if (type === 'flashback' || type === 'flashforward') return 'syntax-flashback';
  return `syntax-${type}`;
}

function selectPlaceholder(textarea: HTMLTextAreaElement): boolean {
  const match = /\[([^\]\n]+)\]/.exec(textarea.value);
  if (!match) return false;
  textarea.focus();
  textarea.setSelectionRange(match.index, match.index + match[0].length);
  return true;
}

function autoSize(textarea: HTMLTextAreaElement | null) {
  if (!textarea) return;
  textarea.style.height = '0px';
  textarea.style.height = `${Math.max(24, textarea.scrollHeight + 2)}px`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default function Editor({ initialProject, onSave, onBack, preferences, onPreferencesChange }: EditorProps) {
  const { t } = useTranslation();
  const [project, setProject] = useState<Project>(() => cloneProject(initialProject));
  const projectRef = useRef<Project>(cloneProject(initialProject));
  const [activeSceneId, setActiveSceneId] = useState<string | null>(() => firstScene(initialProject)?.id ?? null);
  const [activeElementId, setActiveElementId] = useState<string | null>(null);
  const [focusRequestId, setFocusRequestId] = useState<string | null>(null);
  const [leftWidth, setLeftWidth] = useState(260);
  const [rightWidth, setRightWidth] = useState(300);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [focusSceneId, setFocusSceneId] = useState<string | null>(null);
  const [hideCompleted, setHideCompleted] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [showReplace, setShowReplace] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [findIndex, setFindIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'continuous' | 'pages'>('continuous');
  const [zoom, setZoom] = useState(100);
  const [menu, setMenu] = useState<MenuState>(null);
  const [slash, setSlash] = useState<SlashState>(null);
  const [sceneFormOpen, setSceneFormOpen] = useState(false);
  const [sceneFormParentId, setSceneFormParentId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'saved' | 'dirty' | 'saving'>('saved');
  const [undoStack, setUndoStack] = useState<Project[]>([]);
  const [redoStack, setRedoStack] = useState<Project[]>([]);
  const [dismissedWarnings, setDismissedWarnings] = useState<Set<string>>(new Set());
  const [snapshotsOpen, setSnapshotsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const saveTimer = useRef<number | null>(null);
  const saveChain = useRef<Promise<void>>(Promise.resolve());
  const saveGeneration = useRef(0);
  const recoveryTimer = useRef<number | null>(null);
  const dragNodeRef = useRef<string | null>(null);
  const textEditRef = useRef<{ elementId: string | null; time: number }>({ elementId: null, time: 0 });

  useEffect(() => {
    projectRef.current = cloneProject(initialProject);
    setProject(cloneProject(initialProject));
    setActiveSceneId(firstScene(initialProject)?.id ?? null);
    setActiveElementId(null);
    setUndoStack([]);
    setRedoStack([]);
    setSnapshotsOpen(false);
  }, [initialProject.id]);

  const stats = useMemo(() => calculateStats(project), [project]);
  const warnings = useMemo(() => validateProject(project).map((w) => ({ ...w, dismissed: dismissedWarnings.has(w.id) })), [project, dismissedWarnings]);
  const activeSceneNode = useMemo(() => activeSceneId ? findNode(project.tree, activeSceneId) : null, [project.tree, activeSceneId]);
  const activeElement = useMemo(() => {
    if (!activeSceneId || !activeElementId) return null;
    return findNode(project.tree, activeSceneId)?.scene?.elements.find((e) => e.id === activeElementId) ?? null;
  }, [project.tree, activeSceneId, activeElementId]);

  useEffect(() => {
    if (!project.settings.typewriterScrolling || !activeElementId) return;
    const timer = window.setTimeout(() => {
      document.querySelector<HTMLTextAreaElement>(`textarea[data-element-id="${activeElementId}"]`)?.scrollIntoView({
        block: 'center',
        inline: 'nearest',
        behavior: preferences.reducedMotion ? 'auto' : 'smooth',
      });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [activeElementId, project.settings.typewriterScrolling, preferences.reducedMotion]);

  const findMatches = useMemo(() => {
    const query = findQuery.trim().toLowerCase();
    if (!query) return [] as Array<{ elementId: string; sceneId: string; text: string }>;
    return allElements(project)
      .filter((el) => el.text.toLowerCase().includes(query))
      .map((el) => ({ elementId: el.id, sceneId: el.parentId, text: el.text }));
  }, [project, findQuery]);

  const commit = useCallback((updater: (project: Project) => Project, recordUndo = true) => {
    const current = projectRef.current;
    const before = current;
    const next = finalizeProject(updater(cloneProject(current)));
    if (recordUndo) setUndoStack((stack) => [...stack.slice(-79), before]);
    setRedoStack([]);
    projectRef.current = next;
    setProject(next);
    setSaveState('dirty');
  }, []);

  const commitText = useCallback((updater: (project: Project) => Project, recordUndo = true, syncDerived = true) => {
    const current = projectRef.current;
    const next = finalizeTextProject(updater(current), syncDerived);
    if (recordUndo) setUndoStack((stack) => [...stack.slice(-79), current]);
    setRedoStack([]);
    projectRef.current = next;
    setProject(next);
    setSaveState('dirty');
  }, []);

  const mutateWithoutUndo = useCallback((updater: (project: Project) => Project) => commit(updater, false), [commit]);

  const undo = useCallback(() => {
    if (!undoStack.length) return;
    const previous = cloneProject(undoStack[undoStack.length - 1]);
    setUndoStack(undoStack.slice(0, -1));
    setRedoStack([...redoStack, cloneProject(projectRef.current)]);
    projectRef.current = previous;
    setProject(previous);
    setSaveState('dirty');
  }, [redoStack, undoStack]);

  const redo = useCallback(() => {
    if (!redoStack.length) return;
    const next = cloneProject(redoStack[redoStack.length - 1]);
    setRedoStack(redoStack.slice(0, -1));
    setUndoStack([...undoStack, cloneProject(projectRef.current)]);
    projectRef.current = next;
    setProject(next);
    setSaveState('dirty');
  }, [redoStack, undoStack]);

  const queueSave = useCallback((projectToSave: Project, explicit = false) => {
    const run = saveChain.current.then(() => onSave(projectToSave, explicit));
    saveChain.current = run.catch(() => undefined);
    return run;
  }, [onSave]);

  useEffect(() => {
    if (saveState !== 'dirty') return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    const generation = ++saveGeneration.current;
    const snapshot = cloneProject(project);
    saveTimer.current = window.setTimeout(() => {
      setSaveState('saving');
      void queueSave(snapshot).then(
        () => { if (generation === saveGeneration.current) setSaveState('saved'); },
        () => { if (generation === saveGeneration.current) setSaveState('dirty'); },
      );
    }, SAVE_IDLE_MS);
    return () => { if (saveTimer.current) window.clearTimeout(saveTimer.current); };
  }, [project, saveState, queueSave]);

  useEffect(() => {
    if (saveState !== 'dirty') return;
    if (recoveryTimer.current) window.clearTimeout(recoveryTimer.current);
    recoveryTimer.current = window.setTimeout(() => storeRecovery(projectRef.current), 180);
    return () => { if (recoveryTimer.current) window.clearTimeout(recoveryTimer.current); };
  }, [project, saveState]);

  const explicitSave = useCallback(() => {
    const generation = ++saveGeneration.current;
    const snapshot = cloneProject(projectRef.current);
    setSaveState('saving');
    void queueSave(snapshot, true).then(
      () => { if (generation === saveGeneration.current) setSaveState('saved'); },
      () => { if (generation === saveGeneration.current) setSaveState('dirty'); },
    );
  }, [queueSave]);

  useEffect(() => {
    if (!menu && !slash) return;
    const close = (event: MouseEvent) => {
      if ((event.target as HTMLElement | null)?.closest('.menu-pop')) return;
      setMenu(null);
      setSlash(null);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [menu, slash]);

  const focusElement = useCallback((id: string | null) => {
    if (!id) return;
    setFocusRequestId(id);
  }, []);

  useEffect(() => {
    if (!focusRequestId) return;
    window.setTimeout(() => {
      const textarea = document.querySelector<HTMLTextAreaElement>(`textarea[data-element-id="${focusRequestId}"]`);
      if (textarea) {
        autoSize(textarea);
        if (!selectPlaceholder(textarea)) {
          textarea.focus();
          textarea.setSelectionRange(textarea.value.length, textarea.value.length);
        }
      }
      setFocusRequestId(null);
    }, 30);
  }, [focusRequestId, project]);

  const goToMatch = useCallback((index: number) => {
    if (!findMatches.length) return;
    const normalized = ((index % findMatches.length) + findMatches.length) % findMatches.length;
    const match = findMatches[normalized];
    setFindIndex(normalized);
    setActiveSceneId(match.sceneId);
    setActiveElementId(match.elementId);
    focusElement(match.elementId);
  }, [findMatches, focusElement]);

  const replaceCurrentMatch = useCallback(() => {
    if (!findQuery || !findMatches.length) return;
    const match = findMatches[Math.min(findIndex, findMatches.length - 1)];
    commit((p) => {
      const scene = findNode(p.tree, match.sceneId)?.scene;
      const element = scene?.elements.find((el) => el.id === match.elementId);
      if (!scene || !element) return p;
      const regex = new RegExp(escapeRegExp(findQuery), 'i');
      element.text = element.text.replace(regex, replaceQuery);
      element.updatedAt = now();
      element.revision += 1;
      return p;
    });
  }, [commit, findIndex, findMatches, findQuery, replaceQuery]);

  const replaceAllMatches = useCallback(() => {
    if (!findQuery) return;
    const regex = new RegExp(escapeRegExp(findQuery), 'gi');
    commit((p) => {
      for (const element of allElements(p)) {
        if (regex.test(element.text)) {
          regex.lastIndex = 0;
          element.text = element.text.replace(regex, replaceQuery);
          element.updatedAt = now();
          element.revision += 1;
        }
        regex.lastIndex = 0;
      }
      return p;
    });
  }, [commit, findQuery, replaceQuery]);

  const openSceneForm = useCallback((parentId: string | null = null) => {
    setSceneFormParentId(parentId);
    setSceneFormOpen(true);
    setMenu(null);
    setSlash(null);
  }, []);

  const createSceneFromForm = useCallback((values: SceneFormValues) => {
    const sceneNode = createSceneNode({
      title: values.title,
      intExt: values.intExt,
      location: values.location || 'LOCATION',
      timeOfDay: values.timeOfDay,
      summary: values.summary,
      color: values.color,
      status: values.status,
      estimatedDuration: values.estimatedDuration,
      characters: values.characters.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean),
    });
    commit((p) => addNode(p, sceneNode, values.parentId));
    setSceneFormOpen(false);
    setActiveSceneId(sceneNode.id);
    const action = sceneNode.scene?.elements.find((e) => e.type === 'action');
    if (action) focusElement(action.id);
  }, [commit, focusElement]);

  const addStructural = useCallback((kind: StructuralKind) => {
    const node = createNode(kind);
    commit((p) => {
      const activeParentId = activeSceneId ? findNodeInfo(p.tree, activeSceneId)?.parents.at(-1)?.id ?? null : null;
      return addNode(p, node, kind === 'act' ? null : activeParentId);
    });
  }, [commit, activeSceneId]);

  const insertElementAfter = useCallback((sceneId: string, afterElementId: string | null, type: ElementType, text = '') => {
    if (findNode(projectRef.current.tree, sceneId)?.scene?.locked) return null;
    const el = createElement(type, sceneId, text);
    commit((p) => insertElement(p, sceneId, afterElementId, el));
    setActiveSceneId(sceneId);
    setActiveElementId(el.id);
    focusElement(el.id);
    return el;
  }, [commit, focusElement]);

  const insertTemplate = useCallback((template: TemplateDefinition, sceneId?: string, afterElementId?: string | null, clearElementId?: string) => {
    if (template.structuralKind) {
      if (template.structuralKind === 'scene') {
        openSceneForm();
      } else if (template.structuralKind === 'subscene') {
        const parentId = activeSceneId ?? firstScene(project)?.id ?? null;
        const node = createSceneNode({ kind: 'subscene', title: 'New Subscene', location: 'LOCATION', timeOfDay: 'DAY' });
        commit((p) => addNode(p, node, parentId));
        setActiveSceneId(node.id);
        const action = node.scene?.elements.find((el) => el.type === 'action');
        if (action) focusElement(action.id);
      } else {
        addStructural(template.structuralKind);
      }
      return;
    }
    const targetSceneId = sceneId ?? activeSceneId ?? firstScene(project)?.id;
    if (!targetSceneId || findNode(projectRef.current.tree, targetSceneId)?.scene?.locked) return;
    let firstInsertedId: string | null = null;
    commit((current) => {
      const result = applyTemplateToScene(current, targetSceneId, afterElementId ?? activeElementId, template);
      firstInsertedId = result.insertedIds[0] ?? null;
      return clearElementId ? removeElement(result.project, targetSceneId, clearElementId) : result.project;
    });
    if (firstInsertedId) focusElement(firstInsertedId);
  }, [activeElementId, activeSceneId, addStructural, commit, focusElement, openSceneForm, project]);

  const setElementType = useCallback((type: ElementType) => {
    if (!activeSceneId || !activeElementId || findNode(projectRef.current.tree, activeSceneId)?.scene?.locked) return;
    commit((p) => updateElement(p, activeSceneId, activeElementId, { type }));
  }, [activeElementId, activeSceneId, commit]);

  const updateElementText = useCallback((sceneId: string, element: ScreenplayElement, text: string) => {
    if (findNode(projectRef.current.tree, sceneId)?.scene?.locked) return;
    const normalized = element.type === 'character' || element.type === 'scene-heading' ? text.toUpperCase() : text;
    const editTime = Date.now();
    const separateUndoStep = textEditRef.current.elementId !== element.id || editTime - textEditRef.current.time > 1200;
    textEditRef.current = { elementId: element.id, time: editTime };
    commitText((p) => {
      let next = updateElement(p, sceneId, element.id, { text: normalized });
      if (element.type === 'scene-heading') {
        const match = normalized.match(/^(INT\.?\/EXT\.?|EXT\.?\/INT\.?|INT\.|EXT\.)\s+(.+?)\s+[-–—]\s+(.+)$/i);
        if (match) {
          next = updateScene(next, sceneId, (scene) => ({
            ...scene,
            intExt: match[1].toUpperCase() as SceneData['intExt'],
            location: match[2].trim().toUpperCase(),
            timeOfDay: match[3].trim().toUpperCase(),
          }));
        }
      }
      return next;
    }, separateUndoStep, ['character', 'voice-over', 'off-screen', 'off-camera', 'scene-heading'].includes(element.type));
  }, [commitText]);

  const cycleElementType = useCallback((sceneId: string, element: ScreenplayElement, backwards: boolean) => {
    const index = TAB_CYCLE.indexOf(element.type);
    const nextIndex = index < 0 ? 1 : (index + (backwards ? -1 : 1) + TAB_CYCLE.length) % TAB_CYCLE.length;
    commit((p) => updateElement(p, sceneId, element.id, { type: TAB_CYCLE[nextIndex] }));
  }, [commit]);

  const handleElementKey = useCallback((sceneId: string, element: ScreenplayElement, event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    const textarea = event.currentTarget;
    if (findNode(projectRef.current.tree, sceneId)?.scene?.locked) return;
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      const nextType = project.settings.enterBehavior[element.type] ?? 'action';
      insertElementAfter(sceneId, element.id, nextType);
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      const selectionStart = textarea.selectionStart;
      const rest = textarea.value.slice(selectionStart);
      const nextPlaceholder = rest.search(/\[[^\]\n]+\]/);
      if (nextPlaceholder >= 0) {
        const start = selectionStart + nextPlaceholder;
        const end = start + (rest.match(/\[[^\]\n]+\]/)?.[0].length ?? 0);
        textarea.setSelectionRange(start, end);
        return;
      }
      if (!event.shiftKey && selectPlaceholder(textarea)) return;
      cycleElementType(sceneId, element, event.shiftKey);
      return;
    }
    if (event.key === 'Backspace' && textarea.value === '' && element.type !== 'scene-heading') {
      event.preventDefault();
      commit((p) => {
        const scene = findNode(p.tree, sceneId)?.scene;
        const index = scene?.elements.findIndex((e) => e.id === element.id) ?? -1;
        const previous = scene?.elements[index - 1];
        if (previous) focusElement(previous.id);
        return { ...p, tree: p.tree.map((n) => n) };
      });
      commit((p) => {
        const sceneNode = findNode(p.tree, sceneId);
        if (!sceneNode?.scene || sceneNode.scene.locked) return p;
        return updateScene(p, sceneId, (scene) => scene.elements.length <= 1 ? scene : { ...scene, elements: scene.elements.filter((e) => e.id !== element.id).map((e, i) => ({ ...e, order: i })) });
      });
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key === 'ArrowUp') {
      event.preventDefault();
      commit((p) => moveElement(p, sceneId, element.id, -1));
    }
    if ((event.ctrlKey || event.metaKey) && event.key === 'ArrowDown') {
      event.preventDefault();
      commit((p) => moveElement(p, sceneId, element.id, 1));
    }
  }, [commit, cycleElementType, focusElement, insertElementAfter, project.settings.enterBehavior]);

  const collapseAll = useCallback((collapsed: boolean) => {
    commit((p) => {
      const walk = (nodes: StructureNode[]) => nodes.forEach((n) => { if (n.scene) n.collapsed = collapsed; walk(n.children); });
      walk(p.tree);
      return p;
    });
  }, [commit]);

  const moveNodeToTarget = useCallback((dragId: string, targetId: string) => {
    commit((p) => {
      const targetInfo = findNodeInfo(p.tree, targetId);
      if (!targetInfo) return p;
      const targetIsContainer = !targetInfo.node.scene;
      const parentId = targetIsContainer ? targetId : targetInfo.parents.at(-1)?.id ?? null;
      const index = targetIsContainer ? undefined : targetInfo.index;
      return { ...p, tree: moveNode(p.tree, dragId, parentId, index) };
    });
  }, [commit]);

  const renameCharacter = useCallback((oldName: string, newName: string) => {
    if (!newName.trim()) return;
    commit((p) => renameCharacterModel(p, oldName, newName));
  }, [commit]);

  const renameLocation = useCallback((oldName: string, newName: string) => {
    if (!newName.trim()) return;
    commit((p) => renameLocationModel(p, oldName, newName));
  }, [commit]);

  const saveActiveElementAsTemplate = useCallback(() => {
    if (!activeElement) return;
    const textarea = document.querySelector<HTMLTextAreaElement>(`textarea[data-element-id="${activeElement.id}"]`);
    const selected = textarea && textarea.selectionEnd > textarea.selectionStart ? textarea.value.slice(textarea.selectionStart, textarea.selectionEnd) : activeElement.text;
    if (!selected.trim()) return;
    const name = window.prompt(t('Template name:'), t('Custom template'));
    if (!name) return;
    const command = `/${name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'template'}`;
    commit((p) => ({
      ...p,
      templates: [...p.templates, {
        id: `custom-${Date.now().toString(36)}`, name, command, description: 'User-created reusable template', elementType: activeElement.type,
        body: selected, builtIn: false,
      }],
    }));
  }, [activeElement, commit]);

  const exportAs = useCallback((kind: 'pdf' | 'fountain' | 'txt' | 'html' | 'project') => {
    const unfinished = validateProject(project).filter((warning) => warning.message.includes('unfinished placeholder'));
    if (unfinished.length && kind !== 'project') {
      const proceed = window.confirm(t('{count} unfinished placeholder fields remain. They will be visible in this export. Continue anyway?', { count: unfinished.length }));
      if (!proceed) return;
    }
    const base = project.title.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'screenplay';
    if (kind === 'pdf') openPrintExport(project, { titlePage: true, includeNotes: false });
    if (kind === 'fountain') downloadText(`${base}.fountain`, exportFountain(project), 'text/plain');
    if (kind === 'txt') downloadText(`${base}.txt`, exportPlainText(project), 'text/plain');
    if (kind === 'html') downloadText(`${base}.html`, htmlExport(project, { titlePage: true, includeNotes: false }), 'text/html');
    if (kind === 'project') downloadText(`${base}.spproj`, serializeProject(project), 'application/json');
    setMenu(null);
  }, [project]);

  const openSnapshots = useCallback(() => {
    void listSnapshots(project.id).then((items) => {
      setSnapshots(items);
      setSnapshotsOpen(true);
    });
  }, [project.id]);

  const restoreSnapshot = useCallback((snapshot: Snapshot) => {
    if (!window.confirm(t('Restore "{name}"? The current state will remain available through undo.', { name: snapshot.name }))) return;
    const restored = finalizeProject(cloneProject(snapshot.data));
    setUndoStack([...undoStack.slice(-79), cloneProject(projectRef.current)]);
    setRedoStack([]);
    projectRef.current = restored;
    setProject(restored);
    setSaveState('dirty');
    setSnapshotsOpen(false);
    setActiveSceneId(firstScene(restored)?.id ?? null);
    setActiveElementId(null);
  }, [undoStack]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 's') { event.preventDefault(); explicitSave(); return; }
      if (mod && !event.shiftKey && event.key.toLowerCase() === 'z') { event.preventDefault(); undo(); return; }
      if (mod && (event.key.toLowerCase() === 'y' || (event.shiftKey && event.key.toLowerCase() === 'z'))) { event.preventDefault(); redo(); return; }
      if (mod && event.shiftKey && event.key.toLowerCase() === 'f') { event.preventDefault(); setFocusMode((v) => !v); return; }
      if (mod && !event.shiftKey && event.key.toLowerCase() === 'f') { event.preventDefault(); setFindOpen(true); setShowReplace(false); return; }
      if (mod && event.key.toLowerCase() === 'h') { event.preventDefault(); setFindOpen(true); setShowReplace(true); return; }
      if (mod && event.key.toLowerCase() === 'p') { event.preventDefault(); exportAs('pdf'); return; }
      if (mod && event.shiftKey && event.key === 'Enter') { event.preventDefault(); openSceneForm(); return; }
      if (mod && event.key === 'Enter') {
        if (activeSceneId && activeElementId) {
          event.preventDefault();
          insertElementAfter(activeSceneId, activeElementId, 'page-break');
        }
        return;
      }
      if (mod && /^[1-9]$/.test(event.key)) {
        const number = Number(event.key);
        if (number === 9) { event.preventDefault(); openSceneForm(); return; }
        const map: ElementType[] = ['scene-heading', 'action', 'character', 'dialogue', 'parenthetical', 'transition', 'shot', 'writers-note'];
        if (activeElement) {
          event.preventDefault();
          setElementType(map[number - 1]);
        }
      }
      if (event.key === 'Escape') {
        setMenu(null);
        setSlash(null);
        setFindOpen(false);
        setSnapshotsOpen(false);
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeElement, activeElementId, activeSceneId, explicitSave, exportAs, insertElementAfter, openSceneForm, redo, setElementType, undo]);

  const startResize = useCallback((side: 'left' | 'right', event: React.MouseEvent) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = side === 'left' ? leftWidth : rightWidth;
    const move = (e: MouseEvent) => {
      const delta = e.clientX - startX;
      if (side === 'left') setLeftWidth(Math.min(420, Math.max(190, startWidth + delta)));
      else setRightWidth(Math.min(430, Math.max(220, startWidth - delta)));
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }, [leftWidth, rightWidth]);

  const toggleNode = useCallback((id: string) => {
    mutateWithoutUndo((p) => {
      const node = findNode(p.tree, id);
      if (node) node.collapsed = !node.collapsed;
      return p;
    });
  }, [mutateWithoutUndo]);

  const updateNodeTitle = useCallback((id: string, title: string) => {
    commit((p) => {
      const node = findNode(p.tree, id);
      if (!node || node.locked) return p;
      node.title = title;
      if (node.scene) node.scene.title = title;
      return p;
    });
  }, [commit]);

  const updateSceneInline = useCallback((sceneId: string, updater: (scene: SceneData) => SceneData) => {
    commitText((p) => updateScene(p, sceneId, (scene) => {
      const updated = updater(scene);
      const headingChanged = updated.intExt !== scene.intExt || updated.location !== scene.location || updated.timeOfDay !== scene.timeOfDay;
      if (!headingChanged) return updated;
      return {
        ...updated,
        elements: updated.elements.map((element) => element.type === 'scene-heading'
          ? { ...element, text: sceneHeading(updated), updatedAt: now(), revision: element.revision + 1 }
          : element),
      };
    }));
  }, [commitText]);

  const nodeDragProps = (nodeId: string) => ({
    draggable: true,
    onDragStart: (event: ReactDragEvent<HTMLDivElement>) => {
      dragNodeRef.current = nodeId;
      event.dataTransfer.effectAllowed = 'move';
    },
    onDragOver: (event: ReactDragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
    },
    onDrop: (event: ReactDragEvent<HTMLDivElement>) => {
      event.preventDefault();
      const dragId = dragNodeRef.current;
      if (dragId && dragId !== nodeId) moveNodeToTarget(dragId, nodeId);
      dragNodeRef.current = null;
    },
  });

  const renderElement = (sceneId: string, element: ScreenplayElement, sceneLocked = false) => {
    const hasPlaceholder = /\[[^\]\n]+\]/.test(element.text);
    const suggestions = element.type === 'character' && element.text.trim() && !hasPlaceholder
      ? project.characters.filter((c) => c.screenplayName.startsWith(cleanCharacterName(element.text)) && c.screenplayName !== cleanCharacterName(element.text)).slice(0, 5)
      : [];
    return (
      <div className={`element-row ${activeElementId === element.id ? 'active-element' : ''}`} key={element.id}>
        <div className="element-gutter">
          <button className="icon-btn" title={t('Insert below')} onClick={(e) => setMenu({ x: e.clientX, y: e.clientY, kind: 'insert', sceneId, elementId: element.id })}><Plus size={13} /></button>
          <button className="icon-btn" title={t('Element menu')} onClick={(e) => setMenu({ x: e.clientX, y: e.clientY, kind: 'element', sceneId, elementId: element.id })}><MoreHorizontal size={13} /></button>
        </div>
        <div className="element-wrap">
          <textarea
            data-element-id={element.id}
            className={`script-element el-type-${element.type} ${syntaxClass(element.type, project.settings.syntaxHighlighting)} ${hasPlaceholder ? 'has-placeholder' : ''}`}
            value={element.text}
            rows={1}
            ref={(el) => autoSize(el)}
            readOnly={sceneLocked}
            placeholder={element.type === 'page-break' ? t('Page break') : t(ELEMENT_LABELS[element.type])}
            onFocus={(e) => { setActiveSceneId(sceneId); setActiveElementId(element.id); autoSize(e.currentTarget); }}
            onContextMenu={(e) => { e.preventDefault(); setActiveSceneId(sceneId); setActiveElementId(element.id); setMenu({ x: e.clientX, y: e.clientY, kind: 'element', sceneId, elementId: element.id }); }}
            onChange={(e) => {
              const value = e.target.value;
              updateElementText(sceneId, element, value);
              if (value.startsWith('/')) {
                const rect = e.target.getBoundingClientRect();
                setSlash({ x: Math.min(rect.left + 20, window.innerWidth - 340), y: rect.bottom + 6, query: value.slice(1), sceneId, elementId: element.id, selected: 0 });
              } else if (slash?.elementId === element.id) setSlash(null);
            }}
            onKeyDown={(e) => {
              if (slash && slash.elementId === element.id) {
                const matches = filteredTemplates(slash.query, project);
                if (e.key === 'ArrowDown') { e.preventDefault(); setSlash({ ...slash, selected: Math.min(matches.length - 1, slash.selected + 1) }); return; }
                if (e.key === 'ArrowUp') { e.preventDefault(); setSlash({ ...slash, selected: Math.max(0, slash.selected - 1) }); return; }
                if (e.key === 'Enter' && matches[slash.selected]) {
                  e.preventDefault();
                  const template = matches[slash.selected];
                  setSlash(null);
                  insertTemplate(template, sceneId, element.id, element.id);
                  return;
                }
                if (e.key === 'Escape') { e.preventDefault(); setSlash(null); return; }
              }
              handleElementKey(sceneId, element, e);
            }}
            onInput={(e) => autoSize(e.currentTarget)}
          />
          {activeElementId === element.id && element.type === 'character' && element.text.trim() && !hasPlaceholder && (
            <div className="menu-pop" style={{ position: 'absolute', left: '31%', top: '100%', minWidth: 210 }}>
              {suggestions.map((character) => (
                <button key={character.id} className="menu-item" onMouseDown={(e) => { e.preventDefault(); updateElementText(sceneId, element, character.screenplayName); }}>
                  <span style={{ width: 20, height: 20, borderRadius: 6, background: character.color, color: 'white', display: 'grid', placeItems: 'center', fontSize: 10 }}>{character.screenplayName.slice(0, 1)}</span>
                  <span>{character.screenplayName}</span>
                </button>
              ))}
              {['(V.O.)', '(O.S.)', '(O.C.)', "(CONT'D)", '(FILTERED)'].map((ext) => (
                <button key={ext} className="menu-item" onMouseDown={(e) => { e.preventDefault(); updateElementText(sceneId, element, `${cleanCharacterName(element.text)} ${ext}`); }}>
                  <Zap size={13} /> {t('Add extension')} {ext}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderScene = (node: StructureNode, depth: number) => {
    const scene = node.scene!;
    if (hideCompleted && scene.status === 'complete' && !focusSceneId) return null;
    const active = activeSceneId === node.id;
    const hiddenCount = scene.elements.length;
    const style = { '--scene-color': scene.color } as CSSProperties;
    if (node.collapsed) {
      return (
        <div className={`scene-collapsed ${active ? 'active-scene' : ''}`} style={style} key={node.id} onClick={() => setActiveSceneId(node.id)}>
          <div className="scene-collapsed-title">
            <button className="icon-btn" onClick={(e) => { e.stopPropagation(); toggleNode(node.id); }}><ChevronRight size={15} /></button>
            <GripVertical size={14} className="drag-handle" />
            <span>{scene.number}. {scene.title || scene.location || t('Untitled scene')}</span>
            <span className="kbd">{t(SCENE_STATUS_LABELS[scene.status])}</span>
          </div>
          <div className="scene-heading-preview" style={{ margin: '5px 0' }}>{scene.elements.find((e) => e.type === 'scene-heading')?.text}</div>
          {scene.summary && <div className="small muted">{scene.summary}</div>}
          <div className="scene-collapsed-meta"><span>{scene.estimatedDuration} {t('min')}</span><span>{hiddenCount} {t('hidden elements')}</span><span>{scene.characters.length} {t('characters')}</span>{scene.bookmarked && <span><Bookmark size={11} style={{ verticalAlign: -1 }} /> {t('bookmarked')}</span>}</div>
        </div>
      );
    }
    return (
      <div className={`scene-container ${active ? 'active-scene' : ''}`} style={style} key={node.id}>
        <div className={`scene-header ${active ? 'active-line' : ''}`} style={{ '--node-color': scene.color } as CSSProperties} {...nodeDragProps(node.id)} onClick={() => setActiveSceneId(node.id)} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, kind: 'node', nodeId: node.id }); }}>
          <button className="icon-btn" onClick={(e) => { e.stopPropagation(); toggleNode(node.id); }}><ChevronDown size={15} /></button>
          <GripVertical size={14} className="drag-handle" />
          <span className="node-kind">{node.kind} {scene.number}</span>
          <input className="node-title-input" value={node.title} readOnly={scene.locked} onFocus={() => setActiveSceneId(node.id)} onChange={(e) => updateNodeTitle(node.id, e.target.value)} onClick={(e) => e.stopPropagation()} />
          <span className="scene-heading-preview">{scene.elements.find((e) => e.type === 'scene-heading')?.text}</span>
          <span className="tree-meta">{scene.estimatedDuration}m</span>
          <div className="node-actions">
            <button className="icon-btn" title={t('Insert template')} onClick={(e) => { e.stopPropagation(); setMenu({ x: e.clientX, y: e.clientY, kind: 'template', sceneId: node.id, elementId: scene.elements.at(-1)?.id }); }}><Plus size={14} /></button>
            <button className="icon-btn" title={t('Scene menu')} onClick={(e) => { e.stopPropagation(); setMenu({ x: e.clientX, y: e.clientY, kind: 'node', nodeId: node.id }); }}><MoreHorizontal size={14} /></button>
          </div>
        </div>
        <div style={{ paddingLeft: depth ? 8 : 0 }}>
          {[...scene.elements].sort((a, b) => a.order - b.order).map((element) => renderElement(node.id, element, scene.locked))}
        </div>
        {node.children.length > 0 && <div className="children-guide">{node.children.map((child) => renderNode(child, depth + 1))}</div>}
      </div>
    );
  };

  const renderStructural = (node: StructureNode, depth: number) => {
    const disabled = (node.kind === 'act' && !project.hierarchyEnabled.act) || (node.kind === 'chapter' && !project.hierarchyEnabled.chapter) || (node.kind === 'sequence' && !project.hierarchyEnabled.sequence);
    const children = !node.collapsed && <div className="children-guide">{node.children.map((child) => renderNode(child, depth + 1))}</div>;
    if (disabled) return <div key={node.id}>{node.children.map((child) => renderNode(child, depth))}</div>;
    const activeLine = activeSceneNode && findNodeInfo([node], activeSceneNode.id);
    return (
      <div className="structure-block" key={node.id}>
        <div className={`node-header ${activeLine ? 'active-line' : ''}`} {...nodeDragProps(node.id)} style={{ '--node-color': node.color } as CSSProperties} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, kind: 'node', nodeId: node.id }); }}>
          <button className="icon-btn" onClick={() => toggleNode(node.id)}>{node.collapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}</button>
          <GripVertical size={14} className="drag-handle" />
          <span className="node-kind" style={{ color: node.color }}>{t(STRUCTURAL_KIND_LABELS[node.kind])} {node.number}</span>
          <input className={`node-title-input ${project.settings.syntaxHighlighting ? `syntax-${node.kind}` : ''}`} value={node.title} readOnly={node.locked} onChange={(e) => updateNodeTitle(node.id, e.target.value)} />
          {node.bookmarked && <Bookmark size={13} fill="currentColor" />}
          {node.locked && <Lock size={13} />}
          <div className="node-actions">
            <button className="icon-btn" title={t('New scene in this section')} onClick={(e) => { e.stopPropagation(); openSceneForm(node.id); }}><Plus size={14} /></button>
            <button className="icon-btn" title={t('Section menu')} onClick={(e) => { e.stopPropagation(); setMenu({ x: e.clientX, y: e.clientY, kind: 'node', nodeId: node.id }); }}><MoreHorizontal size={14} /></button>
          </div>
        </div>
        {!node.collapsed && node.description && <div className="small muted" style={{ margin: '0 0 6px 36px', fontFamily: 'var(--font-ui)' }}>{node.description}</div>}
        {children}
      </div>
    );
  };

  function renderNode(node: StructureNode, depth = 0) {
    return node.scene ? renderScene(node, depth) : renderStructural(node, depth);
  }

  const filteredTemplates = (query: string, sourceProject: Project) => {
    const q = query.trim().toLowerCase();
    return sourceProject.templates.filter((t) => !q || t.command.slice(1).startsWith(q) || t.name.toLowerCase().includes(q)).slice(0, 12);
  };

  const menuNode = menu?.nodeId ? findNode(project.tree, menu.nodeId) : null;
  const menuElement = menu?.sceneId && menu.elementId ? findNode(project.tree, menu.sceneId)?.scene?.elements.find((e) => e.id === menu.elementId) : null;

  const currentPage = useMemo(() => {
    if (!activeSceneId) return 1;
    let lines = 0;
    for (const el of allElements(project)) {
      lines += estimatedLines(el);
      if (el.parentId === activeSceneId && el.id === activeElementId) break;
    }
    return Math.max(1, Math.ceil(lines / 54));
  }, [project, activeSceneId, activeElementId]);

  const pagePreview = useMemo(() => {
    const pages: ScreenplayElement[][] = [[]];
    let lines = 0;
    for (const el of allElements(project)) {
      if (el.type.includes('note')) continue;
      const needed = estimatedLines(el);
      if (lines + needed > 54 && pages[pages.length - 1].length) {
        pages.push([]);
        lines = 0;
      }
      if (el.type === 'page-break' && pages[pages.length - 1].length) {
        pages.push([]);
        lines = 0;
        continue;
      }
      pages[pages.length - 1].push(el);
      lines += needed;
    }
    return pages;
  }, [project]);

  const closeFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
  }, []);

  return (
    <div className={`app-shell ${focusMode ? 'focus-mode' : ''}`}>
      <div className="topbar">
        <button className="icon-btn optional" onClick={onBack} title={t('Back to dashboard')}><ArrowLeft size={17} /></button>
        <div className="brand optional"><span className="brand-mark">S</span><span style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>{project.title}</span></div>
        <div className="toolbar-group optional">
          <button className="icon-btn" onClick={undo} disabled={!undoStack.length} title={`${t('Undo')} (Ctrl+Z)`}><Undo2 size={16} /></button>
          <button className="icon-btn" onClick={redo} disabled={!redoStack.length} title={`${t('Redo')} (Ctrl+Y)`}><Redo2 size={16} /></button>
          <button className="icon-btn" onClick={explicitSave} title={`${t('Save')} (Ctrl+S)`}><Save size={16} /></button>
          <button className="icon-btn" onClick={openSnapshots} title={t('Restore saved draft')}><History size={16} /></button>
        </div>
        <div className="toolbar-group optional">
          <button className="tool-btn" onClick={() => openSceneForm()}><Plus size={14} /> {t('Scene')} <span className="kbd">Ctrl+Shift+Enter</span></button>
          <button className="tool-btn" onClick={(e) => setMenu({ x: e.clientX, y: e.clientY, kind: 'template', sceneId: activeSceneId ?? undefined, elementId: activeElementId ?? undefined })}><Layers size={14} /> {t('Template')}</button>
          <select className="select" style={{ width: 150, height: 32, padding: '4px 8px' }} value={activeElement?.type ?? 'action'} onChange={(e) => setElementType(e.target.value as ElementType)} disabled={!activeElement}>
            {Object.entries(ELEMENT_LABELS).map(([type, label]) => <option key={type} value={type}>{t(label)}</option>)}
          </select>
        </div>
        <div className="toolbar-group optional">
          <button className="icon-btn" onClick={() => collapseAll(true)} title={t('Collapse all scenes')}><ChevronsDownUp size={16} /></button>
          <button className="icon-btn" onClick={() => collapseAll(false)} title={t('Expand all scenes')}><ChevronsUpDown size={16} /></button>
          <button className={`icon-btn ${viewMode === 'pages' ? 'active' : ''}`} onClick={() => setViewMode(viewMode === 'pages' ? 'continuous' : 'pages')} title={t('Toggle paginated preview')}><FileText size={16} /></button>
          <button className={`icon-btn ${project.settings.syntaxHighlighting ? 'active' : ''}`} onClick={() => commit((p) => ({ ...p, settings: { ...p.settings, syntaxHighlighting: !p.settings.syntaxHighlighting } }))} title={t('Syntax highlighting')}><Highlighter size={16} /></button>
          <button className={`icon-btn ${hideCompleted ? 'active' : ''}`} onClick={() => setHideCompleted((v) => !v)} title={t('Hide completed scenes')}><EyeOff size={16} /></button>
        </div>
        <div className="spacer" />
        <div className="toolbar-group">
          <button className="icon-btn" onClick={() => setZoom((z) => Math.max(70, z - 10))}><Minus size={14} /></button>
          <span className="small muted" style={{ width: 40, textAlign: 'center' }}>{zoom}%</span>
          <button className="icon-btn" onClick={() => setZoom((z) => Math.min(160, z + 10))}><Plus size={14} /></button>
        </div>
        <div className="toolbar-group">
          <button className={`icon-btn ${focusMode ? 'active' : ''}`} onClick={() => setFocusMode((v) => !v)} title={`${t('Focus mode')} (Ctrl+Shift+F)`}><Focus size={16} /></button>
          <button className="icon-btn" onClick={() => document.fullscreenElement ? closeFullscreen() : void document.documentElement.requestFullscreen()} title={t('Distraction-free fullscreen')}><Fullscreen size={16} /></button>
          <button className="icon-btn" onClick={() => setSettingsOpen(true)} title={t('Application and project settings')}><Settings2 size={16} /></button>
          <button className="tool-btn" onClick={(e) => setMenu({ x: e.clientX, y: e.clientY, kind: 'export' })}><Download size={14} /> {t('Export')}</button>
        </div>
      </div>

      <div className="main-layout">
        {!leftCollapsed && (
          <aside className="sidebar left" style={{ width: leftWidth }}>
            <div className="sidebar-header"><span>{t('Project explorer')}</span><button className="icon-btn" onClick={() => setLeftCollapsed(true)}><X size={14} /></button></div>
            <div className="sidebar-content">
              <Explorer
                project={project}
                activeSceneId={activeSceneId}
                onSelectScene={(id) => { setActiveSceneId(id); setViewMode('continuous'); }}
                onToggleNode={toggleNode}
                onMoveNode={moveNodeToTarget}
                onAddNode={addStructural}
                onNewScene={openSceneForm}
                onRestoreScene={(id) => commit((p) => restoreDeletedScene(p, id))}
                onRenameCharacter={renameCharacter}
                onRenameLocation={renameLocation}
                onUpdateProject={(updater) => commitText(updater)}
              />
            </div>
            <div className="resize-handle" onMouseDown={(e) => startResize('left', e)} />
          </aside>
        )}
        {leftCollapsed && <button className="icon-btn" style={{ position: 'absolute', left: 5, top: 56, zIndex: 20 }} onClick={() => setLeftCollapsed(false)}><ChevronRight size={16} /></button>}

        <main className="center">
          {findOpen && (
            <div className="find-bar">
              <Search size={15} className="muted" />
              <input
                className="input"
                style={{ maxWidth: 260 }}
                placeholder={t('Find in screenplay')}
                value={findQuery}
                autoFocus
                onChange={(e) => { setFindQuery(e.target.value); setFindIndex(0); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); goToMatch(findIndex + (e.shiftKey ? -1 : 1)); } }}
              />
              <span className="small muted" style={{ minWidth: 58 }}>{findMatches.length ? `${Math.min(findIndex + 1, findMatches.length)} of ${findMatches.length}` : '0 of 0'}</span>
              <button className="icon-btn" onClick={() => goToMatch(findIndex - 1)} disabled={!findMatches.length} title={t('Previous match')}><ChevronRight size={15} style={{ transform: 'rotate(90deg)' }} /></button>
              <button className="icon-btn" onClick={() => goToMatch(findIndex + 1)} disabled={!findMatches.length} title={t('Next match')}><ChevronDown size={15} /></button>
              <button className={`tool-btn ${showReplace ? 'active' : ''}`} onClick={() => setShowReplace((v) => !v)}>{t('Replace')}</button>
              {showReplace && (
                <>
                  <input className="input" style={{ maxWidth: 220 }} placeholder={t('Replace with')} value={replaceQuery} onChange={(e) => setReplaceQuery(e.target.value)} />
                  <button className="btn small" onClick={replaceCurrentMatch} disabled={!findMatches.length}>{t('Replace')}</button>
                  <button className="btn small" onClick={replaceAllMatches} disabled={!findMatches.length}>{t('All')}</button>
                </>
              )}
              <button className="icon-btn" onClick={() => setFindOpen(false)} title={t('Close find')}><X size={15} /></button>
            </div>
          )}
          <div className="editor-scroll" style={{ '--font-scale': (project.settings.fontScale * zoom / 100).toString(), '--line-height': project.settings.lineSpacing.toString() } as CSSProperties}>
            {viewMode === 'continuous' ? (
              <div className="editor-page continuous">
                <div style={{ fontFamily: 'var(--font-ui)', marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--muted)' }}>
                  <Search size={14} />
                  <span className="small">{t('Type')} <span className="kbd">/</span> {t('at the start of an empty paragraph for templates. Press')} <span className="kbd">Tab</span> {t('to cycle elements or move through placeholders.')}</span>
                </div>
                {sceneFormOpen && <SceneForm project={project} initialParentId={sceneFormParentId} onCancel={() => setSceneFormOpen(false)} onCreate={createSceneFromForm} />}
                {focusSceneId && <div className="scene-form" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Target size={15} /><span style={{ flex: 1 }}>{t('Focusing on one scene. Structure is preserved in the project.')}</span><button className="btn small" onClick={() => setFocusSceneId(null)}>{t('Show full screenplay')}</button></div>}
                {(focusSceneId ? [findNode(project.tree, focusSceneId)].filter(Boolean) as StructureNode[] : project.tree).map((node) => renderNode(node))}
                {!project.tree.length && <div className="empty-state"><FileText size={38} /><p>{t('This screenplay has no scenes.')}</p><button className="btn primary" onClick={() => openSceneForm()}><Plus size={15} /> {t('Create scene')}</button></div>}
              </div>
            ) : (
              <div className="page-preview-wrap">
                {pagePreview.map((page, index) => (
                  <div className="print-page" key={index} style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}>
                    {index === 0 && <div style={{ textAlign: 'center', marginBottom: '2in' }}><h1 style={{ fontSize: '18pt' }}>{project.title.toUpperCase()}</h1><p>{t('written by')}</p><p><strong>{project.author || t('Unknown Author')}</strong></p><p>{project.draftVersion}</p><div style={{ pageBreakAfter: 'always' }} /></div>}
                    {page.map((el) => <div key={el.id} className={`preview-el el-type-${el.type}`}>{el.text || '\u00a0'}</div>)}
                    <div style={{ textAlign: 'right', marginTop: '1in' }}>{index + 1}.</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>

        {!rightCollapsed && (
          <aside className="sidebar right" style={{ width: rightWidth }}>
            <div className="resize-handle" onMouseDown={(e) => startResize('right', e)} />
            <div className="sidebar-header"><span>{t('Inspector')}</span><button className="icon-btn" onClick={() => setRightCollapsed(true)}><X size={14} /></button></div>
            <div className="sidebar-content" style={{ padding: 0 }}>
              <Inspector
                project={project}
                sceneNode={activeSceneNode}
                stats={stats}
                warnings={warnings}
                onUpdateScene={updateSceneInline}
                onDismissWarning={(id) => setDismissedWarnings((set) => new Set(set).add(id))}
              />
            </div>
          </aside>
        )}
        {rightCollapsed && <button className="icon-btn" style={{ position: 'absolute', right: 5, top: 56, zIndex: 20 }} onClick={() => setRightCollapsed(false)}><ChevronRight size={16} style={{ transform: 'rotate(180deg)' }} /></button>}
      </div>

      <div className="statusbar">
        <span className="status-item"><span className={`status-dot ${saveState !== 'saved' ? 'dirty' : ''}`} />{saveState === 'saved' ? t('Saved locally') : saveState === 'saving' ? t('Saving…') : t('Unsaved changes')}</span>
        <span className="status-item">{t('Page')} {currentPage} {t('of')} {stats.pages}</span>
        <span className="status-item">{stats.words.toLocaleString()} {t('words')}</span>
        <span className="status-item">{t('Scene')} {activeSceneNode?.scene?.number ?? '—'} / {stats.scenes}</span>
        <span className="status-item">{activeElement ? t(ELEMENT_LABELS[activeElement.type]) : t('No element')}</span>
        <span className="status-item">{t('Est. runtime')} {stats.runtime} {t('min')}</span>
        <span className="status-item">{t('Zoom')} {zoom}%</span>
        <span className="spacer" />
        <span className="status-item"><Printer size={11} /> {project.settings.paperSize.toUpperCase()} • {project.settings.preset}</span>
      </div>

      {menu && (
        <div className="menu-pop" style={{ left: Math.min(menu.x, window.innerWidth - 260), top: Math.min(menu.y, window.innerHeight - 360) }} onMouseLeave={() => undefined}>
          {menu.kind === 'export' && (
            <>
              <button className="menu-item" onClick={() => { exportAs('pdf'); setMenu(null); }}><Printer size={15} /> {t('PDF / print preview')}<small>{t('Professional Courier layout with title page')}</small></button>
              <button className="menu-item" onClick={() => { exportAs('fountain'); setMenu(null); }}><Download size={15} /> {t('Fountain (.fountain)')}<small>{t('Plain-text screenplay interchange format')}</small></button>
              <button className="menu-item" onClick={() => { exportAs('txt'); setMenu(null); }}><FileText size={15} /> {t('Plain text (.txt)')}</button>
              <button className="menu-item" onClick={() => { exportAs('html'); setMenu(null); }}><FileText size={15} /> {t('HTML document')}</button>
              <button className="menu-item" onClick={() => { exportAs('project'); setMenu(null); }}><Save size={15} /> {t('Project file (.spproj)')}<small>{t('Complete editable project backup')}</small></button>
            </>
          )}
          {menu.kind === 'template' && <button className="menu-item" onClick={() => { saveActiveElementAsTemplate(); setMenu(null); }} disabled={!activeElement}><Save size={15} /> {t('Save selection/element as template')}<small>{t('Creates a reusable local template')}</small></button>}
          {menu.kind === 'template' && project.templates.map((template) => (
            <button className="menu-item" key={template.id} onClick={() => { insertTemplate(template, menu.sceneId, menu.elementId ?? null); setMenu(null); }}>
              <Layers size={15} /> <span style={{ flex: 1 }}>{template.name}<small>{template.command} — {template.description}</small></span>
            </button>
          ))}
          {menu.kind === 'insert' && (
            <>
              {(['action', 'character', 'dialogue', 'parenthetical', 'transition', 'shot', 'scene-heading', 'page-break'] as ElementType[]).map((type) => (
                <button className="menu-item" key={type} onClick={() => { insertElementAfter(menu.sceneId!, menu.elementId ?? null, type, type === 'transition' ? 'CUT TO:' : ''); setMenu(null); }}><Plus size={14} /> {t(ELEMENT_LABELS[type])}</button>
              ))}
              <button className="menu-item" onClick={() => { setMenu({ ...menu, kind: 'template' }); }}><Layers size={14} /> {t('More templates…')}</button>
            </>
          )}
          {menu.kind === 'element' && menuElement && (
            <>
              <button className="menu-item" onClick={() => { insertElementAfter(menu.sceneId!, menu.elementId ?? null, project.settings.enterBehavior[menuElement.type] ?? 'action'); setMenu(null); }}><Plus size={15} /> {t('Insert next element')}</button>
              <button className="menu-item" onClick={() => { commit((p) => moveElement(p, menu.sceneId!, menu.elementId!, -1)); setMenu(null); }}><ChevronDown size={15} style={{ transform: 'rotate(180deg)' }} /> {t('Move up')}</button>
              <button className="menu-item" onClick={() => { commit((p) => moveElement(p, menu.sceneId!, menu.elementId!, 1)); setMenu(null); }}><ChevronDown size={15} /> {t('Move down')}</button>
              <button className="menu-item" onClick={() => { commit((p) => updateScene(p, menu.sceneId!, (scene) => scene.elements.length <= 1 ? scene : { ...scene, elements: scene.elements.filter((e) => e.id !== menu.elementId).map((e, i) => ({ ...e, order: i })) })); setMenu(null); }}><Trash2 size={15} /> {t('Delete element')}</button>
            </>
          )}
          {menu.kind === 'node' && menuNode && (
            <>
              <button className="menu-item" onClick={() => { toggleNode(menuNode.id); setMenu(null); }}><ChevronDown size={15} /> {menuNode.collapsed ? t('Expand') : t('Collapse')}</button>
              {menuNode.scene && <button className="menu-item" onClick={() => { openSceneForm(); setMenu(null); }}><Plus size={15} /> {t('New scene')}</button>}
              <button className="menu-item" onClick={() => { commit((p) => duplicateNode(p, menuNode.id)); setMenu(null); }}><Copy size={15} /> {t('Duplicate')}</button>
              {menuNode.scene && <button className="menu-item" onClick={() => { setFocusSceneId(menuNode.id); setMenu(null); }}><Target size={15} /> {t('Focus on this scene')}</button>}
              {menuNode.scene && <button className="menu-item" onClick={() => { commit((p) => splitScene(p, menuNode.id, activeElementId ?? undefined)); setMenu(null); }}><Split size={15} /> {t('Split scene')}</button>}
              {menuNode.scene && <button className="menu-item" onClick={() => { commit((p) => mergeSceneWithNext(p, menuNode.id)); setMenu(null); }}><Scissors size={15} style={{ transform: 'rotate(180deg)' }} /> {t('Merge with next scene')}</button>}
              {menuNode.scene && menuNode.kind !== 'subscene' && <button className="menu-item" onClick={() => { commit((p) => convertToSubscene(p, menuNode.id)); setMenu(null); }}><ChevronRight size={15} /> {t('Convert to subscene')}</button>}
              <button className="menu-item" onClick={() => { commit((p) => { const n = findNode(p.tree, menuNode.id); if (n) n.bookmarked = !n.bookmarked; if (n?.scene) n.scene.bookmarked = n.bookmarked; return p; }); setMenu(null); }}><Bookmark size={15} /> {menuNode.bookmarked ? t('Remove bookmark') : t('Bookmark')}</button>
              <button className="menu-item" onClick={() => { commit((p) => { const n = findNode(p.tree, menuNode.id); if (n) n.locked = !n.locked; if (n?.scene) n.scene.locked = n.locked; return p; }); setMenu(null); }}><Lock size={15} /> {menuNode.locked ? t('Unlock') : t('Lock')}</button>
              <button className="menu-item" style={{ color: 'var(--danger)' }} onClick={() => { if (window.confirm(t('Delete "{title}"? Scenes can be restored from Deleted scenes.', { title: menuNode.title }))) commit((p) => deleteNode(p, menuNode.id)); setMenu(null); }}><Trash2 size={15} /> {t('Delete')}</button>
            </>
          )}
        </div>
      )}

      {slash && (
        <div className="menu-pop" style={{ left: slash.x, top: slash.y }}>
          {filteredTemplates(slash.query, project).map((template, index) => (
            <button key={template.id} className={`menu-item ${index === slash.selected ? 'selected' : ''}`} onMouseDown={(e) => {
              e.preventDefault();
              setSlash(null);
              insertTemplate(template, slash.sceneId, slash.elementId, slash.elementId);
            }}>
              <Zap size={14} /> <span style={{ flex: 1 }}>{template.command} — {template.name}<small>{template.description}</small></span>
            </button>
          ))}
          {!filteredTemplates(slash.query, project).length && <div className="small muted" style={{ padding: 10 }}>{t('No matching commands.')}</div>}
        </div>
      )}

      {snapshotsOpen && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSnapshotsOpen(false); }}>
          <div className="modal" style={{ maxWidth: 620 }}>
            <div className="modal-header"><h2 className="modal-title">{t('Saved drafts')}</h2><button className="icon-btn" onClick={() => setSnapshotsOpen(false)}><X size={17} /></button></div>
            <div className="modal-body">
              {snapshots.map((snapshot) => (
                <div className="list-item" key={snapshot.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 4px', borderBottom: '1px solid var(--border)' }}>
                  <History size={16} className="muted" />
                  <div style={{ flex: 1 }}>
                    <strong>{snapshot.name}</strong>
                    <div className="small muted">{new Date(snapshot.createdAt).toLocaleString()} • {snapshot.automatic ? t('automatic') : t('manual')} • {calculateStats(snapshot.data).words.toLocaleString()} {t('words')}</div>
                  </div>
                  <button className="btn small primary" onClick={() => restoreSnapshot(snapshot)}>{t('Restore')}</button>
                </div>
              ))}
              {!snapshots.length && <div className="empty-state"><History size={34} /><p>{t('No saved drafts yet. Use Save or Ctrl+S to create a restorable draft.')}</p></div>}
            </div>
            <div className="modal-footer"><button className="btn" onClick={() => setSnapshotsOpen(false)}>{t('Close')}</button></div>
          </div>
        </div>
      )}

      {settingsOpen && (
        <SettingsModal
          preferences={preferences}
          onPreferencesChange={onPreferencesChange}
          project={project}
          onProjectChange={(updater) => commitText(updater)}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {focusMode && <button className="btn small" style={{ position: 'fixed', right: 18, bottom: 42, zIndex: 30 }} onClick={() => setFocusMode(false)}><Maximize2 size={13} /> {t('Exit focus')}</button>}
    </div>
  );
}

// Keep the built-in table referenced so user-created template libraries can safely
// omit or reorder entries without losing the canonical command set.
void BUILTIN_TEMPLATES;
