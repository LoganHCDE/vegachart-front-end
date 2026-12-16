// Dynamically adjust code output height to align columns by showing more/less lines
/** Prevents adjustCodeOutputHeight ↔ adjustCodeFiller feedback loops (Monaco stack overflow / marker errors). */
let vcAdjustCodeOutputDepth = 0;
const VC_MAX_FILLER_LINES = 120;

function adjustCodeFiller() {
  try {
    const host = document.querySelector('#code-output-container .code-host');
    if (!host) return;

    // Monaco editor mode
    if (window.monacoEditor && host.id === 'monaco-editor') {
      const editor = window.monacoEditor;
      const model = editor.getModel && editor.getModel();
      if (!model) return;
      try {
        if (typeof window.vcClearMonacoSearchDecorations === 'function') {
          window.vcClearMonacoSearchDecorations();
        }
      } catch (_) {}
      // Determine line height from editor options or fallback
      let lineH = 18;
      try {
        if (window.monaco && window.monaco.editor && editor.getOption) {
          const opt = editor.getOption(window.monaco.editor.EditorOption.lineHeight);
          if (typeof opt === 'number' && opt > 0) lineH = opt;
        }
      } catch (_) {}
      if (!lineH || !(lineH > 0)) {
        const cs = window.getComputedStyle(host);
        const lh = parseFloat(cs.lineHeight);
        if (lh && lh > 0) lineH = lh;
        else lineH = 18;
      }

      const lastLine = model.getLineCount();
      const lastTop = editor.getTopForLineNumber(lastLine);
      const lastBottom = lastTop + lineH;
      let viewportHeight = 0;
      try {
        viewportHeight = editor.getLayoutInfo().height;
      } catch (_) {
        viewportHeight = host.clientHeight;
      }
      const diffPx = Math.round(viewportHeight - lastBottom);
      const rawDesired = diffPx > 6 ? Math.max(0, Math.ceil(diffPx / lineH)) : 0;
      const desired = Math.min(rawDesired, VC_MAX_FILLER_LINES);

      // Count trailing blank lines
      let trailing = 0;
      for (let i = lastLine; i >= 1; i--) {
        const txt = model.getLineContent(i);
        if ((txt || '').trim() === '') trailing++;
        else break;
      }
      const recorded = parseInt(host.dataset.fillerCount || '0', 10) || 0;
      const owned = Math.min(recorded, trailing);
      const newCount = desired;
      const delta = newCount - owned;
      if (delta !== 0) {
        if (delta > 0) {
          const insertAtLine = model.getLineCount();
          const insertAtCol = model.getLineMaxColumn(insertAtLine);
          model.pushEditOperations(
            [],
            [
              {
                range: new window.monaco.Range(insertAtLine, insertAtCol, insertAtLine, insertAtCol),
                text: '\n'.repeat(delta),
                forceMoveMarkers: true,
              },
            ],
            () => null,
          );
        } else {
          const remove = Math.min(-delta, Math.max(0, trailing));
          if (remove > 0) {
            const endLine = model.getLineCount();
            const startLine = Math.max(1, endLine - remove + 1);
            const startCol = 1;
            const endCol = model.getLineMaxColumn(endLine);
            model.pushEditOperations(
              [],
              [
                {
                  range: new window.monaco.Range(startLine, startCol, endLine, endCol),
                  text: '',
                  forceMoveMarkers: true,
                },
              ],
              () => null,
            );
          }
        }
        host.dataset.fillerCount = String(Math.max(0, newCount));
      }
      return;
    }

    // Textarea fallback
    if (host.tagName === 'TEXTAREA') {
      const ta = host;
      const hostH = ta.clientHeight;
      const contentH = ta.scrollHeight;
      const diff = Math.round(hostH - contentH);
      let lineH = parseFloat(getComputedStyle(ta).lineHeight);
      if (!lineH || !(lineH > 0)) lineH = 18;
      const desired = diff > 12 ? Math.max(0, Math.ceil(diff / lineH)) : 0;

      const recorded = parseInt(ta.dataset.fillerCount || '0', 10) || 0;
      const lines = (ta.value || '').split('\n');
      let trailing = 0;
      for (let i = lines.length - 1; i >= 0; i--) {
        if ((lines[i] || '').trim() === '') trailing++;
        else break;
      }
      const owned = Math.min(recorded, trailing);
      const delta = desired - owned;
      if (delta > 0) {
        ta.value = (ta.value || '') + '\n'.repeat(delta);
      } else if (delta < 0) {
        const remove = Math.min(-delta, Math.max(0, trailing));
        if (remove > 0) {
          ta.value = lines.slice(0, Math.max(0, lines.length - remove)).join('\n');
        }
      }
      ta.dataset.fillerCount = String(Math.max(0, desired));
    }
  } catch (_) {}
}

// Pass force === true to align even when the columns are already within the 8px tolerance.
function adjustCodeOutputHeight(force) {
  if (vcAdjustCodeOutputDepth > 0) return;
  vcAdjustCodeOutputDepth++;
  try {
    const left = document.getElementById('left-col');
    const right = document.getElementById('right-col');
    const codeComp = document.getElementById('code-output-component');
    const host = document.querySelector('#code-output-container .code-host');
    if (!left || !right || !codeComp || !host) return;

    // Only adjust on side-by-side layout
    // Two-column only when width >= md breakpoint and aspect ratio is wider than 6:5
    const wideEnough = window.matchMedia('(min-width: 768px)').matches;
    const wideAspect = window.matchMedia('(min-aspect-ratio: 6/5)').matches;
    const notFallbackNarrow = !document.documentElement.classList.contains('ar-narrow');
    const twoCol = wideEnough && wideAspect && notFallbackNarrow;
    if (!twoCol) {
      // Reset to base height on mobile/stacked
      const base = parseFloat(host.dataset.baseHeight || '580');
      host.style.height = base + 'px';
      if (window.monacoEditor) window.monacoEditor.layout();
      // Still add filler so the editor area doesn't have blank space
      adjustCodeFiller();
      return;
    }

    // Compute bottoms for entire columns
    const leftBottom = left.getBoundingClientRect().bottom;
    const rightBottom = right.getBoundingClientRect().bottom;
    const diff = Math.round(leftBottom - rightBottom);

    // Guardrails
    const base = parseFloat(host.dataset.baseHeight || '580');
    const minH = Math.max(300, base - 200); // don't go too small
    const maxH = base + 800; // cap growth

    if (Math.abs(diff) < 8 && force !== true) {
      adjustCodeFiller();
      return;
    } // close enough, but ensure filler

    const currentH = parseFloat(getComputedStyle(host).height) || base;
    let nextH = currentH + diff; // grow or shrink to match
    nextH = Math.max(minH, Math.min(maxH, nextH));
    host.style.height = nextH + 'px';
    if (window.monacoEditor) window.monacoEditor.layout();
    // After sizing, add filler lines if needed so the editor shows numbered blanks, not empty space
    adjustCodeFiller();
  } catch (_) {
  } finally {
    vcAdjustCodeOutputDepth--;
  }
}

// Recalculate on load/resize and when collapsing sections
window.addEventListener('load', () =>
  setTimeout(() => {
    adjustCodeOutputHeight();
    adjustCodeFiller();
  }, 0),
);
window.addEventListener('resize', () => requestAnimationFrame(adjustCodeOutputHeight));
document.addEventListener('click', (e) => {
  if (e.target.closest('.component-header')) {
    // Wait for transition
    setTimeout(adjustCodeOutputHeight, 520);
  }
});
// Web fonts can swap in after the first pass and shift the left column by a few pixels,
// which the tolerance above would otherwise leave uncorrected. Align once after they load.
if (document.fonts && document.fonts.ready) {
  window.addEventListener('load', () =>
    document.fonts.ready.then(() => requestAnimationFrame(() => adjustCodeOutputHeight(true))),
  );
}
// Also re-run after short delay to catch async layout shifts
setTimeout(adjustCodeOutputHeight, 300);

// Observe size changes in columns/code component for reactive adjustment
if (window.ResizeObserver) {
  const ro = new ResizeObserver(() => {
    requestAnimationFrame(adjustCodeOutputHeight);
  });
  const left = document.getElementById('left-col');
  const right = document.getElementById('right-col');
  const codeComp = document.getElementById('code-output-component');
  left && ro.observe(left);
  right && ro.observe(right);
  codeComp && ro.observe(codeComp);
}
