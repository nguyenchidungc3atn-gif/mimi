require('./smart.js'); const S = globalThis.MimiSmart;
globalThis.localStorage = {getItem(){return null}, setItem(){}};
const qs = ['thời tiết hôm nay thế nào','Mimi ơi, thời tiết ở Hà Nội ngày mai','nhiệt độ ở Sóc Trăng bao nhiêu độ','ngày mai có mưa không','giá vàng hôm nay','tỷ giá đô','tỷ giá yên nhật','100 đô bằng bao nhiêu tiền','tin tức mới nhất','Trái Đất là gì','Hồ Chí Minh là ai','cho tôi biết về định lý Pitago','Cù Lao Dung ở đâu','số nguyên tố là gì'];
(async () => { for (const q of qs) { try { const r = await S.match(q); console.log('Q: ' + q + '\nA: ' + (r ? r.show : '(none)') + '\n'); } catch (e) { console.log('Q: ' + q + '\nERR ' + e + '\n'); } } })();
