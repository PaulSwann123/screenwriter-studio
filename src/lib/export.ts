import type { ElementType, Project, ScreenplayElement } from '../types';
import { walkNodes } from './screenplay';

const esc = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function classFor(type: ElementType): string {
  return `el el-${type}`;
}

function renderElement(el: ScreenplayElement, displayText?: string): string {
  if (el.type === 'page-break') return '<div class="manual-page-break"></div>';
  const text = esc(displayText ?? el.text).replace(/\n/g, '<br/>');
  return `<div class="${classFor(el.type)}">${text || '&nbsp;'}</div>`;
}

export function screenplayHtml(project: Project, options: { titlePage?: boolean; includeNotes?: boolean } = {}): string {
  const chunks: string[] = [];
  walkNodes(project.tree, (node) => {
    if (!node.scene) {
      if (project.settings.includeStructuralHeadingsInExport) {
        chunks.push(`<div class="structural structural-${node.kind}">${esc(node.kind.toUpperCase())} ${node.number}: ${esc(node.title.toUpperCase())}</div>`);
      }
      return;
    }
    const elements = [...node.scene.elements].sort((a, b) => a.order - b.order);
    for (const el of elements) {
      const isPrivateNote = el.type.includes('note') || el.type === 'production-note';
      if (isPrivateNote && !options.includeNotes) continue;
      const display = el.type === 'scene-heading' && project.settings.sceneNumbering ? `${node.scene.number}. ${el.text}` : undefined;
      chunks.push(renderElement(el, display));
    }
  });
  const titlePage = options.titlePage === false ? '' : `
    <section class="title-page">
      <div class="title-block">
        <h1>${esc(project.title.toUpperCase())}</h1>
        ${project.subtitle ? `<h2>${esc(project.subtitle)}</h2>` : ''}
        <p class="written-by">written by</p>
        <p class="author">${esc(project.author || 'Unknown Author')}</p>
        <p class="draft">${esc(project.draftVersion)} — ${new Date(project.updatedAt).toLocaleDateString()}</p>
      </div>
      <div class="contact">${esc(project.author || '')}</div>
    </section>
    <div class="manual-page-break"></div>`;
  return `${titlePage}<main class="screenplay-pages">${chunks.join('\n')}</main>`;
}

export function printableDocument(project: Project, options: { titlePage?: boolean; includeNotes?: boolean } = {}): string {
  const paper = project.settings.paperSize === 'a4' ? 'A4' : 'letter';
  return `<!doctype html><html><head><meta charset="utf-8"/><title>${esc(project.title)}</title><style>
    @page { size: ${paper}; margin: 1in 1in 1in 1.5in; @bottom-right { content: counter(page) "."; font-family: "Courier New", monospace; font-size: 12pt; } }
    * { box-sizing: border-box; }
    body { margin: 0; background: white; color: black; font-family: "Courier Prime", "Courier New", Courier, monospace; font-size: 12pt; line-height: 1.15; }
    .title-page { height: 9in; position: relative; page-break-after: always; }
    .title-block { position: absolute; top: 2.7in; left: 0; width: 100%; text-align: center; }
    .title-block h1 { font-size: 18pt; letter-spacing: .08em; margin: 0 0 1rem; font-weight: bold; }
    .title-block h2 { font-size: 12pt; margin: 0 0 1rem; font-weight: normal; }
    .written-by { margin-top: 2rem; }
    .author { font-weight: bold; }
    .draft { margin-top: 2rem; }
    .contact { position: absolute; bottom: 0; left: 0; white-space: pre-wrap; }
    .manual-page-break { page-break-after: always; }
    .screenplay-pages { counter-reset: page; }
    .el { margin: 0 0 .85em 0; white-space: pre-wrap; page-break-inside: avoid; }
    .el-scene-heading { font-weight: bold; text-transform: uppercase; margin-top: 1.5em; page-break-after: avoid; }
    .el-action, .el-general, .el-scene-description, .el-flashback, .el-flashforward, .el-dream-sequence, .el-montage, .el-series-of-shots, .el-intercut, .el-time-jump, .el-slow-motion, .el-freeze-frame { width: 100%; }
    .el-character, .el-voice-over, .el-off-screen, .el-off-camera { margin-left: 2.2in; width: 3.4in; text-transform: uppercase; margin-bottom: 0; page-break-after: avoid; }
    .el-dialogue, .el-dual-dialogue { margin-left: 1.45in; width: 3.3in; margin-top: 0; }
    .el-parenthetical { margin-left: 1.8in; width: 2.8in; margin-top: 0; margin-bottom: 0; page-break-after: avoid; }
    .el-transition { text-align: right; text-transform: uppercase; }
    .el-shot, .el-camera-direction { text-transform: uppercase; }
    .el-title, .el-subtitle, .el-opening-credits, .el-closing-credits, .el-title-card, .el-on-screen-text { text-align: center; }
    .structural { font-weight: bold; text-align: center; margin: 2em 0 1em; }
    .el-production-note, .el-directors-note, .el-writers-note, .el-continuity-note { border: 1px solid #999; padding: .3em; }
    @media print { .no-print { display: none; } }
  </style></head><body>${screenplayHtml(project, options)}<script>window.addEventListener('load',()=>setTimeout(()=>window.print(),150));</script></body></html>`;
}

export function openPrintExport(project: Project, options: { titlePage?: boolean; includeNotes?: boolean } = {}): void {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '900px';
  iframe.style.height = '1100px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const documentInFrame = iframe.contentDocument;
  if (!documentInFrame || !iframe.contentWindow) {
    iframe.remove();
    const win = window.open('', '_blank', 'width=900,height=1100');
    if (!win) {
      alert('The print preview could not be opened by this browser.');
      return;
    }
    win.document.open();
    win.document.write(printableDocument(project, options));
    win.document.close();
    return;
  }

  let cleanedUp = false;
  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    iframe.remove();
  };
  iframe.contentWindow.addEventListener('afterprint', cleanup, { once: true });
  window.setTimeout(cleanup, 60_000);

  documentInFrame.open();
  documentInFrame.write(printableDocument(project, options));
  documentInFrame.close();
}

export function htmlExport(project: Project, options: { titlePage?: boolean; includeNotes?: boolean } = {}): string {
  return printableDocument(project, options).replace(/<script>.*?<\/script>/s, '');
}
