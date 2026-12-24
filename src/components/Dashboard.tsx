import { useMemo, useRef, useState } from 'react';
import { Archive, Clapperboard, Clock3, Download, FilePlus2, Film, FolderOpen, Import, Pin, PinOff, Plus, RotateCcw, Settings2, Trash2, X } from 'lucide-react';
import type { Project, ProjectType } from '../types';
import { calculateStats, projectSummary } from '../lib/screenplay';
import type { RecoveryRecord } from '../lib/storage';
import { useTranslation } from '../lib/i18n';

interface Props {
  projects: Project[];
  recovery: RecoveryRecord | null;
  onCreateProject: (options: { title: string; author: string; genre: string; type: ProjectType; coverColor: string }) => void;
  onOpenProject: (project: Project) => void;
  onImportFile: (file: File) => void;
  onTogglePin: (project: Project) => void;
  onToggleArchive: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  onRecover: (recovery: RecoveryRecord) => void;
  onDismissRecovery: () => void;
  onOpenSettings: () => void;
}

const PROJECT_TYPES: Array<{ type: ProjectType; label: string; description: string }> = [
  { type: 'feature-film', label: 'Feature film', description: '90–120 page theatrical screenplay' },
  { type: 'short-film', label: 'Short film', description: 'Compact festival-ready screenplay' },
  { type: 'television-episode', label: 'Television episode', description: 'Episodic broadcast or streaming script' },
  { type: 'television-series', label: 'Television series', description: 'Series pilot and episode planning' },
  { type: 'documentary', label: 'Documentary', description: 'Interview and narration structure' },
  { type: 'animated-film', label: 'Animated film', description: 'Visual action-forward screenplay' },
  { type: 'stage-play', label: 'Stage play', description: 'Theatrical formatting preset' },
  { type: 'audio-drama', label: 'Audio drama', description: 'Sound and dialogue-led script' },
  { type: 'youtube-video', label: 'YouTube video script', description: 'Online video screenplay' },
  { type: 'commercial', label: 'Commercial', description: 'Short-form advertising script' },
  { type: 'music-video', label: 'Music video', description: 'Visual and musical sequence script' },
  { type: 'film-trailer', label: 'Film trailer', description: 'Trailer beats and title cards' },
  { type: 'blank-screenplay', label: 'Blank screenplay', description: 'Start with one clean scene' },
  { type: 'custom-template', label: 'Custom template', description: 'A flexible project structure' },
];

const COVERS = ['#2563eb', '#7c3aed', '#0f766e', '#b45309', '#be123c', '#334155'];

export default function Dashboard(props: Props) {
  const { t } = useTranslation();
  const [wizard, setWizard] = useState(false);
  const [type, setType] = useState<ProjectType>('feature-film');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('');
  const [coverColor, setCoverColor] = useState(COVERS[0]);
  const [showArchived, setShowArchived] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const summaries = useMemo(() => props.projects.map(projectSummary), [props.projects]);
  const visibleProjects = props.projects.filter((p) => showArchived ? p.archived : !p.archived);
  const pinned = visibleProjects.filter((p) => p.pinned);
  const recent = visibleProjects.filter((p) => !p.pinned).sort((a, b) => b.updatedAt - a.updatedAt);

  const create = () => {
    props.onCreateProject({ title: title.trim() || t('Untitled Screenplay'), author, genre, type, coverColor });
    setWizard(false);
    setTitle(''); setAuthor(''); setGenre(''); setType('feature-film'); setCoverColor(COVERS[0]);
  };

  const card = (project: Project) => {
    const summary = summaries.find((s) => s.id === project.id);
    const stats = calculateStats(project);
    const projectType = PROJECT_TYPES.find((item) => item.type === project.type);
    return (
      <div className="project-card" key={project.id}>
        <button className="project-cover" style={{ '--cover': project.coverColor, width: '100%', border: 0, textAlign: 'left' } as React.CSSProperties} onClick={() => props.onOpenProject(project)}>
          {project.title}
        </button>
        <div className="project-body">
          <div className="project-title-row">
            <div>
              <h3 className="project-title">{project.title}</h3>
              <div className="project-meta">{projectType ? t(projectType.label) : project.type} {project.genre ? `• ${project.genre}` : ''}</div>
              <div className="project-meta">{project.author || t('Unknown author')} • {new Date(project.updatedAt).toLocaleDateString()}</div>
            </div>
            <button className="icon-btn" onClick={() => props.onTogglePin(project)} title={project.pinned ? t('Unpin project') : t('Pin project')}>{project.pinned ? <PinOff size={16} /> : <Pin size={16} />}</button>
          </div>
          <div className="project-stats">
            <div className="stat-chip"><strong>{summary?.scenes ?? stats.scenes}</strong><span>{t('scenes')}</span></div>
            <div className="stat-chip"><strong>{summary?.pages ?? stats.pages}</strong><span>{t('pages')}</span></div>
            <div className="stat-chip"><strong>{summary?.runtime ?? stats.runtime}m</strong><span>{t('runtime')}</span></div>
            <div className="stat-chip"><strong>{project.draftVersion.split(' ')[0]}</strong><span>{t('draft')}</span></div>
          </div>
          <div className="progress-track"><div className="progress-fill" style={{ width: `${summary?.progress ?? 0}%` }} /></div>
          <div className="small muted" style={{ marginTop: 5 }}>{summary?.progress ?? 0}{t('% of current writing goal')}</div>
          <div className="card-actions">
            <button className="btn small primary" onClick={() => props.onOpenProject(project)}><FolderOpen size={13} /> {t('Open')}</button>
            <button className="btn small" onClick={() => props.onToggleArchive(project)}><Archive size={13} /> {project.archived ? t('Unarchive') : t('Archive')}</button>
            <button className="btn small danger" onClick={() => props.onDeleteProject(project)} aria-label={t('Delete')}><Trash2 size={13} /></button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="dashboard">
      <div className="dashboard-inner">
        <div className="hero">
          <div>
            <div className="brand" style={{ marginBottom: 18 }}><span className="brand-mark">S</span> {t('Screenwriter Studio')}</div>
            <h1>{t('Write screenplays')}<br />{t('with structure.')}</h1>
            <p>{t('A local-first professional screenplay workspace combining a modern writing surface, code-editor-inspired hierarchy, and industry-standard formatting.')}</p>
          </div>
          <div className="dashboard-actions">
            <button className="btn primary" onClick={() => setWizard(true)}><Plus size={16} /> {t('New project')}</button>
            <button className="btn" onClick={() => fileRef.current?.click()}><Import size={16} /> {t('Import screenplay')}</button>
            <button className="btn" onClick={props.onOpenSettings}><Settings2 size={16} /> {t('Settings')}</button>
            <input ref={fileRef} type="file" accept=".fountain,.txt,.spproj,.json" style={{ display: 'none' }} onChange={(e) => { const file = e.target.files?.[0]; if (file) props.onImportFile(file); e.currentTarget.value = ''; }} />
          </div>
        </div>

        {props.recovery && (
          <div className="project-card" style={{ marginBottom: 20, borderColor: 'var(--warning)' }}>
            <div className="project-body" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <RotateCcw size={24} color="var(--warning)" />
              <div style={{ flex: 1 }}>
                <strong>{t('Recover unsaved project')}</strong>
                <div className="small muted">{props.recovery.project.title} — {t('autosaved')} {new Date(props.recovery.savedAt).toLocaleString()}</div>
              </div>
              <button className="btn primary" onClick={() => props.onRecover(props.recovery!)}>{t('Recover')}</button>
              <button className="btn" onClick={props.onDismissRecovery}>{t('Dismiss')}</button>
            </div>
          </div>
        )}

        <div className="section-title"><span>{t('Pinned projects')}</span><span>{pinned.length}</span></div>
        {pinned.length ? <div className="project-grid">{pinned.map(card)}</div> : <div className="small muted">{t('Pin frequently used projects to keep them here.')}</div>}

        <div className="section-title"><span>{showArchived ? t('Archived projects') : t('Recent projects')}</span><button className="btn small" onClick={() => setShowArchived((v) => !v)}>{showArchived ? t('Show active') : t('Show archived')}</button></div>
        {visibleProjects.length ? <div className="project-grid">{recent.map(card)}</div> : (
          <div className="empty-state project-card"><Clapperboard size={42} /><h3>{showArchived ? t('No archived projects') : t('No projects yet')}</h3><p>{t('Create a screenplay from a template or import an existing Fountain/text project.')}</p><button className="btn primary" onClick={() => setWizard(true)}><FilePlus2 size={15} /> {t('Create your first project')}</button></div>
        )}

        <div className="section-title"><span>{t('Template library')}</span><span>{PROJECT_TYPES.length} {t('templates')}</span></div>
        <div className="template-grid">
          {PROJECT_TYPES.map((template) => (
            <button className="template-card" key={template.type} onClick={() => { setType(template.type); setWizard(true); }}>
              <Film size={17} color="var(--accent)" />
              <strong style={{ display: 'block', margin: '7px 0 3px' }}>{t(template.label)}</strong>
              <span className="small muted">{t(template.description)}</span>
            </button>
          ))}
        </div>
      </div>

      {wizard && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setWizard(false); }}>
          <div className="modal">
            <div className="modal-header"><h2 className="modal-title">{t('Create new project')}</h2><button className="icon-btn" onClick={() => setWizard(false)} aria-label={t('Close')}><X size={17} /></button></div>
            <div className="modal-body">
              <div className="two-col">
                <div className="field"><label className="label">{t('Project title')}</label><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('Untitled Screenplay')} autoFocus /></div>
                <div className="field"><label className="label">{t('Author')}</label><input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder={t('Your name')} /></div>
              </div>
              <div className="two-col">
                <div className="field"><label className="label">{t('Genre')}</label><input className="input" value={genre} onChange={(e) => setGenre(e.target.value)} placeholder={t('Drama, thriller, comedy…')} /></div>
                <div className="field"><label className="label">{t('Cover colour')}</label><div className="color-row" style={{ marginTop: 6 }}>{COVERS.map((color) => <button key={color} className={`color-swatch ${coverColor === color ? 'active' : ''}`} style={{ background: color }} onClick={() => setCoverColor(color)} aria-label={color} />)}</div></div>
              </div>
              <div className="field">
                <label className="label">{t('Project template')}</label>
                <div className="template-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', maxHeight: 300, overflow: 'auto', paddingRight: 4 }}>
                  {PROJECT_TYPES.map((template) => (
                    <button className="template-card" key={template.type} style={type === template.type ? { borderColor: 'var(--accent)', background: 'var(--accent-soft)' } : undefined} onClick={() => setType(template.type)}>
                      <strong style={{ display: 'block', marginBottom: 3 }}>{t(template.label)}</strong>
                      <span className="small muted">{t(template.description)}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="small muted"><Clock3 size={12} style={{ verticalAlign: -2 }} /> {t('The wizard creates a local structured project. No account or network connection is required.')}</div>
            </div>
            <div className="modal-footer"><button className="btn" onClick={() => setWizard(false)}>{t('Cancel')}</button><button className="btn primary" onClick={create}><Download size={15} style={{ transform: 'rotate(180deg)' }} /> {t('Create project')}</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
