
/* ===== Offline brain: no network, no model. Language detection, small talk, time/date, phrasebook translation. ===== */
(function(root){
  'use strict';
  var L = ['vi','en','zh','ja','ko','fr','es','de','id','ru','ar','hi','pt','th'];
  var NAMES = {vi:'Tiếng Việt',en:'English',zh:'中文',ja:'日本語',ko:'한국어',fr:'Français',es:'Español',de:'Deutsch',id:'Bahasa Indonesia',ru:'Русский',ar:'العربية',hi:'हिन्दी',pt:'Português',th:'ไทย'};
  var TTS = {vi:'vi-VN',en:'en-US',zh:'zh-CN',ja:'ja-JP',ko:'ko-KR',fr:'fr-FR',es:'es-ES',de:'de-DE',id:'id-ID',ru:'ru-RU',ar:'ar-SA',hi:'hi-IN',pt:'pt-BR',th:'th-TH'};
  function T(a){ var o = {}; for(var i=0;i<L.length;i++) o[L[i]] = a[i]; return o; }
  function pick(d, l){ return d[l] || d.en; }
  function norm(s){
    return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d')
      .replace(/[^\p{L}\p{N}\s]/gu,'').replace(/\s+/g,' ').trim();
  }
  function nl(a){ return a.map(norm); }
  function has(text, list){
    var toks = text.split(' ');
    for(var i=0;i<list.length;i++){
      var p = list[i]; if(!p) continue;
      if(/^[a-z0-9]+$/.test(p)){ if(toks.indexOf(p) >= 0) return true; }
      else if(text.indexOf(p) >= 0) return true;
    }
    return false;
  }

  var last = 'vi';
  var VI_RE = /[ăđơưạảãấầẩẫậắằẳẵặẹẻẽếềểễệịỉĩọỏõốồổỗộớờởỡợụủũứừửữựỵỷỹ]/i;
  var KW = {
    vi:'xin chao cam ban toi khong dich sang tieng gio ngay nay hom bao nhieu tien biet tam khoe minh gi nhat anh phap duc han trung nha ve sinh'.split(' '),
    en:'the you hello hi hey what how are is your name time date today thank thanks translate to into please goodbye bye help can do say where much this english japanese chinese'.split(' '),
    fr:'bonjour merci je vous tu suis comment quelle heure traduis traduire en oui non salut plait revoir est les ca va'.split(' '),
    es:'hola gracias buenos buenas por favor como estas que hora traduce donde esta el cuanto adios'.split(' '),
    de:'hallo danke ich nicht wie geht bitte wo ist die das ubersetze uhr tschuss ja nein spat heisst du'.split(' '),
    id:'halo terima kasih apa kabar selamat tolong di mana berapa jam terjemahkan saya tidak ya maaf bahasa'.split(' '),
    pt:'ola obrigado obrigada voce tudo bem bom dia boa noite tchau sim nao onde fica banheiro quanto custa traduza para portugues'.split(' ')
  };
  function detect(raw){
    if(/[぀-ヿ]/.test(raw)) return 'ja';
    if(/[가-힯]/.test(raw)) return 'ko';
    if(/[一-鿿]/.test(raw)) return 'zh';
    if(/[฀-๿]/.test(raw)) return 'th';
    if(/[\u0600-\u06FF]/.test(raw)) return 'ar';
    if(/[\u0900-\u097F]/.test(raw)) return 'hi';
    if(/[Ѐ-ӿ]/.test(raw)) return 'ru';
    if(VI_RE.test(raw)) return 'vi';
    var toks = norm(raw).split(' '), best = null, bs = 0, tie = false;
    for(var k in KW){
      var s = 0; for(var i=0;i<toks.length;i++){ if(KW[k].indexOf(toks[i]) >= 0) s++; }
      if(s > bs){ bs = s; best = k; tie = false; } else if(s === bs && s > 0){ tie = true; best = (k === last) ? k : (best === last ? best : best); }
    }
    return bs > 0 ? best : last;
  }

  /* Phrasebook, one row per phrase, columns follow L: vi en zh ja ko fr es de id */
  var PB = [
    ['xin chào','hello','你好','こんにちは','안녕하세요','bonjour','hola','hallo','halo','здравствуйте','مرحبا','नमस्ते','olá','สวัสดี'],
    ['cảm ơn','thank you','谢谢','ありがとう','감사합니다','merci','gracias','danke','terima kasih','спасибо','شكرا','धन्यवाद','obrigado','ขอบคุณ'],
    ['xin lỗi','sorry','对不起','ごめんなさい','미안합니다','désolé','lo siento','entschuldigung','maaf','извините','آسف','माफ़ कीजिए','desculpe','ขอโทษ'],
    ['tạm biệt','goodbye','再见','さようなら','안녕히 가세요','au revoir','adiós','auf wiedersehen','selamat tinggal','до свидания','مع السلامة','अलविदा','tchau','ลาก่อน'],
    ['vâng','yes','是的','はい','네','oui','sí','ja','ya','да','نعم','हाँ','sim','ใช่'],
    ['không','no','不','いいえ','아니요','non','no','nein','tidak','нет','لا','नहीं','não','ไม่'],
    ['làm ơn','please','请','お願いします','부탁합니다',"s'il vous plaît",'por favor','bitte','tolong','пожалуйста','من فضلك','कृपया','por favor','กรุณา'],
    ['cái này bao nhiêu tiền','how much is this','这个多少钱','これはいくらですか','이거 얼마예요',"c'est combien",'cuánto cuesta esto','wie viel kostet das','berapa harganya','сколько это стоит','بكم هذا','यह कितने का है','quanto custa isso','อันนี้ราคาเท่าไหร่'],
    ['nhà vệ sinh ở đâu','where is the toilet','厕所在哪里','トイレはどこですか','화장실이 어디예요','où sont les toilettes','dónde está el baño','wo ist die toilette','di mana toilet','где туалет','أين الحمام','शौचालय कहाँ है','onde fica o banheiro','ห้องน้ำอยู่ที่ไหน'],
    ['tôi không hiểu',"i don't understand",'我不明白','わかりません','이해하지 못했어요',"je ne comprends pas",'no entiendo','ich verstehe nicht','saya tidak mengerti','я не понимаю','لا أفهم','मुझे समझ नहीं आया','não entendo','ฉันไม่เข้าใจ'],
    ['giúp tôi với','help me','请帮帮我','助けてください','도와주세요','aidez-moi','ayúdame','hilf mir','tolong saya','помогите мне','ساعدني','मेरी मदद कीजिए','me ajude','ช่วยฉันด้วย'],
    ['cho tôi xin nước','can i have some water','请给我水','お水をください','물 주세요',"de l'eau, s'il vous plaît",'agua, por favor','wasser, bitte','minta air','воды, пожалуйста','ماء من فضلك','पानी दीजिए','água, por favor','ขอน้ำหน่อย'],
    ['ngon quá','delicious','好吃','おいしい','맛있어요','délicieux','delicioso','lecker','enak','очень вкусно','لذيذ جدا','बहुत स्वादिष्ट','delicioso','อร่อยมาก'],
    ['bạn nói được tiếng anh không','do you speak english','你会说英语吗','英語を話せますか','영어 할 수 있어요','parlez-vous anglais','hablas inglés','sprechen sie englisch','bisa bahasa inggris','вы говорите по-английски','هل تتحدث الإنجليزية','क्या आप अंग्रेज़ी बोलते हैं','você fala inglês','คุณพูดภาษาอังกฤษได้ไหม'],
    ['tôi đang bị lạc','i am lost','我迷路了','道に迷いました','길을 잃었어요','je suis perdu','estoy perdido','ich habe mich verirrt','saya tersesat','я заблудился','أنا تائه','मैं रास्ता भटक गया हूँ','estou perdido','ฉันหลงทาง'],
    ['bao nhiêu giờ rồi','what time is it','现在几点','今何時ですか','지금 몇 시예요','quelle heure est-il','qué hora es','wie spät ist es','jam berapa sekarang','который час','كم الساعة','कितने बजे हैं','que horas são','กี่โมงแล้ว']
  ];
  var PBN = PB.map(nl);
  function lookup(np){
    var i, j;
    for(i=0;i<PBN.length;i++){ for(j=0;j<L.length;j++){ if(PBN[i][j] === np) return i; } }
    if(np.length >= 3){
      for(i=0;i<PBN.length;i++){ for(j=0;j<L.length;j++){
        var e = PBN[i][j]; if(e.length >= 4 && (e.indexOf(np) >= 0 || np.indexOf(e) >= 0)) return i;
      } }
    }
    return -1;
  }

  var LANGKEYS = {
    vi:['viet','vietnam','越南','ベトナム','베트남'],
    en:['anh','english','ingles','anglais','englisch','inggris','英语','英語','영어','英文'],
    zh:['trung','hoa','chinese','chino','chinois','chinesisch','cina','mandarin','中文','汉语','中国語','중국어'],
    ja:['nhat','japanese','japones','japonais','japanisch','jepang','日语','日本語','일본어','日文'],
    ko:['han quoc','korean','coreano','coreen','koreanisch','korea','han','韩语','韓国語','한국어'],
    fr:['phap','french','frances','francais','franzosisch','prancis','法语','法語','フランス語','프랑스어'],
    es:['tay ban nha','spanish','espanol','espagnol','spanisch','spanyol','西班牙语','スペイン語','스페인어'],
    de:['duc','german','aleman','allemand','deutsch','jerman','德语','ドイツ語','독일어'],
    id:['indonesia','indonesian','indonesio','indonesien','indonesisch','印尼语','インドネシア語','인도네시아어'],
    ru:['nga','russian','ruso','russe','russisch','rusia','俄语','ロシア語','러시아어'],
    ar:['a rap','arab','arabic','arabe','arabisch','阿拉伯语','アラビア語','아랍어'],
    hi:['hindi','an do','印地语','ヒンディー語','힌디어'],
    pt:['bo dao nha','portuguese','portugues','portugais','portugiesisch','portugis','葡萄牙语','ポルトガル語','포르투갈어'],
    th:['thai','thai lan','泰语','タイ語','태국어']
  };
  var LANGKEYSN = {}; L.forEach(function(l){ LANGKEYSN[l] = nl(LANGKEYS[l]); });
  function findLang(nt){
    for(var i=0;i<L.length;i++){ var ks = LANGKEYSN[L[i]]; for(var j=0;j<ks.length;j++){ if(ks[j] && nt.indexOf(ks[j]) >= 0) return L[i]; } }
    return null;
  }

  var TR_REGS = [
    /^(?:dich|phien dich)\s+(.+?)\s+(?:sang|qua|ra)\s+(.+)$/,
    /^(.+?)\s+(?:bang\s+)?tieng\s+(.+?)\s+(?:la gi|noi the nao|noi sao)$/,
    /^translate\s+(.+?)\s+(?:to|into)\s+(.+)$/,
    /^how (?:do you|to) say\s+(.+?)\s+in\s+(.+)$/,
    /^what is\s+(.+?)\s+in\s+(.+)$/,
    /^traduis\s+(.+?)\s+en\s+(.+)$/,
    /^traduce\s+(.+?)\s+(?:al|a)\s+(.+)$/,
    /^ubersetze\s+(.+?)\s+(?:ins|in)\s+(?:das\s+)?(.+)$/,
    /^terjemahkan\s+(.+?)\s+ke\s+(?:bahasa\s+)?(.+)$/
  ];
  var MSG = {
    notfound: {vi:'Mình chưa có câu này trong từ điển offline. Thử: ', en:"I don't have that phrase offline. Try: "},
    asklang: {vi:'Bạn muốn dịch sang ngôn ngữ nào? Mình biết: ', en:'Which language do you want? I know: '},
    unsupported: {en:'For now I can talk in Vietnamese, English, Chinese, Japanese, Korean, French, Spanish, German, Indonesian, Russian, Arabic, Hindi, Portuguese and Thai.'}
  };

  function tryTranslate(raw, n, lang){
    var m, phrase = null, target = null, flat = raw.replace(/\s+/g,'');
    if((m = /把(.+?)翻译成(.+?)$/.exec(flat)) || (m = /(.+?)用(.+?)怎么说/.exec(flat)) ||
       (m = /(.+?)を(.+?)(?:に|へ)翻訳/.exec(flat)) || (m = /(.+?)(?:를|을)(.+?)(?:로|으로)번역/.exec(flat))){
      phrase = m[1]; target = m[2];
    } else {
      for(var i=0;i<TR_REGS.length;i++){ m = TR_REGS[i].exec(n); if(m){ phrase = m[1]; target = m[2]; break; } }
    }
    if(!phrase) return null;
    var tcode = findLang(norm(target));
    if(!tcode){
      var names = L.map(function(l){ return NAMES[l]; }).join(', ');
      var t1 = pick(MSG.asklang, lang) + names;
      return {lang:lang, parts:[{text:t1, lang:lang}], show:t1};
    }
    var idx = lookup(norm(phrase));
    if(idx < 0){
      var samples = PB.slice(0,5).map(function(r){ return r[L.indexOf(lang)]; }).join(', ');
      var t2 = pick(MSG.notfound, lang) + samples;
      return {lang:lang, parts:[{text:t2, lang:lang}], show:t2};
    }
    var out = PB[idx][L.indexOf(tcode)];
    return {lang:lang, parts:[{text:out, lang:tcode}], show:NAMES[tcode] + ': ' + out};
  }

  var LOC = T(['vi-VN','en-US','zh-CN','ja-JP','ko-KR','fr-FR','es-ES','de-DE','id-ID','ru-RU','ar-SA','hi-IN','pt-BR','th-TH']);
  var INTENTS = [
    {kw:['ban khoe khong','khoe khong','how are you','你好吗','你怎么样','元気ですか','잘 지내','ca va','comment allez','como estas','que tal','wie geht','apa kabar'],
     say:T(['Mình khỏe, cảm ơn bạn! Còn bạn thì sao?',"I'm doing great, thanks! How about you?",'我很好，谢谢！你呢？','元気です、ありがとう！あなたは？','저는 잘 지내요, 고마워요! 당신은요?','Je vais très bien, merci ! Et vous ?','¡Estoy muy bien, gracias! ¿Y tú?','Mir geht es gut, danke! Und dir?','Aku baik, terima kasih! Kamu bagaimana?'])},
    {kw:['ban ten gi','ten ban la gi','what is your name','your name','你叫什么','お名前','名前は','이름이 뭐','tappelles','vous appelez','como te llamas','wie heisst du','siapa nama'],
     say:T(['Mình tên là Mimi, một robot 3D biết nghe và nói.','My name is Mimi, a 3D robot that can listen and talk.','我叫Mimi，是一个会听会说的3D机器人。','私はMimi、聞いて話せる3Dロボットです。','제 이름은 Mimi, 듣고 말하는 3D 로봇이에요.',"Je m'appelle Mimi, un robot 3D qui sait écouter et parler.",'Me llamo Mimi, un robot 3D que sabe escuchar y hablar.','Ich heiße Mimi, ein 3D-Roboter, der zuhören und sprechen kann.','Namaku Mimi, robot 3D yang bisa mendengar dan berbicara.'])},
    {kw:['may gio','gio may','what time','几点','何時','몇 시','몇시','quelle heure','que hora','wie spat','jam berapa'],
     say:function(l){
       var s = new Date().toLocaleTimeString(LOC[l], {hour:'2-digit', minute:'2-digit'});
       var p = T(['Bây giờ là ','It is now ','现在是','今は','지금은 ','Il est ','Son las ','Es ist ','Sekarang pukul ','Сейчас ','الساعة الآن ','अभी समय है ','Agora são ','ตอนนี้เวลา '])[l];
       return p + s;
     }},
    {kw:['ngay bao nhieu','ngay may','hom nay ngay','thu may','what is the date','todays date','what day','今天几号','今天星期','何日','날짜','quelle date','quel jour','que fecha','que dia','welches datum','welcher tag','tanggal berapa','hari apa'],
     say:function(l){
       var s = new Date().toLocaleDateString(LOC[l], {weekday:'long', year:'numeric', month:'long', day:'numeric'});
       var p = T(['Hôm nay là ','Today is ','今天是','今日は','오늘은 ',"Aujourd'hui, nous sommes le ",'Hoy es ','Heute ist ','Hari ini ','Сегодня ','اليوم هو ','आज है ','Hoje é ','วันนี้คือ'])[l];
       return p + s;
     }},
    {kw:['cam on','thank','thanks','谢谢','多谢','ありがとう','감사','고마워','merci','gracias','danke','terima kasih'],
     say:T(['Không có gì! Mình luôn sẵn lòng giúp bạn.',"You're welcome! I'm always happy to help.",'不客气！我随时乐意帮忙。','どういたしまして！いつでも手伝いますよ。','천만에요! 언제든지 도와드릴게요.',"Je vous en prie ! C'est avec plaisir.",'¡De nada! Siempre me alegra ayudar.','Gern geschehen! Ich helfe immer gern.','Sama-sama! Aku senang membantu.'])},
    {kw:['tam biet','hen gap lai','bye','goodbye','再见','さようなら','안녕히','au revoir','adios','tschuss','auf wiedersehen','selamat tinggal'],
     say:T(['Tạm biệt! Hẹn gặp lại bạn nhé.','Goodbye! See you soon.','再见！回头见。','さようなら！またね。','안녕히 가세요! 또 만나요.','Au revoir ! À bientôt.','¡Adiós! Hasta pronto.','Auf Wiedersehen! Bis bald.','Sampai jumpa! Sampai nanti.'])},
    {kw:['ban lam duoc gi','giup toi','giup minh','what can you do','help','你能做什么','帮助','できること','도와','aide','ayuda','hilfe','bantuan'],
     say:T(['Mình trò chuyện đơn giản, đọc giờ và ngày, và dịch các câu thông dụng. Thử nói: dịch cảm ơn sang tiếng Nhật.','I can chat simply, tell the time and date, and translate common phrases. Try saying: translate thank you to Japanese.','我可以简单聊天、报时间和日期，还能翻译常用语。试试说：把谢谢翻译成日语。','簡単な会話、時刻と日付、よく使う表現の翻訳ができます。「ありがとうを英語に翻訳」と言ってみてください。','간단한 대화, 시간과 날짜 안내, 자주 쓰는 표현 번역을 할 수 있어요. 이렇게 말해 보세요: 감사합니다를 일본어로 번역해 줘.','Je peux discuter simplement, donner l\'heure et la date, et traduire des phrases courantes. Essayez : traduis merci en japonais.','Puedo conversar de forma sencilla, decir la hora y la fecha y traducir frases comunes. Prueba: traduce gracias al japonés.','Ich kann einfach plaudern, Uhrzeit und Datum sagen und gängige Sätze übersetzen. Sag zum Beispiel: Übersetze danke ins Japanische.','Aku bisa mengobrol sederhana, memberi tahu jam dan tanggal, dan menerjemahkan frasa umum. Coba katakan: terjemahkan terima kasih ke bahasa Jepang.'])},
    {kw:['xin chao','chao','hello','hi','hey','good morning','你好','您好','こんにちは','안녕','안녕하세요','bonjour','salut','hola','hallo','halo'],
     say:T(['Xin chào! Mình là Mimi. Bạn muốn nói chuyện gì hôm nay?',"Hello! I'm Mimi. What would you like to talk about?",'你好！我是Mimi。今天想聊什么？','こんにちは！Mimiです。今日は何を話しますか？','안녕하세요! 저는 Mimi예요. 오늘 무슨 이야기를 할까요?','Bonjour ! Je suis Mimi. De quoi voulez-vous parler ?','¡Hola! Soy Mimi. ¿De qué quieres hablar hoy?','Hallo! Ich bin Mimi. Worüber möchtest du sprechen?','Halo! Aku Mimi. Mau bicara tentang apa hari ini?'])}
  ];
  var XI = [
    [['как дела','كيف حالك','आप कैसे हैं','tudo bem','como vai','สบายดีไหม'], ['У меня всё отлично, спасибо! А у вас?','أنا بخير، شكرا! وأنت؟','मैं ठीक हूँ, धन्यवाद! आप कैसे हैं?','Estou ótimo, obrigado! E você?','สบายดี ขอบคุณ แล้วคุณล่ะ']],
    [['как тебя зовут','ما اسمك','आपका नाम क्या है','qual é o seu nome','como você se chama','คุณชื่ออะไร'], ['Меня зовут Mimi, я 3D-робот, который умеет слушать и говорить.','اسمي ميمي، روبوت ثلاثي الأبعاد يستطيع الاستماع والكلام.','मेरा नाम Mimi है, मैं एक 3D रोबोट हूँ जो सुन और बोल सकता है।','Meu nome é Mimi, um robô 3D que sabe ouvir e falar.','ฉันชื่อ Mimi เป็นหุ่นยนต์สามมิติที่ฟังและพูดได้']],
    [['который час','сколько времени','كم الساعة','कितने बजे','que horas','กี่โมง'], null],
    [['какое сегодня число','какой сегодня день','ما تاريخ اليوم','आज कौन सी तारीख','que dia é hoje','วันนี้วันที่เท่าไหร่'], null],
    [['спасибо','شكرا','धन्यवाद','obrigado','obrigada','ขอบคุณ'], ['Пожалуйста! Всегда рад помочь.','عفوا! يسعدني دائما أن أساعد.','आपका स्वागत है! मदद करके खुशी होती है।','De nada! Sempre fico feliz em ajudar.','ด้วยความยินดี ช่วยได้เสมอ']],
    [['до свидания','пока','مع السلامة','अलविदा','tchau','até logo','ลาก่อน'], ['До свидания! До скорой встречи.','مع السلامة! أراك قريبا.','अलविदा! फिर मिलेंगे।','Tchau! Até logo.','ลาก่อน แล้วพบกันใหม่']],
    [['что ты умеешь','ماذا تستطيع','तुम क्या कर सकते हो','o que você pode fazer','คุณทำอะไรได้บ้าง'], ['Я могу немного поболтать, сказать время и дату и перевести простые фразы.','أستطيع الدردشة البسيطة، وإخبارك بالوقت والتاريخ، وترجمة العبارات الشائعة.','मैं सरल बातचीत कर सकता हूँ, समय और तारीख बता सकता हूँ, और आम वाक्यों का अनुवाद कर सकता हूँ।','Posso conversar de forma simples, dizer a hora e a data e traduzir frases comuns.','ฉันคุยเล่นได้ บอกเวลาและวันที่ได้ และแปลประโยคทั่วไปได้']],
    [['привет','здравствуйте','مرحبا','السلام عليكم','नमस्ते','olá','bom dia','สวัสดี'], ['Здравствуйте! Я Mimi. О чём поговорим?','مرحبا! أنا ميمي. عن ماذا تريد أن نتحدث؟','नमस्ते! मैं Mimi हूँ। आज किस बारे में बात करें?','Olá! Eu sou a Mimi. Sobre o que vamos conversar?','สวัสดี ฉันชื่อ Mimi วันนี้อยากคุยเรื่องอะไร']]
  ];
  var XL = ['ru','ar','hi','pt','th'];
  XI.forEach(function(x, i){ var it = INTENTS[i]; it.kw = it.kw.concat(x[0]); if(x[1] && typeof it.say !== 'function') XL.forEach(function(l, j){ it.say[l] = x[1][j]; }); });
  INTENTS.forEach(function(it){ it.kw = nl(it.kw); });
  var UNKNOWN = T(['Mình nghe chưa rõ lắm. Bạn nói lại chậm hơn, hoặc nói "menu kiến thức" để xem mình biết những gì nhé.','I did not get that. Try asking the time, the date, or a common phrase to translate.','我没听懂。可以问时间、日期，或让我翻译常用语。','よくわかりませんでした。時刻や日付、よく使う表現の翻訳を聞いてみてください。','잘 이해하지 못했어요. 시간, 날짜를 묻거나 자주 쓰는 표현 번역을 부탁해 보세요.',"Je n'ai pas compris. Essayez de demander l'heure, la date ou la traduction d'une phrase courante.",'No lo entendí. Prueba a preguntar la hora, la fecha o la traducción de una frase común.','Das habe ich nicht verstanden. Frag nach Uhrzeit, Datum oder der Übersetzung eines gängigen Satzes.','Aku belum paham. Coba tanya jam, tanggal, atau terjemahan frasa umum.']);

  function respond(raw){
    var n = norm(raw); if(!n) return null;
    var lang = detect(raw);
    if(L.indexOf(lang) < 0){ var u = MSG.unsupported.en; return {lang:'en', parts:[{text:u, lang:'en'}], show:u}; }
    last = lang;
    var tr = tryTranslate(raw, n, lang); if(tr) return tr;
    for(var i=0;i<INTENTS.length;i++){
      if(has(n, INTENTS[i].kw)){
        var s = typeof INTENTS[i].say === 'function' ? INTENTS[i].say(lang) : pick(INTENTS[i].say, lang);
        return {lang:lang, parts:[{text:s, lang:lang}], show:s};
      }
    }
    var un = pick(UNKNOWN, lang);
    return {lang:lang, parts:[{text:un, lang:lang}], show:un};
  }
  XL.forEach(function(l, j){ UNKNOWN[l] = ['Я не понял. Спросите время, дату или перевод простой фразы.','لم أفهم. اسأل عن الوقت أو التاريخ أو ترجمة عبارة شائعة.','मैं समझ नहीं पाया। समय, तारीख या किसी आम वाक्य का अनुवाद पूछिए।','Não entendi. Pergunte a hora, a data ou a tradução de uma frase comum.','ฉันยังไม่เข้าใจ ลองถามเวลา วันที่ หรือให้แปลประโยคทั่วไป'][j]; });
  root.MimiBrain = {respond:respond, detect:detect, L:L, NAMES:NAMES, TTS:TTS, PB:PB, findLang:findLang, getLast:function(){ return last; }};
})(typeof window !== 'undefined' ? window : globalThis);
