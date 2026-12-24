/* ==========================================================================
   Data Store — บันทึกประจำวันฤดูผลิต แผนกรีไฟน์ & Concern / Kaizen System
   ========================================================================== */

(function () {
  window.ShiftApp = window.ShiftApp || {};

  const STORAGE_KEY = 'shift_logbook_refine_v2';
  const LAST_RECORDER_KEY = 'shift_logbook_last_recorder';

  const Utils = {
    todayISO(offsetDays = 0) {
      const d = new Date();
      d.setDate(d.getDate() + offsetDays);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    },

    nowTimeHHMM() {
      const d = new Date();
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    },

    nowISO() {
      return new Date().toISOString();
    },

    uid(prefix = 'id') {
      return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    },

    escapeHTML(str) {
      if (str === null || str === undefined) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    /** Exact sheet format: "อา. 20 ธ.ค. 69" */
    formatDateRefineTH(isoDate) {
      if (!isoDate) return '-';
      const parts = isoDate.split('-');
      if (parts.length !== 3) return isoDate;
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      const d = parseInt(parts[2], 10);
      if (isNaN(y) || isNaN(m) || isNaN(d)) return isoDate;
      const dt = new Date(y, m - 1, d);
      const days = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
      const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
      const shortBE = String(y + 543).slice(-2);
      return `${days[dt.getDay()]} ${d} ${months[m - 1]} ${shortBE}`;
    },

    formatDateTH(isoDate) {
      if (!isoDate) return '-';
      const parts = isoDate.split('-');
      if (parts.length !== 3) return isoDate;
      const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);
      if (isNaN(y) || isNaN(m) || isNaN(d) || !months[m]) return isoDate;
      return `${d} ${months[m]} ${y + 543}`;
    },

    formatDateTimeTH(isoStr) {
      if (!isoStr) return '-';
      const dt = new Date(isoStr);
      if (isNaN(dt.getTime())) return isoStr;
      const datePart = Utils.formatDateTH(
        `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
      );
      const hh = String(dt.getHours()).padStart(2, '0');
      const mm = String(dt.getMinutes()).padStart(2, '0');
      return `${datePart} ${hh}:${mm} น.`;
    },

    /** Exact sheet format: "9:30 น.", "14:00 น." */
    formatTimeTH(hhmm) {
      if (!hhmm) return '';
      const parts = hhmm.split(':');
      if (parts.length < 2) return hhmm;
      const h = parseInt(parts[0], 10);
      const m = String(parseInt(parts[1], 10)).padStart(2, '0');
      if (isNaN(h)) return hhmm;
      return `${h}:${m} น.`;
    },

    /** Calculates minutes between HH:MM and HH:MM (supports crossing midnight) */
    calcDurationMinutes(startHHMM, endHHMM) {
      if (!startHHMM || !endHHMM) return null;
      const [sh, sm] = startHHMM.split(':').map(Number);
      const [eh, em] = endHHMM.split(':').map(Number);
      if ([sh, sm, eh, em].some((n) => isNaN(n))) return null;
      let startTotal = sh * 60 + sm;
      let endTotal = eh * 60 + em;
      if (endTotal < startTotal) {
        endTotal += 24 * 60;
      }
      return endTotal - startTotal;
    },

    /** Exact sheet format: "0:30 น.", "2:00 น.", "0:10 น." */
    formatDurationTH(minutes) {
      if (minutes === null || minutes === undefined || isNaN(minutes) || minutes < 0) return '';
      const h = Math.floor(minutes / 60);
      const m = String(minutes % 60).padStart(2, '0');
      return `${h}:${m} น.`;
    },

    formatDurationHours(minutes) {
      const mins = Math.max(0, Number(minutes) || 0);
      const h = Math.floor(mins / 60);
      const m = String(mins % 60).padStart(2, '0');
      return `${h}:${m} ชม.`;
    },

    logTypeClass(type) {
      const t = (type || '').toLowerCase();
      if (t.includes('เครื่องจักร') || t.includes('ไฟฟ้า') || t.includes('เครื่องมือวัด')) return 'type-tag-machine';
      if (t.includes('หยุด') || t.includes('ค้าง')) return 'type-tag-stop';
      if (t.includes('สื่อสาร')) return 'type-tag-general';
      return 'type-tag-other';
    },

    priorityInfo(priority) {
      const map = {
        high: { label: 'สูง (High)', emoji: '🔴', pill: 'pill-red' },
        medium: { label: 'ปานกลาง', emoji: '🟡', pill: 'pill-amber' },
        low: { label: 'ต่ำ', emoji: '🟢', pill: 'pill-green' }
      };
      return map[priority] || map.medium;
    },

    concernStatusInfo(status) {
      const map = {
        open: { label: 'เปิดเรื่อง (Open)', emoji: '🔵', pill: 'pill-blue' },
        in_progress: { label: 'กำลังดำเนินการ', emoji: '🟡', pill: 'pill-amber' },
        verify: { label: 'รอตรวจสอบ', emoji: '🟣', pill: 'pill-purple' },
        closed: { label: 'ปิดงานสำเร็จ', emoji: '🟢', pill: 'pill-green' }
      };
      return map[status] || map.open;
    },

    typeInfo(type) {
      if (type === 'kaizen') {
        return { label: 'Kaizen', fullLabel: 'Kaizen (ปรับปรุงงาน)', emoji: '💡', pill: 'pill-teal' };
      }
      return { label: 'Concern', fullLabel: 'Concern List (ปัญหา)', emoji: '⚠️', pill: 'pill-amber' };
    },

    woUrgencyInfo(urgency) {
      const map = {
        breakdown: { label: 'ฉุกเฉิน / หยุดผลิต', short: 'ฉุกเฉิน', pill: 'pill-red' },
        urgent: { label: 'ด่วน (เดินเครื่องชั่วคราว)', short: 'ด่วน', pill: 'pill-amber' },
        normal: { label: 'ตามแผน / รอหยุดซ่อม', short: 'ตามแผน', pill: 'pill-blue' }
      };
      return map[urgency] || map.urgent;
    },

    woStatusInfo(status) {
      const map = {
        requested: { label: 'แจ้งซ่อมแล้ว', pill: 'pill-blue' },
        in_repair: { label: 'กำลังดำเนินการซ่อม', pill: 'pill-amber' },
        waiting_part: { label: 'รออะไหล่ / รอหยุดเครื่อง', pill: 'pill-purple' },
        completed: { label: 'ซ่อมเสร็จ / ตรวจรับแล้ว', pill: 'pill-green' }
      };
      return map[status] || map.requested;
    },

    compressImage(file, maxWidth = 900, quality = 0.72) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
        reader.onload = (e) => {
          const img = new Image();
          img.onerror = () => reject(new Error('ไฟล์รูปภาพไม่ถูกต้อง'));
          img.onload = () => {
            const canvas = document.createElement('canvas');
            let w = img.width;
            let h = img.height;
            if (w > maxWidth) {
              h = Math.round((h * maxWidth) / w);
              w = maxWidth;
            }
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', quality));
          };
          img.src = e.target.result;
        };
        reader.readAsDataURL(file);
      });
    }
  };

  /** Seed data directly matching the uploaded "บันทึกประจำวันฤดูผลิต แผนกรีไฟน์" sheet */
  function createDemoData() {
    const now = Utils.nowISO();
    const year = 2026;

    const cn1Id = 'cn_ref_001';
    const cn2Id = 'cn_ref_002';
    const kz1Id = 'kz_ref_001';
    const wo1Id = 'wo_ref_001';
    const wo2Id = 'wo_ref_002';

    const logEntries = [
      {
        id: 'log_ref_01',
        code: `RF-${year}-001`,
        date: '2026-12-20',
        time: '09:30',
        toTime: '',
        totalMinutes: null,
        type: 'การสื่อสารทั่วไป',
        department: 'รีไฟน์ LE',
        machineNumber: '',
        detail: 'Valve เข้าหม้อกรองโรตารี step 1 หม้อ 3 ปิดวาล์วโทรล0% โฟลน้ำเชื่อมยังFeedเข้าที่31m/h ผิดปกติรอแก้ไข',
        recorder: 'นิคม',
        linkedConcernId: '',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'log_ref_02',
        code: `RF-${year}-002`,
        date: '2026-12-20',
        time: '11:00',
        toTime: '',
        totalMinutes: null,
        type: 'การสื่อสารทั่วไป',
        department: 'รีไฟน์ LE',
        machineNumber: '',
        detail: 'Valve เข้าหม้อกรองโรตารี step 1 หม้อ 3 ปิดวาล์วโทรล0% โฟลน้ำเชื่อมยังFeedเข้าที่31m/h เครื่องมือวัดเข้าแก้ไขเรียบร้อย',
        recorder: 'นิคม',
        linkedConcernId: '',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'log_ref_03',
        code: `RF-${year}-003`,
        date: '2026-12-20',
        time: '15:40',
        toTime: '',
        totalMinutes: null,
        type: 'การสื่อสารทั่วไป',
        department: 'รีไฟน์ LE',
        machineNumber: 'Silo 2',
        detail: 'เพิ่มโหลดน้ำตาล Silo2 32T/H',
        recorder: 'นิคม',
        linkedConcernId: '',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'log_ref_04',
        code: `RF-${year}-004`,
        date: '2026-12-21',
        time: '07:40',
        toTime: '',
        totalMinutes: null,
        type: 'ปัญหาเครื่องจักร',
        department: 'รีไฟน์ LE',
        machineNumber: '07P24-1',
        machineName: 'Wash water pump No.1',
        detail: 'ปั๊มน้ำร้อน Filter press 07P24-1 สายน้ำซีลปั๊มรั่ว',
        recorder: 'พัฒนพงษ์',
        linkedConcernId: cn1Id,
        linkedWorkOrderId: wo1Id,
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'log_ref_05',
        code: `RF-${year}-005`,
        date: '2026-12-21',
        time: '14:00',
        toTime: '14:30',
        totalMinutes: 30,
        type: 'การสื่อสารทั่วไป',
        department: 'รีไฟน์ LE',
        machineNumber: 'Silo 2',
        detail: 'หยุดโหลดน้ำตาล Silo 2 เคลียร์ HOPPER',
        recorder: 'พัฒนพงษ์',
        linkedConcernId: '',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'log_ref_06',
        code: `RF-${year}-006`,
        date: '2026-12-21',
        time: '17:30',
        toTime: '19:30',
        totalMinutes: 120,
        type: 'ปัญหาเครื่องจักร',
        department: 'รีไฟน์ LE',
        machineNumber: 'M305-BC-002',
        machineName: 'Silo#2 Belt conbeyor No,9#',
        detail: 'หยุดโหลดน้ำตาล สายพานยาว 03H15 สาย terminal ไหม้ magnetic และ Overload เสื่อมสภาพ',
        recorder: 'ต้นตระการ',
        linkedConcernId: cn2Id,
        linkedWorkOrderId: wo2Id,
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'log_ref_07',
        code: `RF-${year}-007`,
        date: '2026-12-21',
        time: '19:30',
        toTime: '',
        totalMinutes: null,
        type: 'การสื่อสารทั่วไป',
        department: 'รีไฟน์ LE',
        machineNumber: 'Silo 2',
        detail: 'เริ่มโหลดน้ำตาล SILO 2 37T/H',
        recorder: 'นิคม',
        linkedConcernId: '',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'log_ref_08',
        code: `RF-${year}-008`,
        date: '2026-12-22',
        time: '01:20',
        toTime: '',
        totalMinutes: null,
        type: 'การสื่อสารทั่วไป',
        department: 'รีไฟน์ LE',
        machineNumber: 'USV08058',
        detail: 'Valve USV08058 หม้อกรองโรตารี Step 2 หม้อ 3 เครื่องมือวัดแก้ไขเปลี่ยนหัวขับเรียบร้อยใช้งานได้ปกติ',
        recorder: 'นิคม',
        linkedConcernId: '',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'log_ref_09',
        code: `RF-${year}-009`,
        date: '2026-12-22',
        time: '11:00',
        toTime: '',
        totalMinutes: null,
        type: 'การสื่อสารทั่วไป',
        department: 'รีไฟน์ LE',
        machineNumber: '',
        detail: 'ปรับ Flow ปูนขาว 9 > 8.80 เนื่องจาก ค่า cao เกิน 18000 ppm',
        recorder: 'ณัฐวุฒิ',
        linkedConcernId: '',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'log_ref_10',
        code: `RF-${year}-010`,
        date: '2026-12-22',
        time: '14:00',
        toTime: '',
        totalMinutes: null,
        type: 'การสื่อสารทั่วไป',
        department: 'รีไฟน์ LE',
        machineNumber: '',
        detail: 'ปรับ Flow ปูนขาว 8.80 > 8.50 เนื่องจาก ค่า cao เกิน 18000 ppm',
        recorder: 'ณัฐวุฒิ',
        linkedConcernId: '',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'log_ref_11',
        code: `RF-${year}-011`,
        date: '2026-12-22',
        time: '14:22',
        toTime: '',
        totalMinutes: null,
        type: 'การสื่อสารทั่วไป',
        department: 'รีไฟน์ LE',
        machineNumber: '',
        detail: 'เปลี่ยนหลอดแก้วที่แตกหม้อกรอง Step 1 / No.1',
        recorder: 'ณัฐวุฒิ',
        linkedConcernId: '',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'log_ref_12',
        code: `RF-${year}-012`,
        date: '2026-12-22',
        time: '16:30',
        toTime: '16:40',
        totalMinutes: 10,
        type: 'ปัญหาเครื่องจักร',
        department: 'รีไฟน์ LE',
        machineNumber: 'M305-BC-002',
        machineName: 'Silo#2 Belt conbeyor No,9#',
        detail: 'หยุดโหลดน้ำตาล Silo 2 เช็คสายพานยาวเนื่องพบรอยฉีก',
        recorder: 'ธีระศักดิ์',
        linkedConcernId: kz1Id,
        createdAt: now,
        updatedAt: now
      }
    ];

    const concerns = [
      {
        id: cn1Id,
        code: `CN-${year}-001`,
        type: 'concern',
        date: '2026-12-21',
        department: 'รีไฟน์ LE',
        machineNumber: '07P24-1',
        reporter: 'พัฒนพงษ์',
        category: 'ปัญหาเครื่องจักรและซ่อมบำรุง (Machine)',
        priority: 'high',
        title: 'ปั๊มน้ำร้อน Filter press 07P24-1 สายน้ำซีลปั๊มรั่ว',
        problem: 'พบสายน้ำซีลปั๊มน้ำร้อน Filter press 07P24-1 มีการรั่วซึมระหว่างเดินเครื่อง เสี่ยงต่อซีลปั๊มเสียหายและพื้นที่เปียกลื่น',
        rootCause: 'สายยางน้ำซีลเสื่อมสภาพจากความร้อนสะสมและแรงสั่นสะเทือน',
        proposal: 'เปลี่ยนสายน้ำซีลใหม่ชนิดทนความร้อนสูง และตรวจสอบจุดยึดแคลมป์รัดสายทุกปั๊มในโซน Filter press',
        benefits: ['ลด Downtime/หยุดเครื่อง', 'เพิ่มความปลอดภัย'],
        owner: 'ฝ่ายซ่อมบำรุงเครื่องกล',
        dueDate: '2026-12-24',
        status: 'in_progress',
        result: 'เปิดใบแจ้งซ่อมและเตรียมสายทนความร้อนสำหรับเปลี่ยนช่วงสลับปั๊ม',
        photoBefore: '',
        photoAfter: '',
        linkedLogId: 'log_ref_04',
        linkedLogCode: `RF-${year}-004`,
        createdAt: now,
        updatedAt: now
      },
      {
        id: cn2Id,
        code: `CN-${year}-002`,
        type: 'concern',
        date: '2026-12-21',
        department: 'รีไฟน์ LE',
        machineNumber: '03H15',
        reporter: 'ต้นตระการ',
        category: 'เครื่องมือวัดและไฟฟ้า (Instrument/Elec)',
        priority: 'high',
        title: 'สายพานยาว 03H15 สาย Terminal ไหม้ Magnetic และ Overload เสื่อมสภาพ (หยุดโหลด 2:00 ชม.)',
        problem: 'ต้องหยุดโหลดน้ำตาลสายพานยาว 03H15 เวลา 17:30 - 19:30 น. (รวม 2:00 น.) เนื่องจากสาย Terminal ไหม้และชุด Magnetic/Overload เสื่อมสภาพ',
        rootCause: 'หน้าสัมผัสหลวมเกิดความร้อนสะสมที่จุดต่อ Terminal และ Magnetic/Overload ใช้งานมานานเกินรอบบำรุงรักษา',
        proposal: 'เปลี่ยนชุด Terminal, Magnetic และ Overload ใหม่ พร้อมทำ PM ตรวจวัดอุณหภูมิตู้ควบคุมด้วยกล้อง Thermal Scan ทุกเดือน',
        benefits: ['ลด Downtime/หยุดเครื่อง', 'เพิ่มความปลอดภัย', 'ลดต้นทุนซ่อม/สูญเสีย'],
        owner: 'ฝ่ายซ่อมบำรุงไฟฟ้า',
        dueDate: '2026-12-25',
        status: 'verify',
        result: 'แก้ไขเปลี่ยนอุปกรณ์และกลับมาโหลดน้ำตาล 37T/H ได้แล้ว รอติดตามค่ากระแสและอุณหภูมิตู้ไฟ 7 วัน',
        photoBefore: '',
        photoAfter: '',
        linkedLogId: 'log_ref_06',
        linkedLogCode: `RF-${year}-006`,
        createdAt: now,
        updatedAt: now
      },
      {
        id: kz1Id,
        code: `KZ-${year}-001`,
        type: 'kaizen',
        date: '2026-12-22',
        department: 'รีไฟน์ LE',
        machineNumber: '03H15',
        reporter: 'ธีระศักดิ์',
        category: 'ปัญหาเครื่องจักรและซ่อมบำรุง (Machine)',
        priority: 'medium',
        title: 'จัดทำ Checklist ตรวจสภาพสายพานยาว 03H15 และจุดโหลด Silo 2 ก่อนเริ่มกะเพื่อป้องกันรอยฉีกขาด',
        problem: 'พบรอยฉีกที่สายพานยาวขณะโหลดน้ำตาล Silo 2 ต้องหยุดโหลดฉุกเฉินเพื่อตรวจสอบ หากไม่พบก่อนอาจทำให้สายพานขาดและหยุดผลิตยาว',
        rootCause: 'ยังไม่มีจุดตรวจสอบสภาพขอบสายพานและลูกกลิ้งนำทางแบบกำหนดรอบชัดเจนในแต่ละกะ',
        proposal: 'ทำ Visual Check Sheet และติดไฟส่องสว่างเพิ่มที่จุดตรวจสายพานยาว 03H15 ให้ตรวจสภาพรอยฉีก/ศูนย์สายพานทุกวันตอนเปลี่ยนกะ',
        benefits: ['ลด Downtime/หยุดเครื่อง', 'บำรุงรักษาง่ายขึ้น', 'เพิ่มความปลอดภัย'],
        owner: 'หัวหน้ากะรีไฟน์ LE & ซ่อมบำรุง',
        dueDate: '2026-12-30',
        status: 'open',
        result: '',
        photoBefore: '',
        photoAfter: '',
        linkedLogId: 'log_ref_12',
        linkedLogCode: `RF-${year}-012`,
        createdAt: now,
        updatedAt: now
      }
    ];

    const workOrders = [
      {
        id: wo1Id,
        code: `WO-${year}-001`,
        date: '2026-12-21',
        time: '07:40',
        department: 'รีไฟน์ LE',
        machineNumber: '07P24-1',
        machineName: 'Wash water pump No.1',
        maintenanceTeam: 'ซ่อมบำรุงเครื่องกล (M&C)',
        urgency: 'urgent',
        symptom: 'สายน้ำซีลปั๊มน้ำร้อน Filter press 07P24-1 รั่วซึมระหว่างเดินเครื่อง ต้องการเปลี่ยนสายทนความร้อนและเช็คแคลมป์รัด',
        requester: 'พัฒนพงษ์',
        status: 'in_repair',
        technician: 'ช่างสมศักดิ์ (เครื่องกล)',
        actionTaken: 'เตรียมสายน้ำซีลทนความร้อนและแคลมป์สเตนเลส รอจังหวะสลับปั๊มเข้าเปลี่ยน',
        partsUsed: 'สายน้ำซีลทนความร้อน 1 เส้น, แคลมป์รัด 2 ตัว',
        inspector: '',
        completedAt: '',
        photos: [],
        linkedLogId: 'log_ref_04',
        linkedLogCode: `RF-${year}-004`,
        createdAt: now,
        updatedAt: now
      },
      {
        id: wo2Id,
        code: `WO-${year}-002`,
        date: '2026-12-21',
        time: '17:30',
        department: 'รีไฟน์ LE',
        machineNumber: 'M305-BC-002',
        machineName: 'Silo#2 Belt conbeyor No,9#',
        maintenanceTeam: 'ซ่อมบำรุงไฟฟ้า',
        urgency: 'breakdown',
        symptom: 'หยุดโหลดน้ำตาล สายพานยาว 03H15 สาย terminal ไหม้ magnetic และ Overload เสื่อมสภาพ',
        requester: 'ต้นตระการ',
        status: 'completed',
        technician: 'ทีมซ่อมบำรุงไฟฟ้า กะบ่าย',
        actionTaken: 'เปลี่ยนชุดสาย Terminal ใหม่ เปลี่ยน Magnetic Contactor และ Overload Relay ทดสอบรันโหลดปกติ 37T/H',
        partsUsed: 'Magnetic Contactor 1 ชุด, Overload Relay 1 ชุด, หางปลา Terminal',
        inspector: 'นิคม',
        completedAt: '2026-12-21 19:30',
        photos: [],
        afterPhotos: [],
        handoverChecklist: ['1', '2', '3', '4', '5'],
        handoverNote: 'พื้นที่สะอาดเรียบร้อย พร้อมเดินเครื่องผลิต 37T/H',
        linkedLogId: 'log_ref_06',
        linkedLogCode: `RF-${year}-006`,
        createdAt: now,
        updatedAt: now
      }
    ];

    return {
      version: 3,
      logEntries,
      concerns,
      workOrders
    };
  }

  const Store = {
    data: null,

    init() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.logEntries) && Array.isArray(parsed.concerns)) {
            if (!Array.isArray(parsed.workOrders)) {
              parsed.workOrders = createDemoData().workOrders;
              // Sync demo links if present
              parsed.logEntries.forEach((l) => {
                const match = parsed.workOrders.find((w) => w.linkedLogId === l.id);
                if (match && !l.linkedWorkOrderId) l.linkedWorkOrderId = match.id;
              });
            }
            this.data = parsed;
            this.persist();
            return;
          }
        }
      } catch (err) {
        console.warn('Cannot read localStorage, falling back to demo data:', err);
      }
      this.data = createDemoData();
      this.persist();
    },

    persist() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      } catch (err) {
        console.error('Failed to persist store:', err);
        alert('ไม่สามารถบันทึกข้อมูลลงพื้นที่จัดเก็บของเบราว์เซอร์ได้ (อาจเต็มจากรูปภาพขนาดใหญ่) กรุณาส่งออกไฟล์สำรองข้อมูล');
      }
    },

    getLastRecorder() {
      try {
        return localStorage.getItem(LAST_RECORDER_KEY) || '';
      } catch {
        return '';
      }
    },

    setLastRecorder(name) {
      try {
        if (name) localStorage.setItem(LAST_RECORDER_KEY, name);
      } catch {
        // ignore
      }
    },

    resetDemo() {
      this.data = createDemoData();
      this.persist();
    },

    importAll(parsed) {
      if (!parsed || !Array.isArray(parsed.logEntries) || !Array.isArray(parsed.concerns)) {
        throw new Error('โครงสร้างไฟล์สำรองไม่ถูกต้อง (ต้องมี logEntries และ concerns)');
      }
      this.data = {
        version: 3,
        logEntries: parsed.logEntries,
        concerns: parsed.concerns,
        workOrders: Array.isArray(parsed.workOrders) ? parsed.workOrders : []
      };
      this.persist();
    },

    nextCode(prefix, list) {
      const year = new Date().getFullYear();
      const pattern = new RegExp(`^${prefix}-${year}-(\\d+)$`);
      let maxNum = 0;
      list.forEach((item) => {
        const m = (item.code || '').match(pattern);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxNum) maxNum = n;
        }
      });
      return `${prefix}-${year}-${String(maxNum + 1).padStart(3, '0')}`;
    },

    /** Returns log entries sorted chronologically (asc = like Excel sheet, desc = newest first) */
    getLogEntries(order = 'asc') {
      return [...this.data.logEntries].sort((a, b) => {
        const ka = `${a.date || ''}T${a.time || '00:00'}`;
        const kb = `${b.date || ''}T${b.time || '00:00'}`;
        if (ka !== kb) return order === 'asc' ? ka.localeCompare(kb) : kb.localeCompare(ka);
        return order === 'asc'
          ? (a.createdAt || '').localeCompare(b.createdAt || '')
          : (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    },

    getLogById(id) {
      return this.data.logEntries.find((l) => l.id === id) || null;
    },

    getConcerns() {
      return [...this.data.concerns].sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    },

    getConcernById(id) {
      return this.data.concerns.find((c) => c.id === id) || null;
    },

    saveLogEntry(payload) {
      const now = Utils.nowISO();
      const totalMinutes = Utils.calcDurationMinutes(payload.time, payload.toTime);
      let record;
      let isNew = false;

      if (payload.id) {
        const idx = this.data.logEntries.findIndex((l) => l.id === payload.id);
        if (idx !== -1) {
          const existing = this.data.logEntries[idx];
          record = {
            ...existing,
            date: payload.date,
            time: payload.time,
            toTime: payload.toTime || '',
            totalMinutes,
            type: payload.type,
            department: payload.department,
            machineNumber: payload.machineNumber || '',
            machineName: payload.machineName || '',
            detail: payload.detail,
            recorder: payload.recorder,
            photos: Array.isArray(payload.photos) ? payload.photos : (existing.photos || []),
            updatedAt: now
          };
          this.data.logEntries[idx] = record;
        }
      }

      if (!record) {
        isNew = true;
        record = {
          id: Utils.uid('log'),
          code: this.nextCode('RF', this.data.logEntries),
          date: payload.date,
          time: payload.time,
          toTime: payload.toTime || '',
          totalMinutes,
          type: payload.type,
          department: payload.department,
          machineNumber: payload.machineNumber || '',
          machineName: payload.machineName || '',
          detail: payload.detail,
          recorder: payload.recorder,
          photos: Array.isArray(payload.photos) ? payload.photos : [],
          linkedConcernId: '',
          linkedWorkOrderId: '',
          createdAt: now,
          updatedAt: now
        };
        this.data.logEntries.push(record);
      }

      this.setLastRecorder(record.recorder);

      // Auto-escalate to Concern / Kaizen if checked and not already linked
      let createdConcern = null;
      if (payload.autoEscalate && !record.linkedConcernId) {
        const targetType = payload.escalateType === 'kaizen' ? 'kaizen' : 'concern';
        const timeRange = record.toTime
          ? `เวลา ${Utils.formatTimeTH(record.time)} - ${Utils.formatTimeTH(record.toTime)} (รวม ${Utils.formatDurationTH(record.totalMinutes)})`
          : `เวลา ${Utils.formatTimeTH(record.time)}`;
        const category = (record.type || '').includes('เครื่องจักร')
          ? 'ปัญหาเครื่องจักรและซ่อมบำรุง (Machine)'
          : (record.type || '').includes('ไฟฟ้า') || (record.type || '').includes('เครื่องมือวัด')
            ? 'เครื่องมือวัดและไฟฟ้า (Instrument/Elec)'
            : 'กระบวนการผลิตและคุณภาพ (Process/Quality)';

        createdConcern = this.saveConcern({
          type: targetType,
          date: record.date,
          department: record.department,
          machineNumber: record.machineNumber,
          reporter: record.recorder,
          category,
          priority: (record.totalMinutes && record.totalMinutes >= 30) || (record.type || '').includes('เครื่องจักร') ? 'high' : 'medium',
          title: record.detail.length > 90 ? `${record.detail.slice(0, 90)}...` : record.detail,
          problem: `${record.detail}\n(${Utils.formatDateRefineTH(record.date)} ${timeRange}${record.machineNumber ? ` | เครื่องจักร: ${record.machineNumber}` : ''})`,
          rootCause: '',
          proposal: 'รอวิเคราะห์สาเหตุและกำหนดแนวทางแก้ไข/ป้องกันซ้ำ',
          benefits: record.totalMinutes ? ['ลด Downtime/หยุดเครื่อง'] : [],
          owner: '',
          dueDate: Utils.todayISO(7),
          status: 'open',
          result: '',
          photoBefore: '',
          photoAfter: '',
          linkedLogId: record.id,
          linkedLogCode: record.code
        }, { skipPersist: true });

        record.linkedConcernId = createdConcern.id;
      }

      this.persist();
      this.syncPush('upsert_log', { record });
      return { record, isNew, createdConcern };
    },

    deleteLogEntry(id) {
      this.data.logEntries = this.data.logEntries.filter((l) => l.id !== id);
      this.data.concerns.forEach((c) => {
        if (c.linkedLogId === id) {
          c.linkedLogId = '';
          c.linkedLogCode = '';
        }
      });
      (this.data.workOrders || []).forEach((w) => {
        if (w.linkedLogId === id) {
          w.linkedLogId = '';
          w.linkedLogCode = '';
        }
      });
      this.persist();
      this.syncPush('delete_log', { id });
    },

    /* ---------- Work Orders (ใบงานแจ้งซ่อม) ---------- */
    getWorkOrders() {
      return [...(this.data.workOrders || [])].sort((a, b) => {
        const ka = `${a.date || ''}T${a.time || '00:00'}`;
        const kb = `${b.date || ''}T${b.time || '00:00'}`;
        if (ka !== kb) return kb.localeCompare(ka);
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    },

    getWorkOrderById(id) {
      return (this.data.workOrders || []).find((w) => w.id === id) || null;
    },

    saveWorkOrder(payload) {
      const now = Utils.nowISO();
      if (!Array.isArray(this.data.workOrders)) this.data.workOrders = [];
      let record;

      let linkedLogCode = payload.linkedLogCode || '';
      if (payload.linkedLogId) {
        const linkedLog = this.getLogById(payload.linkedLogId);
        if (linkedLog) linkedLogCode = linkedLog.code;
      }

      if (payload.id) {
        const idx = this.data.workOrders.findIndex((w) => w.id === payload.id);
        if (idx !== -1) {
          const existing = this.data.workOrders[idx];
          if (existing.linkedLogId && existing.linkedLogId !== payload.linkedLogId) {
            const oldLog = this.getLogById(existing.linkedLogId);
            if (oldLog && oldLog.linkedWorkOrderId === existing.id) {
              oldLog.linkedWorkOrderId = '';
            }
          }
          record = {
            ...existing,
            ...payload,
            linkedLogCode,
            updatedAt: now
          };
          this.data.workOrders[idx] = record;
        }
      }

      if (!record) {
        record = {
          ...payload,
          id: Utils.uid('wo'),
          code: this.nextCode('WO', this.data.workOrders),
          linkedLogCode,
          createdAt: now,
          updatedAt: now
        };
        this.data.workOrders.unshift(record);
      }

      if (record.linkedLogId) {
        const log = this.getLogById(record.linkedLogId);
        if (log) log.linkedWorkOrderId = record.id;
      }

      this.setLastRecorder(record.requester);
      this.persist();
      this.syncPush('upsert_wo', { record });
      if (record.linkedLogId) {
        const linkedLog = this.getLogById(record.linkedLogId);
        if (linkedLog) this.syncPush('upsert_log', { record: linkedLog });
      }
      return record;
    },

    updateWorkOrderStatus(id, status) {
      const w = this.getWorkOrderById(id);
      if (!w) return null;
      w.status = status;
      if (status === 'completed' && !w.completedAt) {
        w.completedAt = `${Utils.todayISO()} ${Utils.nowTimeHHMM()}`;
      }
      w.updatedAt = Utils.nowISO();
      this.persist();
      this.syncPush('upsert_wo', { record: w });
      return w;
    },

    deleteWorkOrder(id) {
      this.data.workOrders = (this.data.workOrders || []).filter((w) => w.id !== id);
      this.data.logEntries.forEach((l) => {
        if (l.linkedWorkOrderId === id) l.linkedWorkOrderId = '';
      });
      this.persist();
      this.syncPush('delete_wo', { id });
    },

    saveConcern(payload, opts = {}) {
      const now = Utils.nowISO();
      let record;

      let linkedLogCode = payload.linkedLogCode || '';
      if (payload.linkedLogId) {
        const linkedLog = this.getLogById(payload.linkedLogId);
        if (linkedLog) linkedLogCode = linkedLog.code;
      }

      if (payload.id) {
        const idx = this.data.concerns.findIndex((c) => c.id === payload.id);
        if (idx !== -1) {
          const existing = this.data.concerns[idx];
          // Clear previous log link if changed
          if (existing.linkedLogId && existing.linkedLogId !== payload.linkedLogId) {
            const oldLog = this.getLogById(existing.linkedLogId);
            if (oldLog && oldLog.linkedConcernId === existing.id) {
              oldLog.linkedConcernId = '';
            }
          }
          record = {
            ...existing,
            ...payload,
            linkedLogCode,
            updatedAt: now
          };
          this.data.concerns[idx] = record;
        }
      }

      if (!record) {
        const prefix = payload.type === 'kaizen' ? 'KZ' : 'CN';
        record = {
          ...payload,
          id: Utils.uid(payload.type === 'kaizen' ? 'kz' : 'cn'),
          code: this.nextCode(prefix, this.data.concerns),
          linkedLogCode,
          createdAt: now,
          updatedAt: now
        };
        this.data.concerns.unshift(record);
      }

      // Two-way link back to log entry
      if (record.linkedLogId) {
        const log = this.getLogById(record.linkedLogId);
        if (log) {
          log.linkedConcernId = record.id;
        }
      }

      if (!opts.skipPersist) {
        this.persist();
        this.syncPush('upsert_concern', { record });
      }
      return record;
    },

    updateConcernStatus(id, status) {
      const c = this.getConcernById(id);
      if (!c) return null;
      c.status = status;
      c.updatedAt = Utils.nowISO();
      this.persist();
      this.syncPush('upsert_concern', { record: c });
      return c;
    },

    deleteConcern(id) {
      this.data.concerns = this.data.concerns.filter((c) => c.id !== id);
      this.data.logEntries.forEach((l) => {
        if (l.linkedConcernId === id) {
          l.linkedConcernId = '';
        }
      });
      this.persist();
      this.syncPush('delete_concern', { id });
    },

    /** Cloud Sync helpers (Google Apps Script) */
    syncPush(action, payload) {
      const CloudSync = window.ShiftApp.CloudSync;
      if (!CloudSync || !CloudSync.isConfigured()) return;
      CloudSync.push(action, payload).then((res) => {
        if (!res || !res.ok) return;
        // Replace base64 photos with permanent Google Drive URLs returned by Apps Script
        if (action === 'upsert_log' && Array.isArray(res.photos) && payload.record) {
          const item = this.getLogById(payload.record.id);
          if (item && res.photos.length) { item.photos = res.photos; this.persist(); }
        }
        if (action === 'upsert_wo' && payload.record) {
          const item = this.getWorkOrderById(payload.record.id);
          if (item) {
            let changed = false;
            if (Array.isArray(res.photos) && res.photos.length) {
              item.photos = res.photos;
              item.photo = res.photos[0] || '';
              changed = true;
            }
            if (Array.isArray(res.afterPhotos) && res.afterPhotos.length) {
              item.afterPhotos = res.afterPhotos;
              changed = true;
            }
            if (changed) this.persist();
          }
        }
        if (action === 'upsert_concern' && payload.record) {
          const item = this.getConcernById(payload.record.id);
          if (item) {
            if (res.photoBefore) item.photoBefore = res.photoBefore;
            if (res.photoAfter) item.photoAfter = res.photoAfter;
            this.persist();
          }
        }
      });
    },

    async syncFromCloud() {
      const CloudSync = window.ShiftApp.CloudSync;
      if (!CloudSync || !CloudSync.isConfigured()) return false;
      const remote = await CloudSync.pullAll();
      if (!remote || !remote.ok) return false;

      const MONTH_MAP = {
        jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
        jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
      };

      const normDate = (v) => {
        if (!v) return '';
        const s = String(v).trim().replace(/^'+/, '');
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
        // Direct parse for Apps Script Date.toString() e.g. "Thu Dec 24 2026 00:00:00 GMT+0700"
        const dm = s.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\s+(\d{4})\b/i);
        if (dm) {
          const mm = MONTH_MAP[dm[1].toLowerCase()];
          const dd = String(parseInt(dm[2], 10)).padStart(2, '0');
          return `${dm[3]}-${mm}-${dd}`;
        }
        // DD/MM/YYYY or YYYY/MM/DD
        const slashYMD = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
        if (slashYMD) {
          return `${slashYMD[1]}-${String(slashYMD[2]).padStart(2, '0')}-${String(slashYMD[3]).padStart(2, '0')}`;
        }
        const d = new Date(s);
        if (isNaN(d.getTime())) return s;
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };

      const normTime = (v) => {
        if (!v) return '';
        const s = String(v).trim().replace(/^'+/, '');
        // Plain HH:MM or HH:MM:SS with optional AM/PM or Thai น./ก่อนเที่ยง/หลังเที่ยง
        const plain = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM|ก่อนเที่ยง|หลังเที่ยง|น\.?)?$/i);
        if (plain) {
          let h = parseInt(plain[1], 10);
          const mer = (plain[3] || '').toUpperCase();
          if ((mer === 'PM' || plain[3] === 'หลังเที่ยง') && h < 12) h += 12;
          if ((mer === 'AM' || plain[3] === 'ก่อนเที่ยง') && h === 12) h = 0;
          return `${String(h).padStart(2, '0')}:${plain[2]}`;
        }
        // CRITICAL FIX: Google Sheets turns "12:00" into "Sat Dec 30 1899 12:00:00 GMT+0642 (Indochina Time)".
        // Extract HH:MM directly from the string without browser timezone re-conversion.
        const gmtMatch = s.match(/\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(?:GMT|UTC)/i);
        if (gmtMatch) {
          return `${String(parseInt(gmtMatch[1], 10)).padStart(2, '0')}:${gmtMatch[2]}`;
        }
        // ISO UTC string e.g. 1899-12-30T05:00:00.000Z (fixed +07:00 without 1899 LMT -18m error)
        const isoMatch = s.match(/^(\d{4})-\d{2}-\d{2}T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?Z$/i);
        if (isoMatch) {
          const dUtc = new Date(s);
          if (!isNaN(dUtc.getTime())) {
            const shifted = new Date(dUtc.getTime() + 7 * 60 * 60 * 1000);
            return `${String(shifted.getUTCHours()).padStart(2, '0')}:${String(shifted.getUTCMinutes()).padStart(2, '0')}`;
          }
        }
        const d = new Date(s);
        if (isNaN(d.getTime())) return s;
        return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      };

      const logEntries = (Array.isArray(remote.logEntries) ? remote.logEntries : []).map((l) => {
        const time = normTime(l.time);
        const toTime = normTime(l.toTime);
        const totalMinutes = (l.totalMinutes !== null && l.totalMinutes !== '' && !isNaN(Number(l.totalMinutes)))
          ? Number(l.totalMinutes)
          : Utils.calcDurationMinutes(time, toTime);
        return { ...l, date: normDate(l.date), time, toTime, totalMinutes };
      });

      const workOrders = (Array.isArray(remote.workOrders) ? remote.workOrders : []).map((w) => ({
        ...w,
        date: normDate(w.date),
        time: normTime(w.time),
        photos: Array.isArray(w.photos) ? w.photos : (w.photo ? [w.photo] : []),
        afterPhotos: Array.isArray(w.afterPhotos) ? w.afterPhotos : [],
        handoverChecklist: Array.isArray(w.handoverChecklist) ? w.handoverChecklist : [],
        handoverNote: w.handoverNote || ''
      }));

      const concerns = (Array.isArray(remote.concerns) ? remote.concerns : []).map((c) => ({
        ...c,
        date: normDate(c.date),
        dueDate: normDate(c.dueDate)
      }));

      this.data = {
        version: 3,
        logEntries,
        workOrders,
        concerns
      };
      this.persist();
      return true;
    },

    getStats() {
      const today = Utils.todayISO(0);
      const logs = this.data.logEntries;
      const concerns = this.data.concerns;

      const todayLogs = logs.filter((l) => l.date === today).length;
      const totalDowntimeMinutes = logs.reduce((acc, l) => acc + (Number(l.totalMinutes) || 0), 0);
      const machineIssuesCount = logs.filter((l) => (l.type || '').includes('เครื่องจักร')).length;
      const downtimeEvents = logs.filter((l) => (l.totalMinutes && l.totalMinutes > 0) || (l.type || '').includes('เครื่องจักร'));

      const openConcerns = concerns.filter((c) => c.type === 'concern' && c.status !== 'closed').length;
      const totalKaizen = concerns.filter((c) => c.type === 'kaizen').length;
      const closedKaizen = concerns.filter((c) => c.type === 'kaizen' && c.status === 'closed').length;
      const activeTotal = concerns.filter((c) => c.status !== 'closed').length;
      const workOrders = this.data.workOrders || [];
      const openWorkOrders = workOrders.filter((w) => w.status !== 'completed').length;

      return {
        totalLogs: logs.length,
        todayLogs,
        totalDowntimeMinutes,
        machineIssuesCount,
        downtimeEvents,
        openConcerns,
        totalKaizen,
        closedKaizen,
        activeTotal,
        totalWorkOrders: workOrders.length,
        openWorkOrders
      };
    }
  };

  window.ShiftApp.Utils = Utils;
  window.ShiftApp.Store = Store;
})();
