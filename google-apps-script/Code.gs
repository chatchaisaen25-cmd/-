/**
 * ============================================================================
 * Google Apps Script — Refine Shift Logbook, Work Orders & Concern / Kaizen
 * วางโค้ดนี้ใน Google Sheet -> ส่วนขยาย (Extensions) -> Apps Script
 * แล้วกด "ทำให้ใช้งานได้" (Deploy) -> "การทำให้ใช้งานได้รายการใหม่" -> "เว็บแอป"
 *   - ดำเนินการในฐานะ: ตัวฉัน (Me)
 *   - ผู้ที่มีสิทธิ์เข้าถึง: ทุกคน (Anyone)
 * จากนั้นนำ URL ที่ได้ไปวางในไฟล์ js/config.js หรือในเมนูตั้งค่า ⚙️ ของเว็บแอป
 * ============================================================================
 */

const SHEET_NAMES = {
  logs: 'ShiftLogs',
  workOrders: 'WorkOrders',
  concerns: 'Concerns'
};

const PHOTO_FOLDER_NAME = 'Refine_Shift_Logbook_Photos';

const HEADERS = {
  logs: [
    'id', 'code', 'วันที่ (DATE)', 'เวลา (Time)', 'ถึงเวลา (To Time)',
    'เวลารวม (นาที)', 'เวลารวม (Total)', 'ชนิด (TYPE)', 'แผนก (Department)',
    'หมายเลขเครื่องจักร', 'ชื่อเครื่องจักร', 'รายละเอียด / ปัญหา / การแก้ไข',
    'ผู้บันทึก', 'รูปภาพ (URLs)', 'linkedWorkOrderId', 'linkedConcernId',
    'createdAt', 'updatedAt'
  ],
  workOrders: [
    'id', 'code', 'วันที่แจ้ง', 'เวลา', 'แผนก', 'หมายเลขเครื่องจักร',
    'ชื่อเครื่องจักร', 'หน่วยงานซ่อมบำรุง', 'ความเร่งด่วน', 'อาการเสีย',
    'ผู้แจ้งซ่อม', 'สถานะใบงาน', 'ช่างผู้รับผิดชอบ', 'รายละเอียดการซ่อม',
    'อะไหล่ที่ใช้', 'ผู้ตรวจรับงาน', 'เวลาซ่อมเสร็จ', 'รูปภาพ (URLs)',
    'linkedLogId', 'linkedLogCode', 'createdAt', 'updatedAt'
  ],
  concerns: [
    'id', 'code', 'ประเภท', 'วันที่บันทึก', 'แผนก', 'หมายเลขเครื่องจักร',
    'ผู้แจ้ง/ผู้เสนอ', 'หมวดหมู่', 'ความสำคัญ', 'หัวข้อ', 'ปัญหา (Before)',
    'สาเหตุหลัก', 'ข้อเสนอแก้ไข/Kaizen (After)', 'ผลลัพธ์ที่คาดหวัง',
    'ผู้รับผิดชอบ', 'กำหนดเสร็จ', 'สถานะ', 'ผลการแก้ไขจริง',
    'รูปก่อน (Before)', 'รูปหลัง (After)', 'linkedLogId', 'linkedLogCode',
    'createdAt', 'updatedAt'
  ]
};

/** สร้างแท็บและหัวตารางอัตโนมัติ (เรียกครั้งแรกหรือรันฟังก์ชันนี้ได้เลย) */
function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEET_NAMES).forEach(function (key) {
    const name = SHEET_NAMES[key];
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      const headerRow = HEADERS[key];
      sheet.getRange(1, 1, 1, headerRow.length).setValues([headerRow]);
      sheet.getRange(1, 1, 1, headerRow.length)
        .setBackground('#0284c7')
        .setFontColor('#ffffff')
        .setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });
}

function getOrCreateSheet(key) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAMES[key]);
  if (!sheet) {
    setupSheets();
    sheet = ss.getSheetByName(SHEET_NAMES[key]);
  }
  return sheet;
}

/** บันทึกรูปภาพ base64 ลง Google Drive แล้วคืนค่า URL ที่เปิดดูได้ */
function saveBase64PhotoToDrive(dataUrl, filePrefix) {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (dataUrl.indexOf('http://') === 0 || dataUrl.indexOf('https://') === 0) {
    return dataUrl; // เป็น URL อยู่แล้ว
  }
  if (dataUrl.indexOf('data:image/') !== 0) return '';

  try {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0].match(/data:(image\/[a-zA-Z0-9.+-]+);base64/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const ext = mimeType === 'image/png' ? 'png' : 'jpg';
    const bytes = Utilities.base64Decode(parts[1]);
    const blob = Utilities.newBlob(bytes, mimeType, filePrefix + '_' + Date.now() + '.' + ext);

    let folder;
    const folders = DriveApp.getFoldersByName(PHOTO_FOLDER_NAME);
    if (folders.hasNext()) {
      folder = folders.next();
    } else {
      folder = DriveApp.createFolder(PHOTO_FOLDER_NAME);
    }

    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1000';
  } catch (err) {
    return '';
  }
}

function normalizePhotoArray(arr, prefix) {
  if (!Array.isArray(arr)) return [];
  return arr
    .map(function (item, idx) { return saveBase64PhotoToDrive(item, prefix + '_' + (idx + 1)); })
    .filter(function (url) { return Boolean(url); });
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function formatDurationTH(mins) {
  if (mins === null || mins === undefined || mins === '' || isNaN(Number(mins))) return '';
  const m = Number(mins);
  return Math.floor(m / 60) + ':' + ('0' + (m % 60)).slice(-2) + ' น.';
}

function readAllData() {
  setupSheets();

  // 1. ShiftLogs
  const logSheet = getOrCreateSheet('logs');
  const logValues = logSheet.getLastRow() > 1
    ? logSheet.getRange(2, 1, logSheet.getLastRow() - 1, HEADERS.logs.length).getValues()
    : [];
  const logEntries = logValues
    .filter(function (r) { return r[0]; })
    .map(function (r) {
      return {
        id: String(r[0]),
        code: String(r[1] || ''),
        date: String(r[2] || ''),
        time: String(r[3] || ''),
        toTime: String(r[4] || ''),
        totalMinutes: r[5] === '' ? null : Number(r[5]),
        type: String(r[7] || 'การสื่อสารทั่วไป'),
        department: String(r[8] || 'รีไฟน์ LE'),
        machineNumber: String(r[9] || ''),
        machineName: String(r[10] || ''),
        detail: String(r[11] || ''),
        recorder: String(r[12] || ''),
        photos: r[13] ? String(r[13]).split(' | ').filter(Boolean) : [],
        linkedWorkOrderId: String(r[14] || ''),
        linkedConcernId: String(r[15] || ''),
        createdAt: String(r[16] || ''),
        updatedAt: String(r[17] || '')
      };
    });

  // 2. WorkOrders
  const woSheet = getOrCreateSheet('workOrders');
  const woValues = woSheet.getLastRow() > 1
    ? woSheet.getRange(2, 1, woSheet.getLastRow() - 1, HEADERS.workOrders.length).getValues()
    : [];
  const workOrders = woValues
    .filter(function (r) { return r[0]; })
    .map(function (r) {
      const photos = r[17] ? String(r[17]).split(' | ').filter(Boolean) : [];
      return {
        id: String(r[0]),
        code: String(r[1] || ''),
        date: String(r[2] || ''),
        time: String(r[3] || ''),
        department: String(r[4] || 'รีไฟน์ LE'),
        machineNumber: String(r[5] || ''),
        machineName: String(r[6] || ''),
        maintenanceTeam: String(r[7] || ''),
        urgency: String(r[8] || 'urgent'),
        symptom: String(r[9] || ''),
        requester: String(r[10] || ''),
        status: String(r[11] || 'requested'),
        technician: String(r[12] || ''),
        actionTaken: String(r[13] || ''),
        partsUsed: String(r[14] || ''),
        inspector: String(r[15] || ''),
        completedAt: String(r[16] || ''),
        photos: photos,
        photo: photos[0] || '',
        linkedLogId: String(r[18] || ''),
        linkedLogCode: String(r[19] || ''),
        createdAt: String(r[20] || ''),
        updatedAt: String(r[21] || '')
      };
    });

  // 3. Concerns
  const cnSheet = getOrCreateSheet('concerns');
  const cnValues = cnSheet.getLastRow() > 1
    ? cnSheet.getRange(2, 1, cnSheet.getLastRow() - 1, HEADERS.concerns.length).getValues()
    : [];
  const concerns = cnValues
    .filter(function (r) { return r[0]; })
    .map(function (r) {
      return {
        id: String(r[0]),
        code: String(r[1] || ''),
        type: String(r[2] || 'concern'),
        date: String(r[3] || ''),
        department: String(r[4] || 'รีไฟน์ LE'),
        machineNumber: String(r[5] || ''),
        reporter: String(r[6] || ''),
        category: String(r[7] || ''),
        priority: String(r[8] || 'medium'),
        title: String(r[9] || ''),
        problem: String(r[10] || ''),
        rootCause: String(r[11] || ''),
        proposal: String(r[12] || ''),
        benefits: r[13] ? String(r[13]).split(', ').filter(Boolean) : [],
        owner: String(r[14] || ''),
        dueDate: String(r[15] || ''),
        status: String(r[16] || 'open'),
        result: String(r[17] || ''),
        photoBefore: String(r[18] || ''),
        photoAfter: String(r[19] || ''),
        linkedLogId: String(r[20] || ''),
        linkedLogCode: String(r[21] || ''),
        createdAt: String(r[22] || ''),
        updatedAt: String(r[23] || '')
      };
    });

  return { ok: true, logEntries: logEntries, workOrders: workOrders, concerns: concerns };
}

function upsertRow(sheet, id, rowArray) {
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(id)) {
        sheet.getRange(i + 2, 1, 1, rowArray.length).setValues([rowArray]);
        return;
      }
    }
  }
  sheet.appendRow(rowArray);
}

function deleteRowById(sheet, id) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]) === String(id)) {
      sheet.deleteRow(i + 2);
      return;
    }
  }
}

function doGet(e) {
  try {
    return jsonResponse(readAllData());
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = body.action;

    if (action === 'sync_all') {
      return jsonResponse(readAllData());
    }

    if (action === 'upsert_log') {
      const l = body.record;
      const photos = normalizePhotoArray(l.photos, l.code || 'LOG');
      const row = [
        l.id, l.code || '', l.date || '', l.time || '', l.toTime || '',
        l.totalMinutes === null || l.totalMinutes === undefined ? '' : l.totalMinutes,
        formatDurationTH(l.totalMinutes),
        l.type || '', l.department || '', l.machineNumber || '', l.machineName || '',
        l.detail || '', l.recorder || '', photos.join(' | '),
        l.linkedWorkOrderId || '', l.linkedConcernId || '',
        l.createdAt || '', l.updatedAt || ''
      ];
      upsertRow(getOrCreateSheet('logs'), l.id, row);
      return jsonResponse({ ok: true, photos: photos });
    }

    if (action === 'delete_log') {
      deleteRowById(getOrCreateSheet('logs'), body.id);
      return jsonResponse({ ok: true });
    }

    if (action === 'upsert_wo') {
      const w = body.record;
      const photos = normalizePhotoArray(w.photos, w.code || 'WO');
      const row = [
        w.id, w.code || '', w.date || '', w.time || '', w.department || '',
        w.machineNumber || '', w.machineName || '', w.maintenanceTeam || '',
        w.urgency || '', w.symptom || '', w.requester || '', w.status || '',
        w.technician || '', w.actionTaken || '', w.partsUsed || '',
        w.inspector || '', w.completedAt || '', photos.join(' | '),
        w.linkedLogId || '', w.linkedLogCode || '',
        w.createdAt || '', w.updatedAt || ''
      ];
      upsertRow(getOrCreateSheet('workOrders'), w.id, row);
      return jsonResponse({ ok: true, photos: photos });
    }

    if (action === 'delete_wo') {
      deleteRowById(getOrCreateSheet('workOrders'), body.id);
      return jsonResponse({ ok: true });
    }

    if (action === 'upsert_concern') {
      const c = body.record;
      const pBefore = saveBase64PhotoToDrive(c.photoBefore, (c.code || 'CN') + '_before');
      const pAfter = saveBase64PhotoToDrive(c.photoAfter, (c.code || 'CN') + '_after');
      const row = [
        c.id, c.code || '', c.type || 'concern', c.date || '', c.department || '',
        c.machineNumber || '', c.reporter || '', c.category || '', c.priority || '',
        c.title || '', c.problem || '', c.rootCause || '', c.proposal || '',
        Array.isArray(c.benefits) ? c.benefits.join(', ') : '',
        c.owner || '', c.dueDate || '', c.status || 'open', c.result || '',
        pBefore, pAfter, c.linkedLogId || '', c.linkedLogCode || '',
        c.createdAt || '', c.updatedAt || ''
      ];
      upsertRow(getOrCreateSheet('concerns'), c.id, row);
      return jsonResponse({ ok: true, photoBefore: pBefore, photoAfter: pAfter });
    }

    if (action === 'delete_concern') {
      deleteRowById(getOrCreateSheet('concerns'), body.id);
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}
