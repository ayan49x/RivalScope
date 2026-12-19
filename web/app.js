/* ==========================================================================
   Signal Room — Interactive Frontend Controller
   Zero external dependencies | Reverse-proxy safe | Resilient error handling
   ========================================================================== */
(() => {
  'use strict';

  /* ---------- Utilities & Safe DOM Helpers ---------- */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const BASE_PREFIX = (() => {
    const p = window.location.pathname || '/';
    if (p === '/') return '';
    return p.endsWith('/') ? p.slice(0, -1) : p.replace(/\/[^/]*$/, '');
  })();

  const apiUrl = (path) => {
    const clean = path.startsWith('/') ? path : `/${path}`;
    return `${BASE_PREFIX}${clean}`;
  };

  const esc = (val) =>
    String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeNum = (val, fallback = 0) => {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  };

  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const SIGNAL_TYPES = [
    { key: 'hiring_signal', label: 'Hiring', color: '#2ee6c5', soft: 'rgba(46,230,197,0.16)' },
    { key: 'messaging_shift', label: 'Messaging', color: '#818cf8', soft: 'rgba(129,140,248,0.16)' },
    { key: 'feature_launch', label: 'Feature', color: '#f59e0b', soft: 'rgba(245,158,11,0.16)' },
    { key: 'pricing_change', label: 'Pricing', color: '#fb7185', soft: 'rgba(251,113,133,0.16)' },
  ];

  const TYPE_MAP = Object.fromEntries(SIGNAL_TYPES.map((t) => [t.key, t]));

  const STAGE_META = {
    ingest: {
      title: 'Ingest',
      short: 'Intake raw events',
      desc: 'Loads competitor hiring, messaging, feature, and pricing signals from fixtures or live feeds and validates schemas.',
    },
    retain_timestamped: {
      title: 'Retain',
      short: 'Write to memory bank',
      desc: 'Persists every event into the competitor’s dedicated Hindsight memory bank with exact occurred_on timestamps.',
    },
    recall_multi_strategy: {
      title: 'Recall',
      short: 'Multi-strategy fetch',
      desc: 'Retrieves relevant historical evidence across 180 days using semantic, temporal, and entity-scoped recall.',
    },
    reflect_synthesis: {
      title: 'Reflect',
      short: 'Causal synthesis',
      desc: 'Synthesizes cross-month patterns linking leading hiring/messaging indicators to subsequent launches and pricing shifts.',
    },
    brief_generation: {
      title: 'Brief',
      short: 'Grounded output',
      desc: 'Generates the executive brief, diffing blind spots against the 7-day baseline with grounded citations.',
    },
  };

  const DEFAULT_TRACE = Object.keys(STAGE_META).map((step) => ({
    step,
    status: 'pending',
    duration_ms: 0,
    bank_id: null,
  }));

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Application State ---------- */
  const state = {
    data: null,
    allEvidence: [],
    controllers: {},
    chartMode: 'bar', // 'bar' | 'line'
    enabledTypes: new Set(SIGNAL_TYPES.map((t) => t.key)),
    scrubMonth: 6, // 1..6 cumulative window
    selectedMonth: null, // { year, month_number, label } for click-to-inspect filter
    hoveredMonthIdx: -1,
    activePipeIdx: -1,
    selectedPipeStep: null,
    lastTrace: DEFAULT_TRACE,
    replaying: false,
    replayTimer: null,
    chartHitboxes: [],
    searchQuery: '',
    tourOpen: false,
    tourStep: -1,
    tourAutoRunning: false,
    tourTimer: null,
    lastKpis: { signals: 0, blindSpots: 0, citations: 0 },
  };

  /* ---------- Networking ---------- */
  const call = async (key, path, options = {}) => {
    state.controllers[key]?.abort();
    const controller = new AbortController();
    state.controllers[key] = controller;
    const url = apiUrl(path);
    const sep = url.includes('?') ? '&' : '?';
    try {
      const res = await fetch(`${url}${sep}_=${Date.now()}`, {
        ...options,
        signal: controller.signal,
      });
      if (!res.ok) {
        let detail = '';
        try {
          const text = await res.text();
          try {
            const parsed = JSON.parse(text);
            detail = parsed.detail || parsed.error || text;
          } catch {
            detail = text;
          }
        } catch {
          detail = res.statusText || 'Unexpected error';
        }
        throw new Error(`${res.status} — ${detail || 'Request failed'}`);
      }
      return await res.json();
    } finally {
      if (state.controllers[key] === controller) delete state.controllers[key];
    }
  };

  const clearError = () => {
    const el = $('#error');
    if (!el) return;
    el.classList.add('hidden');
    el.innerHTML = '';
  };

  const showError = (err, context = 'API request failed') => {
    const el = $('#error');
    if (!el) return;
    const msg = err?.message || String(err || 'Unknown error');
    el.innerHTML = `
      <div class="error-content">
        <span class="error-title">⚠ ${esc(context)}</span>
        <span>${esc(msg)}. Confirm the FastAPI server is running and try again.</span>
      </div>
      <div class="error-actions">
        <button type="button" class="btn btn-sm btn-ghost" id="err-retry">Retry</button>
        <button type="button" class="btn btn-icon" id="err-dismiss" aria-label="Dismiss error">✕</button>
      </div>
    `;
    el.classList.remove('hidden');
    $('#err-dismiss')?.addEventListener('click', clearError);
    $('#err-retry')?.addEventListener('click', () => {
      clearError();
      if ($('#competitor')?.value) {
        runCompare();
      } else {
        boot();
      }
    });
  };

  const safe = async (fn, context) => {
    try {
      return await fn();
    } catch (e) {
      if (e?.name !== 'AbortError') {
        console.warn('[Signal Room]', context || 'Error', e);
        showError(e, context);
      }
      return undefined;
    }
  };

  const debounce = (fn, ms) => {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  };

  /* ---------- Animated Count-Up ---------- */
  const animateNumber = (el, from, to, suffix = '', duration = 520) => {
    if (!el) return;
    if (prefersReducedMotion || from === to) {
      el.textContent = `${to}${suffix}`;
      return;
    }
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = Math.round(from + (to - from) * eased);
      el.textContent = `${val}${suffix}`;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  /* ---------- Date Helpers ---------- */
  const parseDate = (iso) => {
    if (!iso || typeof iso !== 'string') return null;
    const parts = iso.slice(0, 10).split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  };

  const daysBetween = (earlierIso, laterIso) => {
    const a = parseDate(earlierIso);
    const b = parseDate(laterIso);
    if (!a || !b) return null;
    return Math.max(0, Math.round((b.getTime() - a.getTime()) / 86400000));
  };

  const monthTagFor = (iso) => {
    const d = parseDate(iso);
    if (!d) return '';
    return `${MONTH_NAMES[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(-2)}`;
  };

  const bankFromTrace = (trace) => {
    if (!Array.isArray(trace)) return null;
    return trace.find((t) => t && t.bank_id)?.bank_id || null;
  };

  /* ---------- Loading Skeletons ---------- */
  const renderCompareSkeleton = () => {
    const skel = `
      <div class="skeleton skel-line" style="width:92%"></div>
      <div class="skeleton skel-line" style="width:74%"></div>
      <div class="skeleton skel-block"></div>
      <div class="skeleton skel-block"></div>
    `;
    if ($('#weekly')) $('#weekly').innerHTML = skel;
    if ($('#memory')) $('#memory').innerHTML = skel;
  };

  const renderEvidenceSkeleton = () => {
    if ($('#evidence')) {
      $('#evidence').innerHTML = Array.from({ length: 4 })
        .map(() => `<div class="skeleton skel-block" style="height:78px"></div>`)
        .join('');
    }
  };

  /* ---------- Pipeline Visualizer ---------- */
  const updateBankBadges = (bankId) => {
    const label = bankId || '—';
    const headerChip = $('#header-bank-chip');
    if (headerChip && bankId) {
      $('#header-bank-id').textContent = bankId;
      headerChip.classList.remove('hidden');
    }
    if ($('#pipeline-bank')) $('#pipeline-bank').textContent = `Bank: ${label}`;
    if ($('#evidence-bank')) $('#evidence-bank').textContent = label;
    if ($('#reflect-bank')) $('#reflect-bank').textContent = `bank: ${label}`;
  };

  const setPipelineDetail = (stepKey, item) => {
    const detail = $('#pipeline-detail-text');
    if (!detail) return;
    if (!stepKey) {
      detail.textContent =
        'Click any stage above to inspect its role in turning raw competitive signals into grounded long-term memory.';
      return;
    }
    const meta = STAGE_META[stepKey] || {
      title: stepKey.replaceAll('_', ' '),
      desc: 'Pipeline execution stage.',
    };
    const extra = [];
    if (item?.status) extra.push(`status: ${item.status}`);
    if (item?.duration_ms != null) extra.push(`${item.duration_ms}ms`);
    if (item?.bank_id) extra.push(`bank: ${item.bank_id}`);
    detail.innerHTML = `<strong>${esc(meta.title)}:</strong> ${esc(meta.desc)}${
      extra.length ? ` <span style="font-family:var(--font-mono);color:var(--teal);font-size:11.5px;">[${esc(extra.join(' · '))}]</span>` : ''
    }`;
  };

  const renderPipeline = (traceInput, activeIdx = -1) => {
    const container = $('#pipeline');
    if (!container) return;
    const trace = Array.isArray(traceInput) && traceInput.length ? traceInput : DEFAULT_TRACE;
    state.lastTrace = trace;
    state.activePipeIdx = activeIdx;

    const totalMs = trace.reduce((sum, x) => sum + safeNum(x?.duration_ms, 0), 0);
    const bank = bankFromTrace(trace);
    updateBankBadges(bank);
    if ($('#pipeline-latency')) {
      $('#pipeline-latency').textContent =
        activeIdx >= 0 ? 'Status: running…' : totalMs > 0 ? `Latency: ${totalMs} ms` : 'Latency: —';
    }

    container.innerHTML = trace
      .map((item, i) => {
        const key = item?.step || `step_${i}`;
        const meta = STAGE_META[key] || {
          title: key.replaceAll('_', ' '),
          short: 'Pipeline stage',
          desc: '',
        };
        const isActive = i === activeIdx;
        const isDone = activeIdx >= 0 ? i < activeIdx : item?.status === 'complete';
        const statusCls = isActive ? 'active' : isDone ? 'complete' : 'pending';
        const selectedCls = state.selectedPipeStep === key ? 'selected' : '';
        const icon = isActive ? '●' : isDone ? '✓' : '○';
        const timing = isActive
          ? 'running…'
          : isDone
          ? `${safeNum(item?.duration_ms, 1)} ms`
          : item?.status || 'pending';

        const nodeHtml = `
          <button type="button" role="listitem" class="pipe-node ${statusCls} ${selectedCls}" data-step="${esc(key)}" data-idx="${i}">
            <div class="pipe-node-top">
              <span class="pipe-step-idx">0${i + 1}</span>
              <span class="pipe-status-icon" aria-hidden="true">${icon}</span>
            </div>
            <div class="pipe-label">${esc(meta.title)}</div>
            <div class="pipe-sub">${esc(meta.short)}</div>
            <div class="pipe-foot">
              <span>${esc(timing)}</span>
              <span>${isDone ? 'OK' : isActive ? 'LIVE' : ''}</span>
            </div>
          </button>
        `;

        if (i === trace.length - 1) return nodeHtml;
        const lineCls = isActive || (activeIdx >= 0 && i === activeIdx - 1)
          ? 'flowing'
          : isDone
          ? 'done'
          : '';
        return `${nodeHtml}<div class="pipe-connector" aria-hidden="true"><div class="pipe-line ${lineCls}"></div><span class="pipe-arrow">▸</span></div>`;
      })
      .join('');

    $$('#pipeline .pipe-node').forEach((btn) => {
      btn.addEventListener('click', () => {
        const step = btn.dataset.step;
        const idx = Number(btn.dataset.idx);
        state.selectedPipeStep = step;
        $$('#pipeline .pipe-node').forEach((n) => n.classList.remove('selected'));
        btn.classList.add('selected');
        setPipelineDetail(step, trace[idx]);
      });
    });
  };

  const animatePipelineSweep = async (trace, stepDelayMs = 150) => {
    const list = Array.isArray(trace) && trace.length ? trace : DEFAULT_TRACE;
    if (prefersReducedMotion) {
      renderPipeline(list, -1);
      return;
    }
    for (let i = 0; i < list.length; i++) {
      renderPipeline(list, i);
      setPipelineDetail(list[i].step, { ...list[i], status: 'running' });
      await new Promise((r) => setTimeout(r, stepDelayMs));
    }
    renderPipeline(list, -1);
    const last = list[list.length - 1];
    if (last) setPipelineDetail(last.step, last);
  };

  /* ---------- Interactive Legend & Month Scrubber ---------- */
  const renderTimelineLegend = () => {
    const el = $('#timeline-legend');
    if (!el) return;
    el.innerHTML = SIGNAL_TYPES.map((t) => {
      const on = state.enabledTypes.has(t.key);
      return `
        <button type="button" class="legend-pill ${on ? '' : 'off'}" data-type-toggle="${t.key}" aria-pressed="${on}">
          <span class="legend-dot" style="background:${t.color};box-shadow:0 0 8px ${t.color}66"></span>
          <span>${esc(t.label)}</span>
        </button>
      `;
    }).join('');

    $$('#timeline-legend .legend-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.typeToggle;
        if (state.enabledTypes.has(key) && state.enabledTypes.size > 1) {
          state.enabledTypes.delete(key);
        } else {
          state.enabledTypes.add(key);
        }
        renderTimelineLegend();
        drawTimeline(state.data?.monthly_series || []);
      });
    });
  };

  const syncScrubberUi = () => {
    const slider = $('#month-scrubber');
    const readout = $('#scrub-readout');
    const resetBtn = $('#scrub-reset');
    if (slider) slider.value = String(state.scrubMonth);

    if (readout) {
      if (state.selectedMonth) {
        readout.textContent = `Inspecting ${state.selectedMonth.label}`;
      } else if (state.scrubMonth >= 6) {
        readout.textContent = 'All 6 months';
      } else {
        readout.textContent = `Cumulative Months 1 → ${state.scrubMonth}`;
      }
    }
    if (resetBtn) {
      resetBtn.classList.toggle('hidden', state.scrubMonth >= 6 && !state.selectedMonth);
    }

    const pills = $('#month-pills');
    if (pills) {
      const series = Array.isArray(state.data?.monthly_series) ? state.data.monthly_series : [];
      pills.innerHTML = series
        .map((m, i) => {
          const isSelected =
            state.selectedMonth &&
            state.selectedMonth.year === m.year &&
            state.selectedMonth.month_number === m.month_number;
          const isInWindow = !state.selectedMonth && i < state.scrubMonth;
          return `<button type="button" class="month-pill ${isSelected || isInWindow ? 'active' : ''}" data-month-idx="${i}" title="${esc(m.month)} (${esc(MONTH_NAMES[(m.month_number || 1) - 1])} ${esc(m.year || '')})">M${i + 1}</button>`;
        })
        .join('');

      $$('#month-pills .month-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.monthIdx);
          const item = series[idx];
          if (!item) return;
          toggleSelectedMonth(item);
        });
      });
    }
  };

  const toggleSelectedMonth = (monthItem) => {
    if (
      state.selectedMonth &&
      state.selectedMonth.year === monthItem.year &&
      state.selectedMonth.month_number === monthItem.month_number
    ) {
      state.selectedMonth = null;
    } else {
      const shortName = MONTH_NAMES[(safeNum(monthItem.month_number, 1) - 1 + 12) % 12];
      state.selectedMonth = {
        year: monthItem.year,
        month_number: monthItem.month_number,
        label: `${monthItem.month} (${shortName} '${String(monthItem.year || '').slice(-2)})`,
      };
    }
    syncScrubberUi();
    drawTimeline(state.data?.monthly_series || []);
    renderEvidenceFeed();
  };

  /* ---------- Interactive High-DPI Canvas Timeline Chart ---------- */
  const roundRect = (ctx, x, y, w, h, r) => {
    const rad = Math.min(r, w / 2, h / 2);
    if (w <= 0 || h <= 0) return;
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  };

  const drawTimeline = (rawSeries) => {
    const canvas = $('#timeline');
    if (!canvas) return;
    const series = Array.isArray(rawSeries) ? rawSeries : [];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(280, rect.width || canvas.clientWidth || 560);
    const cssH = 230;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const pad = { top: 20, right: 20, bottom: 44, left: 38 };
    const plotW = cssW - pad.left - pad.right;
    const plotH = cssH - pad.top - pad.bottom;

    if (!series.length) {
      ctx.fillStyle = 'rgba(156,176,201,0.6)';
      ctx.font = '13px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No timeline signals available yet', cssW / 2, cssH / 2);
      ctx.restore();
      return;
    }

    const activeTypes = SIGNAL_TYPES.filter((t) => state.enabledTypes.has(t.key));
    const totals = series.map((m) =>
      activeTypes.reduce((sum, t) => sum + safeNum(m?.counts?.[t.key], 0), 0)
    );
    const maxVal = Math.max(
      2,
      state.chartMode === 'bar'
        ? Math.max(...totals, 1)
        : Math.max(
            ...series.flatMap((m) => activeTypes.map((t) => safeNum(m?.counts?.[t.key], 0))),
            1
          )
    );
    const yMax = Math.ceil(maxVal * 1.18);
    const ySteps = Math.min(4, yMax);

    // Subtle horizontal gridlines & Y ticks
    ctx.strokeStyle = 'rgba(148, 179, 214, 0.12)';
    ctx.lineWidth = 1;
    ctx.font = '11px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = 'rgba(130, 152, 180, 0.8)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= ySteps; i++) {
      const val = Math.round((yMax / ySteps) * i);
      const y = pad.top + plotH - (val / yMax) * plotH;
      ctx.beginPath();
      ctx.setLineDash(i === 0 ? [] : [3, 4]);
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();
      ctx.fillText(String(val), pad.left - 8, y);
    }
    ctx.setLineDash([]);

    const stepW = plotW / series.length;
    state.chartHitboxes = [];

    // Highlight hovered or selected column backdrop
    series.forEach((m, i) => {
      const cx = pad.left + i * stepW + stepW / 2;
      const xStart = pad.left + i * stepW;
      const isSelected =
        state.selectedMonth &&
        state.selectedMonth.year === m.year &&
        state.selectedMonth.month_number === m.month_number;
      const isHovered = state.hoveredMonthIdx === i;

      if (isSelected || isHovered) {
        ctx.fillStyle = isSelected ? 'rgba(46, 230, 197, 0.11)' : 'rgba(148, 179, 214, 0.08)';
        roundRect(ctx, xStart + 4, pad.top - 4, stepW - 8, plotH + 8, 8);
        ctx.fill();
        if (isSelected) {
          ctx.strokeStyle = 'rgba(46, 230, 197, 0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      state.chartHitboxes.push({ idx: i, x0: xStart, x1: xStart + stepW, cx, item: m });
    });

    if (state.chartMode === 'bar') {
      const barW = Math.min(46, Math.max(18, stepW * 0.56));
      series.forEach((m, i) => {
        const cx = pad.left + i * stepW + stepW / 2;
        const bx = cx - barW / 2;
        const isDimmed = state.selectedMonth
          ? !(
              state.selectedMonth.year === m.year &&
              state.selectedMonth.month_number === m.month_number
            )
          : i >= state.scrubMonth;

        let cursorY = pad.top + plotH;
        ctx.save();
        if (isDimmed) ctx.globalAlpha = 0.24;

        let stackedTotal = 0;
        activeTypes.forEach((t) => {
          const val = safeNum(m?.counts?.[t.key], 0);
          if (val <= 0) return;
          stackedTotal += val;
          const segH = Math.max(4, (val / yMax) * plotH);
          const y = cursorY - segH;

          const grad = ctx.createLinearGradient(0, y, 0, cursorY);
          grad.addColorStop(0, t.color);
          grad.addColorStop(1, `${t.color}b8`);
          ctx.fillStyle = grad;
          roundRect(ctx, bx, y + 1.5, barW, Math.max(2, segH - 2.5), 5);
          ctx.fill();
          cursorY = y;
        });

        if (stackedTotal > 0) {
          ctx.fillStyle = 'rgba(238, 244, 251, 0.9)';
          ctx.font = 'bold 11px "JetBrains Mono", ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(String(stackedTotal), cx, cursorY - 4);
        }
        ctx.restore();
      });
    } else {
      // Smooth trend lines per signal type
      activeTypes.forEach((t) => {
        const pts = series.map((m, i) => {
          const val = safeNum(m?.counts?.[t.key], 0);
          const x = pad.left + i * stepW + stepW / 2;
          const y = pad.top + plotH - (val / yMax) * plotH;
          return { x, y, val, dimmed: i >= state.scrubMonth };
        });

        if (pts.length < 1) return;

        // Subtle area gradient
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pad.top + plotH);
        pts.forEach((p, idx) => {
          if (idx === 0) ctx.lineTo(p.x, p.y);
          else {
            const prev = pts[idx - 1];
            const mx = (prev.x + p.x) / 2;
            ctx.bezierCurveTo(mx, prev.y, mx, p.y, p.x, p.y);
          }
        });
        ctx.lineTo(pts[pts.length - 1].x, pad.top + plotH);
        ctx.closePath();
        const areaGrad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
        areaGrad.addColorStop(0, `${t.color}36`);
        areaGrad.addColorStop(1, `${t.color}00`);
        ctx.fillStyle = areaGrad;
        ctx.fill();

        // Stroke curve
        ctx.beginPath();
        pts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else {
            const prev = pts[idx - 1];
            const mx = (prev.x + p.x) / 2;
            ctx.bezierCurveTo(mx, prev.y, mx, p.y, p.x, p.y);
          }
        });
        ctx.strokeStyle = t.color;
        ctx.lineWidth = 2.4;
        ctx.shadowColor = t.color;
        ctx.shadowBlur = 8;
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Data points
        pts.forEach((p, idx) => {
          ctx.beginPath();
          ctx.globalAlpha = p.dimmed ? 0.25 : 1;
          ctx.arc(p.x, p.y, state.hoveredMonthIdx === idx ? 5 : 3.4, 0, Math.PI * 2);
          ctx.fillStyle = '#07101c';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = t.color;
          ctx.stroke();
        });
        ctx.restore();
      });
    }

    // X-axis labels
    series.forEach((m, i) => {
      const cx = pad.left + i * stepW + stepW / 2;
      const isActive =
        (state.selectedMonth &&
          state.selectedMonth.year === m.year &&
          state.selectedMonth.month_number === m.month_number) ||
        state.hoveredMonthIdx === i;
      const mShort = MONTH_NAMES[(safeNum(m?.month_number, 1) - 1 + 12) % 12];
      const yrShort = String(m?.year || '').slice(-2);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `${isActive ? '700' : '600'} 11.5px Inter, system-ui, sans-serif`;
      ctx.fillStyle = isActive ? '#eef4fb' : 'rgba(156, 176, 201, 0.85)';
      ctx.fillText(`M${i + 1}`, cx, pad.top + plotH + 9);
      ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = isActive ? '#2ee6c5' : 'rgba(108, 128, 154, 0.85)';
      ctx.fillText(`${mShort} '${yrShort}`, cx, pad.top + plotH + 24);
    });

    ctx.restore();
  };

  const bindTimelineInteractions = () => {
    const canvas = $('#timeline');
    const tip = $('#timeline-tooltip');
    const stage = $('#timeline-stage');
    if (!canvas || !tip || !stage) return;

    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const hit = state.chartHitboxes.find((h) => x >= h.x0 && x <= h.x1);
      if (!hit) {
        if (state.hoveredMonthIdx !== -1) {
          state.hoveredMonthIdx = -1;
          drawTimeline(state.data?.monthly_series || []);
        }
        tip.classList.add('hidden');
        return;
      }

      if (state.hoveredMonthIdx !== hit.idx) {
        state.hoveredMonthIdx = hit.idx;
        drawTimeline(state.data?.monthly_series || []);
      }

      const item = hit.item || {};
      const mShort = MONTH_NAMES[(safeNum(item.month_number, 1) - 1 + 12) % 12];
      const rows = SIGNAL_TYPES.filter((t) => state.enabledTypes.has(t.key))
        .map((t) => {
          const val = safeNum(item?.counts?.[t.key], 0);
          return `<div class="tt-row"><span class="tt-label"><span class="legend-dot" style="background:${t.color}"></span>${esc(t.label)}</span><strong>${val}</strong></div>`;
        })
        .join('');
      const total = SIGNAL_TYPES.filter((t) => state.enabledTypes.has(t.key)).reduce(
        (sum, t) => sum + safeNum(item?.counts?.[t.key], 0),
        0
      );

      tip.innerHTML = `
        <div class="tt-head">${esc(item.month || `Month ${hit.idx + 1}`)} · ${esc(mShort)}<span>${total} total</span></div>
        ${rows}
        <div class="tt-hint">Click bar to filter Evidence drawer</div>
      `;
      tip.classList.remove('hidden');

      const stageW = stage.clientWidth;
      const leftPos = Math.min(Math.max(12, hit.cx + 14), stageW - 190);
      tip.style.left = `${leftPos}px`;
      tip.style.top = '14px';
    });

    canvas.addEventListener('mouseleave', () => {
      state.hoveredMonthIdx = -1;
      tip.classList.add('hidden');
      drawTimeline(state.data?.monthly_series || []);
    });

    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const hit = state.chartHitboxes.find((h) => x >= h.x0 && x <= h.x1);
      if (hit?.item) toggleSelectedMonth(hit.item);
    });
  };

  /* ---------- Before vs. After Hindsight Comparison Chart ---------- */
  const renderComparisonChart = (payload) => {
    const metrics = payload?.comparison_metrics || {};
    const baseline = payload?.baseline_7_day || {};
    const totalSignals = Math.max(
      safeNum(metrics.signals_analyzed, safeNum(payload?.hindsight_6_month?.signal_count, 0)),
      0
    );
    const seenSignals = Math.max(safeNum(baseline.signal_count, 0), 0);
    const blindSpots = Math.max(safeNum(metrics.blind_spots_count, totalSignals - seenSignals), 0);
    const citations = Math.max(safeNum(metrics.grounded_citations_count, totalSignals), 0);
    const daysWithout = safeNum(metrics?.context_window_days?.without_hindsight, 7);
    const daysWith = safeNum(metrics?.context_window_days?.with_hindsight, 180);

    const baseCoverage = totalSignals > 0 ? Math.round((seenSignals / totalSignals) * 100) : 0;
    const memCoverage = totalSignals > 0 ? 100 : 0;

    const deltaBadge = $('#compare-delta-badge');
    if (deltaBadge) {
      deltaBadge.textContent = metrics.improvement_delta || `+${blindSpots} signals recovered`;
    }

    // Dual-arc SVG visibility donut
    const r = 36;
    const c = 2 * Math.PI * r;
    const memDash = (memCoverage / 100) * c;
    const baseDash = (baseCoverage / 100) * c;
    const donutWrap = $('#compare-donut-wrap');
    if (donutWrap) {
      donutWrap.innerHTML = `
        <svg class="donut-svg" viewBox="0 0 96 96" aria-label="Trajectory coverage ring">
          <circle cx="48" cy="48" r="${r}" fill="none" stroke="rgba(148,179,214,0.12)" stroke-width="10"/>
          <circle cx="48" cy="48" r="${r}" fill="none" stroke="#2ee6c5" stroke-width="10"
            stroke-linecap="round"
            stroke-dasharray="${memDash.toFixed(1)} ${c.toFixed(1)}"
            transform="rotate(-90 48 48)"/>
          <circle cx="48" cy="48" r="24" fill="none" stroke="rgba(251,113,133,0.15)" stroke-width="7"/>
          <circle cx="48" cy="48" r="24" fill="none" stroke="#fb7185" stroke-width="7"
            stroke-linecap="round"
            stroke-dasharray="${((baseCoverage / 100) * (2 * Math.PI * 24)).toFixed(1)} ${(2 * Math.PI * 24).toFixed(1)}"
            transform="rotate(-90 48 48)"/>
          <text x="48" y="46" text-anchor="middle" fill="#eef4fb" font-size="13" font-weight="800" font-family="JetBrains Mono, monospace">${memCoverage}%</text>
          <text x="48" y="59" text-anchor="middle" fill="#8292a8" font-size="7.5" font-weight="600">VS ${baseCoverage}%</text>
        </svg>
        <div class="coverage-copy">
          <span class="coverage-title">Trajectory Visibility</span>
          <div class="coverage-stat">
            <span class="cov-coral">${baseCoverage}%</span>
            <span class="cov-arrow">→</span>
            <span class="cov-teal">${memCoverage}%</span>
          </div>
          <p class="coverage-note">7-day snapshot sees <strong>${seenSignals}</strong> of <strong>${totalSignals}</strong> signals; Hindsight retains all <strong>${totalSignals}</strong>.</p>
        </div>
      `;
    }

    const rows = [
      {
        label: 'Memory Horizon',
        delta: `${(daysWith / Math.max(1, daysWithout)).toFixed(1)}×`,
        withoutVal: daysWithout,
        withVal: daysWith,
        withoutLabel: `${daysWithout}d`,
        withLabel: `${daysWith}d`,
        max: Math.max(daysWith, 1),
        tip: 'Days of competitor history available during analysis.',
      },
      {
        label: 'Signals Retained',
        delta: `+${Math.max(0, totalSignals - seenSignals)}`,
        withoutVal: seenSignals,
        withVal: totalSignals,
        withoutLabel: String(seenSignals),
        withLabel: String(totalSignals),
        max: Math.max(totalSignals, 1),
        tip: 'Timestamped competitive signals included in brief generation.',
      },
      {
        label: 'Blind Spots Caught',
        delta: `${blindSpots} caught`,
        withoutVal: 0,
        withVal: blindSpots,
        withoutLabel: '0',
        withLabel: String(blindSpots),
        max: Math.max(totalSignals, blindSpots, 1),
        tip: 'Older leading indicators missed by the 7-day baseline but recovered by Hindsight.',
      },
      {
        label: 'Grounded Citations',
        delta: `+${Math.max(0, citations - seenSignals)}`,
        withoutVal: seenSignals,
        withVal: citations,
        withoutLabel: String(seenSignals),
        withLabel: String(citations),
        max: Math.max(citations, totalSignals, 1),
        tip: 'Evidence-backed claims linked directly to stored competitor events.',
      },
    ];

    const barsEl = $('#compare-bars');
    if (barsEl) {
      barsEl.innerHTML = rows
        .map((r) => {
          const wWithout = Math.max(r.withoutVal > 0 ? 4 : 0, Math.round((r.withoutVal / r.max) * 100));
          const wWith = Math.max(r.withVal > 0 ? 6 : 0, Math.round((r.withVal / r.max) * 100));
          return `
            <div class="cmp-row" title="${esc(r.tip)}">
              <div class="cmp-row-head">
                <strong>${esc(r.label)}</strong>
                <span class="cmp-row-delta">${esc(r.delta)}</span>
              </div>
              <div class="dual-bar">
                <span class="dual-bar-label">7-day</span>
                <div class="dual-bar-track"><div class="dual-bar-fill fill-coral" style="width:${wWithout}%"></div></div>
                <span class="dual-bar-val coral">${esc(r.withoutLabel)}</span>
              </div>
              <div class="dual-bar">
                <span class="dual-bar-label">Hindsight</span>
                <div class="dual-bar-track"><div class="dual-bar-fill fill-teal" style="width:${wWith}%"></div></div>
                <span class="dual-bar-val teal">${esc(r.withLabel)}</span>
              </div>
            </div>
          `;
        })
        .join('');
    }
  };

  /* ---------- Signal Card Builder ---------- */
  const buildSignalCard = (s, opts = {}) => {
    const type = s?.signal_type || 'hiring_signal';
    const occurred = s?.occurred_on || '';
    const summary = s?.summary || 'Signal recorded.';
    const source = s?.source || 'fixture';
    const conf = Math.min(1, Math.max(0, safeNum(s?.confidence, 0.8)));
    const confPct = Math.round(conf * 100);
    const diffBadge = opts.diff === 'missed'
      ? `<span class="diff-pill diff-missed">MISSED${opts.daysEarlier != null ? ` · −${opts.daysEarlier}d` : ''}</span>`
      : opts.diff === 'seen'
      ? `<span class="diff-pill diff-seen">SEEN</span>`
      : '';
    const extraCls = opts.diff === 'missed'
      ? 'signal-missed'
      : opts.diff === 'seen'
      ? 'signal-seen'
      : opts.clickable
      ? 'signal-clickable'
      : '';
    const mLabel = monthTagFor(occurred);

    return `
      <div class="signal ${extraCls}" ${opts.clickable ? `data-sig-summary="${esc(summary)}" data-sig-type="${esc(type)}" data-sig-date="${esc(occurred)}" title="Click to ask Reflect about this signal"` : ''}>
        <div class="signal-top">
          <div class="signal-badges">
            <span class="tag ${esc(type)}">${esc(type)}</span>
            ${diffBadge}
          </div>
          <time datetime="${esc(occurred)}">${esc(occurred)}</time>
        </div>
        <p>${esc(summary)}</p>
        ${
          opts.showMeta
            ? `<div class="signal-meta">
                <span>${esc(source)}${mLabel ? ` · ${esc(mLabel)}` : ''}${s?.competitor ? ` · ${esc(s.competitor)}` : ''}</span>
                <span class="conf-meter" title="Confidence score">
                  <span class="conf-track"><span class="conf-fill" style="width:${confPct}%"></span></span>
                  <span>${confPct}%</span>
                </span>
              </div>`
            : ''
        }
      </div>
    `;
  };

  /* ---------- Render Main Dashboard ---------- */
  const render = () => {
    const payload = state.data;
    if (!payload) return;

    const baseline = payload.baseline_7_day || {};
    const without = payload.without_hindsight || {};
    const withMem = payload.with_hindsight || {};
    const hindsight = payload.hindsight_6_month || {};
    const metrics = payload.comparison_metrics || {};
    const series = Array.isArray(payload.monthly_series) ? payload.monthly_series : [];
    const trace = Array.isArray(payload.stage_trace) ? payload.stage_trace : DEFAULT_TRACE;

    // KPIs with count-up
    const sigCount = safeNum(metrics.signals_analyzed, safeNum(hindsight.signal_count, 0));
    const blindCount = safeNum(
      metrics.blind_spots_count,
      Array.isArray(without.missed_signals) ? without.missed_signals.length : 0
    );
    const citeCount = safeNum(metrics.grounded_citations_count, sigCount);
    const dWithout = safeNum(metrics?.context_window_days?.without_hindsight, 7);
    const dWith = safeNum(metrics?.context_window_days?.with_hindsight, 180);

    if ($('#kpi-horizon')) $('#kpi-horizon').textContent = `${dWithout}d → ${dWith}d`;
    animateNumber($('#kpi-signals'), state.lastKpis.signals, sigCount);
    animateNumber($('#kpi-blindspots'), state.lastKpis.blindSpots, blindCount);
    animateNumber($('#kpi-citations'), state.lastKpis.citations, citeCount);
    state.lastKpis = { signals: sigCount, blindSpots: blindCount, citations: citeCount };

    if ($('#kpi-delta-sub')) {
      $('#kpi-delta-sub').textContent = metrics.improvement_delta || `+${blindCount} signals recovered`;
    }
    if ($('#weekly-window-badge')) $('#weekly-window-badge').textContent = `${dWithout}d window`;
    if ($('#memory-window-badge')) $('#memory-window-badge').textContent = `${dWith}d memory`;

    // Side-by-side: Without Hindsight
    const recentSignals = Array.isArray(baseline.signals) ? baseline.signals : [];
    const missedSignals = Array.isArray(without.missed_signals) ? without.missed_signals : [];
    const latestDate = [...recentSignals, ...missedSignals]
      .map((s) => s?.occurred_on)
      .filter(Boolean)
      .sort()
      .pop();

    const seenPct = sigCount > 0 ? Math.round((recentSignals.length / sigCount) * 100) : 0;
    const missedPct = Math.max(0, 100 - seenPct);

    if ($('#weekly')) {
      $('#weekly').innerHTML = `
        <p class="panel-summary">${esc(without.summary || baseline.executive_summary || '7-day snapshot shows only recent events.')}</p>
        <div class="panel-stat-row">
          <span class="stat-chip stat-chip-coral">${safeNum(baseline.signal_count, recentSignals.length)} of ${sigCount} signals seen (${seenPct}%)</span>
          <span class="diff-pill diff-missed">${missedSignals.length} BLIND SPOTS</span>
        </div>
        <div class="gap-meter" aria-label="Coverage gap meter">
          <div class="gap-seen" style="width:${seenPct}%"></div>
          <div class="gap-missed" style="width:${missedPct}%"></div>
        </div>
        <div class="gap-caption">
          <span>Visible (${seenPct}%)</span>
          <span>Invisible to 7-day baseline (${missedPct}%)</span>
        </div>

        ${
          recentSignals.length
            ? `<div class="panel-subhead"><span>Visible in 7-day window</span><span>${recentSignals.length}</span></div>
               <div class="missed-list" style="max-height:140px">${recentSignals
                 .map((s) => buildSignalCard(s, { diff: 'seen' }))
                 .join('')}</div>`
            : ''
        }

        <div class="panel-subhead"><span>Missed blind spots</span><span>${missedSignals.length} hidden</span></div>
        <div class="missed-list">
          ${
            missedSignals.length
              ? missedSignals
                  .map((s) =>
                    buildSignalCard(s, {
                      diff: 'missed',
                      daysEarlier: latestDate ? daysBetween(s?.occurred_on, latestDate) : null,
                    })
                  )
                  .join('')
              : '<div class="empty-state">No missed signals detected in this window.</div>'
          }
        </div>
      `;
    }

    // Side-by-side: With Hindsight
    const reflObj = hindsight.reflections || {};
    const reflEntries = Object.entries(reflObj);
    const trajTypes = (() => {
      const raw = withMem.strategic_trajectory;
      if (Array.isArray(raw)) {
        const flat = raw.flat().filter((x) => typeof x === 'string');
        if (flat.length) return flat.slice(0, 8);
      }
      return reflEntries
        .flatMap(([, r]) => (Array.isArray(r?.detected_trajectory) ? r.detected_trajectory : []))
        .slice(0, 8);
    })();

    const blindSpotNotes = [
      ...new Set(
        reflEntries.flatMap(([, r]) =>
          Array.isArray(r?.blind_spots_vs_weekly) ? r.blind_spots_vs_weekly : []
        )
      ),
    ];

    const counterMoves = [
      ...new Set([
        ...reflEntries.flatMap(([, r]) =>
          Array.isArray(r?.recommended_counter_moves) ? r.recommended_counter_moves : []
        ),
        ...(Array.isArray(withMem.counter_moves) ? withMem.counter_moves : []),
      ]),
    ].slice(0, 4);

    const reflSummaries = reflEntries.map(([name, r]) => ({
      name,
      text: r?.executive_summary || r?.reflection || '',
    }));

    if ($('#memory')) {
      $('#memory').innerHTML = `
        <p class="panel-summary">${esc(withMem.summary || 'Cumulative 6-month memory connects early signals to strategic shifts.')}</p>
        <div class="panel-stat-row">
          <span class="stat-chip stat-chip-teal">${sigCount} signals connected (100%)</span>
          <span class="diff-pill diff-recovered">${esc(metrics.improvement_delta || `+${blindCount} recovered`)}</span>
        </div>

        ${
          trajTypes.length
            ? `<div class="panel-subhead"><span>Connected trajectory chain</span><span>${trajTypes.length} steps</span></div>
               <div class="trajectory-chain">
                 ${trajTypes
                   .map(
                     (t, idx) =>
                       `<span class="tag ${esc(t)}">${esc(t)}</span>${
                         idx < trajTypes.length - 1 ? '<span class="traj-arrow" aria-hidden="true">→</span>' : ''
                       }`
                   )
                   .join('')}
               </div>`
            : ''
        }

        <div class="panel-subhead"><span>Memory-backed synthesis</span><span>${reflSummaries.length} bank${reflSummaries.length === 1 ? '' : 's'}</span></div>
        ${
          reflSummaries.length
            ? reflSummaries
                .map(
                  (r) => `<div class="insight-box">
                    <p>${esc(r.text || 'Long-term memory synthesis completed.')}</p>
                  </div>`
                )
                .join('')
            : '<div class="insight-box"><p>Cumulative memory analysis complete.</p></div>'
        }

        ${
          blindSpotNotes.length
            ? `<div class="panel-subhead"><span>What 7-day baseline missed</span></div>
               <ul class="insight-list">${blindSpotNotes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`
            : ''
        }

        ${
          counterMoves.length
            ? `<div class="panel-subhead"><span>Recommended counter-moves</span></div>
               <div style="display:flex;flex-direction:column;gap:7px">
                 ${counterMoves
                   .map(
                     (cm) => `<div class="counter-move-card"><span class="cm-icon" aria-hidden="true">→</span><span>${esc(cm)}</span></div>`
                   )
                   .join('')}
               </div>`
            : ''
        }
      `;
    }

    renderComparisonChart(payload);
    syncScrubberUi();
    drawTimeline(series);
    renderPipeline(trace, -1);
  };

  /* ---------- Evidence Drawer ---------- */
  const syncTypeChips = (val) => {
    $$('#type-chips .filter-chip').forEach((chip) => {
      chip.classList.toggle('active', (chip.dataset.type || '') === (val || ''));
    });
  };

  const renderEvidenceFeed = () => {
    const container = $('#evidence');
    const countEl = $('#evidence-count');
    const banner = $('#month-filter-banner');
    const bannerText = $('#month-filter-text');
    if (!container) return;

    let filtered = [...state.allEvidence];

    if (state.selectedMonth) {
      filtered = filtered.filter((s) => {
        const d = parseDate(s?.occurred_on);
        if (!d) return false;
        return (
          d.getUTCFullYear() === state.selectedMonth.year &&
          d.getUTCMonth() + 1 === state.selectedMonth.month_number
        );
      });
      if (banner && bannerText) {
        bannerText.textContent = `Filtered to ${state.selectedMonth.label}`;
        banner.classList.remove('hidden');
      }
    } else if (banner) {
      banner.classList.add('hidden');
    }

    const q = state.searchQuery.trim().toLowerCase();
    if (q) {
      filtered = filtered.filter((s) =>
        [s?.summary, s?.signal_type, s?.occurred_on, s?.source, s?.competitor]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }

    if (countEl) countEl.textContent = String(filtered.length);

    if (!filtered.length) {
      container.innerHTML = `<div class="empty-state">No evidence matches the current filters. Try clearing search or month selection.</div>`;
      return;
    }

    container.innerHTML = filtered
      .map((s) => buildSignalCard(s, { showMeta: true, clickable: true }))
      .join('');

    // Click evidence card -> prefill Reflect prompt
    $$('#evidence .signal-clickable').forEach((card) => {
      card.addEventListener('click', () => {
        const input = $('#query');
        if (!input) return;
        const sum = card.dataset.sigSummary || '';
        const dt = card.dataset.sigDate || '';
        input.value = `How does the ${dt} signal ("${sum}") connect to later strategic moves?`;
        input.focus();
        input.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
      });
    });
  };

  const loadEvidence = async () => {
    renderEvidenceSkeleton();
    const params = new URLSearchParams();
    const comp = $('#competitor')?.value || '';
    const type = $('#type')?.value || '';
    if (comp) params.set('competitor', comp);
    if (type) params.set('signal_type', type);
    const qs = params.toString();
    const res = await call('evidence', qs ? `/api/evidence?${qs}` : '/api/evidence');
    state.allEvidence = Array.isArray(res?.signals) ? res.signals : [];
    renderEvidenceFeed();
  };

  const debouncedEvidence = debounce(() => safe(loadEvidence, 'Evidence filter failed'), 110);

  /* ---------- Core API Actions ---------- */
  const runCompare = async () => {
    const comp = $('#competitor')?.value || '';
    const statusEl = $('#status');
    if (statusEl) statusEl.textContent = `Analyzing ${comp || 'competitors'}…`;
    renderCompareSkeleton();
    renderPipeline(state.lastTrace, 2);
    const result = await call(
      'compare',
      `/api/compare${comp ? `?competitor=${encodeURIComponent(comp)}` : ''}`,
      { method: 'POST' }
    );
    state.data = result;
    clearError();
    render();
    await loadEvidence();
    if (statusEl) {
      const n = safeNum(result?.hindsight_6_month?.signal_count, 0);
      statusEl.textContent = `${comp || 'All'} · ${n} signals in memory`;
    }
  };

  const debouncedCompare = debounce(() => safe(runCompare, 'Compare failed'), 160);

  const runReplay = async () => {
    if (state.replaying) return;
    state.replaying = true;
    const btn = $('#replay');
    const prog = $('#replay-progress');
    const fill = $('#replay-fill');
    const lbl = $('#replay-month-label');
    const statusEl = $('#status');
    if (btn) {
      btn.disabled = true;
      btn.querySelector('span:last-child').textContent = 'Replaying…';
    }
    prog?.classList.remove('hidden');
    state.selectedMonth = null;

    try {
      const replayPromise = call('replay', '/api/replay-fixture', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ month_limit: 6 }),
      });

      // Smooth progressive Month 1 -> 6 scrub animation synced with pipeline
      const totalSteps = 6;
      const trace = state.lastTrace || DEFAULT_TRACE;
      for (let m = 1; m <= totalSteps; m++) {
        state.scrubMonth = m;
        if (lbl) lbl.textContent = `Month ${m}/6`;
        if (fill) fill.style.width = `${Math.round((m / totalSteps) * 100)}%`;
        if (statusEl) statusEl.textContent = `Streaming Month ${m} → Hindsight…`;
        syncScrubberUi();
        drawTimeline(state.data?.monthly_series || []);
        renderPipeline(trace, Math.min(trace.length - 1, Math.floor(((m - 1) / totalSteps) * trace.length)));
        await new Promise((r) => setTimeout(r, prefersReducedMotion ? 20 : 180));
      }

      const res = await replayPromise;
      clearError();
      await animatePipelineSweep(res?.stage_trace || DEFAULT_TRACE, 110);
      if (statusEl) {
        statusEl.textContent = `${safeNum(res?.replayed, 0)} signals replayed across 6 months`;
      }
      await runCompare();
    } catch (e) {
      if (e?.name !== 'AbortError') showError(e, 'Replay failed');
    } finally {
      state.replaying = false;
      if (btn) {
        btn.disabled = false;
        btn.querySelector('span:last-child').textContent = 'Replay Month 1 → 6';
      }
      setTimeout(() => prog?.classList.add('hidden'), 900);
    }
  };

  const renderReflectionOutput = (res) => {
    const rawEl = $('#reflection');
    const viewEl = $('#reflection-view');
    if (rawEl) rawEl.textContent = JSON.stringify(res ?? {}, null, 2);
    if (!viewEl) return;

    const rObj = res?.reflection;
    const text =
      (typeof rObj === 'string' ? rObj : rObj?.reflection || rObj?.summary || rObj?.answer) ||
      res?.with_hindsight?.summary ||
      'Reflection complete. Expand raw JSON below for full payload details.';
    const bank = rObj?.bank || bankFromTrace(res?.stage_trace) || 'memory-bank';
    const sigCount = safeNum(rObj?.signal_count, safeNum(res?.comparison_metrics?.signals_analyzed, 0));

    viewEl.innerHTML = `
      <div class="reflection-answer">
        <div class="reflection-meta">
          <span class="diff-pill diff-recovered">bank: ${esc(bank)}</span>
          <span class="meta-pill meta-pill-teal">${sigCount} signals grounded</span>
        </div>
        <div class="reflection-q">“${esc(res?.query || '')}”</div>
        <p class="reflection-text">${esc(text)}</p>
        <div class="reflection-footer-pills">
          <span class="tag hiring_signal">6-month recall</span>
          <span class="tag messaging_shift">${esc(res?.competitor || '')}</span>
        </div>
      </div>
    `;

    if (Array.isArray(res?.stage_trace)) {
      renderPipeline(res.stage_trace, -1);
    }
  };

  const runReflect = async (queryText) => {
    const errEl = $('#reflection-error');
    const viewEl = $('#reflection-view');
    const submitBtn = $('#reflect-submit');
    const spinner = submitBtn?.querySelector('.reflect-spinner');
    const comp = $('#competitor')?.value || '';

    errEl?.classList.add('hidden');
    if (!queryText.trim()) return;

    if (submitBtn) submitBtn.disabled = true;
    spinner?.classList.remove('hidden');
    if (viewEl) {
      viewEl.innerHTML = `
        <div class="skeleton skel-line" style="width:45%"></div>
        <div class="skeleton skel-line" style="width:94%"></div>
        <div class="skeleton skel-line" style="width:88%"></div>
        <div class="skeleton skel-line" style="width:62%"></div>
      `;
    }
    renderPipeline(state.lastTrace, 3);

    try {
      const res = await call('reflect', '/api/reflect', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ competitor: comp, query: queryText.trim() }),
      });
      renderReflectionOutput(res);
    } catch (e) {
      if (e?.name !== 'AbortError') {
        if (errEl) {
          errEl.textContent = `Could not complete Reflect query: ${e.message}`;
          errEl.classList.remove('hidden');
        }
        renderPipeline(state.lastTrace, -1);
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
      spinner?.classList.add('hidden');
    }
  };

  /* ---------- Judge Demo Mode Guided Tour ---------- */
  const TOUR_BEATS = [
    {
      target: '#panel-weekly',
      action: () => {},
    },
    {
      target: '#pipeline-section',
      action: async () => {
        await runReplay();
      },
    },
    {
      target: '#charts-section',
      action: () => {
        const memory = $('#panel-memory');
        memory?.classList.add('tour-highlight');
      },
    },
    {
      target: '#console-section',
      action: async (auto) => {
        const input = $('#query');
        if (input && !input.value.trim()) {
          input.value = 'What leading indicators preceded the latest pricing change?';
        }
        if (auto && input) {
          await runReflect(input.value);
        }
      },
    },
  ];

  const clearTourHighlights = () => {
    $$('.tour-highlight').forEach((el) => el.classList.remove('tour-highlight'));
  };

  const setTourBeat = async (idx, auto = false) => {
    clearTourHighlights();
    state.tourStep = idx;
    $$('#demo-steps .demo-step').forEach((btn, i) => {
      btn.classList.toggle('active', i === idx);
      btn.classList.toggle('done', i < idx);
    });
    const fill = $('#demo-progress-fill');
    if (fill) fill.style.width = `${Math.round(((idx + 1) / TOUR_BEATS.length) * 100)}%`;

    const beat = TOUR_BEATS[idx];
    if (!beat) return;
    const target = $(beat.target);
    if (target) {
      target.classList.add('tour-highlight');
      target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
    }
    if (typeof beat.action === 'function') {
      await beat.action(auto);
    }
  };

  const toggleDemoMode = (forceState) => {
    const strip = $('#demo-strip');
    const toggle = $('#demo-toggle');
    state.tourOpen = typeof forceState === 'boolean' ? forceState : !state.tourOpen;
    strip?.classList.toggle('hidden', !state.tourOpen);
    toggle?.classList.toggle('active', state.tourOpen);
    toggle?.setAttribute('aria-expanded', String(state.tourOpen));
    if (!state.tourOpen) {
      clearTourHighlights();
      clearTimeout(state.tourTimer);
      state.tourAutoRunning = false;
      const autoBtn = $('#demo-autorun');
      if (autoBtn) autoBtn.textContent = '▶ Auto-Run Tour';
    } else if (state.tourStep < 0) {
      setTourBeat(0);
    }
  };

  const runAutoTour = async () => {
    const autoBtn = $('#demo-autorun');
    if (state.tourAutoRunning) {
      state.tourAutoRunning = false;
      clearTimeout(state.tourTimer);
      if (autoBtn) autoBtn.textContent = '▶ Auto-Run Tour';
      return;
    }
    state.tourAutoRunning = true;
    if (autoBtn) autoBtn.textContent = '■ Stop Tour';
    for (let i = 0; i < TOUR_BEATS.length; i++) {
      if (!state.tourAutoRunning || !state.tourOpen) break;
      await setTourBeat(i, true);
      if (i < TOUR_BEATS.length - 1) {
        await new Promise((r) => {
          state.tourTimer = setTimeout(r, 2400);
        });
      }
    }
    state.tourAutoRunning = false;
    if (autoBtn) autoBtn.textContent = '▶ Auto-Run Tour';
  };

  /* ---------- Interactive Ambient Background Canvas ---------- */
  const initBackgroundCanvas = () => {
    const canvas = $('#bg-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = null;
    const pointer = { x: 0.5, y: 0.35, tx: 0.5, ty: 0.35 };
    const nodes = [];

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      nodes.length = 0;
      const count = Math.min(48, Math.max(18, Math.floor((width * height) / 36000)));
      for (let i = 0; i < count; i++) {
        nodes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.24,
          vy: (Math.random() - 0.5) * 0.24,
          r: 1.1 + Math.random() * 1.5,
          hue: i % 3 === 0 ? '129, 140, 248' : '46, 230, 197',
        });
      }
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      // Gentle pointer easing
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      const px = pointer.x * width;
      const py = pointer.y * height;

      // Subtle architectural grid
      const gridSize = 58;
      const offsetX = (pointer.x - 0.5) * -18;
      const offsetY = (pointer.y - 0.5) * -18;
      ctx.strokeStyle = 'rgba(148, 179, 214, 0.036)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = (offsetX % gridSize); x < width; x += gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = (offsetY % gridSize); y < height; y += gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // Pointer-reactive soft glow spotlight
      const spot = ctx.createRadialGradient(px, py, 0, px, py, Math.max(260, width * 0.28));
      spot.addColorStop(0, 'rgba(46, 230, 197, 0.065)');
      spot.addColorStop(0.5, 'rgba(99, 102, 241, 0.025)');
      spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, width, height);

      // Update & draw constellation nodes
      const maxDist = 140;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (!prefersReducedMotion) {
          a.x += a.vx;
          a.y += a.vy;
          if (a.x < -10) a.x = width + 10;
          if (a.x > width + 10) a.x = -10;
          if (a.y < -10) a.y = height + 10;
          if (a.y > height + 10) a.y = -10;
        }

        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < maxDist) {
            const alpha = (1 - dist / maxDist) * 0.11;
            ctx.strokeStyle = `rgba(46, 230, 197, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${a.hue}, 0.42)`;
        ctx.fill();
      }

      if (!prefersReducedMotion && !document.hidden) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    resize();
    drawFrame();

    window.addEventListener('resize', debounce(() => {
      resize();
      if (prefersReducedMotion) drawFrame();
    }, 180));

    window.addEventListener('pointermove', (e) => {
      pointer.tx = e.clientX / Math.max(1, width);
      pointer.ty = e.clientY / Math.max(1, height);
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!document.hidden && !prefersReducedMotion && !rafId) {
        rafId = requestAnimationFrame(drawFrame);
      }
    });
  };

  /* ---------- Event Binding ---------- */
  const bindEvents = () => {
    $('#competitor')?.addEventListener('change', () => {
      state.selectedMonth = null;
      debouncedCompare();
    });

    $('#replay')?.addEventListener('click', () => safe(runReplay, 'Replay failed'));

    $('#type')?.addEventListener('change', (e) => {
      syncTypeChips(e.target.value);
      debouncedEvidence();
    });

    $$('#type-chips .filter-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const val = chip.dataset.type || '';
        const select = $('#type');
        if (select) select.value = val;
        syncTypeChips(val);
        safe(loadEvidence, 'Evidence filter failed');
      });
    });

    $('#evidence-search')?.addEventListener('input', (e) => {
      state.searchQuery = e.target.value || '';
      renderEvidenceFeed();
    });

    $('#month-filter-clear')?.addEventListener('click', () => {
      state.selectedMonth = null;
      syncScrubberUi();
      drawTimeline(state.data?.monthly_series || []);
      renderEvidenceFeed();
    });

    $('#month-scrubber')?.addEventListener('input', (e) => {
      state.selectedMonth = null;
      state.scrubMonth = Math.max(1, Math.min(6, safeNum(e.target.value, 6)));
      syncScrubberUi();
      drawTimeline(state.data?.monthly_series || []);
    });

    $('#scrub-reset')?.addEventListener('click', () => {
      state.scrubMonth = 6;
      state.selectedMonth = null;
      syncScrubberUi();
      drawTimeline(state.data?.monthly_series || []);
      renderEvidenceFeed();
    });

    $$('[data-chart-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.chartMode = btn.dataset.chartMode === 'line' ? 'line' : 'bar';
        $$('[data-chart-mode]').forEach((b) => b.classList.toggle('active', b === btn));
        drawTimeline(state.data?.monthly_series || []);
      });
    });

    $$('#prompt-chips .prompt-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const prompt = chip.dataset.prompt || '';
        const input = $('#query');
        if (input) {
          input.value = prompt;
          input.focus();
        }
      });
    });

    $('#reflect-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = $('#query')?.value || '';
      runReflect(q);
    });

    // Judge Demo Mode controls
    $('#demo-toggle')?.addEventListener('click', () => toggleDemoMode());
    $('#demo-close')?.addEventListener('click', () => toggleDemoMode(false));
    $('#demo-next')?.addEventListener('click', () => {
      const next = (state.tourStep + 1) % TOUR_BEATS.length;
      setTourBeat(next);
    });
    $('#demo-autorun')?.addEventListener('click', () => runAutoTour());
    $$('#demo-steps .demo-step').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = safeNum(btn.dataset.step, 0);
        setTourBeat(idx);
      });
    });

    // Responsive canvas redraw
    const stage = $('#timeline-stage');
    if (stage && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(
        debounce(() => drawTimeline(state.data?.monthly_series || []), 60)
      );
      ro.observe(stage);
    } else {
      window.addEventListener(
        'resize',
        debounce(() => drawTimeline(state.data?.monthly_series || []), 120)
      );
    }

    bindTimelineInteractions();
  };

  /* ---------- Bootstrap ---------- */
  const boot = async () => {
    const bankStatus = $('#bank-status');
    renderPipeline(DEFAULT_TRACE, 0);
    renderCompareSkeleton();
    renderEvidenceSkeleton();
    renderTimelineLegend();

    try {
      const initial = await call('initial', '/api/evidence');
      const signals = Array.isArray(initial?.signals) ? initial.signals : [];
      const names = [...new Set(signals.map((s) => s?.competitor).filter(Boolean))];
      const compSelect = $('#competitor');
      if (compSelect) {
        compSelect.innerHTML = names.length
          ? names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('')
          : '<option value="">All competitors</option>';
      }

      await runCompare();
      if (bankStatus) {
        bankStatus.textContent = 'Hindsight: ready';
        bankStatus.className = 'badge good';
      }
      clearError();
    } catch (e) {
      if (e?.name === 'AbortError') return;
      if (bankStatus) {
        bankStatus.textContent = 'Hindsight: offline';
        bankStatus.className = 'badge bad';
      }
      if ($('#status')) $('#status').textContent = 'Connection error';
      showError(e, 'Unable to initialize Signal Room');
    }
  };

  /* ---------- Start ---------- */
  initBackgroundCanvas();
  bindEvents();
  boot();
})();
