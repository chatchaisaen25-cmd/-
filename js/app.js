/* ==========================================================================
   Main UI Controller — บันทึกประจำวันฤดูผลิต แผนกรีไฟน์ & Concern / Kaizen
   ========================================================================== */

(function () {
  const { Store, Utils, Exporter, Machines, CloudSync } = window.ShiftApp;
  const esc = Utils.escapeHTML;

  const VIEW_META = {
    'shift-logbook': {
      title: 'บันทึกประจำวันฤดูผลิต แผนกรีไฟน์',
      subtitle: 'บันทึกเหตุการณ์ระหว่างเปลี่ยนกะ เวลารวม และปัญหาเครื่องจักร'
    },
    'work-orders': {
      title: 'ใบงานแจ้งซ่อมเครื่องจักร (Work Order)',
      subtitle: 'เปิดใบแจ้งซ่อม ระบุหน่วยงานซ่อม ความเร่งด่วน และติดตามการตรวจรับงาน'
    },
    dashboard: {
      title: 'แดชบอร์ดสรุปภาพรวม แผนกรีไฟน์',
      subtitle: 'สรุปเหตุการณ์เปลี่ยนกะ เวลารวมหยุดเครื่อง และสถานะ Concern / Kaizen'
    },
    'concern-form': {
      title: 'แจ้ง Concern List / ข้อเสนอปรับปรุง Kaizen',
      subtitle: 'บันทึกปัญหาหน้างาน วิเคราะห์สาเหตุ และเสนอแนวทางปรับปรุงอย่างต่อเนื่อง'
    },
    'concern-tracker': {
      title: 'ติดตามสถานะ Concern List & Kaizen',
      subtitle: 'บริหารจัดการรายการปัญหาและข้อเสนอปรับปรุงทั้งแบบตารางและบอร์ดสถานะ'
    }
  };

  const isMobileScreen = () => window.innerWidth <= 860;

  const LOG_PAGE_SIZE = 5;

  const state = {
    currentView: 'shift-logbook',
    logSortOrder: 'desc', // เรียงข้อความล่าสุดอยู่บนสุดเสมอ
    logPage: 1,
    logDisplayMode: isMobileScreen() ? 'cards' : 'table', // 'cards' | 'table'
    entryFormCollapsed: false,
    logPhotos: [],
    woFormCollapsed: true,
    woPhotos: [],
    woAfterPhotos: [],
    trackerDisplayMode: 'list', // 'list' | 'board'
    photoBeforeData: '',
    photoAfterData: '',
    currentModalPrintFn: null
  };

  /* ---------- Toast ---------- */
  function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  /* ---------- Navigation ---------- */
  function navigate(viewName, opts = {}) {
    if (!VIEW_META[viewName]) return;
    state.currentView = viewName;

    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    const target = document.getElementById(`view-${viewName}`);
    if (target) target.classList.add('active');

    document.querySelectorAll('.nav-item, .mobile-nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    document.getElementById('page-title').textContent = VIEW_META[viewName].title;
    document.getElementById('page-subtitle').textContent = VIEW_META[viewName].subtitle;

    if (viewName === 'shift-logbook') renderShiftLogTable();
    if (viewName === 'work-orders') renderWorkOrders();
    if (viewName === 'dashboard') renderDashboard();
    if (viewName === 'concern-tracker') renderConcernTracker();
    if (viewName === 'concern-form' && !opts.preserveForm) populateLinkedLogDropdown();
    if (viewName === 'shift-logbook' || viewName === 'work-orders') {
      requestAnimationFrame(() => Time24.refreshLayout());
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateSidebarBadges() {
    const stats = Store.getStats();
    const todayBadge = document.getElementById('badge-today-logs');
    const openBadge = document.getElementById('badge-open-concerns');
    if (todayBadge) {
      todayBadge.textContent = stats.totalLogs;
    }
    if (openBadge) {
      openBadge.textContent = stats.activeTotal;
      openBadge.style.display = stats.activeTotal > 0 ? 'inline-block' : 'none';
    }
    const mobileDot = document.getElementById('mobile-badge-open');
    if (mobileDot) {
      mobileDot.classList.toggle('hidden', stats.activeTotal === 0);
    }
    const woBadge = document.getElementById('badge-open-wo');
    if (woBadge) {
      woBadge.textContent = stats.openWorkOrders;
      woBadge.style.display = stats.openWorkOrders > 0 ? 'inline-block' : 'none';
    }
    const mobileWoDot = document.getElementById('mobile-badge-wo');
    if (mobileWoDot) {
      mobileWoDot.classList.toggle('hidden', stats.openWorkOrders === 0);
    }
  }

  function setWoFormCollapsed(collapsed) {
    state.woFormCollapsed = collapsed;
    const card = document.getElementById('wo-entry-card');
    const btn = document.getElementById('btn-toggle-wo-form');
    if (card) card.classList.toggle('collapsed', collapsed);
    if (btn) {
      btn.setAttribute('aria-expanded', String(!collapsed));
      btn.textContent = collapsed ? '+ เปิดใบแจ้งซ่อม ▼' : 'พับฟอร์ม ▲';
    }
    if (!collapsed) requestAnimationFrame(() => Time24.refreshLayout());
  }

  function setEntryFormCollapsed(collapsed) {
    state.entryFormCollapsed = collapsed;
    const card = document.getElementById('log-entry-card');
    const btn = document.getElementById('btn-toggle-entry-form');
    if (card) card.classList.toggle('collapsed', collapsed);
    if (btn) {
      btn.setAttribute('aria-expanded', String(!collapsed));
      btn.textContent = collapsed ? 'กรอกใหม่ ▼' : 'พับฟอร์ม ▲';
    }
    if (!collapsed) requestAnimationFrame(() => Time24.refreshLayout());
  }

  function setLogDisplayMode(mode) {
    state.logDisplayMode = mode;
    const btnCards = document.getElementById('log-mode-cards');
    const btnTable = document.getElementById('log-mode-table');
    const cardsEl = document.getElementById('refine-log-cards');
    const tableWrap = document.getElementById('refine-log-table-wrap');
    if (btnCards) btnCards.classList.toggle('active', mode === 'cards');
    if (btnTable) btnTable.classList.toggle('active', mode === 'table');
    if (cardsEl) cardsEl.classList.toggle('hidden', mode !== 'cards');
    if (tableWrap) tableWrap.classList.toggle('hidden', mode !== 'table');
  }

  function startClock() {
    const el = document.getElementById('live-clock');
    if (!el) return;
    const tick = () => {
      const now = new Date();
      const dateStr = Utils.formatDateRefineTH(Utils.todayISO());
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      el.textContent = `📅 ${dateStr} • ${hh}:${mm} น.`;
    };
    tick();
    setInterval(tick, 15000);
  }

  /* ========================================================================
     VIEW 1: REFINERY SHIFT LOGBOOK (FORM + EXACT TABLE)
     ======================================================================== */
  const STOP_MELT_TYPE = 'หยุดละลายน้ำตาล/หยุดโหลดน้ำตาล';

  /* ---------- Inline Expandable 3D iOS Alarm Cylindrical Drum Time Picker (No Popup) ---------- */
  const Time24 = {
    fields: {},
    trays: {},
    activeId: null,
    activeTrayId: null,

    createDrum(col, count, onChange) {
      const RADIUS = 98;
      const STEP_RAD = (21.5 * Math.PI) / 180;
      const PX_PER_ITEM = 34;
      const SLOTS = [-4, -3, -2, -1, 0, 1, 2, 3, 4];

      col.innerHTML = SLOTS.map((s) => `<div class="tw-slot" data-slot="${s}"></div>`).join('');
      const slotEls = Array.from(col.children);

      const drum = {
        pos: 0,
        animId: 0,
        dragging: false,

        mod(n) {
          return ((n % count) + count) % count;
        },

        render(silent = false) {
          const base = Math.round(this.pos);
          const frac = this.pos - base;
          for (let i = 0; i < SLOTS.length; i++) {
            const k = SLOTS[i];
            const el = slotEls[i];
            const d = k - frac;
            const rad = d * STEP_RAD;
            const y = RADIUS * Math.sin(rad);
            const cosA = Math.max(0, Math.cos(rad));
            const sy = Math.max(0.18, cosA);
            const sx = 0.86 + 0.14 * cosA;
            const op = Math.abs(d) < 0.45 ? 1 : Math.max(0.05, Math.pow(cosA, 1.45) * 0.72);
            const val = this.mod(base + k);
            el.textContent = String(val).padStart(2, '0');
            el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) scaleY(${sy.toFixed(3)}) scaleX(${sx.toFixed(3)})`;
            el.style.opacity = op.toFixed(2);
            el.classList.toggle('active', Math.abs(d) < 0.48);
          }
          if (!silent) onChange(this.mod(base));
        },

        stopAnim() {
          if (this.animId) {
            cancelAnimationFrame(this.animId);
            this.animId = 0;
          }
        },

        setImmediate(val) {
          this.stopAnim();
          this.pos = this.mod(val);
          this.render(true);
        },

        animateTo(targetPos, duration = 220) {
          this.stopAnim();
          const startPos = this.pos;
          const delta = targetPos - startPos;
          if (Math.abs(delta) < 0.001) {
            this.pos = this.mod(Math.round(targetPos));
            this.render(false);
            return;
          }
          const startTime = performance.now();
          const tick = (now) => {
            const t = Math.min(1, (now - startTime) / duration);
            const ease = 1 - Math.pow(1 - t, 3);
            this.pos = startPos + delta * ease;
            this.render(false);
            if (t < 1) {
              this.animId = requestAnimationFrame(tick);
            } else {
              this.pos = this.mod(Math.round(targetPos));
              this.animId = 0;
              this.render(false);
            }
          };
          this.animId = requestAnimationFrame(tick);
        },

        spinToValue(val) {
          const cur = this.mod(Math.round(this.pos));
          let diff = this.mod(val) - cur;
          if (diff > count / 2) diff -= count;
          if (diff < -count / 2) diff += count;
          this.animateTo(Math.round(this.pos) + diff, 240);
        }
      };

      let startY = 0;
      let startPos = 0;
      let lastY = 0;
      let lastTime = 0;
      let velocity = 0;
      let moved = false;

      const onDown = (clientY) => {
        drum.stopAnim();
        drum.dragging = true;
        moved = false;
        startY = clientY;
        startPos = drum.pos;
        lastY = clientY;
        lastTime = performance.now();
        velocity = 0;
      };

      const onMove = (clientY) => {
        if (!drum.dragging) return;
        const now = performance.now();
        const dt = Math.max(1, now - lastTime);
        velocity = (-(clientY - lastY) / PX_PER_ITEM) / dt;
        lastY = clientY;
        lastTime = now;
        const dyTotal = clientY - startY;
        if (Math.abs(dyTotal) > 4) moved = true;
        drum.pos = startPos - dyTotal / PX_PER_ITEM;
        drum.render(false);
      };

      const onUp = (targetEl) => {
        if (!drum.dragging) return;
        drum.dragging = false;
        if (!moved) {
          const slot = targetEl && targetEl.closest ? targetEl.closest('.tw-slot') : null;
          const offset = slot ? parseInt(slot.dataset.slot, 10) || 0 : 0;
          drum.animateTo(Math.round(drum.pos) + offset, offset ? 190 : 130);
          return;
        }
        const age = performance.now() - lastTime;
        const v = age > 90 ? 0 : Math.max(-0.045, Math.min(0.045, velocity));
        const projected = Math.round(drum.pos + v * 200);
        const dur = Math.min(460, Math.max(170, 140 + Math.abs(projected - drum.pos) * 24));
        drum.animateTo(projected, dur);
      };

      col.addEventListener('touchstart', (e) => { if (e.touches.length === 1) onDown(e.touches[0].clientY); }, { passive: true });
      col.addEventListener('touchmove', (e) => { if (drum.dragging && e.touches.length === 1) { e.preventDefault(); onMove(e.touches[0].clientY); } }, { passive: false });
      col.addEventListener('touchend', (e) => onUp(e.target));
      col.addEventListener('touchcancel', () => onUp(null));
      col.addEventListener('mousedown', (e) => { e.preventDefault(); onDown(e.clientY); });
      window.addEventListener('mousemove', (e) => { if (drum.dragging) onMove(e.clientY); });
      window.addEventListener('mouseup', (e) => { if (drum.dragging) onUp(e.target); });
      col.addEventListener('wheel', (e) => {
        e.preventDefault();
        drum.animateTo(Math.round(drum.pos) + (e.deltaY > 0 ? 1 : -1), 130);
      }, { passive: false });

      return drum;
    },

    ensureTray(trayId) {
      if (this.trays[trayId]) return this.trays[trayId];
      const el = document.getElementById(trayId);
      if (!el) return null;

      el.innerHTML = `
        <div class="tw-header">
          <span class="tw-title" data-tw-title>เลือกเวลา</span>
          <span class="tw-readout" data-tw-readout>00:00 น.</span>
        </div>
        <div class="tw-col-heads"><span>ชั่วโมง (00–23)</span><span>นาที (00–59)</span></div>
        <div class="tw-stage">
          <div class="tw-highlight" aria-hidden="true"><span class="tw-highlight-colon">:</span></div>
          <div class="tw-fade tw-fade-top" aria-hidden="true"></div>
          <div class="tw-fade tw-fade-bottom" aria-hidden="true"></div>
          <div class="tw-col" data-tw-col-h></div>
          <div class="tw-col" data-tw-col-m></div>
        </div>
        <div class="tw-presets">
          <button type="button" class="tw-preset-btn" data-tw-min="00">:00</button>
          <button type="button" class="tw-preset-btn" data-tw-min="15">:15</button>
          <button type="button" class="tw-preset-btn" data-tw-min="30">:30</button>
          <button type="button" class="tw-preset-btn" data-tw-min="45">:45</button>
        </div>
        <div class="tw-footer">
          <button type="button" class="btn btn-outline btn-xs" data-tw-now>🕒 ตอนนี้</button>
          <button type="button" class="btn btn-outline btn-xs hidden" data-tw-clear>ล้าง</button>
          <button type="button" class="btn btn-primary btn-xs tw-btn-confirm" data-tw-done>✓ เสร็จสิ้น</button>
        </div>
      `;

      const tray = { id: trayId, el, selH: 0, selM: 0, drumH: null, drumM: null };
      const applyLive = () => {
        const hh = String(tray.selH).padStart(2, '0');
        const mm = String(tray.selM).padStart(2, '0');
        const readout = el.querySelector('[data-tw-readout]');
        if (readout) readout.textContent = `${hh}:${mm} น.`;
        el.querySelectorAll('.tw-preset-btn').forEach((b) => b.classList.toggle('active', b.dataset.twMin === mm));
        if (this.activeId && this.activeTrayId === trayId) {
          this.set(this.activeId, `${hh}:${mm}`, true);
        }
      };

      tray.drumH = this.createDrum(el.querySelector('[data-tw-col-h]'), 24, (h) => { tray.selH = h; applyLive(); });
      tray.drumM = this.createDrum(el.querySelector('[data-tw-col-m]'), 60, (m) => { tray.selM = m; applyLive(); });
      tray.applyLive = applyLive;

      el.addEventListener('click', (e) => {
        const p = e.target.closest('[data-tw-min]');
        if (p) { tray.drumM.spinToValue(parseInt(p.dataset.twMin, 10) || 0); return; }
        if (e.target.closest('[data-tw-now]')) {
          const [nh, nm] = Utils.nowTimeHHMM().split(':').map(Number);
          tray.drumH.spinToValue(nh);
          tray.drumM.spinToValue(nm);
          return;
        }
        if (e.target.closest('[data-tw-clear]')) {
          if (this.activeId) this.set(this.activeId, '', true);
          this.close();
          return;
        }
        if (e.target.closest('[data-tw-done]')) {
          this.close();
        }
      });

      this.trays[trayId] = tray;
      return tray;
    },

    open(id, trayId, title) {
      if (this.activeId === id) {
        this.close();
        return;
      }
      this.close();
      const tray = this.ensureTray(trayId);
      const hidden = document.getElementById(id);
      if (!tray || !hidden) return;

      this.activeId = id;
      this.activeTrayId = trayId;
      const cfg = this.fields[id] || {};
      const box = document.getElementById(`box-${id}`);
      if (box) box.classList.add('is-open');

      tray.el.querySelector('[data-tw-title]').textContent = `เลื่อนเลือก${title || 'เวลา'}`;
      tray.el.querySelector('[data-tw-clear]').classList.toggle('hidden', !cfg.optional);

      let initial = (hidden.value || '').trim();
      const wasEmpty = !initial || !initial.includes(':');
      if (wasEmpty) {
        initial = (id === 'le-to-time' && document.getElementById('le-time')?.value) || Utils.nowTimeHHMM();
      }
      const [rh, rm] = initial.split(':').map((n) => parseInt(n, 10) || 0);
      tray.selH = Math.max(0, Math.min(23, rh));
      tray.selM = Math.max(0, Math.min(59, rm));

      tray.el.classList.remove('hidden');
      tray.drumH.setImmediate(tray.selH);
      tray.drumM.setImmediate(tray.selM);
      tray.applyLive();
    },

    close() {
      if (this.activeId) {
        const box = document.getElementById(`box-${this.activeId}`);
        if (box) box.classList.remove('is-open');
      }
      if (this.activeTrayId && this.trays[this.activeTrayId]) {
        const tray = this.trays[this.activeTrayId];
        tray.drumH.stopAnim();
        tray.drumM.stopAnim();
        tray.el.classList.add('hidden');
      }
      this.activeId = null;
      this.activeTrayId = null;
    },

    refreshLayout() {},

    init(id, opts = {}) {
      this.fields[id] = opts;
      const trigger = document.getElementById(`btn-${id}`);
      const clearBtn = document.getElementById(`clear-${id}`);
      if (trigger) {
        trigger.addEventListener('click', () => {
          this.open(id, trigger.dataset.time24Tray, trigger.dataset.time24Title);
        });
      }
      if (clearBtn) {
        clearBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.activeId === id) this.close();
          this.set(id, '', true);
        });
      }
    },

    set(id, hhmm, emitEvent = false) {
      const hidden = document.getElementById(id);
      const disp = document.getElementById(`disp-${id}`);
      const clearBtn = document.getElementById(`clear-${id}`);
      if (!hidden) return;

      const val = (hhmm || '').trim();
      if (!val || !val.includes(':')) {
        hidden.value = '';
        if (disp) {
          disp.textContent = '--:--';
          disp.classList.add('is-placeholder');
        }
        if (clearBtn) clearBtn.classList.add('hidden');
      } else {
        const [rh, rm] = val.split(':');
        const hh = String(Math.max(0, Math.min(23, parseInt(rh, 10) || 0))).padStart(2, '0');
        const mm = String(Math.max(0, Math.min(59, parseInt(rm, 10) || 0))).padStart(2, '0');
        hidden.value = `${hh}:${mm}`;
        if (disp) {
          disp.textContent = `${hh}:${mm} น.`;
          disp.classList.remove('is-placeholder');
        }
        if (clearBtn) clearBtn.classList.remove('hidden');
      }
      if (emitEvent) {
        hidden.dispatchEvent(new Event('input', { bubbles: true }));
        hidden.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  };

  function updateComputedDuration() {
    const t1 = document.getElementById('le-time').value;
    const t2 = document.getElementById('le-to-time').value;
    const mins = Utils.calcDurationMinutes(t1, t2);
    document.getElementById('le-total').value = mins !== null ? Utils.formatDurationTH(mins) : '';
  }

  function validateStopMeltRule() {
    const typeVal = document.getElementById('le-type').value;
    const isStopMelt = typeVal === STOP_MELT_TYPE;
    const alertBox = document.getElementById('le-stop-alert');
    const toTimeReq = document.getElementById('le-to-time-req');
    const timeEl = document.getElementById('le-time');
    const toTimeEl = document.getElementById('le-to-time');
    const timeBox = document.getElementById('box-le-time');
    const toTimeBox = document.getElementById('box-le-to-time');
    const detailEl = document.getElementById('le-detail');
    const submitBtn = document.getElementById('btn-submit-log');

    if (alertBox) alertBox.classList.toggle('hidden', !isStopMelt);
    if (toTimeReq) toTimeReq.classList.toggle('hidden', !isStopMelt);

    if (isStopMelt) {
      detailEl.placeholder = 'ระบุสาเหตุการหยุดละลายน้ำตาล / หยุดโหลดน้ำตาล (บังคับกรอก)';
      const missingTime = !timeEl.value;
      const missingToTime = !toTimeEl.value;
      const missingDetail = !detailEl.value.trim();

      if (timeBox) timeBox.classList.toggle('field-highlight-req', missingTime);
      if (toTimeBox) toTimeBox.classList.toggle('field-highlight-req', missingToTime);
      detailEl.classList.toggle('field-highlight-req', missingDetail);

      submitBtn.disabled = missingTime || missingToTime || missingDetail;
    } else {
      detailEl.placeholder = 'ระบุเหตุการณ์ ปัญหาที่พบ ค่าพารามิเตอร์ที่ปรับ หรือการแก้ไขที่ดำเนินการแล้ว';
      if (timeBox) timeBox.classList.remove('field-highlight-req');
      if (toTimeBox) toTimeBox.classList.remove('field-highlight-req');
      detailEl.classList.remove('field-highlight-req');
      submitBtn.disabled = false;
    }
  }

  function ensureSelectOption(selectEl, value) {
    if (!selectEl || !value) return;
    const exists = Array.from(selectEl.options).some((opt) => opt.value === value);
    if (!exists) {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = value;
      selectEl.appendChild(opt);
    }
  }

  const MAX_LOG_PHOTOS = 4;

  function renderLogPhotoPreview() {
    const grid = document.getElementById('le-photo-preview');
    if (!grid) return;
    if (!state.logPhotos.length) {
      grid.innerHTML = '';
      return;
    }
    grid.innerHTML = state.logPhotos.map((src, idx) => `
      <div class="photo-thumb-item">
        <img src="${src}" alt="รูปแนบ ${idx + 1}" data-zoom-group="log-form" data-zoom-idx="${idx}" title="แตะเพื่อซูมขยาย" />
        <button type="button" class="photo-thumb-del" data-remove-log-photo="${idx}" aria-label="ลบรูปที่ ${idx + 1}">✕</button>
      </div>
    `).join('');
  }

  async function handleLogPhotoFiles(fileList) {
    if (!fileList || !fileList.length) return;
    const files = Array.from(fileList);
    let added = 0;
    for (const file of files) {
      if (state.logPhotos.length >= MAX_LOG_PHOTOS) {
        showToast(`แนบได้สูงสุด ${MAX_LOG_PHOTOS} รูปต่อรายการ`, 'warn');
        break;
      }
      try {
        const compressed = await Utils.compressImage(file, 900, 0.72);
        state.logPhotos.push(compressed);
        added += 1;
      } catch (err) {
        showToast(err.message || 'ไม่สามารถอ่านไฟล์รูปภาพได้', 'warn');
      }
    }
    if (added > 0) {
      renderLogPhotoPreview();
      showToast(`เพิ่มรูปภาพแล้ว ${added} รูป`, 'success');
    }
  }

  function resetLogEntryForm() {
    Time24.close();
    document.getElementById('shift-entry-form').reset();
    document.getElementById('le-id').value = '';
    document.getElementById('le-date').value = Utils.todayISO();
    Time24.set('le-time', Utils.nowTimeHHMM());
    Time24.set('le-to-time', '');
    document.getElementById('le-total').value = '';
    document.getElementById('le-type').value = 'การสื่อสารทั่วไป';
    document.getElementById('le-dept').value = 'รีไฟน์ LE';
    const lastRec = Store.getLastRecorder() || '';
    const recEl = document.getElementById('le-recorder');
    ensureSelectOption(recEl, lastRec);
    recEl.value = lastRec;
    state.logPhotos = [];
    renderLogPhotoPreview();
    updateMachineNameHint('le-machine', '');
    document.getElementById('log-form-heading').textContent = '📝 บันทึกข้อมูลระหว่างเปลี่ยนกะ';
    document.getElementById('btn-submit-log').textContent = '💾 บันทึกลงตาราง';
    document.getElementById('btn-cancel-edit-log').classList.add('hidden');
    validateStopMeltRule();
  }

  function loadLogIntoEntryForm(logId) {
    const entry = Store.getLogById(logId);
    if (!entry) return;
    closeModal();
    navigate('shift-logbook');
    setEntryFormCollapsed(false);

    document.getElementById('le-id').value = entry.id;
    document.getElementById('le-date').value = entry.date || Utils.todayISO();
    Time24.set('le-time', entry.time || Utils.nowTimeHHMM());
    Time24.set('le-to-time', entry.toTime || '');
    updateComputedDuration();

    const typeEl = document.getElementById('le-type');
    ensureSelectOption(typeEl, entry.type || 'การสื่อสารทั่วไป');
    typeEl.value = entry.type || 'การสื่อสารทั่วไป';

    document.getElementById('le-dept').value = entry.department || 'รีไฟน์ LE';
    document.getElementById('le-machine').value = entry.machineNumber || '';
    updateMachineNameHint('le-machine', entry.machineNumber || '');
    document.getElementById('le-detail').value = entry.detail || '';

    const recEl = document.getElementById('le-recorder');
    ensureSelectOption(recEl, entry.recorder || '');
    recEl.value = entry.recorder || '';

    state.logPhotos = Array.isArray(entry.photos) ? [...entry.photos] : [];
    renderLogPhotoPreview();

    document.getElementById('log-form-heading').textContent = `✏️ แก้ไขรายการบันทึก (${entry.code})`;
    document.getElementById('btn-submit-log').textContent = '💾 บันทึกการแก้ไข';
    document.getElementById('btn-cancel-edit-log').classList.remove('hidden');
    validateStopMeltRule();

    document.getElementById('log-entry-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleLogEntrySubmit(e) {
    e.preventDefault();
    const date = document.getElementById('le-date').value;
    const time = document.getElementById('le-time').value;
    const toTime = document.getElementById('le-to-time').value;
    const type = document.getElementById('le-type').value.trim();
    const department = document.getElementById('le-dept').value.trim();
    const machineNumber = document.getElementById('le-machine').value.trim();
    const detail = document.getElementById('le-detail').value.trim();
    const recorder = document.getElementById('le-recorder').value.trim();

    if (type === STOP_MELT_TYPE && (!time || !toTime || !detail)) {
      showToast('ให้ระบุเวลาเริ่มหยุดละลาย ถึง เวลากลับมาละลายปกติ พร้อมระบุสาเหตุ ลงในช่องรายละเอียด ถึงจะกดบันทึกลงตารางได้', 'warn');
      validateStopMeltRule();
      return;
    }

    if (!date || !time || !type || !department || !detail || !recorder) {
      showToast('กรุณากรอก วันที่, เวลา, ชนิด, แผนก, รายละเอียด และเลือกผู้บันทึก ให้ครบถ้วน', 'warn');
      return;
    }

    const foundLogMachine = Machines ? Machines.findByCode(machineNumber) : null;
    const payload = {
      id: document.getElementById('le-id').value || undefined,
      date,
      time,
      toTime,
      type,
      department,
      machineNumber,
      machineName: foundLogMachine ? foundLogMachine.name : '',
      detail,
      recorder,
      photos: [...state.logPhotos]
    };

    const { record, isNew } = Store.saveLogEntry(payload);
    state.logPage = 1;
    resetLogEntryForm();
    renderShiftLogTable();
    updateSidebarBadges();

    const msg = isNew ? `บันทึกรายการ ${record.code} ลงตารางแล้ว` : `แก้ไขรายการ ${record.code} เรียบร้อยแล้ว`;
    showToast(msg, 'success');
  }

  function getFilteredLogs() {
    const query = (document.getElementById('lf-search').value || '').trim().toLowerCase();
    const fDate = document.getElementById('lf-date').value;
    const fType = document.getElementById('lf-type').value;
    const fRecorder = (document.getElementById('lf-recorder').value || '').trim().toLowerCase();

    let list = Store.getLogEntries('desc');

    if (query) {
      list = list.filter((l) => {
        const hay = [l.code, l.detail, l.machineNumber, l.department, l.type, l.recorder].join(' ').toLowerCase();
        return hay.includes(query);
      });
    }
    if (fDate) list = list.filter((l) => l.date === fDate);
    if (fType) list = list.filter((l) => l.type === fType);
    if (fRecorder) list = list.filter((l) => (l.recorder || '').toLowerCase().includes(fRecorder));

    return list;
  }

  function renderLogPagination(totalItems, totalPages) {
    const bar = document.getElementById('refine-log-pagination');
    if (!bar) return;
    if (totalItems === 0) {
      bar.innerHTML = '';
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');

    const startIdx = (state.logPage - 1) * LOG_PAGE_SIZE + 1;
    const endIdx = Math.min(state.logPage * LOG_PAGE_SIZE, totalItems);

    // Build page number list with smart ellipsis
    const pages = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (state.logPage > 3) pages.push('...');
      const from = Math.max(2, state.logPage - 1);
      const to = Math.min(totalPages - 1, state.logPage + 1);
      for (let i = from; i <= to; i++) pages.push(i);
      if (state.logPage < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }

    const buttonsHTML = pages.map((p) => {
      if (p === '...') return `<span class="page-ellipsis">…</span>`;
      return `<button type="button" class="page-btn ${p === state.logPage ? 'active' : ''}" data-log-page="${p}">${p}</button>`;
    }).join('');

    bar.innerHTML = `
      <div class="pagination-info">แสดง <strong>${startIdx}–${endIdx}</strong> จาก <strong>${totalItems}</strong> เรื่อง (หน้า ${state.logPage}/${totalPages})</div>
      <div class="pagination-controls">
        <button type="button" class="page-btn" data-log-page="${state.logPage - 1}" ${state.logPage <= 1 ? 'disabled' : ''}>‹ ก่อนหน้า</button>
        ${buttonsHTML}
        <button type="button" class="page-btn" data-log-page="${state.logPage + 1}" ${state.logPage >= totalPages ? 'disabled' : ''}>ถัดไป ›</button>
      </div>
    `;
  }

  function renderShiftLogTable() {
    updateSidebarBadges();
    const list = getFilteredLogs();
    const totalItems = list.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / LOG_PAGE_SIZE));
    if (state.logPage > totalPages) state.logPage = totalPages;
    if (state.logPage < 1) state.logPage = 1;

    const pageStart = (state.logPage - 1) * LOG_PAGE_SIZE;
    const pageList = list.slice(pageStart, pageStart + LOG_PAGE_SIZE);

    const totalMins = list.reduce((sum, l) => sum + (Number(l.totalMinutes) || 0), 0);
    const machineCount = list.filter((l) => (l.type || '').includes('เครื่องจักร')).length;

    // Summary Strip
    document.getElementById('log-summary-strip').innerHTML = `
      <span class="summary-strip-item">ทั้งหมด <strong>${totalItems}</strong> เรื่อง</span>
      <span class="summary-strip-item">เวลารวมทั้งหมด: <strong style="color:var(--amber);">${esc(Utils.formatDurationHours(totalMins))}</strong></span>
      <span class="summary-strip-item">ปัญหาเครื่องจักร: <strong style="color:var(--red);">${machineCount}</strong> รายการ</span>
      <span class="pill pill-blue" style="margin-left:auto;">เรียงล่าสุดอยู่บน • หน้าละ ${LOG_PAGE_SIZE} เรื่อง</span>
    `;

    document.getElementById('refine-sheet-meta').textContent = `${totalItems} เรื่อง • เวลารวม ${Utils.formatDurationHours(totalMins)} • หน้า ${state.logPage}/${totalPages}`;
    setLogDisplayMode(state.logDisplayMode);

    const editSvg = `<svg class="inline-svg" style="margin:0;width:15px;height:15px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
    const trashSvg = `<svg class="inline-svg" style="margin:0;width:15px;height:15px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>`;
    const wrenchSvg = `<svg class="inline-svg" style="margin:0;width:14px;height:14px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z"/></svg>`;

    const buildWoActionBtn = (l) => {
      if (l.type !== 'ปัญหาเครื่องจักร') return '';
      const linkedWo = l.linkedWorkOrderId ? Store.getWorkOrderById(l.linkedWorkOrderId) : null;
      if (linkedWo) {
        const ws = Utils.woStatusInfo(linkedWo.status);
        return `<button type="button" class="btn-wo btn-wo-linked" data-open-wo="${esc(linkedWo.id)}" title="เปิดใบแจ้งซ่อม ${esc(linkedWo.code)}">${wrenchSvg}<span>${esc(linkedWo.code)} • ${esc(ws.label)}</span></button>`;
      }
      return `<button type="button" class="btn-wo" data-create-wo="${esc(l.id)}" title="เปิดใบแจ้งซ่อมสำหรับเครื่องจักรนี้">${wrenchSvg}<span>ใบแจ้งซ่อม</span></button>`;
    };

    // Render Mobile-Friendly Full-Screen Glass Cards (5 per page)
    const cardsEl = document.getElementById('refine-log-cards');
    if (cardsEl) {
      if (!pageList.length) {
        cardsEl.innerHTML = `<div class="empty-state"><div class="empty-state-icon">📭</div><p>ไม่พบรายการบันทึกตามเงื่อนไขที่กรอง</p></div>`;
      } else {
        cardsEl.innerHTML = pageList.map((l) => {
          const isMachineIssue = l.type === 'ปัญหาเครื่องจักร';
          const typeCls = Utils.logTypeClass(l.type);
          const timeRange = l.toTime
            ? `${Utils.formatTimeTH(l.time)} - ${Utils.formatTimeTH(l.toTime)}`
            : Utils.formatTimeTH(l.time);

          return `
            <article class="mlog-card ${isMachineIssue ? 'mlog-machine' : ''}">
              <div class="mlog-top">
                <div class="mlog-datetime">
                  <span>${esc(Utils.formatDateRefineTH(l.date))}</span>
                  <span>• ${esc(timeRange)}</span>
                </div>
                ${l.totalMinutes ? `<span class="pill pill-amber">รวม ${esc(Utils.formatDurationTH(l.totalMinutes))}</span>` : ''}
              </div>
              <div class="mlog-detail" data-open-log="${esc(l.id)}">${esc(l.detail)}</div>
              ${(l.photos && l.photos.length) ? `
                <div class="card-photo-strip">
                  ${l.photos.map((src, idx) => `<img class="card-photo-thumb" src="${src}" alt="รูปแนบ ${idx + 1}" data-zoom-log="${esc(l.id)}" data-zoom-idx="${idx}" title="แตะเพื่อซูมขยาย" />`).join('')}
                </div>` : ''}
              <div class="mlog-meta">
                <span class="type-tag ${typeCls}">${esc(l.type)}</span>
                <span class="pill pill-slate">${esc(l.department)}</span>
                ${l.machineNumber ? `<span class="code-badge">${esc(l.machineNumber)}</span>` : ''}
                <span class="pill pill-blue">${esc(l.recorder)}</span>
              </div>
              <div class="mlog-footer">
                <div class="action-group">
                  <span class="code-badge">${esc(l.code)}</span>
                  ${buildWoActionBtn(l)}
                </div>
                <div class="action-group">
                  <button type="button" class="btn btn-outline btn-xs" style="color:#0284c7;" data-edit-log="${esc(l.id)}" aria-label="แก้ไข" title="แก้ไข">${editSvg}</button>
                  <button type="button" class="btn btn-danger-outline btn-xs" data-delete-log="${esc(l.id)}" aria-label="ลบ" title="ลบ">${trashSvg}</button>
                </div>
              </div>
            </article>`;
        }).join('');
      }
    }

    const tbody = document.getElementById('refine-log-tbody');
    if (!pageList.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="10" style="text-align:center;padding:32px;color:var(--text-muted);">
            ไม่พบรายการบันทึกตามเงื่อนไขที่กรอง
          </td>
        </tr>`;
      renderLogPagination(0, 1);
      return;
    }

    tbody.innerHTML = pageList.map((l) => {
      const isMachineIssue = l.type === 'ปัญหาเครื่องจักร';
      const typeCls = Utils.logTypeClass(l.type);

      return `
        <tr class="${isMachineIssue ? 'row-machine-issue' : ''}">
          <td class="cell-center">${esc(Utils.formatDateRefineTH(l.date))}</td>
          <td class="cell-center">${esc(Utils.formatTimeTH(l.time))}</td>
          <td class="cell-center">${esc(Utils.formatTimeTH(l.toTime))}</td>
          <td class="cell-total">${esc(Utils.formatDurationTH(l.totalMinutes))}</td>
          <td class="cell-center"><span class="type-tag ${typeCls}">${esc(l.type)}</span></td>
          <td class="cell-center">${esc(l.department)}</td>
          <td class="cell-machine">${esc(l.machineNumber || '')}</td>
          <td class="cell-detail" style="cursor:pointer;" data-open-log="${esc(l.id)}" title="คลิกเพื่อดูรายละเอียด">${esc(l.detail)}${(l.photos && l.photos.length) ? ` <span class="pill pill-blue" style="margin-left:4px;">${l.photos.length} รูป</span>` : ''}</td>
          <td class="cell-recorder">${esc(l.recorder)}</td>
          <td class="cell-actions">
            <div style="display:flex;gap:5px;justify-content:center;align-items:center;">
              ${buildWoActionBtn(l)}
              <button type="button" class="btn btn-outline btn-xs" style="color:#0284c7;" data-edit-log="${esc(l.id)}" title="แก้ไขแถวนี้">${editSvg}</button>
              <button type="button" class="btn btn-danger-outline btn-xs" data-delete-log="${esc(l.id)}" title="ลบแถวนี้">${trashSvg}</button>
            </div>
          </td>
        </tr>`;
    }).join('');

    renderLogPagination(totalItems, totalPages);
  }

  /* ========================================================================
     VIEW 1.5: MAINTENANCE WORK ORDERS (ใบงานแจ้งซ่อม)
     ======================================================================== */
  const WO_HANDOVER_ITEMS = [
    ['1', '1. เก็บเครื่องมือช่าง น็อต สกรู และเศษโลหะครบถ้วน (ป้องกันสิ่งแปลกปลอมปนเปื้อน)'],
    ['2', '2. ทำความสะอาดคราบน้ำมัน จาระบี และเศษชิ้นงานบริเวณเครื่องจักรเรียบร้อย'],
    ['3', '3. ติดตั้งการ์ดนิรภัย ฝาครอบ และอุปกรณ์ป้องกันครบทุกจุด'],
    ['4', '4. ทดสอบเดินเครื่องปกติ ไม่มีเสียงดังผิดปกติหรือรอยรั่วซึม'],
    ['5', '5. พื้นที่รอบเครื่องสะอาดตามมาตรฐาน 5ส. / GMP พร้อมส่งมอบเดินไลน์ผลิต']
  ];

  function getSelectedWoChecklist() {
    return Array.from(document.querySelectorAll('#wo-handover-checklist input[name="wo-checklist"]:checked'))
      .map((cb) => cb.value);
  }

  function updateWoChecklistBadge() {
    const count = getSelectedWoChecklist().length;
    const badge = document.getElementById('wo-checklist-count');
    if (badge) badge.textContent = `ผ่าน ${count}/5 ข้อ`;
    const btnAll = document.getElementById('btn-wo-check-all');
    if (btnAll) btnAll.textContent = count === 5 ? 'ยกเลิกทั้งหมด' : 'ติ๊กครบทั้งหมด';
    const reqMark = document.getElementById('wo-inspector-req');
    const st = document.getElementById('wo-status')?.value;
    if (reqMark) reqMark.classList.toggle('hidden', st !== 'completed');
  }

  function renderWoPhotoPreview() {
    const container = document.getElementById('preview-wo-photo');
    if (!container) return;
    if (!state.woPhotos.length) {
      container.innerHTML = '';
      return;
    }
    container.innerHTML = state.woPhotos.map((src, idx) => `
      <div class="photo-thumb-item">
        <img src="${src}" alt="ภาพก่อนซ่อม ${idx + 1}" data-zoom-group="wo-form" data-zoom-idx="${idx}" title="แตะเพื่อซูมขยาย" />
        <button type="button" class="photo-thumb-del" data-remove-wo-photo="${idx}" aria-label="ลบรูปก่อนซ่อมที่ ${idx + 1}">✕</button>
      </div>
    `).join('');
  }

  function renderWoAfterPhotoPreview() {
    const container = document.getElementById('preview-wo-after-photo');
    if (!container) return;
    if (!state.woAfterPhotos.length) {
      container.innerHTML = '';
      return;
    }
    container.innerHTML = state.woAfterPhotos.map((src, idx) => `
      <div class="photo-thumb-item">
        <img src="${src}" alt="ภาพหลังซ่อม ${idx + 1}" data-zoom-group="wo-after-form" data-zoom-idx="${idx}" title="แตะเพื่อซูมขยาย" />
        <button type="button" class="photo-thumb-del" data-remove-wo-after-photo="${idx}" aria-label="ลบรูปหลังซ่อมที่ ${idx + 1}">✕</button>
      </div>
    `).join('');
  }

  async function handleWoPhotoFiles(fileList) {
    if (!fileList || !fileList.length) return;
    let added = 0;
    for (const file of Array.from(fileList)) {
      if (state.woPhotos.length >= MAX_LOG_PHOTOS) {
        showToast(`แนบรูปก่อนซ่อมได้สูงสุด ${MAX_LOG_PHOTOS} รูป`, 'warn');
        break;
      }
      try {
        const compressed = await Utils.compressImage(file, 900, 0.72);
        state.woPhotos.push(compressed);
        added += 1;
      } catch (err) {
        showToast(err.message || 'ไม่สามารถอ่านไฟล์รูปภาพได้', 'warn');
      }
    }
    if (added > 0) {
      renderWoPhotoPreview();
      showToast(`เพิ่มรูปก่อนซ่อมแล้ว ${added} รูป`, 'success');
    }
  }

  async function handleWoAfterPhotoFiles(fileList) {
    if (!fileList || !fileList.length) return;
    let added = 0;
    for (const file of Array.from(fileList)) {
      if (state.woAfterPhotos.length >= MAX_LOG_PHOTOS) {
        showToast(`แนบรูปหลังซ่อมได้สูงสุด ${MAX_LOG_PHOTOS} รูป`, 'warn');
        break;
      }
      try {
        const compressed = await Utils.compressImage(file, 900, 0.72);
        state.woAfterPhotos.push(compressed);
        added += 1;
      } catch (err) {
        showToast(err.message || 'ไม่สามารถอ่านไฟล์รูปภาพได้', 'warn');
      }
    }
    if (added > 0) {
      renderWoAfterPhotoPreview();
      showToast(`เพิ่มรูปหลังซ่อมแล้ว ${added} รูป`, 'success');
    }
  }

  function resetWorkOrderForm() {
    Time24.close();
    document.getElementById('work-order-form').reset();
    document.getElementById('wo-id').value = '';
    document.getElementById('wo-linked-log-id').value = '';
    document.getElementById('wo-date').value = Utils.todayISO();
    Time24.set('wo-time', Utils.nowTimeHHMM());
    document.getElementById('wo-dept').value = 'รีไฟน์ LE';
    document.getElementById('wo-urgency').value = 'urgent';
    document.getElementById('wo-status').value = 'requested';
    const lastRec = Store.getLastRecorder() || '';
    const reqEl = document.getElementById('wo-requester');
    ensureSelectOption(reqEl, lastRec);
    reqEl.value = lastRec;
    document.getElementById('wo-linked-log-banner').classList.add('hidden');
    document.getElementById('wo-form-heading').textContent = 'ใบงานแจ้งซ่อมเครื่องจักร (Work Order)';
    document.getElementById('wo-btn-submit').textContent = '💾 บันทึกใบงานแจ้งซ่อม';
    document.getElementById('btn-cancel-edit-wo').classList.add('hidden');
    state.woPhotos = [];
    state.woAfterPhotos = [];
    renderWoPhotoPreview();
    renderWoAfterPhotoPreview();
    document.querySelectorAll('#wo-handover-checklist input[name="wo-checklist"]').forEach((cb) => { cb.checked = false; });
    const noteEl = document.getElementById('wo-handover-note');
    if (noteEl) noteEl.value = '';
    const inspReset = document.getElementById('wo-inspector');
    if (inspReset) inspReset.value = '';
    updateWoChecklistBadge();
  }

  function openCreateWorkOrderFromLog(logId) {
    const log = Store.getLogById(logId);
    if (!log) return;
    resetWorkOrderForm();
    setWoFormCollapsed(false);

    document.getElementById('wo-linked-log-id').value = log.id;
    document.getElementById('wo-date').value = log.date || Utils.todayISO();
    Time24.set('wo-time', log.time || Utils.nowTimeHHMM());
    document.getElementById('wo-dept').value = log.department || 'รีไฟน์ LE';
    document.getElementById('wo-machine-no').value = log.machineNumber || '';
    const foundM = Machines ? Machines.findByCode(log.machineNumber) : null;
    document.getElementById('wo-machine-name').value = log.machineName || (foundM ? foundM.name : '');
    document.getElementById('wo-symptom').value = log.detail || '';

    const reqEl = document.getElementById('wo-requester');
    ensureSelectOption(reqEl, log.recorder || '');
    reqEl.value = log.recorder || '';

    // Smart auto-suggest Maintenance Team & Urgency from detail text
    const txt = (log.detail || '').toLowerCase();
    if (txt.includes('terminal') || txt.includes('magnetic') || txt.includes('overload') || txt.includes('มอเตอร์') || txt.includes('ไฟ')) {
      document.getElementById('wo-team').value = 'ซ่อมบำรุงไฟฟ้า';
    } else if (txt.includes('valve') || txt.includes('วาล์ว') || txt.includes('เครื่องมือวัด') || txt.includes('เซ็นเซอร์')) {
      document.getElementById('wo-team').value = 'เครื่องมือวัด Instrument';
    } else {
      document.getElementById('wo-team').value = 'ซ่อมบำรุงเครื่องกล (M&C)';
    }
    if (txt.includes('หยุดโหลด') || txt.includes('หยุดละลาย') || (log.totalMinutes && log.totalMinutes >= 30)) {
      document.getElementById('wo-urgency').value = 'breakdown';
    }

    document.getElementById('wo-linked-log-text').innerHTML =
      `กำลังเปิดใบแจ้งซ่อมจากบันทึกกะ <strong>${esc(log.code)}</strong> (${esc(Utils.formatDateRefineTH(log.date))} • ${esc(Utils.formatTimeTH(log.time))})`;
    document.getElementById('wo-linked-log-banner').classList.remove('hidden');

    if (log.photos && log.photos.length) {
      state.woPhotos = [...log.photos];
      renderWoPhotoPreview();
    }

    closeModal();
    navigate('work-orders');
    document.getElementById('wo-entry-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast(`ดึงข้อมูลปัญหาเครื่องจักรจาก ${log.code} เข้าใบงานแจ้งซ่อมแล้ว`, 'info');
  }

  function loadWorkOrderIntoForm(woId) {
    const wo = Store.getWorkOrderById(woId);
    if (!wo) return;
    resetWorkOrderForm();
    setWoFormCollapsed(false);

    document.getElementById('wo-id').value = wo.id;
    document.getElementById('wo-linked-log-id').value = wo.linkedLogId || '';
    document.getElementById('wo-date').value = wo.date || Utils.todayISO();
    Time24.set('wo-time', wo.time || Utils.nowTimeHHMM());
    const reqEl = document.getElementById('wo-requester');
    ensureSelectOption(reqEl, wo.requester || '');
    reqEl.value = wo.requester || '';
    document.getElementById('wo-machine-no').value = wo.machineNumber || '';
    document.getElementById('wo-machine-name').value = wo.machineName || '';
    document.getElementById('wo-dept').value = wo.department || 'รีไฟน์ LE';
    const teamEl = document.getElementById('wo-team');
    const legacyTeamMap = {
      'ซ่อมบำรุงเครื่องกล (Mechanical)': 'ซ่อมบำรุงเครื่องกล (M&C)',
      'ซ่อมบำรุงไฟฟ้า (Electrical)': 'ซ่อมบำรุงไฟฟ้า',
      'เครื่องมือวัดและควบคุม (Instrument)': 'เครื่องมือวัด Instrument'
    };
    const teamVal = legacyTeamMap[wo.maintenanceTeam] || wo.maintenanceTeam || 'ซ่อมบำรุงเครื่องกล (M&C)';
    ensureSelectOption(teamEl, teamVal);
    teamEl.value = teamVal;
    document.getElementById('wo-urgency').value = wo.urgency || 'urgent';
    document.getElementById('wo-symptom').value = wo.symptom || '';
    document.getElementById('wo-status').value = wo.status || 'requested';
    document.getElementById('wo-technician').value = wo.technician || '';
    document.getElementById('wo-inspector').value = wo.inspector || '';
    document.getElementById('wo-action').value = wo.actionTaken || '';
    document.getElementById('wo-parts').value = wo.partsUsed || '';
    const checkedArr = Array.isArray(wo.handoverChecklist) ? wo.handoverChecklist.map(String) : [];
    document.querySelectorAll('#wo-handover-checklist input[name="wo-checklist"]').forEach((cb) => {
      cb.checked = checkedArr.includes(cb.value);
    });
    const noteEl = document.getElementById('wo-handover-note');
    if (noteEl) noteEl.value = wo.handoverNote || '';
    updateWoChecklistBadge();
    state.woPhotos = Array.isArray(wo.photos) ? [...wo.photos] : (wo.photo ? [wo.photo] : []);
    state.woAfterPhotos = Array.isArray(wo.afterPhotos) ? [...wo.afterPhotos] : [];
    renderWoPhotoPreview();
    renderWoAfterPhotoPreview();

    if (wo.linkedLogId && wo.linkedLogCode) {
      document.getElementById('wo-linked-log-text').innerHTML =
        `เชื่อมโยงกับบันทึกเปลี่ยนกะ <strong>${esc(wo.linkedLogCode)}</strong>`;
      document.getElementById('wo-linked-log-banner').classList.remove('hidden');
    }

    document.getElementById('wo-form-heading').textContent = `แก้ไขใบงานแจ้งซ่อม (${wo.code})`;
    document.getElementById('wo-btn-submit').textContent = '💾 บันทึกการแก้ไขใบแจ้งซ่อม';
    document.getElementById('btn-cancel-edit-wo').classList.remove('hidden');

    closeModal();
    navigate('work-orders');
    document.getElementById('wo-entry-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleWorkOrderSubmit(e) {
    e.preventDefault();
    const date = document.getElementById('wo-date').value;
    const time = document.getElementById('wo-time').value;
    const requester = document.getElementById('wo-requester').value;
    const machineNumber = document.getElementById('wo-machine-no').value.trim();
    const department = document.getElementById('wo-dept').value.trim();
    const symptom = document.getElementById('wo-symptom').value.trim();

    if (!date || !time || !requester || !machineNumber || !department || !symptom) {
      showToast('กรุณากรอก วันที่, เวลา, ผู้แจ้ง, หมายเลขเครื่องจักร, แผนก และอาการเสีย ให้ครบถ้วน', 'warn');
      return;
    }

    const status = document.getElementById('wo-status').value;
    const inspector = document.getElementById('wo-inspector').value.trim();
    const handoverChecklist = getSelectedWoChecklist();
    const handoverNote = (document.getElementById('wo-handover-note')?.value || '').trim();
    if (status === 'completed' && !inspector) {
      showToast('กรุณาระบุชื่อผู้ตรวจรับงาน (หัวหน้างาน / ฝ่ายผลิต / QA) ก่อนปิดใบงาน', 'warn');
      document.getElementById('wo-inspector').focus();
      return;
    }
    const payload = {
      id: document.getElementById('wo-id').value || undefined,
      linkedLogId: document.getElementById('wo-linked-log-id').value || '',
      date,
      time,
      requester,
      machineNumber,
      machineName: document.getElementById('wo-machine-name').value.trim(),
      department,
      maintenanceTeam: document.getElementById('wo-team').value,
      urgency: document.getElementById('wo-urgency').value,
      symptom,
      status,
      technician: document.getElementById('wo-technician').value.trim(),
      inspector,
      actionTaken: document.getElementById('wo-action').value.trim(),
      partsUsed: document.getElementById('wo-parts').value.trim(),
      completedAt: status === 'completed' ? `${Utils.todayISO()} ${Utils.nowTimeHHMM()}` : '',
      photos: [...state.woPhotos],
      photo: state.woPhotos[0] || '',
      afterPhotos: [...state.woAfterPhotos],
      handoverChecklist,
      handoverNote
    };

    const saved = Store.saveWorkOrder(payload);
    resetWorkOrderForm();
    setWoFormCollapsed(true);
    renderWorkOrders();
    updateSidebarBadges();
    showToast(`บันทึกใบงานแจ้งซ่อม ${saved.code} เรียบร้อยแล้ว`, 'success');
  }

  function renderWorkOrders() {
    updateSidebarBadges();
    const q = (document.getElementById('wf-search').value || '').trim().toLowerCase();
    const fTeam = document.getElementById('wf-team').value;
    const fUrg = document.getElementById('wf-urgency').value;
    const fStatus = document.getElementById('wf-status').value;

    const all = Store.getWorkOrders();
    let list = all;
    if (q) {
      list = list.filter((w) => [w.code, w.machineNumber, w.machineName, w.symptom, w.technician, w.requester, w.maintenanceTeam].join(' ').toLowerCase().includes(q));
    }
    if (fTeam) list = list.filter((w) => w.maintenanceTeam === fTeam);
    if (fUrg) list = list.filter((w) => w.urgency === fUrg);
    if (fStatus) list = list.filter((w) => w.status === fStatus);

    const breakdownCount = list.filter((w) => w.urgency === 'breakdown' && w.status !== 'completed').length;
    const activeCount = list.filter((w) => w.status !== 'completed').length;
    const doneCount = list.filter((w) => w.status === 'completed').length;

    document.getElementById('wo-summary-strip').innerHTML = `
      <span class="summary-strip-item">ทั้งหมด <strong>${list.length}</strong> ใบงาน</span>
      <span class="summary-strip-item">ฉุกเฉินค้างซ่อม: <strong style="color:var(--red);">${breakdownCount}</strong></span>
      <span class="summary-strip-item">กำลังติดตาม/รอซ่อม: <strong style="color:var(--amber);">${activeCount}</strong></span>
      <span class="summary-strip-item">ซ่อมเสร็จแล้ว: <strong style="color:var(--green);">${doneCount}</strong></span>
    `;

    const container = document.getElementById('wo-list-container');
    if (!list.length) {
      container.innerHTML = `<div class="card empty-state"><p>ไม่พบใบงานแจ้งซ่อมตามเงื่อนไขที่เลือก</p></div>`;
      return;
    }

    const editSvg = `<svg class="inline-svg" style="margin:0;width:15px;height:15px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
    const trashSvg = `<svg class="inline-svg" style="margin:0;width:15px;height:15px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>`;
    const printSvg = `<svg class="inline-svg" style="margin:0;width:15px;height:15px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`;

    container.innerHTML = list.map((w) => {
      const uInfo = Utils.woUrgencyInfo(w.urgency);
      const cardCls = w.status === 'completed' ? 'wo-completed' : w.urgency === 'breakdown' ? 'wo-breakdown' : 'wo-urgent';
      return `
        <article class="wo-card ${cardCls}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            <div class="action-group">
              <span class="code-badge">${esc(w.code)}</span>
              <span class="pill ${uInfo.pill}">${esc(uInfo.short)}</span>
              <span class="code-badge">${esc(w.machineNumber)}</span>
              ${w.machineName ? `<span class="pill pill-slate">${esc(w.machineName)}</span>` : ''}
            </div>
            <span class="text-muted">${esc(Utils.formatDateRefineTH(w.date))} • ${esc(Utils.formatTimeTH(w.time))}</span>
          </div>

          <div class="mconcern-title" style="cursor:pointer;margin-top:2px;" data-open-wo="${esc(w.id)}">${esc(w.symptom)}</div>
          ${(() => {
            const beforeImgs = Array.isArray(w.photos) && w.photos.length ? w.photos : (w.photo ? [w.photo] : []);
            const afterImgs = Array.isArray(w.afterPhotos) ? w.afterPhotos.filter(Boolean) : [];
            if (!beforeImgs.length && !afterImgs.length) return '';
            let out = '<div class="wo-card-photo-group">';
            if (beforeImgs.length) {
              out += `<div class="wo-card-photo-row"><span class="wo-photo-badge wo-badge-before">ก่อนซ่อม</span><div class="card-photo-strip" style="margin:0;">${beforeImgs.map((src, i) => `<img class="card-photo-thumb" src="${src}" alt="รูปก่อนซ่อม ${i + 1}" data-zoom-wo="${esc(w.id)}" data-zoom-idx="${i}" title="แตะเพื่อซูมขยาย" />`).join('')}</div></div>`;
            }
            if (afterImgs.length) {
              out += `<div class="wo-card-photo-row"><span class="wo-photo-badge wo-badge-after">หลังซ่อม</span><div class="card-photo-strip" style="margin:0;">${afterImgs.map((src, i) => `<img class="card-photo-thumb" src="${src}" alt="รูปหลังซ่อม ${i + 1}" data-zoom-wo="${esc(w.id)}" data-zoom-idx="${beforeImgs.length + i}" title="แตะเพื่อซูมขยาย" />`).join('')}</div></div>`;
            }
            return out + '</div>';
          })()}
          <div class="mlog-meta" style="margin-top:6px;">
            <span class="pill pill-blue">${esc(w.maintenanceTeam)}</span>
            <span class="pill pill-slate">${esc(w.department)}</span>
            <span class="text-muted">ผู้แจ้ง: <strong>${esc(w.requester)}</strong></span>
            ${w.technician ? `<span class="text-muted">ช่าง: <strong>${esc(w.technician)}</strong></span>` : ''}
            ${w.inspector ? `<span class="text-muted">ตรวจรับ: <strong>${esc(w.inspector)}</strong></span>` : ''}
            ${(Array.isArray(w.handoverChecklist) && w.handoverChecklist.length) ? `<span class="wo-photo-badge wo-badge-after">✓ GMP/5S ${w.handoverChecklist.length}/5</span>` : ''}
          </div>

          ${w.actionTaken ? `<div class="text-muted" style="background:rgba(240,249,255,0.75);padding:7px 10px;border-radius:9px;margin-bottom:8px;">ผลการซ่อม: ${esc(w.actionTaken)}</div>` : ''}

          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding-top:8px;border-top:1px dashed rgba(125,211,252,0.55);">
            <select class="status-select-inline" data-quick-wo-status="${esc(w.id)}" aria-label="สถานะ ${esc(w.code)}">
              <option value="requested" ${w.status === 'requested' ? 'selected' : ''}>🔵 แจ้งซ่อมแล้ว</option>
              <option value="in_repair" ${w.status === 'in_repair' ? 'selected' : ''}>🟡 กำลังซ่อม</option>
              <option value="waiting_part" ${w.status === 'waiting_part' ? 'selected' : ''}>🟣 รออะไหล่</option>
              <option value="completed" ${w.status === 'completed' ? 'selected' : ''}>🟢 ซ่อมเสร็จแล้ว</option>
            </select>
            <div class="action-group">
              ${w.linkedLogCode ? `<button type="button" class="link-badge" data-open-log="${esc(w.linkedLogId)}">${esc(w.linkedLogCode)}</button>` : ''}
              <button type="button" class="btn btn-outline btn-xs" style="color:#0284c7;" data-print-wo="${esc(w.id)}" title="พิมพ์ใบแจ้งซ่อม">${printSvg}</button>
              <button type="button" class="btn btn-outline btn-xs" style="color:#0284c7;" data-edit-wo="${esc(w.id)}" title="แก้ไข/อัปเดตผลซ่อม">${editSvg}</button>
              <button type="button" class="btn btn-danger-outline btn-xs" data-delete-wo="${esc(w.id)}" title="ลบ">${trashSvg}</button>
            </div>
          </div>
        </article>`;
    }).join('');
  }

  function openWorkOrderModal(woId) {
    const w = Store.getWorkOrderById(woId);
    if (!w) return;
    const uInfo = Utils.woUrgencyInfo(w.urgency);
    const sInfo = Utils.woStatusInfo(w.status);

    const bodyHTML = `
      <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:12px;align-items:center;">
        <span class="code-badge">${esc(w.code)}</span>
        <span class="pill ${uInfo.pill}">${esc(uInfo.label)}</span>
        <span class="pill ${sInfo.pill}">${esc(sInfo.label)}</span>
        ${w.linkedLogCode ? `<button type="button" class="link-badge" data-open-log="${esc(w.linkedLogId)}">บันทึกกะ ${esc(w.linkedLogCode)}</button>` : ''}
      </div>

      <div class="detail-grid">
        <div class="detail-box">
          <div class="detail-box-label">หมายเลขเครื่องจักร / ตำแหน่ง</div>
          <div class="detail-box-value"><strong>${esc(w.machineNumber)}</strong>${w.machineName ? `<br/>${esc(w.machineName)}` : ''}</div>
        </div>
        <div class="detail-box">
          <div class="detail-box-label">หน่วยงานซ่อมบำรุง / แผนก</div>
          <div class="detail-box-value"><strong>${esc(w.maintenanceTeam)}</strong><br/>${esc(w.department)}</div>
        </div>
        <div class="detail-box">
          <div class="detail-box-label">วันที่แจ้ง / ผู้แจ้งซ่อม</div>
          <div class="detail-box-value">${esc(Utils.formatDateRefineTH(w.date))} ${esc(Utils.formatTimeTH(w.time))}<br/>ผู้แจ้ง: <strong>${esc(w.requester)}</strong></div>
        </div>
        <div class="detail-box">
          <div class="detail-box-label">ช่างผู้ดำเนินการ / ผู้ตรวจรับ</div>
          <div class="detail-box-value">ช่าง: <strong>${esc(w.technician || '-')}</strong><br/>ตรวจรับ: <strong>${esc(w.inspector || '-')}</strong></div>
        </div>
      </div>

      <div class="detail-box" style="margin-bottom:10px;">
        <div class="detail-box-label">อาการเสีย / ความผิดปกติที่พบ</div>
        <div class="detail-box-value">${esc(w.symptom)}</div>
      </div>

      ${(() => {
        const beforeImgs = Array.isArray(w.photos) && w.photos.length ? w.photos : (w.photo ? [w.photo] : []);
        if (!beforeImgs.length) return '';
        return `
          <div class="wo-detail-photo-head"><span class="wo-photo-badge wo-badge-before">ก่อนซ่อม / จุดชำรุด</span><span>รูปภาพอาการเสีย (${beforeImgs.length} รูป)</span></div>
          <div class="detail-photos" style="margin-bottom:12px;">${beforeImgs.map((src, idx) => `<div class="detail-photo-card"><div class="detail-box-label">ก่อนซ่อม รูปที่ ${idx + 1}</div><img src="${src}" alt="รูปก่อนซ่อม ${idx + 1}" data-zoom-wo="${esc(w.id)}" data-zoom-idx="${idx}" title="แตะเพื่อซูมขยาย" /><span class="photo-zoom-hint">🔍 แตะที่ภาพเพื่อซูมขยาย</span></div>`).join('')}</div>`;
      })()}

      <div class="detail-box" style="margin-bottom:10px;background:var(--teal-soft);border-color:var(--teal-border);">
        <div class="detail-box-label" style="color:var(--teal-hover);">รายละเอียดการซ่อมแก้ไข &amp; อะไหล่ที่ใช้</div>
        <div class="detail-box-value">${esc(w.actionTaken || 'ยังไม่ได้บันทึกผลการซ่อม')}${w.partsUsed ? `\n\nอะไหล่ที่ใช้: ${esc(w.partsUsed)}` : ''}</div>
      </div>

      ${(() => {
        const beforeCount = Array.isArray(w.photos) && w.photos.length ? w.photos.length : (w.photo ? 1 : 0);
        const afterImgs = Array.isArray(w.afterPhotos) ? w.afterPhotos.filter(Boolean) : [];
        if (!afterImgs.length) return '';
        return `
          <div class="wo-detail-photo-head"><span class="wo-photo-badge wo-badge-after">หลังซ่อม / ตรวจรับ</span><span>รูปภาพหลังดำเนินการซ่อม (${afterImgs.length} รูป)</span></div>
          <div class="detail-photos" style="margin-bottom:12px;">${afterImgs.map((src, idx) => `<div class="detail-photo-card"><div class="detail-box-label">หลังซ่อม รูปที่ ${idx + 1}</div><img src="${src}" alt="รูปหลังซ่อม ${idx + 1}" data-zoom-wo="${esc(w.id)}" data-zoom-idx="${beforeCount + idx}" title="แตะเพื่อซูมขยาย" /><span class="photo-zoom-hint">🔍 แตะที่ภาพเพื่อซูมขยาย</span></div>`).join('')}</div>`;
      })()}

      ${(() => {
        const checked = Array.isArray(w.handoverChecklist) ? w.handoverChecklist.map(String) : [];
        return `
          <div class="wo-handover-box" style="margin-top:10px;">
            <div class="wo-handover-head" style="margin-bottom:6px;">
              <div class="wo-handover-title">✓ การตรวจรับงาน &amp; Checklist ความสะอาดหลังซ่อม (GMP / 5S Handover)</div>
              <span class="wo-photo-badge wo-badge-after">ผ่าน ${checked.length}/5 ข้อ</span>
            </div>
            <div class="text-muted" style="margin-bottom:6px;">ผู้ตรวจรับงาน: <strong>${esc(w.inspector || 'ยังไม่ระบุ')}</strong></div>
            <div class="wo-detail-checklist">
              ${WO_HANDOVER_ITEMS.map(([k, txt]) => {
                const ok = checked.includes(k);
                return `<div class="wo-detail-check-row ${ok ? 'is-passed' : ''}"><span>${ok ? '☑' : '☐'}</span><span>${esc(txt)}</span></div>`;
              }).join('')}
            </div>
            ${w.handoverNote ? `<div class="text-muted" style="margin-top:8px;padding-top:6px;border-top:1px dashed rgba(16,185,129,0.4);">หมายเหตุการตรวจรับ: <strong>${esc(w.handoverNote)}</strong></div>` : ''}
          </div>`;
      })()}
    `;

    const footerHTML = `
      <div class="action-group">
        <button type="button" class="btn btn-primary btn-sm" data-edit-wo="${esc(w.id)}">แก้ไข / อัปเดตผลซ่อม</button>
        ${w.status !== 'completed' ? `<button type="button" class="btn btn-success btn-sm" data-complete-wo-modal="${esc(w.id)}">ซ่อมเสร็จ / ตรวจรับแล้ว</button>` : ''}
      </div>
      <button type="button" class="btn btn-outline btn-sm" id="modal-close-bottom">ปิดหน้าต่าง</button>
    `;

    openModal(
      `ใบงานแจ้งซ่อม ${w.code}`,
      `${w.machineNumber} • ${w.maintenanceTeam}`,
      bodyHTML,
      footerHTML,
      () => Exporter.printWorkOrderReport(w)
    );
  }

  /* ========================================================================
     VIEW 2: DASHBOARD
     ======================================================================== */
  function renderDashboard() {
    updateSidebarBadges();
    const stats = Store.getStats();
    const recentLogs = Store.getLogEntries('desc').slice(0, 6);
    const concerns = Store.getConcerns();

    document.getElementById('dashboard-kpis').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">รายการบันทึกเปลี่ยนกะ</span>
          <span class="kpi-icon">📋</span>
        </div>
        <div class="kpi-value">${stats.totalLogs}</div>
        <div class="kpi-foot">บันทึกวันนี้ <strong>${stats.todayLogs}</strong> รายการ</div>
      </div>

      <div class="kpi-card kpi-amber">
        <div class="kpi-top">
          <span class="kpi-label">เวลารวมหยุด/ดำเนินการ (Total)</span>
          <span class="kpi-icon">⏱️</span>
        </div>
        <div class="kpi-value">${esc(Utils.formatDurationHours(stats.totalDowntimeMinutes))}</div>
        <div class="kpi-foot">ปัญหาเครื่องจักรทั้งหมด <strong>${stats.machineIssuesCount}</strong> ครั้ง</div>
      </div>

      <div class="kpi-card kpi-red">
        <div class="kpi-top">
          <span class="kpi-label">Concern ที่ยังไม่ปิด</span>
          <span class="kpi-icon">⚠️</span>
        </div>
        <div class="kpi-value">${stats.openConcerns}</div>
        <div class="kpi-foot">ปัญหาหน้างานที่กำลังแก้ไข/ติดตาม</div>
      </div>

      <div class="kpi-card kpi-teal">
        <div class="kpi-top">
          <span class="kpi-label">ข้อเสนอ Kaizen</span>
          <span class="kpi-icon">💡</span>
        </div>
        <div class="kpi-value">${stats.totalKaizen}</div>
        <div class="kpi-foot">ปรับปรุงสำเร็จแล้ว <strong>${stats.closedKaizen}</strong> เรื่อง</div>
      </div>
    `;

    // Recent Logs
    const recentBox = document.getElementById('dashboard-recent-logs');
    if (!recentLogs.length) {
      recentBox.innerHTML = `<div class="empty-state"><div class="empty-state-icon">📋</div><p>ยังไม่มีข้อมูลบันทึกเปลี่ยนกะ</p></div>`;
    } else {
      recentBox.innerHTML = `<div class="compact-list">` + recentLogs.map((l) => {
        return `
          <div class="compact-item">
            <div class="compact-item-main">
              <div class="compact-item-title" style="cursor:pointer;" data-open-log="${esc(l.id)}">${esc(l.detail)}</div>
              <div class="compact-item-meta">
                <span>${esc(Utils.formatDateRefineTH(l.date))} • ${esc(Utils.formatTimeTH(l.time))}${l.toTime ? ` - ${esc(Utils.formatTimeTH(l.toTime))}` : ''}</span>
                ${l.totalMinutes ? `<span class="pill pill-amber">รวม ${esc(Utils.formatDurationTH(l.totalMinutes))}</span>` : ''}
                ${l.machineNumber ? `<span class="code-badge">${esc(l.machineNumber)}</span>` : ''}
                <span class="pill pill-blue">${esc(l.recorder)}</span>
              </div>
            </div>
            <button type="button" class="btn btn-outline btn-xs" data-open-log="${esc(l.id)}">ดู</button>
          </div>`;
      }).join('') + `</div>`;
    }

    // Downtime & Machine Events
    document.getElementById('dash-downtime-total').textContent = Utils.formatDurationHours(stats.totalDowntimeMinutes);
    const dtBox = document.getElementById('dashboard-downtime-list');
    const dtList = [...stats.downtimeEvents].sort((a, b) => (b.totalMinutes || 0) - (a.totalMinutes || 0));
    if (!dtList.length) {
      dtBox.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🎉</div><p>ไม่มีรายการหยุดเครื่องหรือปัญหาเครื่องจักร</p></div>`;
    } else {
      dtBox.innerHTML = `<div class="compact-list">` + dtList.slice(0, 6).map((l) => {
        return `
          <div class="compact-item">
            <div class="compact-item-main">
              <div class="compact-item-title" style="cursor:pointer;" data-open-log="${esc(l.id)}">${esc(l.detail)}</div>
              <div class="compact-item-meta">
                <span>${esc(Utils.formatDateRefineTH(l.date))}</span>
                <span class="type-tag ${Utils.logTypeClass(l.type)}">${esc(l.type)}</span>
                ${l.machineNumber ? `<span class="code-badge">${esc(l.machineNumber)}</span>` : ''}
                ${l.totalMinutes ? `<span class="pill pill-red">รวม ${esc(Utils.formatDurationTH(l.totalMinutes))}</span>` : ''}
              </div>
            </div>
            <button type="button" class="btn btn-outline btn-xs" data-open-log="${esc(l.id)}">ดู</button>
          </div>`;
      }).join('') + `</div>`;
    }

    // Active Concerns & Kaizen
    const activeConcerns = concerns.filter((c) => c.status !== 'closed');
    const concernsBox = document.getElementById('dashboard-active-concerns');
    if (!activeConcerns.length) {
      concernsBox.innerHTML = `<div class="empty-state"><div class="empty-state-icon">✨</div><p>ปิดงาน Concern และ Kaizen ครบทุกรายการแล้ว</p></div>`;
    } else {
      concernsBox.innerHTML = `<div class="compact-list">` + activeConcerns.slice(0, 6).map((c) => {
        const tInfo = Utils.typeInfo(c.type);
        const pInfo = Utils.priorityInfo(c.priority);
        const sInfo = Utils.concernStatusInfo(c.status);
        return `
          <div class="compact-item">
            <div class="compact-item-main">
              <div class="compact-item-title" style="cursor:pointer;" data-open-concern="${esc(c.id)}">${esc(c.title)}</div>
              <div class="compact-item-meta">
                <span class="code-badge">${esc(c.code)}</span>
                <span class="pill ${tInfo.pill}">${tInfo.emoji} ${esc(tInfo.label)}</span>
                ${c.machineNumber ? `<span class="code-badge">${esc(c.machineNumber)}</span>` : ''}
                <span class="pill ${pInfo.pill}">${esc(pInfo.label)}</span>
                <span class="pill ${sInfo.pill}">${esc(sInfo.label)}</span>
                ${c.linkedLogCode ? `<button type="button" class="link-badge" data-open-log="${esc(c.linkedLogId)}">🔗 ${esc(c.linkedLogCode)}</button>` : ''}
              </div>
            </div>
            <button type="button" class="btn btn-outline btn-xs" data-open-concern="${esc(c.id)}">เปิดดู</button>
          </div>`;
      }).join('') + `</div>`;
    }

    // Breakdown
    const breakdownBox = document.getElementById('dashboard-breakdown');
    const total = concerns.length || 1;
    const statusBuckets = [
      { key: 'open', label: '🔵 เปิดเรื่อง (Open)', cls: '' },
      { key: 'in_progress', label: '🟡 กำลังดำเนินการ (In Progress)', cls: 'progress-fill-amber' },
      { key: 'verify', label: '🟣 รอตรวจสอบ (Verify)', cls: 'progress-fill-purple' },
      { key: 'closed', label: '🟢 ปิดงานสำเร็จ (Closed)', cls: 'progress-fill-green' }
    ];
    const linkedCount = concerns.filter((c) => Boolean(c.linkedLogId)).length;

    breakdownBox.innerHTML = statusBuckets.map((b) => {
      const count = concerns.filter((c) => c.status === b.key).length;
      const pct = Math.round((count / total) * 100);
      return `
        <div class="progress-row">
          <div class="progress-row-head">
            <span>${b.label}</span>
            <strong>${count} รายการ (${concerns.length ? pct : 0}%)</strong>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${b.cls}" style="width:${concerns.length ? pct : 0}%"></div>
          </div>
        </div>`;
    }).join('') + `
      <div class="detail-box mt-16">
        <div class="detail-box-label">การเชื่อมโยง 2 แบบฟอร์ม</div>
        <div class="detail-box-value">มี <strong>${linkedCount}</strong> จาก ${concerns.length} รายการ ที่ส่งต่อมาจากตารางบันทึกเปลี่ยนกะโดยตรง</div>
      </div>
    `;
  }

  /* ========================================================================
     VIEW 3: CONCERN / KAIZEN FORM
     ======================================================================== */
  function populateLinkedLogDropdown(selectedId = '') {
    const sel = document.getElementById('cf-linked-log-select');
    const logs = Store.getLogEntries('desc');
    sel.innerHTML = `<option value="">-- ไม่เชื่อมโยงบันทึกเปลี่ยนกะ --</option>` +
      logs.map((l) => {
        const snippet = (l.detail || '').slice(0, 48) + ((l.detail || '').length > 48 ? '...' : '');
        return `<option value="${esc(l.id)}">${esc(l.code)} | ${esc(Utils.formatDateRefineTH(l.date))} ${esc(Utils.formatTimeTH(l.time))} | ${esc(snippet)}</option>`;
      }).join('');
    if (selectedId) sel.value = selectedId;
  }

  function renderPhotoPreview(which) {
    const data = which === 'before' ? state.photoBeforeData : state.photoAfterData;
    const container = document.getElementById(`preview-photo-${which}`);
    if (!data) {
      container.innerHTML = '';
      return;
    }
    container.innerHTML = `
      <img src="${data}" alt="ภาพประกอบ ${which}" data-zoom-cf-form="${which}" title="แตะเพื่อซูมขยาย" />
      <div class="photo-preview-actions">
        <button type="button" class="btn btn-outline btn-xs" data-zoom-cf-form="${which}">🔍 ซูมดูภาพ</button>
        <button type="button" class="btn btn-danger-outline btn-xs" data-clear-photo="${which}">ลบรูปภาพ</button>
      </div>
    `;
  }

  function resetConcernForm() {
    document.getElementById('concern-kaizen-form').reset();
    document.getElementById('cf-id').value = '';
    document.getElementById('cf-date').value = Utils.todayISO();
    document.getElementById('cf-dept').value = 'รีไฟน์ LE';
    updateMachineNameHint('cf-machine', '');
    document.getElementById('cf-reporter').value = Store.getLastRecorder() || '';
    document.getElementById('cf-due').value = Utils.todayISO(7);
    document.querySelector('input[name="cf-type"][value="concern"]').checked = true;
    document.getElementById('cf-linked-log-banner').classList.add('hidden');
    document.getElementById('cf-form-heading').textContent = 'แบบฟอร์มแจ้ง Concern List / ข้อเสนอปรับปรุง Kaizen';
    document.getElementById('cf-btn-submit').textContent = '💾 บันทึก Concern / Kaizen';
    state.photoBeforeData = '';
    state.photoAfterData = '';
    renderPhotoPreview('before');
    renderPhotoPreview('after');
    populateLinkedLogDropdown('');
  }

  function openEscalateFromLog(logId, defaultType = 'concern') {
    const log = Store.getLogById(logId);
    if (!log) return;

    resetConcernForm();
    document.querySelector(`input[name="cf-type"][value="${defaultType === 'kaizen' ? 'kaizen' : 'concern'}"]`).checked = true;
    document.getElementById('cf-date').value = log.date || Utils.todayISO();
    document.getElementById('cf-dept').value = log.department || 'รีไฟน์ LE';
    document.getElementById('cf-machine').value = log.machineNumber || '';
    document.getElementById('cf-reporter').value = log.recorder || '';
    populateLinkedLogDropdown(log.id);

    const timeText = log.toTime
      ? `เวลา ${Utils.formatTimeTH(log.time)} - ${Utils.formatTimeTH(log.toTime)} (เวลารวม ${Utils.formatDurationTH(log.totalMinutes)})`
      : `เวลา ${Utils.formatTimeTH(log.time)}`;

    document.getElementById('cf-title').value = log.detail || '';
    document.getElementById('cf-problem').value =
      `${log.detail}\n[อ้างอิงบันทึกกะ ${log.code}: ${Utils.formatDateRefineTH(log.date)} ${timeText}${log.machineNumber ? ` | เครื่องจักร: ${log.machineNumber}` : ''}]`;

    if ((log.type || '').includes('เครื่องจักร')) {
      document.getElementById('cf-category').value = 'ปัญหาเครื่องจักรและซ่อมบำรุง (Machine)';
      document.getElementById('cf-priority').value = 'high';
    } else if ((log.type || '').includes('ไฟฟ้า') || (log.type || '').includes('เครื่องมือวัด')) {
      document.getElementById('cf-category').value = 'เครื่องมือวัดและไฟฟ้า (Instrument/Elec)';
    }

    if (log.totalMinutes && log.totalMinutes > 0) {
      document.getElementById('cf-priority').value = log.totalMinutes >= 30 ? 'high' : 'medium';
      const dtCheck = document.querySelector('#cf-benefits-group input[value="ลด Downtime/หยุดเครื่อง"]');
      if (dtCheck) dtCheck.checked = true;
    }

    const banner = document.getElementById('cf-linked-log-banner');
    document.getElementById('cf-linked-log-text').innerHTML =
      `กำลังส่งต่อรายการจากบันทึกกะ <strong>${esc(log.code)}</strong> (${esc(Utils.formatDateRefineTH(log.date))} • ${esc(Utils.formatTimeTH(log.time))}${log.machineNumber ? ` • เครื่องจักร ${esc(log.machineNumber)}` : ''})`;
    banner.classList.remove('hidden');

    closeModal();
    navigate('concern-form', { preserveForm: true });
    showToast(`ดึงข้อมูลจากรายการ ${log.code} มายังแบบฟอร์มแล้ว`, 'info');
  }

  function loadConcernIntoForm(concernId) {
    const item = Store.getConcernById(concernId);
    if (!item) return;
    resetConcernForm();

    document.getElementById('cf-id').value = item.id;
    const typeRadio = document.querySelector(`input[name="cf-type"][value="${item.type}"]`);
    if (typeRadio) typeRadio.checked = true;

    document.getElementById('cf-date').value = item.date || Utils.todayISO();
    document.getElementById('cf-dept').value = item.department || '';
    document.getElementById('cf-machine').value = item.machineNumber || '';
    updateMachineNameHint('cf-machine', item.machineNumber || '');
    document.getElementById('cf-reporter').value = item.reporter || '';
    document.getElementById('cf-category').value = item.category || 'ปัญหาเครื่องจักรและซ่อมบำรุง (Machine)';
    document.getElementById('cf-priority').value = item.priority || 'medium';
    populateLinkedLogDropdown(item.linkedLogId || '');

    document.getElementById('cf-title').value = item.title || '';
    document.getElementById('cf-problem').value = item.problem || '';
    document.getElementById('cf-root-cause').value = item.rootCause || '';
    document.getElementById('cf-proposal').value = item.proposal || '';

    const benefitsSet = new Set(item.benefits || []);
    document.querySelectorAll('#cf-benefits-group input[type="checkbox"]').forEach((cb) => {
      cb.checked = benefitsSet.has(cb.value);
    });

    document.getElementById('cf-owner').value = item.owner || '';
    document.getElementById('cf-due').value = item.dueDate || '';
    document.getElementById('cf-status').value = item.status || 'open';
    document.getElementById('cf-result').value = item.result || '';

    state.photoBeforeData = item.photoBefore || '';
    state.photoAfterData = item.photoAfter || '';
    renderPhotoPreview('before');
    renderPhotoPreview('after');

    if (item.linkedLogId && item.linkedLogCode) {
      document.getElementById('cf-linked-log-text').innerHTML =
        `เชื่อมโยงกับบันทึกเปลี่ยนกะ <strong>${esc(item.linkedLogCode)}</strong>`;
      document.getElementById('cf-linked-log-banner').classList.remove('hidden');
    }

    document.getElementById('cf-form-heading').textContent = `แก้ไขรายการ ${item.code}`;
    document.getElementById('cf-btn-submit').textContent = '💾 บันทึกการแก้ไข';

    closeModal();
    navigate('concern-form', { preserveForm: true });
  }

  function handleConcernFormSubmit(e) {
    e.preventDefault();
    const type = document.querySelector('input[name="cf-type"]:checked')?.value || 'concern';
    const date = document.getElementById('cf-date').value;
    const department = document.getElementById('cf-dept').value.trim();
    const machineNumber = document.getElementById('cf-machine').value.trim();
    const reporter = document.getElementById('cf-reporter').value.trim();
    const title = document.getElementById('cf-title').value.trim();
    const problem = document.getElementById('cf-problem').value.trim();
    const proposal = document.getElementById('cf-proposal').value.trim();

    if (!date || !department || !reporter || !title || !problem || !proposal) {
      showToast('กรุณากรอกข้อมูลในช่องที่มีเครื่องหมาย * ให้ครบถ้วน', 'warn');
      return;
    }

    const benefits = [];
    document.querySelectorAll('#cf-benefits-group input[type="checkbox"]:checked').forEach((cb) => {
      benefits.push(cb.value);
    });

    const linkedLogId = document.getElementById('cf-linked-log-select').value;

    const payload = {
      id: document.getElementById('cf-id').value || undefined,
      type,
      date,
      department,
      machineNumber,
      reporter,
      category: document.getElementById('cf-category').value,
      priority: document.getElementById('cf-priority').value,
      title,
      problem,
      rootCause: document.getElementById('cf-root-cause').value.trim(),
      proposal,
      benefits,
      owner: document.getElementById('cf-owner').value.trim(),
      dueDate: document.getElementById('cf-due').value,
      status: document.getElementById('cf-status').value,
      result: document.getElementById('cf-result').value.trim(),
      photoBefore: state.photoBeforeData,
      photoAfter: state.photoAfterData,
      linkedLogId
    };

    const saved = Store.saveConcern(payload);
    resetConcernForm();
    updateSidebarBadges();
    showToast(`บันทึกรายการ ${saved.code} เรียบร้อยแล้ว`, 'success');
    navigate('concern-tracker');
  }

  /* ========================================================================
     VIEW 4: CONCERN & KAIZEN TRACKER (LIST + KANBAN)
     ======================================================================== */
  function renderConcernTracker() {
    updateSidebarBadges();
    const query = (document.getElementById('ct-search').value || '').trim().toLowerCase();
    const fType = document.getElementById('ct-filter-type').value;
    const fStatus = document.getElementById('ct-filter-status').value;
    const fPriority = document.getElementById('ct-filter-priority').value;

    let list = Store.getConcerns();
    if (query) {
      list = list.filter((c) => {
        const hay = [
          c.code, c.title, c.problem, c.proposal, c.rootCause,
          c.department, c.machineNumber, c.reporter, c.owner, c.category, c.linkedLogCode
        ].join(' ').toLowerCase();
        return hay.includes(query);
      });
    }
    if (fType) list = list.filter((c) => c.type === fType);
    if (fStatus) list = list.filter((c) => c.status === fStatus);
    if (fPriority) list = list.filter((c) => c.priority === fPriority);

    const container = document.getElementById('concern-tracker-content');

    if (state.trackerDisplayMode === 'board') {
      renderConcernKanban(container, list);
      return;
    }

    if (!list.length) {
      container.innerHTML = `
        <div class="card empty-state">
          <div class="empty-state-icon">🎯</div>
          <p>ไม่พบรายการ Concern หรือ Kaizen ตามเงื่อนไขที่เลือก</p>
        </div>`;
      return;
    }

    if (isMobileScreen()) {
      container.innerHTML = `<div class="mobile-concern-list">` + list.map((c) => {
        const tInfo = Utils.typeInfo(c.type);
        const pInfo = Utils.priorityInfo(c.priority);
        return `
          <article class="mconcern-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
              <div class="action-group">
                <span class="code-badge">${esc(c.code)}</span>
                <span class="pill ${tInfo.pill}">${tInfo.emoji} ${esc(tInfo.label)}</span>
                <span class="pill ${pInfo.pill}">${pInfo.emoji} ${esc(pInfo.label)}</span>
              </div>
              ${c.machineNumber ? `<span class="code-badge">⚙️ ${esc(c.machineNumber)}</span>` : ''}
            </div>
            <div class="mconcern-title" data-open-concern="${esc(c.id)}">${esc(c.title)}</div>
            ${(c.photoBefore || c.photoAfter) ? `
              <div class="card-photo-strip">
                ${c.photoBefore ? `<img class="card-photo-thumb" src="${c.photoBefore}" alt="Before" data-zoom-concern="${esc(c.id)}" data-zoom-idx="0" title="แตะเพื่อซูมขยาย" />` : ''}
                ${c.photoAfter ? `<img class="card-photo-thumb" src="${c.photoAfter}" alt="After" data-zoom-concern="${esc(c.id)}" data-zoom-idx="${c.photoBefore ? 1 : 0}" title="แตะเพื่อซูมขยาย" />` : ''}
              </div>` : ''}
            <div class="text-muted" style="margin-bottom:8px;">
              🏢 ${esc(c.department)} • ผู้แจ้ง: ${esc(c.reporter)} • ${esc(Utils.formatDateRefineTH(c.date))}
              ${c.owner ? `<br/>👤 ผู้รับผิดชอบ: <strong>${esc(c.owner)}</strong>` : ''}
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding-top:8px;border-top:1px dashed rgba(125,211,252,0.55);">
              <select class="status-select-inline" data-quick-status="${esc(c.id)}" aria-label="เปลี่ยนสถานะ ${esc(c.code)}">
                <option value="open" ${c.status === 'open' ? 'selected' : ''}>🔵 เปิดเรื่อง</option>
                <option value="in_progress" ${c.status === 'in_progress' ? 'selected' : ''}>🟡 กำลังทำ</option>
                <option value="verify" ${c.status === 'verify' ? 'selected' : ''}>🟣 รอตรวจ</option>
                <option value="closed" ${c.status === 'closed' ? 'selected' : ''}>🟢 ปิดงาน</option>
              </select>
              <div class="action-group">
                ${c.linkedLogCode ? `<button type="button" class="link-badge" data-open-log="${esc(c.linkedLogId)}">🔗 ${esc(c.linkedLogCode)}</button>` : ''}
                <button type="button" class="btn btn-outline btn-xs" data-open-concern="${esc(c.id)}">👁️</button>
                <button type="button" class="btn btn-outline btn-xs" data-edit-concern="${esc(c.id)}">✏️</button>
                <button type="button" class="btn btn-danger-outline btn-xs" data-delete-concern="${esc(c.id)}">🗑️</button>
              </div>
            </div>
          </article>`;
      }).join('') + `</div>`;
      return;
    }

    container.innerHTML = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>รหัส / ประเภท</th>
              <th>หัวข้อ &amp; รายละเอียด</th>
              <th>แผนก / เครื่องจักร</th>
              <th>ความสำคัญ</th>
              <th>ผู้รับผิดชอบ / กำหนด</th>
              <th>สถานะ</th>
              <th>จัดการ</th>
            </tr>
          </thead>
          <tbody>
            ${list.map((c) => {
              const tInfo = Utils.typeInfo(c.type);
              const pInfo = Utils.priorityInfo(c.priority);
              return `
                <tr>
                  <td>
                    <div style="display:flex;flex-direction:column;gap:5px;align-items:flex-start;">
                      <span class="code-badge">${esc(c.code)}</span>
                      <span class="pill ${tInfo.pill}">${tInfo.emoji} ${esc(tInfo.label)}</span>
                      ${c.linkedLogCode ? `<button type="button" class="link-badge" data-open-log="${esc(c.linkedLogId)}">🔗 ${esc(c.linkedLogCode)}</button>` : ''}
                    </div>
                  </td>
                  <td style="max-width:340px;">
                    <div style="font-weight:700;cursor:pointer;color:var(--text);margin-bottom:3px;" data-open-concern="${esc(c.id)}">${esc(c.title)}</div>
                    <div class="text-muted">${esc(c.category)}</div>
                    <div class="text-muted" style="margin-top:4px;">${esc((c.proposal || '').slice(0, 95))}${(c.proposal || '').length > 95 ? '...' : ''}</div>
                  </td>
                  <td>
                    <div><strong>${esc(c.department)}</strong></div>
                    ${c.machineNumber ? `<div><span class="code-badge">${esc(c.machineNumber)}</span></div>` : ''}
                    <div class="text-muted" style="margin-top:3px;">แจ้งโดย: ${esc(c.reporter)} (${esc(Utils.formatDateRefineTH(c.date))})</div>
                  </td>
                  <td><span class="pill ${pInfo.pill}">${pInfo.emoji} ${esc(pInfo.label)}</span></td>
                  <td>
                    <div>${esc(c.owner || '-')}</div>
                    <div class="text-muted">${c.dueDate ? `กำหนด: ${esc(Utils.formatDateTH(c.dueDate))}` : '-'}</div>
                  </td>
                  <td>
                    <select class="status-select-inline" data-quick-status="${esc(c.id)}" aria-label="เปลี่ยนสถานะ ${esc(c.code)}">
                      <option value="open" ${c.status === 'open' ? 'selected' : ''}>🔵 เปิดเรื่อง</option>
                      <option value="in_progress" ${c.status === 'in_progress' ? 'selected' : ''}>🟡 กำลังทำ</option>
                      <option value="verify" ${c.status === 'verify' ? 'selected' : ''}>🟣 รอตรวจ</option>
                      <option value="closed" ${c.status === 'closed' ? 'selected' : ''}>🟢 ปิดงาน</option>
                    </select>
                  </td>
                  <td>
                    <div class="action-group">
                      <button type="button" class="btn btn-outline btn-xs" data-open-concern="${esc(c.id)}" title="ดูรายละเอียด">👁️</button>
                      <button type="button" class="btn btn-outline btn-xs" data-edit-concern="${esc(c.id)}" title="แก้ไข">✏️</button>
                      <button type="button" class="btn btn-outline btn-xs" data-print-concern="${esc(c.id)}" title="พิมพ์">🖨️</button>
                      <button type="button" class="btn btn-danger-outline btn-xs" data-delete-concern="${esc(c.id)}" title="ลบ">🗑️</button>
                    </div>
                  </td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderConcernKanban(container, list) {
    const cols = [
      { key: 'open', title: '🔵 เปิดเรื่อง (Open)' },
      { key: 'in_progress', title: '🟡 กำลังดำเนินการ' },
      { key: 'verify', title: '🟣 รอตรวจสอบ (Verify)' },
      { key: 'closed', title: '🟢 ปิดงานสำเร็จ' }
    ];

    container.innerHTML = `<div class="kanban-board">` +
      cols.map((col) => {
        const items = list.filter((c) => c.status === col.key);
        return `
          <div class="kanban-col">
            <div class="kanban-col-head">
              <span class="kanban-col-title">${col.title}</span>
              <span class="pill pill-slate">${items.length}</span>
            </div>
            <div class="kanban-cards">
              ${items.length
                ? items.map((c) => {
                    const tInfo = Utils.typeInfo(c.type);
                    const pInfo = Utils.priorityInfo(c.priority);
                    return `
                      <div class="kanban-card" data-open-concern="${esc(c.id)}">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                          <span class="code-badge">${esc(c.code)}</span>
                          <span class="pill ${tInfo.pill}">${tInfo.emoji} ${esc(tInfo.label)}</span>
                        </div>
                        <div class="kanban-card-title">${esc(c.title)}</div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
                          <span class="pill ${pInfo.pill}">${pInfo.emoji} ${esc(pInfo.label)}</span>
                          ${c.machineNumber ? `<span class="code-badge">${esc(c.machineNumber)}</span>` : ''}
                          ${c.linkedLogCode ? `<button type="button" class="link-badge" data-open-log="${esc(c.linkedLogId)}">🔗 ${esc(c.linkedLogCode)}</button>` : ''}
                        </div>
                        <div class="kanban-card-meta">
                          <span>👤 ${esc(c.owner || 'ยังไม่ระบุ')}</span>
                          <span>📅 ${c.dueDate ? esc(Utils.formatDateTH(c.dueDate)) : '-'}</span>
                        </div>
                      </div>`;
                  }).join('')
                : `<div class="text-muted" style="text-align:center;padding:24px 8px;">ไม่มีรายการ</div>`}
            </div>
          </div>`;
      }).join('') + `</div>`;
  }

  /* ========================================================================
     DETAIL MODALS (LOG ENTRY & CONCERN/KAIZEN)
     ======================================================================== */
  function openModal(title, subtitle, bodyHTML, footerHTML, printFn) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-subtitle').textContent = subtitle;
    document.getElementById('modal-body').innerHTML = bodyHTML;
    document.getElementById('modal-footer').innerHTML = footerHTML;
    state.currentModalPrintFn = printFn || null;
    document.getElementById('modal-btn-print').style.display = printFn ? 'inline-flex' : 'none';
    document.getElementById('detail-modal').classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('detail-modal').classList.add('hidden');
    state.currentModalPrintFn = null;
  }

  function confirmDeleteMessage(itemSummary, onConfirm) {
    const bodyHTML = `
      <div class="del-confirm-wrap">
        <div class="del-confirm-icon">
          <svg style="width:26px;height:26px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 6h18"/>
            <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/>
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
            <path d="M10 11v6M14 11v6"/>
          </svg>
        </div>
        <div class="del-confirm-title">คุณต้องการลบข้อความใช่หรือไม่</div>
        ${itemSummary ? `<div class="del-confirm-item">${esc(itemSummary)}</div>` : ''}
      </div>
    `;
    const footerHTML = `
      <button type="button" class="btn btn-outline btn-sm" id="modal-close-bottom">ยกเลิก</button>
      <button type="button" class="btn btn-danger-solid btn-sm" id="btn-confirm-delete-ok">ยืนยันลบข้อความ</button>
    `;
    openModal('ยืนยันการลบข้อมูล', 'กรุณาตรวจสอบรายการก่อนกดยืนยัน', bodyHTML, footerHTML, null);
    const okBtn = document.getElementById('btn-confirm-delete-ok');
    if (okBtn) {
      okBtn.addEventListener('click', () => {
        closeModal();
        if (typeof onConfirm === 'function') onConfirm();
      });
    }
  }

  function openLogModal(logId) {
    const l = Store.getLogById(logId);
    if (!l) return;

    const bodyHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;align-items:center;">
        <span class="code-badge">${esc(l.code)}</span>
        <span class="type-tag ${Utils.logTypeClass(l.type)}">${esc(l.type)}</span>
        ${l.totalMinutes ? `<span class="pill pill-amber">เวลารวม ${esc(Utils.formatDurationTH(l.totalMinutes))}</span>` : ''}
      </div>

      <div class="detail-grid">
        <div class="detail-box">
          <div class="detail-box-label">วันที่ / ช่วงเวลา</div>
          <div class="detail-box-value"><strong>${esc(Utils.formatDateRefineTH(l.date))}</strong><br/>เวลา ${esc(Utils.formatTimeTH(l.time))}${l.toTime ? ` ถึง ${esc(Utils.formatTimeTH(l.toTime))}` : ''}</div>
        </div>
        <div class="detail-box">
          <div class="detail-box-label">แผนก / หมายเลขเครื่องจักร / ผู้บันทึก</div>
          <div class="detail-box-value">แผนก: <strong>${esc(l.department)}</strong><br/>เครื่องจักร: <strong>${esc(l.machineNumber || '-')}</strong> | ผู้บันทึก: <strong>${esc(l.recorder)}</strong></div>
        </div>
      </div>

      <div class="detail-box">
        <div class="detail-box-label">รายละเอียด / ปัญหา / การแก้ไข (Detail)</div>
        <div class="detail-box-value">${esc(l.detail)}</div>
      </div>
      ${(l.photos && l.photos.length) ? `
        <div class="detail-photos">
          ${l.photos.map((src, idx) => `<div class="detail-photo-card"><div class="detail-box-label">รูปภาพที่ ${idx + 1}</div><img src="${src}" alt="รูปแนบ ${idx + 1}" data-zoom-log="${esc(l.id)}" data-zoom-idx="${idx}" title="แตะเพื่อซูมขยาย" /><span class="photo-zoom-hint">🔍 แตะที่ภาพเพื่อซูมขยาย</span></div>`).join('')}
        </div>` : ''}
    `;

    const linkedWo = l.linkedWorkOrderId ? Store.getWorkOrderById(l.linkedWorkOrderId) : null;
    const woActionFooter = l.type === 'ปัญหาเครื่องจักร'
      ? (linkedWo
          ? `<button type="button" class="btn-wo btn-wo-linked" data-open-wo="${esc(linkedWo.id)}">เปิดใบแจ้งซ่อม ${esc(linkedWo.code)}</button>`
          : `<button type="button" class="btn-wo" data-create-wo="${esc(l.id)}">เปิดใบแจ้งซ่อม</button>`)
      : '';

    const footerHTML = `
      <div class="action-group">
        ${woActionFooter}
        <button type="button" class="btn btn-outline btn-sm" data-edit-log="${esc(l.id)}">แก้ไขรายการ</button>
      </div>
      <button type="button" class="btn btn-outline btn-sm" id="modal-close-bottom">ปิดหน้าต่าง</button>
    `;

    openModal(
      `บันทึกเปลี่ยนกะ ${l.code}`,
      `${Utils.formatDateRefineTH(l.date)} • ${l.department}`,
      bodyHTML,
      footerHTML,
      () => Exporter.printLogTableReport([l], `รายละเอียดรายการ ${l.code}`)
    );
  }

  function openConcernModal(concernId) {
    const c = Store.getConcernById(concernId);
    if (!c) return;
    const tInfo = Utils.typeInfo(c.type);
    const pInfo = Utils.priorityInfo(c.priority);
    const sInfo = Utils.concernStatusInfo(c.status);

    const photosHTML = (c.photoBefore || c.photoAfter)
      ? `
        <div class="detail-photos">
          ${c.photoBefore ? `<div class="detail-photo-card"><div class="detail-box-label">รูปภาพก่อนปรับปรุง (Before)</div><img src="${c.photoBefore}" alt="Before" data-zoom-concern="${esc(c.id)}" data-zoom-idx="0" title="แตะเพื่อซูมขยาย" /><span class="photo-zoom-hint">🔍 แตะที่ภาพเพื่อซูมขยาย</span></div>` : ''}
          ${c.photoAfter ? `<div class="detail-photo-card"><div class="detail-box-label">รูปภาพหลังปรับปรุง (After)</div><img src="${c.photoAfter}" alt="After" data-zoom-concern="${esc(c.id)}" data-zoom-idx="${c.photoBefore ? 1 : 0}" title="แตะเพื่อซูมขยาย" /><span class="photo-zoom-hint">🔍 แตะที่ภาพเพื่อซูมขยาย</span></div>` : ''}
        </div>`
      : '';

    const bodyHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;align-items:center;">
        <span class="pill ${tInfo.pill}">${tInfo.emoji} ${esc(tInfo.fullLabel)}</span>
        <span class="pill ${pInfo.pill}">${pInfo.emoji} ความสำคัญ: ${esc(pInfo.label)}</span>
        <span class="pill ${sInfo.pill}">${sInfo.emoji} ${esc(sInfo.label)}</span>
        ${c.machineNumber ? `<span class="code-badge">⚙️ ${esc(c.machineNumber)}</span>` : ''}
        ${c.linkedLogCode ? `<button type="button" class="link-badge" data-open-log="${esc(c.linkedLogId)}">🔗 มาจากบันทึกกะ ${esc(c.linkedLogCode)}</button>` : ''}
      </div>

      <h3 style="font-size:17px;margin-bottom:14px;">${esc(c.title)}</h3>

      <div class="detail-grid">
        <div class="detail-box">
          <div class="detail-box-label">แผนก / เครื่องจักร &amp; หมวดหมู่</div>
          <div class="detail-box-value"><strong>${esc(c.department)}</strong>${c.machineNumber ? ` (${esc(c.machineNumber)})` : ''}<br/>${esc(c.category)}</div>
        </div>
        <div class="detail-box">
          <div class="detail-box-label">ผู้แจ้ง / ผู้รับผิดชอบ / กำหนดเสร็จ</div>
          <div class="detail-box-value">ผู้แจ้ง: ${esc(c.reporter)}<br/>ผู้รับผิดชอบ: <strong>${esc(c.owner || '-')}</strong> (${c.dueDate ? esc(Utils.formatDateTH(c.dueDate)) : 'ไม่ระบุกำหนด'})</div>
        </div>
      </div>

      <div class="detail-box" style="margin-bottom:12px;">
        <div class="detail-box-label">สภาพปัจจุบัน / ปัญหาที่พบ (Before)</div>
        <div class="detail-box-value">${esc(c.problem)}</div>
      </div>

      ${c.rootCause ? `
        <div class="detail-box" style="margin-bottom:12px;">
          <div class="detail-box-label">การวิเคราะห์สาเหตุ (Root Cause)</div>
          <div class="detail-box-value">${esc(c.rootCause)}</div>
        </div>` : ''}

      <div class="detail-box" style="margin-bottom:12px;border-color:var(--teal-border);background:var(--teal-soft);">
        <div class="detail-box-label" style="color:var(--teal-hover);">ข้อเสนอแนวทางแก้ไข / ปรับปรุง Kaizen (After)</div>
        <div class="detail-box-value">${esc(c.proposal)}</div>
      </div>

      ${(c.benefits && c.benefits.length) ? `
        <div style="margin-bottom:12px;display:flex;gap:6px;flex-wrap:wrap;">
          ${c.benefits.map((b) => `<span class="pill pill-teal">✨ ${esc(b)}</span>`).join('')}
        </div>` : ''}

      <div class="detail-box">
        <div class="detail-box-label">บันทึกผลการแก้ไขจริง / ผลลัพธ์หลังปรับปรุง</div>
        <div class="detail-box-value">${esc(c.result || 'ยังไม่ได้บันทึกผลการแก้ไข')}</div>
      </div>

      ${photosHTML}
    `;

    const footerHTML = `
      <div class="action-group">
        <button type="button" class="btn btn-teal btn-sm" data-edit-concern="${esc(c.id)}">✏️ แก้ไข / อัปเดตผล</button>
        ${c.status !== 'closed' ? `<button type="button" class="btn btn-success btn-sm" data-close-concern-modal="${esc(c.id)}">🟢 ปิดงานสำเร็จ</button>` : ''}
      </div>
      <button type="button" class="btn btn-outline btn-sm" id="modal-close-bottom">ปิดหน้าต่าง</button>
    `;

    openModal(
      `${c.code} — ${tInfo.label}`,
      `บันทึกเมื่อ ${Utils.formatDateRefineTH(c.date)} • โดย ${c.reporter}`,
      bodyHTML,
      footerHTML,
      () => Exporter.printConcernReport(c)
    );
  }

  /* ========================================================================
     SEARCHABLE MACHINE PICKER & INLINE AUTOCOMPLETE (205 MACHINES)
     ======================================================================== */
  function updateMachineNameHint(inputId, code) {
    const hintEl = document.getElementById(`name-${inputId}`);
    if (!hintEl || !Machines) return;
    const found = Machines.findByCode(code);
    if (found) {
      hintEl.textContent = `${found.code} — ${found.name}`;
      hintEl.classList.remove('hidden');
    } else {
      hintEl.textContent = '';
      hintEl.classList.add('hidden');
    }
  }

  function applySelectedMachine(inputId, code, name) {
    const input = document.getElementById(inputId);
    if (input) input.value = code;
    if (inputId === 'wo-machine-no') {
      const nameInput = document.getElementById('wo-machine-name');
      if (nameInput && name) nameInput.value = name;
    } else {
      updateMachineNameHint(inputId, code);
    }
    const ac = document.getElementById(`ac-${inputId}`);
    if (ac) ac.classList.add('hidden');
  }

  function bindMachineAutocomplete(inputId) {
    const input = document.getElementById(inputId);
    const listEl = document.getElementById(`ac-${inputId}`);
    if (!input || !listEl || !Machines) return;

    const renderAC = () => {
      const q = input.value.trim();
      updateMachineNameHint(inputId, q);
      if (!q) {
        listEl.classList.add('hidden');
        return;
      }
      const matches = Machines.search(q, 'all').slice(0, 8);
      if (!matches.length) {
        listEl.classList.add('hidden');
        return;
      }
      listEl.innerHTML = matches.map((m) => `
        <button type="button" class="machine-ac-item" data-ac-pick="${esc(inputId)}|${esc(m.code)}">
          <span class="machine-ac-code">${esc(m.code)}</span>
          <span class="machine-ac-name">${esc(m.name)}</span>
        </button>
      `).join('');
      listEl.classList.remove('hidden');
    };

    input.addEventListener('input', renderAC);
    input.addEventListener('focus', () => {
      if (input.value.trim()) renderAC();
    });
    input.addEventListener('blur', () => {
      setTimeout(() => listEl.classList.add('hidden'), 180);
    });
  }

  function openMachinePicker(targetInputId) {
    if (!Machines) return;
    let activeZone = 'all';
    let query = (document.getElementById(targetInputId)?.value || '').trim();

    const zonesHTML = Machines.zones.map((z) =>
      `<button type="button" class="mp-zone-chip ${z.key === 'all' ? 'active' : ''}" data-mp-zone="${esc(z.key)}">${esc(z.label)}</button>`
    ).join('');

    const bodyHTML = `
      <div class="field" style="margin-bottom:8px;">
        <input type="search" id="mp-search-input" value="${esc(query)}" placeholder="🔍 พิมพ์รหัส (เช่น 07P24, M304, 50P) หรือชื่อ (เช่น Filter, Silo, pump)..." autocomplete="off" />
      </div>
      <div class="mp-zone-strip" id="mp-zone-strip">${zonesHTML}</div>
      <div class="text-muted" id="mp-count" style="margin-bottom:7px;"></div>
      <div class="mp-results" id="mp-results"></div>
    `;

    const footerHTML = `
      <span class="text-muted">แตะรายการเพื่อเลือกลงแบบฟอร์มทันที</span>
      <button type="button" class="btn btn-outline btn-sm" id="modal-close-bottom">ปิดหน้าต่าง</button>
    `;

    openModal(
      'ค้นหาและเลือกเครื่องจักร (Master List)',
      `รายการเครื่องจักรแผนกรีไฟน์ทั้งหมด ${Machines.list.length} เครื่อง`,
      bodyHTML,
      footerHTML,
      null
    );

    const searchInput = document.getElementById('mp-search-input');
    const resultsEl = document.getElementById('mp-results');
    const countEl = document.getElementById('mp-count');
    const zoneStrip = document.getElementById('mp-zone-strip');

    const renderResults = () => {
      const items = Machines.search(searchInput.value, activeZone);
      countEl.textContent = `พบ ${items.length} รายการ (จากทั้งหมด ${Machines.list.length} เครื่องจักร)`;
      if (!items.length) {
        resultsEl.innerHTML = `<div class="empty-state" style="padding:20px;"><p>ไม่พบเครื่องจักรที่ตรงกับคำค้นหา</p></div>`;
        return;
      }
      resultsEl.innerHTML = items.map((m) => `
        <button type="button" class="mp-item" data-mp-select="${esc(m.code)}">
          <span class="machine-ac-code">${esc(m.code)}</span>
          <span class="mp-item-name">${esc(m.name)}</span>
        </button>
      `).join('');
    };

    searchInput.addEventListener('input', renderResults);
    zoneStrip.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mp-zone]');
      if (!btn) return;
      activeZone = btn.dataset.mpZone;
      zoneStrip.querySelectorAll('.mp-zone-chip').forEach((c) => c.classList.toggle('active', c.dataset.mpZone === activeZone));
      renderResults();
    });
    resultsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mp-select]');
      if (!btn) return;
      const m = Machines.findByCode(btn.dataset.mpSelect);
      if (m) {
        applySelectedMachine(targetInputId, m.code, m.name);
        closeModal();
        showToast(`เลือกเครื่องจักร ${m.code} (${m.name})`, 'success');
      }
    });

    renderResults();
    setTimeout(() => searchInput.focus(), 60);
  }

  /* ========================================================================
     FULL-SCREEN IMAGE LIGHTBOX & ZOOM VIEWER (ALL FORMS / CARDS / MODALS)
     ======================================================================== */
  const lightbox = {
    items: [], // [{ src, label }]
    index: 0,
    scale: 1
  };

  function applyLightboxZoom(nextScale) {
    lightbox.scale = Math.max(1, Math.min(4, Math.round(nextScale * 100) / 100));
    const img = document.getElementById('lb-img');
    const resetBtn = document.getElementById('lb-zoom-reset');
    if (img) {
      img.style.transform = `scale(${lightbox.scale})`;
      img.classList.toggle('is-zoomed', lightbox.scale > 1);
    }
    if (resetBtn) resetBtn.textContent = `${Math.round(lightbox.scale * 100)}%`;
  }

  function renderLightboxSlide() {
    const item = lightbox.items[lightbox.index];
    if (!item) return;
    const img = document.getElementById('lb-img');
    const caption = document.getElementById('lb-caption');
    const openTab = document.getElementById('lb-open-tab');
    const prevBtn = document.getElementById('lb-prev');
    const nextBtn = document.getElementById('lb-next');
    const stage = document.getElementById('lb-stage');

    img.src = item.src;
    caption.textContent = lightbox.items.length > 1
      ? `${item.label} (${lightbox.index + 1}/${lightbox.items.length})`
      : item.label;
    openTab.href = item.src;
    prevBtn.classList.toggle('hidden', lightbox.items.length <= 1);
    nextBtn.classList.toggle('hidden', lightbox.items.length <= 1);
    applyLightboxZoom(1);
    if (stage) { stage.scrollTop = 0; stage.scrollLeft = 0; }
  }

  function openLightbox(items, startIndex = 0) {
    if (!items || !items.length) return;
    lightbox.items = items;
    lightbox.index = Math.max(0, Math.min(startIndex, items.length - 1));
    renderLightboxSlide();
    document.getElementById('image-lightbox').classList.remove('hidden');
  }

  function closeLightbox() {
    document.getElementById('image-lightbox').classList.add('hidden');
  }

  function bindLightboxEvents() {
    const lb = document.getElementById('image-lightbox');
    if (!lb) return;
    const img = document.getElementById('lb-img');
    const stage = document.getElementById('lb-stage');

    document.getElementById('lb-close').addEventListener('click', closeLightbox);
    document.getElementById('lb-zoom-in').addEventListener('click', () => applyLightboxZoom(lightbox.scale + 0.5));
    document.getElementById('lb-zoom-out').addEventListener('click', () => applyLightboxZoom(lightbox.scale - 0.5));
    document.getElementById('lb-zoom-reset').addEventListener('click', () => applyLightboxZoom(1));
    document.getElementById('lb-prev').addEventListener('click', () => {
      lightbox.index = (lightbox.index - 1 + lightbox.items.length) % lightbox.items.length;
      renderLightboxSlide();
    });
    document.getElementById('lb-next').addEventListener('click', () => {
      lightbox.index = (lightbox.index + 1) % lightbox.items.length;
      renderLightboxSlide();
    });

    // Click backdrop (outside image) to close
    stage.addEventListener('click', (e) => {
      if (e.target === stage || e.target.id === 'lb-canvas') closeLightbox();
    });

    // Double-click / double-tap image to toggle 100% <-> 220%
    let lastTap = 0;
    img.addEventListener('click', (e) => {
      e.stopPropagation();
      const now = Date.now();
      if (now - lastTap < 320) {
        applyLightboxZoom(lightbox.scale > 1.1 ? 1 : 2.2);
      }
      lastTap = now;
    });

    // Mouse wheel zoom (desktop)
    stage.addEventListener('wheel', (e) => {
      if (lb.classList.contains('hidden')) return;
      e.preventDefault();
      applyLightboxZoom(lightbox.scale + (e.deltaY < 0 ? 0.25 : -0.25));
    }, { passive: false });

    // Pinch-to-zoom (iPhone / Android touch)
    let pinchStartDist = 0;
    let pinchStartScale = 1;
    stage.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        pinchStartDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        pinchStartScale = lightbox.scale;
      }
    }, { passive: true });
    stage.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinchStartDist > 0) {
        e.preventDefault();
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        applyLightboxZoom(pinchStartScale * (dist / pinchStartDist));
      }
    }, { passive: false });
    stage.addEventListener('touchend', () => { pinchStartDist = 0; });
  }

  /* ========================================================================
     GLOBAL EVENT LISTENERS
     ======================================================================== */
  function bindEvents() {
    // Sidebar & Mobile navigation
    document.querySelectorAll('.nav-item, .mobile-nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const view = btn.dataset.view;
        if (view === 'concern-form') resetConcernForm();
        navigate(view);
      });
    });

    // Quick topbar buttons
    document.getElementById('quick-add-log').addEventListener('click', () => {
      resetLogEntryForm();
      navigate('shift-logbook');
      setEntryFormCollapsed(false);
      document.getElementById('log-entry-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.getElementById('le-detail').focus();
    });
    document.getElementById('quick-new-concern').addEventListener('click', () => {
      resetConcernForm();
      navigate('concern-form');
    });

    // Mobile Tools Bottom Sheet (Export / Print / Backup / Restore)
    const toolsBtn = document.getElementById('btn-open-tools');
    if (toolsBtn) {
      toolsBtn.addEventListener('click', () => {
        const bodyHTML = `
          <div class="tools-sheet-grid">
            <button type="button" class="btn tools-sheet-btn" data-mobile-tool="cloud-settings">☁️ ตั้งค่า / ซิงค์ Google Sheet</button>
            <button type="button" class="btn tools-sheet-btn" data-mobile-tool="export-logs">📥 ส่งออกบันทึกเปลี่ยนกะเป็น Excel (CSV)</button>
            <button type="button" class="btn tools-sheet-btn" data-mobile-tool="export-wo">📥 ส่งออกใบงานแจ้งซ่อมเป็น Excel (CSV)</button>
            <button type="button" class="btn tools-sheet-btn" data-mobile-tool="export-concerns">📥 ส่งออก Concern &amp; Kaizen เป็น Excel (CSV)</button>
            <button type="button" class="btn tools-sheet-btn" data-mobile-tool="print-logs">🖨️ พิมพ์ตารางบันทึกประจำวัน (A4 แนวนอน)</button>
            <button type="button" class="btn tools-sheet-btn" data-mobile-tool="backup">💾 สำรองข้อมูลทั้งหมด (JSON)</button>
            <button type="button" class="btn tools-sheet-btn" data-mobile-tool="restore">📂 กู้คืนข้อมูลจากไฟล์สำรอง (JSON)</button>
            <button type="button" class="btn tools-sheet-btn" style="color:var(--red);" data-mobile-tool="reset">↺ รีเซ็ตกลับเป็นข้อมูลตัวอย่างแผนกรีไฟน์</button>
          </div>`;
        openModal('เครื่องมือส่งออก & จัดการข้อมูล', 'บันทึกประจำวันฤดูผลิต แผนกรีไฟน์', bodyHTML, '<button type="button" class="btn btn-outline btn-sm" id="modal-close-bottom" style="width:100%;">ปิดหน้าต่าง</button>', null);
      });
    }

    // Entry form collapse toggle & Log view mode toggle
    document.getElementById('btn-toggle-entry-form').addEventListener('click', () => {
      setEntryFormCollapsed(!state.entryFormCollapsed);
    });
    document.getElementById('btn-toggle-wo-form').addEventListener('click', () => {
      setWoFormCollapsed(!state.woFormCollapsed);
    });
    document.getElementById('wo-btn-reset').addEventListener('click', () => {
      resetWorkOrderForm();
      showToast('ล้างแบบฟอร์มใบแจ้งซ่อมแล้ว', 'info');
    });
    document.getElementById('btn-cancel-edit-wo').addEventListener('click', () => {
      resetWorkOrderForm();
      setWoFormCollapsed(true);
    });
    document.getElementById('wo-unlink-log').addEventListener('click', () => {
      document.getElementById('wo-linked-log-id').value = '';
      document.getElementById('wo-linked-log-banner').classList.add('hidden');
    });
    document.getElementById('work-order-form').addEventListener('submit', handleWorkOrderSubmit);
    document.getElementById('wo-photo').addEventListener('change', async (e) => {
      await handleWoPhotoFiles(e.target.files);
      e.target.value = '';
    });
    document.getElementById('wo-camera-input').addEventListener('change', async (e) => {
      await handleWoPhotoFiles(e.target.files);
      e.target.value = '';
    });
    document.getElementById('btn-wo-camera').addEventListener('click', () => document.getElementById('wo-camera-input').click());
    document.getElementById('btn-wo-upload').addEventListener('click', () => document.getElementById('wo-photo').click());
    document.getElementById('wo-after-photo').addEventListener('change', async (e) => {
      await handleWoAfterPhotoFiles(e.target.files);
      e.target.value = '';
    });
    document.getElementById('wo-after-camera-input').addEventListener('change', async (e) => {
      await handleWoAfterPhotoFiles(e.target.files);
      e.target.value = '';
    });
    document.getElementById('btn-wo-after-camera').addEventListener('click', () => document.getElementById('wo-after-camera-input').click());
    document.getElementById('btn-wo-after-upload').addEventListener('click', () => document.getElementById('wo-after-photo').click());
    document.getElementById('wo-status').addEventListener('change', updateWoChecklistBadge);
    document.getElementById('wo-handover-checklist').addEventListener('change', updateWoChecklistBadge);
    document.getElementById('btn-wo-check-all').addEventListener('click', () => {
      const cbs = Array.from(document.querySelectorAll('#wo-handover-checklist input[name="wo-checklist"]'));
      const allChecked = cbs.every((cb) => cb.checked);
      cbs.forEach((cb) => { cb.checked = !allChecked; });
      updateWoChecklistBadge();
    });

    // Shift log photo capture & upload
    document.getElementById('btn-le-camera').addEventListener('click', () => document.getElementById('le-camera-input').click());
    document.getElementById('btn-le-upload').addEventListener('click', () => document.getElementById('le-upload-input').click());
    document.getElementById('le-camera-input').addEventListener('change', async (e) => {
      await handleLogPhotoFiles(e.target.files);
      e.target.value = '';
    });
    document.getElementById('le-upload-input').addEventListener('change', async (e) => {
      await handleLogPhotoFiles(e.target.files);
      e.target.value = '';
    });
    ['wf-search', 'wf-team', 'wf-urgency', 'wf-status'].forEach((id) => {
      document.getElementById(id).addEventListener('input', renderWorkOrders);
      document.getElementById(id).addEventListener('change', renderWorkOrders);
    });
    document.getElementById('wf-clear-btn').addEventListener('click', () => {
      ['wf-search', 'wf-team', 'wf-urgency', 'wf-status'].forEach((id) => { document.getElementById(id).value = ''; });
      renderWorkOrders();
    });
    const exportWoBtn = document.getElementById('btn-export-wo-csv');
    if (exportWoBtn) {
      exportWoBtn.addEventListener('click', () => {
        Exporter.exportWorkOrdersCSV();
        showToast('ส่งออกไฟล์ Excel (CSV) ใบงานแจ้งซ่อมแล้ว', 'success');
      });
    }
    document.getElementById('log-mode-cards').addEventListener('click', () => setLogDisplayMode('cards'));
    document.getElementById('log-mode-table').addEventListener('click', () => setLogDisplayMode('table'));

    // Auto-adapt cards/table on viewport resize
    let lastMobile = isMobileScreen();
    window.addEventListener('resize', () => {
      const nowMobile = isMobileScreen();
      if (nowMobile !== lastMobile) {
        lastMobile = nowMobile;
        setLogDisplayMode(nowMobile ? 'cards' : 'table');
        if (state.currentView === 'concern-tracker') renderConcernTracker();
      }
    });

    // Shift log entry form
    document.getElementById('le-time').addEventListener('input', () => { updateComputedDuration(); validateStopMeltRule(); });
    document.getElementById('le-to-time').addEventListener('input', () => { updateComputedDuration(); validateStopMeltRule(); });
    document.getElementById('le-type').addEventListener('change', validateStopMeltRule);
    document.getElementById('le-detail').addEventListener('input', validateStopMeltRule);
    document.getElementById('btn-set-now').addEventListener('click', () => {
      document.getElementById('le-date').value = Utils.todayISO();
      Time24.set('le-time', Utils.nowTimeHHMM());
      updateComputedDuration();
      validateStopMeltRule();
    });
    document.getElementById('btn-reset-log-form').addEventListener('click', () => {
      resetLogEntryForm();
      showToast('ล้างช่องกรอกเรียบร้อยแล้ว', 'info');
    });
    document.getElementById('btn-cancel-edit-log').addEventListener('click', resetLogEntryForm);
    document.getElementById('shift-entry-form').addEventListener('submit', handleLogEntrySubmit);

    // Log table filters (reset to page 1 on filter change)
    ['lf-search', 'lf-date', 'lf-type', 'lf-recorder'].forEach((id) => {
      const onFilter = () => { state.logPage = 1; renderShiftLogTable(); };
      document.getElementById(id).addEventListener('input', onFilter);
      document.getElementById(id).addEventListener('change', onFilter);
    });
    document.getElementById('lf-clear-btn').addEventListener('click', () => {
      document.getElementById('lf-search').value = '';
      document.getElementById('lf-date').value = '';
      document.getElementById('lf-type').value = '';
      document.getElementById('lf-recorder').value = '';
      state.logPage = 1;
      renderShiftLogTable();
    });
    document.getElementById('btn-print-filtered-logs').addEventListener('click', () => {
      Exporter.printLogTableReport(getFilteredLogs());
    });
    document.getElementById('btn-print-log-table').addEventListener('click', () => {
      Exporter.printLogTableReport(Store.getLogEntries(state.logSortOrder));
    });

    // Concern form controls
    document.getElementById('cf-btn-reset').addEventListener('click', () => {
      resetConcernForm();
      showToast('ล้างแบบฟอร์ม Concern / Kaizen เรียบร้อยแล้ว', 'info');
    });
    document.getElementById('cf-unlink-log').addEventListener('click', () => {
      document.getElementById('cf-linked-log-select').value = '';
      document.getElementById('cf-linked-log-banner').classList.add('hidden');
    });
    document.getElementById('cf-linked-log-select').addEventListener('change', (e) => {
      const val = e.target.value;
      const banner = document.getElementById('cf-linked-log-banner');
      if (!val) {
        banner.classList.add('hidden');
      } else {
        const log = Store.getLogById(val);
        if (log) {
          document.getElementById('cf-linked-log-text').innerHTML =
            `เชื่อมโยงกับบันทึกเปลี่ยนกะ <strong>${esc(log.code)}</strong> (${esc(Utils.formatDateRefineTH(log.date))} • ${esc(Utils.formatTimeTH(log.time))})`;
          banner.classList.remove('hidden');
        }
      }
    });
    document.getElementById('concern-kaizen-form').addEventListener('submit', handleConcernFormSubmit);

    // Photos (Before / After — Camera + Upload)
    ['before', 'after'].forEach((which) => {
      const handleFile = async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const dataUrl = await Utils.compressImage(file);
          if (which === 'before') state.photoBeforeData = dataUrl;
          else state.photoAfterData = dataUrl;
          renderPhotoPreview(which);
          showToast('แนบรูปภาพเรียบร้อยแล้ว', 'success');
        } catch (err) {
          showToast(err.message || 'ไม่สามารถอัปโหลดรูปภาพได้', 'warn');
        }
        e.target.value = '';
      };
      document.getElementById(`cf-photo-${which}`).addEventListener('change', handleFile);
      document.getElementById(`cf-photo-${which}-camera`).addEventListener('change', handleFile);
      document.getElementById(`btn-cf-${which}-camera`).addEventListener('click', () => document.getElementById(`cf-photo-${which}-camera`).click());
      document.getElementById(`btn-cf-${which}-upload`).addEventListener('click', () => document.getElementById(`cf-photo-${which}`).click());
    });

    // Concern tracker filters & toggle
    ['ct-search', 'ct-filter-type', 'ct-filter-status', 'ct-filter-priority'].forEach((id) => {
      document.getElementById(id).addEventListener('input', renderConcernTracker);
      document.getElementById(id).addEventListener('change', renderConcernTracker);
    });
    document.getElementById('ct-view-list').addEventListener('click', () => {
      state.trackerDisplayMode = 'list';
      document.getElementById('ct-view-list').classList.add('active');
      document.getElementById('ct-view-board').classList.remove('active');
      renderConcernTracker();
    });
    document.getElementById('ct-view-board').addEventListener('click', () => {
      state.trackerDisplayMode = 'board';
      document.getElementById('ct-view-board').classList.add('active');
      document.getElementById('ct-view-list').classList.remove('active');
      renderConcernTracker();
    });

    // Export / Backup / Restore / Reset
    document.getElementById('btn-export-shift-csv').addEventListener('click', () => {
      Exporter.exportLogsCSV(getFilteredLogs());
      showToast('ส่งออกไฟล์ Excel (CSV) บันทึกเปลี่ยนกะแล้ว', 'success');
    });
    document.getElementById('btn-export-concern-csv').addEventListener('click', () => {
      Exporter.exportConcernsCSV();
      showToast('ส่งออกไฟล์ Excel (CSV) รายการ Concern & Kaizen แล้ว', 'success');
    });
    document.getElementById('btn-backup-json').addEventListener('click', () => {
      Exporter.backupJSON();
      showToast('ดาวน์โหลดไฟล์สำรองข้อมูล (JSON) เรียบร้อยแล้ว', 'success');
    });
    document.getElementById('btn-restore-json').addEventListener('click', () => {
      document.getElementById('input-restore-file').click();
    });
    document.getElementById('input-restore-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target.result);
          Store.importAll(parsed);
          refreshCurrentView();
          showToast('นำเข้าข้อมูลสำรองเรียบร้อยแล้ว', 'success');
        } catch (err) {
          showToast(err.message || 'ไฟล์สำรองไม่ถูกต้อง', 'warn');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
    document.getElementById('btn-reset-demo').addEventListener('click', () => {
      if (!confirm('ต้องการรีเซ็ตกลับไปใช้ข้อมูลตัวอย่างจากแผนกรีไฟน์หรือไม่?')) return;
      Store.resetDemo();
      refreshCurrentView();
      showToast('รีเซ็ตข้อมูลตัวอย่างเรียบร้อยแล้ว', 'info');
    });

    // Modal controls
    document.getElementById('modal-btn-close').addEventListener('click', closeModal);
    document.getElementById('detail-modal').addEventListener('click', (e) => {
      if (e.target.id === 'detail-modal') closeModal();
    });
    document.getElementById('modal-btn-print').addEventListener('click', () => {
      if (typeof state.currentModalPrintFn === 'function') state.currentModalPrintFn();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (Time24.activeId) { Time24.close(); return; }
        const lb = document.getElementById('image-lightbox');
        if (lb && !lb.classList.contains('hidden')) { closeLightbox(); return; }
        closeModal();
      }
    });

    // Delegated click handlers
    document.addEventListener('click', (e) => {
      const target = e.target.closest('[data-nav-go], [data-log-page], [data-zoom-group], [data-zoom-log], [data-zoom-wo], [data-zoom-concern], [data-zoom-cf-form], [data-open-machine-picker], [data-ac-pick], [data-remove-log-photo], [data-remove-wo-photo], [data-remove-wo-after-photo], [data-open-log], [data-edit-log], [data-delete-log], [data-create-wo], [data-open-wo], [data-edit-wo], [data-delete-wo], [data-print-wo], [data-complete-wo-modal], [data-escalate-log], [data-open-concern], [data-edit-concern], [data-delete-concern], [data-print-concern], [data-close-concern-modal], [data-clear-photo], [data-action-export], [data-mobile-tool], #modal-close-bottom');
      if (!target) return;

      if (target.dataset.zoomGroup) {
        e.stopPropagation();
        const idx = parseInt(target.dataset.zoomIdx, 10) || 0;
        const g = target.dataset.zoomGroup;
        if (g === 'wo-form') {
          openLightbox(state.woPhotos.map((src, i) => ({ src, label: `ก่อนซ่อม • รูปที่ ${i + 1}` })), idx);
        } else if (g === 'wo-after-form') {
          openLightbox(state.woAfterPhotos.map((src, i) => ({ src, label: `หลังซ่อม • รูปที่ ${i + 1}` })), idx);
        } else {
          openLightbox(state.logPhotos.map((src, i) => ({ src, label: `รูปที่ ${i + 1}` })), idx);
        }
        return;
      }

      if (target.dataset.zoomCfForm) {
        e.stopPropagation();
        const which = target.dataset.zoomCfForm;
        const items = [];
        if (state.photoBeforeData) items.push({ src: state.photoBeforeData, label: 'รูปก่อนปรับปรุง (Before)' });
        if (state.photoAfterData) items.push({ src: state.photoAfterData, label: 'รูปหลังปรับปรุง (After)' });
        const startIdx = which === 'after' && state.photoBeforeData ? 1 : 0;
        openLightbox(items, startIdx);
        return;
      }

      if (target.dataset.zoomLog) {
        e.stopPropagation();
        const l = Store.getLogById(target.dataset.zoomLog);
        if (l && l.photos && l.photos.length) {
          const idx = parseInt(target.dataset.zoomIdx, 10) || 0;
          openLightbox(l.photos.map((src, i) => ({ src, label: `${l.code} • รูปที่ ${i + 1}` })), idx);
        }
        return;
      }

      if (target.dataset.zoomWo) {
        e.stopPropagation();
        const w = Store.getWorkOrderById(target.dataset.zoomWo);
        if (w) {
          const beforeImgs = Array.isArray(w.photos) && w.photos.length ? w.photos : (w.photo ? [w.photo] : []);
          const afterImgs = Array.isArray(w.afterPhotos) ? w.afterPhotos.filter(Boolean) : [];
          const items = [
            ...beforeImgs.map((src, i) => ({ src, label: `${w.code} • ก่อนซ่อม (รูปที่ ${i + 1})` })),
            ...afterImgs.map((src, i) => ({ src, label: `${w.code} • หลังซ่อม (รูปที่ ${i + 1})` }))
          ];
          if (items.length) {
            const idx = parseInt(target.dataset.zoomIdx, 10) || 0;
            openLightbox(items, idx);
          }
        }
        return;
      }

      if (target.dataset.zoomConcern) {
        e.stopPropagation();
        const c = Store.getConcernById(target.dataset.zoomConcern);
        if (c) {
          const items = [];
          if (c.photoBefore) items.push({ src: c.photoBefore, label: `${c.code} • ก่อนปรับปรุง (Before)` });
          if (c.photoAfter) items.push({ src: c.photoAfter, label: `${c.code} • หลังปรับปรุง (After)` });
          const idx = parseInt(target.dataset.zoomIdx, 10) || 0;
          openLightbox(items, idx);
        }
        return;
      }

      if (target.dataset.openMachinePicker) {
        openMachinePicker(target.dataset.openMachinePicker);
        return;
      }

      if (target.dataset.acPick) {
        const [inputId, code] = target.dataset.acPick.split('|');
        const m = Machines ? Machines.findByCode(code) : null;
        applySelectedMachine(inputId, code, m ? m.name : '');
        return;
      }

      if (target.dataset.removeWoPhoto !== undefined) {
        const idx = parseInt(target.dataset.removeWoPhoto, 10);
        if (!isNaN(idx)) {
          state.woPhotos.splice(idx, 1);
          renderWoPhotoPreview();
        }
        return;
      }

      if (target.dataset.removeWoAfterPhoto !== undefined) {
        const idx = parseInt(target.dataset.removeWoAfterPhoto, 10);
        if (!isNaN(idx)) {
          state.woAfterPhotos.splice(idx, 1);
          renderWoAfterPhotoPreview();
        }
        return;
      }

      if (target.dataset.removeLogPhoto !== undefined) {
        const idx = parseInt(target.dataset.removeLogPhoto, 10);
        if (!isNaN(idx)) {
          state.logPhotos.splice(idx, 1);
          renderLogPhotoPreview();
        }
        return;
      }

      if (target.dataset.createWo) {
        e.stopPropagation();
        openCreateWorkOrderFromLog(target.dataset.createWo);
        return;
      }

      if (target.dataset.openWo) {
        e.stopPropagation();
        openWorkOrderModal(target.dataset.openWo);
        return;
      }

      if (target.dataset.editWo) {
        loadWorkOrderIntoForm(target.dataset.editWo);
        return;
      }

      if (target.dataset.printWo) {
        const w = Store.getWorkOrderById(target.dataset.printWo);
        if (w) Exporter.printWorkOrderReport(w);
        return;
      }

      if (target.dataset.completeWoModal) {
        const w = Store.updateWorkOrderStatus(target.dataset.completeWoModal, 'completed');
        if (w) {
          showToast(`ปิดใบงานแจ้งซ่อม ${w.code} เรียบร้อยแล้ว`, 'success');
          refreshCurrentView();
          openWorkOrderModal(w.id);
        }
        return;
      }

      if (target.dataset.deleteWo) {
        const w = Store.getWorkOrderById(target.dataset.deleteWo);
        if (!w) return;
        const summary = `${w.code}${w.machineNumber ? ` (${w.machineNumber})` : ''} — ${(w.symptom || '').slice(0, 80)}`;
        confirmDeleteMessage(summary, () => {
          Store.deleteWorkOrder(w.id);
          showToast(`ลบใบงานแจ้งซ่อม ${w.code} แล้ว`, 'info');
          refreshCurrentView();
        });
        return;
      }

      if (target.dataset.clearWoPhoto) {
        state.woPhotoData = '';
        document.getElementById('wo-photo').value = '';
        renderWoPhotoPreview();
        return;
      }

      if (target.dataset.logPage) {
        const nextPage = parseInt(target.dataset.logPage, 10);
        if (!isNaN(nextPage) && nextPage >= 1) {
          state.logPage = nextPage;
          renderShiftLogTable();
          const sheet = document.querySelector('.refine-sheet-card');
          if (sheet) sheet.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        return;
      }

      if (target.dataset.mobileTool) {
        const tool = target.dataset.mobileTool;
        closeModal();
        if (tool === 'cloud-settings') {
          openCloudSettingsModal();
        } else if (tool === 'export-logs') {
          Exporter.exportLogsCSV(getFilteredLogs());
          showToast('ส่งออกไฟล์ Excel (CSV) บันทึกเปลี่ยนกะแล้ว', 'success');
        } else if (tool === 'export-wo') {
          Exporter.exportWorkOrdersCSV();
          showToast('ส่งออกไฟล์ Excel (CSV) ใบงานแจ้งซ่อมแล้ว', 'success');
        } else if (tool === 'export-concerns') {
          Exporter.exportConcernsCSV();
          showToast('ส่งออกไฟล์ Excel (CSV) รายการ Concern & Kaizen แล้ว', 'success');
        } else if (tool === 'print-logs') {
          Exporter.printLogTableReport(getFilteredLogs());
        } else if (tool === 'backup') {
          Exporter.backupJSON();
          showToast('ดาวน์โหลดไฟล์สำรองข้อมูล (JSON) เรียบร้อยแล้ว', 'success');
        } else if (tool === 'restore') {
          document.getElementById('input-restore-file').click();
        } else if (tool === 'reset') {
          if (confirm('ต้องการรีเซ็ตกลับไปใช้ข้อมูลตัวอย่างจากแผนกรีไฟน์หรือไม่?')) {
            Store.resetDemo();
            refreshCurrentView();
            showToast('รีเซ็ตข้อมูลตัวอย่างเรียบร้อยแล้ว', 'info');
          }
        }
        return;
      }

      if (target.id === 'modal-close-bottom') {
        closeModal();
        return;
      }

      if (target.dataset.navGo) {
        navigate(target.dataset.navGo);
        return;
      }

      if (target.dataset.actionExport === 'shifts') {
        Exporter.exportLogsCSV(getFilteredLogs());
        showToast('ส่งออกไฟล์ Excel (CSV) บันทึกเปลี่ยนกะแล้ว', 'success');
        return;
      }

      if (target.dataset.actionExport === 'workorders') {
        Exporter.exportWorkOrdersCSV();
        showToast('ส่งออกไฟล์ Excel (CSV) ใบงานแจ้งซ่อมแล้ว', 'success');
        return;
      }

      if (target.dataset.actionExport === 'concerns') {
        Exporter.exportConcernsCSV();
        showToast('ส่งออกไฟล์ Excel (CSV) รายการ Concern & Kaizen แล้ว', 'success');
        return;
      }

      if (target.dataset.clearPhoto) {
        const which = target.dataset.clearPhoto;
        if (which === 'before') state.photoBeforeData = '';
        else state.photoAfterData = '';
        document.getElementById(`cf-photo-${which}`).value = '';
        renderPhotoPreview(which);
        return;
      }

      if (target.dataset.openLog) {
        e.stopPropagation();
        openLogModal(target.dataset.openLog);
        return;
      }

      if (target.dataset.editLog) {
        loadLogIntoEntryForm(target.dataset.editLog);
        return;
      }

      if (target.dataset.deleteLog) {
        const l = Store.getLogById(target.dataset.deleteLog);
        if (!l) return;
        const summary = `${l.code} (${Utils.formatDateRefineTH(l.date)} ${Utils.formatTimeTH(l.time)}) — ${(l.detail || '').slice(0, 80)}`;
        confirmDeleteMessage(summary, () => {
          Store.deleteLogEntry(l.id);
          showToast(`ลบรายการ ${l.code} แล้ว`, 'info');
          refreshCurrentView();
        });
        return;
      }

      if (target.dataset.escalateLog) {
        const [logId, type] = target.dataset.escalateLog.split('|');
        openEscalateFromLog(logId, type);
        return;
      }

      if (target.dataset.openConcern) {
        e.stopPropagation();
        openConcernModal(target.dataset.openConcern);
        return;
      }

      if (target.dataset.editConcern) {
        loadConcernIntoForm(target.dataset.editConcern);
        return;
      }

      if (target.dataset.printConcern) {
        const c = Store.getConcernById(target.dataset.printConcern);
        if (c) Exporter.printConcernReport(c);
        return;
      }

      if (target.dataset.closeConcernModal) {
        const c = Store.updateConcernStatus(target.dataset.closeConcernModal, 'closed');
        if (c) {
          showToast(`ปิดงาน ${c.code} เรียบร้อยแล้ว`, 'success');
          refreshCurrentView();
          openConcernModal(c.id);
        }
        return;
      }

      if (target.dataset.deleteConcern) {
        const c = Store.getConcernById(target.dataset.deleteConcern);
        if (!c) return;
        const summary = `${c.code} — ${(c.title || '').slice(0, 80)}`;
        confirmDeleteMessage(summary, () => {
          Store.deleteConcern(c.id);
          showToast(`ลบรายการ ${c.code} แล้ว`, 'info');
          refreshCurrentView();
        });
      }
    });

    // Delegated change handlers
    document.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches('select[data-quick-status]')) {
        const id = t.dataset.quickStatus;
        const c = Store.updateConcernStatus(id, t.value);
        if (c) {
          showToast(`เปลี่ยนสถานะ ${c.code} เป็น "${Utils.concernStatusInfo(c.status).label}" แล้ว`, 'success');
          updateSidebarBadges();
        }
      }
      if (t.matches('select[data-quick-wo-status]')) {
        const id = t.dataset.quickWoStatus;
        const w = Store.updateWorkOrderStatus(id, t.value);
        if (w) {
          showToast(`อัปเดตใบแจ้งซ่อม ${w.code} เป็น "${Utils.woStatusInfo(w.status).label}" แล้ว`, 'success');
          renderWorkOrders();
        }
      }
    });
  }

  function refreshCurrentView() {
    updateSidebarBadges();
    if (state.currentView === 'shift-logbook') renderShiftLogTable();
    if (state.currentView === 'work-orders') renderWorkOrders();
    if (state.currentView === 'dashboard') renderDashboard();
    if (state.currentView === 'concern-tracker') renderConcernTracker();
  }

  function updateCloudStatusUI(status, detail) {
    const pill = document.getElementById('cloud-status-pill');
    if (!pill) return;
    pill.className = 'pill';
    if (status === 'syncing') {
      pill.classList.add('pill-amber');
      pill.textContent = '🔄 กำลังซิงค์...';
    } else if (status === 'synced') {
      pill.classList.add('pill-green');
      pill.textContent = '🟢 Google Sheet';
    } else if (status === 'error') {
      pill.classList.add('pill-red');
      pill.textContent = '🔴 ซิงค์ขัดข้อง';
    } else {
      pill.classList.add('pill-slate');
      pill.textContent = '⚪ ออฟไลน์';
    }
    if (detail) pill.title = detail;
  }

  function openCloudSettingsModal() {
    if (!CloudSync) return;
    const gasUrl = CloudSync.getGasUrl();
    const sheetUrl = CloudSync.getSheetUrl();
    const errBanner = CloudSync.lastError
      ? `<div class="stop-alert-box" style="border-color:rgba(220,38,38,0.45);background:rgba(254,226,226,0.8);color:#991b1b;">
           <span><strong>สาเหตุที่ซิงค์ไม่สำเร็จ:</strong> ${esc(CloudSync.lastError)}</span>
         </div>`
      : '';
    const bodyHTML = `
      ${errBanner}
      <div class="detail-box" style="margin-bottom:12px;">
        <div class="detail-box-label">ทางลัดเข้าถึง Google Sheet &amp; Apps Script</div>
        <div class="action-group" style="margin-top:6px;">
          <a href="${esc(sheetUrl || 'https://sheets.new')}" target="_blank" rel="noopener" class="btn btn-outline btn-xs" style="text-decoration:none;">📊 ${sheetUrl ? 'เปิด Google Sheet ของแผนก' : 'สร้าง Google Sheet ใหม่ (sheets.new)'}</a>
          <a href="https://docs.google.com/spreadsheets" target="_blank" rel="noopener" class="btn btn-outline btn-xs" style="text-decoration:none;">📂 รายการ Sheets ทั้งหมด</a>
          <a href="https://script.google.com" target="_blank" rel="noopener" class="btn btn-outline btn-xs" style="text-decoration:none;">⚙️ เปิด Apps Script</a>
          ${gasUrl ? `<a href="${esc(gasUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-xs" style="text-decoration:none;">🔍 ทดสอบลิงก์ Web App</a>` : ''}
        </div>
      </div>
      <div class="field" style="margin-bottom:10px;">
        <label for="cs-gas-url">Google Apps Script Web App URL</label>
        <input type="text" id="cs-gas-url" value="${esc(gasUrl)}" placeholder="https://script.google.com/macros/s/.../exec" />
      </div>
      <div class="field" style="margin-bottom:10px;">
        <label for="cs-sheet-url">ลิงก์ไฟล์ Google Sheet (สำหรับกดเปิดดูตาราง)</label>
        <input type="text" id="cs-sheet-url" value="${esc(sheetUrl)}" placeholder="https://docs.google.com/spreadsheets/d/.../edit" />
      </div>
    `;
    const footerHTML = `
      <div class="action-group">
        <button type="button" class="btn btn-primary btn-sm" id="btn-save-cloud-url">💾 บันทึก &amp; ซิงค์ทันที</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-manual-sync-now">🔄 ดึงข้อมูลล่าสุด</button>
      </div>
      <button type="button" class="btn btn-outline btn-sm" id="modal-close-bottom">ปิดหน้าต่าง</button>
    `;
    openModal('เชื่อมต่อ Google Sheet ออนไลน์', 'ซิงค์บันทึกกะ ใบแจ้งซ่อม และ Concern/Kaizen', bodyHTML, footerHTML, null);

    document.getElementById('btn-save-cloud-url').addEventListener('click', async () => {
      const g = document.getElementById('cs-gas-url').value.trim();
      const s = document.getElementById('cs-sheet-url').value.trim();
      CloudSync.saveUrls(g, s);
      if (CloudSync.isConfigured()) {
        const ok = await Store.syncFromCloud();
        if (ok) {
          refreshCurrentView();
          showToast('เชื่อมต่อและซิงค์ข้อมูลจาก Google Sheet เรียบร้อยแล้ว', 'success');
          closeModal();
        } else {
          showToast('บันทึก URL แล้ว แต่ดึงข้อมูลไม่สำเร็จ (ตรวจสอบสิทธิ์ Deploy = ทุกคน)', 'warn');
        }
      } else {
        showToast('เปลี่ยนเป็นโหมดออฟไลน์แล้ว', 'info');
        closeModal();
      }
    });

    document.getElementById('btn-manual-sync-now').addEventListener('click', async () => {
      if (!CloudSync.isConfigured()) {
        showToast('กรุณาวางลิงก์ Apps Script Web App URL ก่อนซิงค์', 'warn');
        return;
      }
      const ok = await Store.syncFromCloud();
      if (ok) {
        refreshCurrentView();
        showToast('อัปเดตข้อมูลล่าสุดจาก Google Sheet แล้ว', 'success');
        closeModal();
      } else {
        showToast('ไม่สามารถดึงข้อมูลจาก Google Sheet ได้', 'warn');
      }
    });
  }

  /* ---------- Bootstrap ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    Store.init();
    startClock();
    Time24.init('le-time', { optional: false });
    Time24.init('le-to-time', { optional: true });
    Time24.init('wo-time', { optional: false });
    bindEvents();
    bindLightboxEvents();
    bindMachineAutocomplete('le-machine');
    bindMachineAutocomplete('wo-machine-no');
    bindMachineAutocomplete('cf-machine');
    resetLogEntryForm();
    resetWorkOrderForm();
    setWoFormCollapsed(true);
    resetConcernForm();
    renderShiftLogTable();

    if (CloudSync) {
      CloudSync.onStatusChange = updateCloudStatusUI;
      updateCloudStatusUI(CloudSync.isConfigured() ? 'synced' : 'offline');
      const pill = document.getElementById('cloud-status-pill');
      if (pill) pill.addEventListener('click', openCloudSettingsModal);
      const sidebarCloudBtn = document.getElementById('btn-cloud-settings');
      if (sidebarCloudBtn) sidebarCloudBtn.addEventListener('click', openCloudSettingsModal);
      if (CloudSync.isConfigured()) {
        Store.syncFromCloud().then((ok) => {
          if (ok) refreshCurrentView();
        });
      }
    }
  });
})();
