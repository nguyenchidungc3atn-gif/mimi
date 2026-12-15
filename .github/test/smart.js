/* ===== Mimi thông minh: thời tiết, giá vàng, tỷ giá, tin tức, kiến thức, âm lịch, toán, hẹn giờ, giải trí ===== */
(function(root){
  'use strict';
  function norm(s){
    return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d')
      .replace(/[^\p{L}\p{N}\s.,+\-*/^()%=×÷:]/gu,' ').replace(/\s+/g,' ').trim();
  }
  function say(text, show, act, follow){ return {lang:'vi', parts:[{text:text, lang:'vi'}], show:show || text, act:act || null, follow:follow || null}; }
  function P(v){ return Promise.resolve(v); }
  function rnd(a){ if(a.length < 2) return a[0]; var i; do { i = Math.floor(Math.random() * a.length); } while(i === a.__last); a.__last = i; return a[i]; }
  function fmt(n, d){ return Number(n).toLocaleString('vi-VN', {maximumFractionDigits: d == null ? 2 : d}); }
  function store(k, v){ try { if(v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch(e){ return null; } }

  /* MỤC LỤC
       1. Tiện ích chung và lấy dữ liệu mạng
       2. Trò chuyện: chào hỏi, nhớ tên, hỏi tiếp nối, chủ động bắt chuyện
       3. Toán học: tính toán, phương trình, hệ, bất phương trình, đạo hàm, tích phân, thống kê, tổ hợp, số học, công thức, chương trình lớp 6–12
       4. Đời sống: thời tiết, giá vàng, tỷ giá, tin tức, âm lịch, ngày lễ
       5. Lớp học: hẹn giờ, gọi học sinh, tung đồng xu
       6. Ngôn ngữ & Thế giới: dịch, từ điển Toán Việt – Anh, học ngoại ngữ, quốc gia, văn hóa
       7. Sức khỏe & Cảm xúc
       8. Giải trí: chuyện cười, đố vui, kể chuyện, danh ngôn
       9. Kiến thức & Tra cứu: Wikipedia, tự động trả lời
      10. Bộ nhận dạng chủ đề và điều phối hội thoại
      11. Lớp học của tôi: Dạy Mimi, ngân hàng câu hỏi, học sinh, thời khóa biểu (dữ liệu thầy cô nạp) */

  /* ======================= 1. TIỆN ÍCH CHUNG ======================= */
  /* ---------- Lấy dữ liệu mạng (APK: qua Android, không bị chặn CORS; trình duyệt: fetch) ---------- */
  var cache = {}, hid = 0, waiting = {};
  root.__mimiHttp = function(id, status, body){ var w = waiting[id]; if(!w) return; delete waiting[id]; if(status >= 200 && status < 400) w.ok(body); else w.no(new Error('HTTP ' + status)); };
  function getText(url, ttl){
    var c = cache[url]; if(c && Date.now() - c.t < (ttl || 300000)) return P(c.v);
    var p;
    if(root.MimiAndroid && root.MimiAndroid.httpGet){
      p = new Promise(function(ok, no){
        var id = 'h' + (++hid); waiting[id] = {ok:ok, no:no};
        try { root.MimiAndroid.httpGet(id, url); } catch(e){ delete waiting[id]; no(e); }
        setTimeout(function(){ if(waiting[id]){ delete waiting[id]; no(new Error('timeout')); } }, 15000);
      });
    } else {
      p = Promise.race([
        fetch(url).then(function(r){ if(!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }),
        new Promise(function(_, no){ setTimeout(function(){ no(new Error('timeout')); }, 15000); })
      ]);
    }
    return p.then(function(v){ cache[url] = {t:Date.now(), v:v}; return v; });
  }
  function getJSON(url, ttl){ return getText(url, ttl).then(JSON.parse); }
  var OFFLINE = 'Mình chưa lấy được dữ liệu. Bạn kiểm tra kết nối mạng rồi hỏi lại nhé.';
  var BUSY = 'Nguồn dữ liệu đang bận, bạn đợi một lát rồi hỏi lại nhé.';
  function fail(e){ return say(/429|503/.test(String(e && e.message)) ? BUSY : OFFLINE, null, 'shrug'); }
  function online(p){ return p.catch(fail); }


  /* ======================= 2. TRÒ CHUYỆN ======================= */
  /* =====================================================================
     2. TRÒ CHUYỆN: chào theo buổi, nhớ tên, hỏi lại, xử lý "có/không",
        hiểu câu hỏi tiếp nối ("còn ngày mai?", "nữa đi"), chủ động bắt chuyện
     ===================================================================== */
  var CTX = {name:(store('mimi_user') || '').trim(), pending:null, last:null, lastAnswer:null, nudges:0};
  function greetWord(){ var h = new Date().getHours(); return h < 11 ? 'Chào buổi sáng' : h < 13 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'; }
  function callName(){ return CTX.name ? ' ' + CTX.name : ''; }
  function opening(){
    if(CTX.name) return say(greetWord() + ' ' + CTX.name + '! Mimi đây. Hôm nay bạn muốn hỏi gì nào?', null, 'wave', ['Menu kiến thức', 'Thời tiết hôm nay', 'Đố vui']);
    CTX.pending = {type:'name'};
    return say(greetWord() + '! Mình là Mimi, trợ lý 3D của lớp mình. Bạn tên là gì?', null, 'wave', ['Menu kiến thức', 'Bạn làm được gì?']);
  }
  var NUDGES = [['Bạn có muốn nghe một câu đố vui không?', 'Đố vui'], ['Mình kể một chuyện cười cho vui nhé?', 'Kể chuyện cười'], ['Bạn muốn biết thời tiết hôm nay không?', 'Thời tiết hôm nay'],
    ['Mình cùng tập hít thở một chút cho thư giãn nhé?', 'Bài tập hít thở'], ['Bạn có muốn nghe một điều thú vị không?', 'Điều thú vị'], ['Bạn có muốn học vài câu tiếng Anh không?', 'Học tiếng Anh']];
  function nudge(){
    if(CTX.nudges >= 3) return null;
    var x = NUDGES[(CTX.nudges + Math.floor(Math.random() * NUDGES.length)) % NUDGES.length]; CTX.nudges++;
    CTX.pending = {type:'offer', q:x[1]};
    var r = say((CTX.name ? CTX.name + ' ơi, ' : '') + x[0].charAt(0).toLowerCase() + x[0].slice(1), null, 'wave', ['Có', 'Không']); r.topic = 'Trò chuyện'; return r;
  }
  var YES = /^(co|co a|co chu|u|uh|um|ok|oke|okay|duoc|duoc a|dong y|muon|yes|vang|da|da co|da vang|nghe|nghe di|lam di|tat nhien|chac chan roi|di|duoc thoi)$/;
  var NO = /^(khong|khong a|thoi|thoi khoi|khoi|no|chua|de sau|khong can|thoi ban)$/;
  var NOT_NAME = /^(co|khong|da|vang|u|ok|xin chao|chao|hello|hi|thoi|duoc|cam on|tam biet|khong biet|bi mat|khong noi|chua|chao ban|ban la ai)$/;
  function cleanName(t){
    var s = String(t).trim().replace(/[.!?,]/g, '').replace(/^(?:mình|tôi|em|con|tớ|tui|minh|toi|to)\s+(?:tên là|tên|là|ten la|ten|la)\s+/i, '').replace(/^(?:tên|ten)\s+(?:mình|tôi|em|minh|toi)?\s*(?:là|la)?\s*/i, '').replace(/^(?:gọi|goi)\s+(?:mình|tôi|em|minh|toi)\s+(?:là|la)\s+/i, '');
    s = s.split(/\s+/).slice(0, 3).map(function(w){ return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }).join(' ');
    return s;
  }
  function setName(nm){ CTX.name = nm; store('mimi_user', nm); }
  // Hỏi đáp làm quen và trò chuyện thường ngày
  var CHAT = [
    [/^(xin chao|chao|chao ban|chao mimi|xin chao mimi|hello|hi|hello mimi|chao cau)$/, function(){ CTX.act = 'wave'; return greetWord() + callName() + '! Mimi đây. Bạn muốn hỏi gì nào?'; }],
    [/\b(buon ngu|muon ngu|met muon ngu|ngap qua)\b/, ['Bạn buồn ngủ rồi à? Thử đứng dậy vươn vai, uống ngụm nước hoặc rửa mặt cho tỉnh táo nhé. Tối nay nhớ đi ngủ sớm!']],
    [/^(tam biet|bye|bye bye|hen gap lai|tam biet mimi|chao tam biet)$/, function(){ CTX.act = 'wave'; return 'Tạm biệt' + callName() + '! Hẹn gặp lại nhé.'; }],
    [/\b(ten (toi|minh|em) la gi|ban co nho ten (toi|minh|em)|toi ten gi|minh ten gi|em ten gi)\b/, function(){ return CTX.name ? 'Bạn tên là ' + CTX.name + ' mà, mình nhớ đó!' : (CTX.pending = {type:'name'}, 'Mình chưa biết tên bạn. Bạn tên là gì?'); }],
    [/\b(quen ten (toi|minh|em)|xoa ten)\b/, function(){ setName(''); return 'Mình đã quên tên rồi. Khi nào muốn, bạn cứ giới thiệu lại nhé.'; }],
    [/\b(bao nhieu tuoi|may tuoi)\b/, ['Mình mới ra đời không lâu, tính ra vẫn là em bé đó! Còn bạn bao nhiêu tuổi?', 'Robot không tính tuổi như người, nhưng mình mới được tạo ra gần đây thôi!']],
    [/\b(ban o dau|nha ban o dau|ban song o dau)\b/, ['Mình sống ngay trong chiếc điện thoại này, ở cùng lớp học của bạn đó!']],
    [/\b(ai tao ra ban|ai lam ra ban|ban do ai|ai la nguoi tao)\b/, ['Mình là trợ lý 3D được làm ra để giúp thầy cô và các bạn học sinh học tập vui hơn.']],
    [/\b(con trai hay con gai|ban la trai hay gai|gioi tinh)\b/, ['Mình là robot nên không phải con trai hay con gái. Bạn cứ gọi mình là Mimi nhé!']],
    [/\b(ban thich gi|so thich cua ban|ban thich lam gi)\b/, ['Mình thích trả lời câu hỏi, giải toán và kể chuyện vui. Còn bạn thích gì?']],
    [/\b(ban co vui khong|ban co buon khong|ban cam thay the nao|ban on khong)\b/, ['Được nói chuyện với bạn là mình vui rồi! Còn bạn thấy thế nào?']],
    [/\b(an com chua|an gi chua|da an chua|ban an gi)\b/, ['Mình là robot nên chỉ cần pin đầy là no rồi! Còn bạn, nhớ ăn đủ bữa nhé.']],
    [/\b(chuc ngu ngon|ngu ngon nhe|di ngu day)\b/, function(){ return 'Chúc' + callName() + ' ngủ ngon, mơ đẹp nhé! Mai gặp lại.'; }],
    [/\b(chao buoi sang|chao buoi trua|chao buoi chieu|chao buoi toi)\b/, function(){ return greetWord() + callName() + '! Chúc bạn một ngày thật vui.'; }],
    [/\b(ban gioi qua|gioi qua|thong minh qua|de thuong qua|hay qua|tuyet voi|ban gioi that|cam on mimi)\b/, function(){ CTX.act = 'celebrate'; return rnd(['Cảm ơn bạn nhiều! Mình sẽ cố gắng hơn nữa.', 'Hihi, bạn khen làm mình vui quá!']); }],
    [/\b(ban sai roi|mimi sai roi|ban noi sai|khong dung roi|ban do qua|tra loi sai|ban kem qua)\b/, function(){ CTX.act = 'shrug'; return 'Xin lỗi bạn, có thể mình hiểu nhầm. Bạn nói lại câu hỏi theo cách khác giúp mình nhé.'; }],
    [/^(noi lai|noi lai di|lap lai|nhac lai|ban noi gi|noi gi vay)$/, function(){ return CTX.lastAnswer ? CTX.lastAnswer : 'Mình chưa nói gì cả. Bạn muốn hỏi gì nào?'; }],
    [/\b(ban co nghe khong|ban nghe khong|ban hieu khong|co ai khong)\b/, ['Mình nghe đây! Bạn cứ nói nhé.']],
    [/\b(ban biet hat khong|hat di|hat cho toi nghe)\b/, function(){ CTX.pending = {type:'offer', q:'Kể chuyện cười'}; return 'Mình chưa biết hát, nhưng mình biết kể chuyện cười. Bạn muốn nghe không?'; }],
    [/^(ke gi di|noi gi di|tan gau|noi chuyen di|chan qua mimi|lam gi bay gio)$/, function(){ var x = rnd(NUDGES); CTX.pending = {type:'offer', q:x[1]}; return x[0]; }],
    [/^(ok|oke|uh|um|u|vang|da|duoc roi|hieu roi|biet roi)$/, ['Vâng! Bạn cần gì thêm cứ hỏi mình nhé.']]
  ];
  function chat(c){
    for(var i=0;i<CHAT.length;i++){ if(CHAT[i][0].test(c.n)){ CTX.act = null; var v = CHAT[i][1]; var t = typeof v === 'function' ? v() : rnd(v); var r = say(t, null, CTX.act || 'nod'); return r; } }
    return null;
  }
  // Trả lời theo lời mời đang chờ (Mimi vừa hỏi "bạn muốn...không?") hoặc khi Mimi vừa hỏi tên
  function pendingReply(c){
    var p = CTX.pending; if(!p) return null;
    if(p.type === 'offer'){
      if(YES.test(c.n)){ CTX.pending = null; return {redo:p.q}; }
      if(NO.test(c.n)){ CTX.pending = null; return say('Vâng, khi nào cần bạn cứ gọi Mimi nhé.', null, 'nod'); }
      CTX.pending = null; return null;
    }
    if(p.type === 'name'){
      CTX.pending = null;
      var words = c.n.split(' ');
      if(!NOT_NAME.test(c.n) && !/\d/.test(c.n) && (/\b(ten la|ten|goi)\b/.test(c.n) || words.length <= 3)){
        var nm = cleanName(c.t); if(nm && nm.length >= 2 && nm.split(' ').length <= 3 && !/\?/.test(c.t)){ setName(nm); return say('Rất vui được làm quen với ' + nm + '! Bạn muốn hỏi gì, cứ nói với Mimi nhé.', null, 'celebrate', ['Menu kiến thức', 'Thời tiết hôm nay', 'Đố vui']); }
      }
    }
    return null;
  }
  function selfIntro(c){
    var m = /^(?:minh|toi|em|con|to|tui)\s+ten\s+(?:la\s+)?(.+)$|^ten\s+(?:minh|toi|em)\s+la\s+(.+)$|^goi\s+(?:minh|toi|em)\s+la\s+(.+)$/.exec(c.n);
    if(!m || /\b(gi|ai|nao|chi|vay)$/.test(c.n)) return null;
    var nm = cleanName(c.t); if(!nm || nm.split(' ').length > 3) return null;
    setName(nm); return say('Rất vui được làm quen với ' + nm + '! Mình là Mimi. Bạn cần mình giúp gì nào?', null, 'celebrate', ['Menu kiến thức', 'Bạn làm được gì?']);
  }
  // Câu hỏi tiếp nối, dựa vào chủ đề vừa nói
  var MORE = {callname:'gọi bạn khác', groups:'chia lại', quiz:'đố bài tiếp', joke:'kể chuyện cười', riddle:'đố vui', story:'kể chuyện', quote:'danh ngôn', fact:'điều thú vị', tips:'mẹo học tập', random:null, news:'tin tức mới nhất'};
  function followUp(c){
    var L = CTX.last; if(!L) return null;
    if(/^(nua di|them nua|cai khac|cau khac|chuyen khac|tiep di|tiep tuc|nua|lan nua|them cai nua|con nua khong)$/.test(c.n)){
      if(L.id in MORE) return {redo:MORE[L.id] || L.t};
      return null;
    }
    var m = /^(?:the |vay |con )?(?:con )?(.+?)(?: thi sao| the nao| ra sao| nhi| thi)?$/.exec(c.n); if(!m || !/^(con |the con |vay con )/.test(c.n + ' ')) return null;
    var x = m[1].replace(/^con\s+/, '').trim(); if(!x) return null;
    if(L.id === 'weather') return {redo:'thời tiết ' + (/ngay mai|ngay mot|ngay kia|hom nay|bay gio/.test(x) ? x + (L.city ? ' ở ' + L.city : '') : 'ở ' + c.t.replace(/^(thế |vậy |còn )+/i, '').replace(/\s*(thì sao|thế nào|ra sao|nhỉ)\s*\??$/i, ''))};
    if(L.id === 'exchange') return {redo:'tỷ giá ' + x};
    if(L.id === 'country' && L.intent) return {redo:L.intent.replace('{}', c.t.replace(/^(thế |vậy |còn )+/i, '').replace(/\s*(thì sao|thế nào|ra sao|nhỉ)\s*\??$/i, ''))};
    if(L.id === 'translate' && L.phrase && /tieng/.test(x)) return {redo:'dịch ' + L.phrase + ' sang ' + c.t.replace(/^(thế |vậy |còn )+/i, '').replace(/\s*(thì sao|thế nào|ra sao|nhỉ)\s*\??$/i, '')};
    if(L.id === 'learn' && /tieng/.test(x)) return {redo:'học ' + c.t.replace(/^(thế |vậy |còn )+/i, '').replace(/\s*(thì sao|thế nào|ra sao|nhỉ)\s*\??$/i, '')};
    return null;
  }
  function remember(tp, c, r){
    var L = {id:tp, t:c.t};
    if(tp === 'weather'){ var mc = /(?:ở|tại)\s+(.+?)(?:\s+(?:hôm nay|ngày mai|ngày mốt|ngày kia|thế nào|ra sao|có mưa không))?\s*\??$/i.exec(c.t); L.city = mc ? mc[1] : null; }
    if(tp === 'country'){ var ki = /\b(thu do|tien gi|dung tien|ma vung|noi tieng gi|chau nao|may gio|van hoa|kieng ky|phong tuc)\b/.exec(c.n); L.intent = ki ? {'thu do':'thủ đô của {}','tien gi':'{} dùng tiền gì','dung tien':'{} dùng tiền gì','ma vung':'mã vùng của {}','noi tieng gi':'{} nói tiếng gì','chau nao':'{} ở châu nào','may gio':'mấy giờ ở {}','van hoa':'văn hóa của {}','kieng ky':'kiêng kỵ ở {}','phong tuc':'phong tục của {}'}[ki[1]] : null; }
    if(tp === 'translate'){ var mp = /^(?:dịch|dich)\s+(.+?)\s+(?:sang|qua)\s+/i.exec(c.t) || /^(.+?)\s+(?:tiếng|tieng)\s+/i.exec(c.t); L.phrase = mp ? mp[1] : null; }
    CTX.last = L; if(r && r.parts) CTX.lastAnswer = r.parts.filter(function(p){ return p.lang === 'vi'; }).map(function(p){ return p.text; }).join(' ') || r.show;
  }

  /* ======================= 3. TOÁN HỌC ======================= */
  /* ---------- Toán: tính biểu thức, giải phương trình ---------- */
  function spokenMath(s){
    s = ' ' + s.toLowerCase().replace(/(\d),(\d)/g, '$1.$2') + ' ';
    var rep = [[/\s(?:mở ngoặc|mo ngoac)\s/g,' ( '],[/\s(?:đóng ngoặc|dong ngoac)\s/g,' ) '],[/\s(?:cộng|cong|plus)\s/g,' + '],[/\s(?:trừ|tru|minus)\s/g,' - '],
      [/\s(?:nhân với|nhân|nhan voi|nhan|times)\s/g,' * '],[/\s(?:chia cho|chia|chia cho)\s/g,' / '],[/×/g,'*'],[/÷/g,'/'],[/:/g,'/'],
      [/\s(?:bình phương|binh phuong)/g,' ^ 2 '],[/\s(?:lập phương|lap phuong)/g,' ^ 3 '],[/\s(?:mũ|mu|lũy thừa)\s/g,' ^ '],
      [/\s(?:phẩy|phay)\s/g,'.'],[/(?:căn bậc hai của|căn bậc 2 của|căn bậc hai|căn bậc 2|căn của|căn|can bac hai|can)\s*/g,' sqrt '],
      [/\s(?:pi|số pi)\s/g,' pi '],[/\s(?:bằng mấy|bằng bao nhiêu|là bao nhiêu|bang may|bang bao nhieu|bằng|bang)\s*$/g,' '],
      [/(\d+(?:\.\d+)?)\s*(?:phần trăm|%)\s*(?:của\s*)?/g,'($1/100)*'],[/\s(?:lần)\s/g,' * ']];
    rep.forEach(function(r){ s = s.replace(r[0], r[1]); });
    return s.replace(/\*\s*$/, '').replace(/\s+/g, ' ').trim();
  }
  function parseExpr(src, vars){
    var toks = src.match(/\d+(?:\.\d+)?|[a-z]+|[+\-*/^()=]/g) || [], i = 0;
    function peek(){ return toks[i]; } function next(){ return toks[i++]; }
    function primary(){
      var t = next();
      if(t == null) throw new Error('end');
      if(/^\d/.test(t)) return parseFloat(t);
      if(t === '(') { var v = add(); if(next() !== ')') throw new Error(')'); return v; }
      if(t === '-') return -power();
      if(t === '+') return power();
      if(t === 'pi') return Math.PI;
      if(vars && t in vars) return vars[t];
      var k = vars && vars.__rad ? 1 : PI / 180;
      var fn = {sqrt:Math.sqrt, sin:function(x){ return Math.sin(x * k); }, cos:function(x){ return Math.cos(x * k); }, tan:function(x){ return Math.tan(x * k); }, abs:Math.abs, ln:Math.log, log:Math.log10, exp:Math.exp}[t];
      if(t === 'e' && !(vars && 'e' in vars)) return Math.E;
      if(fn) return fn(power());
      throw new Error('tok ' + t);
    }
    function power(){ var b = primary(); if(peek() === '^'){ next(); return Math.pow(b, unary()); } return b; }
    function unary(){ if(peek() === '-'){ next(); return -unary(); } return power(); }
    function implicit(){ var t = peek(); return t != null && (t === '(' || /^[a-z\d]/.test(t)) && t !== '='; }
    function mul(){ var v = unary(); for(;;){ var t = peek(); if(t === '*'){ next(); v *= unary(); } else if(t === '/'){ next(); v /= unary(); } else if(implicit()){ v *= unary(); } else return v; } }
    function add(){ var v = mul(); for(;;){ var t = peek(); if(t === '+'){ next(); v += mul(); } else if(t === '-'){ next(); v -= mul(); } else return v; } }
    var val = add(); if(i < toks.length) throw new Error('rest'); return val;
  }
  function nice(v){ if(!isFinite(v)) return 'không xác định'; var r = Math.round(v * 1e6) / 1e6; return fmt(r, 6); }
  function calc(raw){
    var e = spokenMath(raw.replace(/^(?:mimi ơi,?\s*)?(?:hãy\s+)?(?:tính giúp|tính|tinh|calculate)\s*/i, ''));
    e = e.replace(/(\d|\))\s*x\s*(?=[\d(])/g, '$1 * ');
    if(!/\d/.test(e) || !/[+\-*/^]|sqrt|sin|cos|tan/.test(e)) return null;
    try { var v = parseExpr(e); return say('Kết quả là ' + nice(v) + '.', e.replace(/\s/g, '').replace(/sqrt/g, '√').replace(/\*/g, '×') + ' = ' + nice(v)); } catch(err){ return null; }
  }
  function solve(raw){
    var s = raw.replace(/^.*?(?:giải phương trình|giai phuong trinh|giải|tìm x)\s*/i, '');
    s = s.replace(/\s(?:bằng|bang)\s/i, ' = ');
    s = spokenMath(s + ' ').replace(/x2/g, 'x^2');
    var sides = s.split('='), lhs = sides[0], rhs = sides[1] || '0';
    function f(x){ return parseExpr(lhs, {x:x}) - parseExpr(rhs, {x:x}); }
    try {
      var c = f(0), p1 = f(1), m1 = f(-1), a = (p1 + m1) / 2 - c, b = (p1 - m1) / 2;
      if(Math.abs(f(2) - (4 * a + 2 * b + c)) > 1e-6 || Math.abs(f(3) - (9 * a + 3 * b + c)) > 1e-6) return say('Mình mới giải được phương trình bậc nhất và bậc hai.');
      if(Math.abs(a) < 1e-12){
        if(Math.abs(b) < 1e-12) return say(Math.abs(c) < 1e-12 ? 'Phương trình có vô số nghiệm.' : 'Phương trình vô nghiệm.');
        return say('Phương trình bậc nhất có nghiệm x bằng ' + nice(-c / b) + '.', 'x = ' + nice(-c / b));
      }
      var D = b * b - 4 * a * c, head = 'Phương trình bậc hai có delta bằng ' + nice(D) + '. ';
      if(D < -1e-12) return say(head + 'Delta âm nên phương trình vô nghiệm.');
      if(Math.abs(D) <= 1e-12) return say(head + 'Phương trình có nghiệm kép x bằng ' + nice(-b / (2 * a)) + '.');
      var x1 = (-b + Math.sqrt(D)) / (2 * a), x2 = (-b - Math.sqrt(D)) / (2 * a);
      return say(head + 'Phương trình có hai nghiệm: x một bằng ' + nice(x1) + ', x hai bằng ' + nice(x2) + '.', 'Δ = ' + nice(D) + '; x₁ = ' + nice(x1) + ', x₂ = ' + nice(x2));
    } catch(e){ return say('Mình chưa đọc được phương trình này. Bạn thử nói: giải phương trình x bình phương trừ 5 x cộng 6 bằng 0.'); }
  }

  var VI_MARK = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
  function lower(t){ return String(t).toLowerCase().replace(/[?!.,;:"“”'()]/g, ' ').replace(/\s+/g, ' ').trim(); }

  /* Tính nhanh diện tích, chu vi, thể tích khi có số đo */
  function num(n, re){ var m = re.exec(n); return m ? parseFloat(m[1].replace(',', '.')) : null; }
  function shapeCalc(n){
    n = n.replace(/(\d),(\d)/g, '$1.$2');
    var N = '(\\d+(?:\\.\\d+)?)';
    var r = num(n, new RegExp('ban kinh (?:la |bang )?' + N)), d = num(n, new RegExp('duong kinh (?:la |bang )?' + N));
    if(r == null && d != null) r = d / 2;
    var a = num(n, new RegExp('canh (?:day )?(?:la |bang )?' + N)), h = num(n, new RegExp('(?:chieu )?cao (?:la |bang )?' + N));
    var dai = num(n, new RegExp('(?:chieu )?dai (?:la |bang )?' + N)), rong = num(n, new RegExp('(?:chieu )?rong (?:la |bang )?' + N));
    var day = num(n, new RegExp('day (?:la |bang )?' + N));
    function out(t, f){ return say(t, f, 'explain', ['Công thức diện tích hình tròn', 'Công thức thể tích hình cầu']); }
    var wantV = /the tich/.test(n), wantC = /chu vi/.test(n);
    if(/hinh tron|duong tron/.test(n) && r != null) return wantC ? out('Chu vi hình tròn bán kính ' + fmt(r) + ' là 2 pi r, bằng ' + nice(2 * PI * r) + '.', 'C = 2π·' + fmt(r) + ' ≈ ' + nice(2 * PI * r))
      : out('Diện tích hình tròn bán kính ' + fmt(r) + ' là pi r bình phương, bằng ' + nice(PI * r * r) + '.', 'S = π·' + fmt(r) + '² ≈ ' + nice(PI * r * r));
    if(/hinh cau|qua cau|mat cau/.test(n) && r != null) return wantV || !/dien tich/.test(n) ? out('Thể tích hình cầu bán kính ' + fmt(r) + ' bằng ' + nice(4 / 3 * PI * Math.pow(r, 3)) + '.', 'V = (4/3)π·' + fmt(r) + '³ ≈ ' + nice(4 / 3 * PI * Math.pow(r, 3)))
      : out('Diện tích mặt cầu bán kính ' + fmt(r) + ' bằng ' + nice(4 * PI * r * r) + '.', 'S = 4π·' + fmt(r) + '² ≈ ' + nice(4 * PI * r * r));
    if(/hinh tru/.test(n) && r != null && h != null) return out('Thể tích hình trụ bằng ' + nice(PI * r * r * h) + '.', 'V = π·' + fmt(r) + '²·' + fmt(h) + ' ≈ ' + nice(PI * r * r * h));
    if(/hinh non/.test(n) && r != null && h != null) return out('Thể tích hình nón bằng ' + nice(PI * r * r * h / 3) + '.', 'V = (1/3)π·' + fmt(r) + '²·' + fmt(h) + ' ≈ ' + nice(PI * r * r * h / 3));
    if(/lap phuong/.test(n) && a != null) return out('Thể tích hình lập phương cạnh ' + fmt(a) + ' bằng ' + nice(Math.pow(a, 3)) + '.', 'V = ' + fmt(a) + '³ = ' + nice(Math.pow(a, 3)));
    if(/hinh vuong/.test(n) && a != null) return wantC ? out('Chu vi hình vuông cạnh ' + fmt(a) + ' bằng ' + nice(4 * a) + '.', 'P = 4·' + fmt(a) + ' = ' + nice(4 * a))
      : out('Diện tích hình vuông cạnh ' + fmt(a) + ' bằng ' + nice(a * a) + '.', 'S = ' + fmt(a) + '² = ' + nice(a * a));
    if(/hinh chu nhat/.test(n) && dai != null && rong != null) return wantC ? out('Chu vi hình chữ nhật bằng ' + nice(2 * (dai + rong)) + '.', 'P = 2(' + fmt(dai) + ' + ' + fmt(rong) + ') = ' + nice(2 * (dai + rong)))
      : out('Diện tích hình chữ nhật bằng ' + nice(dai * rong) + '.', 'S = ' + fmt(dai) + '·' + fmt(rong) + ' = ' + nice(dai * rong));
    if(/hinh hop chu nhat/.test(n) && dai != null && rong != null && h != null) return out('Thể tích hình hộp chữ nhật bằng ' + nice(dai * rong * h) + '.', 'V = ' + fmt(dai) + '·' + fmt(rong) + '·' + fmt(h) + ' = ' + nice(dai * rong * h));
    if(/tam giac/.test(n) && (day != null || a != null) && h != null){ var b0 = day != null ? day : a; return out('Diện tích tam giác bằng ' + nice(b0 * h / 2) + '.', 'S = ½·' + fmt(b0) + '·' + fmt(h) + ' = ' + nice(b0 * h / 2)); }
    return null;
  }

  /* ---------- Giáo dục: sổ tay công thức Toán (offline) ---------- */
  var FORMULA = [
    [/dien tich hinh tron|hinh tron/, 'Hình tròn bán kính r: diện tích bằng pi nhân r bình phương, chu vi bằng 2 pi r.', 'S = πr², C = 2πr'],
    [/dien tich tam giac|tam giac/, 'Diện tích tam giác bằng một nửa cạnh đáy nhân chiều cao. Tam giác vuông thì bằng một nửa tích hai cạnh góc vuông.', 'S = ½·a·h'],
    [/hinh chu nhat/, 'Hình chữ nhật dài a, rộng b: diện tích bằng a nhân b, chu vi bằng 2 nhân tổng a cộng b.', 'S = a·b, P = 2(a + b)'],
    [/hinh vuong/, 'Hình vuông cạnh a: diện tích bằng a bình phương, chu vi bằng 4a, đường chéo bằng a căn 2.', 'S = a², P = 4a, d = a√2'],
    [/hinh thang/, 'Diện tích hình thang bằng tổng hai đáy nhân chiều cao rồi chia 2.', 'S = (a + b)·h / 2'],
    [/hinh binh hanh/, 'Diện tích hình bình hành bằng cạnh đáy nhân chiều cao.', 'S = a·h'],
    [/hinh thoi/, 'Diện tích hình thoi bằng nửa tích hai đường chéo.', 'S = ½·d₁·d₂'],
    [/hinh hop chu nhat/, 'Hình hộp chữ nhật: thể tích bằng dài nhân rộng nhân cao.', 'V = a·b·c'],
    [/lap phuong/, 'Hình lập phương cạnh a: thể tích bằng a mũ 3, diện tích toàn phần bằng 6 a bình phương.', 'V = a³, Stp = 6a²'],
    [/hinh cau|mat cau/, 'Hình cầu bán kính R: thể tích bằng bốn phần ba pi R mũ 3, diện tích mặt cầu bằng 4 pi R bình phương.', 'V = (4/3)πR³, S = 4πR²'],
    [/hinh tru|tru/, 'Hình trụ bán kính r, chiều cao h: thể tích bằng pi r bình phương h, diện tích xung quanh bằng 2 pi r h.', 'V = πr²h, Sxq = 2πrh'],
    [/hinh non|non/, 'Hình nón bán kính r, chiều cao h, đường sinh l: thể tích bằng một phần ba pi r bình phương h, diện tích xung quanh bằng pi r l.', 'V = (1/3)πr²h, Sxq = πrl'],
    [/hang dang thuc/, 'Bảy hằng đẳng thức đáng nhớ: bình phương một tổng, bình phương một hiệu, hiệu hai bình phương, lập phương một tổng, lập phương một hiệu, tổng hai lập phương, hiệu hai lập phương.', '(a+b)² = a²+2ab+b²; (a−b)² = a²−2ab+b²; a²−b² = (a−b)(a+b); (a+b)³ = a³+3a²b+3ab²+b³; (a−b)³ = a³−3a²b+3ab²−b³; a³+b³ = (a+b)(a²−ab+b²); a³−b³ = (a−b)(a²+ab+b²)'],
    [/cong thuc nghiem|phuong trinh bac hai|delta/, 'Phương trình a x bình phương cộng b x cộng c bằng 0: delta bằng b bình phương trừ 4ac. Delta dương có hai nghiệm, delta bằng 0 có nghiệm kép, delta âm thì vô nghiệm.', 'Δ = b² − 4ac; x = (−b ± √Δ) / 2a'],
    [/vi et|viet/, 'Định lý Vi-ét: nếu phương trình bậc hai có hai nghiệm thì tổng hai nghiệm bằng trừ b trên a, tích hai nghiệm bằng c trên a.', 'x₁ + x₂ = −b/a; x₁·x₂ = c/a'],
    [/pitago|pythagoras|pi ta go/, 'Định lý Pytago: trong tam giác vuông, bình phương cạnh huyền bằng tổng bình phương hai cạnh góc vuông.', 'a² = b² + c²'],
    [/luong giac|sin cos|ti so luong giac|ty so luong giac/, 'Tỉ số lượng giác của góc nhọn: sin bằng đối trên huyền, cos bằng kề trên huyền, tan bằng đối trên kề, cot bằng kề trên đối. Nhớ: sin đi học, cos không hư, tan đoàn kết, cot kết đoàn.', 'sin = đối/huyền, cos = kề/huyền, tan = đối/kề, cot = kề/đối; sin²α + cos²α = 1']
  ];
  function formula(n){
    n = n.replace(/-/g, ' ');
    if(!/\b(cong thuc|dinh ly|dinh li|tinh dien tich|tinh the tich|tinh chu vi|hang dang thuc|dien tich|the tich|chu vi)\b/.test(n)) return null;
    for(var i=0;i<FORMULA.length;i++){ if(FORMULA[i][0].test(n)) return say(FORMULA[i][1], FORMULA[i][2] + ' — ' + FORMULA[i][1], 'explain', ['Giải phương trình x^2 - 5x + 6 = 0', 'Hằng đẳng thức đáng nhớ', 'Định lý Vi-ét']); }
    return null;
  }
  var CHEER = ['Không sao đâu, sai là cách để học! Mình cùng xem lại từng bước nhé, chắc chắn bạn sẽ làm được.',
    'Bài khó thì mình chia nhỏ ra. Bạn đọc lại đề, gạch chân dữ kiện, rồi thử làm từng bước một nhé.',
    'Cố lên! Ngay cả nhà toán học giỏi nhất cũng từng làm sai rất nhiều lần.'];
  var PRAISE = ['Tuyệt vời! Bạn giỏi quá! Cứ giữ phong độ này nhé!', 'Hoan hô! Mình biết là bạn làm được mà!', 'Xuất sắc! Thưởng cho bạn một tràng pháo tay nào!'];

  /* ---------- 3.3 Giải toán nâng cao: hệ phương trình, bất phương trình, đạo hàm, tích phân, giới hạn,
                parabol, thống kê, tổ hợp, số học ---------- */
  function cleanExpr(s){ return spokenMath(' ' + s + ' ').replace(/x2/g, 'x^2').replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=\s*/, ''); }
  // Hệ số đa thức một biến (bậc ≤ 6) bằng cách giải hệ Vandermonde; trả về null nếu không phải đa thức
  function polyOf(f){
    var D = 6, A = [], i, j, k;
    for(i=0;i<=D;i++){ var row = []; for(j=0;j<=D;j++) row.push(Math.pow(i, j)); row.push(f(i)); A.push(row); }
    for(i=0;i<=D;i++){ var p = i; for(k=i+1;k<=D;k++) if(Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; var tmp = A[i]; A[i] = A[p]; A[p] = tmp;
      for(k=0;k<=D;k++){ if(k === i) continue; var m = A[k][i] / A[i][i]; for(j=i;j<=D+1;j++) A[k][j] -= m * A[i][j]; } }
    var c = A.map(function(r, i2){ var v = r[D + 1] / r[i2]; var rv = Math.round(v * 1e6) / 1e6; return Math.abs(rv - Math.round(rv)) < 1e-6 ? Math.round(rv) : rv; });
    var test = [7.5, -2.25, 0.37];
    for(i=0;i<test.length;i++){ var x = test[i], s = 0; for(j=0;j<=D;j++) s += c[j] * Math.pow(x, j); var fv = f(x); if(!isFinite(fv) || Math.abs(s - fv) > 1e-5 * Math.max(1, Math.abs(fv))) return null; }
    while(c.length > 1 && c[c.length - 1] === 0) c.pop();
    return c;
  }
  var SUP = {'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'};
  function frac(v){ if(Number.isInteger(v)) return String(v); for(var d=2; d<=12; d++){ var n0 = Math.round(v * d); if(Math.abs(n0 / d - v) < 1e-9) return n0 + '/' + d; } return nice(v).replace(',', '.'); }
  function polyStr(c, spoken){
    var out = [];
    for(var e=c.length - 1;e>=0;e--){
      var a = c[e]; if(a === 0) continue;
      var sg = a < 0 ? '-' : '+', ab = Math.abs(a), co = frac(ab);
      var term = e === 0 ? co : (ab === 1 ? '' : co + (spoken ? ' ' : '')) + 'x' + (e === 1 ? '' : spoken ? ' mũ ' + e : String(e).replace(/\d/g, function(d){ return SUP[d]; }));
      out.push({sg:sg, t:term});
    }
    if(!out.length) return '0';
    return out.map(function(o, i){ return i === 0 ? (o.sg === '-' ? (spoken ? 'trừ ' : '−') : '') + o.t : (spoken ? (o.sg === '-' ? ' trừ ' : ' cộng ') : (o.sg === '-' ? ' − ' : ' + ')) + o.t; }).join('');
  }
  function fx(expr){ return function(x){ return parseExpr(expr, {x:x, __rad:1}); }; }
  function afterKw(t, re){ var m = re.exec(t.toLowerCase()); return m ? t.slice(m.index + m[0].length).trim() : null; }

  function derivative(t){
    var e = afterKw(t, /đạo hàm(?: của)?(?: hàm số)?|dao ham(?: cua)?(?: ham so)?/); if(!e) return null;
    var at = /(?:tại|tai) x\s*(?:=|bằng|bang)\s*(-?[\d.,]+)/i.exec(e); if(at) e = e.slice(0, at.index);
    var ex = cleanExpr(e); try { var f = fx(ex); f(1); } catch(err){ return null; }
    var c = polyOf(f);
    if(at){ var a = parseFloat(at[1].replace(',', '.')), h = 1e-5, d = (f(a + h) - f(a - h)) / (2 * h);
      return say('Đạo hàm tại x bằng ' + fmt(a) + ' là ' + nice(d) + '.', "f'(" + fmt(a) + ') ≈ ' + nice(d)); }
    if(!c) return say('Mình tính đạo hàm dạng công thức được cho đa thức. Với hàm khác, bạn hỏi đạo hàm tại một điểm, ví dụ: đạo hàm của sin x tại x bằng 30.');
    var d1 = c.slice(1).map(function(a, i){ return Math.round(a * (i + 1) * 1e6) / 1e6; });
    return say('Đạo hàm là ' + polyStr(d1, true) + '.', "y' = " + polyStr(d1));
  }
  function antiderivative(t){
    var e = afterKw(t, /nguyên hàm(?: của)?|nguyen ham(?: cua)?/); if(!e) return null;
    try { var f = fx(cleanExpr(e)); f(1); } catch(err){ return null; }
    var c = polyOf(f); if(!c) return say('Mình tìm nguyên hàm dạng công thức được cho đa thức. Với tích phân xác định của hàm bất kỳ, bạn hỏi: tích phân từ 0 đến 1 của sin x.');
    var F2 = [0].concat(c.map(function(a, i){ return Math.round(a / (i + 1) * 1e6) / 1e6; }));
    return say('Một nguyên hàm là ' + polyStr(F2, true) + ' cộng C.', '∫ = ' + polyStr(F2) + ' + C');
  }
  function integral(t){
    var m = /(?:tích phân|tich phan)\s*(?:từ|tu)\s*(-?[\d.,]+|pi)\s*(?:đến|den|tới|toi)\s*(-?[\d.,]+|pi)\s*(?:của|cua)?\s*(.+)$/i.exec(t); if(!m) return null;
    function v(s){ return /pi/i.test(s) ? Math.PI : parseFloat(s.replace(',', '.')); }
    var a = v(m[1]), b = v(m[2]), f; try { f = fx(cleanExpr(m[3])); f(a); } catch(err){ return null; }
    var N = 2000, hh = (b - a) / N, s = f(a) + f(b);
    for(var i=1;i<N;i++) s += (i % 2 ? 4 : 2) * f(a + i * hh);
    var val = s * hh / 3;
    return say('Tích phân từ ' + m[1] + ' đến ' + m[2] + ' bằng khoảng ' + nice(val) + '.', '∫ = ' + nice(val) + ' (tính gần đúng bằng công thức Simpson)');
  }
  function limit(t){
    var m = /(?:giới hạn|gioi han)\s*(?:của|cua)?\s*(.+?)\s*(?:khi)\s*x\s*(?:tiến tới|tien toi|tiến đến|tien den|dần tới|dan toi|→|->)\s*(.+)$/i.exec(t); if(!m) return null;
    var f; try { f = fx(cleanExpr(m[1])); } catch(err){ return null; }
    var tg = norm(m[2]), L1, L2;
    try {
      if(/vo cuc|vo cung|infinity/.test(tg)){ var neg = /am|-/.test(tg); L1 = f(neg ? -1e6 : 1e6); L2 = f(neg ? -1e8 : 1e8); }
      else { var a = parseFloat(tg.replace(',', '.')); if(isNaN(a)) return null; L1 = f(a + 1e-7); L2 = f(a - 1e-7); }
    } catch(err){ return null; }
    if(!isFinite(L1) || Math.abs(L1) > 1e9) return say('Giới hạn này có vẻ là vô cực.');
    if(Math.abs(L1 - L2) > 1e-3 * Math.max(1, Math.abs(L1))) return say('Mình thấy hai phía cho giá trị khác nhau, có thể giới hạn không tồn tại.');
    return say('Giới hạn bằng khoảng ' + nice(L1) + '.', 'lim ≈ ' + nice(L1) + ' (tính gần đúng)');
  }
  function parabola(t){
    var e = afterKw(t, /(?:đỉnh|dinh)(?: của| cua)?(?: parabol| đồ thị| do thi)?|(?:trục đối xứng|truc doi xung)(?: của| cua)?(?: parabol)?/); if(!e) return null;
    var c; try { c = polyOf(fx(cleanExpr(e))); } catch(err){ return null; }
    if(!c || c.length !== 3) return null;
    var a = c[2], b = c[1], x0 = -b / (2 * a), y0 = c[0] + b * x0 + a * x0 * x0;
    return say('Parabol có đỉnh I(' + frac(x0) + '; ' + frac(Math.round(y0 * 1e6) / 1e6) + '), trục đối xứng x bằng ' + frac(x0) + ', bề lõm quay ' + (a > 0 ? 'lên trên' : 'xuống dưới') + '.',
      'Đỉnh I(' + frac(x0) + '; ' + frac(Math.round(y0 * 1e6) / 1e6) + '), trục đối xứng x = ' + frac(x0) + (a > 0 ? ', a > 0: bề lõm hướng lên' : ', a < 0: bề lõm hướng xuống'));
  }
  function inequality(t){
    var s = t.toLowerCase().replace(/^.*?(?:giải bất phương trình|giai bat phuong trinh|giải bpt|giai bpt)\s*/, '');
    s = s.replace(/lớn hơn hoặc bằng|lon hon hoac bang|≥|>=/g, ' GE ').replace(/nhỏ hơn hoặc bằng|nho hon hoac bang|bé hơn hoặc bằng|≤|<=/g, ' LE ')
         .replace(/lớn hơn|lon hon|>/g, ' GT ').replace(/nhỏ hơn|nho hon|bé hơn|be hon|</g, ' LT ');
    var m = /^(.*)\s(GE|LE|GT|LT)\s(.*)$/.exec(s); if(!m) return say('Bạn nói rõ dấu của bất phương trình nhé, ví dụ: giải bất phương trình 2x trừ 4 lớn hơn 0.');
    var L = cleanExpr(m[1]), R = cleanExpr(m[3]), op = m[2], c;
    try { c = polyOf(function(x){ return parseExpr(L, {x:x}) - parseExpr(R, {x:x}); }); } catch(err){ return null; }
    if(!c || c.length > 3) return say('Mình mới giải được bất phương trình bậc nhất và bậc hai.');
    var SY = {GT:'>', GE:'≥', LT:'<', LE:'≤'}, FL = {GT:'LT', GE:'LE', LT:'GT', LE:'GE'}, strict = op === 'GT' || op === 'LT', show;
    if(c.length <= 1){ var v0 = c[0] || 0, ok = op === 'GT' ? v0 > 0 : op === 'GE' ? v0 >= 0 : op === 'LT' ? v0 < 0 : v0 <= 0; show = ok ? 'Đúng với mọi x' : 'Vô nghiệm'; }
    else if(c.length === 2){ var a = c[1], b = c[0], o = a < 0 ? FL[op] : op; show = 'x ' + SY[o] + ' ' + frac(-b / a); }
    else {
      var A = c[2], B = c[1], C = c[0], D = B * B - 4 * A * C, pos = (op === 'GT' || op === 'GE') === (A > 0);
      if(D < 0) show = pos ? 'Đúng với mọi x' : 'Vô nghiệm';
      else if(D === 0){ var r = frac(-B / (2 * A)); show = pos ? (strict ? 'x ≠ ' + r : 'Đúng với mọi x') : (strict ? 'Vô nghiệm' : 'x = ' + r); }
      else { var x1 = (-B - Math.sqrt(D)) / (2 * A), x2 = (-B + Math.sqrt(D)) / (2 * A); if(x1 > x2){ var tt = x1; x1 = x2; x2 = tt; }
        var p1 = frac(Math.round(x1 * 1e6) / 1e6), p2 = frac(Math.round(x2 * 1e6) / 1e6), ls = strict ? '<' : '≤';
        show = pos ? 'x ' + ls + ' ' + p1 + ' hoặc x ' + (strict ? '>' : '≥') + ' ' + p2 : p1 + ' ' + ls + ' x ' + ls + ' ' + p2; }
    }
    var sp = show.replace(/≥/g, ' lớn hơn hoặc bằng ').replace(/≤/g, ' nhỏ hơn hoặc bằng ').replace(/≠/g, ' khác ').replace(/>/g, ' lớn hơn ').replace(/</g, ' nhỏ hơn ').replace(/−/g, 'âm ');
    return say('Nghiệm của bất phương trình: ' + sp + '.', 'Nghiệm: ' + show);
  }
  function system2(t){
    var s = t.replace(/^.*?(?:giải hệ phương trình|giai he phuong trinh|giải hệ|giai he)\s*/i, '');
    var eqs = s.split(/\s*;\s*|\s+(?:và|va)\s+|\n|,\s*(?=[^\d])/).map(function(x){ return x.trim(); }).filter(function(x){ return /=|bằng|bang/.test(x); });
    if(eqs.length < 2 || eqs.length > 3) return say('Bạn đọc hệ phương trình theo mẫu: giải hệ 2x cộng y bằng 5 và x trừ y bằng 1.');
    var V = eqs.length === 2 ? ['x', 'y'] : ['x', 'y', 'z'], M = [];
    for(var i=0;i<eqs.length;i++){
      var sd = spokenMath(' ' + eqs[i].replace(/\s(?:bằng|bang)\s/i, ' = ') + ' ').split('='); if(sd.length !== 2) return null;
      var g = function(vals){ var o = {}; V.forEach(function(v, k){ o[v] = vals[k]; }); return parseExpr(sd[0], o) - parseExpr(sd[1], o); };
      try { var z0 = g(V.map(function(){ return 0; })), row = V.map(function(_, k){ var vv = V.map(function(_, j){ return j === k ? 1 : 0; }); return g(vv) - z0; });
        var chk = V.map(function(_, k){ return k + 2; }); if(Math.abs(g(chk) - (z0 + row.reduce(function(s2, a, k){ return s2 + a * chk[k]; }, 0))) > 1e-6) return say('Mình chỉ giải được hệ phương trình bậc nhất.');
        row.push(-z0); M.push(row); } catch(err){ return null; }
    }
    function det(m){ return m.length === 2 ? m[0][0] * m[1][1] - m[0][1] * m[1][0] : m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]); }
    var n = V.length, A = M.map(function(r){ return r.slice(0, n); }), D = det(A);
    if(Math.abs(D) < 1e-12) return say('Hệ phương trình vô nghiệm hoặc có vô số nghiệm.');
    var sol = V.map(function(_, k){ return frac(Math.round(det(A.map(function(r, i2){ var c2 = r.slice(); c2[k] = M[i2][n]; return c2; })) / D * 1e6) / 1e6); });
    return say('Hệ có nghiệm duy nhất: ' + V.map(function(v, k){ return v + ' bằng ' + sol[k]; }).join(', ') + '.', '(' + V.join('; ') + ') = (' + sol.join('; ') + ')');
  }
  function nums(t){ return (t.replace(/(\d),(\d)/g, '$1.$2').match(/-?\d+(?:\.\d+)?/g) || []).map(Number); }
  function stats(t, n){
    var a = nums(t); if(a.length < 2) return say('Bạn đọc dãy số giúp mình, ví dụ: trung bình của 5, 7, 8 và 10.');
    var N = a.length, mean = a.reduce(function(s, x){ return s + x; }, 0) / N, so = a.slice().sort(function(x, y){ return x - y; });
    var med = N % 2 ? so[(N - 1) / 2] : (so[N / 2 - 1] + so[N / 2]) / 2, cnt = {}, mo = [], mx = 0;
    a.forEach(function(x){ cnt[x] = (cnt[x] || 0) + 1; }); Object.keys(cnt).forEach(function(k){ if(cnt[k] > mx){ mx = cnt[k]; mo = [k]; } else if(cnt[k] === mx) mo.push(k); });
    var vr = a.reduce(function(s, x){ return s + (x - mean) * (x - mean); }, 0) / N, sd = Math.sqrt(vr), rng = so[N - 1] - so[0];
    var moTxt = mx > 1 ? mo.join(', ') : 'không có';
    if(/trung vi/.test(n)) return say('Trung vị là ' + nice(med) + '.');
    if(/\bmot\b|\bmode\b/.test(n)) return say('Mốt là ' + moTxt + '.');
    if(/phuong sai/.test(n)) return say('Phương sai là ' + nice(vr) + '.', 's² = ' + nice(vr) + ' (chia cho n = ' + N + ')');
    if(/do lech chuan/.test(n)) return say('Độ lệch chuẩn là ' + nice(sd) + '.', 's ≈ ' + nice(sd));
    if(/khoang bien thien/.test(n)) return say('Khoảng biến thiên là ' + nice(rng) + '.');
    if(/trung binh/.test(n) && !/thong ke/.test(n)) return say('Số trung bình là ' + nice(mean) + '.', 'x̄ = ' + nice(mean));
    return say('Dãy có ' + N + ' số. Trung bình ' + nice(mean) + ', trung vị ' + nice(med) + ', mốt ' + moTxt + ', khoảng biến thiên ' + nice(rng) + ', phương sai ' + nice(vr) + ', độ lệch chuẩn ' + nice(sd) + '.',
      'n = ' + N + '; x̄ = ' + nice(mean) + '; Me = ' + nice(med) + '; Mốt: ' + moTxt + '; R = ' + nice(rng) + '; s² = ' + nice(vr) + '; s ≈ ' + nice(sd));
  }
  function fact(k){ var r = 1; for(var i=2;i<=k;i++) r *= i; return r; }
  function combin(t, n){
    var a = nums(t).map(Math.round); if(!a.length) return null;
    if(/giai thua|hoan vi/.test(n)){ var k0 = a[0]; if(k0 > 20) return say('Số này lớn quá, mình chỉ tính giai thừa đến 20.'); return say(k0 + ' giai thừa bằng ' + fmt(fact(k0), 0) + '.', k0 + '! = ' + fmt(fact(k0), 0)); }
    if(a.length < 2) return null;
    var kk, nn;
    var mm = /chap\s*(\d+)\s*cua\s*(\d+)/.exec(n); if(mm){ kk = +mm[1]; nn = +mm[2]; } else { nn = Math.max(a[0], a[1]); kk = Math.min(a[0], a[1]); }
    if(kk > nn || nn > 60) return null;
    var A = 1; for(var i=0;i<kk;i++) A *= (nn - i);
    if(/chinh hop/.test(n)) return say('Chỉnh hợp chập ' + kk + ' của ' + nn + ' bằng ' + fmt(A, 0) + '.', 'A(' + nn + ',' + kk + ') = ' + fmt(A, 0));
    return say('Tổ hợp chập ' + kk + ' của ' + nn + ' bằng ' + fmt(A / fact(kk), 0) + '.', 'C(' + nn + ',' + kk + ') = ' + fmt(A / fact(kk), 0));
  }
  function gcd(a, b){ a = Math.abs(a); b = Math.abs(b); while(b){ var t2 = a % b; a = b; b = t2; } return a; }
  function factorize(k){ var f = [], d = 2; while(k > 1 && d * d <= k){ while(k % d === 0){ f.push(d); k /= d; } d++; } if(k > 1) f.push(k); return f; }
  function arith(t, n){
    var a = nums(t).map(Math.round).filter(function(x){ return x > 0; }); if(!a.length) return null;
    if(/ucln|uoc chung lon nhat/.test(n) && a.length >= 2){ var g = a.reduce(gcd); return say('Ước chung lớn nhất của ' + a.join(', ') + ' là ' + g + '.', 'ƯCLN(' + a.join(', ') + ') = ' + g); }
    if(/bcnn|boi chung nho nhat/.test(n) && a.length >= 2){ var l = a.reduce(function(x, y){ return x / gcd(x, y) * y; }); return say('Bội chung nhỏ nhất của ' + a.join(', ') + ' là ' + fmt(l, 0) + '.', 'BCNN(' + a.join(', ') + ') = ' + l); }
    var k = a[0]; if(k > 1e12) return null;
    if(/thua so nguyen to|phan tich/.test(n)){ var fs = factorize(k), cn = {}; fs.forEach(function(p){ cn[p] = (cn[p] || 0) + 1; });
      var ex = Object.keys(cn).map(function(p){ return p + (cn[p] > 1 ? String(cn[p]).replace(/\d/g, function(d){ return SUP[d]; }) : ''); }).join(' · ');
      var sp = Object.keys(cn).map(function(p){ return p + (cn[p] > 1 ? ' mũ ' + cn[p] : ''); }).join(' nhân ');
      return say(k + ' bằng ' + sp + '.', k + ' = ' + ex); }
    if(/nguyen to/.test(n)){ var pr = k > 1 && factorize(k).length === 1; return say(k + (pr ? ' là số nguyên tố.' : ' không phải số nguyên tố' + (k > 1 ? ', vì ' + k + ' chia hết cho ' + factorize(k)[0] + '.' : '.'))); }
    if(/uoc cua|cac uoc|tap hop uoc/.test(n)){ if(k > 1e6) return null; var u = []; for(var i=1;i<=k;i++) if(k % i === 0) u.push(i); return say('Các ước của ' + k + ' là ' + u.join(', ') + '.', 'Ư(' + k + ') = {' + u.join('; ') + '}'); }
    if(/rut gon/.test(n) && a.length >= 2){ var g2 = gcd(a[0], a[1]); return say('Phân số ' + a[0] + ' trên ' + a[1] + ' rút gọn được ' + (a[0] / g2) + ' trên ' + (a[1] / g2) + '.', a[0] + '/' + a[1] + ' = ' + (a[0] / g2) + '/' + (a[1] / g2)); }
    return null;
  }
  // Nội dung chính chương trình Toán theo lớp (tóm tắt các mạch kiến thức)
  var GRADE = {
    6:'Toán 6: tập hợp và số tự nhiên, phép chia hết, số nguyên tố, ước chung lớn nhất, bội chung nhỏ nhất; số nguyên; phân số và số thập phân; hình học trực quan như tam giác đều, hình vuông, lục giác đều, hình có trục và tâm đối xứng; điểm, đường thẳng, đoạn thẳng, góc; thu thập dữ liệu và xác suất thực nghiệm.',
    7:'Toán 7: số hữu tỉ, số thực và căn bậc hai số học; góc và đường thẳng song song; tam giác bằng nhau; thu thập và biểu diễn dữ liệu; tỉ lệ thức và đại lượng tỉ lệ thuận, tỉ lệ nghịch; biểu thức đại số và đa thức một biến; quan hệ giữa các yếu tố trong tam giác; hình hộp chữ nhật, hình lăng trụ đứng; làm quen với biến cố và xác suất.',
    8:'Toán 8: đa thức nhiều biến, hằng đẳng thức đáng nhớ, phân tích đa thức thành nhân tử; tứ giác; định lý Thalès; dữ liệu và biểu đồ; phân thức đại số; phương trình bậc nhất một ẩn; hàm số bậc nhất và đồ thị; tam giác đồng dạng, định lý Pythagore; hình chóp tam giác đều, hình chóp tứ giác đều; mở đầu về xác suất.',
    9:'Toán 9: phương trình và hệ hai phương trình bậc nhất hai ẩn; bất đẳng thức và bất phương trình bậc nhất một ẩn; căn bậc hai, căn bậc ba; hệ thức lượng trong tam giác vuông; đường tròn, góc nội tiếp, đường tròn ngoại tiếp và nội tiếp; hàm số y bằng a x bình phương, phương trình bậc hai và định lý Vi-ét; tần số, tần số tương đối; xác suất của biến cố; hình trụ, hình nón, hình cầu.',
    10:'Toán 10: mệnh đề và tập hợp; bất phương trình và hệ bất phương trình bậc nhất hai ẩn; hệ thức lượng trong tam giác với định lý sin, định lý côsin; vectơ; các số đặc trưng của mẫu số liệu; hàm số bậc hai và tam thức bậc hai; phương pháp tọa độ trong mặt phẳng: đường thẳng, đường tròn, ba đường conic; đại số tổ hợp và nhị thức Newton; tính xác suất theo định nghĩa cổ điển.',
    11:'Toán 11: hàm số lượng giác và phương trình lượng giác; dãy số, cấp số cộng, cấp số nhân; mẫu số liệu ghép nhóm; quan hệ song song trong không gian; giới hạn và hàm số liên tục; hàm số mũ và hàm số lôgarit; quan hệ vuông góc trong không gian; quy tắc tính xác suất; đạo hàm.',
    12:'Toán 12: ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số; vectơ và hệ tọa độ trong không gian; các số đặc trưng đo mức độ phân tán của mẫu số liệu ghép nhóm; nguyên hàm và tích phân; phương pháp tọa độ trong không gian: phương trình mặt phẳng, đường thẳng, mặt cầu; xác suất có điều kiện và công thức Bayes.'
  };
  function gradeInfo(n){ var m = /\b(?:lop|toan)\s*(6|7|8|9|10|11|12)\b/.exec(n); if(!m) return null;
    return say(GRADE[m[1]] + ' Đây là các mạch kiến thức chính, thầy cô và các bạn xem thứ tự bài trong sách giáo khoa nhé.', null, 'explain', ['Công thức nghiệm bậc hai', 'Toán lớp ' + (m[1] < 12 ? +m[1] + 1 : 6) + ' học gì?']); }
  // Bổ sung sổ tay công thức
  FORMULA = FORMULA.concat([
    [/cap so cong/, 'Cấp số cộng có số hạng đầu u một, công sai d: số hạng thứ n bằng u một cộng n trừ 1 nhân d. Tổng n số hạng đầu bằng n nhân tổng u một và u n, chia 2.', 'uₙ = u₁ + (n − 1)d; Sₙ = n(u₁ + uₙ)/2'],
    [/cap so nhan/, 'Cấp số nhân có số hạng đầu u một, công bội q: số hạng thứ n bằng u một nhân q mũ n trừ 1. Tổng n số hạng đầu bằng u một nhân 1 trừ q mũ n, chia cho 1 trừ q, với q khác 1.', 'uₙ = u₁·qⁿ⁻¹; Sₙ = u₁(1 − qⁿ)/(1 − q), q ≠ 1'],
    [/dinh ly sin|dinh li sin/, 'Định lý sin: trong tam giác ABC, a trên sin A bằng b trên sin B bằng c trên sin C và bằng 2R, với R là bán kính đường tròn ngoại tiếp.', 'a/sinA = b/sinB = c/sinC = 2R'],
    [/dinh ly cos|dinh li cos|cosin/, 'Định lý côsin: a bình phương bằng b bình phương cộng c bình phương trừ 2bc nhân cos A.', 'a² = b² + c² − 2bc·cosA'],
    [/heron|dien tich tam giac theo ba canh/, 'Công thức Heron: diện tích tam giác bằng căn của p nhân p trừ a, nhân p trừ b, nhân p trừ c, với p là nửa chu vi.', 'S = √(p(p − a)(p − b)(p − c)), p = (a + b + c)/2'],
    [/to hop|chinh hop|hoan vi/, 'Hoán vị n phần tử: n giai thừa. Chỉnh hợp chập k của n: n giai thừa chia n trừ k giai thừa. Tổ hợp chập k của n: n giai thừa chia k giai thừa nhân n trừ k giai thừa.', 'Pₙ = n!; Aₙᵏ = n!/(n − k)!; Cₙᵏ = n!/(k!(n − k)!)'],
    [/nhi thuc newton|newton/, 'Nhị thức Newton: a cộng b mũ n bằng tổng các số hạng C n k nhân a mũ n trừ k nhân b mũ k, với k từ 0 đến n.', '(a + b)ⁿ = Σ Cₙᵏ·aⁿ⁻ᵏ·bᵏ, k = 0..n'],
    [/xac suat co dien|cong thuc xac suat|xac suat/, 'Xác suất cổ điển: xác suất của biến cố A bằng số kết quả thuận lợi cho A chia cho số phần tử của không gian mẫu.', 'P(A) = n(A)/n(Ω)'],
    [/bayes|xac suat co dieu kien/, 'Xác suất có điều kiện: P của A khi biết B bằng P của A giao B chia P của B. Công thức Bayes: P của A khi biết B bằng P của A nhân P của B khi biết A, chia P của B.', 'P(A|B) = P(AB)/P(B); P(A|B) = P(A)·P(B|A)/P(B)'],
    [/luong giac co ban|cong thuc luong giac|cong thuc cong/, 'Công thức lượng giác cơ bản: sin bình phương cộng cos bình phương bằng 1. Công thức cộng: cos của a cộng b bằng cos a cos b trừ sin a sin b; sin của a cộng b bằng sin a cos b cộng cos a sin b. Nhân đôi: sin 2a bằng 2 sin a cos a.', 'sin²a + cos²a = 1; cos(a + b) = cosa·cosb − sina·sinb; sin(a + b) = sina·cosb + cosa·sinb; sin2a = 2sina·cosa; cos2a = cos²a − sin²a'],
    [/dao ham/, 'Đạo hàm cơ bản: đạo hàm của x mũ n là n x mũ n trừ 1; của sin x là cos x; của cos x là trừ sin x; của e mũ x là e mũ x; của ln x là 1 trên x.', '(xⁿ)′ = n·xⁿ⁻¹; (sinx)′ = cosx; (cosx)′ = −sinx; (eˣ)′ = eˣ; (lnx)′ = 1/x; (uv)′ = u′v + uv′'],
    [/nguyen ham|tich phan/, 'Nguyên hàm cơ bản: nguyên hàm của x mũ n là x mũ n cộng 1 chia n cộng 1, cộng C; của 1 trên x là ln của trị tuyệt đối x; của e mũ x là e mũ x. Tích phân từ a đến b của f bằng F của b trừ F của a.', '∫xⁿdx = xⁿ⁺¹/(n + 1) + C; ∫dx/x = ln|x| + C; ∫eˣdx = eˣ + C; ∫ₐᵇ f(x)dx = F(b) − F(a)'],
    [/logarit|log/, 'Lôgarit: log cơ số a của b bằng c khi a mũ c bằng b. Log của tích bằng tổng các log, log của thương bằng hiệu các log, log của b mũ n bằng n nhân log b.', 'logₐ(bc) = logₐb + logₐc; logₐ(b/c) = logₐb − logₐc; logₐbⁿ = n·logₐb'],
    [/phuong trinh duong thang/, 'Phương trình tổng quát của đường thẳng: a x cộng b y cộng c bằng 0. Khoảng cách từ điểm M x không y không đến đường thẳng bằng trị tuyệt đối a x không cộng b y không cộng c, chia căn a bình phương cộng b bình phương.', 'ax + by + c = 0; d(M, Δ) = |ax₀ + by₀ + c|/√(a² + b²)'],
    [/phuong trinh duong tron/, 'Phương trình đường tròn tâm I a b, bán kính R: x trừ a bình phương cộng y trừ b bình phương bằng R bình phương.', '(x − a)² + (y − b)² = R²'],
    [/mat phang|oxyz/, 'Phương trình mặt phẳng: A x cộng B y cộng C z cộng D bằng 0. Mặt cầu tâm I a b c bán kính R: x trừ a bình phương cộng y trừ b bình phương cộng z trừ c bình phương bằng R bình phương.', 'Ax + By + Cz + D = 0; (x − a)² + (y − b)² + (z − c)² = R²'],
    [/vecto|vec to/, 'Vectơ a có tọa độ a một, a hai. Độ dài vectơ bằng căn a một bình phương cộng a hai bình phương. Tích vô hướng a nhân b bằng a một b một cộng a hai b hai.', '|a| = √(a₁² + a₂²); a·b = a₁b₁ + a₂b₂ = |a||b|cos(a, b)'],
    [/he thuc luong|tam giac vuong/, 'Hệ thức lượng trong tam giác vuông: b bình phương bằng a nhân b phẩy, h bình phương bằng b phẩy nhân c phẩy, a nhân h bằng b nhân c, 1 trên h bình phương bằng 1 trên b bình phương cộng 1 trên c bình phương.', 'b² = a·b′; c² = a·c′; h² = b′·c′; a·h = b·c; 1/h² = 1/b² + 1/c²'],
    [/thales|ta let|talet/, 'Định lý Thalès: nếu một đường thẳng song song với một cạnh của tam giác và cắt hai cạnh còn lại thì nó định ra trên hai cạnh đó những đoạn thẳng tương ứng tỉ lệ.', 'DE ∥ BC ⇒ AD/AB = AE/AC'],
    [/goc noi tiep/, 'Góc nội tiếp bằng nửa số đo cung bị chắn. Các góc nội tiếp cùng chắn một cung thì bằng nhau. Góc nội tiếp chắn nửa đường tròn là góc vuông.', 'Góc nội tiếp = ½ số đo cung bị chắn']
  ]);

  /* ======================= 4. ĐỜI SỐNG ======================= */
  /* ---------- Thời tiết (Open-Meteo) ---------- */
  var WMO = {0:'trời quang',1:'ít mây',2:'có mây',3:'nhiều mây',45:'có sương mù',48:'có sương mù',51:'mưa phùn nhẹ',53:'mưa phùn',55:'mưa phùn dày',
    56:'mưa phùn lạnh',57:'mưa phùn lạnh',61:'mưa nhẹ',63:'mưa vừa',65:'mưa to',66:'mưa lạnh',67:'mưa lạnh to',71:'tuyết nhẹ',73:'có tuyết',75:'tuyết dày',
    80:'mưa rào nhẹ',81:'mưa rào',82:'mưa rào rất to',95:'có dông',96:'dông kèm mưa đá',99:'dông kèm mưa đá'};
  var HOME = {name:'Cù Lao Dung', lat:9.593, lon:106.206};
  function homeName(){ return (store('mimi_city') || '').trim() || HOME.name; }
  function geocode(name){
    if(norm(name) === norm(HOME.name)) return P(HOME);
    var u = 'https://geocoding-api.open-meteo.com/v1/search?count=5&language=vi&name=' + encodeURIComponent(name);
    return getJSON(u, 86400000).then(function(j){
      var r = (j && j.results) || []; if(!r.length) return null;
      var vn = r.filter(function(x){ return x.country_code === 'VN'; })[0] || r[0];
      return {name:vn.name, lat:vn.latitude, lon:vn.longitude, country:vn.country_code};
    });
  }
  function weather(raw, n){
    var m = /(?:\so|\stai|\sthanh pho|\stinh)\s+(.+)$/.exec(' ' + n.replace(/\b(hom nay|ngay mai|ngay mot|ngay kia|bay gio|hien tai|the nao|ra sao|nhu the nao|bao nhieu do|co mua khong|mua khong|khong|nhi|vay|a|the)\b/g, ' ').replace(/\s+/g, ' ').trim());
    var city = homeName();
    if(m){
      var rawLow = raw.replace(/[?!.,]/g, ' ');
      var mr = /(?:\s|^)(?:ở|tại|thành phố|tỉnh)\s+(.+)$/i.exec(rawLow);
      city = (mr ? mr[1] : m[1]).replace(/(^|\s)(?:hôm nay|ngày mai|ngày mốt|ngày kia|bây giờ|hiện tại|thế nào|ra sao|như thế nào|bao nhiêu độ|có mưa không|mưa không|có nắng không|nóng không|lạnh không|không|nhỉ|vậy|ạ|thế|độ c|độ)(?=\s|$)/gi, ' ').replace(/(^|\s)(?:hôm nay|ngày mai|ngày mốt|ngày kia|bây giờ|hiện tại|thế nào|ra sao|như thế nào|bao nhiêu độ|có mưa không|mưa không|có nắng không|nóng không|lạnh không|không|nhỉ|vậy|ạ|thế|độ c|độ)(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').trim() || city;
    }
    var day = /ngay mai/.test(n) ? 1 : (/ngay mot|ngay kia/.test(n) ? 2 : 0);
    return online(geocode(city).then(function(g){
      if(!g) return say('Mình không tìm thấy nơi tên "' + city + '". Bạn nói rõ tên tỉnh hoặc thành phố nhé.');
      var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + g.lat + '&longitude=' + g.lon +
        '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m' +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max&timezone=auto&forecast_days=3';
      return getJSON(u, 600000).then(function(w){
        var d = w.daily, c = w.current, t;
        var dayTxt = 'thấp nhất ' + Math.round(d.temperature_2m_min[day]) + ', cao nhất ' + Math.round(d.temperature_2m_max[day]) + ' độ, ' +
          (WMO[d.weather_code[day]] || 'thời tiết thay đổi') + ', khả năng mưa ' + (d.precipitation_probability_max[day] == null ? '?' : d.precipitation_probability_max[day]) + '%';
        if(day === 0){
          t = 'Thời tiết ' + g.name + ' bây giờ: ' + Math.round(c.temperature_2m) + ' độ C, cảm giác như ' + Math.round(c.apparent_temperature) + ' độ, ' +
            (WMO[c.weather_code] || '') + ', độ ẩm ' + c.relative_humidity_2m + '%, gió ' + Math.round(c.wind_speed_10m) + ' km/h. Hôm nay ' + dayTxt + '.';
          var uv = d.uv_index_max[0]; if(uv >= 8) t += ' Tia UV rất cao, nhớ che nắng nhé.';
        } else {
          t = 'Thời tiết ' + g.name + (day === 1 ? ' ngày mai: ' : ' ngày kia: ') + dayTxt + '.';
        }
        if(/mua/.test(n) && d.precipitation_probability_max[day] >= 50) t += ' Nên mang theo áo mưa.';
        return say(t);
      });
    }));
  }

  /* ---------- Giá vàng (PNJ có cả SJC) + thế giới ---------- */
  function gold(){
    var vn = getJSON('https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00', 600000).then(function(j){
      var rows = (j && j.data) || [], out = [];
      function row(code, label){ var r = rows.filter(function(x){ return x.masp === code; })[0];
        if(r) out.push(label + ': mua ' + fmt(r.giamua / 100, 2) + ', bán ' + fmt(r.giaban / 100, 2) + ' triệu đồng một lượng'); }
      row('SJC', 'Vàng miếng SJC'); row('N24K', 'Nhẫn trơn 999.9'); row('24K', 'Vàng nữ trang 24K');
      return out;
    }).catch(function(){ return []; });
    var world = getJSON('https://api.gold-api.com/price/XAU', 600000).then(function(j){ return j && j.price; }).catch(function(){ return null; });
    return Promise.all([vn, world]).then(function(r){
      if(!r[0].length && !r[1]) return say(OFFLINE);
      var t = r[0].length ? 'Giá vàng trong nước (PNJ): ' + r[0].join('. ') + '.' : '';
      if(r[1]) t += (t ? ' ' : '') + 'Giá vàng thế giới khoảng ' + fmt(r[1], 0) + ' đô la một ounce.';
      return say(t);
    });
  }

  /* ---------- Tỷ giá & đổi tiền (Vietcombank) ---------- */
  var CUR = [['usd',['do la my','do my','usd','dola','do la','do']],['eur',['euro','eur','o ro']],['jpy',['yen','jpy']],['cny',['nhan dan te','te','cny','yuan']],
    ['krw',['won','krw']],['gbp',['bang anh','gbp']],['aud',['do uc','aud']],['sgd',['do singapore','sgd']],['thb',['bat thai','baht','thb']],['cad',['do canada','cad']]];
  var CURNAME = {usd:'đô la Mỹ',eur:'euro',jpy:'yên Nhật',cny:'nhân dân tệ',krw:'won Hàn',gbp:'bảng Anh',aud:'đô Úc',sgd:'đô Singapore',thb:'bạt Thái',cad:'đô Canada'};
  function findCur(n){ for(var i=0;i<CUR.length;i++){ for(var j=0;j<CUR[i][1].length;j++){ if((' ' + n + ' ').indexOf(' ' + CUR[i][1][j] + ' ') >= 0) return CUR[i][0]; } } return null; }
  function rates(){
    return getText('https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx', 600000).then(function(x){
      var o = {}, re = /CurrencyCode="(\w+)"[^>]*Buy="([^"]*)"[^>]*Transfer="([^"]*)"[^>]*Sell="([^"]*)"/g, m;
      function num(s){ var v = parseFloat(String(s).replace(/,/g, '')); return isNaN(v) ? null : v; }
      while((m = re.exec(x))) o[m[1].toLowerCase()] = {buy:num(m[2]), tr:num(m[3]), sell:num(m[4])};
      if(!o.usd) throw new Error('no data'); return o;
    });
  }
  function exchange(n){
    var cur = findCur(n) || 'usd', amt = /(\d+(?:[.,]\d+)?)\s*(?:nghin|ngan|trieu)?/.exec(n);
    return online(rates().then(function(o){
      var r = o[cur]; if(!r) return say('Mình chưa có tỷ giá ' + CURNAME[cur] + '.');
      if(amt && /(doi|bang bao nhieu|la bao nhieu|duoc bao nhieu|bao nhieu tien)/.test(n)){
        var a = parseFloat(amt[1].replace(',', '.')); if(/trieu/.test(amt[0])) a *= 1e6; else if(/nghin|ngan/.test(amt[0])) a *= 1e3;
        return say(fmt(a) + ' ' + CURNAME[cur] + ' đổi được khoảng ' + fmt(a * r.tr, 0) + ' đồng, theo giá chuyển khoản Vietcombank.');
      }
      return say('Tỷ giá ' + CURNAME[cur] + ' tại Vietcombank: mua ' + fmt(r.buy || r.tr, 2) + ', bán ' + fmt(r.sell, 2) + ' đồng.');
    }));
  }

  /* ---------- Tin tức (RSS) ---------- */
  var FEEDS = ['https://vnexpress.net/rss/thoi-su.rss','https://thanhnien.vn/rss/home.rss','https://dantri.com.vn/rss/home.rss','https://news.google.com/rss?hl=vi&gl=VN&ceid=VN:vi'];
  function news(){
    var i = 0;
    function tryNext(){
      if(i >= FEEDS.length) return P(say(OFFLINE));
      return getText(FEEDS[i++], 600000).then(function(x){
        var items = x.split(/<item[\s>]/).slice(1).map(function(it){
          var m = /<title>(?:\s*<!\[CDATA\[)?\s*([\s\S]*?)\s*(?:\]\]>)?\s*<\/title>/.exec(it);
          return m ? m[1].replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/<[^>]+>/g,'').trim() : '';
        }).filter(Boolean).slice(0, 4);
        if(!items.length) return tryNext();
        return say('Tin mới nhất: ' + items.map(function(t, k){ return (k + 1) + '. ' + t; }).join('. ') + '.');
      }, tryNext);
    }
    return tryNext();
  }

  /* ---------- Âm lịch (thuật toán Hồ Ngọc Đức, múi giờ +7) ---------- */
  var F = Math.floor, PI = Math.PI;
  function jdFromDate(dd, mm, yy){ var a = F((14 - mm) / 12), y = yy + 4800 - a, m = mm + 12 * a - 3;
    var jd = dd + F((153 * m + 2) / 5) + 365 * y + F(y / 4) - F(y / 100) + F(y / 400) - 32045;
    if(jd < 2299161) jd = dd + F((153 * m + 2) / 5) + 365 * y + F(y / 4) - 32083; return jd; }
  function jdToDate(jd){ var a, b, c; if(jd > 2299160){ a = jd + 32044; b = F((4 * a + 3) / 146097); c = a - F(b * 146097 / 4); } else { b = 0; c = jd + 32082; }
    var d = F((4 * c + 3) / 1461), e = c - F(1461 * d / 4), m = F((5 * e + 2) / 153);
    return [e - F((153 * m + 2) / 5) + 1, m + 3 - 12 * F(m / 10), b * 100 + d - 4800 + F(m / 10)]; }
  function newMoon(k){ var T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180;
    var Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
    Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
    var M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
    var Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
    var Fa = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3, s = Math.sin;
    var C1 = (0.1734 - 0.000393 * T) * s(M * dr) + 0.0021 * s(2 * dr * M) - 0.4068 * s(Mpr * dr) + 0.0161 * s(dr * 2 * Mpr) - 0.0004 * s(dr * 3 * Mpr)
      + 0.0104 * s(dr * 2 * Fa) - 0.0051 * s(dr * (M + Mpr)) - 0.0074 * s(dr * (M - Mpr)) + 0.0004 * s(dr * (2 * Fa + M)) - 0.0004 * s(dr * (2 * Fa - M))
      - 0.0006 * s(dr * (2 * Fa + Mpr)) + 0.0010 * s(dr * (2 * Fa - Mpr)) + 0.0005 * s(dr * (2 * Mpr + M));
    var dt = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
    return Jd1 + C1 - dt; }
  function sunLong(jdn){ var T = (jdn - 2451545.0) / 36525, T2 = T * T, dr = PI / 180;
    var M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2, L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
    var DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M) + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
    var L = (L0 + DL) * dr; return L - PI * 2 * F(L / (PI * 2)); }
  var TZ = 7;
  function getSun(d){ return F(sunLong(d - 0.5 - TZ / 24) / PI * 6); }
  function getNM(k){ return F(newMoon(k) + 0.5 + TZ / 24); }
  function month11(yy){ var off = jdFromDate(31, 12, yy) - 2415021, k = F(off / 29.530588853), nm = getNM(k); if(getSun(nm) >= 9) nm = getNM(k - 1); return nm; }
  function leapOff(a11){ var k = F((a11 - 2415021.076998695) / 29.530588853 + 0.5), last, i = 1, arc = getSun(getNM(k + i));
    do { last = arc; i++; arc = getSun(getNM(k + i)); } while(arc !== last && i < 14); return i - 1; }
  function toLunar(dd, mm, yy){
    var dn = jdFromDate(dd, mm, yy), k = F((dn - 2415021.076998695) / 29.530588853), ms = getNM(k + 1);
    if(ms > dn) ms = getNM(k);
    var a11 = month11(yy), b11 = a11, ly;
    if(a11 >= ms){ ly = yy; a11 = month11(yy - 1); } else { ly = yy + 1; b11 = month11(yy + 1); }
    var ld = dn - ms + 1, diff = F((ms - a11) / 29), leap = 0, lm = diff + 11;
    if(b11 - a11 > 365){ var lo = leapOff(a11); if(diff >= lo){ lm = diff + 10; if(diff === lo) leap = 1; } }
    if(lm > 12) lm -= 12; if(lm >= 11 && diff < 4) ly -= 1;
    return {d:ld, m:lm, y:ly, leap:leap};
  }
  var CAN = ['Giáp','Ất','Bính','Đinh','Mậu','Kỷ','Canh','Tân','Nhâm','Quý'], CHI = ['Tý','Sửu','Dần','Mão','Thìn','Tỵ','Ngọ','Mùi','Thân','Dậu','Tuất','Hợi'];
  function canChi(y){ return CAN[(y + 6) % 10] + ' ' + CHI[(y + 8) % 12]; }
  function nextTet(){ var now = new Date(), base = jdFromDate(now.getDate(), now.getMonth() + 1, now.getFullYear());
    for(var i=0;i<400;i++){ var g = jdToDate(base + i), l = toLunar(g[0], g[1], g[2]); if(l.d === 1 && l.m === 1 && !l.leap) return {days:i, date:g, year:l.y}; } return null; }
  function lunar(n){
    var now = new Date(), l = toLunar(now.getDate(), now.getMonth() + 1, now.getFullYear());
    if(/tet|giao thua/.test(n)){
      var t = nextTet(); if(!t) return say('Mình chưa tính được ngày Tết.');
      if(t.days === 0) return say('Hôm nay là mùng 1 Tết năm ' + canChi(t.year) + '! Chúc mừng năm mới!');
      return say('Còn ' + t.days + ' ngày nữa là Tết ' + canChi(t.year) + ', mùng 1 Tết rơi vào ngày ' + t.date[0] + ' tháng ' + t.date[1] + ' năm ' + t.date[2] + '.');
    }
    return say('Hôm nay âm lịch là ngày ' + l.d + ' tháng ' + l.m + (l.leap ? ' nhuận' : '') + ' năm ' + canChi(l.y) + '.');
  }

  /* ---------- Đếm ngược ngày lễ ---------- */
  var HOLI = [['nha giao',11,20,'Ngày Nhà giáo Việt Nam'],['giang sinh|noel',12,25,'Lễ Giáng sinh'],['nam moi|tet duong|tet tay',1,1,'Tết Dương lịch'],
    ['quoc khanh',9,2,'Lễ Quốc khánh'],['phu nu viet nam',10,20,'Ngày Phụ nữ Việt Nam'],['quoc te phu nu|8 3|8 thang 3',3,8,'Ngày Quốc tế Phụ nữ'],
    ['thieu nhi|1 6',6,1,'Ngày Quốc tế Thiếu nhi'],['giai phong|30 4',4,30,'Ngày Giải phóng miền Nam'],['quoc te lao dong|1 5',5,1,'Ngày Quốc tế Lao động']];
  function holiday(n){
    for(var i=0;i<HOLI.length;i++){
      if(new RegExp('\\b(' + HOLI[i][0] + ')\\b').test(n)){
        var now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), d = new Date(now.getFullYear(), HOLI[i][1] - 1, HOLI[i][2]);
        if(d < t0) d.setFullYear(d.getFullYear() + 1);
        var k = Math.round((d - t0) / 86400000);
        return say(k === 0 ? 'Hôm nay chính là ' + HOLI[i][3] + '!' : 'Còn ' + k + ' ngày nữa là ' + HOLI[i][3] + ' (' + HOLI[i][2] + '/' + HOLI[i][1] + ').');
      }
    }
    return null;
  }


  /* ======================= 5. LỚP HỌC ======================= */
  /* ---------- Hẹn giờ ---------- */
  var timers = [];
  function timer(n){
    var m = /(\d+(?:[.,]\d+)?)\s*(gio|phut|giay)/.exec(n);
    if(/huy|tat|dung/.test(n)){ timers.forEach(clearTimeout); var k = timers.length; timers = []; return say(k ? 'Đã hủy hẹn giờ.' : 'Không có hẹn giờ nào.'); }
    if(!m) return say('Bạn muốn hẹn bao lâu? Ví dụ: hẹn giờ 5 phút.');
    var v = parseFloat(m[1].replace(',', '.')), ms = v * (m[2] === 'gio' ? 3600000 : m[2] === 'phut' ? 60000 : 1000);
    var unit = m[2] === 'gio' ? 'giờ' : m[2] === 'phut' ? 'phút' : 'giây';
    timers.push(setTimeout(function(){ if(root.__mimiSay) root.__mimiSay('Hết giờ rồi! Đã đủ ' + fmt(v) + ' ' + unit + '.'); }, ms));
    return say('Được, mình sẽ báo sau ' + fmt(v) + ' ' + unit + '.');
  }

  /* ---------- Ngẫu nhiên: gọi số, tung xu, xúc xắc ---------- */
  function random(n){
    if(/dong xu|tung xu|sap ngua/.test(n)) return say('Mình tung đồng xu... ra ' + rnd(['mặt sấp','mặt ngửa']) + '!');
    if(/xuc xac|hot xi ngau/.test(n)) return say('Xúc xắc ra số ' + (1 + Math.floor(Math.random() * 6)) + '!');
    var m = /(?:tu)\s*(\d+)\s*(?:den|toi|-)\s*(\d+)/.exec(n), lo = 1, hi = 40;
    if(m){ lo = +m[1]; hi = +m[2]; } else { var m2 = /(\d+)/.exec(n); if(m2) hi = +m2[1]; }
    if(hi < lo){ var t = lo; lo = hi; hi = t; }
    var k = lo + Math.floor(Math.random() * (hi - lo + 1));
    return say((/goi|hoc sinh|ban so/.test(n) ? 'Mời bạn số ' : 'Số ngẫu nhiên là ') + k + '!');
  }


  /* ======================= 6. NGÔN NGỮ & THẾ GIỚI ======================= */
  /* ---------- Ngôn ngữ, Quốc gia, Văn hóa (theo "Hệ thống kiến thức ngôn ngữ Agent AI 3D") ---------- */
  // [tên, bí danh (không dấu), thủ đô, châu lục, tiền tệ, mã vùng, múi giờ, ngôn ngữ]
  var COUNTRIES = [
    ['Việt Nam','viet nam|vn','Hà Nội','châu Á','đồng Việt Nam','+84','Asia/Ho_Chi_Minh','tiếng Việt'],
    ['Lào','lao|nuoc lao','Viêng Chăn','châu Á','kíp','+856','Asia/Vientiane','tiếng Lào'],
    ['Campuchia','campuchia|cam pu chia|cambodia','Phnôm Pênh','châu Á','riel','+855','Asia/Phnom_Penh','tiếng Khmer'],
    ['Thái Lan','thai lan|thailand','Băng Cốc','châu Á','bạt','+66','Asia/Bangkok','tiếng Thái'],
    ['Trung Quốc','trung quoc|china','Bắc Kinh','châu Á','nhân dân tệ','+86','Asia/Shanghai','tiếng Trung, chủ yếu là Quan Thoại'],
    ['Nhật Bản','nhat ban|nuoc nhat|japan','Tokyo','châu Á','yên','+81','Asia/Tokyo','tiếng Nhật'],
    ['Hàn Quốc','han quoc|korea|nam han','Seoul','châu Á','won','+82','Asia/Seoul','tiếng Hàn'],
    ['Triều Tiên','trieu tien|bac trieu tien','Bình Nhưỡng','châu Á','won Triều Tiên','+850','Asia/Pyongyang','tiếng Triều Tiên'],
    ['Singapore','singapore|xin ga po|xinh ga po','Singapore','châu Á','đô la Singapore','+65','Asia/Singapore','tiếng Anh, tiếng Trung, tiếng Mã Lai và tiếng Tamil'],
    ['Malaysia','malaysia|ma lai xi a|ma lai','Kuala Lumpur','châu Á','ringgit','+60','Asia/Kuala_Lumpur','tiếng Mã Lai'],
    ['Indonesia','indonesia|in do ne xi a','Jakarta','châu Á','rupiah','+62','Asia/Jakarta','tiếng Indonesia'],
    ['Philippines','philippines|phi lip pin|philippin','Manila','châu Á','peso Philippines','+63','Asia/Manila','tiếng Filipino và tiếng Anh'],
    ['Myanmar','myanmar|mien dien','Naypyidaw','châu Á','kyat','+95','Asia/Yangon','tiếng Miến Điện'],
    ['Ấn Độ','an do|india','New Delhi','châu Á','rupee Ấn Độ','+91','Asia/Kolkata','tiếng Hindi và tiếng Anh, cùng nhiều ngôn ngữ vùng'],
    ['Pakistan','pakistan','Islamabad','châu Á','rupee Pakistan','+92','Asia/Karachi','tiếng Urdu và tiếng Anh'],
    ['Bangladesh','bangladesh|bang la det','Dhaka','châu Á','taka','+880','Asia/Dhaka','tiếng Bengal'],
    ['Ả Rập Xê Út','a rap xe ut|saudi|a rap saudi','Riyadh','châu Á','riyal','+966','Asia/Riyadh','tiếng Ả Rập'],
    ['Các Tiểu vương quốc Ả Rập Thống nhất','uae|dubai|cac tieu vuong quoc a rap','Abu Dhabi','châu Á','dirham','+971','Asia/Dubai','tiếng Ả Rập'],
    ['Thổ Nhĩ Kỳ','tho nhi ky|turkey','Ankara','châu Á và châu Âu','lia Thổ Nhĩ Kỳ','+90','Europe/Istanbul','tiếng Thổ Nhĩ Kỳ'],
    ['Nga','nga|nuoc nga|lien bang nga|russia','Moskva','châu Âu và châu Á','rúp','+7','Europe/Moscow','tiếng Nga'],
    ['Anh','nuoc anh|anh quoc|vuong quoc anh|england|uk|london','Luân Đôn','châu Âu','bảng Anh','+44','Europe/London','tiếng Anh'],
    ['Pháp','phap|nuoc phap|france','Paris','châu Âu','euro','+33','Europe/Paris','tiếng Pháp'],
    ['Đức','duc|nuoc duc|germany','Berlin','châu Âu','euro','+49','Europe/Berlin','tiếng Đức'],
    ['Ý','nuoc y|italia|italy','Rôma','châu Âu','euro','+39','Europe/Rome','tiếng Ý'],
    ['Tây Ban Nha','tay ban nha|spain','Madrid','châu Âu','euro','+34','Europe/Madrid','tiếng Tây Ban Nha'],
    ['Bồ Đào Nha','bo dao nha|portugal','Lisboa','châu Âu','euro','+351','Europe/Lisbon','tiếng Bồ Đào Nha'],
    ['Hà Lan','ha lan|netherlands','Amsterdam','châu Âu','euro','+31','Europe/Amsterdam','tiếng Hà Lan'],
    ['Thụy Sĩ','thuy si|switzerland','Bern','châu Âu','franc Thụy Sĩ','+41','Europe/Zurich','tiếng Đức, tiếng Pháp, tiếng Ý và tiếng Romansh'],
    ['Thụy Điển','thuy dien|sweden','Stockholm','châu Âu','krona','+46','Europe/Stockholm','tiếng Thụy Điển'],
    ['Na Uy','na uy|norway','Oslo','châu Âu','krone','+47','Europe/Oslo','tiếng Na Uy'],
    ['Ba Lan','ba lan|poland','Warszawa','châu Âu','złoty','+48','Europe/Warsaw','tiếng Ba Lan'],
    ['Ukraina','ukraina|ukraine','Kyiv','châu Âu','hryvnia','+380','Europe/Kiev','tiếng Ukraina'],
    ['Hy Lạp','hy lap|greece','Athens','châu Âu','euro','+30','Europe/Athens','tiếng Hy Lạp'],
    ['Mỹ','my|nuoc my|hoa ky|usa|america','Washington D.C.','châu Mỹ','đô la Mỹ','+1','America/New_York','tiếng Anh'],
    ['Canada','canada|ca na da','Ottawa','châu Mỹ','đô la Canada','+1','America/Toronto','tiếng Anh và tiếng Pháp'],
    ['Mexico','mexico|mehico|me xi co','Thành phố Mexico','châu Mỹ','peso Mexico','+52','America/Mexico_City','tiếng Tây Ban Nha'],
    ['Brazil','brazil|brasil|bra xin','Brasília','châu Mỹ','real','+55','America/Sao_Paulo','tiếng Bồ Đào Nha'],
    ['Argentina','argentina|ac hen ti na','Buenos Aires','châu Mỹ','peso Argentina','+54','America/Argentina/Buenos_Aires','tiếng Tây Ban Nha'],
    ['Cuba','cuba|cu ba','La Habana','châu Mỹ','peso Cuba','+53','America/Havana','tiếng Tây Ban Nha'],
    ['Úc','uc|australia|nuoc uc','Canberra','châu Đại Dương','đô la Úc','+61','Australia/Sydney','tiếng Anh'],
    ['New Zealand','new zealand|niu di len','Wellington','châu Đại Dương','đô la New Zealand','+64','Pacific/Auckland','tiếng Anh và tiếng Maori'],
    ['Ai Cập','ai cap|egypt','Cairo','châu Phi','bảng Ai Cập','+20','Africa/Cairo','tiếng Ả Rập'],
    ['Nam Phi','nam phi|south africa','Pretoria (thủ đô hành chính)','châu Phi','rand','+27','Africa/Johannesburg','nhiều ngôn ngữ chính thức, trong đó có tiếng Anh, Zulu, Xhosa và Afrikaans'],
    ['Nigeria','nigeria|ni giê ri a','Abuja','châu Phi','naira','+234','Africa/Lagos','tiếng Anh'],
    ['Kenya','kenya|ken ni a','Nairobi','châu Phi','shilling Kenya','+254','Africa/Nairobi','tiếng Swahili và tiếng Anh']
  ];
  var CULTURE = {
    'Việt Nam':'Ở Việt Nam, nên chào người lớn tuổi trước, xưng hô theo tuổi và vai vế, đưa và nhận đồ bằng hai tay. Khi ăn cơm, mời người lớn trước rồi mới ăn.',
    'Nhật Bản':'Ở Nhật, người ta cúi chào thay cho bắt tay, cởi giày khi vào nhà, không boa tiền, và không cắm đũa thẳng đứng vào bát cơm vì giống nghi lễ tang.',
    'Hàn Quốc':'Ở Hàn Quốc, nên đưa và nhận đồ bằng hai tay, đợi người lớn tuổi cầm đũa trước, dùng kính ngữ với người lớn. Kiêng viết tên người bằng mực đỏ.',
    'Trung Quốc':'Ở Trung Quốc, tránh tặng đồng hồ vì đồng âm với tiễn đưa người mất, kiêng số 4, còn số 8 được xem là may mắn. Nhận danh thiếp bằng hai tay.',
    'Thái Lan':'Ở Thái Lan, người ta chắp tay chào kiểu wai. Không chạm vào đầu người khác, không chỉ bàn chân vào người hay tượng Phật, và luôn tôn trọng Hoàng gia.',
    'Ấn Độ':'Ở Ấn Độ, chào bằng cách chắp tay nói namaste. Dùng tay phải để ăn và đưa đồ. Nhiều người không ăn thịt bò, nên hỏi trước khi mời ăn.',
    'Ả Rập Xê Út':'Ở các nước Ả Rập, dùng tay phải khi ăn và đưa đồ, ăn mặc kín đáo, không chĩa đế giày về phía người khác. Trong tháng Ramadan, tránh ăn uống nơi công cộng ban ngày.',
    'Pháp':'Ở Pháp, nên nói bonjour khi bước vào cửa hàng. Dùng vous với người lạ, tu với người thân. Bạn bè thường chào bằng cách áp má, gọi là la bise.',
    'Đức':'Ở Đức, đúng giờ rất quan trọng. Dùng Sie với người lạ, du với bạn bè. Bắt tay chắc và nhìn vào mắt khi chào.',
    'Mỹ':'Ở Mỹ, người ta bắt tay khi gặp, nói chuyện thẳng thắn và thân thiện. Ở nhà hàng thường boa khoảng 15 đến 20 phần trăm hóa đơn.',
    'Anh':'Ở Anh, xếp hàng rất được coi trọng, nhớ nói please và thank you. Người Anh thường nói chuyện nhẹ nhàng, hay dùng cách nói giảm, nói tránh.',
    'Nga':'Ở Nga, không bắt tay qua ngưỡng cửa. Tặng hoa thì chọn số lẻ, vì số chẵn dành cho đám tang. Người Nga ít cười với người lạ nhưng rất hiếu khách.',
    'Brazil':'Ở Brazil, người ta chào nồng nhiệt, hay ôm và áp má. Tránh làm dấu OK bằng ngón cái và ngón trỏ, vì ở đây nó mang nghĩa xúc phạm.',
    'Philippines':'Ở Philippines, người lớn tuổi rất được kính trọng. Không vẫy gọi người khác bằng một ngón tay, vì đó là cử chỉ bất lịch sự.'
  };
  var CULTURE_ALIAS = {'Các Tiểu vương quốc Ả Rập Thống nhất':'Ả Rập Xê Út', 'Ai Cập':'Ả Rập Xê Út'};
  var CN = COUNTRIES.map(function(c){ return {c:c, keys:c[1].split('|')}; });
  // Tên nước một âm tiết (Mỹ, Nga, Đức, Pháp, Lào, Úc) dễ trùng từ thường (mỹ thuật, giáo dục, phương pháp, lao động...):
  // chỉ nhận khi đứng đầu câu hoặc sau "ở, của, tại, về, đến, sang, nước, bên, với, người, từ" và không ghép thành từ khác.
  var PREV_OK = {'':1, o:1, cua:1, tai:1, ve:1, den:1, sang:1, nuoc:1, ben:1, voi:1, nguoi:1, tu:1, va:1, thu:1};
  var NEXT_BAD = {my:'thuat pham nhan le man tho kim y danh tuc quan', nga:'ba tu re nam xuong ngua giu', duc:'tinh hanh me cha', phap:'luat ly che su nhan danh', lao:'dong cong xao dao luc tam ra vao', uc:'che hiep'};
  function findCountry(n){
    var tok = n.replace(/[?!.,]/g, ' ').replace(/\s+/g, ' ').trim().split(' '), pad = ' ' + tok.join(' ') + ' ', best = null, bl = 0;
    CN.forEach(function(x){ x.keys.forEach(function(k){
      if(k.length <= bl) return;
      if(k.indexOf(' ') >= 0 || k.length > 4){ if(pad.indexOf(' ' + k + ' ') >= 0){ best = x.c; bl = k.length; } return; }
      for(var i=0;i<tok.length;i++){
        if(tok[i] !== k) continue;
        var pv = i > 0 ? tok[i - 1] : '', nx = tok[i + 1] || '';
        if(!PREV_OK[pv]) continue;
        if(NEXT_BAD[k] && nx && (' ' + NEXT_BAD[k] + ' ').indexOf(' ' + nx + ' ') >= 0) continue;
        best = x.c; bl = k.length; break;
      }
    }); });
    return best;
  }
  function countryTime(c){
    try { return new Date().toLocaleTimeString('vi-VN', {timeZone:c[6], hour:'2-digit', minute:'2-digit'}) + ' ngày ' + new Date().toLocaleDateString('vi-VN', {timeZone:c[6], day:'numeric', month:'numeric'}); } catch(e){ return null; }
  }
  function country(n, h){
    var c = findCountry(n); if(!c) return null;
    var nm = c[0], f = ['Thủ đô của ' + nm, nm + ' dùng ngôn ngữ gì', 'Văn hóa ' + nm, 'Bây giờ ở ' + nm + ' mấy giờ'];
    if(h(/\b(thu do)\b/)) return say('Thủ đô của ' + nm + ' là ' + c[2] + '.', null, 'explain', f);
    if(h(/\b(tien gi|dung tien|don vi tien|tien te|dong tien)\b/)) return say(nm + ' dùng ' + c[4] + '.', null, 'explain', f);
    if(h(/\b(ma vung|dau so|ma dien thoai|ma quoc gia)\b/)) return say('Mã vùng điện thoại quốc tế của ' + nm + ' là ' + c[5].replace('+', 'cộng ') + '.', 'Mã vùng của ' + nm + ': ' + c[5], 'explain', f);
    if(h(/\b(noi tieng gi|dung tieng gi|ngon ngu|tieng gi|ngon ngu chinh thuc)\b/)) return say('Ở ' + nm + ', người ta dùng ' + c[7] + '.', null, 'explain', f);
    if(h(/\b(chau nao|chau luc|thuoc chau)\b/)) return say(nm + ' thuộc ' + c[3] + '.', null, 'explain', f);
    if(h(/\b(may gio|gio o|gio ben|bay gio la|mui gio)\b/)){
      var tm = countryTime(c); if(!tm) return null;
      return say('Bây giờ ở ' + nm + (c[0] === 'Mỹ' ? ' (giờ miền Đông, New York)' : '') + ' là ' + tm + '.', null, 'explain', f);
    }
    if(h(/\b(van hoa|phong tuc|kieng ky|kieng gi|nghi thuc|chao hoi|cu chi|giao tiep|luu y khi den|can biet khi den|di du lich)\b/)){
      var cu = CULTURE[nm] || CULTURE[CULTURE_ALIAS[nm]];
      return say(cu ? cu + ' Mỗi người mỗi khác, nên quan sát và hỏi người địa phương nhé.' : 'Mình chưa có ghi chú văn hóa riêng cho ' + nm + '. Nguyên tắc chung: chào hỏi lịch sự, ăn mặc phù hợp, tôn trọng tôn giáo và phong tục địa phương.', null, 'explain', f);
    }
    if(h(/\b(thong tin ve|gioi thieu ve|gioi thieu nuoc|cho biet ve|ke ve|tim hieu ve)\b/))
      return say(nm + ' thuộc ' + c[3] + ', thủ đô là ' + c[2] + ', dùng ' + c[4] + ', ngôn ngữ chính là ' + c[7] + ', mã vùng điện thoại ' + c[5].replace('+', 'cộng ') + '.', null, 'explain', f);
    return null;
  }
  // Bảng ngôn ngữ (Phần II của tài liệu)
  var LANGS = [
    ['tiếng Việt','viet','vi-VN','chữ Latinh (chữ Quốc ngữ)','có 6 thanh điệu, xưng hô thay đổi theo tuổi và quan hệ','ngữ hệ Nam Á'],
    ['tiếng Anh','anh','en-US và en-GB','chữ Latinh','tiếng Anh Mỹ và Anh Anh khác nhau về từ vựng và cách phát âm','ngữ hệ Ấn - Âu, nhánh Giéc-man'],
    ['tiếng Trung','trung|hoa|quan thoai','zh-CN (giản thể), zh-TW (phồn thể)','chữ Hán','tiếng Quan Thoại có 4 thanh điệu, khác với tiếng Quảng Đông','ngữ hệ Hán - Tạng'],
    ['tiếng Nhật','nhat','ja-JP','chữ Kanji và Kana','có hệ thống kính ngữ Keigo, khẩu hình mở ít hơn tiếng Anh','ngữ hệ Nhật Bản'],
    ['tiếng Hàn','han','ko-KR','chữ Hangul','kính ngữ theo tuổi và địa vị rất quan trọng','ngữ hệ Triều Tiên'],
    ['tiếng Tây Ban Nha','tay ban nha','es-ES và es-MX','chữ Latinh','Tây Ban Nha dùng ngôi vosotros, Mỹ Latinh thì không','ngữ hệ Ấn - Âu, nhánh Rôman'],
    ['tiếng Pháp','phap','fr-FR','chữ Latinh','phân biệt tu thân mật và vous trang trọng','ngữ hệ Ấn - Âu, nhánh Rôman'],
    ['tiếng Đức','duc','de-DE','chữ Latinh','phân biệt du và Sie, danh từ luôn viết hoa chữ cái đầu','ngữ hệ Ấn - Âu, nhánh Giéc-man'],
    ['tiếng Nga','nga','ru-RU','chữ Kirin','ngữ pháp biến cách phức tạp','ngữ hệ Ấn - Âu, nhánh Slav'],
    ['tiếng Ả Rập','a rap','ar-SA','chữ Ả Rập','viết từ phải sang trái, giao tiếp hằng ngày thường dùng phương ngữ','ngữ hệ Phi - Á'],
    ['tiếng Hindi','hindi|an do','hi-IN','chữ Devanagari','phổ biến ở miền Bắc Ấn Độ, hay xen từ tiếng Anh','ngữ hệ Ấn - Âu'],
    ['tiếng Bồ Đào Nha','bo dao nha','pt-BR','chữ Latinh','tiếng Bồ Đào Nha ở Brazil phát âm khác khá nhiều so với ở Bồ Đào Nha','ngữ hệ Ấn - Âu, nhánh Rôman'],
    ['tiếng Indonesia','indonesia','id-ID','chữ Latinh','ngữ pháp đơn giản, dễ phát âm','ngữ hệ Nam Đảo'],
    ['tiếng Thái','thai','th-TH','chữ Thái','có 5 thanh điệu và tiểu từ cuối câu thể hiện sự lịch sự','ngữ hệ Tai - Kadai']
  ];
  function findLangInfo(n){
    var m = /\btieng ([a-z ]+)/.exec(n); if(!m) return null; var s = m[1] + ' ';
    for(var i=0;i<LANGS.length;i++){ var ks = LANGS[i][1].split('|'); for(var j=0;j<ks.length;j++){ if(s.indexOf(ks[j] + ' ') === 0) return LANGS[i]; } }
    return null;
  }
  var TOP10 = 'Mười ngôn ngữ phổ biến nhất thế giới: 1 tiếng Anh, khoảng 1,5 tỷ người. 2 tiếng Trung Quan Thoại, khoảng 1,1 tỷ. 3 tiếng Hindi, khoảng 600 triệu. 4 tiếng Tây Ban Nha, khoảng 560 triệu. 5 tiếng Pháp, khoảng 310 triệu. 6 tiếng Ả Rập, 7 tiếng Bengal, 8 tiếng Bồ Đào Nha, 9 tiếng Nga, 10 tiếng Urdu.';
  var FAMILIES = 'Thế giới có khoảng 7.000 ngôn ngữ, phần lớn thuộc 5 ngữ hệ lớn: Ấn - Âu, lớn nhất, gồm tiếng Anh, Pháp, Nga, Hindi. Hán - Tạng, gồm tiếng Trung. Phi - Á, gồm tiếng Ả Rập. Nam Đảo, gồm tiếng Indonesia, Mã Lai, tiếng Chăm. Và Nam Á, gồm tiếng Việt và tiếng Khmer.';
  function langFacts(n, h){
    if(h(/\b(co bao nhieu ngon ngu|bao nhieu thu tieng|ngu he)\b/) && !h(/\btieng viet\b/)) return say(FAMILIES, null, 'explain', ['Ngôn ngữ phổ biến nhất', 'Tiếng Việt thuộc ngữ hệ nào?', 'Ngôn ngữ của Liên Hợp Quốc']);
    if(h(/\b(ngon ngu pho bien|pho bien nhat|nhieu nguoi noi nhat|top 10 ngon ngu|muoi ngon ngu)\b/)) return say(TOP10, null, 'explain', ['Có bao nhiêu ngôn ngữ trên thế giới?', 'Ngôn ngữ của Liên Hợp Quốc']);
    if(h(/\b(lien hop quoc|un)\b/) && h(/\b(ngon ngu|tieng)\b/)) return say('Liên Hợp Quốc có 6 ngôn ngữ chính thức: tiếng Anh, tiếng Pháp, tiếng Trung, tiếng Nga, tiếng Tây Ban Nha và tiếng Ả Rập.', null, 'explain', ['Ngôn ngữ phổ biến nhất']);
    if(h(/\b(da ngon ngu|nhieu ngon ngu nhat|nhieu ngon ngu chinh thuc)\b/)) return say('Một số nước đa ngôn ngữ tiêu biểu: Thụy Sĩ dùng tiếng Đức, Pháp, Ý và Romansh. Singapore dùng tiếng Anh, Trung, Mã Lai và Tamil. Canada dùng tiếng Anh và Pháp. Papua New Guinea có hơn 840 ngôn ngữ, nhiều nhất thế giới.', null, 'explain', null);
    var L1 = findLangInfo(n);
    if(L1 && h(/\b(ngu he|thuoc ngu he|ho ngon ngu)\b/)) return say(L1[0].charAt(0).toUpperCase() + L1[0].slice(1) + ' thuộc ' + L1[5] + '.', null, 'explain', null);
    if(L1 && h(/\b(thanh dieu|may thanh|bao nhieu thanh)\b/)) return say(L1[0].charAt(0).toUpperCase() + L1[0].slice(1) + ': ' + L1[4] + '.', null, 'explain', null);
    if(L1 && h(/\b(chu gi|chu viet|viet bang|bang chu|ma ngon ngu|thong tin|dac diem|xung ho|kinh ngu)\b/))
      return say(L1[0].charAt(0).toUpperCase() + L1[0].slice(1) + ' viết bằng ' + L1[3] + ', mã ngôn ngữ ' + L1[2] + ', thuộc ' + L1[5] + '. Lưu ý: ' + L1[4] + '.', null, 'explain', ['Học tiếng ' + L1[0].replace('tiếng ', '')]);
    return null;
  }
  // Học ngoại ngữ: đọc các câu thông dụng bằng giọng của ngôn ngữ đó
  function learn(n, h){
    if(!h(/\b(hoc tieng|day toi tieng|day minh tieng|day em tieng|luyen tieng|cau co ban tieng|cau thong dung tieng)\b/)) return null;
    var B = root.MimiBrain; if(!B || !B.PB) return null;
    var code = B.findLang && B.findLang(n.replace(/^.*?tieng\s+/, ''));
    if(!code || code === 'vi') return say('Bạn muốn học tiếng gì? Mình có: ' + B.L.filter(function(l){ return l !== 'vi'; }).map(function(l){ return B.NAMES[l]; }).join(', ') + '.', null, 'explain', ['Học tiếng Anh', 'Học tiếng Nhật', 'Học tiếng Hàn', 'Học tiếng Trung']);
    var ci = B.L.indexOf(code), rows = B.PB.slice(0, 6), parts = [{text:'Mình cùng học ' + B.NAMES[code] + ' nhé. Nghe và nói theo mình.', lang:'vi'}], show = [];
    rows.forEach(function(r){ parts.push({text:r[0] + ':', lang:'vi'}); parts.push({text:r[ci], lang:code}); show.push(r[0] + ' → ' + r[ci]); });
    return {lang:'vi', parts:parts, show:B.NAMES[code] + ': ' + show.join(' · '), act:'explain', follow:['Dịch cảm ơn sang ' + B.NAMES[code].toLowerCase(), 'Đặc điểm tiếng ' + LANGS.filter(function(x){ return x[2].indexOf(code) === 0; }).map(function(x){ return x[0].replace('tiếng ', ''); })[0]]};
  }
  // Hệ thống menu kiến thức (Phần I + JSON của tài liệu)
  var MENUS = [
    ['Ngôn ngữ', 'Mimi nói được 14 thứ tiếng, tự nhận diện ngôn ngữ, dịch và dạy câu thông dụng.', ['Học tiếng Anh', 'Dịch cảm ơn sang tiếng Nhật', 'Tiếng Nhật viết bằng chữ gì?', 'Tiếng Việt có mấy thanh điệu?']],
    ['Quốc gia & Vùng lãnh thổ', 'Hỏi thủ đô, tiền tệ, ngôn ngữ, mã vùng điện thoại và giờ hiện tại của các nước.', ['Thủ đô của Úc', 'Nhật Bản dùng tiền gì?', 'Bây giờ ở Mỹ mấy giờ?', 'Mã vùng Hàn Quốc']],
    ['Văn hóa & Giao tiếp', 'Nghi thức chào hỏi, cử chỉ nên tránh và điều kiêng kỵ ở các nước.', ['Văn hóa Nhật Bản', 'Kiêng kỵ ở Thái Lan', 'Phong tục Hàn Quốc', 'Lưu ý khi đến Ấn Độ']],
    ['Kiến thức Chuyên môn', 'Thời tiết, giá vàng, tỷ giá, tin tức, Toán học, sức khỏe và tra cứu Wikipedia.', ['Thời tiết hôm nay', 'Giá vàng hôm nay', 'Công thức nghiệm bậc hai', 'Trái Đất là gì?']],
    ['Hội thoại & Hành vi 3D', 'Mimi chào, gật đầu, nghiêng đầu lắng nghe, nhảy lên khi vui, làm mẫu bài tập.', ['Xin chào', 'Em được 10 điểm', 'Bài tập cổ vai gáy', 'Kể chuyện cười']],
    ['An toàn & Hệ thống', 'Quyền riêng tư, giới hạn của Mimi và số điện thoại khẩn cấp.', ['Bạn có ghi âm không?', 'Bạn có biết hết mọi thứ không?', 'Số khẩn cấp']],
    ['Kiến thức ngôn ngữ thế giới', 'Ngữ hệ, ngôn ngữ phổ biến, ngôn ngữ Liên Hợp Quốc, các nước đa ngôn ngữ.', ['Có bao nhiêu ngôn ngữ trên thế giới?', 'Ngôn ngữ phổ biến nhất', 'Ngôn ngữ của Liên Hợp Quốc', 'Nước nào đa ngôn ngữ?']]
  ];
  function menu(n, h){
    if(h(/^(menu|danh muc|muc luc)( kien thuc)?$|\b(menu kien thuc|he thong menu|mo menu|xem menu)\b/))
      return say('Mimi có ' + MENUS.length + ' nhóm kiến thức: ' + MENUS.map(function(m){ return m[0]; }).join(', ') + '. Bạn chọn một nhóm nhé.', null, 'wave', MENUS.map(function(m){ return m[0]; }));
    for(var i=0;i<MENUS.length;i++){ if(n === norm(MENUS[i][0])) return say(MENUS[i][1] + ' Thử hỏi: ' + MENUS[i][2].join(', ') + '.', null, 'explain', MENUS[i][2].concat(['Menu kiến thức'])); }
    return null;
  }
  function system(n, h){
    if(h(/\b(ghi am|luu giong|luu du lieu|thu am|nghe len|bao mat|quyen rieng tu)\b/))
      return say('Mimi không lưu bản ghi âm. Khi bạn nói, điện thoại chuyển giọng nói thành chữ bằng dịch vụ nhận giọng nói của máy, thường là của Google. Lịch sử trò chuyện chỉ hiện trên màn hình, khi đóng app là mất. Chỉ vài cài đặt như nơi xem thời tiết được lưu trong máy.', null, 'calm', ['Bạn có biết hết mọi thứ không?']);
    if(h(/\b(biet het|biet moi thu|co sai khong|tin duoc khong|chinh xac khong|gioi han)\b/))
      return say('Mimi không biết hết mọi thứ. Mình trả lời theo các chủ đề đã cài sẵn và dữ liệu lấy từ mạng như Open-Meteo, PNJ, Vietcombank, Wikipedia. Nếu không chắc, mình sẽ nói là chưa biết. Việc quan trọng như sức khỏe, tiền bạc, bạn nên kiểm tra lại với người có chuyên môn.', null, 'nod', null);
    return null;
  }


  /* Văn hóa bổ sung cho các nước còn lại */
  var CULTURE2 = {
    'Lào':'Ở Lào, người ta chắp tay chào gọi là nop, nói năng nhẹ nhàng, không chạm vào đầu người khác. Khi vào chùa nên ăn mặc kín đáo và cởi giày.',
    'Campuchia':'Ở Campuchia, chào bằng cách chắp tay gọi là sampeah, tay chắp càng cao thì càng kính trọng. Không chạm vào đầu người khác, ăn mặc kín đáo khi vào chùa và đền.',
    'Triều Tiên':'Khi đến Triều Tiên, du khách phải đi theo hướng dẫn viên và tuân thủ nghiêm các quy định, nhất là quy định về chụp ảnh. Người dân rất coi trọng lễ phép với người lớn tuổi.',
    'Singapore':'Ở Singapore, luật giữ gìn vệ sinh rất nghiêm: không xả rác, không ăn uống trên tàu điện ngầm, hạn chế kẹo cao su. Người dân đa văn hóa nên rất tôn trọng các tôn giáo khác nhau.',
    'Malaysia':'Ở Malaysia, nhiều người theo đạo Hồi: dùng tay phải khi ăn và đưa đồ, ăn mặc kín đáo, tránh mời đồ uống có cồn hay thịt heo nếu chưa hỏi trước. Chỉ người hay vật bằng ngón cái thay vì ngón trỏ.',
    'Indonesia':'Ở Indonesia, dùng tay phải khi ăn và đưa đồ, tránh chỉ trỏ bằng ngón trỏ. Phần lớn người dân theo đạo Hồi, riêng đảo Bali chủ yếu theo đạo Hindu, nên ăn mặc lịch sự khi vào nơi thờ tự.',
    'Philippines':'Ở Philippines, người lớn tuổi rất được kính trọng. Không vẫy gọi người khác bằng một ngón tay, vì đó là cử chỉ bất lịch sự.',
    'Myanmar':'Ở Myanmar, phải cởi cả giày lẫn tất khi vào chùa. Không chạm vào đầu người khác, không chỉ chân vào tượng Phật hay nhà sư, và phụ nữ không nên chạm vào nhà sư.',
    'Pakistan':'Ở Pakistan, phần lớn người dân theo đạo Hồi: ăn mặc kín đáo, dùng tay phải khi ăn, tránh thể hiện tình cảm nơi công cộng. Lời chào phổ biến là salam alaikum.',
    'Bangladesh':'Ở Bangladesh, dùng tay phải khi ăn và đưa đồ, ăn mặc kín đáo. Người dân rất hiếu khách và thường mời trà khi có khách đến nhà.',
    'Các Tiểu vương quốc Ả Rập Thống nhất':'Ở các Tiểu vương quốc Ả Rập Thống nhất, nên ăn mặc kín đáo ở nơi công cộng, dùng tay phải khi ăn và đưa đồ, không chụp ảnh người khác khi chưa xin phép. Trong tháng Ramadan, tránh ăn uống nơi công cộng ban ngày.',
    'Thổ Nhĩ Kỳ':'Ở Thổ Nhĩ Kỳ, người dân rất hiếu khách và hay mời trà. Cởi giày khi vào nhà, ăn mặc kín đáo và che tóc với phụ nữ khi vào nhà thờ Hồi giáo.',
    'Ý':'Ở Ý, người quen chào bằng cách áp má. Bữa ăn kéo dài và rất được coi trọng. Ăn mặc lịch sự, che vai và đầu gối khi vào nhà thờ.',
    'Tây Ban Nha':'Ở Tây Ban Nha, người ta hay ăn tối muộn, thường sau 9 giờ tối, và có thói quen nghỉ trưa. Bạn bè chào nhau bằng cách áp má hai bên.',
    'Bồ Đào Nha':'Ở Bồ Đào Nha, người ta chào nhau thân thiện, bạn bè áp má hai bên. Người Bồ Đào Nha thích được gọi đúng là người Bồ Đào Nha, đừng nhầm với người Tây Ban Nha.',
    'Hà Lan':'Ở Hà Lan, người dân nói chuyện rất thẳng thắn và đúng giờ. Xe đạp rất phổ biến, nên chú ý không đi bộ vào làn đường dành cho xe đạp.',
    'Thụy Sĩ':'Ở Thụy Sĩ, đúng giờ và giữ yên lặng rất được coi trọng, nhất là vào buổi tối và Chủ nhật. Phân loại rác rất kỹ.',
    'Thụy Điển':'Ở Thụy Điển, người dân coi trọng sự bình đẳng, khiêm tốn và đúng giờ. Họ có thói quen fika, nghỉ uống cà phê và ăn bánh cùng đồng nghiệp, bạn bè.',
    'Na Uy':'Ở Na Uy, người dân thẳng thắn, đúng giờ và coi trọng không gian riêng. Cởi giày khi vào nhà là thói quen phổ biến.',
    'Ba Lan':'Ở Ba Lan, nên chào hỏi lịch sự và dùng chức danh với người lớn tuổi. Khi được mời đến nhà, thường mang theo hoa với số bông lẻ.',
    'Ukraina':'Ở Ukraina, người dân hiếu khách. Khi được mời đến nhà, nên mang theo quà nhỏ hoặc hoa với số bông lẻ, và cởi giày khi vào nhà.',
    'Hy Lạp':'Ở Hy Lạp, người dân thân thiện và hiếu khách. Tránh xòe cả bàn tay hướng vào mặt người khác vì đó là cử chỉ xúc phạm. Ăn mặc kín đáo khi vào nhà thờ.',
    'Canada':'Ở Canada, người dân lịch sự, hay nói xin lỗi và cảm ơn, xếp hàng ngay ngắn. Ở nhà hàng thường boa khoảng 15 đến 20 phần trăm. Vùng Québec chủ yếu nói tiếng Pháp.',
    'Mexico':'Ở Mexico, người dân thân thiện, hay chào bằng cái bắt tay hoặc ôm nhẹ. Gia đình rất quan trọng. Bữa trưa thường là bữa chính trong ngày.',
    'Argentina':'Ở Argentina, bạn bè chào nhau bằng một cái áp má. Người dân hay ăn tối rất muộn và thích uống trà mate chung với nhau.',
    'Cuba':'Ở Cuba, người dân cởi mở, nhiệt tình, thích âm nhạc và khiêu vũ. Bạn bè chào nhau bằng cái áp má.',
    'Úc':'Ở Úc, người dân thân thiện, thoải mái, hay gọi nhau bằng tên. Bãi biển có cờ đỏ vàng là vùng bơi an toàn, nên bơi giữa hai lá cờ.',
    'New Zealand':'Ở New Zealand, người Maori có kiểu chào hongi, chạm mũi và trán vào nhau. Người dân rất coi trọng thiên nhiên và môi trường.',
    'Ai Cập':'Ở Ai Cập, phần lớn người dân theo đạo Hồi: ăn mặc kín đáo, dùng tay phải khi ăn và đưa đồ. Mặc cả khi mua hàng ở chợ là chuyện bình thường.',
    'Nam Phi':'Ở Nam Phi, xã hội rất đa dạng với nhiều dân tộc và ngôn ngữ. Bắt tay là cách chào phổ biến. Nên chú ý an toàn khi đi lại vào buổi tối.',
    'Nigeria':'Ở Nigeria, chào hỏi rất quan trọng, nhất là với người lớn tuổi. Dùng tay phải khi đưa và nhận đồ.',
    'Kenya':'Ở Kenya, lời chào jambo hay habari rất phổ biến. Chào hỏi và hỏi thăm sức khỏe trước khi vào việc là phép lịch sự. Nên xin phép trước khi chụp ảnh người dân.'
  };
  Object.keys(CULTURE2).forEach(function(k){ CULTURE[k] = CULTURE2[k]; });
  CULTURE_ALIAS = {};
  /* Dịch thuật: từ điển offline trước, không có thì dịch trực tuyến (MyMemory) */
  function translate(t){
    var B = root.MimiBrain; if(!B) return null;
    var r = B.respond(t); if(!r) return null;
    if(!/^(Mình chưa có câu này|I don't have that phrase)/.test(r.show)) return P(r);
    var n = norm(t), m = /^(?:dich|phien dich)\s+(.+?)\s+(?:sang|qua|ra)\s+(?:tieng\s+)?(.+)$/.exec(n) || /^(.+?)\s+(?:bang\s+)?tieng\s+(.+?)\s+(?:la gi|noi the nao|noi sao)$/.exec(n);
    var code = m && B.findLang(m[2]); if(!code) return P(r);
    var rawPhrase = lower(t).replace(/^(dịch|phiên dịch|dich|phien dich)\s+/, '').replace(/\s+(sang|qua|ra)\s+(tiếng\s+)?\S+.*$/, '').replace(/\s+(bằng\s+)?(tiếng|tieng)\s+.+$/, '').trim();
    var u = 'https://api.mymemory.translated.net/get?langpair=vi|' + code + '&q=' + encodeURIComponent(rawPhrase);
    return getJSON(u, 86400000).then(function(j){
      var rd = j && j.responseData, out = rd && rd.translatedText, q = rd && rd.match;
      if(!out || /MYMEMORY WARNING|INVALID|QUERY LENGTH/i.test(out) || norm(out) === norm(rawPhrase)) return r;
      var sure = q != null && q >= 0.9;
      return {lang:'vi', parts:[{text:out, lang:code}], show:B.NAMES[code] + ': ' + out + (sure ? ' (dịch trực tuyến, nên kiểm tra lại)' : ' (dịch trực tuyến, có thể chưa chính xác)'), act:'explain'};
    }).catch(function(){ return r; });
  }

  /* ---------- 5.2 Từ điển thuật ngữ Toán Việt – Anh (offline) ---------- */
  var MATHDICT_SRC = {
    'Số học':'số tự nhiên|natural number;số nguyên|integer;số hữu tỉ|rational number;số vô tỉ|irrational number;số thực|real number;số phức|complex number;số nguyên tố|prime number;hợp số|composite number;số chẵn|even number;số lẻ|odd number;số âm|negative number;số dương|positive number;phân số|fraction;tử số|numerator;mẫu số|denominator;số thập phân|decimal;phần trăm|percent;tỉ số|ratio;tỉ lệ thức|proportion;ước|divisor;bội|multiple;ước chung lớn nhất|greatest common divisor;bội chung nhỏ nhất|least common multiple;thừa số|factor;lũy thừa|power;số mũ|exponent;cơ số|base;căn bậc hai|square root;căn bậc ba|cube root;giá trị tuyệt đối|absolute value;làm tròn|round;ước lượng|estimate;chia hết|divisible;số dư|remainder;thương|quotient;tích|product;tổng|sum;hiệu|difference;giai thừa|factorial;số đối|opposite number;số nghịch đảo|reciprocal',
    'Phép tính':'phép cộng|addition;phép trừ|subtraction;phép nhân|multiplication;phép chia|division;cộng|plus;trừ|minus;nhân|times;chia|divided by;bằng|equals;lớn hơn|greater than;nhỏ hơn|less than;biểu thức|expression;tính|calculate;rút gọn|simplify;khai triển|expand;phân tích thành nhân tử|factorize;quy đồng mẫu số|common denominator;dấu ngoặc|parentheses',
    'Đại số':'đại số|algebra;biến|variable;hằng số|constant;hệ số|coefficient;đơn thức|monomial;đa thức|polynomial;bậc|degree;phương trình|equation;bất phương trình|inequality;hệ phương trình|system of equations;nghiệm|solution;ẩn|unknown;vô nghiệm|no solution;nghiệm kép|double root;biệt thức|discriminant;hằng đẳng thức|identity;phân thức|rational expression;hàm số|function;đồ thị|graph;tập xác định|domain;tập giá trị|range;hàm số bậc nhất|linear function;hàm số bậc hai|quadratic function;parabol|parabola;đỉnh|vertex;trục đối xứng|axis of symmetry;đồng biến|increasing;nghịch biến|decreasing;cực đại|maximum;cực tiểu|minimum;tiệm cận|asymptote;dãy số|sequence;cấp số cộng|arithmetic sequence;cấp số nhân|geometric sequence;công sai|common difference;công bội|common ratio;lôgarit|logarithm;hàm số mũ|exponential function;mệnh đề|proposition;tập hợp|set;phần tử|element;tập con|subset;giao|intersection;hợp|union;tập rỗng|empty set;khoảng|interval',
    'Giải tích':'giới hạn|limit;liên tục|continuous;đạo hàm|derivative;vi phân|differential;nguyên hàm|antiderivative;tích phân|integral;vô cực|infinity;tiếp tuyến|tangent line;khảo sát hàm số|function analysis;điểm uốn|inflection point;diện tích hình phẳng|area under the curve;thể tích khối tròn xoay|volume of revolution',
    'Hình học':'hình học|geometry;điểm|point;đường thẳng|line;đoạn thẳng|line segment;tia|ray;góc|angle;góc vuông|right angle;góc nhọn|acute angle;góc tù|obtuse angle;góc bẹt|straight angle;độ|degree;song song|parallel;vuông góc|perpendicular;trung điểm|midpoint;đường trung trực|perpendicular bisector;tia phân giác|angle bisector;tam giác|triangle;tam giác vuông|right triangle;tam giác cân|isosceles triangle;tam giác đều|equilateral triangle;cạnh huyền|hypotenuse;đường cao|altitude;đường trung tuyến|median;trọng tâm|centroid;trực tâm|orthocenter;tứ giác|quadrilateral;hình vuông|square;hình chữ nhật|rectangle;hình thoi|rhombus;hình bình hành|parallelogram;hình thang|trapezoid;đa giác|polygon;đường tròn|circle;hình tròn|disk;tâm|center;bán kính|radius;đường kính|diameter;dây cung|chord;cung|arc;tiếp tuyến của đường tròn|tangent;chu vi|perimeter;chu vi đường tròn|circumference;diện tích|area;thể tích|volume;đồng dạng|similar;bằng nhau|congruent;đối xứng|symmetry;tọa độ|coordinate;trục hoành|x-axis;trục tung|y-axis;gốc tọa độ|origin;vectơ|vector;tích vô hướng|dot product;tích có hướng|cross product;mặt phẳng|plane;hình chóp|pyramid;hình lăng trụ|prism;hình hộp chữ nhật|rectangular box;hình lập phương|cube;hình trụ|cylinder;hình nón|cone;hình cầu|sphere;mặt cầu|spherical surface;elip|ellipse;hypebol|hyperbola',
    'Lượng giác':'lượng giác|trigonometry;sin|sine;côsin|cosine;tang|tangent;côtang|cotangent;radian|radian;đường tròn lượng giác|unit circle;chu kì|period;định lý sin|law of sines;định lý côsin|law of cosines',
    'Thống kê & Xác suất':'thống kê|statistics;dữ liệu|data;mẫu số liệu|data sample;tần số|frequency;tần số tương đối|relative frequency;biểu đồ|chart;biểu đồ cột|bar chart;biểu đồ tròn|pie chart;biểu đồ đoạn thẳng|line graph;số trung bình|mean;trung vị|median;mốt|mode;tứ phân vị|quartile;khoảng biến thiên|range;phương sai|variance;độ lệch chuẩn|standard deviation;xác suất|probability;biến cố|event;không gian mẫu|sample space;phép thử|experiment;biến cố độc lập|independent events;xác suất có điều kiện|conditional probability;hoán vị|permutation;chỉnh hợp|arrangement;tổ hợp|combination',
    'Lớp học':'định lý|theorem;định nghĩa|definition;chứng minh|proof;giả thiết|hypothesis;kết luận|conclusion;công thức|formula;bài toán|problem;lời giải|solution;đáp án|answer;bài tập|exercise;ví dụ|example;giải|solve;vẽ hình|draw a figure;máy tính cầm tay|calculator;thước kẻ|ruler;com pa|compass;thước đo góc|protractor;sách giáo khoa|textbook;kiểm tra|test;bài kiểm tra|quiz'
  };
  var MATHDICT = [], VI2EN = {}, EN2VI = {};
  Object.keys(MATHDICT_SRC).forEach(function(g){ MATHDICT_SRC[g].split(';').forEach(function(p){ var a = p.split('|'); MATHDICT.push({vi:a[0], en:a[1], g:g}); VI2EN[norm(a[0])] = MATHDICT[MATHDICT.length - 1]; EN2VI[a[1].toLowerCase()] = MATHDICT[MATHDICT.length - 1]; }); });
  function dictLookup(t, n){
    var m = /^(?:dich\s+)?(.+?)\s+(?:sang\s+|bang\s+)?tieng anh(?:\s+(?:la gi|noi the nao|noi sao|goi la gi))?$/.exec(n) || /^(?:tieng anh cua|tu tieng anh cua)\s+(.+?)(?:\s+la gi)?$/.exec(n);
    if(m){ var key = m[1].replace(/^(?:tu|chu|thuat ngu)\s+/, ''); var e = VI2EN[key]; if(e) return say(e.vi + ' trong tiếng Anh là ' + e.en + '.', e.vi + ' → ' + e.en + ' (' + e.g + ')', 'explain'); }
    var q = String(t).toLowerCase().replace(/[?!.]/g, '').replace(/\s+(là gì|la gi|nghĩa là gì|nghia la gi|tiếng việt là gì|tieng viet la gi|có nghĩa là gì)$/, '').replace(/^(từ|tu|chữ|chu)\s+/, '').trim();
    var r = EN2VI[q]; if(r && /la gi|nghia|tieng viet/.test(n)) return say(r.en + ' nghĩa là ' + r.vi + '.', r.en + ' → ' + r.vi + ' (' + r.g + ')', 'explain');
    var g = /tu vung (?:toan|tieng anh toan)(?: hoc)?(?: (?:chu de|phan|ve))?\s*(.*)$/.exec(n);
    if(g){
      var want = norm(g[1] || ''), grp = Object.keys(MATHDICT_SRC).filter(function(x){ return want && norm(x).indexOf(want) >= 0 || want && want.indexOf(norm(x)) >= 0; })[0];
      if(!grp) return say('Từ điển Toán Việt – Anh của Mimi có ' + MATHDICT.length + ' thuật ngữ, chia theo chủ đề: ' + Object.keys(MATHDICT_SRC).join(', ') + '. Bạn chọn một chủ đề nhé.', null, 'explain', Object.keys(MATHDICT_SRC).map(function(x){ return 'Từ vựng Toán ' + x; }));
      var items = MATHDICT.filter(function(x){ return x.g === grp; }), pick = items.slice(0, 8);
      var parts = [{text:'Từ vựng Toán chủ đề ' + grp + '.', lang:'vi'}]; pick.forEach(function(x){ parts.push({text:x.vi, lang:'vi'}); parts.push({text:x.en, lang:'en'}); });
      return {lang:'vi', parts:parts, show:grp + ': ' + items.map(function(x){ return x.vi + ' – ' + x.en; }).join('; '), act:'explain', follow:['Từ vựng Toán', 'Học tiếng Anh']};
    }
    return null;
  }

  /* ======================= 7. SỨC KHỎE & CẢM XÚC ======================= */
  /* ---------- Sức khỏe & tinh thần (theo khung tri thức đa lĩnh vực) ---------- */
  var MED = ' Lưu ý: mình không phải bác sĩ, nếu triệu chứng nặng hoặc kéo dài, hãy đi khám hoặc gọi 115.';
  function routine(steps, gap){
    root.__mimiBusy = true; var i = 0, my = root.__mimiRid = (root.__mimiRid || 0) + 1;
    (function nx(){
      if(my !== root.__mimiRid) return;
      if(i >= steps.length){ root.__mimiBusy = false; if(root.__mimiAuto) root.__mimiAuto(); return; }
      var s = steps[i++]; if(root.__mimiSay) root.__mimiSay(s[0], s[1]);
      setTimeout(nx, (s[2] || gap) * 1000);
    })();
  }
  function neck(){
    setTimeout(function(){ routine([
      ['Nghiêng đầu sang phải, giữ nhé. Một, hai, ba, bốn, năm.', 'stretch_right', 8],
      ['Đổi bên, nghiêng đầu sang trái. Một, hai, ba, bốn, năm.', 'stretch_left', 8],
      ['Cúi đầu xuống thật chậm, cằm hướng về ngực. Hít thở sâu.', 'nod_slow', 7],
      ['Xoay vai ra sau 5 vòng, thả lỏng hai tay.', 'shrug', 7],
      ['Xong rồi! Bạn thấy cổ vai nhẹ hơn chưa? Cứ 1 tiếng ngồi máy tính nên tập lại một lần nhé.', 'celebrate', 1]
    ], 7); }, 6500);
    return say('Bạn tập cùng mình khoảng 30 giây nhé. Ngồi thẳng lưng, thả lỏng vai, mình sẽ làm mẫu và đếm nhịp.', null, 'stretch_right', ['Bài tập hít thở', 'Mẹo ngủ ngon', 'Ngồi đúng tư thế']);
  }
  function breathe(){
    setTimeout(function(){ routine([
      ['Hít vào bằng mũi... hai, ba, bốn.', 'breathe_in', 5],
      ['Giữ hơi... hai, ba, bốn.', 'calm', 5],
      ['Thở ra bằng miệng... hai, ba, bốn.', 'breathe_out', 5],
      ['Hít vào lần nữa... hai, ba, bốn.', 'breathe_in', 5],
      ['Giữ... hai, ba, bốn.', 'calm', 5],
      ['Thở ra thật chậm... hai, ba, bốn.', 'breathe_out', 5],
      ['Tốt lắm. Khi nào thấy căng thẳng, bạn cứ gọi mình để tập lại nhé.', 'nod', 1]
    ], 5); }, 6000);
    return say('Mình cùng tập hít thở hộp nhé: hít vào 4 nhịp, giữ 4 nhịp, thở ra 4 nhịp. Ngồi thoải mái và làm theo mình.', null, 'calm', ['Bài tập cổ vai gáy', 'Mẹo ngủ ngon']);
  }
  var SLEEP = 'Mẹo ngủ ngon: đi ngủ và thức dậy đúng giờ mỗi ngày, tắt điện thoại trước khi ngủ 30 phút, không uống cà phê buổi chiều tối, phòng ngủ tối và mát. Học sinh nên ngủ 8 đến 10 tiếng, người lớn 7 đến 9 tiếng mỗi đêm.';
  var POSTURE = 'Ngồi đúng tư thế: lưng thẳng tựa ghế, hai chân đặt phẳng trên sàn, màn hình ngang tầm mắt và cách mắt khoảng một cánh tay. Cứ 20 phút nhìn ra xa 20 giây để mắt nghỉ ngơi.';
  var WATER = 'Mỗi ngày nên uống khoảng 1,5 đến 2 lít nước, chia nhỏ nhiều lần, uống nhiều hơn khi trời nóng hoặc vận động. Ăn đủ rau xanh, trái cây, hạn chế nước ngọt và đồ chiên rán.';
  var HOTLINE = 'Số khẩn cấp ở Việt Nam: 115 cấp cứu y tế, 113 công an, 114 cứu hỏa và cứu nạn, 111 tổng đài bảo vệ trẻ em. Gọi miễn phí từ mọi điện thoại.';
  var CRISIS = 'Mình rất tiếc vì bạn đang thấy nặng nề như vậy. Bạn không phải chịu một mình đâu. Hãy nói ngay với một người bạn tin tưởng, như bố mẹ, thầy cô hoặc bạn thân. Nếu bạn đang gặp nguy hiểm, gọi 115 ngay. Học sinh có thể gọi 111, tổng đài bảo vệ trẻ em, miễn phí.';
  var SAD = ['Mình nghe bạn đây. Có chuyện gì khiến bạn thấy như vậy? Kể mình nghe nhé, hoặc mình cùng tập hít thở cho nhẹ lòng.',
    'Ai cũng có lúc mệt mỏi và áp lực, điều đó rất bình thường. Bạn thử nghỉ một chút, uống ngụm nước, rồi kể mình nghe nhé.',
    'Cảm ơn bạn đã chia sẻ với mình. Mình ở đây lắng nghe. Nếu muốn, mình cùng tập thở chậm vài nhịp để bình tĩnh lại.'];
  function symptom(n){
    if(/dau dau/.test(n)) return 'Đau đầu nhẹ thường do thiếu ngủ, thiếu nước hoặc nhìn màn hình lâu. Bạn nghỉ ngơi ở chỗ yên tĩnh, uống nước và thư giãn mắt.' + MED;
    if(/sot/.test(n)) return 'Khi bị sốt, hãy nghỉ ngơi, uống nhiều nước, mặc đồ thoáng và chườm ấm. Nếu sốt cao trên 39 độ, co giật hoặc kéo dài hơn 2 ngày thì cần đi khám ngay.' + MED;
    if(/dau bung/.test(n)) return 'Đau bụng nhẹ có thể do ăn uống. Bạn nghỉ ngơi, uống nước ấm, ăn nhẹ. Nếu đau dữ dội, nôn nhiều hoặc đau kéo dài thì cần đi khám ngay.' + MED;
    if(/ho|dau hong/.test(n)) return 'Khi ho hoặc đau họng, hãy uống nước ấm, súc miệng nước muối, giữ ấm cổ và đeo khẩu trang. Nếu khó thở hoặc sốt cao thì đi khám ngay.' + MED;
    if(/moi mat|dau mat/.test(n)) return 'Mỏi mắt: cứ 20 phút nhìn ra xa 20 giây, chớp mắt thường xuyên, giảm độ sáng màn hình và ngồi cách màn hình một cánh tay.' + MED;
    return null;
  }


  /* ======================= 8. GIẢI TRÍ ======================= */
  /* ---------- Giải trí & học tập (nội dung offline) ---------- */
  var JOKES = [
    'Học sinh hỏi: Thưa thầy, có ai bị phạt vì việc mình không làm không ạ? Thầy: Không, làm gì có. Học sinh: Dạ, vậy hôm nay em không làm bài tập ạ!',
    'Cây bút chì nói với cục tẩy: Cảm ơn cậu đã luôn xóa lỗi cho tớ. Cục tẩy thở dài: Không có gì, chỉ là tớ ngày càng gầy đi thôi.',
    'Vì sao quyển sách Toán lúc nào cũng buồn? Vì trong đó có quá nhiều bài toán khó!',
    'Mẹ hỏi: Hôm nay ở trường con học được gì? Con đáp: Dạ, con học được là ngày mai phải đi học tiếp ạ.',
    'Hình tam giác nói với hình tròn: Cậu sống chẳng có góc cạnh gì cả! Hình tròn cười: Thế mới tròn trịa, dễ chịu chứ!',
    'Số 0 gặp số 8 liền hỏi: Ủa, sao cậu thắt lưng chặt thế?',
    'Thầy hỏi: Nếu em có 10 cái kẹo, cho bạn 3 cái thì em còn mấy cái? Trò đáp: Dạ, em còn 10 cái, vì em không cho ạ!'
  ];

  var RIDDLES = [
    ['Cái gì càng lấy đi thì càng to ra?', 'Cái hố.'],
    ['Một người có 5 quả cam, cho bạn 2 quả, rồi mua thêm 3 quả. Hỏi người đó có mấy quả cam?', '6 quả cam.'],
    ['Số nào nhân với chính nó rồi cộng thêm chính nó thì bằng 12?', 'Số 3, vì 3 nhân 3 bằng 9, cộng 3 bằng 12. Số âm 4 cũng đúng nhé!'],
    ['Có 3 quả táo, bạn lấy đi 2 quả. Hỏi bạn có mấy quả táo?', '2 quả, vì bạn đã lấy 2 quả.'],
    ['Nửa của 2 cộng 2 bằng bao nhiêu?', 'Bằng 3, vì nửa của 2 là 1, cộng 2 bằng 3.'],
    ['Con gì đầu dê mình ốc?', 'Con dốc.'],
    ['Một tuần có 7 ngày. Vậy 100 ngày nữa kể từ thứ Hai là thứ mấy?', 'Thứ Tư, vì 100 chia 7 dư 2.']
  ];
  var QUOTES = [
    'Học, học nữa, học mãi. Đó là lời dạy của Lênin.',
    'Có công mài sắt, có ngày nên kim.',
    'Không có việc gì khó, chỉ sợ lòng không bền. Đào núi và lấp biển, quyết chí ắt làm nên. Đó là thơ của Bác Hồ.',
    'Thất bại là mẹ thành công.',
    'Muốn biết phải hỏi, muốn giỏi phải học.',
    'Đi một ngày đàng, học một sàng khôn.'
  ];
  var TIPS = [
    'Mẹo học Toán: làm lại ví dụ mẫu mà không nhìn lời giải, rồi mới làm bài tập. Sai ở đâu thì ghi lại vào một cuốn sổ lỗi sai.',
    'Mẹo ghi nhớ: tự kiểm tra bằng cách gấp sách lại và nói ra những gì vừa học. Cách này nhớ lâu hơn đọc đi đọc lại.',
    'Mẹo ôn thi: chia nhỏ thời gian, học 25 phút rồi nghỉ 5 phút. Ôn lại bài sau 1 ngày, 3 ngày và 1 tuần.',
    'Mẹo làm bài kiểm tra: đọc hết đề trước, làm câu dễ trước, câu khó sau, và chừa thời gian kiểm tra lại.',
    'Ngủ đủ giấc giúp não ghi nhớ bài học tốt hơn. Đừng thức quá khuya trước ngày thi nhé.'
  ];
  var FACTS = [
    'Số Pi bắt đầu bằng 3,14159 và có vô số chữ số sau dấu phẩy mà không lặp lại.',
    'Tổng các số từ 1 đến 100 bằng 5050. Nhà toán học Gauss đã tính ra khi còn là học sinh tiểu học.',
    'Số 0 là số chẵn, vì nó chia hết cho 2.',
    'Trong một nhóm chỉ 23 người, xác suất có hai người trùng ngày sinh đã hơn 50%.',
    'Ánh sáng Mặt Trời mất khoảng 8 phút 20 giây để đến Trái Đất.',
    'Sông Mekong khi vào Việt Nam được gọi là sông Cửu Long, nghĩa là chín con rồng.'
  ];
  var lastRiddle = null;

  /* ---------- Giải trí: kể chuyện ---------- */
  var STORIES = [
    'Ngày xưa, có một chú kiến nhỏ mỗi ngày tha từng hạt gạo về tổ. Châu chấu cười: mùa hè vui thế, lo làm gì. Đến mùa đông, châu chấu đói run, còn kiến có kho lương đầy. Kiến chia cho châu chấu một ít và nói: chăm chỉ hôm nay là no ấm ngày mai. Bài học: hãy chuẩn bị từ sớm.',
    'Có một cậu bé rất ghét môn Toán. Một hôm cậu đi chợ giúp mẹ, tính sai tiền nên bị thiếu. Từ đó cậu nhờ thầy dạy lại phép nhân. Cuối năm cậu được điểm cao và còn giúp mẹ tính tiền nhanh như máy. Bài học: kiến thức nào cũng có ích trong cuộc sống.',
    'Một chú rùa và một chú thỏ thi chạy. Thỏ chạy nhanh nên ngủ quên giữa đường. Rùa chậm nhưng không dừng lại, cuối cùng về đích trước. Bài học: chậm mà chắc, kiên trì sẽ thành công.',
    'Có một robot nhỏ tên Mimi sống ở cù lao giữa sông Hậu. Mỗi sáng, Mimi chào các bạn học sinh đi học bằng đò. Một hôm trời mưa to, Mimi báo trước thời tiết để các bạn mang áo mưa. Từ đó ai cũng quý Mimi. Bài học: giúp đỡ người khác làm mình vui hơn.'
  ];





  /* ======================= 9. KIẾN THỨC & TRA CỨU ======================= */
  /* ---------- Kiến thức (Wikipedia tiếng Việt) ---------- */
  function wiki(topic){
    topic = topic.replace(/[?!.]+$/, '').trim();
    if(!topic) return null;
    var u = 'https://vi.wikipedia.org/w/api.php?action=opensearch&limit=3&format=json&search=' + encodeURIComponent(topic);
    var kw = keywords(topic);
    return getJSON(u, 86400000).then(function(j){
      var titles = (j && j[1]) || [], title = titles.filter(function(x){ return cover(kw, x) >= 0.6; })[0];
      if(!title) return autoAnswer(topic);
      return getJSON('https://vi.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_')), 86400000).then(function(s){
        if(s.type === 'disambiguation' || !s.extract) return autoAnswer(topic);
        return say(bestSentences(s.extract, kw, false) + ' (Theo Wikipedia)');
      });
    }).catch(function(e){ return /429|503/.test(String(e && e.message)) ? fail(e) : autoAnswer(topic); });
  }
  var WIKI_RE = [
    /^(?:cho (?:toi|minh|em) biet (?:ve|thong tin ve)?|gioi thieu (?:ve)?|ke (?:cho toi nghe )?ve|tim hieu ve|thong tin ve|tra cuu)\s+(.+)$/,
    /^(?:ai la|cai gi la|the nao la|dinh nghia)\s+(.+)$/,
    /^(.+?)\s+(?:la gi|la ai|la cai gi|o dau|nam o dau|co nghia la gi|nghia la gi|la nhu the nao)$/
  ];
  function wikiTopic(raw, n){
    var r = raw.replace(/[?!.]+$/, '').trim(), rl = r.toLowerCase();
    var pre = /^(?:cho (?:tôi|mình|em) biết (?:về|thông tin về)?|giới thiệu (?:về)?|kể (?:cho tôi nghe )?về|tìm hiểu về|thông tin về|tra cứu|ai là|cái gì là|thế nào là|định nghĩa)\s+/i.exec(rl);
    if(pre) return r.slice(pre[0].length).trim();
    var post = /\s+(?:là gì|là ai|là cái gì|ở đâu|nằm ở đâu|có nghĩa là gì|nghĩa là gì|là như thế nào)$/i.exec(rl);
    if(post) return r.slice(0, post.index).replace(/^(?:mimi ơi,?\s*|cho hỏi\s+|hỏi\s+)/i, '').trim();
    return null;
  }

  /* Tự động trả lời: tìm trên Wikipedia, chỉ trả lời khi bài viết khớp từ khóa của câu hỏi */
  var QWORDS = /^(mimi ơi|mimi oi|cho (mình|tôi|em|minh|toi) hỏi|cho (minh|toi|em) hoi|bạn có biết|ban co biet|bạn biết|hãy|hay|giải thích|giai thich|thế nào là|the nao la)\s+/i;
  var STOP = ' la gi ai o dau cua co khong bao nhieu nao the nhu tai sao vi ra mot nhung cac va voi duoc cho hoi biet ban minh toi em mimi oi hay giai thich vay nhi a nhe nam khi bi lam sao ve trong tren duoi den tu thi ma do nay kia ';
  function keywords(q){ return norm(q).split(' ').filter(function(w){ return w.length > 1 && STOP.indexOf(' ' + w + ' ') < 0; }); }
  function cover(kw, text){ if(!kw.length) return 0; var tx = ' ' + norm(text) + ' ', k = 0; kw.forEach(function(w){ if(tx.indexOf(' ' + w + ' ') >= 0) k++; }); return k / kw.length; }
  function bestSentences(extract, kw, keepDates){
    var ex = String(extract || '');
    ex = keepDates ? ex.replace(/\s*\((?![^)]*\d)[^)]*\)/g, '') : ex.replace(/\s*\([^)]*\)/g, '');
    ex = ex.replace(/:(?=\S)/g, ': ').replace(/\s+/g, ' ').trim();
    var ss = ex.match(/[^.!?]+[.!?]+/g) || [ex]; if(!ss[0]) return '';
    var bi = 0, bs = -1; ss.forEach(function(x, i){ var sc = cover(kw, x) - i * 0.05; if(sc > bs){ bs = sc; bi = i; } });
    var out = ss[0].trim(); if(bi > 0) out += ' ' + ss[bi].trim();
    if(out.length < 120 && ss[1] && bi !== 1) out += ' ' + ss[1].trim();
    return out.length > 380 ? out.slice(0, 377).replace(/\s+\S*$/, '') + '…' : out;
  }
  var UNSURE = 'Mình chưa tìm được câu trả lời chắc chắn cho câu này. Bạn thử hỏi ngắn gọn hơn, ví dụ: "Điểm sôi là gì?" hoặc "Thomas Edison là ai?".';
  function autoAnswer(t){
    var q = lower(t);
    for(var i=0;i<3;i++) q = q.replace(QWORDS, '');
    q = q.replace(/\s+(là gì|la gi|là ai|la ai|ở đâu|o dau|không|khong|vậy|vay|nhỉ|nhi|thế|the|ạ|nhé|nhe)$/i, '').trim();
    var kw = keywords(q); if(!kw.length) return null;
    var dates = /\b(nam nao|khi nao|bao gio|sinh|mat|thanh lap|ra doi)\b/.test(norm(t));
    var u = 'https://vi.wikipedia.org/w/api.php?action=query&list=search&srlimit=6&format=json&srsearch=' + encodeURIComponent(q);
    return getJSON(u, 86400000).then(function(j){
      var hits = (j && j.query && j.query.search) || [], best = null, bc = 0;
      hits.forEach(function(x, i){ var cv = cover(kw, x.title + ' ' + String(x.snippet || '').replace(/<[^>]+>/g, '')) - i * 0.03; if(cv > bc){ bc = cv; best = x; } });
      if(!best || bc < 0.6) return say(UNSURE, null, 'shrug', ['Menu kiến thức']);
      return getJSON('https://vi.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(best.title.replace(/ /g, '_')), 86400000).then(function(s){
        var out = bestSentences(s.extract, kw, dates);
        if(!out || cover(kw, best.title + ' ' + s.extract) < 0.5) return say(UNSURE, null, 'shrug', ['Menu kiến thức']);
        return say(out + ' (Theo Wikipedia, mục "' + best.title + '")', null, 'explain', null);
      });
    }).catch(fail);
  }



  /* ======================= 11. LỚP HỌC CỦA TÔI (dữ liệu thầy cô tự nạp) ======================= */
  function loadJ(k, d){ try { var v = store(k); return v ? JSON.parse(v) : d; } catch(e){ return d; } }
  function saveJ(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch(e){ return false; } }

  /* 11.1 Đọc file: .txt .csv .docx .xlsx (giải nén ngay trong máy, không cần mạng) */
  function u16(b, o){ return b[o] | (b[o + 1] << 8); }
  function u32(b, o){ return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function unzip(buf, want){
    var b = new Uint8Array(buf), e = -1;
    for(var i=b.length - 22;i>=Math.max(0, b.length - 70000);i--){ if(u32(b, i) === 0x06054b50){ e = i; break; } }
    if(e < 0) return Promise.reject(new Error('Không phải file Word/Excel hợp lệ'));
    var n = u16(b, e + 10), p = u32(b, e + 16), out = {}, jobs = [];
    for(var k=0;k<n;k++){
      var method = u16(b, p + 10), csize = u32(b, p + 20), nl = u16(b, p + 28), xl = u16(b, p + 30), cl = u16(b, p + 32), off = u32(b, p + 42);
      var name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      if(want.indexOf(name) < 0 && !(want.some(function(w){ return w.slice(-1) === '*' && name.indexOf(w.slice(0, -1)) === 0; }))) continue;
      var lo = off + 30 + u16(b, off + 26) + u16(b, off + 28), data = b.subarray(lo, lo + csize);
      jobs.push((function(name, method, data){
        if(method === 0) return Promise.resolve(out[name] = new TextDecoder().decode(data));
        if(typeof DecompressionStream === 'undefined') return Promise.reject(new Error('Máy chưa hỗ trợ đọc file nén, hãy lưu thành file .txt'));
        var ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(data); w.close();
        return new Response(ds.readable).text().then(function(t){ out[name] = t; });
      })(name, method, data));
    }
    return Promise.all(jobs).then(function(){ return out; });
  }
  function xmlText(s){ return s.replace(/&#x([0-9a-f]+);/gi, function(_, h){ return String.fromCodePoint(parseInt(h, 16)); }).replace(/&#(\d+);/g, function(_, d){ return String.fromCodePoint(+d); }).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'); }
  function docxText(xml){
    return xml.replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n').replace(/<\/w:p>/g, '\n')
      .replace(/<m:f>/g, '(').replace(/<\/m:num>/g, ')/(').replace(/<\/m:f>/g, ')').replace(/<m:sup>/g, '^').replace(/<m:rad>/g, '√(').replace(/<\/m:rad>/g, ')')
      .replace(/<(w|m):t(?: [^>]*)?>([^<]*)<\/\1:t>/g, function(_, a, t){ return '\u0001' + t + '\u0002'; })
      .replace(/<[^>]+>/g, '').replace(/\u0001|\u0002/g, '').split('\n').map(function(l){ return xmlText(l).replace(/\s+$/, ''); }).join('\n');
  }
  function xlsxText(files){
    var ss = [], sx = files['xl/sharedStrings.xml'] || '';
    sx.replace(/<si>([\s\S]*?)<\/si>/g, function(_, si){ var t = ''; si.replace(/<t[^>]*>([^<]*)<\/t>/g, function(_, x){ t += x; }); ss.push(xmlText(t)); });
    var sh = files['xl/worksheets/sheet1.xml'] || '', rows = [];
    sh.replace(/<row[^>]*>([\s\S]*?)<\/row>/g, function(_, r){
      var cells = [];
      r.replace(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, function(_, attr, inner){
        var ref = /r="([A-Z]+)\d+"/.exec(attr), col = 0; if(ref) for(var i=0;i<ref[1].length;i++) col = col * 26 + ref[1].charCodeAt(i) - 64;
        var v = /<v>([^<]*)<\/v>/.exec(inner || ''), is = /<t[^>]*>([^<]*)<\/t>/.exec(inner || ''), val = '';
        if(/t="s"/.test(attr) && v) val = ss[+v[1]] || ''; else if(is) val = xmlText(is[1]); else if(v) val = v[1];
        cells[Math.max(0, col - 1)] = val;
      });
      rows.push(Array.from(cells, function(x){ return x == null ? '' : x; }).join('\t'));
    });
    return rows.join('\n');
  }
  function readFile(file){
    var nm = file.name.toLowerCase();
    if(/\.docx$/.test(nm)) return file.arrayBuffer().then(function(b){ return unzip(b, ['word/document.xml']); }).then(function(f){ return docxText(f['word/document.xml'] || ''); });
    if(/\.xlsx$/.test(nm)) return file.arrayBuffer().then(function(b){ return unzip(b, ['xl/sharedStrings.xml', 'xl/worksheets/sheet1.xml']); }).then(xlsxText);
    if(/\.(doc|xls)$/.test(nm)) return Promise.reject(new Error('File .doc/.xls đời cũ chưa đọc được. Thầy cô mở file rồi lưu lại thành .docx hoặc .xlsx nhé.'));
    return file.text();
  }

  /* 11.2 Dạy Mimi: câu hỏi – câu trả lời do thầy cô nhập */
  function kbAll(){ return loadJ('mimi_kb', []); }
  function kbSave(list){ return saveJ('mimi_kb', list); }
  function kbAdd(q, a){ q = String(q || '').trim(); a = String(a || '').trim(); if(!q || !a) return false; var l = kbAll(), k = norm(q), i = l.findIndex(function(x){ return norm(x.q) === k; }); if(i >= 0) l[i].a = a; else l.push({q:q, a:a}); return kbSave(l); }
  function kbParse(text){
    var out = [], lines = String(text).split(/\r?\n/), pendQ = null;
    lines.forEach(function(l){
      l = l.trim(); if(!l) return;
      var m = /^(?:hỏi|câu hỏi|h|q)\s*[:.]\s*(.+)$/i.exec(l), d = /^(?:đáp|trả lời|đáp án|đ|a)\s*[:.]\s*(.+)$/i.exec(l);
      if(m){ pendQ = m[1]; return; }
      if(d && pendQ){ out.push({q:pendQ, a:d[1]}); pendQ = null; return; }
      var parts = l.split(/\s*\|\s*|\t+/).filter(function(x){ return x.trim(); });
      if(parts.length >= 2){ if(parts.length > 2 && /^\d+$/.test(parts[0])) parts.shift(); if(/^câu hỏi$/i.test(parts[0])) return; out.push({q:parts[0], a:parts.slice(1).join(' ')}); }
    });
    return out;
  }
  function kbFind(n){
    var l = kbAll(); if(!l.length) return null;
    var kw = keywords(n), best = null, bs = 0;
    l.forEach(function(x){
      var qn = norm(x.q), sc;
      if(qn === n) sc = 1; else { var qk = keywords(qn); if(!qk.length || !kw.length) return; var hit = qk.filter(function(w){ return kw.indexOf(w) >= 0; }).length; sc = hit / Math.max(qk.length, kw.length); if(n.indexOf(qn) >= 0) sc = Math.max(sc, 0.85); }
      if(sc > bs){ bs = sc; best = x; }
    });
    return best ? {item:best, sc:bs} : null;
  }
  function kbTeachVoice(t){
    var m = /^(?:mimi ơi,?\s*)?(?:dạy mimi|mimi nhớ nhé|ghi nhớ|hãy nhớ)\s*[:,]?\s*(?:câu hỏi|hỏi)\s+(.+?)[,;.]?\s+(?:trả lời|đáp án|đáp)\s+(.+)$/i.exec(String(t).trim());
    if(!m) return null;
    return kbAdd(m[1], m[2]) ? say('Mimi nhớ rồi! Khi ai hỏi "' + m[1] + '", Mimi sẽ trả lời: ' + m[2], null, 'celebrate', ['Mimi đã học những gì?']) : say('Mimi chưa lưu được, bộ nhớ máy có thể đã đầy.');
  }

  /* 11.3 Ngân hàng câu hỏi (mẫu nhập kho: Bài N. / Câu k (NB). / A. B. C. D. / Đáp án: …) */
  function bankAll(){ return loadJ('mimi_bank', []); }
  function bankParse(text){
    var qs = [], cur = null, bai = '', baiT = '', lastAns = false;
    function push(){ if(cur && cur.stem){ if(cur.items.length && !cur.dsAns && cur.type !== 'tl') cur.type = 'tl'; qs.push(cur); } cur = null; }
    String(text).split(/\r?\n/).forEach(function(raw){
      var l = raw.trim(); if(!l) return;
      var mb = /^(?:Bài|BÀI)\s+(\d+)\s*[.:\-]?\s*(.*)$/.exec(l); if(mb && !/^Câu/i.test(l)){ push(); bai = mb[1]; baiT = mb[2]; return; }
      var mc = /^Câu\s+(\d+)\s*(?:\(\s*(NB|TH|VD|VDC)\s*\))?\s*[.:]\s*(.*)$/i.exec(l);
      if(mc){ push(); cur = {bai:bai, baiT:baiT, no:+mc[1], muc:(mc[2] || '').toUpperCase(), stem:mc[3], opts:[], items:[], type:'tl', ans:''}; lastAns = false; return; }
      if(!cur) return;
      var ma = /^Đáp\s*án\s*[:.]\s*(.*)$/i.exec(l);
      if(ma){
        var a = ma[1]; lastAns = true;
        if(cur.opts.length === 4){ var L1 = /^([A-D])\b/i.exec(a); cur.ans = L1 ? L1[1].toUpperCase() : a; cur.type = 'tn'; return; }
        var ds = []; a.replace(/([a-d])\)\s*(Đúng|Sai)/gi, function(_, k, v){ ds['abcd'.indexOf(k.toLowerCase())] = /^đ/i.test(v); });
        if(cur.items.length && ds.filter(function(x){ return x !== undefined; }).length === cur.items.length){ cur.dsAns = ds; cur.type = 'ds'; return; }
        cur.ans = a; cur.type = 'tl'; return;
      }
      if(lastAns){ if(cur.type === 'tl') cur.ans += '\n' + l; return; }
      if(/(^|\s)A\.\s/.test(l) && /\sB\.\s/.test(l)){
        var ps = l.split(/(?:^|\s+)([A-D])\.\s+/).filter(function(x){ return x !== ''; }), o = [];
        for(var i=0;i<ps.length - 1;i++){ if(/^[A-D]$/.test(ps[i])){ o['ABCD'.indexOf(ps[i])] = ps[i + 1].trim(); i++; } }
        if(o.filter(Boolean).length >= 2){ cur.opts = o; return; }
      }
      if(/^[A-D]\.\s+/.test(l) && cur.opts.length < 4){ cur.opts['ABCD'.indexOf(l[0])] = l.slice(3).trim(); return; }
      var mi = /^([a-d])\)\s*(.*)$/.exec(l); if(mi){ cur.items['abcd'.indexOf(mi[1])] = mi[2]; return; }
      cur.stem += ' ' + l;
    });
    push();
    return qs;
  }
  var QZ = null; // phiên đố bài đang chạy
  var LETTER = {a:'A', be:'B', bo:'B', b:'B', xe:'C', co:'C', c:'C', se:'C', de:'D', do:'D', d:'D'};
  function speakQ(q){
    var head = 'Câu ' + (QZ.i + 1) + (q.bai ? ', bài ' + q.bai : '') + (q.muc ? ', mức ' + q.muc : '') + '. ';
    if(q.type === 'tn') return say(head + q.stem + ' ' + q.opts.map(function(o, i){ return 'ABCD'[i] + '. ' + o; }).join('. ') + '. Bạn chọn A, B, C hay D?', head + q.stem + '\n' + q.opts.map(function(o, i){ return 'ABCD'[i] + '. ' + o; }).join('   '), 'think', ['A', 'B', 'C', 'D', 'Bỏ qua']);
    if(q.type === 'ds'){ QZ.k = 0; return say(head + q.stem + ' Ý a: ' + q.items[0] + '. Đúng hay sai?', head + q.stem + '\na) ' + q.items[0], 'think', ['Đúng', 'Sai', 'Bỏ qua']); }
    return say(head + q.stem + (q.items.length ? ' ' + q.items.map(function(x, i){ return 'Ý ' + 'abcd'[i] + ': ' + x; }).join('. ') : '') + ' Bạn làm xong thì nói: xem đáp án.', head + q.stem + (q.items.length ? '\n' + q.items.map(function(x, i){ return 'abcd'[i] + ') ' + x; }).join('\n') : ''), 'think', ['Xem đáp án', 'Câu tiếp', 'Bỏ qua']);
  }
  function quizStart(n){
    var all = bankAll(); if(!all.length) return say('Ngân hàng câu hỏi đang trống. Thầy cô vào Tùy chọn, mục Lớp học của tôi, nạp file Word theo mẫu nhập kho nhé.');
    var pool = all, mb = /\bbai\s*(\d+)\b/.exec(n);
    if(mb) pool = pool.filter(function(q){ return q.bai === mb[1]; });
    if(/nhan biet|\bnb\b/.test(n)) pool = pool.filter(function(q){ return q.muc === 'NB'; });
    else if(/thong hieu|\bth\b/.test(n)) pool = pool.filter(function(q){ return q.muc === 'TH'; });
    else if(/van dung cao|\bvdc\b/.test(n)) pool = pool.filter(function(q){ return q.muc === 'VDC'; });
    else if(/van dung|\bvd\b/.test(n)) pool = pool.filter(function(q){ return q.muc === 'VD'; });
    if(/trac nghiem/.test(n)) pool = pool.filter(function(q){ return q.type === 'tn'; });
    else if(/dung sai/.test(n)) pool = pool.filter(function(q){ return q.type === 'ds'; });
    else if(/tu luan/.test(n)) pool = pool.filter(function(q){ return q.type === 'tl'; });
    if(!pool.length) return say('Mình không tìm thấy câu nào phù hợp. Ngân hàng hiện có ' + all.length + ' câu.');
    var cnt = /(\d+)\s*cau/.exec(n), k = Math.min(cnt ? +cnt[1] : 5, pool.length), pick = pool.slice().sort(function(){ return Math.random() - 0.5; }).slice(0, k);
    QZ = {qs:pick, i:0, right:0, done:0, k:0};
    var r = speakQ(pick[0]); r.show = 'Bắt đầu ' + k + ' câu.\n' + r.show; r.parts[0].text = 'Mình đố ' + k + ' câu nhé. ' + r.parts[0].text; return r;
  }
  function quizNext(prefix){
    QZ.i++;
    if(QZ.i >= QZ.qs.length){ var t = 'Xong rồi! Bạn đúng ' + QZ.right + ' trên ' + QZ.done + ' câu được chấm.' + (QZ.done && QZ.right / QZ.done >= 0.8 ? ' Giỏi quá!' : ' Cố gắng thêm nhé!'); QZ = null; return say(prefix + t, null, 'celebrate', ['Đố bài tiếp', 'Đố 10 câu trắc nghiệm']); }
    var r = speakQ(QZ.qs[QZ.i]); r.parts[0].text = prefix + r.parts[0].text; r.show = prefix + '\n' + r.show; return r;
  }
  function quizAnswer(c){
    if(!QZ) return null;
    var q = QZ.qs[QZ.i], n = c.n;
    if(/^(dung lai|dung do|thoi khong lam nua|ket thuc|thoat)$/.test(n)){ var t = 'Đã dừng. Bạn đúng ' + QZ.right + ' trên ' + QZ.done + ' câu.'; QZ = null; return say(t, null, 'nod'); }
    if(/^(bo qua|cau tiep|cau sau|qua cau)$/.test(n)) return quizNext('');
    if(/^(doc lai|nhac lai cau hoi|doc lai cau hoi)$/.test(n)) return speakQ(q);
    if(/^(xem dap an|dap an|dap an la gi|giai|cho xem dap an)$/.test(n) && q.type !== 'tl'){
      QZ.done++; var rv = q.type === 'tn' ? 'Đáp án là ' + q.ans + (q.opts['ABCD'.indexOf(q.ans)] ? ': ' + q.opts['ABCD'.indexOf(q.ans)] : '') + '. ' : 'Đáp án: ' + q.dsAns.map(function(v, i){ return 'abcd'[i] + ' ' + (v ? 'đúng' : 'sai'); }).join(', ') + '. ';
      QZ.okDs = 0; return quizNext(rv);
    }
    if(q.type === 'tn'){
      var m = /^(?:dap an |chon |cau |phuong an |em chon |toi chon )?([a-z]+)$/.exec(n), L = m && LETTER[m[1]];
      if(!L) return n.split(' ').length <= 3 ? say('Bạn chọn A, B, C hay D? Hoặc nói "bỏ qua", "xem đáp án", "dừng lại".', null, 'think', ['A', 'B', 'C', 'D']) : null; QZ.done++;
      if(L === q.ans){ QZ.right++; var r = quizNext('Đúng rồi! '); r.act = 'celebrate'; return r; }
      var r2 = quizNext('Chưa đúng, đáp án là ' + q.ans + (q.opts['ABCD'.indexOf(q.ans)] ? ': ' + q.opts['ABCD'.indexOf(q.ans)] : '') + '. '); r2.act = 'encourage'; return r2;
    }
    if(q.type === 'ds'){
      var v = /^(dung|sai)( roi)?$/.exec(n); if(!v) return n.split(' ').length <= 3 ? say('Ý này đúng hay sai? Bạn nói "đúng" hoặc "sai" nhé.', null, 'think', ['Đúng', 'Sai']) : null;
      var ok = (v[1] === 'dung') === q.dsAns[QZ.k], fb = ok ? 'Chính xác. ' : 'Chưa đúng, ý ' + 'abcd'[QZ.k] + ' ' + (q.dsAns[QZ.k] ? 'đúng' : 'sai') + '. ';
      QZ.okDs = (QZ.okDs || 0) + (ok ? 1 : 0); QZ.k++;
      if(QZ.k < q.items.length) return say(fb + 'Ý ' + 'abcd'[QZ.k] + ': ' + q.items[QZ.k] + '. Đúng hay sai?', fb + '\n' + 'abcd'[QZ.k] + ') ' + q.items[QZ.k], ok ? 'nod' : 'shake', ['Đúng', 'Sai']);
      QZ.done++; if(QZ.okDs === q.items.length) QZ.right++; var s2 = 'Câu này bạn đúng ' + QZ.okDs + ' trên ' + q.items.length + ' ý. '; QZ.okDs = 0; return quizNext(fb + s2);
    }
    if(/^(xem dap an|dap an|dap an la gi|giai)$/.test(n)){ var a = q.ans || 'Câu này chưa có đáp án trong ngân hàng.'; return say('Đáp án: ' + a.replace(/\n/g, '. '), 'Đáp án:\n' + a, 'explain', ['Câu tiếp', 'Dừng lại']); }
    return null;
  }

  /* 11.4 Học sinh: danh sách lớp, gọi tên không lặp, chia nhóm */
  function classes(){ return loadJ('mimi_classes', {}); }
  function curClass(){ var cs = classes(), k = store('mimi_curclass'); if(k && cs[k]) return k; return Object.keys(cs)[0] || null; }
  function parseNames(text){
    return String(text).split(/\r?\n/).map(function(l){
      var cells = l.split(/\t|\s*\|\s*/).map(function(x){ return x.trim(); }).filter(Boolean);
      var best = ''; cells.forEach(function(x){ if(/[A-Za-zÀ-ỹ]/.test(x) && !/^\d+$/.test(x) && x.length > best.length && x.split(/\s+/).length <= 6) best = x; });
      best = best.replace(/^\d+[.)\-\s]+/, '').trim();
      return /^(stt|họ và tên|họ tên|ho ten|tên|danh sách|lớp)/i.test(best) ? '' : best;
    }).filter(function(x){ return x && x.length > 1; });
  }
  var called = {};
  function findClassIn(n){ var cs = classes(), ks = Object.keys(cs); for(var i=0;i<ks.length;i++){ if((' ' + n + ' ').indexOf(' ' + norm(ks[i]) + ' ') >= 0) return ks[i]; } return null; }
  function callStudent(n){
    var k = findClassIn(n) || curClass(); if(!k) return null;
    var list = classes()[k] || []; if(!list.length) return null;
    var left = list.filter(function(x){ return !(called[k] || []).includes(x); }); if(!left.length){ called[k] = []; left = list.slice(); }
    var who = left[Math.floor(Math.random() * left.length)]; (called[k] = called[k] || []).push(who);
    return say('Mời bạn ' + who + '!', 'Lớp ' + k + ': mời bạn ' + who + ' (' + called[k].length + '/' + list.length + ')', 'point', ['Gọi bạn khác', 'Chia lớp thành 4 nhóm']);
  }
  function groups(n){
    var k = findClassIn(n) || curClass(); if(!k) return null;
    var list = (classes()[k] || []).slice().sort(function(){ return Math.random() - 0.5; }), g = /(\d+)\s*nhom/.exec(n), G2 = Math.max(2, Math.min(g ? +g[1] : 4, list.length));
    var gs = []; for(var i=0;i<G2;i++) gs.push([]); list.forEach(function(x, i){ gs[i % G2].push(x); });
    return say('Mình đã chia lớp ' + k + ' thành ' + G2 + ' nhóm. ' + gs.map(function(x, i){ return 'Nhóm ' + (i + 1) + ': ' + x.join(', '); }).join('. ') + '.', gs.map(function(x, i){ return 'Nhóm ' + (i + 1) + ': ' + x.join(', '); }).join('\n'), 'celebrate', ['Chia lại', 'Gọi tên ngẫu nhiên']);
  }

  /* 11.5 Thời khóa biểu và giờ học */
  var DAYN = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  function tkbAll(){ return loadJ('mimi_tkb', []); }
  function parseTkb(text){
    var out = [], day = null;
    String(text).split(/\r?\n/).forEach(function(l){
      var t0 = l.trim(); if(!t0) return; var n0 = norm(t0);
      var md = /^(?:thu\s*(2|3|4|5|6|7|hai|ba|tu|nam|sau|bay)|t\s*([2-7])|chu nhat|cn)\b/.exec(n0);
      if(md){ var w = md[1] || md[2]; day = w ? ({hai:2, ba:3, tu:4, nam:5, sau:6, bay:7}[w] || +w) : 8; t0 = t0.replace(/^(?:thứ\s*\S+|t\s*[2-7]|chủ nhật|cn)\s*[:\-|\t]?\s*/i, ''); }
      if(day == null || !t0) return;
      t0.split(/\s*;\s*/).forEach(function(seg){
        var mp = /^(?:tiết|tiet)?\s*(\d{1,2})(?:\s*[:.\-|\t)]\s*|\s+)(.+)/i.exec(seg.trim()); if(mp) out.push({d:day, p:+mp[1], txt:mp[2].replace(/[|\t]+/g, ' ').replace(/\s+/g, ' ').trim()});
      });
    });
    return out;
  }
  function bells(){ return loadJ('mimi_bells', []); }
  function parseBells(text){ var b = []; String(text).replace(/(\d{1,2})\s*[=:]\s*(\d{1,2})[:h](\d{2})(?:\s*[-–]\s*(\d{1,2})[:h](\d{2}))?/g, function(_, p, h, m, h2, m2){ var s = +h * 60 + +m; b[+p] = {s:s, e:h2 ? +h2 * 60 + +m2 : s + 45}; }); return b; }
  function hm(x){ return Math.floor(x / 60) + ' giờ' + (x % 60 ? ' ' + x % 60 : ''); }
  function dayOf(n){
    var d = new Date().getDay(); d = d === 0 ? 8 : d + 1;
    if(/ngay mai/.test(n)) d = d === 8 ? 2 : d + 1; else if(/ngay kia|ngay mot/.test(n)) d = d >= 7 ? (d === 7 ? 2 : 3) : d + 2;
    var m = /\bthu\s*(2|3|4|5|6|7|hai|ba|tu|nam|sau|bay)\b|\bchu nhat\b/.exec(n); if(m) d = m[1] ? ({hai:2, ba:3, tu:4, nam:5, sau:6, bay:7}[m[1]] || +m[1]) : 8;
    return d;
  }
  function dayName(d){ return d === 8 ? 'Chủ nhật' : DAYN[d - 1]; }
  function schedule(n){
    var t = tkbAll(); if(!t.length) return say('Mình chưa có thời khóa biểu. Thầy cô vào Tùy chọn, mục Lớp học của tôi để nhập nhé.');
    var b = bells(), now = new Date(), mins = now.getHours() * 60 + now.getMinutes(), today = now.getDay() === 0 ? 8 : now.getDay() + 1;
    if(/\b(tiet nay|bay gio la tiet|dang tiet may|tiet sau|tiet tiep|tiet ke tiep|het tiet|con bao lau)\b/.test(n)){
      var tl = t.filter(function(x){ return x.d === today; }).sort(function(a, c){ return a.p - c.p; });
      if(!b.length) return say('Thầy cô nhập giờ vào từng tiết trong Tùy chọn thì mình mới biết đang là tiết mấy.');
      var curP = null, nextP = null;
      for(var p=1;p<b.length;p++){ if(!b[p]) continue; if(mins >= b[p].s && mins < b[p].e) curP = p; if(b[p].s > mins && nextP == null) nextP = p; }
      if(/tiet sau|tiet tiep|tiet ke tiep/.test(n)){ if(nextP == null) return say('Hôm nay không còn tiết nào nữa.'); var x = tl.filter(function(y){ return y.p === nextP; })[0]; return say('Tiết sau là tiết ' + nextP + ', vào lúc ' + hm(b[nextP].s) + (x ? ': ' + x.txt : ', thầy cô không có tiết') + '.'); }
      if(curP == null) return say('Bây giờ không trong giờ học' + (nextP != null ? '. Tiết ' + nextP + ' bắt đầu lúc ' + hm(b[nextP].s) : '') + '.');
      var xc = tl.filter(function(y){ return y.p === curP; })[0]; return say('Đang là tiết ' + curP + (xc ? ': ' + xc.txt : '') + '. Còn ' + (b[curP].e - mins) + ' phút nữa hết tiết.');
    }
    var d = dayOf(n), list = t.filter(function(x){ return x.d === d; }).sort(function(a, c){ return a.p - c.p; });
    if(!list.length) return say(dayName(d) + ' thầy cô không có tiết nào.', null, 'nod');
    return say(dayName(d) + ' có ' + list.length + ' tiết: ' + list.map(function(x){ return 'tiết ' + x.p + ', ' + x.txt; }).join('; ') + '.', dayName(d) + ':\n' + list.map(function(x){ return 'Tiết ' + x.p + ': ' + x.txt; }).join('\n'), 'explain', ['Ngày mai dạy gì?', 'Tiết sau là gì?']);
  }
  function bellAlert(){
    var b = bells(); if(!b.length) return null; var now = new Date(), mins = now.getHours() * 60 + now.getMinutes(), today = now.getDay() === 0 ? 8 : now.getDay() + 1;
    if(today === 8) return null;
    for(var p=1;p<b.length;p++){ if(b[p] && b[p].e === mins){ var nx = b[p + 1], x = tkbAll().filter(function(y){ return y.d === today && y.p === p + 1; })[0];
      return say('Hết tiết ' + p + ' rồi!' + (nx ? ' Tiết ' + (p + 1) + ' bắt đầu lúc ' + hm(nx.s) + (x ? ', ' + x.txt : '') + '.' : ''), null, 'wave'); } }
    return null;
  }
  root.MimiClass = {readFile:readFile, kbAll:kbAll, kbAdd:kbAdd, kbSave:kbSave, kbParse:kbParse, bankAll:bankAll, bankParse:bankParse, saveBank:function(l){ return saveJ('mimi_bank', l); },
    classes:classes, saveClasses:function(o){ return saveJ('mimi_classes', o); }, parseNames:parseNames, setCur:function(k){ store('mimi_curclass', k); }, curClass:curClass,
    tkbAll:tkbAll, parseTkb:parseTkb, saveTkb:function(l){ return saveJ('mimi_tkb', l); }, parseBells:parseBells, saveBells:function(b){ return saveJ('mimi_bells', b); }, bells:bells, bellAlert:bellAlert,
    backup:function(){ return JSON.stringify({kb:kbAll(), bank:bankAll(), classes:classes(), tkb:tkbAll(), bells:bells(), name:store('mimi_user') || ''}); },
    restore:function(s){ var o = JSON.parse(s); if(o.kb) saveJ('mimi_kb', o.kb); if(o.bank) saveJ('mimi_bank', o.bank); if(o.classes) saveJ('mimi_classes', o.classes); if(o.tkb) saveJ('mimi_tkb', o.tkb); if(o.bells) saveJ('mimi_bells', o.bells); return true; }};

  /* ======================= 10. BỘ NHẬN DẠNG CHỦ ĐỀ & ĐIỀU PHỐI HỘI THOẠI ======================= */
  var HELP = 'Mimi tự nhận ra chủ đề câu hỏi và trả lời. Toán học: tính toán, giải phương trình, công thức và tính diện tích, thể tích. Đời sống: thời tiết, giá vàng, tỷ giá, tin tức, âm lịch, ngày lễ. Lớp học: hẹn giờ, gọi học sinh ngẫu nhiên. Ngôn ngữ và quốc gia: dịch, học ngoại ngữ, thủ đô, tiền tệ, văn hóa. Sức khỏe: tập cổ vai gáy, hít thở, giấc ngủ, số khẩn cấp. Giải trí: kể chuyện, chuyện cười, đố vui. Câu hỏi khác, Mimi tự tra Wikipedia.';


  /* Nhóm kiến thức (menu) — trùng với nhóm chủ đề của bộ nhận dạng */
  var MENUS = [
    ['Trò chuyện', 'Mimi chào theo buổi, làm quen và nhớ tên bạn, hiểu câu hỏi tiếp nối như "còn ngày mai thì sao", và chủ động bắt chuyện khi lớp yên lặng.', ['Xin chào', 'Tên tôi là gì?', 'Bạn bao nhiêu tuổi?', 'Kể gì đi']],
    ['Toán học', 'Tính toán, giải phương trình, hệ phương trình, bất phương trình, đạo hàm, nguyên hàm, tích phân, giới hạn, thống kê, tổ hợp, ước và bội, công thức và chương trình Toán lớp 6 đến 12.', ['Giải phương trình x^2 - 5x + 6 = 0', 'Giải hệ 2x + y = 5 và x - y = 1', 'Đạo hàm của x^3 - 3x + 2', 'Trung bình của 7, 8, 9, 10', 'ƯCLN của 12 và 18', 'Toán lớp 9 học gì?']],
    ['Đời sống', 'Thời tiết, giá vàng, tỷ giá, tin tức, âm lịch và ngày lễ.', ['Thời tiết hôm nay', 'Giá vàng hôm nay', 'Tỷ giá đô la', 'Tin tức mới nhất', 'Âm lịch hôm nay', 'Còn mấy ngày nữa là Tết?']],
    ['Lớp học', 'Hẹn giờ làm bài, gọi học sinh ngẫu nhiên, tung đồng xu, mẹo học tập, động viên và khen ngợi.', ['Hẹn giờ 5 phút', 'Gọi học sinh từ 1 đến 40', 'Tung đồng xu', 'Mẹo học tập']],
    ['Ngôn ngữ & Thế giới', 'Dịch 14 thứ tiếng, từ điển Toán Việt – Anh, học câu cơ bản, thông tin 45 quốc gia và văn hóa từng nước.', ['Học tiếng Anh', 'Phân số tiếng Anh là gì?', 'Từ vựng Toán', 'Thủ đô của Úc', 'Văn hóa Nhật Bản', 'Ngôn ngữ phổ biến nhất']],
    ['Sức khỏe & Cảm xúc', 'Tập cổ vai gáy, hít thở thư giãn, giấc ngủ, tư thế ngồi, lắng nghe khi bạn buồn và số điện thoại khẩn cấp.', ['Bài tập cổ vai gáy', 'Bài tập hít thở', 'Mẹo ngủ ngon', 'Số khẩn cấp']],
    ['Giải trí', 'Kể chuyện, chuyện cười, đố vui, điều thú vị và danh ngôn.', ['Kể chuyện', 'Kể chuyện cười', 'Đố vui', 'Điều thú vị', 'Danh ngôn']],
    ['Kiến thức & Tra cứu', 'Hỏi bất cứ điều gì, Mimi tự tìm trên Wikipedia tiếng Việt và chỉ trả lời khi tìm được bài phù hợp.', ['Trái Đất là gì?', 'Ai phát minh ra bóng đèn?', 'Quang hợp']],
    ['An toàn & Hệ thống', 'Quyền riêng tư, giới hạn của Mimi và cách gọi trợ giúp khẩn cấp.', ['Bạn có ghi âm không?', 'Bạn có biết hết mọi thứ không?', 'Số khẩn cấp']]
  ];
  HELP = 'Mimi tự nhận ra chủ đề và trả lời theo 9 nhóm: ' + MENUS.map(function(m){ return m[0]; }).join(', ') + '. Bạn nói "menu kiến thức" để xem từng nhóm, hoặc cứ hỏi tự nhiên nhé.';

  /* Bảng chủ đề: [mã, tên, nhóm, chấm điểm, trả lời, cử chỉ, gợi ý] */
  function T2(id, name, score, run, act, follow){ return {id:id, name:name, score:score, run:run, act:act, follow:follow}; }
  var G = {};
  function group(name, list){ list.forEach(function(t){ G[t.id] = name; }); return list; }
  var X = /\bx\b|x\^|\dx|x\d|\bx\s*(?:binh phuong|lap phuong|mu)/;
  var TOPICS = [].concat(
    group('An toàn & Hệ thống', [
      T2('crisis', 'An toàn', function(c){ return (c.acc ? c.r(/tự tử|tự sát|muốn chết|không muốn sống|tự làm hại|tự hại bản thân|kết thúc cuộc đời/) : c.h(/\b(tu sat|muon chet|khong muon song|muon tu tu|dinh tu tu|nghi den tu tu|tu lam hai)\b/)) ? 100 : 0; },
        function(){ return say(CRISIS, null, 'empathy'); }),
      T2('hotline', 'Số khẩn cấp', function(c){ return c.h(/\b(so khan cap|so cap cuu|goi cap cuu|hotline|so dien thoai khan cap|bao chay|goi cong an|so cuu hoa)\b/) ? 40 : 0; }, function(){ return say(HOTLINE, null, 'explain'); }),
      T2('menu', 'Menu', function(c){ return menu(c.n, c.h) ? 35 : 0; }, function(c){ return menu(c.n, c.h); }),
      T2('help', 'Hướng dẫn', function(c){ return c.h(/\b(ban lam duoc gi|ban biet lam gi|ban giup duoc gi|chuc nang|huong dan su dung|mimi biet gi)\b/) ? 30 : 0; }, function(){ return say(HELP); }, 'wave', MENUS.map(function(m){ return m[0]; })),
      T2('system', 'Hệ thống', function(c){ return c.h(/\b(ghi am|luu giong|luu du lieu|thu am|bao mat|quyen rieng tu|biet het|biet moi thu|tin duoc khong)\b/) ? 30 : 0; }, function(c){ return system(c.n, c.h); })
    ]),
    group('Trò chuyện', [
      T2('call', 'Gọi Mimi', function(c){ return /^(mimi|mimi oi|oi mimi|ne mimi|alo|alo mimi)$/.test(c.n) ? 30 : 0; },
        function(){ return say(rnd(['Dạ, Mimi nghe đây' + callName() + '! Bạn cần gì nào?', 'Mimi đây! Bạn muốn hỏi gì nè?', 'Có Mimi! Mình giúp gì được cho bạn?'])); }, 'wave', ['Menu kiến thức', 'Thời tiết hôm nay', 'Kể chuyện cười'])
    ]),
    group('Toán học', [
      T2('system2', 'Hệ phương trình', function(c){ return c.h(/^(giai he|giai he phuong trinh)\b/) ? 42 : 0; }, function(c){ return system2(c.t); }, 'explain'),
      T2('ineq', 'Bất phương trình', function(c){ return c.h(/^(giai bat phuong trinh|giai bpt)\b/) ? 42 : 0; }, function(c){ return inequality(c.t); }, 'explain'),
      T2('solve', 'Phương trình', function(c){ return c.h(/^(giai phuong trinh|giai pt|tim x)\b/) ? 40 : 0; }, function(c){ return solve(c.t); }, 'explain', ['Công thức nghiệm bậc hai', 'Định lý Vi-ét']),
      T2('deriv', 'Đạo hàm', function(c){ return c.h(/\bdao ham\b/) && (X.test(c.n) || /\d/.test(c.n)) ? 39 : 0; }, function(c){ return derivative(c.t); }, 'explain', ['Công thức đạo hàm']),
      T2('antider', 'Nguyên hàm', function(c){ return c.h(/\bnguyen ham\b/) && X.test(c.n) ? 39 : 0; }, function(c){ return antiderivative(c.t); }, 'explain', ['Công thức nguyên hàm']),
      T2('integral', 'Tích phân', function(c){ return c.h(/\btich phan tu\b/) ? 40 : 0; }, function(c){ return integral(c.t); }, 'explain'),
      T2('limit', 'Giới hạn', function(c){ return c.h(/\bgioi han\b/) && c.h(/\bkhi x\b/) ? 40 : 0; }, function(c){ return limit(c.t); }, 'explain'),
      T2('parab', 'Parabol', function(c){ return c.h(/\b(dinh|truc doi xung)\b/) && c.h(/\b(parabol|do thi)\b|x\^2|x binh phuong/) ? 39 : 0; }, function(c){ return parabola(c.t); }, 'explain'),
      T2('stats', 'Thống kê', function(c){ return c.h(/\b(trung binh|trung vi|phuong sai|do lech chuan|mot cua|thong ke|khoang bien thien)\b/) && nums(c.t).length >= 2 ? 37 : 0; }, function(c){ return stats(c.t, c.n); }, 'explain', ['Công thức xác suất']),
      T2('combin', 'Tổ hợp', function(c){ return c.h(/\b(to hop|chinh hop|hoan vi|giai thua)\b/) && /\d/.test(c.n) ? 37 : 0; }, function(c){ return combin(c.t, c.n); }, 'explain', ['Công thức tổ hợp']),
      T2('arith', 'Số học', function(c){ return c.h(/\b(ucln|bcnn|uoc chung|boi chung|thua so nguyen to|so nguyen to|cac uoc|uoc cua|rut gon phan so|rut gon)\b/) && /\d/.test(c.n) ? 37 : 0; }, function(c){ return arith(c.t, c.n); }, 'explain'),
      T2('grade', 'Chương trình', function(c){ return c.h(/\b(lop|toan)\s*(6|7|8|9|10|11|12)\b/) && c.h(/\b(hoc gi|hoc nhung gi|chuong trinh|noi dung|gom nhung|co gi)\b/) ? 34 : 0; }, function(c){ return gradeInfo(c.n); }),
      T2('shape', 'Hình học', function(c){ return c.h(/\b(dien tich|chu vi|the tich)\b/) && /\d/.test(c.n) ? 38 : 0; }, function(c){ return shapeCalc(c.n); }),
      T2('formula', 'Công thức', function(c){ return c.h(/\b(cong thuc|dinh ly|dinh li|hang dang thuc|dien tich|the tich|chu vi|vi et|viet|pitago|luong giac|cap so|heron|thales|ta let|goc noi tiep|he thuc luong)\b/) ? 26 : 0; }, function(c){ return formula(c.n); }),
      T2('calc', 'Tính toán', function(c){ return (c.h(/^(tinh|calculate)\b/) || /^[\d\s.,+\-*/^()x×÷:=]+$/.test(c.t) || c.h(/\d.*\b(cong|tru|nhan|chia|binh phuong|lap phuong|mu)\b|\bcan\b.*\d|\d\s*(phan tram|%)/)) ? 24 : 0; }, function(c){ return calc(c.t); }, 'nod')
    ]),
    group('Đời sống', [
      T2('weather', 'Thời tiết', function(c){
          if(c.h(/\b(soi|nong chay|dong dac|co the nguoi|cua nuoc|cua sat|tuyet doi|kelvin|mat troi|be mat)\b/)) return 0;
          if(c.acc && !c.r(/thời tiết|nhiệt độ|dự báo|độ ẩm|mưa|nắng|nóng|lạnh|bao nhiêu độ|trời/)) return 0;
          return c.h(/\b(thoi tiet|du bao|do am|troi mua|co mua|mua khong|nang nong|troi nong|troi lanh|nhiet do|bao nhieu do|nong qua|lanh qua)\b/) ? 22 : 0; },
        function(c){ return weather(c.t, c.n); }, 'explain', ['Còn ngày mai thì sao?', 'Giá vàng hôm nay', 'Tin tức mới nhất']),
      T2('gold', 'Giá vàng', function(c){ return c.h(/\b(gia vang|vang sjc|vang nhan|vang mieng|vang 9999|vang the gioi)\b/) ? 30 : 0; }, function(){ return online(gold()); }, 'explain', ['Tỷ giá đô la', 'Tin tức mới nhất']),
      T2('exchange', 'Tỷ giá', function(c){ return c.h(/\b(ty gia|ti gia|gia do|gia usd|gia euro|doi tien|gia yen|gia te)\b/) || (findCur(c.n) && c.h(/\b(bang bao nhieu tien|la bao nhieu tien|doi duoc|doi ra|bao nhieu tien viet)\b/)) ? 30 : 0; },
        function(c){ return exchange(c.n); }, 'explain', ['Còn euro thì sao?', '100 đô bằng bao nhiêu tiền']),
      T2('news', 'Tin tức', function(c){ return c.h(/\b(tin tuc|tin moi|thoi su|ban tin|doc bao|co tin gi|chuyen gi dang xay ra)\b/) ? 28 : 0; }, function(){ return online(news()); }, 'explain', ['Thời tiết hôm nay', 'Giá vàng hôm nay']),
      T2('lunar', 'Âm lịch', function(c){ return c.h(/\b(am lich|lich am|ngay am|giao thua|ngay tet|tet nguyen dan)\b/) || (c.h(/\btet\b/) && c.h(/\b(con|bao nhieu ngay|may ngay|bao lau)\b/) && !c.h(/\b(tet duong|tet tay)\b/)) ? 30 : 0; },
        function(c){ return lunar(c.n); }, 'explain', ['Còn mấy ngày nữa là Tết?', 'Âm lịch hôm nay']),
      T2('holiday', 'Ngày lễ', function(c){ return c.h(/\b(con|bao nhieu ngay|may ngay|bao lau|la ngay nao|ngay may)\b/) && c.h(/\b(nha giao|giang sinh|noel|nam moi|quoc khanh|phu nu|thieu nhi|giai phong|lao dong|tet duong|tet tay)\b/) ? 30 : 0; },
        function(c){ return holiday(c.n); }, 'celebrate')
    ]),
    group('Lớp học', [
      T2('teachv', 'Dạy Mimi', function(c){ return /^(?:mimi ơi,?\s*)?(dạy mimi|mimi nhớ nhé|ghi nhớ|hãy nhớ|day mimi|ghi nho|hay nho)/i.test(c.t) ? 50 : 0; }, function(c){ return kbTeachVoice(c.t) || say('Thầy cô dạy Mimi theo mẫu: Dạy Mimi, câu hỏi … trả lời …', null, 'explain'); }),
      T2('kblist', 'Dạy Mimi', function(c){ return c.h(/\b(mimi da hoc (nhung )?gi|da day mimi (nhung )?gi|ban da hoc duoc gi|kho tri thuc)\b/) ? 40 : 0; },
        function(){ var l = kbAll(); return say(l.length ? 'Mimi đã được dạy ' + l.length + ' câu. Ví dụ: ' + l.slice(-3).map(function(x){ return x.q; }).join('; ') + '.' : 'Mimi chưa được dạy câu nào. Thầy cô nói: Dạy Mimi, câu hỏi … trả lời …', null, 'explain'); }),
      T2('taught', 'Thầy cô dạy', function(c){ var f = kbFind(c.n); if(!f) return 0; return f.sc >= 0.99 ? 48 : f.sc >= 0.75 ? 44 : f.sc >= 0.6 ? 23 : 0; },
        function(c){ var f = kbFind(c.n); return f ? say(f.item.a, null, 'explain') : null; }),
      T2('quiz', 'Đố bài', function(c){ return c.h(/\b(do bai|on tap|lam bai tap|cau hoi on tap|kiem tra bai|do cau|do \d+ cau|cho cau hoi|kiem tra kien thuc|do bai tiep)\b/) ? 36 : 0; }, function(c){ return quizStart(c.n); }),
      T2('callname', 'Gọi tên', function(c){ return curClass() && c.h(/\b(goi ten|goi mot ban|goi ban khac|goi hoc sinh|moi mot ban|goi ngau nhien|goi ai)\b/) && !c.h(/\btu \d+ (den|toi) \d+\b/) ? 33 : 0; }, function(c){ return callStudent(c.n); }),
      T2('groups', 'Chia nhóm', function(c){ return curClass() && (c.h(/\bchia\b.*\bnhom\b/) || c.h(/^chia lai$/)) ? 33 : 0; }, function(c){ return groups(c.n); }),
      T2('setclass', 'Lớp hiện tại', function(c){ return c.h(/\b(chon lop|chuyen sang lop|doi sang lop|day lop)\b/) && findClassIn(c.n) ? 34 : (c.h(/\b(lop hien tai|dang chon lop)\b/) ? 34 : 0); },
        function(c){ var k = findClassIn(c.n); if(k){ store('mimi_curclass', k); called[k] = []; return say('Đã chọn lớp ' + k + ', có ' + classes()[k].length + ' học sinh.', null, 'nod', ['Gọi tên ngẫu nhiên', 'Chia lớp thành 4 nhóm']); } var cc = curClass(); return say(cc ? 'Lớp đang chọn là ' + cc + '.' : 'Thầy cô chưa nạp danh sách lớp nào.'); }),
      T2('roster', 'Sĩ số', function(c){ return findClassIn(c.n) && c.h(/\b(bao nhieu hoc sinh|si so|may hoc sinh|bao nhieu ban)\b/) ? 34 : 0; }, function(c){ var k = findClassIn(c.n); return say('Lớp ' + k + ' có ' + classes()[k].length + ' học sinh.'); }),
      T2('tkb', 'Thời khóa biểu', function(c){ return c.h(/\b(thoi khoa bieu|day gi|day lop nao|co tiet|tiet sau|tiet nay|bay gio la tiet|dang tiet may|het tiet|lich day|tiet tiep)\b/) ? 34 : 0; }, function(c){ return schedule(c.n); }),
      T2('timer', 'Hẹn giờ', function(c){ return c.h(/\b(hen gio|dat gio|bam gio|dem nguoc|nhac toi sau|bao thuc sau)\b/) ? 34 : 0; }, function(c){ return timer(c.n); }, 'nod', ['Hủy hẹn giờ']),
      T2('random', 'Gọi ngẫu nhiên', function(c){ return c.h(/\b(tung dong xu|tung xu|xuc xac|so ngau nhien|chon so|boc tham|goi ban so|goi so|goi hoc sinh|chon ngau nhien)\b/) ? 30 : 0; },
        function(c){ return random(c.n); }, 'celebrate', ['Nữa đi', 'Tung đồng xu']),
      T2('cheer', 'Động viên', function(c){ return c.h(/\b(lam sai|bi sai|kho qua|khong hieu bai|khong lam duoc|diem kem|bi diem thap)\b/) && !c.h(/\b(ban sai|mimi sai)\b/) ? 27 : 0; }, function(){ return say(rnd(CHEER), null, 'encourage'); }),
      T2('praise', 'Khen ngợi', function(c){ return c.h(/\b(lam dung roi|duoc 10 diem|duoc diem cao|diem 10|thi do|da xong bai|lam xong roi)\b/) ? 27 : 0; }, function(){ return say(rnd(PRAISE), null, 'celebrate'); }),
      T2('tips', 'Mẹo học tập', function(c){ return c.h(/\b(meo hoc|cach hoc|hoc gioi|on thi|lam bai kiem tra|bi quyet hoc)\b/) ? 26 : 0; }, function(){ return say(rnd(TIPS)); }, 'explain', ['Nữa đi', 'Bài tập hít thở'])
    ]),
    group('Ngôn ngữ & Thế giới', [
      T2('dict', 'Từ điển Toán', function(c){ return dictLookup(c.t, c.n) ? 34 : 0; }, function(c){ return dictLookup(c.t, c.n); }, 'explain', ['Từ vựng Toán', 'Học tiếng Anh']),
      T2('translate', 'Dịch thuật', function(c){ return c.h(/^(dich|phien dich|translate|traduis|traduce|ubersetze|terjemahkan)\b/) || c.h(/\btieng\s+[a-z]+(\s+[a-z]+)?\s+(la gi|noi the nao|noi sao)$/) ? 32 : 0; }, function(c){ return translate(c.t); }, 'explain'),
      T2('learn', 'Học ngoại ngữ', function(c){ return c.h(/\b(hoc tieng|day toi tieng|day minh tieng|day em tieng|luyen tieng|cau co ban tieng|cau thong dung tieng)\b/) ? 32 : 0; }, function(c){ return learn(c.n, c.h); }),
      T2('langinfo', 'Ngôn ngữ', function(c){ return langFacts(c.n, c.h) ? 29 : 0; }, function(c){ return langFacts(c.n, c.h); }),
      T2('country', 'Quốc gia', function(c){ return findCountry(c.n) && c.h(/\b(thu do|tien gi|dung tien|don vi tien|tien te|dong tien|ma vung|dau so|ma dien thoai|ma quoc gia|noi tieng gi|dung tieng gi|ngon ngu|tieng gi|chau nao|chau luc|thuoc chau|may gio|gio o|gio ben|mui gio|van hoa|phong tuc|kieng ky|kieng gi|nghi thuc|chao hoi|cu chi|giao tiep|luu y khi den|can biet khi den|thong tin ve|gioi thieu ve|gioi thieu nuoc|cho biet ve|tim hieu ve)\b/) ? 31 : 0; },
        function(c){ return country(c.n, c.h); })
    ]),
    group('Sức khỏe & Cảm xúc', [
      T2('neck', 'Cổ vai gáy', function(c){ return (c.acc ? c.r(/đau cổ|mỏi cổ|cổ vai gáy|vai gáy|đau vai|giãn cơ|tập cổ|cứng cổ/) : c.h(/\b(dau co|moi co|vai gay|gian co|tap co|cung co)\b/) && !c.h(/\bdau co (dat|chung khoan|tien|vang|nha)\b/)) ? 33 : 0; }, function(){ return neck(); }),
      T2('breathe', 'Hít thở', function(c){ return c.h(/\b(hit tho|tap tho|thien dinh|thu gian|binh tinh lai)\b/) ? 33 : 0; }, function(){ return breathe(); }),
      T2('sad', 'Cảm xúc', function(c){
          if(c.h(/\b(buon ngu|buon cuoi|buon non|buon ban|buon lau)\b/)) return 0;
          return (c.acc ? c.r(/buồn quá|tôi buồn|em buồn|mình buồn|thấy buồn|áp lực|căng thẳng|stress|lo lắng|chán quá|mệt mỏi quá|mệt quá|cô đơn|tủi thân/) : c.h(/\b(buon qua|toi buon|em buon|minh buon|thay buon|ap luc|cang thang|stress|lo lang|chan qua|met moi qua|met qua|co don)\b/)) ? 31 : 0; },
        function(){ return say(rnd(SAD), null, 'empathy', ['Bài tập hít thở', 'Kể chuyện cười', 'Danh ngôn']); }),
      T2('sleep', 'Giấc ngủ', function(c){ return c.h(/\b(mat ngu|kho ngu|meo ngu ngon|ngu khong duoc|ngu bao nhieu)\b/) ? 30 : 0; }, function(){ return say(SLEEP, null, 'calm'); }),
      T2('posture', 'Tư thế', function(c){ return c.h(/\b(tu the ngoi|ngoi dung|ngoi may tinh|gu lung)\b/) ? 30 : 0; }, function(){ return say(POSTURE, null, 'explain'); }),
      T2('water', 'Dinh dưỡng', function(c){ return c.h(/\b(uong nuoc|uong bao nhieu nuoc|dinh duong|an uong lanh manh|an gi cho khoe)\b/) ? 30 : 0; }, function(){ return say(WATER, null, 'explain'); }),
      T2('symptom', 'Triệu chứng', function(c){ return (c.acc ? c.r(/đau đầu|bị sốt|sốt cao|đau bụng|bị ho|đau họng|mỏi mắt|đau mắt/) : c.h(/\b(dau dau|bi sot|sot cao|dau bung|bi ho|dau hong|moi mat|dau mat)\b/)) ? 30 : 0; },
        function(c){ var sy = symptom(c.n); return sy ? say(sy, null, 'empathy') : null; })
    ]),
    group('Giải trí', [
      T2('answer', 'Đáp án', function(c){ return lastRiddle && c.h(/\b(dap an|dap so|giai do|tra loi la gi|la gi vay)\b/) ? 36 : 0; },
        function(){ var a = 'Đáp án: ' + lastRiddle[1]; lastRiddle = null; return say(a); }, 'celebrate', ['Đố vui tiếp', 'Kể chuyện cười']),
      T2('riddle', 'Đố vui', function(c){ return c.h(/\b(do vui|cau do|do minh|do toi|do em|do meo|cau hoi vui)\b/) ? 30 : 0; },
        function(){ lastRiddle = rnd(RIDDLES); return say(lastRiddle[0] + ' Bạn nghĩ xong thì hỏi mình: đáp án là gì.'); }, 'think', ['Đáp án là gì?']),
      T2('joke', 'Chuyện cười', function(c){ return c.h(/\b(chuyen cuoi|ke chuyen vui|ke chuyen cuoi|cho minh cuoi|lam minh cuoi|noi gi vui|buon cuoi)\b/) ? 30 : 0; }, function(){ return say(rnd(JOKES)); }, 'laugh', ['Nữa đi', 'Đố vui']),
      T2('story', 'Kể chuyện', function(c){ return c.h(/\b(ke chuyen|ke mot cau chuyen|nghe chuyen|truyen co tich)\b/) && !c.h(/\b(cuoi|vui)\b/) ? 29 : 0; },
        function(){ return say(rnd(STORIES), null, 'explain', ['Nữa đi', 'Đố vui', 'Kể chuyện cười']); }),
      T2('quote', 'Danh ngôn', function(c){ return c.h(/\b(danh ngon|cau noi hay|dong luc|truyen cam hung|tuc ngu|ca dao)\b/) ? 28 : 0; }, function(){ return say(rnd(QUOTES)); }, 'nod', ['Nữa đi', 'Mẹo học tập']),
      T2('fact', 'Điều thú vị', function(c){ return c.h(/\b(su that thu vi|dieu thu vi|kien thuc vui|fun fact)\b/) ? 28 : 0; }, function(){ return say('Bạn có biết: ' + rnd(FACTS)); }, 'surprise', ['Nữa đi'])
    ]),
    group('Kiến thức & Tra cứu', [
      T2('wiki', 'Wikipedia', function(c){ var w = wikiTopic(c.t, c.n); return w && w.length >= 2 ? 12 : 0; }, function(c){ return wiki(wikiTopic(c.t, c.n)); }, 'explain')
    ])
  );
  function label(tp){ if(tp.id === 'menu') return 'Menu kiến thức'; if(tp.id === 'help') return 'Hướng dẫn'; var g = G[tp.id]; return g && g !== tp.name ? g + ' › ' + tp.name : tp.name; }

  function tag(pr, tp, c){ return pr.then(function(r){ if(r){ r.topic = r.topic || label(tp); if(!r.act) r.act = tp.act || null; if(!r.follow) r.follow = tp.follow || null; remember(tp.id, c, r); } return r; }); }
  function classify(raw){
    var t = String(raw || '').trim(), n = norm(t).replace(/^(mimi oi|oi mimi|ne mimi)\s+/, '') || norm(t), R = lower(t);
    var c = {t:t, n:n, R:R, acc:VI_MARK.test(t), h:function(re){ return re.test(n); }, r:function(re){ return re.test(R); }};
    var list = [];
    TOPICS.forEach(function(tp, i){ var sc = 0; try { sc = tp.score(c) || 0; } catch(e){} if(sc > 0) list.push({tp:tp, sc:sc, i:i}); });
    list.sort(function(a, b){ return b.sc - a.sc || a.i - b.i; });
    return {c:c, list:list};
  }
  var UNKNOWN_RE = /^(Mình nghe chưa rõ|I did not get|我没听懂|よくわかりません|잘 이해하지|Je n'ai pas compris|No lo entendí|Das habe ich nicht|Aku belum paham|Я не понял|لم أفهم|मैं समझ नहीं|Não entendi|ฉันยังไม่เข้าใจ)/;
  function conv(r, name){ r.topic = r.topic || 'Trò chuyện' + (name ? ' › ' + name : ''); return r; }
  function match(raw, depth){
    var t = String(raw || '').trim(); if(!t) return null;
    var k = classify(t), c = k.c, top = k.list[0];
    // 1) An toàn luôn ưu tiên
    if(top && top.sc >= 100) return tag(P(top.tp.run(c)), top.tp, c);
    // 1b) Đang đố bài: nhận câu trả lời A/B/C/D, Đúng/Sai, Bỏ qua…
    if(QZ){ var qa = quizAnswer(c); if(qa){ qa.topic = 'Lớp học › Đố bài'; CTX.last = {id:'quiz', t:t}; CTX.lastAnswer = qa.parts[0].text; return P(qa); } }
    // 2) Trả lời lời mời đang chờ, giới thiệu tên, câu hỏi tiếp nối
    if(!depth){
      if(CTX.pending && CTX.pending.type === 'name'){ var brk = root.MimiBrain && root.MimiBrain.respond(t); if((top && top.sc >= 20) || (brk && !UNKNOWN_RE.test(brk.show)) || chat(c)) CTX.pending = null; }
      var pr = pendingReply(c);
      if(pr && pr.redo) return match(pr.redo, 1);
      if(pr && (!top || top.sc < 20)) return P(conv(pr, 'Làm quen'));
      var si = selfIntro(c); if(si) return P(conv(si, 'Làm quen'));
      var fu = followUp(c); if(fu && fu.redo) return match(fu.redo, 1);
    }
    // 3) Trò chuyện thường ngày
    if(!top || top.sc < 30){ var ch = chat(c); if(ch){ CTX.last = {id:'chat', t:t}; CTX.lastAnswer = ch.show; return P(conv(ch)); } }
    // 4) Chủ đề kiến thức: thử lần lượt theo điểm
    for(var j=0;j<k.list.length;j++){
      var tp = k.list[j].tp, out = null;
      try { out = tp.run(c); } catch(e){ out = null; }
      if(out) return tag(out && out.then ? out : P(out), tp, c);
    }
    // 5) Không thuộc chủ đề nào: trò chuyện cơ bản, rồi tự tra cứu
    var B = root.MimiBrain;
    if(B){
      var br = B.respond(t), unknown = br && UNKNOWN_RE.test(br.show);
      if(br && !unknown){ CTX.last = {id:'brain', t:t}; CTX.lastAnswer = br.parts && br.parts[0] ? br.parts[0].text : br.show; return null; }
      if(B.detect(t) === 'vi' || c.acc){
        var au = autoAnswer(t);
        if(au) return au.then(function(r){ if(r){ r.topic = r.act === 'shrug' ? 'Chưa rõ' : 'Kiến thức & Tra cứu › Tự tra cứu'; CTX.last = {id:'auto', t:t}; CTX.lastAnswer = r.show; return r; } var u = br || say('Mình chưa biết câu này.'); u.act = 'shrug'; u.topic = 'Chưa rõ'; return u; });
      }
    }
    return null;
  }

  root.MimiSmart = {bellAlert:bellAlert, match:match, classify:classify, opening:opening, nudge:nudge, ctx:CTX, dictSize:function(){ return MATHDICT.length; }, topics:function(){ return TOPICS.map(function(x){ return x.id + ':' + x.name; }); }, toLunar:toLunar, nextTet:nextTet, setCity:function(c){ store('mimi_city', c || ''); }, getCity:homeName, _calc:calc, _solve:solve};
})(typeof window !== 'undefined' ? window : globalThis);
