import { useMemo, useState } from 'react';
import { AlertTriangle, BookOpenCheck, Clock3, FileText, MessageSquareText, Users } from 'lucide-react';
import type { Project, SceneData, Stats, StructureNode, ValidationWarning } from '../types';
import { SCENE_COLORS, countWordsText } from '../lib/screenplay';
import { useTranslation } from '../lib/i18n';

interface Props {
  project: Project;
  sceneNode: StructureNode | null;
  stats: Stats;
  warnings: ValidationWarning[];
  onUpdateScene: (sceneId: string, updater: (scene: SceneData) => SceneData) => void;
  onDismissWarning: (id: string) => void;
}

export default function Inspector({ project, sceneNode, stats, warnings, onUpdateScene, onDismissWarning }: Props) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'scene' | 'notes' | 'stats' | 'format'>('scene');
  const scene = sceneNode?.scene ?? null;
  const sceneWords = useMemo(() => scene?.elements.reduce((sum, el) => sum + countWordsText(el.text), 0) ?? 0, [scene]);
  const activeWarnings = warnings.filter((w) => !w.dismissed);

  return (
    <>
      <div className="inspector-tabs">
        <button className={`inspector-tab ${tab === 'scene' ? 'active' : ''}`} onClick={() => setTab('scene')}>{t('Scene')}</button>
        <button className={`inspector-tab ${tab === 'notes' ? 'active' : ''}`} onClick={() => setTab('notes')}>{t('Notes')}</button>
        <button className={`inspector-tab ${tab === 'stats' ? 'active' : ''}`} onClick={() => setTab('stats')}>{t('Stats')}</button>
        <button className={`inspector-tab ${tab === 'format' ? 'active' : ''}`} onClick={() => setTab('format')}>{t('Checks')}</button>
      </div>
      <div className="inspector-body">
        {tab === 'scene' && (
          scene ? (
            <div>
              <div className="field"><label className="label">{t('Scene title')}</label><input className="input" value={scene.title} onChange={(e) => onUpdateScene(scene.id, (s) => ({ ...s, title: e.target.value }))} /></div>
              <div className="two-col">
                <div className="field"><label className="label">{t('Number')}</label><input className="input" value={scene.number} readOnly /></div>
                <div className="field"><label className="label">{t('Duration')}</label><input className="input" type="number" step="0.25" min="0" value={scene.estimatedDuration} onChange={(e) => onUpdateScene(scene.id, (s) => ({ ...s, estimatedDuration: Number(e.target.value) || 0, durationManuallySet: true }))} /></div>
              </div>
              <div className="two-col">
                <div className="field"><label className="label">INT/EXT</label><select className="select" value={scene.intExt} onChange={(e) => onUpdateScene(scene.id, (s) => ({ ...s, intExt: e.target.value as SceneData['intExt'] }))}><option>INT.</option><option>EXT.</option><option>INT./EXT.</option><option>EXT./INT.</option></select></div>
                <div className="field"><label className="label">{t('Time')}</label><input className="input" value={scene.timeOfDay} onChange={(e) => onUpdateScene(scene.id, (s) => ({ ...s, timeOfDay: e.target.value.toUpperCase() }))} /></div>
              </div>
              <div className="field"><label className="label">{t('Location')}</label><input className="input" value={scene.location} onChange={(e) => onUpdateScene(scene.id, (s) => ({ ...s, location: e.target.value.toUpperCase() }))} /></div>
              <div className="field"><label className="label">{t('Summary')}</label><textarea className="textarea" rows={3} value={scene.summary} onChange={(e) => onUpdateScene(scene.id, (s) => ({ ...s, summary: e.target.value }))} /></div>
              <div className="field"><label className="label">{t('Status')}</label><select className="select" value={scene.status} onChange={(e) => onUpdateScene(scene.id, (s) => ({ ...s, status: e.target.value as SceneData['status'] }))}><option value="outline">{t('Outline')}</option><option value="draft">{t('Draft')}</option><option value="revision">{t('Revision')}</option><option value="locked">{t('Locked')}</option><option value="complete">{t('Complete')}</option></select></div>
              <div className="field"><label className="label">{t('Scene colour')}</label><div className="color-row">{SCENE_COLORS.map((color) => <button key={color} className={`color-swatch ${scene.color === color ? 'active' : ''}`} style={{ background: color }} onClick={() => onUpdateScene(scene.id, (s) => ({ ...s, color }))} aria-label={`${t('Scene colour')} ${color}`} />)}</div></div>
              <div className="stat-grid" style={{ marginTop: 14 }}>
                <div className="stat-card"><strong>{sceneWords}</strong><span>{t('scene words')}</span></div>
                <div className="stat-card"><strong>{scene.elements.length}</strong><span>{t('elements')}</span></div>
                <div className="stat-card"><strong><Clock3 size={15} style={{ verticalAlign: -2 }} /> {scene.estimatedDuration}m</strong><span>{t('estimated duration')}</span></div>
                <div className="stat-card"><strong>{scene.characters.length}</strong><span>{t('characters')}</span></div>
              </div>
              {scene.characters.length > 0 && <div style={{ marginTop: 12 }}><div className="label"><Users size={11} style={{ verticalAlign: -1 }} /> {t('Characters present')}</div>{scene.characters.map((c) => <span key={c} className="kbd" style={{ marginRight: 5 }}>{c}</span>)}</div>}
            </div>
          ) : <div className="empty-state"><FileText size={30} /><div>{t('Select a scene to edit its properties.')}</div></div>
        )}

        {tab === 'notes' && (
          scene ? (
            <div>
              <div className="field"><label className="label"><MessageSquareText size={11} style={{ verticalAlign: -1 }} /> {t('Private scene notes')}</label><textarea className="textarea" rows={10} value={scene.notes} placeholder={t('Notes are stored locally and excluded from professional exports.')} onChange={(e) => onUpdateScene(scene.id, (s) => ({ ...s, notes: e.target.value }))} /></div>
              <label className="small" style={{ display: 'flex', gap: 7, marginBottom: 8 }}><input type="checkbox" checked={scene.bookmarked} onChange={(e) => onUpdateScene(scene.id, (s) => ({ ...s, bookmarked: e.target.checked }))} /> {t('Bookmark this scene')}</label>
              <label className="small" style={{ display: 'flex', gap: 7 }}><input type="checkbox" checked={scene.locked} onChange={(e) => onUpdateScene(scene.id, (s) => ({ ...s, locked: e.target.checked }))} /> {t('Lock scene structure')}</label>
            </div>
          ) : <div className="empty-state"><MessageSquareText size={30} /><div>{t('Select a scene to write notes.')}</div></div>
        )}

        {tab === 'stats' && (
          <div>
            <div className="stat-grid">
              <div className="stat-card"><strong>{stats.words}</strong><span>{t('total words')}</span></div>
              <div className="stat-card"><strong>{stats.pages}</strong><span>{t('estimated pages')}</span></div>
              <div className="stat-card"><strong>{stats.scenes}</strong><span>{t('scenes')}</span></div>
              <div className="stat-card"><strong>{stats.acts}</strong><span>{t('acts')}</span></div>
              <div className="stat-card"><strong>{stats.characters}</strong><span>{t('characters')}</span></div>
              <div className="stat-card"><strong>{stats.locations}</strong><span>{t('locations')}</span></div>
              <div className="stat-card"><strong>{stats.dialoguePercentage}%</strong><span>{t('dialogue')}</span></div>
              <div className="stat-card"><strong>{stats.actionPercentage}%</strong><span>{t('action')}</span></div>
            </div>
            <div style={{ marginTop: 13 }}>
              <div className="label">{t('Estimated runtime')}</div>
              <strong>{stats.runtime} {t('minutes')}</strong>
              <div className="small muted">{t('Uses manual scene durations when supplied, otherwise the one-page-per-minute convention. This is an estimate.')}</div>
            </div>
            <div style={{ marginTop: 13 }}>
              <div className="label">{t('Scene length')}</div>
              <div className="small">{t('Average')}: {stats.averageSceneLength} {t('words')}</div>
              <div className="small">{t('Longest')}: {stats.longestScene}</div>
              <div className="small">{t('Shortest')}: {stats.shortestScene}</div>
            </div>
          </div>
        )}

        {tab === 'format' && (
          <div>
            <div className="label"><BookOpenCheck size={11} style={{ verticalAlign: -1 }} /> {t('Formatting checks')}</div>
            {activeWarnings.length === 0 && <div className="small muted">{t('No rule-based formatting warnings. Export output uses standard screenplay margins, indentation, uppercase cues, and page-breaking rules.')}</div>}
            {activeWarnings.map((warning) => (
              <div className={`warning-item ${warning.severity === 'error' ? 'error' : ''}`} key={warning.id}>
                <div style={{ display: 'flex', gap: 6 }}><AlertTriangle size={14} /><span style={{ flex: 1 }}>{warning.message}</span></div>
                <button className="btn small" style={{ marginTop: 6 }} onClick={() => onDismissWarning(warning.id)}>{t('Dismiss')}</button>
              </div>
            ))}
            <div className="small muted" style={{ marginTop: 12 }}>{t('Checks are limited to structured data: headings, numbering, unfinished placeholders, and metadata consistency.')}</div>
            <div className="small muted" style={{ marginTop: 8 }}>{t('Project preset')}: {project.settings.preset}; {t('paper')}: {project.settings.paperSize.toUpperCase()}.</div>
          </div>
        )}
      </div>
    </>
  );
}
