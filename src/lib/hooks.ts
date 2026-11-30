import { useEffect, useRef, useState } from 'react';
import { useEditor } from '../store';
import { moveItemBy } from './geometry';
import { downloadDocumentJson } from './export';

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  );
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export function useIsMobile(): boolean {
  return useMediaQuery('(max-width: 860px)');
}

export function useIsTablet(): boolean {
  return useMediaQuery('(max-width: 1180px)');
}

export function useAutosave(): void {
  const doc = useEditor((s) => s.doc);
  const warned = useRef(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem('stageplot:autosave:v1', JSON.stringify(doc));
      } catch {
        if (!warned.current) {
          warned.current = true;
          useEditor.getState().showToast('自动保存失败：本地存储空间不足', { tone: 'error', duration: 4000 });
        }
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [doc]);
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function nudgeSelection(dx: number, dy: number): void {
  const st = useEditor.getState();
  if (!st.selection.length) return;
  const sel = new Set(st.selection);
  st.mutate(
    (doc) => ({
      ...doc,
      items: doc.items.map((item) =>
        sel.has(item.id) && !item.locked && item.visible ? moveItemBy(item, dx, dy) : item,
      ),
    }),
    { history: false },
  );
}

export function useGlobalShortcuts(): void {
  useEffect(() => {
    let nudgeOpen = false;
    let nudgeTimer: number | null = null;

    const endNudgeSoon = () => {
      if (nudgeTimer !== null) window.clearTimeout(nudgeTimer);
      nudgeTimer = window.setTimeout(() => {
        nudgeTimer = null;
        if (nudgeOpen) {
          nudgeOpen = false;
          const st = useEditor.getState();
          if (st.batchSnapshot) st.endBatch();
        }
      }, 450);
    };

    const beginNudge = () => {
      const st = useEditor.getState();
      if (!nudgeOpen) {
        nudgeOpen = true;
        st.beginBatch();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const st = useEditor.getState();
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key;
      const lower = key.toLowerCase();

      if (st.confirmState) {
        if (key === 'Escape') {
          e.preventDefault();
          st.closeConfirm();
        }
        return;
      }
      if (st.exportOpen || st.agentOpen || st.helpOpen) return;
      if (st.editing) return; // inline editor handles its own keys

      if (key === ' ' && !isTypingTarget(e.target)) {
        if (!st.spaceDown) st.setSpaceDown(true);
        e.preventDefault();
        return;
      }
      if (isTypingTarget(e.target)) return;

      if (mod) {
        switch (lower) {
          case 'z':
            e.preventDefault();
            if (e.shiftKey) st.redo();
            else st.undo();
            return;
          case 'y':
            e.preventDefault();
            st.redo();
            return;
          case 'a':
            e.preventDefault();
            st.selectAll();
            return;
          case 'c':
            e.preventDefault();
            void st.copySelection();
            return;
          case 'x':
            e.preventDefault();
            void st.cutSelection();
            return;
          case 'v':
            e.preventDefault();
            void st.pasteFromSystem();
            return;
          case 'd':
            e.preventDefault();
            st.duplicateSelection();
            return;
          case 'g':
            e.preventDefault();
            if (e.shiftKey) st.ungroupSelection();
            else st.groupSelection();
            return;
          case 's':
            e.preventDefault();
            downloadDocumentJson(st.doc);
            st.showToast('已保存 JSON 文件', { tone: 'success' });
            return;
          case 'e':
            e.preventDefault();
            st.openExport('png');
            return;
          case 'l': {
            e.preventDefault();
            if (!st.selection.length) return;
            const selected = st.doc.items.filter((i) => st.selection.includes(i.id));
            const locked = e.shiftKey ? false : !selected.every((i) => i.locked);
            st.lockItems(st.selection, locked);
            st.showToast(locked ? '已锁定' : '已解锁', { tone: 'success' });
            return;
          }
          case '0':
            e.preventDefault();
            st.fitView();
            return;
          case '1':
            e.preventDefault();
            st.actualSize();
            return;
          case '=':
          case '+':
            e.preventDefault();
            st.zoomBy(1.2);
            return;
          case '-':
            e.preventDefault();
            st.zoomBy(1 / 1.2);
            return;
          case ']': {
            e.preventDefault();
            st.orderSelection(e.shiftKey ? 'forward' : 'front');
            return;
          }
          case '[': {
            e.preventDefault();
            st.orderSelection(e.shiftKey ? 'backward' : 'back');
            return;
          }
          case '}':
            e.preventDefault();
            st.orderSelection('forward');
            return;
          case '{':
            e.preventDefault();
            st.orderSelection('backward');
            return;
          default:
            break;
        }
        return;
      }

      if (key === 'Delete' || key === 'Backspace') {
        if (st.selection.length) {
          e.preventDefault();
          st.deleteSelection();
        }
        return;
      }
      if (key === 'Escape') {
        if (st.contextMenu) {
          st.setContextMenu(null);
        } else if (st.selection.length) {
          st.clearSelection();
        }
        return;
      }
      if (key === 'F2' || key === 'Enter') {
        if (st.selection.length === 1) {
          const item = st.doc.items.find((i) => i.id === st.selection[0]);
          if (item) {
            e.preventDefault();
            st.startEditing(item.id, item.type === 'text' ? 'text' : 'label');
          }
        }
        return;
      }
      if (key === '?') {
        e.preventDefault();
        st.openHelp('shortcuts');
        return;
      }
      if (key.startsWith('Arrow')) {
        if (!st.selection.length) return;
        e.preventDefault();
        beginNudge();
        const step = e.shiftKey ? 10 : 1;
        if (key === 'ArrowLeft') nudgeSelection(-step, 0);
        else if (key === 'ArrowRight') nudgeSelection(step, 0);
        else if (key === 'ArrowUp') nudgeSelection(0, -step);
        else if (key === 'ArrowDown') nudgeSelection(0, step);
        endNudgeSoon();
        return;
      }
      if (lower === 'v') st.setTool('select');
      else if (lower === 'h') st.setTool('hand');
      else if (lower === 't') st.setTool('text');
      else if (lower === 'r') st.setTool('rect');
      else if (lower === 'o') st.setTool('ellipse');
      else if (lower === 'l') st.setTool('line');
      else if (lower === 'a') st.setTool('arrow');
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') useEditor.getState().setSpaceDown(false);
    };
    const onBlur = () => {
      useEditor.getState().setSpaceDown(false);
      if (nudgeOpen) {
        nudgeOpen = false;
        const st = useEditor.getState();
        if (st.batchSnapshot) st.endBatch();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      if (nudgeTimer !== null) window.clearTimeout(nudgeTimer);
    };
  }, []);
}
