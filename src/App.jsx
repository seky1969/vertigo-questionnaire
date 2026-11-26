import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Activity, Clock, RefreshCw, Compass, Ear,
  Brain, Stethoscope, Waves, ArrowLeft,
  CheckCircle2, Copy, FileText, MessageSquare, QrCode, Share2,
  Heart, Sparkles, Eye, Footprints, MapPin, AlertCircle,
  RotateCw, Pill, CircleDot, Volume2, Moon,
  ShieldAlert, ChevronRight, X, Send
} from 'lucide-react';

// ============================================================
// 問診データ（第二報・改訂版：めまい問診_樹形図.md に準拠）
//   karteLabel : 質問カルテ文言（ラベル）。空なら値だけを出力
//   karte      : 回答カルテ文言。null＝カルテ非表示、未指定＝回答の文言をそのまま出力
//   section    : 出力するセクション（選択肢側で上書き可）
//   input:'int': 「###」に患者が整数を入力する選択肢
//   urgent     : トリアージ緊急フラグ
// ============================================================
const SECTION_ORDER = ['主訴', '要確認', '現病歴', '随伴症状', '危険徴候', '既往'];

const opt = (label, karte, extra = {}) => ({ value: label, label, karte, ...extra });
const YNU = (yes = 'あり', no = 'なし', unk = '不明') => [opt('はい', yes), opt('いいえ', no), opt('わからない', unk)];

const DURATION_5 = [opt('数秒〜数十秒'), opt('数分'), opt('数分〜数十分'), opt('数十分〜数時間')];

const ORTHO_SIT = { question: '座ったり横になったりすると、めまい・ふらつきは軽くなりますか？', karteLabel: '座位で軽快', type: 'single', section: '現病歴', icon: Footprints, options: YNU() };
const ORTHO_SYM = { question: '立ち上がった時、めまいと一緒に次の症状はありますか？', karteLabel: '起立時随伴症状', type: 'multiple', section: '現病歴', icon: Heart,
  options: [opt('動悸がする', '動悸'), opt('目の前が暗くなる', '眼前暗黒感'), opt('冷や汗が出る', '冷や汗'), opt('どれもない', null)] };
const DRIVE = { question: '車の運転中や、動いている時はその揺れる感じが楽になりますか？', karteLabel: '運転中軽快', type: 'single', section: '現病歴', icon: Waves, options: YNU() };

const QUESTIONS = {
  // ---- 経過を事実で導く ----
  Q1: { no: 'Q1', question: 'めまいはいつからありますか？', karteLabel: '発症', type: 'single', section: '現病歴', icon: Clock,
    options: [
      opt('今日', '本日から'),
      opt('昨日', '昨日から'),
      opt('###日前', '###日前から', { input: 'int' }),
      opt('###週間前', '###週間前から', { input: 'int' }),
      opt('###ヶ月前', '###ヶ月前から', { input: 'int' }),
      opt('###年前', '###年前から', { input: 'int' }),
      opt('はっきりしない', '時期不明')
    ]},
  Q2: { no: 'Q2', question: '横になって目を閉じ、じっと動かずにいると、めまいは完全に治まりますか？（ほぼゼロになりますか）', karteLabel: '安静時の経過', type: 'single', section: '現病歴', icon: Compass, isBranch: true,
    options: [
      { value: 'B', label: '動いた時だけ出る／じっとすれば治まる', karte: 'めまいはじっとすれば治まる' },
      { value: 'cont', label: 'じっとしていても続く（吐き気も）', karte: 'めまいはじっとしていても続く' },
      { value: 'C', label: 'おさまっても毎日フワフワが残る', karte: 'めまいはじっとするとおさまるが、毎日フワフワが残る' },
      { value: 'D', label: 'わからない', karte: 'じっとしていてめまいが治まるかわからない' }
    ]},
  Q2_1: { no: 'Q2-1', question: 'そのめまいは3か月近く、ほぼ毎日ですか？', karteLabel: '経過', type: 'single', section: '現病歴', icon: Clock, isBranch: true,
    options: [
      { value: 'A', label: 'いいえ（最近始まった）', karte: '急性持続' },
      { value: 'C', label: 'はい', karte: '慢性持続' },
      { value: 'D', label: 'わからない', karte: '経過不明' }
    ]},

  // ---- 分岐A：急性持続 ----
  A1: { no: 'A1', question: 'めまい1回ごとは、どれくらいで楽になりますか？', karteLabel: '持続時間', type: 'single', section: '現病歴', icon: Clock,
    options: [...DURATION_5, opt('半日以上（今も続いている）', '半日以上・継続中'), opt('わからない', '不明')] },

  // ---- 分岐B：発作性・頭位性 ----
  B1: { no: 'B1', question: 'どんな時に起こりやすいですか？', karteLabel: '誘因', type: 'multiple', section: '現病歴', icon: RotateCw,
    options: [
      opt('頭位変換（寝返り・起き上がり・上下向き）', '頭位変換'),
      opt('立っている時', '立位'),
      opt('人混み・動くもの', '視覚性'),
      opt('大きな音・せき・くしゃみ・いきみ', '音/バルサルバ'),
      opt('乗り物', '乗り物'),
      opt('特にきっかけない', '誘因なし'),
      opt('わからない', '誘因不明')
    ]},
  B1_head: { no: 'B1-sub', question: '特に、どの動きで起こりやすいですか？', karteLabel: '誘発動作', type: 'multiple', section: '現病歴', icon: RotateCw,
    options: [opt('寝返りをうつ', '寝返り'), opt('起き上がる', '起き上がり'), opt('横になる', '横になる'), opt('上を向く', '上向き'), opt('下を向く', '下向き')] },
  B1_sound: { no: 'B1-sub', question: '特に、どれで起こりやすいですか？', karteLabel: '誘発', type: 'multiple', section: '現病歴', icon: Volume2,
    options: [opt('大きな音', '大きな音'), opt('せき', 'せき'), opt('くしゃみ', 'くしゃみ'), opt('鼻をかむ', '鼻かみ'), opt('いきむ', 'いきみ')] },
  B1_ride: { no: 'B1-sub', question: '乗り物を降りた後も、ゆれる感じが続きましたか？', karteLabel: '下船後動揺', type: 'single', section: '現病歴', icon: Waves, options: YNU() },
  B1_ride_drive: { no: 'B1-sub', ...DRIVE },
  B3: { no: 'B3', question: 'めまい1回ごとの長さは？', karteLabel: '持続時間', type: 'single', section: '現病歴', icon: Clock,
    options: [...DURATION_5, opt('半日以上'), opt('わからない', '不明')] },
  B4: { no: 'B4', question: '発作は、どれくらいの回数で起こりますか？', karteLabel: '頻度', type: 'single', section: '現病歴', icon: RotateCw,
    options: [opt('1日に何度も', '1日に複数回'), opt('週に何回か', '週数回'), opt('月に何回か', '月数回'), opt('年に数回', '年数回'), opt('わからない', '不明')] },
  B6: { no: 'B6', question: '立ち上がった時に、めまいが悪くなりますか？', karteLabel: '起立時悪化', type: 'single', section: '現病歴', icon: Footprints, options: YNU() },
  B6_sit: { no: 'B6-sub', ...ORTHO_SIT },
  B6_sym: { no: 'B6-sub', ...ORTHO_SYM },

  // ---- 分岐C：慢性持続 ----
  C1: { no: 'C1', question: 'めまい・ふらつきは、3か月以上ほぼ毎日ありますか？', karteLabel: '慢性持続期間', type: 'single', section: '現病歴', icon: Clock,
    options: YNU('3ヶ月以上', '3ヶ月未満', '不明') },
  C2: { no: 'C2', question: '次のような時に、めまい・ふらつきが悪くなりますか？', karteLabel: '増悪因子', type: 'multiple', section: '現病歴', icon: Eye,
    options: [opt('立っている時', '立位'), opt('歩いている時', '歩行'), opt('人混みの中', '人混み'), opt('店内・スーパーの中', '店内'),
      opt('テレビ・スマホなどの画面を見ている時', 'PCやスマホ画面'), opt('どれもない', 'なし')] },
  C2b: { no: 'C2b', question: '立ち上がった時に、めまい・ふらつきが悪くなりますか？', karteLabel: '起立時悪化', type: 'single', section: '現病歴', icon: Footprints, options: YNU() },
  C2b_sit: { no: 'C2b-sub', ...ORTHO_SIT },
  C2b_sym: { no: 'C2b-sub', ...ORTHO_SYM },
  C3: { no: 'C3', question: '暗い所で、ふらつきやすくなりますか？', karteLabel: '暗所悪化', type: 'single', section: '現病歴', icon: Moon, options: YNU() },
  C4: { no: 'C4', question: 'でこぼこ道や階段で、ふらつきやすくなりますか？', karteLabel: '不整地悪化', type: 'single', section: '現病歴', icon: MapPin, options: YNU() },
  C5: { no: 'C5', question: '歩いている時に、まわりの景色が揺れて見えますか？', karteLabel: '動揺視', type: 'single', section: '現病歴', icon: Eye, options: YNU() },
  C6: { no: 'C6', question: 'この1年で、転んだことはありますか？', karteLabel: '1年以内の転倒回数', type: 'single', section: '現病歴', icon: AlertCircle,
    options: [opt('2回以上ある', '2回以上'), opt('1回ある', '1回'), opt('ない', 'なし'), opt('わからない', '不明')] },
  C7: { no: 'C7', question: '船に乗っているような、ゆれる感じが続きますか？', karteLabel: '持続的動揺感', type: 'single', section: '現病歴', icon: Waves, options: YNU() },
  C7_drive: { no: 'C7-sub', ...DRIVE },
  C8: { no: 'C8', question: 'ふらつきが始まる前に、次のようなことがありましたか？', karteLabel: '慢性化契機', type: 'multiple', section: '現病歴', icon: Sparkles,
    options: [opt('強いめまいの発作', '強いめまい発作'), opt('かぜ・体調不良', '体調不良'), opt('強いストレス', '強いストレス'),
      opt('長時間の乗り物', '長時間の乗り物'), opt('思い当たらない', 'なし'), opt('わからない', '不明')] },

  // ---- 分岐D：セーフティネット ----
  D1: { no: 'D1', question: '頭を動かすと（寝返り・起き上がり・上や下を向く）、めまいが出たり強くなったりしますか？', karteLabel: '頭位誘発', type: 'single', section: '現病歴', icon: RotateCw, options: YNU() },
  D2: { no: 'D2', question: '立ち上がった時に、めまい・ふらつきが悪くなりますか？', karteLabel: '起立時悪化', type: 'single', section: '現病歴', icon: Footprints, options: YNU() },
  D3: { no: 'D3', question: 'めまいは、1回ごとにどれくらい続きますか？', karteLabel: '持続時間', type: 'single', section: '現病歴', icon: Clock,
    options: [...DURATION_5, opt('半日以上（今も続いている）', '半日以上・継続中'), opt('わからない', '不明')] },

  // ---- 照合Q（分岐に使わず出力に併記）----
  SELF: { no: '照合Q', question: '全体として、あなたのめまいはどれに近いですか？', karteLabel: '症状の自己印象', type: 'single', section: '現病歴', icon: CircleDot,
    options: [opt('急に出てしばらく続いた'), opt('何度もくり返す'), opt('毎日ずっと続く'), opt('わからない')] },
  SELF_re: { no: '照合Q-sub', question: 'その「ずっと」は、どちらですか？', karteLabel: '経過', type: 'single', section: '現病歴', icon: CircleDot,
    options: [
      opt('寝てじっとしていてもある', null),
      opt('動いた時に出るのが1日に何度もある', '自己申告=毎日持続／実際は動作誘発性（頭位性を示唆・要HINTS/頭位変換眼振）', { section: '要確認' })
    ]},

  // ---- 共通後半 ----
  EAR: { no: '耳症状', question: 'めまいの時に、耳の症状はありますか？', karteLabel: '耳症状', type: 'single', section: '随伴症状', icon: Ear,
    options: [opt('耳鳴り・耳のつまり・聞こえにくさがある', null), opt('耳が痛い', '耳痛'), opt('どれもない', 'なし'), opt('わからない', 'わからない')] },
  EAR_side: { no: '耳-sub', question: '耳の症状は、どちら側ですか？', karteLabel: '耳症状の側', type: 'single', section: '随伴症状', icon: Ear,
    options: [opt('右'), opt('左'), opt('両側'), opt('わからない', '左右不明')] },
  EAR_type: { no: '耳-sub', question: '耳の症状は、どのようなものですか？', karteLabel: '耳症状の種類', type: 'multiple', section: '随伴症状', icon: Ear,
    options: [opt('耳鳴りがする', '耳鳴'), opt('耳がつまる', '耳閉感'), opt('聞こえにくい', '難聴'), opt('自分の声が大きく響く・心臓の音が聞こえる', '自声強聴・拍動性耳鳴')] },
  EAR_vary: { no: '耳-sub', question: 'その耳の症状は、めまいとどう関係していますか？', karteLabel: '耳症状の変動', type: 'single', section: '随伴症状', icon: Ear,
    options: [opt('めまいと一緒に出る', '耳症状(発作と同期)'), opt('日によって変わる', '耳症状(変動性)'), opt('前からずっとある', '耳症状(持続性)'), opt('わからない', '耳症状の変動不明')] },
  EAR_onset: { no: '耳-sub', question: '「聞こえにくい」がある方へ：その聞こえにくさは、急に始まりましたか？', karteLabel: '難聴の発症様式', type: 'single', section: '随伴症状', icon: Ear,
    options: [opt('はい、急に始まった', '難聴(急性発症)'), opt('いいえ、以前からある', '難聴(以前から)'), opt('聞こえにくさはない', null), opt('わからない', '難聴の発症様式不明')] },
  HA: { no: '頭痛', question: 'めまいの時に、頭痛はありますか？', karteLabel: 'めまい時の頭痛', type: 'single', section: '随伴症状', icon: Brain,
    options: [opt('ある', null), opt('ない', 'なし'), opt('わからない', 'わからない')] },
  HA_type: { no: '頭痛-sub', question: 'その頭痛について、あてはまるものすべてを選んでください。', karteLabel: '頭痛の種類', type: 'multiple', section: '随伴症状', icon: Brain,
    options: [opt('いつもの頭痛に似ている', 'いつもの頭痛に類似'), opt('ズキズキと脈打つ', '拍動性'), opt('光がまぶしくてつらい', '光過敏'),
      opt('音がうるさくてつらい', '音過敏'), opt('吐き気をともなう', '悪心'), opt('頭痛の前にチカチカ・ギザギザが見える', '閃輝暗点')] },
  HA_mig: { no: '頭痛-sub', question: 'これまでに「片頭痛（へんずつう）」と言われたことはありますか？', karteLabel: '片頭痛既往', type: 'single', section: '随伴症状', icon: Brain,
    options: [opt('ある', 'あり'), opt('ない', 'なし'), opt('わからない', '不明')] },
  HA_freq: { no: '頭痛-sub', question: 'めまいの時、頭痛や光・音のつらさはどれくらいの割合でありますか？', karteLabel: 'めまい時頭痛随伴頻度', type: 'single', section: '随伴症状', icon: Brain,
    options: [opt('だいたい毎回', '毎回'), opt('ときどき', '時々'), opt('わからない', '不明')] },
  NV: { no: '悪心嘔吐', question: 'めまいの時に、吐き気や嘔吐はありますか？', karteLabel: '悪心・嘔吐', type: 'multiple', section: '随伴症状', icon: AlertCircle,
    options: [opt('吐き気がする', '悪心'), opt('実際に吐いた', '嘔吐'), opt('どれもない', null), opt('わからない', 'わからない')] },
  Q5: { no: 'Q5', question: 'どんな感じのめまいですか？', karteLabel: '', type: 'multiple', section: '主訴', icon: Waves,
    options: [opt('ぐるぐる回る', '回転性めまい'), opt('ふわふわ浮く', '浮動性めまい'), opt('くらっとする', '立ちくらみ様ふらつき'),
      opt('ゆらゆら揺れる', '動揺性めまい'), opt('歩くとふらつく', '歩行時ふらつき'), opt('視界が揺れる', '視界の揺れ'),
      opt('船に乗ったような感じ', '浮遊・動揺感'), opt('うまく言えない', 'うまく言えないめまい・ふらつき')] },
  Q6: { no: 'Q6', question: '次のような症状が、今回のめまいと一緒に急に起こりましたか？', karteLabel: '', type: 'multiple', section: '危険徴候', icon: ShieldAlert, isDangerSign: true,
    options: [
      opt('支えがないと立てない・歩けない', '起立歩行不能', { urgent: true }),
      opt('片方の手足が急に動かない・力が入らない', '片側運動麻痺', { urgent: true }),
      opt('片方の手足が急にしびれる', '片側感覚障害', { urgent: true }),
      opt('ろれつが回らない・言葉が出にくい', '構音障害', { urgent: true }),
      opt('ものが二重に見える', '複視', { urgent: true }),
      opt('今まで経験したことのない、頭を殴られたような激しい頭痛', '雷鳴頭痛', { urgent: true }),
      opt('何度も吐いて水分がとれない', '反復嘔吐・経口摂取不能', { urgent: true }),
      opt('急に意識を失った', '意識消失', { urgent: true }),
      opt('どれもない', null)
    ]},
  Q7: { no: 'Q7', question: 'めまいのために、生活でどれくらい困っていますか？', karteLabel: '生活影響', type: 'single', section: '現病歴', icon: Activity,
    options: [opt('だいたいふだん通りできる', '軽度'), opt('一部の動作がつらい', '中等度'), opt('外出や家事がつらい', '高度'), opt('ほとんど動けない', '最重度'), opt('わからない', '不明')] },
  Q8: { no: 'Q8', question: 'これまでに、医師から次の病気があると言われたことはありますか？', karteLabel: '既往歴', type: 'multiple', section: '既往', icon: Pill,
    options: [opt('めまいの病気', 'めまい疾患'), opt('メニエール病', 'メニエール病'), opt('片頭痛', '片頭痛'), opt('脳梗塞・脳出血', '脳血管障害'),
      opt('不整脈', '不整脈'), opt('高血圧', '高血圧'), opt('糖尿病', '糖尿病'), opt('不安症・パニック障害', '不安症・パニック障害'), opt('特にない', null)] }
};

// ============================================================
// 動的フロー
// ============================================================
const listOf = (a) => (Array.isArray(a?.value) ? a.value : []);

function getBranch(answers) {
  const q2 = answers.Q2?.value;
  if (q2 === 'cont') {
    const v = answers.Q2_1?.value;
    return v ? { branch: v, skipC1: v === 'C' } : { branch: null };
  }
  return { branch: q2 || null, skipC1: false };
}

function getQuestionFlow(answers) {
  const flow = ['Q1', 'Q2'];
  if (answers.Q2?.value === 'cont') flow.push('Q2_1');
  const { branch, skipC1 } = getBranch(answers);

  if (branch === 'A') {
    flow.push('A1');
  } else if (branch === 'B') {
    flow.push('B1');
    const b1 = listOf(answers.B1);
    if (b1.includes('頭位変換（寝返り・起き上がり・上下向き）')) flow.push('B1_head');
    if (b1.includes('大きな音・せき・くしゃみ・いきみ')) flow.push('B1_sound');
    if (b1.includes('乗り物')) {
      flow.push('B1_ride');
      if (answers.B1_ride?.value === 'はい') flow.push('B1_ride_drive');
    }
    flow.push('B3', 'B4', 'B6');
    if (answers.B6?.value === 'はい') flow.push('B6_sit', 'B6_sym');
  } else if (branch === 'C') {
    if (!skipC1) flow.push('C1');
    flow.push('C2', 'C2b');
    if (answers.C2b?.value === 'はい') flow.push('C2b_sit', 'C2b_sym');
    flow.push('C3', 'C4', 'C5', 'C6', 'C7');
    if (answers.C7?.value === 'はい') flow.push('C7_drive');
    flow.push('C8');
  } else if (branch === 'D') {
    flow.push('D1', 'D2', 'D3');
  }

  flow.push('SELF');
  if (answers.SELF?.value === '毎日ずっと続く') flow.push('SELF_re');

  flow.push('EAR');
  if (answers.EAR?.value === '耳鳴り・耳のつまり・聞こえにくさがある') flow.push('EAR_side', 'EAR_type', 'EAR_vary', 'EAR_onset');
  flow.push('HA');
  if (answers.HA?.value === 'ある') flow.push('HA_type', 'HA_mig', 'HA_freq');
  flow.push('NV', 'Q5', 'Q6', 'Q7', 'Q8');
  return flow;
}

// 患者が入力した整数を「###」に入れる
const fillNum = (text, num) => (num !== undefined && text ? text.replace('###', num) : text);

function answerLabel(q, ans) {
  const o = q.options.find(x => x.value === ans.value);
  return fillNum(o?.label || ans.value, ans.num);
}

// カルテ出力：セクションごとに「ラベル：値」を並べる（陽性と「わからない」のみ）
function generateKarte(answers) {
  const flow = getQuestionFlow(answers);
  const bySection = {};
  let urgent = false;
  for (const qid of flow) {
    const q = QUESTIONS[qid];
    const ans = answers[qid];
    if (!q || !ans) continue;
    const values = q.type === 'multiple' ? listOf(ans) : [ans.value];
    const groups = {};
    for (const v of values) {
      const o = q.options.find(x => x.value === v);
      if (!o) continue;
      if (o.urgent) urgent = true;
      if (o.karte === null) continue;                       // カルテ非表示
      const text = fillNum(o.karte !== undefined ? o.karte : o.label, ans.num);
      const sec = o.section || q.section;
      (groups[sec] = groups[sec] || []).push(text);
    }
    for (const [sec, texts] of Object.entries(groups)) {
      const joined = texts.join('・');
      (bySection[sec] = bySection[sec] || []).push(q.karteLabel ? `${q.karteLabel}：${joined}` : joined);
    }
  }
  const sections = SECTION_ORDER.filter(s => bySection[s]).map(s => ({ label: s, text: bySection[s].join(' ／ ') }));
  return { sections, urgent };
}

// ============================================================
// 共通コンポーネント
// ============================================================
function QRCodeDisplay({ url, size = 200 }) {
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(url)}&color=2A4365&bgcolor=FFFFFF&margin=2`;
  return <img src={qrUrl} alt="QR" width={size} height={size} className="rounded-xl border-4 border-white shadow-lg"/>;
}

function VertigoIllustration({ className = "w-32 h-32" }) {
  return (
    <svg viewBox="0 0 200 200" className={className} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FED7AA" stopOpacity="0.5"/>
          <stop offset="100%" stopColor="#FED7AA" stopOpacity="0"/>
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="90" fill="url(#halo)"/>
      <path d="M 100 100 m -50 0 a 50 50 0 1 1 100 0 a 40 40 0 1 0 -80 0 a 30 30 0 1 1 60 0 a 20 20 0 1 0 -40 0 a 10 10 0 1 1 20 0" fill="none" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" opacity="0.7"/>
      <circle cx="100" cy="100" r="32" fill="#FFEDD5" stroke="#92400E" strokeWidth="2"/>
      <g transform="translate(89, 95)">
        <circle r="5" fill="white" stroke="#92400E" strokeWidth="1.5"/>
        <path d="M 0 0 m -2 0 a 2 2 0 1 1 4 0 a 1.5 1.5 0 1 0 -3 0" fill="none" stroke="#92400E" strokeWidth="1"/>
      </g>
      <g transform="translate(111, 95)">
        <circle r="5" fill="white" stroke="#92400E" strokeWidth="1.5"/>
        <path d="M 0 0 m -2 0 a 2 2 0 1 1 4 0 a 1.5 1.5 0 1 0 -3 0" fill="none" stroke="#92400E" strokeWidth="1"/>
      </g>
      <path d="M 92 113 Q 100 108 108 113" fill="none" stroke="#92400E" strokeWidth="2" strokeLinecap="round"/>
      <g fill="#FCD34D" opacity="0.8">
        <circle cx="40" cy="60" r="3"/><circle cx="160" cy="50" r="2.5"/>
        <circle cx="50" cy="150" r="2"/><circle cx="155" cy="155" r="3"/>
        <circle cx="170" cy="100" r="2"/><circle cx="30" cy="105" r="2"/>
      </g>
    </svg>
  );
}

function CopyButton({ text, label = 'コピー', fullWidth = false, dark = false }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };
  const colorClass = copied
    ? 'bg-emerald-100 text-emerald-700'
    : dark
    ? 'bg-stone-100 text-stone-700 hover:bg-stone-200'
    : 'bg-white/20 text-white hover:bg-white/30';
  return (
    <button onClick={handleCopy} className={`px-4 py-2 ${fullWidth ? 'w-full justify-center' : ''} ${colorClass} rounded-xl font-bold text-sm transition-all flex items-center gap-2`}>
      {copied ? <CheckCircle2 className="w-4 h-4"/> : <Copy className="w-4 h-4"/>}
      {copied ? 'コピーしました' : label}
    </button>
  );
}

function QRModal({ onClose }) {
  const url = typeof window !== 'undefined' ? window.location.href : '';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-8 relative" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-4 right-4 p-2 hover:bg-stone-100 rounded-full transition-colors"><X className="w-5 h-5"/></button>
        <div className="text-center">
          <div className="inline-flex p-3 bg-amber-100 rounded-2xl mb-4"><QrCode className="w-8 h-8 text-amber-700"/></div>
          <h3 className="text-2xl font-bold text-stone-800 mb-2" style={{fontFamily: '"Hiragino Mincho ProN", "Yu Mincho", serif'}}>QRコード</h3>
          <p className="text-stone-600 text-sm mb-6">このコードを読み取って<br/>共有してください</p>
          <div className="bg-gradient-to-br from-amber-50 to-orange-50 p-6 rounded-2xl mb-6 inline-block">
            <QRCodeDisplay url={url} size={220}/>
          </div>
          <div className="bg-stone-50 rounded-xl p-3 break-all text-xs text-stone-600 mb-4 font-mono">{url}</div>
          <CopyButton text={url} label="URLをコピー" fullWidth dark/>
        </div>
      </div>
    </div>
  );
}

// Googleフォーム URL(ご意見・ご感想用)
const FEEDBACK_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSeWqyPLKJOvCAW7oYzZh6SesF2I3uC-R-YDXANWcdQXhVw35g/viewform";

function FeedbackView({ onBack }) {
  const handleOpenForm = () => {
    window.open(FEEDBACK_FORM_URL, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-stone-50 to-amber-50">
      <div className="max-w-2xl mx-auto px-6 py-10">
        <button onClick={onBack} className="flex items-center gap-1 text-stone-600 hover:text-stone-900 mb-6 text-sm">
          <ArrowLeft className="w-4 h-4"/> 戻る
        </button>
        <div className="bg-white rounded-3xl shadow-xl border border-stone-100 overflow-hidden">
          <div className="px-6 py-5 bg-gradient-to-r from-stone-800 to-stone-900 text-white">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white/20 rounded-xl"><MessageSquare className="w-6 h-6"/></div>
              <div>
                <h1 className="text-xl font-bold" style={{fontFamily: '"Hiragino Mincho ProN", serif'}}>ご意見をお寄せください</h1>
                <p className="text-xs text-stone-300 mt-0.5">この問診について、改善のためにご意見を頂戴いたします</p>
              </div>
            </div>
          </div>

          <div className="p-8 space-y-6">
            {/* 案内メッセージ */}
            <div className="text-center">
              <div className="inline-flex p-4 bg-amber-100 rounded-2xl mb-4">
                <MessageSquare className="w-10 h-10 text-amber-700"/>
              </div>
              <h2 className="text-2xl font-bold text-stone-800 mb-3" style={{fontFamily: '"Hiragino Mincho ProN", serif'}}>
                Googleフォームで<br/>ご意見をお聞かせください
              </h2>
              <p className="text-stone-600 leading-relaxed">
                先生方の貴重なご意見・ご感想を<br/>
                今後の研究の参考にさせていただきます。<br/>
                <span className="text-sm text-stone-500">所要時間: 約1〜2分</span>
              </p>
            </div>

            {/* フォーム内容のプレビュー */}
            <div className="bg-amber-50 rounded-2xl p-5 space-y-2.5">
              <div className="text-sm font-bold text-amber-900 mb-2">📋 アンケート項目</div>
              {[
                { label: '総合評価', desc: '5段階評価', required: true },
                { label: 'コメント・改善提案', desc: 'ご自由にお書きください', required: true },
              ].map((item, i) => (
                <div key={i} className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-amber-600 mt-0.5 shrink-0"/>
                  <div className="flex-1">
                    <span className="font-medium text-stone-800">{item.label}</span>
                    {item.required && <span className="ml-1.5 text-[10px] text-rose-600 font-bold">必須</span>}
                    <span className="ml-2 text-stone-500 text-xs">({item.desc})</span>
                  </div>
                </div>
              ))}
            </div>

            {/* 送信ボタン */}
            <button
              onClick={handleOpenForm}
              className="w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-2.5 transition-all bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/30 hover:scale-[1.02] active:scale-[0.98] text-lg"
            >
              <Send className="w-5 h-5"/>
              アンケートに回答する
            </button>

            <p className="text-xs text-stone-500 text-center leading-relaxed">
              ※ ボタンを押すとGoogleフォームが新しいタブで開きます<br/>
              ※ ご回答内容は本研究の改善のためのみに使用されます
            </p>
          </div>
        </div>

        {/* QRコード案内(オプション) */}
        <div className="mt-6 bg-white/60 backdrop-blur rounded-2xl border border-white p-5 text-center">
          <p className="text-sm text-stone-600">
            スマートフォンから直接フォームを開きたい場合は<br/>
            学会ポスターのQRコードをご利用ください
          </p>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// チャットメッセージコンポーネント
// ============================================================
function DoctorMessage({ children, time, withAvatar = true }) {
  return (
    <div className="flex gap-2 mb-1.5 animate-fadeIn">
      <div className="w-9 shrink-0">
        {withAvatar && (
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-md">
            <Stethoscope className="w-4 h-4 text-white" strokeWidth={2.5}/>
          </div>
        )}
      </div>
      <div className="flex flex-col items-start max-w-[82%]">
        {withAvatar && <div className="text-[11px] text-stone-500 mb-0.5 ml-1">めまい外来</div>}
        <div className="flex items-end gap-1.5">
          <div className="bg-white rounded-2xl rounded-tl-md shadow-sm border border-stone-100 px-4 py-2.5 text-stone-800 text-[15px] leading-relaxed">
            {children}
          </div>
          {time && <div className="text-[10px] text-stone-400 pb-0.5 whitespace-nowrap">{time}</div>}
        </div>
      </div>
    </div>
  );
}

function PatientMessage({ children, time }) {
  return (
    <div className="flex gap-2 mb-1.5 justify-end animate-fadeIn">
      <div className="flex flex-col items-end max-w-[82%]">
        <div className="flex items-end gap-1.5">
          {time && <div className="text-[10px] text-stone-400 pb-0.5 whitespace-nowrap">{time}</div>}
          <div className="bg-gradient-to-br from-amber-400 to-orange-500 text-white rounded-2xl rounded-tr-md shadow-sm px-4 py-2.5 text-[15px] leading-relaxed">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex gap-2 mb-1.5 animate-fadeIn">
      <div className="w-9 shrink-0">
        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-md">
          <Stethoscope className="w-4 h-4 text-white" strokeWidth={2.5}/>
        </div>
      </div>
      <div className="bg-white rounded-2xl rounded-tl-md shadow-sm border border-stone-100 px-4 py-3.5">
        <div className="flex gap-1">
          <span className="w-2 h-2 rounded-full bg-stone-400 animate-bounce" style={{animationDelay: '0ms'}}/>
          <span className="w-2 h-2 rounded-full bg-stone-400 animate-bounce" style={{animationDelay: '150ms'}}/>
          <span className="w-2 h-2 rounded-full bg-stone-400 animate-bounce" style={{animationDelay: '300ms'}}/>
        </div>
      </div>
    </div>
  );
}

function getCurrentTime() {
  const d = new Date();
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// ============================================================
// メインアプリ
// ============================================================
export default function VertigoQuestionnaireApp() {
  const [view, setView] = useState('start');
  const [answers, setAnswers] = useState({});
  const [currentQid, setCurrentQid] = useState('Q1');
  const [askedQids, setAskedQids] = useState(['Q1']);
  const [showQR, setShowQR] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [pendingMultiple, setPendingMultiple] = useState({});
  const [pendingInt, setPendingInt] = useState(null);   // { qid, option, num }
  const messagesEndRef = useRef(null);

  const flow = useMemo(() => getQuestionFlow(answers), [answers]);
  const currentIdx = flow.indexOf(currentQid);
  const progress = currentIdx >= 0 ? Math.min(100, Math.round(((currentIdx + 1) / Math.max(flow.length, 18)) * 100)) : 0;

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [askedQids, isTyping, currentQid, pendingMultiple]);

  const handleSingleSelect = (option) => {
    if (option.input === 'int') { setPendingInt({ qid: currentQid, option, num: '' }); return; }
    setPendingInt(null);
    const newAnswers = { ...answers, [currentQid]: { value: option.value } };
    setAnswers(newAnswers);
    proceedToNext(newAnswers);
  };

  const intOk = (n) => /^[0-9]{1,3}$/.test(n) && Number(n) > 0;
  const handleIntConfirm = () => {
    if (!pendingInt || !intOk(pendingInt.num)) return;
    const newAnswers = { ...answers, [currentQid]: { value: pendingInt.option.value, num: String(Number(pendingInt.num)) } };
    setPendingInt(null);
    setAnswers(newAnswers);
    proceedToNext(newAnswers);
  };

  const handleMultipleToggle = (option) => {
    const cur = pendingMultiple[currentQid] || [];
    const next = cur.includes(option.value) ? cur.filter(v => v !== option.value) : [...cur, option.value];
    setPendingMultiple({ ...pendingMultiple, [currentQid]: next });
  };

  const handleMultipleConfirm = () => {
    const values = pendingMultiple[currentQid] || [];
    if (values.length === 0) return;
    const newAnswers = { ...answers, [currentQid]: { value: values } };
    setAnswers(newAnswers);
    proceedToNext(newAnswers);
  };

  const proceedToNext = (newAnswers) => {
    const newFlow = getQuestionFlow(newAnswers);
    const idx = newFlow.indexOf(currentQid);
    if (idx >= 0 && idx < newFlow.length - 1) {
      const nextQid = newFlow[idx + 1];
      setIsTyping(true);
      setTimeout(() => {
        setIsTyping(false);
        setCurrentQid(nextQid);
        setAskedQids(prev => [...prev, nextQid]);
      }, 700);
    } else {
      setIsTyping(true);
      setTimeout(() => {
        setIsTyping(false);
        setView('result');
      }, 800);
    }
  };

  const handleStart = () => {
    setAnswers({}); setCurrentQid('Q1'); setAskedQids(['Q1']); setPendingMultiple({}); setPendingInt(null);
    setView('quiz');
  };

  const handleReset = () => {
    setAnswers({}); setCurrentQid('Q1'); setAskedQids(['Q1']); setPendingMultiple({}); setPendingInt(null);
    setView('start');
  };

  const karte = useMemo(() => generateKarte(answers), [answers]);
  const karteSections = karte.sections;
  const karteText = useMemo(() => karteSections.map(s => `【${s.label}】${s.text}`).join('\n'), [karteSections]);

  // === START SCREEN ===
  if (view === 'start') {
    return (
      <>
        <style>{`@keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } } .animate-fadeIn { animation: fadeIn 0.4s ease-out; }`}</style>
        <div className="min-h-screen bg-gradient-to-br from-amber-50 via-orange-50 to-rose-50 relative overflow-hidden">
          <div className="absolute inset-0 opacity-30 pointer-events-none">
            <div className="absolute top-10 left-10 w-64 h-64 bg-amber-200 rounded-full blur-3xl"/>
            <div className="absolute bottom-20 right-10 w-72 h-72 bg-rose-200 rounded-full blur-3xl"/>
            <div className="absolute top-1/2 left-1/3 w-48 h-48 bg-orange-200 rounded-full blur-3xl"/>
          </div>
          <div className="relative max-w-2xl mx-auto px-6 py-12">
            <header className="text-center mb-10">
              <div className="inline-flex items-center gap-2 mb-4 px-4 py-1.5 bg-white/70 backdrop-blur rounded-full border border-amber-200">
                <Sparkles className="w-4 h-4 text-amber-600"/>
                <span className="text-sm text-amber-900 font-medium tracking-wide">学会デモ用 — めまい診療AI支援研究（第二報・改訂版）</span>
              </div>
              <h1 className="text-4xl md:text-5xl font-bold text-stone-800 mb-3 leading-tight" style={{fontFamily: '"Hiragino Mincho ProN", "Yu Mincho", serif'}}>めまい問診</h1>
              <p className="text-stone-600 tracking-wide">Web Questionnaire for Vertigo & Dizziness</p>
            </header>
            <div className="bg-white/80 backdrop-blur-sm rounded-3xl shadow-xl border border-white p-8 md:p-10 mb-6">
              <div className="flex justify-center mb-6"><VertigoIllustration className="w-40 h-40"/></div>
              <h2 className="text-2xl font-bold text-stone-800 text-center mb-3" style={{fontFamily: '"Hiragino Mincho ProN", serif'}}>めまいについて教えてください</h2>
              <p className="text-stone-600 text-center mb-8 leading-relaxed">
                ICVD国際前庭疾患分類に基づいた問診です。<br/>
                所要時間は<strong className="text-amber-700">3〜5分</strong>程度です。
              </p>
              <div className="grid grid-cols-3 gap-3 mb-8">
                {[
                  { icon: Stethoscope, label: 'ICVD準拠', desc: '14疾患を網羅' },
                  { icon: Brain, label: 'AI連携', desc: '鑑別診断支援' },
                  { icon: FileText, label: 'カルテ出力', desc: '構造化テキスト' }
                ].map((f, i) => (
                  <div key={i} className="text-center p-3 bg-amber-50 rounded-2xl">
                    <f.icon className="w-6 h-6 mx-auto mb-1.5 text-amber-700"/>
                    <div className="text-xs font-bold text-stone-700">{f.label}</div>
                    <div className="text-[10px] text-stone-500">{f.desc}</div>
                  </div>
                ))}
              </div>
              <button onClick={handleStart} className="w-full py-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold rounded-2xl shadow-lg shadow-amber-500/30 transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2 text-lg">
                はじめる<ChevronRight className="w-5 h-5"/>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
              <button onClick={() => setShowQR(true)} className="p-5 bg-white/70 backdrop-blur rounded-2xl border border-white hover:bg-white/90 transition-all text-left group">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-stone-800 rounded-xl group-hover:bg-amber-600 transition-colors"><QrCode className="w-5 h-5 text-white"/></div>
                  <div>
                    <div className="font-bold text-stone-800 mb-0.5">QRコードで共有</div>
                    <div className="text-sm text-stone-600">他の先生にも試してもらう</div>
                  </div>
                </div>
              </button>
              <button onClick={() => setView('feedback')} className="p-5 bg-white/70 backdrop-blur rounded-2xl border border-white hover:bg-white/90 transition-all text-left group">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-stone-800 rounded-xl group-hover:bg-amber-600 transition-colors"><MessageSquare className="w-5 h-5 text-white"/></div>
                  <div>
                    <div className="font-bold text-stone-800 mb-0.5">ご意見をお寄せください</div>
                    <div className="text-sm text-stone-600">先生方のご意見・改善提案</div>
                  </div>
                </div>
              </button>
            </div>
            <footer className="text-center text-xs text-stone-500 mt-8 leading-relaxed">
              <p className="font-medium">せきね耳鼻咽喉科医院 × 徳島大学耳鼻咽喉科</p>
              <p>関根和教 ・ 佐藤豪 ・ 高岡奨 ・ 戸村美紀 ・ 北村嘉章</p>
            </footer>
          </div>
          {showQR && <QRModal onClose={() => setShowQR(false)}/>}
        </div>
      </>
    );
  }

  if (view === 'feedback') return <FeedbackView onBack={() => setView('start')}/>;

  // === RESULT SCREEN ===
  if (view === 'result') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-stone-50 to-amber-50">
        <div className="max-w-3xl mx-auto px-6 py-10">
          <header className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2.5 bg-emerald-100 rounded-xl"><CheckCircle2 className="w-7 h-7 text-emerald-600"/></div>
              <div>
                <h1 className="text-3xl font-bold text-stone-800" style={{fontFamily: '"Hiragino Mincho ProN", "Yu Mincho", serif'}}>問診完了</h1>
                <p className="text-stone-600 text-sm">ご回答ありがとうございました</p>
              </div>
            </div>
          </header>
          <div className="bg-white rounded-3xl shadow-xl border border-stone-200 overflow-hidden mb-6">
            <div className="px-6 py-4 bg-stone-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5"/>
                <h2 className="font-bold">カルテ出力プレビュー</h2>
              </div>
              <CopyButton text={karteText}/>
            </div>
            <div className="p-6 bg-stone-50">
              <div className="bg-white rounded-2xl p-6 border border-stone-200 text-sm leading-relaxed text-stone-800 whitespace-pre-wrap" style={{fontFamily: '"Yu Gothic", "Hiragino Sans", sans-serif'}}>
                {karte.urgent && (
                  <div className="mb-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 text-rose-700 text-xs font-bold">
                    <ShieldAlert className="w-3.5 h-3.5"/> 緊急フラグ：危険徴候の選択あり
                  </div>
                )}
                {karteSections.length === 0 ? <span className="text-stone-400">回答がありません</span> :
                  karteSections.map((s, i) => (
                    <div key={i} className="mb-1.5">
                      <span className={`font-bold ${s.label === '危険徴候' || s.label === '要確認' ? 'text-rose-700' : 'text-amber-700'}`}>【{s.label}】</span>
                      <span className={s.label === '危険徴候' ? 'text-rose-700' : ''}>{s.text}</span>
                    </div>
                  ))
                }
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button onClick={handleReset} className="px-5 py-3.5 bg-white border-2 border-stone-200 text-stone-700 font-bold rounded-2xl hover:bg-stone-50 transition-all flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4"/> 最初から
            </button>
            <button onClick={() => setShowQR(true)} className="px-5 py-3.5 bg-white border-2 border-stone-200 text-stone-700 font-bold rounded-2xl hover:bg-stone-50 transition-all flex items-center justify-center gap-2">
              <Share2 className="w-4 h-4"/> QRコード
            </button>
            <button onClick={() => setView('feedback')} className="px-5 py-3.5 bg-stone-800 text-white font-bold rounded-2xl hover:bg-stone-900 transition-all flex items-center justify-center gap-2">
              <MessageSquare className="w-4 h-4"/> ご意見を送る
            </button>
          </div>
        </div>
        {showQR && <QRModal onClose={() => setShowQR(false)}/>}
      </div>
    );
  }

  // === QUIZ SCREEN (CHAT STYLE) ===
  return (
    <>
      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        .animate-fadeIn { animation: fadeIn 0.4s ease-out; }
      `}</style>
      <div className="min-h-screen flex flex-col bg-gradient-to-b from-amber-50 via-orange-50/50 to-stone-50">
        <div className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-stone-200 shadow-sm">
          <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
            <button onClick={handleReset} className="p-1.5 -ml-1.5 hover:bg-stone-100 rounded-full transition-colors">
              <ArrowLeft className="w-5 h-5 text-stone-600"/>
            </button>
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shrink-0 shadow-md">
              <Stethoscope className="w-5 h-5 text-white" strokeWidth={2.5}/>
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-bold text-stone-800 text-[15px]" style={{fontFamily: '"Hiragino Mincho ProN", serif'}}>めまい外来 受付</div>
              <div className="text-[11px] text-stone-500 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"/>
                オンライン
              </div>
            </div>
            <div className="text-xs font-bold text-amber-700 tracking-wider px-3 py-1 bg-amber-50 rounded-full">
              {currentIdx + 1} / {flow.length}
            </div>
          </div>
          <div className="h-1 bg-stone-200">
            <div className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500" style={{ width: `${progress}%` }}/>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="max-w-2xl mx-auto px-4 py-5 pb-32">
            <DoctorMessage time={getCurrentTime()}>
              <div className="space-y-1">
                <div className="font-bold text-amber-700 text-sm mb-1">こんにちは 👋</div>
                <div>これからめまいについて、いくつか質問させていただきます。</div>
                <div className="text-sm text-stone-600 mt-2">分からない場合は「わからない」を選んでください。</div>
              </div>
            </DoctorMessage>

            {askedQids.map((qid) => {
              const q = QUESTIONS[qid];
              if (!q) return null;
              const isCurrent = qid === currentQid;
              const ans = answers[qid];
              const isAnswered = ans !== undefined;
              const Icon = q.icon || CircleDot;
              const isDangerSign = q.isDangerSign;

              return (
                <React.Fragment key={qid}>
                  <DoctorMessage time={getCurrentTime()}>
                    <div className="flex items-start gap-2 mb-1.5">
                      <div className={`p-1 rounded-md mt-0.5 shrink-0 ${isDangerSign ? 'bg-rose-100' : 'bg-amber-100'}`}>
                        <Icon className={`w-3.5 h-3.5 ${isDangerSign ? 'text-rose-700' : 'text-amber-700'}`} strokeWidth={2.5}/>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className={`text-[10px] font-bold tracking-wider mb-0.5 ${isDangerSign ? 'text-rose-700' : 'text-amber-700'}`}>
                          {q.no || qid}{q.karteLabel ? ` ・ ${q.karteLabel}` : ''}
                        </div>
                        <div className="font-medium leading-relaxed">
                          {q.question}
                          {q.type === 'multiple' && (
                            <span className="ml-1.5 inline-block text-[11px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-md align-middle">【複数選択可】</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </DoctorMessage>

                  {isAnswered ? (
                    <PatientMessage time={getCurrentTime()}>
                      {q.type === 'multiple' ? (
                        <div className="space-y-0.5">
                          {(Array.isArray(ans.value) ? ans.value : [ans.value]).map((v, i) => {
                            const opt = q.options.find(o => o.value === v);
                            return (
                              <div key={i} className="flex items-start gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 opacity-90"/>
                                <span>{opt?.label || v}</span>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div>{answerLabel(q, ans)}</div>
                      )}
                    </PatientMessage>
                  ) : isCurrent ? (
                    <div className="ml-11 mt-2 mb-3 space-y-2 animate-fadeIn">
                      {q.type === 'single' ? (
                        q.options.map((opt, i) => (
                          <button
                            key={i}
                            onClick={() => handleSingleSelect(opt)}
                            className={`block w-full max-w-[88%] px-4 py-2.5 text-left rounded-2xl border-2 transition-all ${
                              isDangerSign 
                                ? 'border-rose-200 bg-white hover:border-rose-400 hover:bg-rose-50 hover:shadow-md'
                                : 'border-amber-200 bg-white hover:border-amber-400 hover:bg-amber-50 hover:shadow-md'
                            } group`}
                          >
                            <div className="font-medium text-stone-800 group-hover:text-amber-700 transition-colors">{opt.input === 'int' ? opt.label.replace('###', '〇') : opt.label}</div>
                            {opt.sublabel && <div className="text-xs text-stone-500 mt-0.5">{opt.sublabel}</div>}
                          </button>
                        )).concat(pendingInt && pendingInt.qid === qid ? [
                          <div key="int" className="max-w-[88%] bg-white rounded-2xl border-2 border-amber-400 p-3 shadow-sm">
                            <div className="text-sm text-stone-600 mb-2">数字を入れてください</div>
                            <div className="flex items-center gap-2">
                              <input
                                type="number" inputMode="numeric" min="1" max="999" autoFocus
                                value={pendingInt.num}
                                onChange={(e) => setPendingInt({ ...pendingInt, num: e.target.value })}
                                onKeyDown={(e) => { if (e.key === 'Enter') handleIntConfirm(); }}
                                className="w-24 px-3 py-2 rounded-xl border-2 border-stone-200 focus:border-amber-400 outline-none text-lg text-right"
                              />
                              <span className="font-medium text-stone-800">{pendingInt.option.label.replace('###', '')}</span>
                              <button
                                onClick={handleIntConfirm}
                                disabled={!intOk(pendingInt.num)}
                                className={`ml-auto px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-1.5 ${intOk(pendingInt.num) ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white' : 'bg-stone-200 text-stone-400 cursor-not-allowed'}`}
                              >
                                <Send className="w-3.5 h-3.5"/> 決定
                              </button>
                            </div>
                          </div>
                        ] : [])
                      ) : (
                        <>
                          <div className="bg-white rounded-2xl border-2 border-amber-200 p-3 max-w-[92%] shadow-sm">
                            <div className="space-y-1.5">
                              {q.options.map((opt, i) => {
                                const cur = pendingMultiple[currentQid] || [];
                                const checked = cur.includes(opt.value);
                                return (
                                  <button
                                    key={i}
                                    onClick={() => handleMultipleToggle(opt)}
                                    className={`w-full px-3 py-2 rounded-xl border-2 transition-all text-left flex items-center gap-2.5 ${
                                      checked
                                        ? (isDangerSign ? 'border-rose-400 bg-rose-50' : 'border-amber-400 bg-amber-50')
                                        : 'border-stone-200 hover:border-stone-300 hover:bg-stone-50'
                                    }`}
                                  >
                                    <div className={`shrink-0 w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all ${
                                      checked
                                        ? (isDangerSign ? 'border-rose-500 bg-rose-500' : 'border-amber-500 bg-amber-500')
                                        : 'border-stone-300'
                                    }`}>
                                      {checked && <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3"><path d="M5 13l4 4L19 7"/></svg>}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <div className="font-medium text-stone-800 text-[14px]">{opt.label}</div>
                                      {opt.sublabel && <div className="text-[11px] text-stone-500 mt-0.5">{opt.sublabel}</div>}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <button
                            onClick={handleMultipleConfirm}
                            disabled={!pendingMultiple[currentQid] || pendingMultiple[currentQid].length === 0}
                            className={`px-5 py-2.5 rounded-2xl font-bold text-sm transition-all flex items-center gap-2 ${
                              pendingMultiple[currentQid] && pendingMultiple[currentQid].length > 0
                                ? (isDangerSign 
                                  ? 'bg-gradient-to-r from-rose-500 to-rose-600 text-white shadow-md shadow-rose-200 hover:scale-[1.02]'
                                  : 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-amber-200 hover:scale-[1.02]')
                                : 'bg-stone-200 text-stone-400 cursor-not-allowed'
                            }`}
                          >
                            <Send className="w-3.5 h-3.5"/>
                            送信 {pendingMultiple[currentQid]?.length > 0 && `(${pendingMultiple[currentQid].length})`}
                          </button>
                        </>
                      )}
                    </div>
                  ) : null}
                </React.Fragment>
              );
            })}

            {isTyping && <TypingIndicator/>}
            <div ref={messagesEndRef} className="h-2"/>
          </div>
        </div>
      </div>
    </>
  );
}
