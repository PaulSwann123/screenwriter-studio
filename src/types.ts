export type StructuralKind = 'act' | 'chapter' | 'sequence' | 'scene' | 'subscene' | 'section';

export type ElementType =
  | 'title' | 'subtitle' | 'act' | 'chapter' | 'sequence' | 'section' | 'synopsis'
  | 'opening-credits' | 'closing-credits'
  | 'scene-heading' | 'action' | 'character' | 'dialogue' | 'parenthetical'
  | 'transition' | 'shot' | 'general' | 'dual-dialogue' | 'scene-description'
  | 'voice-over' | 'off-screen' | 'off-camera' | 'narration' | 'flashback'
  | 'flashforward' | 'dream-sequence' | 'montage' | 'series-of-shots' | 'intercut'
  | 'time-jump' | 'slow-motion' | 'freeze-frame' | 'on-screen-text' | 'title-card'
  | 'subtitles' | 'foreign-language' | 'sound-effect' | 'music-cue' | 'camera-direction'
  | 'visual-effects' | 'special-effects' | 'production-note' | 'directors-note'
  | 'writers-note' | 'continuity-note' | 'page-break';

export type SceneStatus = 'outline' | 'draft' | 'revision' | 'locked' | 'complete';
export type ProjectType =
  | 'feature-film' | 'short-film' | 'television-episode' | 'television-series'
  | 'documentary' | 'animated-film' | 'stage-play' | 'audio-drama'
  | 'youtube-video' | 'commercial' | 'music-video' | 'film-trailer'
  | 'blank-screenplay' | 'custom-template';

export interface ScreenplayElement {
  id: string;
  type: ElementType;
  parentId: string;
  order: number;
  text: string;
  formatting: Record<string, string | number | boolean>;
  metadata: Record<string, string | number | boolean>;
  createdAt: number;
  updatedAt: number;
  revision: number;
}

export interface SceneData {
  id: string;
  number: number;
  title: string;
  intExt: 'INT.' | 'EXT.' | 'INT./EXT.' | 'EXT./INT.';
  location: string;
  timeOfDay: string;
  summary: string;
  color: string;
  status: SceneStatus;
  estimatedDuration: number;
  durationManuallySet: boolean;
  characters: string[];
  manualCharacters: string[];
  notes: string;
  bookmarked: boolean;
  locked: boolean;
  elements: ScreenplayElement[];
  createdAt: number;
  updatedAt: number;
}

export interface StructureNode {
  id: string;
  kind: StructuralKind;
  number: number;
  title: string;
  subtitle: string;
  description: string;
  color: string;
  collapsed: boolean;
  locked: boolean;
  bookmarked: boolean;
  status: SceneStatus;
  notes: string;
  order: number;
  children: StructureNode[];
  scene?: SceneData;
  createdAt: number;
  updatedAt: number;
}

export interface CharacterProfile {
  id: string;
  name: string;
  screenplayName: string;
  color: string;
  notes: string;
  createdAt: number;
}

export interface LocationProfile {
  id: string;
  name: string;
  intExt: string;
  notes: string;
  createdAt: number;
}

export interface TemplateDefinition {
  id: string;
  name: string;
  command: string;
  description: string;
  elementType?: ElementType;
  structuralKind?: StructuralKind;
  body: string;
  builtIn: boolean;
}

export interface CustomElementDefinition {
  id: string;
  name: string;
  baseType: ElementType;
  uppercase: boolean;
  alignment: 'left' | 'center' | 'right';
  indent: number;
  color: string;
}

export interface ProjectSettings {
  paperSize: 'letter' | 'a4';
  preset: 'spec' | 'shooting' | 'television' | 'stage-play' | 'documentary' | 'custom';
  sceneNumbering: boolean;
  syntaxHighlighting: boolean;
  typewriterScrolling: boolean;
  fontScale: number;
  lineSpacing: number;
  enterBehavior: Record<string, ElementType>;
  includeStructuralHeadingsInExport: boolean;
}

export interface Project {
  id: string;
  title: string;
  subtitle: string;
  type: ProjectType;
  genre: string;
  author: string;
  coverColor: string;
  draftVersion: string;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number;
  pinned: boolean;
  archived: boolean;
  tree: StructureNode[];
  deletedScenes: StructureNode[];
  characters: CharacterProfile[];
  locations: LocationProfile[];
  researchNotes: string;
  templates: TemplateDefinition[];
  customElements: CustomElementDefinition[];
  settings: ProjectSettings;
  hierarchyEnabled: Record<'act' | 'chapter' | 'sequence' | 'subscene', boolean>;
  writingGoalWords: number;
}

export interface ProjectSummary {
  id: string;
  title: string;
  type: ProjectType;
  genre: string;
  author: string;
  coverColor: string;
  updatedAt: number;
  createdAt: number;
  pinned: boolean;
  archived: boolean;
  draftVersion: string;
  scenes: number;
  pages: number;
  runtime: number;
  words: number;
  progress: number;
}

export interface Snapshot {
  id: string;
  projectId: string;
  name: string;
  createdAt: number;
  data: Project;
  automatic: boolean;
}

export interface Stats {
  words: number;
  pages: number;
  scenes: number;
  acts: number;
  characters: number;
  locations: number;
  dialogueWords: number;
  actionWords: number;
  dialoguePercentage: number;
  actionPercentage: number;
  runtime: number;
  averageSceneLength: number;
  longestScene: string;
  shortestScene: string;
}

export interface ValidationWarning {
  id: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  sceneId?: string;
  dismissed?: boolean;
}
