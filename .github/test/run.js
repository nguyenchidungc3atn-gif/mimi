globalThis.localStorage = {getItem(){return null}, setItem(){}};
require('./brain.js'); require('./smart.js'); const S = globalThis.MimiSmart;
const qs = ['tại sao bầu trời màu xanh','quang hợp','nước Mỹ có bao nhiêu bang','nhiệt độ sôi của nước là bao nhiêu','biện pháp tu từ là gì','đầu cơ đất là gì','con mèo tiếng Anh là gì','dịch quyển sách sang tiếng Nhật','ngữ pháp tiếng Anh là gì','Hà Nội ở đâu','thời tiết ở Sóc Trăng','giá vàng hôm nay','Bác Hồ sinh năm nào','số pi là gì','ai phát minh ra bóng đèn'];
(async () => { for (const q of qs) { try { const r = await S.match(q); console.log('Q: ' + q + '\n[' + (r && r.topic) + '] ' + (r ? r.show : '(brain)') + '\n'); } catch (e) { console.log('Q: ' + q + '\nERR ' + e + '\n'); } } })();
