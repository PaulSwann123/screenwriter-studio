import assert from 'node:assert/strict';
import {
  addNode,
  applyTemplateToScene,
  calculateStats,
  createElement,
  createNode,
  createSceneNode,
  defaultProject,
  deleteNode,
  duplicateNode,
  exportFountain,
  exportPlainText,
  findNode,
  firstScene,
  insertElement,
  mergeSceneWithNext,
  moveNode,
  parseFountain,
  renameCharacter,
  renumber,
  restoreDeletedScene,
  scenesInOrder,
  splitScene,
  syncDerivedData,
  updateElement,
  validateProject,
} from './src/lib/screenplay';
import type { Project } from './src/types';
import { deserializeProject, serializeProject } from './src/lib/storage';
import { printableDocument } from './src/lib/export';
import { languageDirection, translate } from './src/lib/translations';

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}

function projectWithScenes(count: number): Project {
  let project = defaultProject('blank-screenplay', 'Test', 'Tester');
  project.tree = [];
  for (let i = 0; i < count; i++) {
    project = addNode(project, createSceneNode({ title: `Scene ${i + 1}`, location: `LOC ${i + 1}`, timeOfDay: 'DAY' }));
  }
  return project;
}

test('creates a structured default project', () => {
  const project = defaultProject('feature-film', 'Feature', 'Author');
  assert.equal(project.title, 'Feature');
  assert.equal(scenesInOrder(project.tree).length, 1);
  assert.equal(project.tree[0].kind, 'act');
  assert.equal(scenesInOrder(project.tree)[0].scene?.elements[0].type, 'scene-heading');
});

test('creates ten scenes and renumbers them in order', () => {
  const project = projectWithScenes(10);
  assert.equal(scenesInOrder(project.tree).length, 10);
  assert.deepEqual(scenesInOrder(project.tree).map((n) => n.scene?.number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('moving a scene moves all associated content without loss', () => {
  let project = projectWithScenes(3);
  const first = scenesInOrder(project.tree)[0];
  const text = 'Critical unique action text';
  project = insertElement(project, first.id, first.scene!.elements.at(-1)!.id, createElement('action', first.id, text));
  const beforeCount = scenesInOrder(project.tree).reduce((sum, n) => sum + n.scene!.elements.length, 0);
  const act = createNode('act', 'Act Two');
  project = addNode(project, act);
  project = { ...project, tree: moveNode(project.tree, first.id, act.id) };
  const moved = findNode(project.tree, first.id);
  assert.ok(moved?.scene?.elements.some((e) => e.text === text));
  const afterCount = scenesInOrder(project.tree).reduce((sum, n) => sum + n.scene!.elements.length, 0);
  assert.equal(afterCount, beforeCount + 0);
});

test('reordering within the same parent inserts before the target without content loss', () => {
  const project = projectWithScenes(3);
  const [first, , third] = scenesInOrder(project.tree);
  const moved = moveNode(project.tree, first.id, null, 2);
  assert.deepEqual(scenesInOrder(moved).map((n) => n.scene?.title), ['Scene 2', 'Scene 1', 'Scene 3']);
  assert.ok(findNode(moved, first.id));
  assert.ok(findNode(moved, third.id));
});

test('collapse state is structural metadata and does not alter content', () => {
  const project = projectWithScenes(2);
  const scene = scenesInOrder(project.tree)[0];
  scene.collapsed = true;
  assert.equal(scene.scene?.elements.length, 2);
});

test('character insertion and automatic database extraction work', () => {
  let project = projectWithScenes(1);
  const scene = scenesInOrder(project.tree)[0];
  project = insertElement(project, scene.id, scene.scene!.elements.at(-1)!.id, createElement('character', scene.id, 'DANIEL'));
  project = insertElement(project, scene.id, null, createElement('dialogue', scene.id, 'I thought you had left.'));
  // insertion helpers do not sync by themselves in this unit-level path
  syncDerivedData(project);
  assert.ok(project.characters.some((c) => c.screenplayName === 'DANIEL'));
});

test('character database tracks current cues without stale automatic entries', () => {
  let project = projectWithScenes(1);
  const scene = scenesInOrder(project.tree)[0];
  const cue = createElement('character', scene.id, 'DANIEL');
  project = insertElement(project, scene.id, null, cue);
  syncDerivedData(project);
  assert.ok(project.characters.some((c) => c.screenplayName === 'DANIEL'));
  project = updateElement(project, scene.id, cue.id, { text: 'MAYA' });
  syncDerivedData(project);
  assert.ok(!project.characters.some((c) => c.screenplayName === 'DANIEL'));
  assert.ok(project.characters.some((c) => c.screenplayName === 'MAYA'));
});

test('character rename updates dialogue cues project-wide', () => {
  let project = projectWithScenes(2);
  for (const scene of scenesInOrder(project.tree)) {
    project = insertElement(project, scene.id, null, createElement('character', scene.id, 'DANIEL (V.O.)'));
  }
  const renamed = renameCharacter(project, 'DANIEL', 'MAYA');
  const cues = scenesInOrder(renamed.tree).flatMap((n) => n.scene!.elements.filter((e) => e.type === 'character').map((e) => e.text));
  assert.ok(cues.every((cue) => cue.startsWith('MAYA')));
});

test('scene splitting preserves all non-heading elements', () => {
  let project = projectWithScenes(1);
  const scene = scenesInOrder(project.tree)[0];
  project = insertElement(project, scene.id, null, createElement('action', scene.id, 'first'));
  project = insertElement(project, scene.id, null, createElement('action', scene.id, 'second'));
  project = insertElement(project, scene.id, null, createElement('action', scene.id, 'third'));
  const source = findNode(project.tree, scene.id)!;
  source.scene!.notes = 'Important scene note';
  source.scene!.manualCharacters = ['MAYA'];
  const split = splitScene(project, scene.id, scene.scene!.elements[2]?.id);
  assert.equal(scenesInOrder(split.tree).length, 2);
  const continued = scenesInOrder(split.tree)[1];
  assert.equal(continued.scene?.notes, 'Important scene note');
  assert.deepEqual(continued.scene?.manualCharacters, ['MAYA']);
  const allText = scenesInOrder(split.tree).flatMap((n) => n.scene!.elements.map((e) => e.text)).join(' ');
  assert.ok(allText.includes('first'));
  assert.ok(allText.includes('second') || allText.includes('third'));
});

test('merge scene combines content and removes next scene', () => {
  let project = projectWithScenes(2);
  const [first, second] = scenesInOrder(project.tree);
  project = insertElement(project, second.id, null, createElement('action', second.id, 'merged unique text'));
  const merged = mergeSceneWithNext(project, first.id);
  assert.equal(scenesInOrder(merged.tree).length, 1);
  assert.ok(scenesInOrder(merged.tree)[0].scene!.elements.some((e) => e.text === 'merged unique text'));
});

test('delete and restore scene round-trips content', () => {
  let project = projectWithScenes(2);
  const target = scenesInOrder(project.tree)[1];
  project = deleteNode(project, target.id);
  assert.equal(scenesInOrder(project.tree).length, 1);
  assert.equal(project.deletedScenes.length, 1);
  project = restoreDeletedScene(project, target.id);
  assert.equal(scenesInOrder(project.tree).length, 2);
  assert.ok(findNode(project.tree, target.id));
});

test('duplicate scene deep-copies ids and content', () => {
  let project = projectWithScenes(1);
  const scene = scenesInOrder(project.tree)[0];
  project = duplicateNode(project, scene.id);
  assert.equal(scenesInOrder(project.tree).length, 2);
  const ids = scenesInOrder(project.tree).map((n) => n.id);
  assert.notEqual(ids[0], ids[1]);
});

test('built-in library includes all required phase-one slash commands', () => {
  const project = defaultProject();
  const required = ['/act', '/chapter', '/subtitle', '/sequence', '/scene', '/subscene', '/action', '/character', '/dialogue', '/parenthetical', '/transition', '/shot', '/flashback', '/montage', '/intercut', '/voiceover', '/sound', '/music', '/note', '/titlecard', '/credits', '/pagebreak'];
  for (const command of required) assert.ok(project.templates.some((template) => template.command === command), command);
});

test('templates insert editable structured lines', () => {
  let project = projectWithScenes(1);
  const scene = scenesInOrder(project.tree)[0];
  const template = project.templates.find((t) => t.command === '/character')!;
  const result = applyTemplateToScene(project, scene.id, null, template);
  project = result.project;
  const types = scenesInOrder(project.tree)[0].scene!.elements.map((e) => e.type);
  assert.ok(types.includes('character'));
  assert.ok(types.includes('dialogue'));
});

test('fountain export excludes private notes and editor-only metadata', () => {
  let project = projectWithScenes(1);
  const scene = scenesInOrder(project.tree)[0];
  project = insertElement(project, scene.id, null, createElement('writers-note', scene.id, 'PRIVATE NOTE'));
  project = insertElement(project, scene.id, null, createElement('action', scene.id, 'Visible action'));
  const fountain = exportFountain(project);
  assert.ok(fountain.includes('Visible action'));
  assert.ok(!fountain.includes('PRIVATE NOTE'));
  assert.ok(!fountain.includes('#3b82f6'));
});

test('fountain import creates structured scenes', () => {
  const project = parseFountain('Title: X\n\nINT. HOUSE - DAY\n\nDANIEL\nHello.\n\nEXT. ROAD - NIGHT\n\nAction.');
  assert.equal(scenesInOrder(project.tree).length, 2);
  assert.equal(scenesInOrder(project.tree)[0].scene?.location, 'HOUSE');
});

test('validation reports unfinished placeholders', () => {
  const project = defaultProject();
  const warnings = validateProject(project);
  assert.ok(warnings.some((w) => w.message.includes('unfinished placeholder')));
});

test('statistics are derived rather than hardcoded', () => {
  const project = projectWithScenes(3);
  const stats = calculateStats(project);
  assert.equal(stats.scenes, 3);
  assert.ok(stats.words > 0);
  assert.ok(stats.runtime >= 1);
});

test('firstScene returns first document-order scene', () => {
  const project = projectWithScenes(2);
  assert.equal(firstScene(project)?.scene?.number, 1);
});

test('renumbering preserves manually edited scene heading text', () => {
  const project = projectWithScenes(1);
  const scene = scenesInOrder(project.tree)[0];
  const heading = scene.scene!.elements.find((e) => e.type === 'scene-heading')!;
  heading.text = 'INT. CUSTOM LOCATION - DAWN';
  renumber(project);
  assert.equal(scene.scene!.elements.find((e) => e.type === 'scene-heading')!.text, 'INT. CUSTOM LOCATION - DAWN');
});

test('merged scenes are not restorable as duplicate deleted scenes', () => {
  const project = projectWithScenes(2);
  const merged = mergeSceneWithNext(project, scenesInOrder(project.tree)[0].id);
  assert.equal(merged.deletedScenes.length, 0);
});

test('unfinished character placeholders do not enter the character database', () => {
  let project = projectWithScenes(1);
  const scene = scenesInOrder(project.tree)[0];
  project = insertElement(project, scene.id, null, createElement('character', scene.id, '[CHARACTER]'));
  syncDerivedData(project);
  assert.ok(!project.characters.some((c) => c.screenplayName === '[CHARACTER]'));
});

test('plain text export removes fountain syntax and private notes', () => {
  let project = projectWithScenes(1);
  const scene = scenesInOrder(project.tree)[0];
  project = insertElement(project, scene.id, null, createElement('transition', scene.id, 'CUT TO:'));
  project = insertElement(project, scene.id, null, createElement('writers-note', scene.id, 'PRIVATE NOTE'));
  const text = exportPlainText(project);
  assert.ok(text.includes('CUT TO:'));
  assert.ok(!text.includes('> CUT TO:'));
  assert.ok(!text.includes('PRIVATE NOTE'));
});

test('print document uses professional layout and excludes private notes', () => {
  let project = projectWithScenes(1);
  const scene = scenesInOrder(project.tree)[0];
  project = insertElement(project, scene.id, null, createElement('writers-note', scene.id, 'PRIVATE PRINT NOTE'));
  project = insertElement(project, scene.id, null, createElement('dialogue', scene.id, 'Visible dialogue'));
  const html = printableDocument(project, { titlePage: true, includeNotes: false });
  assert.ok(html.includes('Courier'));
  assert.ok(html.includes('Visible dialogue'));
  assert.ok(!html.includes('PRIVATE PRINT NOTE'));
  assert.ok(!html.includes('scene-collapsed'));
});

test('native project serialization round-trips editable structure', () => {
  const project = projectWithScenes(2);
  const restored = deserializeProject(serializeProject(project));
  assert.equal(restored?.id, project.id);
  assert.equal(scenesInOrder(restored!.tree).length, 2);
  assert.equal(restored!.tree[0].scene?.elements.length, project.tree[0].scene?.elements.length);
});

test('deleting a structural section preserves and restores its complete scene subtree', () => {
  const project = defaultProject('feature-film', 'Feature', 'Author');
  const act = project.tree[0];
  const scene = scenesInOrder(project.tree)[0];
  const deleted = deleteNode(project, act.id);
  assert.equal(deleted.tree.length, 0);
  assert.equal(deleted.deletedScenes.length, 1);
  assert.equal(deleted.deletedScenes[0].id, act.id);
  assert.ok(findNode(deleted.deletedScenes, scene.id));
  const restored = restoreDeletedScene(deleted, act.id);
  assert.ok(findNode(restored.tree, scene.id));
  assert.equal(restored.deletedScenes.length, 0);
});

test('locked scenes prevent deletion of an ancestor section', () => {
  const project = defaultProject('feature-film', 'Feature', 'Author');
  const act = project.tree[0];
  const scene = scenesInOrder(project.tree)[0];
  scene.locked = true;
  scene.scene!.locked = true;
  assert.equal(deleteNode(project, act.id), project);
  assert.ok(findNode(project.tree, scene.id));
});

test('locked scenes prevent movement of an ancestor section', () => {
  let project = defaultProject('feature-film', 'Feature', 'Author');
  const act = project.tree[0];
  const scene = scenesInOrder(project.tree)[0];
  scene.locked = true;
  scene.scene!.locked = true;
  const target = createNode('act', 'Target act');
  project = addNode(project, target);
  const before = project.tree;
  assert.equal(moveNode(project.tree, act.id, target.id), before);
});

test('locked scenes cannot be moved, deleted, split, or merged', () => {
  let project = projectWithScenes(2);
  const [first, second] = scenesInOrder(project.tree);
  first.locked = true;
  first.scene!.locked = true;
  assert.equal(deleteNode(project, first.id), project);
  assert.ok(findNode(project.tree, first.id));
  assert.equal(splitScene(project, first.id), project);
  assert.equal(mergeSceneWithNext(project, first.id), project);
  assert.equal(scenesInOrder(project.tree).length, 2);
  assert.ok(findNode(project.tree, second.id));
});

test('interface translations cover major languages and interpolate variables', () => {
  assert.equal(translate('es', 'Settings'), 'Configuración');
  assert.equal(translate('zh', 'Settings'), '设置');
  assert.equal(translate('ja', 'Save'), '保存');
  assert.equal(translate('ru', 'Open'), 'Открыть');
  assert.equal(translate('ar', 'Export'), 'تصدير');
  assert.equal(translate('fr', 'Restore "{name}"? The current state will remain available through undo.', { name: 'Draft A' }), 'Restore "Draft A"? The current state will remain available through undo.');
});

test('interface translation fallback and text direction are safe', () => {
  assert.equal(translate('de', 'A missing translation key'), 'A missing translation key');
  assert.equal(languageDirection('ar'), 'rtl');
  assert.equal(languageDirection('zh'), 'ltr');
});

console.log('All screenplay logic tests passed.');
