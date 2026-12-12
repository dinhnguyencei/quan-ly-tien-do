// Gói các module Phòng thí nghiệm (v5.37 – GĐ4): tải động sau khi trang đã hiện, chỉ khi người dùng có vai trò PTN
// (người chỉ theo dõi tiến độ không phải tải ~170 KB mã PTN).
export { initStaff, renderStaff, staffClick, staffInput, staffChange, staffBindDrag, staffReset, staffWarnings, staffData, openStaff, staffEnsure, certStatus } from './staff.js';
export { initEquip, renderEquip, equipClick, equipInput, equipChange, equipWarnings, equipData, equipDeepLink, openEquip, equipShowTransfers, locName, equipEnsure, calStatus } from './equipment.js';
export { initSamples, renderSamples, samplesClick, samplesChange, samplesInput, sampledCodes, sampleDeepLink, openSample, samplesData, sampleWarnings, samplesEnsure } from './samples.js';
export { initPayments, renderPayments, paymentsClick, paymentsChange, paymentsInput, openPay, paymentsData } from './payments.js';
export { initPtnReport } from './ptnreport.js';
export { initPtnHome, renderPtnHome, ptnHomeClick, ptnRepCardHTML } from './ptnhome.js';
export { initTasks, renderTasks, tasksClick, tasksChange, tasksInput, openRedCount, collectTasks } from './tasks.js';
export { initCatalog, renderCatalog, catalogClick, catalogInput, catalogChange, catalogSummary } from './catalog.js';
