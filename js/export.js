/* ==========================================================================
   Export Module: Exact Refinery CSV (Excel UTF-8 BOM), JSON Backup, A4 Print
   ========================================================================== */

(function () {
  window.ShiftApp = window.ShiftApp || {};

  function csvCell(val) {
    const str = val === null || val === undefined ? '' : String(val);
    const escaped = str.replace(/"/g, '""');
    return `"${escaped}"`;
  }

  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const Exporter = {
    /** Exports exact 9 columns matching "บันทึกประจำวันฤดูผลิต แผนกรีไฟน์" + Concern link */
    exportLogsCSV(customList) {
      const { Store, Utils } = window.ShiftApp;
      const logs = Array.isArray(customList) ? customList : Store.getLogEntries('asc');
      const headers = [
        'วันที่ (DATE)',
        'เวลา (Time)',
        'ถึงเวลา (To Time)',
        'เวลารวม (Total)',
        'ชนิด (TYPE)',
        'แผนก (Department)',
        'หมายเลขเครื่องจักร (Machine Number)',
        'รายละเอียด /ปัญหา /การแก้ไข (Detail)',
        'ผู้บันทึก',
        'รหัส Concern / Kaizen'
      ];

      const rows = logs.map((l) => {
        const linked = l.linkedConcernId ? Store.getConcernById(l.linkedConcernId) : null;
        return [
          Utils.formatDateRefineTH(l.date),
          Utils.formatTimeTH(l.time),
          Utils.formatTimeTH(l.toTime),
          Utils.formatDurationTH(l.totalMinutes),
          l.type || '',
          l.department || '',
          l.machineNumber || '',
          l.detail || '',
          l.recorder || '',
          linked ? `${linked.code} (${Utils.concernStatusInfo(linked.status).label})` : ''
        ].map(csvCell).join(',');
      });

      const csv = '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
      downloadFile(csv, `Refine_Daily_Shift_Log_${Utils.todayISO()}.csv`, 'text/csv;charset=utf-8;');
    },

    exportConcernsCSV() {
      const { Store, Utils } = window.ShiftApp;
      const concerns = Store.getConcerns();
      const headers = [
        'รหัส',
        'ประเภท',
        'วันที่บันทึก',
        'แผนก (Department)',
        'หมายเลขเครื่องจักร (Machine No.)',
        'ผู้แจ้ง/ผู้เสนอ',
        'หมวดหมู่',
        'ความสำคัญ',
        'หัวข้อ',
        'สภาพปัจจุบัน/ปัญหา',
        'สาเหตุหลัก',
        'ข้อเสนอแก้ไข/Kaizen',
        'ผลลัพธ์ที่คาดหวัง',
        'ผู้รับผิดชอบ',
        'กำหนดเสร็จ',
        'สถานะ',
        'ผลการแก้ไขจริง',
        'อ้างอิงบันทึกกะ'
      ];

      const rows = concerns.map((c) => {
        return [
          c.code,
          Utils.typeInfo(c.type).label,
          Utils.formatDateRefineTH(c.date),
          c.department || '',
          c.machineNumber || '',
          c.reporter || '',
          c.category || '',
          Utils.priorityInfo(c.priority).label,
          c.title || '',
          c.problem || '',
          c.rootCause || '',
          c.proposal || '',
          (c.benefits || []).join(', '),
          c.owner || '',
          c.dueDate || '',
          Utils.concernStatusInfo(c.status).label,
          c.result || '',
          c.linkedLogCode || ''
        ].map(csvCell).join(',');
      });

      const csv = '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
      downloadFile(csv, `Concern_Kaizen_List_${Utils.todayISO()}.csv`, 'text/csv;charset=utf-8;');
    },

    exportWorkOrdersCSV() {
      const { Store, Utils } = window.ShiftApp;
      const list = Store.getWorkOrders();
      const headers = [
        'เลขที่ใบแจ้งซ่อม',
        'วันที่แจ้ง',
        'เวลา',
        'แผนก',
        'หมายเลขเครื่องจักร',
        'ชื่อเครื่องจักร/อุปกรณ์',
        'หน่วยงานซ่อมบำรุง',
        'ความเร่งด่วน',
        'อาการเสีย/รายละเอียด',
        'ผู้แจ้งซ่อม',
        'สถานะใบงาน',
        'ช่างผู้ดำเนินการ',
        'ผลการซ่อม/การแก้ไข',
        'อะไหล่ที่ใช้',
        'ผู้ตรวจรับงาน',
        'เวลาซ่อมเสร็จ',
        'Checklist GMP/5S',
        'หมายเหตุการตรวจรับ',
        'อ้างอิงบันทึกกะ'
      ];

      const rows = list.map((w) => [
        w.code,
        Utils.formatDateRefineTH(w.date),
        Utils.formatTimeTH(w.time),
        w.department || '',
        w.machineNumber || '',
        w.machineName || '',
        w.maintenanceTeam || '',
        Utils.woUrgencyInfo(w.urgency).label,
        w.symptom || '',
        w.requester || '',
        Utils.woStatusInfo(w.status).label,
        w.technician || '',
        w.actionTaken || '',
        w.partsUsed || '',
        w.inspector || '',
        w.completedAt || '',
        Array.isArray(w.handoverChecklist) && w.handoverChecklist.length ? `ผ่าน ${w.handoverChecklist.length}/5 ข้อ (${w.handoverChecklist.join(',')})` : '',
        w.handoverNote || '',
        w.linkedLogCode || ''
      ].map(csvCell).join(','));

      const csv = '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
      downloadFile(csv, `Refine_Repair_WorkOrders_${Utils.todayISO()}.csv`, 'text/csv;charset=utf-8;');
    },

    backupJSON() {
      const { Store, Utils } = window.ShiftApp;
      const json = JSON.stringify(Store.data, null, 2);
      downloadFile(json, `RefineLogbook_Backup_${Utils.todayISO()}.json`, 'application/json;charset=utf-8;');
    },

    /** Prints the exact Refinery Daily Log Table in A4 Landscape */
    printLogTableReport(logs, subtitle = '') {
      const { Store, Utils } = window.ShiftApp;
      const esc = Utils.escapeHTML;
      const list = Array.isArray(logs) ? logs : Store.getLogEntries('asc');
      const totalMins = list.reduce((sum, l) => sum + (Number(l.totalMinutes) || 0), 0);

      const rowsHTML = list.length
        ? list.map((l) => {
            const linked = l.linkedConcernId ? Store.getConcernById(l.linkedConcernId) : null;
            return `
              <tr>
                <td style="text-align:center;white-space:nowrap;">${esc(Utils.formatDateRefineTH(l.date))}</td>
                <td style="text-align:center;white-space:nowrap;">${esc(Utils.formatTimeTH(l.time))}</td>
                <td style="text-align:center;white-space:nowrap;">${esc(Utils.formatTimeTH(l.toTime))}</td>
                <td style="text-align:center;white-space:nowrap;font-weight:700;">${esc(Utils.formatDurationTH(l.totalMinutes))}</td>
                <td style="text-align:center;white-space:nowrap;">${esc(l.type)}</td>
                <td style="text-align:center;white-space:nowrap;">${esc(l.department)}</td>
                <td style="text-align:center;white-space:nowrap;">${esc(l.machineNumber || '')}</td>
                <td style="white-space:pre-line;">${esc(l.detail)}${linked ? ` [${esc(linked.code)}]` : ''}</td>
                <td style="text-align:center;white-space:nowrap;">${esc(l.recorder)}</td>
              </tr>`;
          }).join('')
        : '<tr><td colspan="9" style="text-align:center;color:#64748b;">ไม่มีรายการบันทึก</td></tr>';

      const html = `
        <style>@page { size: A4 landscape; margin: 10mm; }</style>
        <div class="print-doc">
          <div class="print-header" style="margin-bottom:10px;">
            <div>
              <h1 style="font-size:15pt;text-decoration:underline;">บันทึกประจำวันฤดูผลิต แผนกรีไฟน์</h1>
              <div style="font-size:10pt;color:#475569;">${esc(subtitle || `ทั้งหมด ${list.length} รายการ • เวลารวมทั้งหมด ${Utils.formatDurationHours(totalMins)}`)}</div>
            </div>
            <div style="text-align:right;font-size:9.5pt;">
              <span>พิมพ์เมื่อ: ${esc(Utils.formatDateTimeTH(Utils.nowISO()))}</span>
            </div>
          </div>

          <table class="print-table" style="font-size:9.5pt;">
            <thead>
              <tr style="background:#2f66a9;color:#fff;">
                <th style="background:#2f66a9;color:#fff;text-align:center;">วันที่<br/>DATE</th>
                <th style="background:#2f66a9;color:#fff;text-align:center;">เวลา<br/>Time</th>
                <th style="background:#2f66a9;color:#fff;text-align:center;">ถึงเวลา<br/>To Time</th>
                <th style="background:#2f66a9;color:#fff;text-align:center;">เวลารวม<br/>Total</th>
                <th style="background:#2f66a9;color:#fff;text-align:center;">ชนิด<br/>TYPE</th>
                <th style="background:#2f66a9;color:#fff;text-align:center;">แผนก<br/>Department</th>
                <th style="background:#2f66a9;color:#fff;text-align:center;">หมายเลขเครื่องจักร<br/>Machine Number</th>
                <th style="background:#2f66a9;color:#fff;text-align:center;">รายละเอียด /ปัญหา /การแก้ไข<br/>Detail</th>
                <th style="background:#2f66a9;color:#fff;text-align:center;">ผู้บันทึก</th>
              </tr>
            </thead>
            <tbody>${rowsHTML}</tbody>
          </table>

          <div class="print-signatures" style="margin-top:20px;">
            <div class="print-sign-box">
              <strong>หัวหน้ากะผู้ส่งมอบข้อมูล</strong>
              <div class="print-sign-line"></div>
              <div>(........................................................)</div>
            </div>
            <div class="print-sign-box">
              <strong>หัวหน้ากะผู้รับมอบ / ผู้อนุมัติ</strong>
              <div class="print-sign-line"></div>
              <div>(........................................................)</div>
            </div>
          </div>
        </div>
      `;

      const area = document.getElementById('print-area');
      area.innerHTML = html;
      window.print();
    },

    printConcernReport(item) {
      const { Utils } = window.ShiftApp;
      const esc = Utils.escapeHTML;
      const tInfo = Utils.typeInfo(item.type);
      const pInfo = Utils.priorityInfo(item.priority);
      const sInfo = Utils.concernStatusInfo(item.status);

      const photosHtml = (item.photoBefore || item.photoAfter)
        ? `
          <div class="print-section">
            <h3>รูปภาพประกอบ (Before / After)</h3>
            <table class="print-table">
              <tr>
                <th style="width:50%;text-align:center;">ก่อนปรับปรุง / ภาพปัญหา (Before)</th>
                <th style="width:50%;text-align:center;">หลังปรับปรุง (After)</th>
              </tr>
              <tr>
                <td style="text-align:center;">${item.photoBefore ? `<img src="${item.photoBefore}" style="max-width:100%;max-height:220px;" />` : 'ไม่มีรูปภาพ'}</td>
                <td style="text-align:center;">${item.photoAfter ? `<img src="${item.photoAfter}" style="max-width:100%;max-height:220px;" />` : 'ไม่มีรูปภาพ'}</td>
              </tr>
            </table>
          </div>`
        : '';

      const html = `
        <style>@page { size: A4 portrait; margin: 12mm; }</style>
        <div class="print-doc">
          <div class="print-header">
            <div>
              <h1>แบบฟอร์ม ${esc(tInfo.fullLabel)}</h1>
              <div>บันทึกปัญหาหน้างานและการปรับปรุงอย่างต่อเนื่อง — แผนกรีไฟน์</div>
            </div>
            <div style="text-align:right;">
              <strong>รหัสอ้างอิง: ${esc(item.code)}</strong><br/>
              <span>วันที่พิมพ์: ${esc(Utils.formatDateTimeTH(Utils.nowISO()))}</span>
            </div>
          </div>

          <div class="print-section">
            <h3>1. ข้อมูลทั่วไป</h3>
            <table class="print-table">
              <tr>
                <th style="width:20%;">ประเภท</th>
                <td style="width:30%;">${esc(tInfo.fullLabel)}</td>
                <th style="width:20%;">วันที่บันทึก</th>
                <td style="width:30%;">${esc(Utils.formatDateRefineTH(item.date))}</td>
              </tr>
              <tr>
                <th>แผนก (Department)</th>
                <td>${esc(item.department || '-')}</td>
                <th>หมายเลขเครื่องจักร</th>
                <td><strong>${esc(item.machineNumber || '-')}</strong></td>
              </tr>
              <tr>
                <th>ผู้แจ้ง / ผู้เสนอ</th>
                <td>${esc(item.reporter)}</td>
                <th>หมวดหมู่</th>
                <td>${esc(item.category)}</td>
              </tr>
              <tr>
                <th>อ้างอิงบันทึกกะ</th>
                <td>${esc(item.linkedLogCode || '-')}</td>
                <th>ความสำคัญ / สถานะ</th>
                <td><strong>${esc(pInfo.label)}</strong> / <strong>${esc(sInfo.label)}</strong></td>
              </tr>
            </table>
          </div>

          <div class="print-section">
            <h3>2. รายละเอียดปัญหาและแนวทางปรับปรุง</h3>
            <table class="print-table">
              <tr><th style="width:24%;">หัวข้อเรื่อง</th><td><strong>${esc(item.title)}</strong></td></tr>
              <tr><th>สภาพปัจจุบัน / ปัญหา (Before)</th><td style="white-space:pre-line;">${esc(item.problem)}</td></tr>
              <tr><th>การวิเคราะห์สาเหตุ (Root Cause)</th><td style="white-space:pre-line;">${esc(item.rootCause || '-')}</td></tr>
              <tr><th>ข้อเสนอแก้ไข / Kaizen (After)</th><td style="white-space:pre-line;">${esc(item.proposal)}</td></tr>
              <tr><th>ผลลัพธ์ที่คาดว่าจะได้รับ</th><td>${esc((item.benefits || []).join(', ') || '-')}</td></tr>
            </table>
          </div>

          ${photosHtml}

          <div class="print-section">
            <h3>3. แผนการติดตามและผลการดำเนินการ</h3>
            <table class="print-table">
              <tr>
                <th style="width:24%;">ผู้รับผิดชอบ (PIC)</th>
                <td style="width:26%;">${esc(item.owner || '-')}</td>
                <th style="width:24%;">กำหนดแล้วเสร็จ</th>
                <td style="width:26%;">${esc(item.dueDate ? Utils.formatDateTH(item.dueDate) : '-')}</td>
              </tr>
              <tr>
                <th>ผลการแก้ไข / ผลลัพธ์จริง</th>
                <td colspan="3" style="white-space:pre-line;">${esc(item.result || '-')}</td>
              </tr>
            </table>
          </div>

          <div class="print-signatures">
            <div class="print-sign-box">
              <strong>ผู้แจ้ง / ผู้เสนอ Kaizen</strong>
              <div class="print-sign-line"></div>
              <div>(${esc(item.reporter)})</div>
            </div>
            <div class="print-sign-box">
              <strong>ผู้รับผิดชอบ / ผู้อนุมัติปิดงาน</strong>
              <div class="print-sign-line"></div>
              <div>(${esc(item.owner || '........................................')})</div>
            </div>
          </div>
        </div>
      `;

      const area = document.getElementById('print-area');
      area.innerHTML = html;
      window.print();
    },

    printWorkOrderReport(wo) {
      const { Utils } = window.ShiftApp;
      const esc = Utils.escapeHTML;
      const uInfo = Utils.woUrgencyInfo(wo.urgency);
      const sInfo = Utils.woStatusInfo(wo.status);

      const html = `
        <style>@page { size: A4 portrait; margin: 12mm; }</style>
        <div class="print-doc">
          <div class="print-header">
            <div>
              <h1>ใบงานแจ้งซ่อมเครื่องจักร (Maintenance Work Order)</h1>
              <div>แผนกรีไฟน์ — ระบบบันทึกประจำวันฤดูผลิตและซ่อมบำรุง</div>
            </div>
            <div style="text-align:right;">
              <strong>เลขที่ใบแจ้งซ่อม: ${esc(wo.code)}</strong><br/>
              <span>พิมพ์เมื่อ: ${esc(Utils.formatDateTimeTH(Utils.nowISO()))}</span>
            </div>
          </div>

          <div class="print-section">
            <h3>1. ข้อมูลการแจ้งซ่อม</h3>
            <table class="print-table">
              <tr>
                <th style="width:20%;">วันที่ / เวลาที่แจ้ง</th>
                <td style="width:30%;">${esc(Utils.formatDateRefineTH(wo.date))} เวลา ${esc(Utils.formatTimeTH(wo.time))}</td>
                <th style="width:20%;">ระดับความเร่งด่วน</th>
                <td style="width:30%;"><strong>${esc(uInfo.label)}</strong></td>
              </tr>
              <tr>
                <th>แผนก / พื้นที่</th>
                <td>${esc(wo.department || '-')}</td>
                <th>หน่วยงานซ่อมบำรุง</th>
                <td><strong>${esc(wo.maintenanceTeam || '-')}</strong></td>
              </tr>
              <tr>
                <th>หมายเลขเครื่องจักร</th>
                <td><strong>${esc(wo.machineNumber || '-')}</strong></td>
                <th>ชื่อเครื่องจักร / อุปกรณ์</th>
                <td>${esc(wo.machineName || '-')}</td>
              </tr>
              <tr>
                <th>ผู้แจ้งซ่อม</th>
                <td>${esc(wo.requester || '-')}</td>
                <th>อ้างอิงบันทึกกะ</th>
                <td>${esc(wo.linkedLogCode || '-')}</td>
              </tr>
              <tr>
                <th>อาการเสีย / ความผิดปกติ</th>
                <td colspan="3" style="white-space:pre-line;">${esc(wo.symptom || '-')}</td>
              </tr>
            </table>
          </div>

          ${(() => {
            const imgs = Array.isArray(wo.photos) && wo.photos.length ? wo.photos : (wo.photo ? [wo.photo] : []);
            if (!imgs.length) return '';
            return `<div class="print-section"><h3>รูปภาพจุดที่ชำรุด / ก่อนซ่อม (Before Repair)</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">${imgs.map((src) => `<div style="text-align:center;"><img src="${src}" style="max-width:100%;max-height:200px;border:1px solid #cbd5e1;" /></div>`).join('')}</div></div>`;
          })()}

          <div class="print-section">
            <h3>2. การดำเนินการซ่อมและตรวจรับงาน</h3>
            <table class="print-table">
              <tr>
                <th style="width:22%;">สถานะใบงาน</th>
                <td style="width:28%;"><strong>${esc(sInfo.label)}</strong></td>
                <th style="width:22%;">ช่างผู้รับผิดชอบ</th>
                <td style="width:28%;">${esc(wo.technician || '-')}</td>
              </tr>
              <tr>
                <th>รายละเอียดการซ่อมแก้ไข</th>
                <td colspan="3" style="white-space:pre-line;">${esc(wo.actionTaken || '-')}</td>
              </tr>
              <tr>
                <th>อะไหล่ / วัสดุที่ใช้</th>
                <td colspan="3" style="white-space:pre-line;">${esc(wo.partsUsed || '-')}</td>
              </tr>
              <tr>
                <th>เวลาซ่อมแล้วเสร็จ</th>
                <td>${esc(wo.completedAt || '-')}</td>
                <th>ผู้ตรวจรับงาน (ฝ่ายผลิต)</th>
                <td>${esc(wo.inspector || '-')}</td>
              </tr>
            </table>
          </div>

          ${(() => {
            const afterImgs = Array.isArray(wo.afterPhotos) ? wo.afterPhotos.filter(Boolean) : [];
            if (!afterImgs.length) return '';
            return `<div class="print-section"><h3>รูปภาพหลังดำเนินการซ่อม / ตรวจรับงาน (After Repair)</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">${afterImgs.map((src) => `<div style="text-align:center;"><img src="${src}" style="max-width:100%;max-height:200px;border:1px solid #10b981;" /></div>`).join('')}</div></div>`;
          })()}

          ${(() => {
            const checked = Array.isArray(wo.handoverChecklist) ? wo.handoverChecklist.map(String) : [];
            const items = [
              ['1', '1. เก็บเครื่องมือช่าง น็อต สกรู และเศษโลหะครบถ้วน (ป้องกันสิ่งแปลกปลอมปนเปื้อน)'],
              ['2', '2. ทำความสะอาดคราบน้ำมัน จาระบี และเศษชิ้นงานบริเวณเครื่องจักรเรียบร้อย'],
              ['3', '3. ติดตั้งการ์ดนิรภัย ฝาครอบ และอุปกรณ์ป้องกันครบทุกจุด'],
              ['4', '4. ทดสอบเดินเครื่องปกติ ไม่มีเสียงดังผิดปกติหรือรอยรั่วซึม'],
              ['5', '5. พื้นที่รอบเครื่องสะอาดตามมาตรฐาน 5ส. / GMP พร้อมส่งมอบเดินไลน์ผลิต']
            ];
            return `
              <div class="print-section">
                <h3>3. การตรวจรับงาน &amp; Checklist ความสะอาดหลังซ่อม (GMP / 5S Handover) — ผ่าน ${checked.length}/5 ข้อ</h3>
                <table class="print-table">
                  ${items.map(([k, txt]) => `<tr><td style="width:12%;text-align:center;font-weight:700;">${checked.includes(k) ? '☑ ผ่าน' : '☐'}</td><td>${esc(txt)}</td></tr>`).join('')}
                  <tr><th>หมายเหตุการตรวจรับ</th><td>${esc(wo.handoverNote || '-')}</td></tr>
                </table>
              </div>`;
          })()}

          <div class="print-signatures" style="grid-template-columns:1fr 1fr 1fr;gap:16px;">
            <div class="print-sign-box">
              <strong>ผู้แจ้งซ่อม (ฝ่ายผลิต)</strong>
              <div class="print-sign-line"></div>
              <div>(${esc(wo.requester || '............................')})</div>
            </div>
            <div class="print-sign-box">
              <strong>ช่างผู้ดำเนินการซ่อม</strong>
              <div class="print-sign-line"></div>
              <div>(${esc(wo.technician || '............................')})</div>
            </div>
            <div class="print-sign-box">
              <strong>ผู้ตรวจรับงาน / ปิดใบงาน</strong>
              <div class="print-sign-line"></div>
              <div>(${esc(wo.inspector || '............................')})</div>
            </div>
          </div>
        </div>
      `;

      const area = document.getElementById('print-area');
      area.innerHTML = html;
      window.print();
    }
  };

  window.ShiftApp.Exporter = Exporter;
})();
