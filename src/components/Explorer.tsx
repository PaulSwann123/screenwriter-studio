import { useMemo, useState } from 'react';
import { ArchiveRestore, Bookmark, BookOpen, ChevronDown, ChevronRight, FileText, GripVertical, Lock, MapPin, Plus, Settings, Trash2, Users } from 'lucide-react';
import type { Project, StructureNode } from '../types';
import { flattenNodes, scenesInOrder } from '../lib/screenplay';
import { useTranslation } from '../lib/i18n';

interface Props {
  project: Project;
  activeSceneId: string | null;
  onSelectScene: (id: string) => void;
  onToggleNode: (id: string) => void;
  onMoveNode: (dragId: string, targetId: string) => void;
  onAddNode: (kind: 'act' | 'chapter' | 'sequence') => void;
  onNewScene: () => void;
  onRestoreScene: (id: string) => void;
  onRenameCharacter: (oldName: string, newName: string) => void;
  onRenameLocation: (oldName: string, newName: string) => void;
  onUpdateProject: (updater: (project: Project) => Project) => void;
}

function sectionTitle(label: string, open: boolean, setOpen: (v: boolean) => void, count?: number) {
  return (
    <button className="explorer-heading" onClick={() => setOpen(!open)}>
      {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
      <span style={{ flex: 1, textAlign: 'left' }}>{label}</span>
      {typeof count === 'number' && <span>{count}</span>}
    </button>
  );
}

const HIERARCHY_LABELS = {
  act: 'Enable act level',
  chapter: 'Enable chapter level',
  sequence: 'Enable sequence level',
  subscene: 'Enable subscene level',
} as const;

export default function Explorer(props: Props) {
  const { t } = useTranslation();
  const { project, activeSceneId } = props;
  const [open, setOpen] = useState({ structure: true, characters: true, locations: false, research: false, storyboards: false, deleted: false, settings: false });
  const [dragId, setDragId] = useState<string | null>(null);
  const [renamingCharacter, setRenamingCharacter] = useState<string | null>(null);
  const [renamingLocation, setRenamingLocation] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const setSection = (key: keyof typeof open) => (v: boolean) => setOpen((o) => ({ ...o, [key]: v }));
  const sceneCount = useMemo(() => scenesInOrder(project.tree).length, [project.tree]);

  const renderNode = (node: StructureNode, depth: number) => {
    const active = node.scene?.id === activeSceneId;
    const hasChildren = node.children.length > 0;
    return (
      <div className="tree-node" key={node.id}>
        <button
          className={`tree-row ${active ? 'active' : ''}`}
          style={{ '--node-color': node.color } as React.CSSProperties}
          draggable
          onDragStart={(e) => { setDragId(node.id); e.dataTransfer.effectAllowed = 'move'; }}
          onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
          onDrop={(e) => { e.preventDefault(); if (dragId && dragId !== node.id) props.onMoveNode(dragId, node.id); setDragId(null); }}
          onClick={() => node.scene ? props.onSelectScene(node.id) : props.onToggleNode(node.id)}
          title={node.scene ? `${t('Scene')} ${node.scene.number}: ${node.scene.summary || node.title}` : node.description || node.title}
        >
          <span className="tree-chevron" onClick={(e) => { e.stopPropagation(); props.onToggleNode(node.id); }}>
            {hasChildren ? (node.collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />) : <span style={{ width: 14 }} />}
          </span>
          <GripVertical size={13} className="drag-handle" />
          <span className="tree-color" />
          <span className="tree-label">{node.scene ? `${node.scene.number}. ${node.title || node.scene.location || t('Untitled scene')}` : node.title}</span>
          {node.bookmarked && <Bookmark size={12} fill="currentColor" />}
          {node.locked && <Lock size={12} />}
          <span className="tree-meta">{node.scene ? `${node.scene.estimatedDuration}m` : node.kind.slice(0, 3).toUpperCase()}</span>
        </button>
        {!node.collapsed && hasChildren && <div className="tree-children">{node.children.map((child) => renderNode(child, depth + 1))}</div>}
      </div>
    );
  };

  const characterOccurrences = (name: string) => flattenNodes(project.tree).filter(({ node }) => node.scene?.characters.includes(name)).length;

  return (
    <>
      <div className="explorer-section">
        {sectionTitle(t('Screenplay structure'), open.structure, setSection('structure'), sceneCount)}
        {open.structure && (
          <div>
            <div style={{ display: 'flex', gap: 4, margin: '0 0 7px 4px' }}>
              <button className="btn small" onClick={props.onNewScene}><Plus size={13} /> {t('Scene')}</button>
              <button className="btn small" onClick={() => props.onAddNode('act')}>{t('Act')}</button>
              <button className="btn small" onClick={() => props.onAddNode('chapter')}>{t('Chapter')}</button>
              <button className="btn small" onClick={() => props.onAddNode('sequence')}>{t('Seq')}</button>
            </div>
            {project.tree.map((node) => renderNode(node, 0))}
            {!project.tree.length && <div className="empty-state"><FileText size={28} /><div>{t('No scenes yet.')}</div></div>}
          </div>
        )}
      </div>

      <div className="explorer-section">
        {sectionTitle(t('Characters'), open.characters, setSection('characters'), project.characters.length)}
        {open.characters && (
          <div>
            {project.characters.map((character) => (
              <div className="list-item" key={character.id}>
                {renamingCharacter === character.screenplayName ? (
                  <div>
                    <input className="input" value={renameText} onChange={(e) => setRenameText(e.target.value.toUpperCase())} autoFocus />
                    <div className="small muted" style={{ margin: '6px 0' }}>{t('This will update {count} scene appearances and matching dialogue cues.', { count: characterOccurrences(character.screenplayName) })}</div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button className="btn small primary" onClick={() => { props.onRenameCharacter(character.screenplayName, renameText); setRenamingCharacter(null); }}>{t('Confirm rename')}</button>
                      <button className="btn small" onClick={() => setRenamingCharacter(null)}>{t('Cancel')}</button>
                    </div>
                  </div>
                ) : (
                  <button className="menu-item" style={{ padding: 0 }} onClick={() => { setRenamingCharacter(character.screenplayName); setRenameText(character.screenplayName); }}>
                    <Users size={15} style={{ color: character.color }} />
                    <span style={{ flex: 1 }}>{character.screenplayName}</span>
                    <small>{characterOccurrences(character.screenplayName)} {t('scenes')}</small>
                  </button>
                )}
              </div>
            ))}
            {!project.characters.length && <div className="small muted" style={{ padding: 8 }}>{t('Characters appear here automatically when you write character cues.')}</div>}
          </div>
        )}
      </div>

      <div className="explorer-section">
        {sectionTitle(t('Locations'), open.locations, setSection('locations'), project.locations.length)}
        {open.locations && project.locations.map((location) => (
          <div className="list-item" key={location.id}>
            {renamingLocation === location.name ? (
              <div>
                <input className="input" value={renameText} onChange={(e) => setRenameText(e.target.value.toUpperCase())} autoFocus />
                <div className="small muted" style={{ margin: '6px 0' }}>{t('Scene headings using this location will be regenerated.')}</div>
                <div style={{ display: 'flex', gap: 5 }}>
                  <button className="btn small primary" onClick={() => { props.onRenameLocation(location.name, renameText); setRenamingLocation(null); }}>{t('Confirm rename')}</button>
                  <button className="btn small" onClick={() => setRenamingLocation(null)}>{t('Cancel')}</button>
                </div>
              </div>
            ) : (
              <button className="menu-item" style={{ padding: 0 }} onClick={() => { setRenamingLocation(location.name); setRenameText(location.name); }}>
                <MapPin size={15} />
                <span style={{ flex: 1 }}>{location.name}</span>
                <small>{location.intExt}</small>
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="explorer-section">
        {sectionTitle(t('Research & notes'), open.research, setSection('research'))}
        {open.research && (
          <textarea
            className="textarea"
            rows={7}
            value={project.researchNotes}
            placeholder={t('Research references, reminders, and private project notes.')}
            onChange={(e) => props.onUpdateProject((p) => ({ ...p, researchNotes: e.target.value, updatedAt: Date.now() }))}
          />
        )}
      </div>

      <div className="explorer-section">
        {sectionTitle(t('Storyboards'), open.storyboards, setSection('storyboards'))}
        {open.storyboards && <div className="small muted" style={{ padding: 8 }}>{t('Storyboard frames are planned for Phase 3. No placeholder controls are shown here.')}</div>}
      </div>

      <div className="explorer-section">
        {sectionTitle(t('Deleted scenes'), open.deleted, setSection('deleted'), project.deletedScenes.length)}
        {open.deleted && project.deletedScenes.map((node) => (
          <div className="list-item" key={node.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Trash2 size={14} className="muted" />
              <span style={{ flex: 1 }}>{node.title}</span>
              <button className="btn small" onClick={() => props.onRestoreScene(node.id)}><ArchiveRestore size={13} /> {t('Restore')}</button>
            </div>
          </div>
        ))}
      </div>

      <div className="explorer-section">
        {sectionTitle(t('Project settings'), open.settings, setSection('settings'))}
        {open.settings && (
          <div style={{ padding: '2px 5px 10px' }}>
            <div className="field"><label className="label">{t('Project title')}</label><input className="input" value={project.title} onChange={(e) => props.onUpdateProject((p) => ({ ...p, title: e.target.value }))} /></div>
            <div className="field"><label className="label">{t('Author')}</label><input className="input" value={project.author} onChange={(e) => props.onUpdateProject((p) => ({ ...p, author: e.target.value }))} /></div>
            <div className="field"><label className="label">{t('Paper size')}</label><select className="select" value={project.settings.paperSize} onChange={(e) => props.onUpdateProject((p) => ({ ...p, settings: { ...p.settings, paperSize: e.target.value as 'letter' | 'a4' } }))}><option value="letter">{t('US Letter')}</option><option value="a4">A4</option></select></div>
            <div className="field"><label className="label">{t('Writing goal (words)')}</label><input className="input" type="number" min="1" value={project.writingGoalWords} onChange={(e) => props.onUpdateProject((p) => ({ ...p, writingGoalWords: Math.max(1, Number(e.target.value) || 1) }))} /></div>
            <div className="two-col">
              <div className="field"><label className="label">{t('Editor font scale')}</label><input className="input" type="number" min="0.8" max="1.6" step="0.05" value={project.settings.fontScale} onChange={(e) => props.onUpdateProject((p) => ({ ...p, settings: { ...p.settings, fontScale: Math.min(1.6, Math.max(0.8, Number(e.target.value) || 1)) } }))} /></div>
              <div className="field"><label className="label">{t('Line spacing')}</label><input className="input" type="number" min="1" max="2" step="0.05" value={project.settings.lineSpacing} onChange={(e) => props.onUpdateProject((p) => ({ ...p, settings: { ...p.settings, lineSpacing: Math.min(2, Math.max(1, Number(e.target.value) || 1.15)) } }))} /></div>
            </div>
            <label className="small" style={{ display: 'flex', gap: 7, marginBottom: 7 }}><input type="checkbox" checked={project.settings.sceneNumbering} onChange={(e) => props.onUpdateProject((p) => ({ ...p, settings: { ...p.settings, sceneNumbering: e.target.checked } }))} /> {t('Scene numbering')}</label>
            <label className="small" style={{ display: 'flex', gap: 7, marginBottom: 7 }}><input type="checkbox" checked={project.settings.syntaxHighlighting} onChange={(e) => props.onUpdateProject((p) => ({ ...p, settings: { ...p.settings, syntaxHighlighting: e.target.checked } }))} /> {t('Syntax highlighting')}</label>
            <label className="small" style={{ display: 'flex', gap: 7, marginBottom: 7 }}><input type="checkbox" checked={project.settings.includeStructuralHeadingsInExport} onChange={(e) => props.onUpdateProject((p) => ({ ...p, settings: { ...p.settings, includeStructuralHeadingsInExport: e.target.checked } }))} /> {t('Export structural headings')}</label>
            <div className="label" style={{ marginTop: 12 }}><Settings size={11} style={{ verticalAlign: -1 }} /> {t('Hierarchy levels')}</div>
            {(['act', 'chapter', 'sequence', 'subscene'] as const).map((key) => (
              <label className="small" style={{ display: 'flex', gap: 7, marginBottom: 6 }} key={key}>
                <input type="checkbox" checked={project.hierarchyEnabled[key]} onChange={(e) => props.onUpdateProject((p) => ({ ...p, hierarchyEnabled: { ...p.hierarchyEnabled, [key]: e.target.checked } }))} /> {t(HIERARCHY_LABELS[key])}
              </label>
            ))}
            <div className="small muted" style={{ marginTop: 8 }}><BookOpen size={12} style={{ verticalAlign: -2 }} /> {t('Editor guides and colours are never included in standard exports.')}</div>
          </div>
        )}
      </div>
    </>
  );
}
