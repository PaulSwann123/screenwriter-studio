import { Settings2, X } from 'lucide-react';
import type { ElementType, Project } from '../types';
import type { AppPreferences, ThemeMode } from '../lib/preferences';
import { useTranslation } from '../lib/i18n';
import { LANGUAGES, type LanguagePreference } from '../lib/translations';

interface Props {
  preferences: AppPreferences;
  onPreferencesChange: (patch: Partial<AppPreferences>) => void;
  project?: Project;
  onProjectChange?: (updater: (project: Project) => Project) => void;
  onClose: () => void;
}

const ENTER_ROWS: Array<{ type: ElementType; label: string }> = [
  { type: 'scene-heading', label: 'Scene heading + Enter' },
  { type: 'action', label: 'Action + Enter' },
  { type: 'character', label: 'Character + Enter' },
  { type: 'parenthetical', label: 'Parenthetical + Enter' },
  { type: 'dialogue', label: 'Dialogue + Enter' },
  { type: 'transition', label: 'Transition + Enter' },
];

const ENTER_TARGETS: Array<{ type: ElementType; label: string }> = [
  { type: 'scene-heading', label: 'Scene heading' },
  { type: 'action', label: 'Action' },
  { type: 'character', label: 'Character' },
  { type: 'dialogue', label: 'Dialogue' },
  { type: 'parenthetical', label: 'Parenthetical' },
  { type: 'transition', label: 'Transition' },
];

const HIERARCHY_LABELS = {
  act: 'Enable act level',
  chapter: 'Enable chapter level',
  sequence: 'Enable sequence level',
  subscene: 'Enable subscene level',
} as const;

export default function SettingsModal({ preferences, onPreferencesChange, project, onProjectChange, onClose }: Props) {
  const { t } = useTranslation();
  const updateProject = (updater: (project: Project) => Project) => onProjectChange?.(updater);
  const updateProjectSettings = (patch: Partial<Project['settings']>) => {
    updateProject((p) => ({ ...p, settings: { ...p.settings, ...patch } }));
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="modal-header">
          <h2 className="modal-title" id="settings-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Settings2 size={19} /> {t('Settings')}</h2>
          <button className="icon-btn" onClick={onClose} title={t('Close settings')}><X size={17} /></button>
        </div>
        <div className="modal-body settings-body">
          <section className="settings-section">
            <h3>{t('Application')}</h3>
            <div className="two-col">
              <div className="field">
                <label className="label" htmlFor="settings-language">{t('Language')}</label>
                <select id="settings-language" className="select" value={preferences.language} onChange={(e) => onPreferencesChange({ language: e.target.value as LanguagePreference })}>
                  <option value="system">{t('Use system language')}</option>
                  {LANGUAGES.map((language) => <option key={language.code} value={language.code}>{language.nativeName}</option>)}
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="settings-theme">{t('Theme')}</label>
                <select id="settings-theme" className="select" value={preferences.themeMode} onChange={(e) => onPreferencesChange({ themeMode: e.target.value as ThemeMode })}>
                  <option value="light">{t('Light')}</option>
                  <option value="dark">{t('Dark')}</option>
                  <option value="system">{t('Use system theme')}</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="settings-scale">{t('Interface scale')} — {preferences.interfaceScale}%</label>
              <input id="settings-scale" type="range" min="90" max="120" step="1" value={preferences.interfaceScale} onChange={(e) => onPreferencesChange({ interfaceScale: Number(e.target.value) })} />
            </div>
            <div className="settings-checks">
              <label><input type="checkbox" checked={preferences.highContrast} onChange={(e) => onPreferencesChange({ highContrast: e.target.checked })} /> {t('High contrast interface')}</label>
              <label><input type="checkbox" checked={preferences.reducedMotion} onChange={(e) => onPreferencesChange({ reducedMotion: e.target.checked })} /> {t('Reduce animations and motion')}</label>
              <label><input type="checkbox" checked={preferences.legibleFont} onChange={(e) => onPreferencesChange({ legibleFont: e.target.checked })} /> {t('Use increased-legibility interface font')}</label>
            </div>
            <p className="small muted">{t('Application preferences are stored locally in this browser and apply immediately.')}</p>
          </section>

          {project && onProjectChange && (
            <>
              <section className="settings-section">
                <h3>{t('Project information')}</h3>
                <div className="two-col">
                  <div className="field"><label className="label">{t('Title')}</label><input className="input" value={project.title} onChange={(e) => updateProject((p) => ({ ...p, title: e.target.value }))} /></div>
                  <div className="field"><label className="label">{t('Subtitle')}</label><input className="input" value={project.subtitle} onChange={(e) => updateProject((p) => ({ ...p, subtitle: e.target.value }))} /></div>
                </div>
                <div className="two-col">
                  <div className="field"><label className="label">{t('Author')}</label><input className="input" value={project.author} onChange={(e) => updateProject((p) => ({ ...p, author: e.target.value }))} /></div>
                  <div className="field"><label className="label">{t('Genre')}</label><input className="input" value={project.genre} onChange={(e) => updateProject((p) => ({ ...p, genre: e.target.value }))} /></div>
                </div>
                <div className="two-col">
                  <div className="field"><label className="label">{t('Draft version')}</label><input className="input" value={project.draftVersion} onChange={(e) => updateProject((p) => ({ ...p, draftVersion: e.target.value }))} /></div>
                  <div className="field"><label className="label">{t('Writing goal (words)')}</label><input className="input" type="number" min="0" step="100" value={project.writingGoalWords} onChange={(e) => updateProject((p) => ({ ...p, writingGoalWords: Math.max(0, Number(e.target.value) || 0) }))} /></div>
                </div>
              </section>

              <section className="settings-section">
                <h3>{t('Formatting and editor')}</h3>
                <div className="two-col">
                  <div className="field">
                    <label className="label">{t('Paper size')}</label>
                    <select className="select" value={project.settings.paperSize} onChange={(e) => updateProjectSettings({ paperSize: e.target.value as Project['settings']['paperSize'] })}>
                      <option value="letter">{t('US Letter')}</option>
                      <option value="a4">A4</option>
                    </select>
                  </div>
                  <div className="field">
                    <label className="label">{t('Formatting preset')}</label>
                    <select className="select" value={project.settings.preset} onChange={(e) => updateProjectSettings({ preset: e.target.value as Project['settings']['preset'] })}>
                      <option value="spec">{t('Spec screenplay')}</option>
                      <option value="shooting">{t('Shooting script')}</option>
                      <option value="television">{t('Television screenplay')}</option>
                      <option value="stage-play">{t('Stage play')}</option>
                      <option value="documentary">{t('Documentary script')}</option>
                      <option value="custom">{t('Custom screenplay')}</option>
                    </select>
                  </div>
                </div>
                <div className="two-col">
                  <div className="field">
                    <label className="label">{t('Editor font scale')} — {Math.round(project.settings.fontScale * 100)}%</label>
                    <input type="range" min="0.85" max="1.35" step="0.05" value={project.settings.fontScale} onChange={(e) => updateProjectSettings({ fontScale: Number(e.target.value) })} />
                  </div>
                  <div className="field">
                    <label className="label">{t('Editor line spacing')} — {project.settings.lineSpacing.toFixed(2)}</label>
                    <input type="range" min="1" max="1.65" step="0.05" value={project.settings.lineSpacing} onChange={(e) => updateProjectSettings({ lineSpacing: Number(e.target.value) })} />
                  </div>
                </div>
                <div className="settings-checks">
                  <label><input type="checkbox" checked={project.settings.sceneNumbering} onChange={(e) => updateProjectSettings({ sceneNumbering: e.target.checked })} /> {t('Show scene numbers in professional exports')}</label>
                  <label><input type="checkbox" checked={project.settings.syntaxHighlighting} onChange={(e) => updateProjectSettings({ syntaxHighlighting: e.target.checked })} /> {t('Enable editor syntax highlighting')}</label>
                  <label><input type="checkbox" checked={project.settings.typewriterScrolling} onChange={(e) => updateProjectSettings({ typewriterScrolling: e.target.checked })} /> {t('Typewriter scrolling keeps the active line centered')}</label>
                  <label><input type="checkbox" checked={project.settings.includeStructuralHeadingsInExport} onChange={(e) => updateProjectSettings({ includeStructuralHeadingsInExport: e.target.checked })} /> {t('Include act/sequence headings in exports')}</label>
                </div>
              </section>

              <section className="settings-section">
                <h3>{t('Hierarchy')}</h3>
                <div className="settings-checks">
                  {(['act', 'chapter', 'sequence', 'subscene'] as const).map((kind) => (
                    <label key={kind}>
                      <input
                        type="checkbox"
                        checked={project.hierarchyEnabled[kind]}
                        onChange={(e) => updateProject((p) => ({ ...p, hierarchyEnabled: { ...p.hierarchyEnabled, [kind]: e.target.checked } }))}
                      /> {t(HIERARCHY_LABELS[kind])}
                    </label>
                  ))}
                </div>
                <p className="small muted">{t('Disabled levels remain stored in the project but are hidden in the writing view.')}</p>
              </section>

              <section className="settings-section">
                <h3>{t('Keyboard behaviour')}</h3>
                {ENTER_ROWS.map((row) => (
                  <div className="settings-row" key={row.type}>
                    <span>{t(row.label)}</span>
                    <select
                      className="select"
                      value={project.settings.enterBehavior[row.type] ?? 'action'}
                      onChange={(e) => updateProject((p) => ({ ...p, settings: { ...p.settings, enterBehavior: { ...p.settings.enterBehavior, [row.type]: e.target.value as ElementType } } }))}
                    >
                      {ENTER_TARGETS.map((target) => <option key={target.type} value={target.type}>{t(target.label)}</option>)}
                    </select>
                  </div>
                ))}
              </section>
            </>
          )}
        </div>
        <div className="modal-footer"><button className="btn primary" onClick={onClose}>{t('Done')}</button></div>
      </div>
    </div>
  );
}
