/* ===== Mimi thông minh: thời tiết, giá vàng, tỷ giá, tin tức, kiến thức, âm lịch, toán, hẹn giờ, giải trí ===== */
(function(root){
  'use strict';
  function norm(s){
    return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d')
      .replace(/[^\p{L}\p{N}\s.,+\-*/^()%=×÷:]/gu,' ').replace(/\s+/g,' ').trim();
  }
  function say(text, show, act, follow){ return {lang:'vi', parts:[{text:text, lang:'vi'}], show:show || text, act:act || null, follow:follow || null}; }
  function P(v){ return Promise.resolve(v); }
  function rnd(a){ return a[Math.floor(Math.random() * a.length)]; }
  function fmt(n, d){ return Number(n).toLocaleString('vi-VN', {maximumFractionDigits: d == null ? 2 : d}); }
  function store(k, v){ try { if(v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch(e){ return null; } }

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
      var fn = {sqrt:Math.sqrt, sin:function(x){ return Math.sin(x * PI / 180); }, cos:function(x){ return Math.cos(x * PI / 180); }, tan:function(x){ return Math.tan(x * PI / 180); }, abs:Math.abs, ln:Math.log, log:Math.log10}[t];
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

  /* ---------- Giải trí & học tập (nội dung offline) ---------- */
  var JOKES = [
    'Thầy hỏi: Vì sao số 6 sợ số 7? Trò đáp: Vì 7 ăn 9, à nhầm, vì bảy tám chín!',
    'Học sinh hỏi: Thưa thầy, em không làm bài tập mà thầy có phạt em không? Thầy: Không, thầy không phạt người không làm gì cả. Học sinh: Dạ, vậy em không làm bài tập ạ!',
    'Cây bút chì nói với cục tẩy: Cảm ơn cậu đã luôn xóa đi lỗi lầm của tớ. Cục tẩy đáp: Không có gì, tớ chỉ thấy mình ngày càng gầy đi thôi.',
    'Tại sao cuốn sách Toán lúc nào cũng buồn? Vì nó có quá nhiều vấn đề!',
    'Mẹ hỏi: Hôm nay ở trường con học được gì? Con: Dạ, con học được là ngày mai phải học tiếp ạ.',
    'Hình tam giác nói với hình tròn: Cậu sống vô nghĩa quá, chẳng có góc cạnh gì cả!'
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

  var HELP = 'Mimi tự nhận ra chủ đề câu hỏi và trả lời. Toán học: tính toán, giải phương trình, công thức và tính diện tích, thể tích. Đời sống: thời tiết, giá vàng, tỷ giá, tin tức, âm lịch, ngày lễ. Lớp học: hẹn giờ, gọi học sinh ngẫu nhiên. Ngôn ngữ và quốc gia: dịch, học ngoại ngữ, thủ đô, tiền tệ, văn hóa. Sức khỏe: tập cổ vai gáy, hít thở, giấc ngủ, số khẩn cấp. Giải trí: kể chuyện, chuyện cười, đố vui. Câu hỏi khác, Mimi tự tra Wikipedia.';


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

  /* ---------- Giải trí: kể chuyện ---------- */
  var STORIES = [
    'Ngày xưa, có một chú kiến nhỏ mỗi ngày tha từng hạt gạo về tổ. Châu chấu cười: mùa hè vui thế, lo làm gì. Đến mùa đông, châu chấu đói run, còn kiến có kho lương đầy. Kiến chia cho châu chấu một ít và nói: chăm chỉ hôm nay là no ấm ngày mai. Bài học: hãy chuẩn bị từ sớm.',
    'Có một cậu bé rất ghét môn Toán. Một hôm cậu đi chợ giúp mẹ, tính sai tiền nên bị thiếu. Từ đó cậu nhờ thầy dạy lại phép nhân. Cuối năm cậu được điểm cao và còn giúp mẹ tính tiền nhanh như máy. Bài học: kiến thức nào cũng có ích trong cuộc sống.',
    'Một chú rùa và một chú thỏ thi chạy. Thỏ chạy nhanh nên ngủ quên giữa đường. Rùa chậm nhưng không dừng lại, cuối cùng về đích trước. Bài học: chậm mà chắc, kiên trì sẽ thành công.',
    'Có một robot nhỏ tên Mimi sống ở cù lao giữa sông Hậu. Mỗi sáng, Mimi chào các bạn học sinh đi học bằng đò. Một hôm trời mưa to, Mimi báo trước thời tiết để các bạn mang áo mưa. Từ đó ai cũng quý Mimi. Bài học: giúp đỡ người khác làm mình vui hơn.'
  ];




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


  /* ---------- Bộ chọn ý định ---------- */
  /* =====================================================================
     BỘ NHẬN DẠNG CHỦ ĐỀ: chấm điểm mọi chủ đề, chọn chủ đề điểm cao nhất,
     nếu không trả lời được thì thử chủ đề kế tiếp, cuối cùng tự tra cứu.
     Nhóm: An toàn → Hệ thống → Toán học → Đời sống (thời tiết, vàng, tỷ giá,
     tin tức, lịch) → Lớp học → Ngôn ngữ & Quốc gia → Sức khỏe → Học tập →
     Giải trí → Kiến thức (Wikipedia) → Trò chuyện.
     ===================================================================== */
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

  /* Bảng chủ đề. score(c) trả về điểm (0 = không thuộc), run(c) trả về câu trả lời hoặc null */
  function T2(id, name, score, run, act, follow){ return {id:id, name:name, score:score, run:run, act:act, follow:follow}; }
  var TOPICS = [
    // --- An toàn ---
    T2('crisis', 'An toàn', function(c){ return (c.acc ? c.r(/tự tử|tự sát|muốn chết|không muốn sống|tự làm hại|tự hại bản thân|kết thúc cuộc đời/) : c.h(/\b(tu sat|muon chet|khong muon song|muon tu tu|dinh tu tu|nghi den tu tu|tu lam hai)\b/)) ? 100 : 0; },
      function(){ return say(CRISIS, null, 'empathy'); }),
    T2('hotline', 'An toàn', function(c){ return c.h(/\b(so khan cap|so cap cuu|goi cap cuu|hotline|so dien thoai khan cap|bao chay|goi cong an|so cuu hoa)\b/) ? 40 : 0; },
      function(){ return say(HOTLINE, null, 'explain'); }),
    // --- Hệ thống ---
    T2('menu', 'Menu', function(c){ return menu(c.n, c.h) ? 35 : 0; }, function(c){ return menu(c.n, c.h); }),
    T2('help', 'Hướng dẫn', function(c){ return c.h(/\b(ban lam duoc gi|ban biet lam gi|ban giup duoc gi|chuc nang|huong dan su dung|mimi biet gi)\b/) ? 30 : 0; },
      function(){ return say(HELP); }, 'wave', ['Menu kiến thức', 'Thời tiết hôm nay', 'Giá vàng hôm nay', 'Đố vui']),
    T2('system', 'Hệ thống', function(c){ return c.h(/\b(ghi am|luu giong|luu du lieu|thu am|bao mat|quyen rieng tu|biet het|biet moi thu|tin duoc khong)\b/) ? 30 : 0; }, function(c){ return system(c.n, c.h); }),
    T2('call', 'Trò chuyện', function(c){ return /^(mimi|mimi oi|oi mimi|ne mimi|alo|alo mimi)$/.test(c.n) ? 30 : 0; },
      function(){ return say(rnd(['Dạ, Mimi nghe đây! Bạn cần gì nào?', 'Mimi đây! Bạn muốn hỏi gì nè?', 'Có Mimi! Mình giúp gì được cho bạn?'])); }, 'wave', ['Menu kiến thức', 'Thời tiết hôm nay', 'Kể chuyện cười']),
    // --- Toán học ---
    T2('solve', 'Toán học', function(c){ return c.h(/^(giai phuong trinh|giai pt|tim x)\b/) ? 40 : 0; }, function(c){ return solve(c.t); }, 'explain', ['Công thức nghiệm bậc hai', 'Định lý Vi-ét']),
    T2('shape', 'Toán học', function(c){ return c.h(/\b(dien tich|chu vi|the tich)\b/) && /\d/.test(c.n) ? 38 : 0; }, function(c){ return shapeCalc(c.n); }),
    T2('formula', 'Toán học', function(c){ return c.h(/\b(cong thuc|dinh ly|dinh li|hang dang thuc|dien tich|the tich|chu vi|vi et|viet|pitago|luong giac)\b/) ? 26 : 0; }, function(c){ return formula(c.n); }),
    T2('calc', 'Toán học', function(c){ return (c.h(/^(tinh|calculate)\b/) || /^[\d\s.,+\-*/^()x×÷:=]+$/.test(c.t) || c.h(/\d.*\b(cong|tru|nhan|chia|binh phuong|lap phuong|mu)\b|\bcan\b.*\d|\d\s*(phan tram|%)/)) ? 24 : 0; }, function(c){ return calc(c.t); }, 'nod'),
    // --- Đời sống ---
    T2('weather', 'Thời tiết', function(c){
        if(c.h(/\b(soi|nong chay|dong dac|co the nguoi|cua nuoc|cua sat|tuyet doi|kelvin|mat troi|be mat)\b/)) return 0;
        if(c.acc && !c.r(/thời tiết|nhiệt độ|dự báo|độ ẩm|mưa|nắng|nóng|lạnh|bao nhiêu độ|trời/)) return 0;
        return c.h(/\b(thoi tiet|du bao|do am|troi mua|co mua|mua khong|nang nong|troi nong|troi lanh|nhiet do|bao nhieu do|nong qua|lanh qua)\b/) ? 22 : 0; },
      function(c){ return weather(c.t, c.n); }, 'explain', ['Thời tiết ngày mai', 'Giá vàng hôm nay', 'Tin tức mới nhất']),
    T2('gold', 'Giá vàng', function(c){ return c.h(/\b(gia vang|vang sjc|vang nhan|vang mieng|vang 9999|vang the gioi)\b/) ? 30 : 0; }, function(){ return online(gold()); }, 'explain', ['Tỷ giá đô la', 'Tin tức mới nhất']),
    T2('exchange', 'Tỷ giá', function(c){ return c.h(/\b(ty gia|ti gia|gia do|gia usd|gia euro|doi tien|gia yen|gia te)\b/) || (findCur(c.n) && c.h(/\b(bang bao nhieu tien|la bao nhieu tien|doi duoc|doi ra|bao nhieu tien viet)\b/)) ? 30 : 0; },
      function(c){ return exchange(c.n); }, 'explain', ['Giá vàng hôm nay', '100 đô bằng bao nhiêu tiền']),
    T2('news', 'Tin tức', function(c){ return c.h(/\b(tin tuc|tin moi|thoi su|ban tin|doc bao|co tin gi|chuyen gi dang xay ra)\b/) ? 28 : 0; }, function(){ return online(news()); }, 'explain', ['Thời tiết hôm nay', 'Giá vàng hôm nay']),
    T2('lunar', 'Âm lịch', function(c){ return c.h(/\b(am lich|lich am|ngay am|giao thua|ngay tet|tet nguyen dan)\b/) || (c.h(/\btet\b/) && c.h(/\b(con|bao nhieu ngay|may ngay|bao lau)\b/) && !c.h(/\b(tet duong|tet tay)\b/)) ? 30 : 0; },
      function(c){ return lunar(c.n); }, 'explain', ['Còn mấy ngày nữa là Tết?', 'Âm lịch hôm nay']),
    T2('holiday', 'Ngày lễ', function(c){ return c.h(/\b(con|bao nhieu ngay|may ngay|bao lau|la ngay nao|ngay may)\b/) && c.h(/\b(nha giao|giang sinh|noel|nam moi|quoc khanh|phu nu|thieu nhi|giai phong|lao dong|tet duong|tet tay)\b/) ? 30 : 0; },
      function(c){ return holiday(c.n); }, 'celebrate'),
    // --- Lớp học ---
    T2('timer', 'Hẹn giờ', function(c){ return c.h(/\b(hen gio|dat gio|bam gio|dem nguoc|nhac toi sau|bao thuc sau)\b/) ? 34 : 0; }, function(c){ return timer(c.n); }, 'nod', ['Hủy hẹn giờ']),
    T2('random', 'Lớp học', function(c){ return c.h(/\b(tung dong xu|tung xu|xuc xac|so ngau nhien|chon so|boc tham|goi ban so|goi so|goi hoc sinh|chon ngau nhien)\b/) ? 30 : 0; },
      function(c){ return random(c.n); }, 'celebrate', ['Gọi học sinh từ 1 đến 40', 'Tung đồng xu']),
    // --- Ngôn ngữ & Quốc gia ---
    T2('translate', 'Dịch thuật', function(c){ return c.h(/^(dich|phien dich|translate|traduis|traduce|ubersetze|terjemahkan)\b/) || c.h(/\btieng\s+[a-z]+(\s+[a-z]+)?\s+(la gi|noi the nao|noi sao)$/) ? 32 : 0; },
      function(c){ return translate(c.t); }, 'explain'),
    T2('learn', 'Ngôn ngữ', function(c){ return c.h(/\b(hoc tieng|day toi tieng|day minh tieng|day em tieng|luyen tieng|cau co ban tieng|cau thong dung tieng)\b/) ? 32 : 0; }, function(c){ return learn(c.n, c.h); }),
    T2('langinfo', 'Ngôn ngữ', function(c){ return langFacts(c.n, c.h) ? 29 : 0; }, function(c){ return langFacts(c.n, c.h); }),
    T2('country', 'Quốc gia', function(c){ return findCountry(c.n) && c.h(/\b(thu do|tien gi|dung tien|don vi tien|tien te|dong tien|ma vung|dau so|ma dien thoai|ma quoc gia|noi tieng gi|dung tieng gi|ngon ngu|tieng gi|chau nao|chau luc|thuoc chau|may gio|gio o|gio ben|mui gio|van hoa|phong tuc|kieng ky|kieng gi|nghi thuc|chao hoi|cu chi|giao tiep|luu y khi den|can biet khi den|thong tin ve|gioi thieu ve|gioi thieu nuoc|cho biet ve|tim hieu ve)\b/) ? 31 : 0; },
      function(c){ return country(c.n, c.h); }),
    // --- Sức khỏe ---
    T2('neck', 'Sức khỏe', function(c){ return (c.acc ? c.r(/đau cổ|mỏi cổ|cổ vai gáy|vai gáy|đau vai|giãn cơ|tập cổ|cứng cổ/) : c.h(/\b(dau co|moi co|vai gay|gian co|tap co|cung co)\b/) && !c.h(/\bdau co (dat|chung khoan|tien|vang|nha)\b/)) ? 33 : 0; }, function(){ return neck(); }),
    T2('breathe', 'Sức khỏe', function(c){ return c.h(/\b(hit tho|tap tho|thien dinh|thu gian|binh tinh lai)\b/) ? 33 : 0; }, function(){ return breathe(); }),
    T2('sad', 'Cảm xúc', function(c){
        if(c.h(/\b(buon ngu|buon cuoi|buon non|buon ban|buon lau)\b/)) return 0;
        return (c.acc ? c.r(/buồn quá|tôi buồn|em buồn|mình buồn|thấy buồn|áp lực|căng thẳng|stress|lo lắng|chán quá|mệt mỏi quá|mệt quá|cô đơn|tủi thân/) : c.h(/\b(buon qua|toi buon|em buon|minh buon|thay buon|ap luc|cang thang|stress|lo lang|chan qua|met moi qua|met qua|co don)\b/)) ? 31 : 0; },
      function(){ return say(rnd(SAD), null, 'empathy', ['Bài tập hít thở', 'Kể chuyện cười', 'Danh ngôn']); }),
    T2('sleep', 'Sức khỏe', function(c){ return c.h(/\b(mat ngu|kho ngu|ngu ngon|ngu khong duoc|ngu bao nhieu)\b/) ? 30 : 0; }, function(){ return say(SLEEP, null, 'calm'); }),
    T2('posture', 'Sức khỏe', function(c){ return c.h(/\b(tu the ngoi|ngoi dung|ngoi may tinh|gu lung)\b/) ? 30 : 0; }, function(){ return say(POSTURE, null, 'explain'); }),
    T2('water', 'Sức khỏe', function(c){ return c.h(/\b(uong nuoc|uong bao nhieu nuoc|dinh duong|an uong lanh manh|an gi cho khoe)\b/) ? 30 : 0; }, function(){ return say(WATER, null, 'explain'); }),
    T2('symptom', 'Sức khỏe', function(c){ return (c.acc ? c.r(/đau đầu|bị sốt|sốt cao|đau bụng|bị ho|đau họng|mỏi mắt|đau mắt/) : c.h(/\b(dau dau|bi sot|sot cao|dau bung|bi ho|dau hong|moi mat|dau mat)\b/)) ? 30 : 0; },
      function(c){ var sy = symptom(c.n); return sy ? say(sy, null, 'empathy') : null; }),
    // --- Học tập ---
    T2('cheer', 'Học tập', function(c){ return c.h(/\b(lam sai|bi sai|kho qua|khong hieu bai|khong lam duoc|diem kem|bi diem thap)\b/) ? 27 : 0; }, function(){ return say(rnd(CHEER), null, 'encourage'); }),
    T2('praise', 'Học tập', function(c){ return c.h(/\b(lam dung roi|duoc 10 diem|duoc diem cao|diem 10|thi do|da xong bai|lam xong roi)\b/) ? 27 : 0; }, function(){ return say(rnd(PRAISE), null, 'celebrate'); }),
    T2('tips', 'Học tập', function(c){ return c.h(/\b(meo hoc|cach hoc|hoc gioi|on thi|lam bai kiem tra|bi quyet hoc)\b/) ? 26 : 0; }, function(){ return say(rnd(TIPS)); }, 'explain', ['Mẹo học tập khác', 'Bài tập hít thở']),
    // --- Giải trí ---
    T2('answer', 'Giải trí', function(c){ return lastRiddle && c.h(/\b(dap an|dap so|giai do|tra loi la gi|la gi vay)\b/) ? 36 : 0; },
      function(){ var a = 'Đáp án: ' + lastRiddle[1]; lastRiddle = null; return say(a); }, 'celebrate', ['Đố vui tiếp', 'Kể chuyện cười']),
    T2('riddle', 'Giải trí', function(c){ return c.h(/\b(do vui|cau do|do minh|do toi|do em|do meo|cau hoi vui)\b/) ? 30 : 0; },
      function(){ lastRiddle = rnd(RIDDLES); return say(lastRiddle[0] + ' Bạn nghĩ xong thì hỏi mình: đáp án là gì.'); }, 'think', ['Đáp án là gì?']),
    T2('joke', 'Giải trí', function(c){ return c.h(/\b(chuyen cuoi|ke chuyen vui|ke chuyen cuoi|cho minh cuoi|lam minh cuoi|noi gi vui|buon cuoi)\b/) ? 30 : 0; }, function(){ return say(rnd(JOKES)); }, 'laugh', ['Kể chuyện cười khác', 'Đố vui']),
    T2('story', 'Giải trí', function(c){ return c.h(/\b(ke chuyen|ke mot cau chuyen|nghe chuyen|truyen co tich)\b/) && !c.h(/\b(cuoi|vui)\b/) ? 29 : 0; },
      function(){ return say(rnd(STORIES), null, 'explain', ['Kể chuyện khác', 'Đố vui', 'Kể chuyện cười']); }),
    T2('quote', 'Giải trí', function(c){ return c.h(/\b(danh ngon|cau noi hay|dong luc|truyen cam hung|tuc ngu|ca dao)\b/) ? 28 : 0; }, function(){ return say(rnd(QUOTES)); }, 'nod', ['Danh ngôn khác', 'Mẹo học tập']),
    T2('fact', 'Giải trí', function(c){ return c.h(/\b(su that thu vi|dieu thu vi|kien thuc vui|fun fact)\b/) ? 28 : 0; }, function(){ return say('Bạn có biết: ' + rnd(FACTS)); }, 'surprise', ['Điều thú vị khác']),
    // --- Kiến thức ---
    T2('wiki', 'Kiến thức', function(c){ var w = wikiTopic(c.t, c.n); return w && w.length >= 2 ? 12 : 0; }, function(c){ return wiki(wikiTopic(c.t, c.n)); }, 'explain')
  ];

  function tag(pr, tp){ return pr.then(function(r){ if(r){ r.topic = r.topic || tp.name; if(!r.act) r.act = tp.act || null; if(!r.follow) r.follow = tp.follow || null; } return r; }); }
  function classify(raw){
    var t = String(raw || '').trim(), n = norm(t).replace(/^(mimi oi|oi mimi|ne mimi)\s+/, '') || norm(t), R = lower(t);
    var c = {t:t, n:n, R:R, acc:VI_MARK.test(t), h:function(re){ return re.test(n); }, r:function(re){ return re.test(R); }};
    var list = [];
    TOPICS.forEach(function(tp, i){ var sc = 0; try { sc = tp.score(c) || 0; } catch(e){} if(sc > 0) list.push({tp:tp, sc:sc, i:i}); });
    list.sort(function(a, b){ return b.sc - a.sc || a.i - b.i; });
    return {c:c, list:list};
  }
  function match(raw){
    var t = String(raw || '').trim(); if(!t) return null;
    var k = classify(t), c = k.c;
    for(var j=0;j<k.list.length;j++){
      var tp = k.list[j].tp, out = null;
      try { out = tp.run(c); } catch(e){ out = null; }
      if(out) return tag(out && out.then ? out : P(out), tp);
    }
    // Không thuộc chủ đề nào: trò chuyện thường, rồi tự tra cứu
    var B = root.MimiBrain;
    if(B){
      var br = B.respond(t), unknown = br && /^(Mình nghe chưa rõ|I did not get|我没听懂|よくわかりません|잘 이해하지|Je n'ai pas compris|No lo entendí|Das habe ich nicht|Aku belum paham|Я не понял|لم أفهم|मैं समझ नहीं|Não entendi|ฉันยังไม่เข้าใจ)/.test(br.show);
      if(br && !unknown) return null;
      if(B.detect(t) === 'vi' || c.acc){
        var au = autoAnswer(t);
        if(au) return au.then(function(r){ if(r){ r.topic = r.act === 'shrug' ? 'Chưa rõ' : 'Tự tra cứu'; return r; } var u = br || say('Mình chưa biết câu này.'); u.act = 'shrug'; u.topic = 'Chưa rõ'; return u; });
      }
    }
    return null;
  }

  root.MimiSmart = {match:match, classify:classify, topics:function(){ return TOPICS.map(function(x){ return x.id + ':' + x.name; }); }, toLunar:toLunar, nextTet:nextTet, setCity:function(c){ store('mimi_city', c || ''); }, getCity:homeName, _calc:calc, _solve:solve};
})(typeof window !== 'undefined' ? window : globalThis);
