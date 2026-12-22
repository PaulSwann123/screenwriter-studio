import type {
  CharacterProfile,
  ElementType,
  LocationProfile,
  Project,
  ProjectType,
  SceneData,
  SceneStatus,
  ScreenplayElement,
  Stats,
  StructuralKind,
  StructureNode,
  TemplateDefinition,
  ValidationWarning,
} from '../types';

export const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export const now = () => Date.now();

export const ELEMENT_LABELS: Record<ElementType, string> = {
  title: 'Title', subtitle: 'Subtitle', act: 'Act', chapter: 'Chapter', sequence: 'Sequence', section: 'Section', synopsis: 'Synopsis',
  'opening-credits': 'Opening Credits', 'closing-credits': 'Closing Credits', 'scene-heading': 'Scene Heading', action: 'Action',
  character: 'Character', dialogue: 'Dialogue', parenthetical: 'Parenthetical', transition: 'Transition', shot: 'Shot', general: 'General Text',
  'dual-dialogue': 'Dual Dialogue', 'scene-description': 'Scene Description', 'voice-over': 'Voice-Over', 'off-screen': 'Off-Screen Dialogue',
  'off-camera': 'Off-Camera Dialogue', narration: 'Narration', flashback: 'Flashback', flashforward: 'Flashforward', 'dream-sequence': 'Dream Sequence',
  montage: 'Montage', 'series-of-shots': 'Series of Shots', intercut: 'Intercut', 'time-jump': 'Time Jump', 'slow-motion': 'Slow Motion',
  'freeze-frame': 'Freeze Frame', 'on-screen-text': 'On-Screen Text', 'title-card': 'Title Card', subtitles: 'Subtitles',
  'foreign-language': 'Foreign Language Dialogue', 'sound-effect': 'Sound Effect', 'music-cue': 'Music Cue', 'camera-direction': 'Camera Direction',
  'visual-effects': 'Visual Effects', 'special-effects': 'Special Effects', 'production-note': 'Production Note', 'directors-note': "Director's Note",
  'writers-note': "Writer's Note", 'continuity-note': 'Continuity Note', 'page-break': 'Page Break',
};

export const TAB_CYCLE: ElementType[] = ['scene-heading', 'action', 'character', 'dialogue', 'parenthetical', 'transition', 'shot', 'general'];

export const DEFAULT_ENTER_BEHAVIOR: Record<string, ElementType> = {
  'scene-heading': 'action', action: 'action', character: 'dialogue', parenthetical: 'dialogue', dialogue: 'action',
  transition: 'scene-heading', act: 'scene-heading', chapter: 'scene-heading', sequence: 'scene-heading', shot: 'action', general: 'action',
};

export const INT_EXT_OPTIONS = ['INT.', 'EXT.', 'INT./EXT.', 'EXT./INT.'] as const;
export const TIME_OPTIONS = ['DAY', 'NIGHT', 'MORNING', 'AFTERNOON', 'EVENING', 'DAWN', 'DUSK', 'LATER', 'CONTINUOUS', 'MOMENTS LATER', 'SAME TIME'];
export const SCENE_COLORS = ['#3b82f6', '#8b5cf6', '#14b8a6', '#f59e0b', '#ef4444', '#ec4899', '#22c55e', '#64748b'];

export function createElement(type: ElementType, parentId: string, text = '', order = 0): ScreenplayElement {
  const t = now();
  return { id: uid(), type, parentId, order, text, formatting: {}, metadata: {}, createdAt: t, updatedAt: t, revision: 1 };
}

export function sceneHeading(scene: Pick<SceneData, 'intExt' | 'location' | 'timeOfDay'>): string {
  const location = scene.location.trim().toUpperCase() || '[LOCATION]';
  const time = scene.timeOfDay.trim().toUpperCase() || '[TIME]';
  return `${scene.intExt} ${location} - ${time}`;
}

export interface SceneOptions {
  title?: string;
  intExt?: SceneData['intExt'];
  location?: string;
  timeOfDay?: string;
  summary?: string;
  color?: string;
  status?: SceneStatus;
  estimatedDuration?: number;
  characters?: string[];
  manualCharacters?: string[];
  notes?: string;
  bookmarked?: boolean;
  locked?: boolean;
  durationManuallySet?: boolean;
  number?: number;
  kind?: 'scene' | 'subscene';
}

export function createScene(options: SceneOptions = {}): SceneData {
  const id = uid();
  const t = now();
  const scene: SceneData = {
    id,
    number: options.number ?? 1,
    title: options.title ?? '',
    intExt: options.intExt ?? 'INT.',
    location: options.location ?? '',
    timeOfDay: options.timeOfDay ?? 'DAY',
    summary: options.summary ?? '',
    color: options.color ?? SCENE_COLORS[0],
    status: options.status ?? 'outline',
    estimatedDuration: options.estimatedDuration ?? 1,
    durationManuallySet: options.durationManuallySet ?? (options.estimatedDuration !== undefined && options.estimatedDuration !== 1),
    characters: [...(options.characters ?? [])],
    manualCharacters: [...(options.manualCharacters ?? options.characters ?? [])],
    notes: options.notes ?? '',
    bookmarked: options.bookmarked ?? false,
    locked: options.locked ?? false,
    elements: [],
    createdAt: t,
    updatedAt: t,
  };
  const heading = createElement('scene-heading', id, sceneHeading(scene), 0);
  const action = createElement('action', id, '[Describe what is happening in the scene.]', 1);
  scene.elements = [heading, action];
  return scene;
}

export function createNode(kind: StructuralKind, title = '', scene?: SceneData): StructureNode {
  const t = now();
  return {
    id: scene?.id ?? uid(), kind, number: scene?.number ?? 1, title: title || defaultNodeTitle(kind), subtitle: '', description: '',
    color: kind === 'act' ? '#8b5cf6' : kind === 'chapter' ? '#6366f1' : kind === 'sequence' ? '#14b8a6' : scene?.color ?? '#3b82f6',
    collapsed: false, locked: false, bookmarked: false, status: scene?.status ?? 'outline', notes: '', order: 0,
    children: [], scene, createdAt: t, updatedAt: t,
  };
}

export function defaultNodeTitle(kind: StructuralKind): string {
  if (kind === 'act') return 'New Act';
  if (kind === 'chapter') return 'New Chapter';
  if (kind === 'sequence') return 'New Sequence';
  if (kind === 'section') return 'New Section';
  return 'New Scene';
}

export function createSceneNode(options: SceneOptions = {}): StructureNode {
  const scene = createScene(options);
  const title = options.title || scene.location || 'Untitled Scene';
  const node = createNode(options.kind ?? 'scene', title, scene);
  node.id = scene.id;
  return node;
}

export const BUILTIN_TEMPLATES: TemplateDefinition[] = [
  { id: 'tpl-act', name: 'New Act', command: '/act', description: 'Act heading with title and summary', structuralKind: 'act', builtIn: true, body: 'ACT [NUMBER]\n[TITLE]\n[Optional act summary]' },
  { id: 'tpl-chapter', name: 'New Chapter', command: '/chapter', description: 'Chapter heading with subtitle', structuralKind: 'chapter', builtIn: true, body: 'CHAPTER [NUMBER]\n[CHAPTER TITLE]\n[Optional subtitle]' },
  { id: 'tpl-sequence', name: 'New Sequence', command: '/sequence', description: 'Sequence container', structuralKind: 'sequence', builtIn: true, body: 'SEQUENCE [NUMBER]\n[SEQUENCE TITLE]\n[Optional description]' },
  { id: 'tpl-scene', name: 'New Scene', command: '/scene', description: 'Professional scene container', structuralKind: 'scene', builtIn: true, body: '[INT./EXT.] [LOCATION] - [TIME]\n\n[Action description]' },
  { id: 'tpl-subscene', name: 'New Subscene', command: '/subscene', description: 'Nested scene beat', structuralKind: 'subscene', builtIn: true, body: '[INT./EXT.] [LOCATION] - [TIME]\n\n[Action description]' },
  { id: 'tpl-subtitle', name: 'Subtitle', command: '/subtitle', description: 'Subtitle or secondary title line', elementType: 'subtitle', builtIn: true, body: '[Subtitle]' },
  { id: 'tpl-action', name: 'Action', command: '/action', description: 'Action paragraph', elementType: 'action', builtIn: true, body: '[Describe the action.]' },
  { id: 'tpl-character', name: 'Character + Dialogue', command: '/character', description: 'Character cue followed by dialogue', elementType: 'character', builtIn: true, body: '[CHARACTER]\n[Dialogue]' },
  { id: 'tpl-dialogue', name: 'Dialogue', command: '/dialogue', description: 'Dialogue paragraph', elementType: 'dialogue', builtIn: true, body: '[Dialogue]' },
  { id: 'tpl-parenthetical', name: 'Parenthetical', command: '/parenthetical', description: 'Actor direction', elementType: 'parenthetical', builtIn: true, body: '([direction])' },
  { id: 'tpl-transition', name: 'Transition', command: '/transition', description: 'Scene transition', elementType: 'transition', builtIn: true, body: 'CUT TO:' },
  { id: 'tpl-shot', name: 'Shot', command: '/shot', description: 'Camera shot', elementType: 'shot', builtIn: true, body: '[SHOT DESCRIPTION]' },
  { id: 'tpl-flashback', name: 'Flashback', command: '/flashback', description: 'Flashback sequence', elementType: 'flashback', builtIn: true, body: 'BEGIN FLASHBACK\n\n[SCENE HEADING]\n\n[Action and dialogue]\n\nEND FLASHBACK' },
  { id: 'tpl-montage', name: 'Montage', command: '/montage', description: 'Montage sequence', elementType: 'montage', builtIn: true, body: 'BEGIN MONTAGE\n\nA) [First visual event]\nB) [Second visual event]\nC) [Third visual event]\n\nEND MONTAGE' },
  { id: 'tpl-intercut', name: 'Intercut', command: '/intercut', description: 'Intercut telephone or parallel action', elementType: 'intercut', builtIn: true, body: 'INTERCUT BETWEEN [LOCATION A] AND [LOCATION B]\n\n[CHARACTER A]\n[Dialogue]\n\n[CHARACTER B]\n[Dialogue]\n\nEND INTERCUT' },
  { id: 'tpl-voiceover', name: 'Voice-Over', command: '/voiceover', description: 'Character voice-over', elementType: 'voice-over', builtIn: true, body: '[CHARACTER] (V.O.)\n[Voice-over dialogue]' },
  { id: 'tpl-sound', name: 'Sound Effect', command: '/sound', description: 'Sound effect cue', elementType: 'sound-effect', builtIn: true, body: 'SOUND: [SOUND EFFECT]' },
  { id: 'tpl-music', name: 'Music Cue', command: '/music', description: 'Music cue', elementType: 'music-cue', builtIn: true, body: 'MUSIC: [MUSIC CUE]' },
  { id: 'tpl-note', name: "Writer's Note", command: '/note', description: 'Private production note', elementType: 'writers-note', builtIn: true, body: 'NOTE: [Private note — not exported]' },
  { id: 'tpl-titlecard', name: 'Title Card', command: '/titlecard', description: 'On-screen title card', elementType: 'title-card', builtIn: true, body: 'SUPER: "[ON-SCREEN TEXT]"' },
  { id: 'tpl-credits', name: 'Credits', command: '/credits', description: 'Opening or closing credits', elementType: 'opening-credits', builtIn: true, body: 'OPENING CREDITS\n\n[Credit text]\n\nEND OPENING CREDITS' },
  { id: 'tpl-pagebreak', name: 'Page Break', command: '/pagebreak', description: 'Force a page break', elementType: 'page-break', builtIn: true, body: '' },
  { id: 'tpl-dream', name: 'Dream Sequence', command: '/dream', description: 'Dream sequence', elementType: 'dream-sequence', builtIn: true, body: 'BEGIN DREAM SEQUENCE\n\n[Scene content]\n\nEND DREAM SEQUENCE' },
  { id: 'tpl-phone', name: 'Phone Call', command: '/phone', description: 'Phone call with voice-over', elementType: 'intercut', builtIn: true, body: 'INT. [LOCATION] - [TIME]\n\n[CHARACTER A]\n[Dialogue]\n\n[CHARACTER B] (V.O.)\n[Dialogue]' },
];

export function defaultProject(type: ProjectType = 'feature-film', title = 'Untitled Screenplay', author = ''): Project {
  const t = now();
  const act = createNode('act', 'Act One');
  const scene = createSceneNode({ title: 'Opening Scene', location: 'LOCATION', timeOfDay: 'DAY', summary: 'The opening scene.' });
  act.children.push(scene);
  act.order = 0;
  const project: Project = {
    id: uid(), title, subtitle: '', type, genre: '', author, coverColor: '#2563eb', draftVersion: 'First Draft', createdAt: t, updatedAt: t, lastOpenedAt: t,
    pinned: false, archived: false, tree: type === 'blank-screenplay' ? [scene] : [act], deletedScenes: [], characters: [], locations: [], researchNotes: '',
    templates: [...BUILTIN_TEMPLATES], customElements: [],
    settings: {
      paperSize: 'letter', preset: type === 'stage-play' ? 'stage-play' : type.startsWith('television') ? 'television' : 'spec', sceneNumbering: true,
      syntaxHighlighting: true, typewriterScrolling: false, fontScale: 1, lineSpacing: 1.15, enterBehavior: { ...DEFAULT_ENTER_BEHAVIOR },
      includeStructuralHeadingsInExport: false,
    },
    hierarchyEnabled: { act: true, chapter: false, sequence: false, subscene: true }, writingGoalWords: 1000,
  };
  renumber(project);
  syncDerivedData(project);
  return project;
}

export function walkNodes(tree: StructureNode[], visit: (node: StructureNode, parents: StructureNode[]) => void, parents: StructureNode[] = []): void {
  for (const node of tree) {
    visit(node, parents);
    walkNodes(node.children, visit, [...parents, node]);
  }
}

export function flattenNodes(tree: StructureNode[]): Array<{ node: StructureNode; parents: StructureNode[] }> {
  const out: Array<{ node: StructureNode; parents: StructureNode[] }> = [];
  walkNodes(tree, (node, parents) => out.push({ node, parents }));
  return out;
}

export function scenesInOrder(tree: StructureNode[]): StructureNode[] {
  return flattenNodes(tree).filter((x) => x.node.scene).map((x) => x.node);
}

export function structuralInOrder(tree: StructureNode[]): StructureNode[] {
  return flattenNodes(tree).filter((x) => !x.node.scene).map((x) => x.node);
}

export function findNode(tree: StructureNode[], id: string): StructureNode | null {
  for (const node of tree) {
    if (node.id === id) return node;
    const child = findNode(node.children, id);
    if (child) return child;
  }
  return null;
}

export function findNodeInfo(tree: StructureNode[], id: string, parents: StructureNode[] = []): { node: StructureNode; parents: StructureNode[]; siblings: StructureNode[]; index: number } | null {
  for (let i = 0; i < tree.length; i++) {
    const node = tree[i];
    if (node.id === id) return { node, parents, siblings: tree, index: i };
    const found = findNodeInfo(node.children, id, [...parents, node]);
    if (found) return found;
  }
  return null;
}

export function cloneTree(tree: StructureNode[]): StructureNode[] {
  return JSON.parse(JSON.stringify(tree)) as StructureNode[];
}

export function updateNode(tree: StructureNode[], id: string, updater: (node: StructureNode) => StructureNode): StructureNode[] {
  return tree.map((node) => {
    if (node.id === id) return updater({ ...node, children: [...node.children], scene: node.scene ? { ...node.scene, elements: [...node.scene.elements] } : undefined });
    return { ...node, children: updateNode(node.children, id, updater) };
  });
}

export function updateScene(project: Project, sceneId: string, updater: (scene: SceneData) => SceneData): Project {
  return {
    ...project,
    tree: updateNode(project.tree, sceneId, (node) => {
      if (!node.scene) return node;
      const scene = updater(node.scene);
      return {
        ...node,
        title: scene.title || node.title,
        color: scene.color,
        status: scene.status,
        bookmarked: scene.bookmarked,
        locked: scene.locked,
        scene,
        updatedAt: now(),
      };
    }),
    updatedAt: now(),
  };
}

export function removeNode(tree: StructureNode[], id: string): { tree: StructureNode[]; removed: StructureNode | null } {
  let removed: StructureNode | null = null;
  const recur = (nodes: StructureNode[]): StructureNode[] => {
    const out: StructureNode[] = [];
    for (const node of nodes) {
      if (node.id === id) {
        removed = node;
        continue;
      }
      out.push({ ...node, children: recur(node.children) });
    }
    return out;
  };
  return { tree: recur(tree), removed };
}

export function insertNode(tree: StructureNode[], node: StructureNode, parentId: string | null, index?: number): StructureNode[] {
  if (!parentId) {
    const copy = [...tree];
    copy.splice(index ?? copy.length, 0, node);
    return copy.map((n, i) => ({ ...n, order: i }));
  }
  return tree.map((n) => {
    if (n.id === parentId) {
      const children = [...n.children];
      children.splice(index ?? children.length, 0, node);
      return { ...n, children: children.map((c, i) => ({ ...c, order: i })), collapsed: false };
    }
    return { ...n, children: insertNode(n.children, node, parentId, index) };
  });
}

export function moveNode(tree: StructureNode[], nodeId: string, targetParentId: string | null, targetIndex?: number): StructureNode[] {
  if (nodeId === targetParentId) return tree;
  const sourceInfo = findNodeInfo(tree, nodeId);
  const source = sourceInfo?.node ?? null;
  if (!sourceInfo || !source || subtreeHasLock(source)) return tree;
  // Never allow a container to be moved into itself or one of its descendants;
  // doing so would orphan the whole subtree after removal.
  if (targetParentId && flattenNodes([source]).some((x) => x.node.id === targetParentId)) return tree;
  const targetInfo = targetParentId ? findNodeInfo(tree, targetParentId) : null;
  if (targetParentId && (!targetInfo || [...targetInfo.parents, targetInfo.node].some(nodeHasLock))) return tree;
  const sourceParentId = sourceInfo.parents.at(-1)?.id ?? null;
  const adjustedIndex = targetIndex !== undefined && sourceParentId === targetParentId && sourceInfo.index < targetIndex
    ? targetIndex - 1
    : targetIndex;
  const { tree: without, removed } = removeNode(tree, nodeId);
  if (!removed) return tree;
  return insertNode(without, removed, targetParentId, adjustedIndex);
}

export function addNode(project: Project, node: StructureNode, parentId: string | null = null): Project {
  const next = { ...project, tree: insertNode(project.tree, node, parentId), updatedAt: now() };
  renumber(next);
  syncDerivedData(next);
  return next;
}

function nodeHasLock(node: StructureNode): boolean {
  return node.locked || node.scene?.locked === true;
}

function subtreeHasLock(node: StructureNode): boolean {
  return nodeHasLock(node) || node.children.some(subtreeHasLock);
}

export function deleteNode(project: Project, nodeId: string): Project {
  const info = findNodeInfo(project.tree, nodeId);
  if (!info || subtreeHasLock(info.node)) return project;
  const { tree, removed } = removeNode(project.tree, nodeId);
  if (!removed) return project;
  const next = { ...project, tree, deletedScenes: [...project.deletedScenes, removed], updatedAt: now() };
  renumber(next);
  syncDerivedData(next);
  return next;
}

export function restoreDeletedScene(project: Project, sceneId: string): Project {
  const node = project.deletedScenes.find((x) => x.id === sceneId);
  if (!node) return project;
  const next = { ...project, deletedScenes: project.deletedScenes.filter((x) => x.id !== sceneId), tree: insertNode(project.tree, node, null), updatedAt: now() };
  renumber(next);
  syncDerivedData(next);
  return next;
}

export function duplicateNode(project: Project, nodeId: string): Project {
  const info = findNodeInfo(project.tree, nodeId);
  if (!info) return project;
  const clone = cloneNodeWithNewIds(info.node);
  clone.title = `${clone.title} Copy`;
  const next = { ...project, tree: insertNode(project.tree, clone, info.parents.at(-1)?.id ?? null, info.index + 1), updatedAt: now() };
  renumber(next);
  syncDerivedData(next);
  return next;
}

export function cloneNodeWithNewIds(node: StructureNode): StructureNode {
  const copy = JSON.parse(JSON.stringify(node)) as StructureNode;
  const remap = (n: StructureNode) => {
    n.id = uid();
    n.createdAt = now(); n.updatedAt = now();
    if (n.scene) {
      n.scene.id = n.id;
      n.scene.createdAt = now(); n.scene.updatedAt = now();
      n.scene.elements = n.scene.elements.map((el) => ({ ...el, id: uid(), parentId: n.id, createdAt: now(), updatedAt: now() }));
    }
    n.children.forEach(remap);
  };
  remap(copy);
  return copy;
}

export function splitScene(project: Project, sceneId: string, elementId?: string): Project {
  const info = findNodeInfo(project.tree, sceneId);
  const scene = info?.node.scene;
  if (!info || !scene || nodeHasLock(info.node)) return project;
  const splitIndex = Math.max(1, elementId ? scene.elements.findIndex((e) => e.id === elementId) : Math.ceil(scene.elements.length / 2));
  if (splitIndex <= 0 || splitIndex >= scene.elements.length) return project;
  const secondElements = scene.elements.slice(splitIndex).map((e, i) => ({ ...e, id: uid(), order: i + 1 }));
  const firstElements = scene.elements.slice(0, splitIndex).map((e, i) => ({ ...e, order: i }));
  const secondScene = createScene({ ...scene, title: `${scene.title || scene.location} (continued)`, number: scene.number + 1 });
  secondScene.elements = [createElement('scene-heading', secondScene.id, sceneHeading(secondScene), 0), ...secondElements.map((e) => ({ ...e, parentId: secondScene.id, order: e.order + 1 }))];
  const secondNode = createNode(info.node.kind === 'subscene' ? 'subscene' : 'scene', secondScene.title || secondScene.location || 'Untitled Scene', secondScene);
  secondNode.id = secondScene.id;
  let nextProject = updateScene(project, sceneId, (s) => ({ ...s, elements: firstElements, updatedAt: now() }));
  nextProject = { ...nextProject, tree: insertNode(nextProject.tree, secondNode, info.parents.at(-1)?.id ?? null, info.index + 1), updatedAt: now() };
  renumber(nextProject);
  syncDerivedData(nextProject);
  return nextProject;
}

export function mergeSceneWithNext(project: Project, sceneId: string): Project {
  const scenes = scenesInOrder(project.tree);
  const index = scenes.findIndex((n) => n.id === sceneId);
  if (index < 0 || index >= scenes.length - 1) return project;
  const first = scenes[index];
  const second = scenes[index + 1];
  if (!first.scene || !second.scene || first.children.length || second.children.length || nodeHasLock(first) || subtreeHasLock(second)) return project;
  const mergedElements = [
    ...first.scene.elements,
    ...second.scene.elements.filter((e) => e.type !== 'scene-heading').map((e) => ({ ...e, id: uid(), parentId: first.id })),
  ].map((e, i) => ({ ...e, order: i }));
  let next = updateScene(project, sceneId, (s) => ({
    ...s,
    elements: mergedElements,
    summary: [s.summary, second.scene?.summary].filter(Boolean).join(' '),
    notes: [s.notes, second.scene?.notes].filter(Boolean).join('\n\n'),
    manualCharacters: [...new Set([...(s.manualCharacters ?? []), ...(second.scene?.manualCharacters ?? [])])],
    estimatedDuration: s.estimatedDuration + (second.scene?.estimatedDuration ?? 0),
    durationManuallySet: s.durationManuallySet || second.scene?.durationManuallySet === true,
    updatedAt: now(),
  }));
  next = deleteNode(next, second.id);
  next = { ...next, deletedScenes: next.deletedScenes.filter((node) => node.id !== second.id) };
  renumber(next);
  syncDerivedData(next);
  return next;
}

export function convertToSubscene(project: Project, sceneId: string): Project {
  const info = findNodeInfo(project.tree, sceneId);
  if (!info || !info.node.scene || nodeHasLock(info.node)) return project;
  const scenes = scenesInOrder(project.tree);
  const idx = scenes.findIndex((n) => n.id === sceneId);
  const previous = idx > 0 ? scenes[idx - 1] : null;
  if (!previous || previous.id === sceneId || nodeHasLock(previous)) return project;
  const { tree, removed } = removeNode(project.tree, sceneId);
  if (!removed) return project;
  removed.kind = 'subscene';
  const next = { ...project, tree: insertNode(tree, removed, previous.id), updatedAt: now() };
  renumber(next);
  syncDerivedData(next);
  return next;
}

export function updateElement(project: Project, sceneId: string, elementId: string, patch: Partial<ScreenplayElement>): Project {
  return updateScene(project, sceneId, (scene) => ({
    ...scene,
    updatedAt: now(),
    elements: scene.elements.map((el) => el.id === elementId ? { ...el, ...patch, updatedAt: now(), revision: el.revision + 1 } : el),
  }));
}

export function insertElement(project: Project, sceneId: string, afterElementId: string | null, element: ScreenplayElement): Project {
  return updateScene(project, sceneId, (scene) => {
    const index = afterElementId ? scene.elements.findIndex((e) => e.id === afterElementId) : scene.elements.length - 1;
    const elements = [...scene.elements];
    elements.splice(Math.max(0, index + 1), 0, element);
    return { ...scene, elements: elements.map((e, i) => ({ ...e, order: i })), updatedAt: now() };
  });
}

export function removeElement(project: Project, sceneId: string, elementId: string): Project {
  return updateScene(project, sceneId, (scene) => {
    if (scene.elements.length <= 1) return scene;
    return { ...scene, elements: scene.elements.filter((e) => e.id !== elementId).map((e, i) => ({ ...e, order: i })), updatedAt: now() };
  });
}

export function moveElement(project: Project, sceneId: string, elementId: string, direction: -1 | 1): Project {
  return updateScene(project, sceneId, (scene) => {
    const index = scene.elements.findIndex((e) => e.id === elementId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= scene.elements.length) return scene;
    const elements = [...scene.elements];
    [elements[index], elements[target]] = [elements[target], elements[index]];
    return { ...scene, elements: elements.map((e, i) => ({ ...e, order: i })), updatedAt: now() };
  });
}

export function renumber(project: Project): void {
  let sceneNo = 1;
  const counts: Record<string, number> = { act: 1, chapter: 1, sequence: 1, section: 1 };
  walkNodes(project.tree, (node) => {
    if (node.scene) {
      node.scene.number = sceneNo;
      node.number = sceneNo;
      sceneNo += 1;
    } else {
      node.number = counts[node.kind] ?? 1;
      counts[node.kind] = (counts[node.kind] ?? 1) + 1;
    }
  });
}

export function countWordsText(text: string): number {
  return (text.match(/[\w’'-]+/g) ?? []).length;
}

export function syncDerivedData(project: Project): void {
  const characterMap = new Map<string, CharacterProfile>();
  const locationMap = new Map<string, LocationProfile>();
  walkNodes(project.tree, (node) => {
    const scene = node.scene;
    if (!scene) return;
    const loc = scene.location.trim().toUpperCase();
    if (loc && loc !== '[LOCATION]' && !locationMap.has(loc)) {
      locationMap.set(loc, { id: uid(), name: loc, intExt: scene.intExt, notes: '', createdAt: now() });
    }
    const manualCharacters = [...new Set((scene.manualCharacters ?? scene.characters).map((name) => cleanCharacterName(name)).filter(Boolean))];
    scene.manualCharacters = manualCharacters;
    const present = new Set(manualCharacters);
    for (const cleanManual of manualCharacters) {
      if (!characterMap.has(cleanManual)) {
        characterMap.set(cleanManual, { id: uid(), name: cleanManual, screenplayName: cleanManual, color: '#d99a2b', notes: '', createdAt: now() });
      }
    }
    for (const el of scene.elements) {
      if (el.type === 'character' || el.type === 'voice-over' || el.type === 'off-screen' || el.type === 'off-camera') {
        const clean = cleanCharacterName(el.text);
        if (clean) present.add(clean);
        if (clean && !characterMap.has(clean)) {
          characterMap.set(clean, { id: uid(), name: clean, screenplayName: clean, color: '#d99a2b', notes: '', createdAt: now() });
        }
      }
    }
    scene.characters = [...present];
  });
  for (const existing of project.characters) {
    const key = existing.screenplayName.toUpperCase();
    if (characterMap.has(key)) {
      const auto = characterMap.get(key)!;
      characterMap.set(key, { ...auto, ...existing, screenplayName: key });
    }
  }
  for (const existing of project.locations) {
    const key = existing.name.toUpperCase();
    if (locationMap.has(key)) locationMap.set(key, { ...locationMap.get(key)!, ...existing, name: key });
  }
  project.characters = [...characterMap.values()].sort((a, b) => a.screenplayName.localeCompare(b.screenplayName));
  project.locations = [...locationMap.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function cleanCharacterName(text: string): string {
  const clean = text.replace(/\((V\.O\.|O\.S\.|O\.C\.|CONT'D|FILTERED)\)/gi, '').trim().toUpperCase();
  return /^\[[^\]]+\]$/.test(clean) ? '' : clean;
}

export function allElements(project: Project): ScreenplayElement[] {
  const out: ScreenplayElement[] = [];
  walkNodes(project.tree, (node) => {
    if (node.scene) out.push(...[...node.scene.elements].sort((a, b) => a.order - b.order));
  });
  return out;
}

export function calculateStats(project: Project): Stats {
  const scenes = scenesInOrder(project.tree);
  let words = 0, dialogueWords = 0, actionWords = 0;
  const sceneLengths: Array<{ title: string; words: number }> = [];
  for (const sceneNode of scenes) {
    const sceneWords = sceneNode.scene?.elements.reduce((sum, el) => {
      const count = countWordsText(el.text);
      words += count;
      if (el.type === 'dialogue' || el.type === 'voice-over' || el.type === 'off-screen' || el.type === 'off-camera') dialogueWords += count;
      if (el.type === 'action' || el.type === 'scene-description') actionWords += count;
      return sum + count;
    }, 0) ?? 0;
    sceneLengths.push({ title: sceneNode.scene?.title || sceneNode.scene?.location || `Scene ${sceneNode.number}`, words: sceneWords });
  }
  const pages = Math.max(1, Math.ceil(words / 185));
  const manualScenes = scenes.filter((n) => n.scene?.durationManuallySet);
  const manualRuntime = manualScenes.reduce((sum, n) => sum + (n.scene?.estimatedDuration || 0), 0);
  const runtime = Math.max(1, Math.round(manualScenes.length
    ? manualRuntime + (pages * Math.max(0, scenes.length - manualScenes.length) / Math.max(1, scenes.length))
    : pages));
  const sorted = [...sceneLengths].sort((a, b) => b.words - a.words);
  return {
    words, pages, scenes: scenes.length, acts: structuralInOrder(project.tree).filter((n) => n.kind === 'act').length,
    characters: project.characters.length, locations: project.locations.length, dialogueWords, actionWords,
    dialoguePercentage: words ? Math.round((dialogueWords / words) * 100) : 0,
    actionPercentage: words ? Math.round((actionWords / words) * 100) : 0,
    runtime, averageSceneLength: scenes.length ? Math.round(words / scenes.length) : 0,
    longestScene: sorted[0]?.title ?? '—', shortestScene: sorted.at(-1)?.title ?? '—',
  };
}

export function placeholderTokens(text: string): string[] {
  return [...text.matchAll(/\[([^\]\n]+)\]/g)].map((m) => m[0]);
}

export function validateProject(project: Project): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];
  const numbers = new Map<number, string[]>();
  walkNodes(project.tree, (node) => {
    if (!node.scene) return;
    const list = numbers.get(node.scene.number) ?? [];
    list.push(node.scene.id);
    numbers.set(node.scene.number, list);
    const heading = node.scene.elements.find((e) => e.type === 'scene-heading');
    if (!heading || !/^(INT\.|EXT\.)/.test(heading.text.trim())) {
      warnings.push({ id: uid(), severity: 'error', sceneId: node.id, message: `Scene ${node.scene.number} is missing a valid scene heading.` });
    }
    for (const el of node.scene.elements) {
      const placeholders = placeholderTokens(el.text);
      if (placeholders.length) {
        warnings.push({ id: uid(), severity: 'warning', sceneId: node.id, message: `Scene ${node.scene.number} contains unfinished placeholder ${placeholders[0]}.` });
      }
    }
  });
  for (const [num, ids] of numbers) {
    if (ids.length > 1) warnings.push({ id: uid(), severity: 'error', message: `Duplicate scene number ${num}.`, sceneId: ids[0] });
  }
  return warnings;
}

export function exportFountain(project: Project, includeNotes = false): string {
  const lines: string[] = [];
  lines.push(`Title: ${project.title}`);
  if (project.subtitle) lines.push(`Credit: ${project.subtitle}`);
  if (project.author) lines.push(`Author: ${project.author}`);
  lines.push(`Draft date: ${new Date(project.updatedAt).toLocaleDateString()}`);
  lines.push('');
  walkNodes(project.tree, (node) => {
    if (!node.scene) {
      if (project.settings.includeStructuralHeadingsInExport) {
        lines.push(`${node.kind.toUpperCase()} ${node.number}: ${node.title.toUpperCase()}`, '');
      }
      return;
    }
    const sorted = [...node.scene.elements].sort((a, b) => a.order - b.order);
    for (const el of sorted) {
      if ((el.type.includes('note') || el.type === 'production-note') && !includeNotes) continue;
      if (el.type === 'page-break') { lines.push('===', ''); continue; }
      if (el.type === 'scene-heading') lines.push(`.${el.text.toUpperCase()}${project.settings.sceneNumbering ? ` #${node.scene.number}#` : ''}`);
      else if (el.type === 'character') lines.push(el.text.toUpperCase());
      else if (el.type === 'parenthetical') lines.push(el.text.startsWith('(') ? el.text : `(${el.text})`);
      else if (el.type === 'transition') lines.push(`> ${el.text.toUpperCase()}`);
      else lines.push(el.text);
      lines.push('');
    }
  });
  return lines.join('\n').replace(/\n{4,}/g, '\n\n\n');
}

export function exportPlainText(project: Project): string {
  const lines: string[] = [project.title.toUpperCase(), ''];
  if (project.author) lines.push(`Written by ${project.author}`, '');
  walkNodes(project.tree, (node) => {
    if (!node.scene) {
      if (project.settings.includeStructuralHeadingsInExport) lines.push(`${node.kind.toUpperCase()} ${node.number}: ${node.title.toUpperCase()}`, '');
      return;
    }
    for (const el of [...node.scene.elements].sort((a, b) => a.order - b.order)) {
      if (el.type.includes('note') || el.type === 'production-note') continue;
      if (el.type === 'page-break') { lines.push('--- PAGE BREAK ---', ''); continue; }
      const text = el.type === 'scene-heading'
        ? `${project.settings.sceneNumbering ? `${node.scene.number}. ` : ''}${el.text.toUpperCase()}`
        : el.type === 'character' ? el.text.toUpperCase() : el.text;
      lines.push(text, '');
    }
  });
  return lines.join('\n').replace(/\n{4,}/g, '\n\n\n').trim() + '\n';
}

export function parseFountain(text: string, title = 'Imported Screenplay'): Project {
  const project = defaultProject('blank-screenplay', title);
  project.tree = [];
  let currentScene: StructureNode | null = null;
  let lastElement: ScreenplayElement | null = null;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const addScene = (heading: string) => {
    const match = heading.match(/^(?:\.)?(INT\.?\/EXT\.?|EXT\.?\/INT\.?|INT\.|EXT\.)\s+(.+?)\s+[-–—]\s+(.+)$/i);
    const scene = createScene({
      intExt: (match?.[1]?.toUpperCase().replace(/\/$/, '') as SceneData['intExt']) ?? 'INT.',
      location: match?.[2]?.trim() ?? heading.replace(/^\./, '').trim(),
      timeOfDay: match?.[3]?.trim().toUpperCase() ?? 'DAY',
      title: match?.[2]?.trim() ?? 'Imported Scene',
    });
    currentScene = createNode('scene', scene.title || scene.location, scene);
    currentScene.id = scene.id;
    currentScene.scene = scene;
    currentScene.scene.elements = [createElement('scene-heading', scene.id, heading.replace(/^\./, '').toUpperCase(), 0)];
    project.tree.push(currentScene);
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const trimmed = line.trim();
    if (!trimmed || /^(Title|Credit|Author|Draft date):/i.test(trimmed)) continue;
    if (/^\.?(INT\.?\/EXT\.?|EXT\.?\/INT\.?|INT\.|EXT\.)/i.test(trimmed)) {
      addScene(trimmed);
      lastElement = (currentScene as StructureNode | null)?.scene?.elements[0] ?? null;
      continue;
    }
    if (!currentScene) addScene('INT. IMPORTED LOCATION - DAY');
    const sceneNode = currentScene as StructureNode | null;
    if (!sceneNode?.scene) continue;
    let type: ElementType = 'action';
    const content = trimmed;
    if (trimmed === '===') type = 'page-break';
    else if (trimmed.startsWith('>')) { type = 'transition'; }
    else if (/^[A-Z][A-Z0-9 ._'-]*(\((V\.O\.|O\.S\.|O\.C\.|CONT'D|FILTERED)\))?$/.test(trimmed) && trimmed.length < 45) type = 'character';
    else if (trimmed.startsWith('(') && trimmed.endsWith(')')) type = 'parenthetical';
    else if (lastElement?.type === 'character' || lastElement?.type === 'parenthetical') type = 'dialogue';
    const el = createElement(type, sceneNode.scene.id, content.replace(/^>\s*/, ''), sceneNode.scene.elements.length);
    sceneNode.scene.elements.push(el);
    lastElement = el;
  }
  if (!project.tree.length) project.tree = [createSceneNode({ title: 'Imported Scene' })];
  renumber(project);
  syncDerivedData(project);
  return project;
}

export function renameCharacter(project: Project, oldName: string, newName: string): Project {
  const cleanNew = newName.trim().toUpperCase();
  if (!cleanNew) return project;
  const next = cloneProject(project);
  walkNodes(next.tree, (node) => {
    if (!node.scene) return;
    node.scene.characters = node.scene.characters.map((n) => n === oldName ? cleanNew : n);
    node.scene.manualCharacters = (node.scene.manualCharacters ?? []).map((n) => n === oldName ? cleanNew : n);
    node.scene.elements = node.scene.elements.map((el) => {
      if (!['character', 'voice-over', 'off-screen', 'off-camera'].includes(el.type)) return el;
      const current = cleanCharacterName(el.text);
      if (current !== oldName) return el;
      const extension = el.text.toUpperCase().startsWith(oldName) ? el.text.slice(oldName.length) : '';
      return { ...el, text: `${cleanNew}${extension}`, updatedAt: now(), revision: el.revision + 1 };
    });
  });
  next.characters = next.characters.map((c) => c.screenplayName === oldName ? { ...c, name: cleanNew, screenplayName: cleanNew } : c);
  syncDerivedData(next);
  next.updatedAt = now();
  return next;
}

export function renameLocation(project: Project, oldName: string, newName: string): Project {
  const cleanNew = newName.trim().toUpperCase();
  if (!cleanNew) return project;
  const next = cloneProject(project);
  walkNodes(next.tree, (node) => {
    if (!node.scene) return;
    if (node.scene.location.toUpperCase() === oldName.toUpperCase()) {
      node.scene.location = cleanNew;
      const heading = node.scene.elements.find((el) => el.type === 'scene-heading');
      if (heading) {
        heading.text = sceneHeading(node.scene);
        heading.updatedAt = now();
        heading.revision += 1;
      }
      node.scene.updatedAt = now();
    }
  });
  renumber(next);
  syncDerivedData(next);
  next.updatedAt = now();
  return next;
}

export function cloneProject(project: Project): Project {
  return structuredClone(project);
}

export function projectSummary(project: Project) {
  const stats = calculateStats(project);
  return {
    id: project.id, title: project.title, type: project.type, genre: project.genre, author: project.author, coverColor: project.coverColor,
    updatedAt: project.updatedAt, createdAt: project.createdAt, pinned: project.pinned, archived: project.archived, draftVersion: project.draftVersion,
    scenes: stats.scenes, pages: stats.pages, runtime: stats.runtime, words: stats.words,
    progress: Math.min(100, Math.round((stats.words / Math.max(1, project.writingGoalWords)) * 100)),
  };
}

export function applyTemplateToScene(project: Project, sceneId: string, afterElementId: string | null, template: TemplateDefinition): { project: Project; insertedIds: string[] } {
  let next = project;
  const insertedIds: string[] = [];
  const lines = template.body.split('\n').filter((line) => line.trim().length > 0);
  let after = afterElementId;
  lines.forEach((line, index) => {
    let type: ElementType = template.elementType ?? 'action';
    if (line.startsWith('[CHARACTER')) type = line.includes('(V.O.)') ? 'voice-over' : 'character';
    if (/^\[(Dialogue|Voice-over dialogue)/i.test(line)) type = 'dialogue';
    if (template.id === 'tpl-character') type = index === 0 ? 'character' : 'dialogue';
    if (template.id === 'tpl-voiceover') type = index === 0 ? 'voice-over' : 'dialogue';
    if (template.id === 'tpl-phone') {
      if (/^INT\.|^EXT\./i.test(line)) type = 'action';
      else if (line.startsWith('[CHARACTER')) type = line.includes('(V.O.)') ? 'voice-over' : 'character';
      else if (line.startsWith('[Dialogue')) type = 'dialogue';
    }
    const el = createElement(type, sceneId, line, 0);
    next = insertElement(next, sceneId, after, el);
    insertedIds.push(el.id);
    after = el.id;
  });
  syncDerivedData(next);
  return { project: next, insertedIds };
}

export function getParentStructuralId(project: Project, sceneId: string): string | null {
  const info = findNodeInfo(project.tree, sceneId);
  return info?.parents.at(-1)?.id ?? null;
}

export function firstScene(project: Project): StructureNode | null {
  return scenesInOrder(project.tree)[0] ?? null;
}
