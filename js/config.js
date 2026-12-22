/* ==========================================================================
   Cloud Sync Configuration — Google Sheets (Apps Script Web App URL)
   เชื่อมต่อกับ Google Sheet อัตโนมัติทันทีที่เปิดเว็บจากทุกเครื่อง
   ========================================================================== */

window.ShiftApp = window.ShiftApp || {};

window.ShiftApp.Config = {
  /** Google Apps Script Web App URL (เชื่อมต่อแล้ว) */
  DEFAULT_GAS_URL: 'https://script.google.com/macros/s/AKfycbwV0q0rlzBr-SNEhTAinrqs5C3BBICQFL0co7wOvhrktE6oSSN7aHmbdjKnK7wAu9W8/exec',

  /** ลิงก์ Google Sheet (ใส่เพิ่มเติมทีหลังได้ หรือใส่ในเมนู ☁️ ตั้งค่าบนเว็บ) */
  GOOGLE_SHEET_URL: ''
};
