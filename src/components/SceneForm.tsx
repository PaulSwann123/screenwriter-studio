import { useMemo, useState } from 'react';
import { Clock, MapPin, Plus, X } from 'lucide-react';
import type { Project, SceneData } from '../types';
import { INT_EXT_OPTIONS, SCENE_COLORS, TIME_OPTIONS, flattenNodes, sceneHeading } from '../lib/screenplay';

export interface SceneFormValues {
  title: string;
  intExt: SceneData['intExt'];
  location: string;
  timeOfDay: string;
  characters: string;
  summary: string;
  color: string;
  status: SceneData['status'];
  estimatedDuration: number;
  parentId: string | null;
}

interface Props {
  project: Project;
  initialParentId?: string | null;
  onCancel: () => void;
  onCreate: (values: SceneFormValues, instant: boolean) => void;
}

export default function SceneForm({ project, initialParentId = null, onCancel, onCreate }: Props) {
  const [values, setValues] = useState<SceneFormValues>({
    title: '', intExt: 'INT.', location: '', timeOfDay: 'DAY', characters: '', summary: '', color: SCENE_COLORS[0],
    status: 'outline', estimatedDuration: 1, parentId: initialParentId,
  });
  const structuralParents = useMemo(() => flattenNodes(project.tree).filter((x) => !x.node.scene), [project.tree]);
  const locations = project.locations.map((l) => l.name);
  const preview = sceneHeading({ intExt: values.intExt, location: values.location, timeOfDay: values.timeOfDay });
  const update = <K extends keyof SceneFormValues>(key: K, value: SceneFormValues[K]) => setValues((v) => ({ ...v, [key]: value }));

  return (
    <div className="scene-form" data-testid="scene-form">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <strong>New scene</strong>
        <button className="icon-btn" onClick={onCancel} aria-label="Close scene form"><X size={16} /></button>
      </div>
      <div className="scene-form-grid">
        <div className="field wide">
          <label className="label">Scene title</label>
          <input className="input" value={values.title} onChange={(e) => update('title', e.target.value)} placeholder="Optional title" autoFocus />
        </div>
        <div className="field">
          <label className="label">Interior / exterior</label>
          <select className="select" value={values.intExt} onChange={(e) => update('intExt', e.target.value as SceneData['intExt'])}>
            {INT_EXT_OPTIONS.map((x) => <option key={x}>{x}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="label">Time</label>
          <select className="select" value={TIME_OPTIONS.includes(values.timeOfDay as typeof TIME_OPTIONS[number]) ? values.timeOfDay : 'CUSTOM'} onChange={(e) => update('timeOfDay', e.target.value === 'CUSTOM' ? '' : e.target.value)}>
            {TIME_OPTIONS.map((x) => <option key={x}>{x}</option>)}
            <option value="CUSTOM">Custom</option>
          </select>
          {!TIME_OPTIONS.includes(values.timeOfDay as typeof TIME_OPTIONS[number]) && <input className="input" style={{ marginTop: 5 }} value={values.timeOfDay} onChange={(e) => update('timeOfDay', e.target.value.toUpperCase())} placeholder="CUSTOM TIME" />}
        </div>
        <div className="field wide">
          <label className="label"><MapPin size={11} style={{ verticalAlign: -1 }} /> Location</label>
          <input className="input" list="known-locations" value={values.location} onChange={(e) => update('location', e.target.value)} placeholder="SCHOOL CORRIDOR" />
          <datalist id="known-locations">{locations.map((x) => <option key={x} value={x} />)}</datalist>
        </div>
        <div className="field">
          <label className="label"><Clock size={11} style={{ verticalAlign: -1 }} /> Duration (min)</label>
          <input className="input" type="number" min={0.25} step={0.25} value={values.estimatedDuration} onChange={(e) => update('estimatedDuration', Number(e.target.value) || 1)} />
        </div>
        <div className="field">
          <label className="label">Status</label>
          <select className="select" value={values.status} onChange={(e) => update('status', e.target.value as SceneData['status'])}>
            <option value="outline">Outline</option><option value="draft">Draft</option><option value="revision">Revision</option><option value="locked">Locked</option><option value="complete">Complete</option>
          </select>
        </div>
        <div className="field wide">
          <label className="label">Characters present</label>
          <input className="input" value={values.characters} onChange={(e) => update('characters', e.target.value)} placeholder="DANIEL, MAYA" list="known-characters" />
          <datalist id="known-characters">{project.characters.map((x) => <option key={x.id} value={x.screenplayName} />)}</datalist>
        </div>
        <div className="field">
          <label className="label">Colour</label>
          <div className="color-row" style={{ marginTop: 6 }}>
            {SCENE_COLORS.map((color) => <button key={color} className={`color-swatch ${values.color === color ? 'active' : ''}`} style={{ background: color }} onClick={() => update('color', color)} aria-label={`Scene colour ${color}`} />)}
          </div>
        </div>
        <div className="field">
          <label className="label">Parent section</label>
          <select className="select" value={values.parentId ?? ''} onChange={(e) => update('parentId', e.target.value || null)}>
            <option value="">Screenplay root</option>
            {structuralParents.map(({ node, parents }) => <option key={node.id} value={node.id}>{'—'.repeat(parents.length)} {node.title}</option>)}
          </select>
        </div>
        <div className="field full">
          <label className="label">Scene summary</label>
          <textarea className="textarea" value={values.summary} onChange={(e) => update('summary', e.target.value)} placeholder="What happens in this scene?" rows={2} />
        </div>
      </div>
      <div className="small muted" style={{ fontFamily: 'var(--font-script)', margin: '8px 0 12px' }}>{preview}</div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button className="btn" onClick={() => onCreate(values, true)}><Plus size={15} /> Create instantly</button>
        <button className="btn primary" onClick={() => onCreate(values, false)}><Plus size={15} /> Create scene</button>
      </div>
    </div>
  );
}
