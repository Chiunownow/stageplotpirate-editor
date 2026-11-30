import { useEffect, useRef } from 'react';
import { useEditor } from './store';
import { useAutosave, useGlobalShortcuts, useIsMobile, useIsTablet } from './lib/hooks';
import { installAgentApi } from './lib/agent';
import { TopBar } from './components/TopBar';
import { Toolbar } from './components/Toolbar';
import { Canvas } from './components/Canvas';
import { LeftPanel } from './components/LeftPanel';
import { PropertiesPanel } from './components/PropertiesPanel';
import { StatusBar } from './components/StatusBar';
import { MobileDock, MobileSheets } from './components/Mobile';
import { ContextMenu } from './components/ContextMenu';
import { ExportDialog } from './components/ExportDialog';
import { AgentDialog } from './components/AgentDialog';
import { HelpDialog } from './components/HelpDialog';
import { ConfirmDialog } from './components/ConfirmDialog';
import { PresetDialog } from './components/PresetDialog';
import { Toasts } from './components/Toasts';

export default function App() {
  const isMobile = useIsMobile();
  const isTablet = useIsTablet();
  const rightOpen = useEditor((s) => s.rightOpen);
  const docName = useEditor((s) => s.doc.name);

  useAutosave();
  useGlobalShortcuts();

  useEffect(() => {
    installAgentApi();
    void useEditor.getState().hydrateLibrary();
  }, []);

  useEffect(() => {
    document.title = `${docName || '未命名舞台'} · StagePlotPirate`;
  }, [docName]);

  const tabletActive = isTablet && !isMobile;
  const prevTablet = useRef(false);
  useEffect(() => {
    if (tabletActive && !prevTablet.current) {
      useEditor.getState().setRightOpen(false);
    }
    prevTablet.current = tabletActive;
  }, [tabletActive]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const st = useEditor.getState();
    if (params.get('reset') === '1') {
      try {
        localStorage.removeItem('stageplot:autosave:v1');
        localStorage.removeItem('stageplot:recent');
        localStorage.removeItem('stageplot:categoryOpen');
      } catch {
        /* ignore */
      }
      st.loadSample();
    }
    if (params.get('empty') === '1') st.newDocument();
    if (params.get('sample') === '1') st.loadSample();
    if (params.get('agent') === '1') st.openAgent();
    const exp = params.get('export');
    if (exp === 'png' || exp === 'pdf') st.openExport(exp);

    const docUrl = params.get('doc');
    if (docUrl) {
      fetch(docUrl)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((json) => {
          useEditor.getState().loadDocument(json, { fit: true });
          useEditor.getState().showToast(`已加载「${json?.name || '舞台文档'}」`, { tone: 'success' });
        })
        .catch((err) => {
          useEditor
            .getState()
            .showToast(`加载文档失败：${err instanceof Error ? err.message : String(err)}`, {
              tone: 'error',
              duration: 5000,
            });
        });
    }
  }, []);

  return (
    <div className={`app${isMobile ? ' mobile' : ''}`}>
      <TopBar />
      <div className="main">
        {!isMobile ? <LeftPanel /> : null}
        <div className="canvas-col">
          <Canvas />
          <Toolbar />
        </div>
        {!isMobile && (!isTablet || rightOpen) ? <PropertiesPanel /> : null}
      </div>
      <StatusBar />
      {isMobile ? <MobileDock /> : null}
      <MobileSheets />
      <ContextMenu />
      <ExportDialog />
      <AgentDialog />
      <HelpDialog />
      <ConfirmDialog />
      <PresetDialog />
      <Toasts />
    </div>
  );
}
