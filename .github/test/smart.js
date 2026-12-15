/* ===== Mimi thông minh: thời tiết, giá vàng, tỷ giá, tin tức, kiến thức, âm lịch, toán, hẹn giờ, giải trí ===== */
(function(root){
  'use strict';
  function norm(s){
    return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d')
      .replace(/[^\p{L}\p{N}\s.,+\-*/^()%=×÷:]/gu,' ').replace(/\s+/g,' ').trim();
  }
  function say(text, show){ return {lang:'vi', parts:[{text:text, lang:'vi'}], show:show || text}; }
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
  function online(p){ return p.catch(function(){ return say(OFFLINE); }); }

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
      city = (mr ? mr[1] : m[1]).replace(/\b(hôm nay|ngày mai|ngày mốt|ngày kia|bây giờ|hiện tại|thế nào|ra sao|như thế nào|bao nhiêu độ|có mưa không|mưa không|không|nhỉ|vậy|ạ|thế)\b/gi, ' ').replace(/\s+/g, ' ').trim() || city;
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
    var u = 'https://vi.wikipedia.org/w/api.php?action=opensearch&limit=1&format=json&search=' + encodeURIComponent(topic);
    return online(getJSON(u, 86400000).then(function(j){
      var title = j && j[1] && j[1][0];
      if(!title) return say('Mình chưa tìm thấy thông tin về "' + topic + '".');
      return getJSON('https://vi.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_')), 86400000).then(function(s){
        var ex = String(s.extract || '').replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
        var sents = ex.match(/[^.!?]+[.!?]+/g) || [ex], t = '';
        for(var k=0;k<sents.length && (t + sents[k]).length < 330;k++) t += sents[k];
        t = (t || sents[0] || '').trim();
        return say(t ? t + ' (Theo Wikipedia)' : 'Mình chưa tìm thấy thông tin về "' + topic + '".');
      });
    }));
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

  var HELP = 'Mình biết nhiều việc lắm! Hỏi thời tiết, nhiệt độ, giá vàng, tỷ giá đô la, tin tức mới nhất. Hỏi kiến thức, ví dụ: Trái Đất là gì. Xem âm lịch, đếm ngày đến Tết. Tính toán và giải phương trình bậc hai. Hẹn giờ, gọi số ngẫu nhiên, tung đồng xu. Kể chuyện cười, đố vui, danh ngôn, mẹo học tập. Và dịch câu thông dụng.';

  /* ---------- Bộ chọn ý định ---------- */
  function match(raw){
    var t = String(raw || '').trim(); if(!t) return null;
    var n = norm(t).replace(/^mimi oi\s*/, '');
    function h(re){ return re.test(n); }
    if(h(/\b(ban lam duoc gi|ban biet lam gi|ban giup duoc gi|chuc nang|huong dan)\b/)) return P(say(HELP));
    if(h(/^(giai phuong trinh|giai pt|tim x)\b/)) return P(solve(t));
    var c = (h(/^(tinh|calculate)\b/) || /^[\d\s.,+\-*/^()x×÷:=]+$/.test(t) || h(/\d.*\b(cong|tru|nhan|chia|binh phuong|lap phuong|mu)\b|\bcan\b.*\d|\d\s*(phan tram|%)/)) && !h(/\b(gio|phut)\b.*\b(hen|bao)\b/) ? calc(t) : null;
    if(c) return P(c);
    if(h(/\b(thoi tiet|nhiet do|bao nhieu do|troi co mua|co mua khong|du bao|nang nong|troi nong|troi lanh|do am)\b/)) return weather(t, n);
    if(h(/\b(gia vang|vang sjc|vang nhan|vang mieng|vang 9999|vang the gioi)\b/)) return online(gold());
    if(h(/\b(ty gia|ti gia|gia do|gia usd|gia euro|doi tien|gia yen|gia te)\b/) || (findCur(n) && h(/\b(bang bao nhieu tien|la bao nhieu tien|doi duoc|doi ra)\b/))) return exchange(n);
    if(h(/\b(tin tuc|tin moi|thoi su|ban tin|doc bao|co tin gi)\b/)) return online(news());
    if(h(/\b(am lich|lich am|ngay am|bao nhieu ngay (nua )?(la|den|toi) tet|con bao lau (nua )?(la|den|toi) tet|may ngay nua (la )?tet|giao thua|ngay tet)\b/)) return P(lunar(n));
    if(h(/\b(con|bao nhieu ngay|may ngay|bao lau)\b/) && h(/\b(nha giao|giang sinh|noel|nam moi|quoc khanh|phu nu|thieu nhi|giai phong|lao dong|tet duong)\b/)){ var hd = holiday(n); if(hd) return P(hd); }
    if(h(/\b(hen gio|dat gio|bam gio|dem nguoc|nhac toi sau|bao thuc sau)\b/) || h(/\b(huy|tat) hen gio\b/)) return P(timer(n));
    if(h(/\b(tung dong xu|tung xu|xuc xac|so ngau nhien|chon so|boc tham|goi ban so|goi so|goi hoc sinh|chon ngau nhien)\b/)) return P(random(n));
    if(h(/\b(dap an|dap so|giai do|tra loi la gi)\b/) && lastRiddle){ var a = 'Đáp án: ' + lastRiddle[1]; lastRiddle = null; return P(say(a)); }
    if(h(/\b(do vui|cau do|do minh|do toi|do em|do meo|cau hoi vui)\b/)){ lastRiddle = rnd(RIDDLES); return P(say(lastRiddle[0] + ' Bạn nghĩ xong thì hỏi mình: đáp án là gì.')); }
    if(h(/\b(chuyen cuoi|ke chuyen vui|ke chuyen cuoi|cho minh cuoi|lam minh cuoi|noi gi vui)\b/)) return P(say(rnd(JOKES)));
    if(h(/\b(danh ngon|cau noi hay|dong luc|truyen cam hung|tuc ngu|ca dao)\b/)) return P(say(rnd(QUOTES)));
    if(h(/\b(meo hoc|cach hoc|hoc gioi|on thi|lam bai kiem tra|hoc tap)\b/)) return P(say(rnd(TIPS)));
    if(h(/\b(su that thu vi|dieu thu vi|ban co biet|kien thuc vui|fun fact)\b/)) return P(say('Bạn có biết: ' + rnd(FACTS)));
    var wt = wikiTopic(t, n); if(wt && wt.length >= 2) return wiki(wt);
    return null;
  }

  root.MimiSmart = {match:match, toLunar:toLunar, nextTet:nextTet, setCity:function(c){ store('mimi_city', c || ''); }, getCity:homeName, _calc:calc, _solve:solve};
})(typeof window !== 'undefined' ? window : globalThis);
