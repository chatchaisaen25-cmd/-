/* ==========================================================================
   Google Sheets Real-Time Sync Client (Apps Script Web App Bridge)
   ========================================================================== */

(function () {
  window.ShiftApp = window.ShiftApp || {};

  const GAS_URL_KEY = 'shift_logbook_gas_url_v1';
  const SHEET_URL_KEY = 'shift_logbook_sheet_url_v1';

  const CloudSync = {
    status: 'offline', // 'offline' | 'syncing' | 'synced' | 'error'
    lastSyncedAt: null,
    lastError: '',
    onStatusChange: null,

    getGasUrl() {
      try {
        const saved = localStorage.getItem(GAS_URL_KEY);
        if (saved) return saved.trim();
      } catch {
        // ignore
      }
      return (window.ShiftApp.Config && window.ShiftApp.Config.DEFAULT_GAS_URL || '').trim();
    },

    getSheetUrl() {
      try {
        const saved = localStorage.getItem(SHEET_URL_KEY);
        if (saved) return saved.trim();
      } catch {
        // ignore
      }
      return (window.ShiftApp.Config && window.ShiftApp.Config.GOOGLE_SHEET_URL || '').trim();
    },

    saveUrls(gasUrl, sheetUrl) {
      try {
        if (gasUrl !== undefined) localStorage.setItem(GAS_URL_KEY, (gasUrl || '').trim());
        if (sheetUrl !== undefined) localStorage.setItem(SHEET_URL_KEY, (sheetUrl || '').trim());
      } catch {
        // ignore
      }
      this.setStatus(this.isConfigured() ? 'synced' : 'offline');
    },

    isConfigured() {
      return /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/i.test(this.getGasUrl());
    },

    setStatus(status, detail = '') {
      this.status = status;
      if (status === 'synced') {
        this.lastSyncedAt = new Date();
        this.lastError = '';
      } else if (status === 'error') {
        this.lastError = detail || 'ไม่สามารถเชื่อมต่อ Google Sheet ได้';
      } else if (status === 'offline') {
        this.lastError = '';
      }
      if (typeof this.onStatusChange === 'function') {
        this.onStatusChange(status, detail);
      }
    },

    async pullAll() {
      const url = this.getGasUrl();
      if (!this.isConfigured()) {
        this.setStatus('offline');
        return null;
      }
      this.setStatus('syncing', 'กำลังดึงข้อมูลจาก Google Sheet...');
      try {
        const res = await fetch(url, { method: 'GET', redirect: 'follow' });
        const text = await res.text();
        let json;
        try {
          json = JSON.parse(text);
        } catch {
          throw new Error('สิทธิ์ Deploy ยังไม่ใช่ "ทุกคน (Anyone)" หรือลิงก์ไม่ใช่ Web App JSON');
        }
        if (!json || !json.ok) {
          throw new Error((json && json.error) || 'ไม่สามารถอ่านข้อมูลจาก Google Sheet ได้');
        }
        this.setStatus('synced', 'ซิงค์ล่าสุดแล้ว');
        return json;
      } catch (err) {
        console.warn('CloudSync pullAll error:', err);
        const msg = err && err.message === 'Failed to fetch'
          ? 'เชื่อมต่อถูกบล็อก (CORS) — ตรวจสอบใน Apps Script ว่าตั้ง "ผู้ที่มีสิทธิ์เข้าถึง = ทุกคน (Anyone)" แล้ว'
          : (err.message || 'เชื่อมต่อ Google Sheet ไม่สำเร็จ');
        this.setStatus('error', msg);
        return null;
      }
    },

    async push(action, payload) {
      const url = this.getGasUrl();
      if (!this.isConfigured()) return null;
      this.setStatus('syncing', 'กำลังบันทึกลง Google Sheet...');
      try {
        const res = await fetch(url, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action, ...payload })
        });
        const json = await res.json();
        if (!json || !json.ok) {
          throw new Error((json && json.error) || 'บันทึกไม่สำเร็จ');
        }
        this.setStatus('synced', 'บันทึกลง Google Sheet แล้ว');
        return json;
      } catch (err) {
        console.warn('CloudSync push error:', err);
        this.setStatus('error', 'บันทึกออนไลน์ไม่สำเร็จ (เก็บในเครื่องแล้ว)');
        return null;
      }
    }
  };

  window.ShiftApp.CloudSync = CloudSync;
})();
