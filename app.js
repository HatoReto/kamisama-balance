/**
* 神様のバランス調整 - Phase 5 Final Engine
* - Phase 1〜4 全機能維持
* - 結果（レアリティ・隠しイベント有無）に応じたX投稿文の自動生成＆X共有リンク起動
* - 投稿テキストのワンタップコピー補助
*/
const DATA_URL = "./weaknesses.json";
const SITE_NAME = "神様のバランス調整";
const HASHTAG = "#神様のバランス調整";
const STORAGE_KEY = "kamisama_balance_save_v1";
// 1. レアリティ確率テーブル（合計100%）
const RARITY_CONFIG = [
 { rarity: "N", weight: 50, targetCount: 100, duration: 1150 },
 { rarity: "R", weight: 28, targetCount: 80, duration: 1350 },
 { rarity: "SR", weight: 15, targetCount: 60, duration: 1600 },
 { rarity: "SSR", weight: 6, targetCount: 40, duration: 1950 },
 { rarity: "UR", weight: 1, targetCount: 20, duration: 2450 }
];
// 2. 神様の気まぐれ（隠しイベント設定・通常抽選とは別枠管理）
const WHIM_EVENT_CONFIG = {
 totalEventRate: 0.05,
 events: [
   {
     id: "MISCALCULATION",
     label: "神様の手違い",
     weight: 35,
     bannerText: "✦ 隠しイベント：神様の手違い ✦",
     buildResult: (strengthText, categoryKey, weaknessDb) => {
       const otherPool = weaknessDb.filter((w) => w.category !== categoryKey);
       const picked = otherPool[Math.floor(Math.random() * otherPool.length)] || weaknessDb[0];
       return {
         ...picked,
         isSpecialEvent: true,
         eventLabel: "神様の手違い",
         title: `【手違い】${picked.title}`,
         godComment: `「おや？ 『${strengthText}』の帳簿と別の短所がくっついてしまったようじゃ……まあいい、これも運命じゃ！」`
       };
     }
   },
   {
     id: "FAVORITE",
     label: "神様のお気に入り",
     weight: 25,
     bannerText: "✦ 隠しイベント：神様のお気に入り ✦",
     buildResult: (strengthText, categoryKey) => ({
       id: "EV-FAV",
       rarity: "UR",
       category: categoryKey,
       isSpecialEvent: true,
       eventLabel: "神様のお気に入り",
       title: "今回は短所なし！（神様からの特別免除）",
       description: `「${strengthText}」という輝きがあまりにも眩しく、天秤の針が完全に振り切れてしまった。代償は後日払い（かもしれない）。`,
       godComment: `「うむ、今日のそなたの『${strengthText}』は実に見事じゃ！ 今回は特別に短所を見逃してやろう！」`
     })
   },
   {
     id: "JEALOUSY",
     label: "神様の嫉妬",
     weight: 20,
     bannerText: "✦ 隠しイベント：神様の嫉妬 ✦",
     buildResult: (strengthText, categoryKey, weaknessDb) => {
       const sharpPool = weaknessDb.filter((w) => w.rarity === "SR" || w.rarity === "SSR" || w.rarity === "UR");
       const picked = sharpPool[Math.floor(Math.random() * sharpPool.length)] || weaknessDb[0];
       return {
         ...picked,
         isSpecialEvent: true,
         eventLabel: "神様の嫉妬",
         title: `【少し辛口】${picked.title}`,
         godComment: `「『${strengthText}』だと？ ほほう……天界のワシより鼻が高いのう。少しだけ厳しい目線で見てやろう。」`
       };
     }
   },
   {
     id: "BLESSING",
     label: "神様の祝福",
     weight: 20,
     bannerText: "✦ 隠しイベント：神様の祝福 ✦",
     buildResult: (strengthText, categoryKey, weaknessDb) => {
       const highPool = weaknessDb.filter((w) => w.rarity === "SSR" || w.rarity === "UR");
       const picked = highPool[Math.floor(Math.random() * highPool.length)] || weaknessDb[0];
       return {
         ...picked,
         isSpecialEvent: true,
         eventLabel: "神様の祝福",
         title: `【祝福の代償】${picked.title}`,
         godComment: `「大いなる長所には、大いなる物語が伴うものじゃ。この重みを受け止められる器が、そなたにはある。」`
       };
     }
   }
 ]
};
// 3. 隠し称号定義（後から配列に要素を追加するだけで拡張可能）
const TITLES_CONFIG = [
 {
   id: "FIRST_COMPENSATION",
   name: "初めての代償",
   description: "初回ガチャを引く",
   check: (state) => state.drawCount >= 1
 },
 {
   id: "FIRST_ENCOUNTER",
   name: "神様との初対面",
   description: "ガチャを10回引く",
   check: (state) => state.drawCount >= 10
 },
 {
   id: "GOD_REGULAR",
   name: "神様の常連",
   description: "ガチャを50回引く",
   check: (state) => state.drawCount >= 50
 },
 {
   id: "LOVED_BY_GOD",
   name: "神に愛された者",
   description: "URの短所を1回引く",
   check: (state) => state.urCount >= 1
 },
 {
   id: "GOLDEN_FATE",
   name: "金色の運命",
   description: "SSRを累計5回引く",
   check: (state) => state.ssrCount >= 5
 },
 {
   id: "FLAW_COLLECTOR",
   name: "欠点収集家",
   description: "50種類の短所を獲得する",
   check: (state) => state.unlockedIds.length >= 50
 },
 {
   id: "OMNISCIENCE_PATH",
   name: "全知全能への道",
   description: "短所図鑑を100%完成させる",
   check: (state, totalDbCount) => totalDbCount > 0 && state.unlockedIds.length >= totalDbCount
 }
];
// 4. 長所カテゴリー定義（10分類）
const CATEGORIES = {
 KINDNESS: "優しさ・思いやり",
 SOCIAL: "社交性・コミュニケーション",
 EFFORT: "努力・継続力",
 INTELLECT: "頭脳・知性",
 ACTION: "行動力・積極性",
 CONFIDENCE: "自信・自己肯定感",
 RESPONSIBILITY: "責任感・真面目さ",
 TALENT: "個性・才能",
 EMPATHY: "感受性・共感力",
 OTHER: "その他"
};
const RELATED_CATEGORIES = {
 KINDNESS: ["EMPATHY", "RESPONSIBILITY", "SOCIAL"],
 SOCIAL: ["KINDNESS", "ACTION", "EMPATHY"],
 EFFORT: ["RESPONSIBILITY", "ACTION", "CONFIDENCE"],
 INTELLECT: ["TALENT", "RESPONSIBILITY", "EFFORT"],
 ACTION: ["CONFIDENCE", "SOCIAL", "EFFORT"],
 CONFIDENCE: ["ACTION", "TALENT", "EFFORT"],
 RESPONSIBILITY: ["EFFORT", "KINDNESS", "INTELLECT"],
 TALENT: ["INTELLECT", "EMPATHY", "CONFIDENCE"],
 EMPATHY: ["KINDNESS", "SOCIAL", "TALENT"],
 OTHER: ["KINDNESS", "SOCIAL", "EFFORT", "INTELLECT"]
};
const CATEGORY_RULES = [
 {
   category: "KINDNESS",
   keywords: [
     { word: "優し", score: 4 },
     { word: "やさし", score: 4 },
     { word: "思いやり", score: 5 },
     { word: "親切", score: 4 },
     { word: "気配り", score: 4 },
     { word: "気遣い", score: 4 },
     { word: "穏やか", score: 3 },
     { word: "温厚", score: 3 },
     { word: "面倒見", score: 4 },
     { word: "献身", score: 4 }
   ]
 },
 {
   category: "SOCIAL",
   keywords: [
     { word: "誰とでも仲良", score: 5 },
     { word: "仲良", score: 3 },
     { word: "社交", score: 5 },
     { word: "コミュ", score: 4 },
     { word: "話しかけ", score: 4 },
     { word: "聞き上手", score: 4 },
     { word: "友達", score: 3 },
     { word: "明るい", score: 2 },
     { word: "盛り上げ", score: 4 },
     { word: "愛想", score: 3 }
   ]
 },
 {
   category: "EFFORT",
   keywords: [
     { word: "努力", score: 5 },
     { word: "継続", score: 5 },
     { word: "コツコツ", score: 5 },
     { word: "諦めない", score: 4 },
     { word: "あきらめない", score: 4 },
     { word: "粘り", score: 4 },
     { word: "習慣", score: 3 },
     { word: "勉強", score: 3 },
     { word: "練習", score: 3 },
     { word: "ストイック", score: 4 }
   ]
 },
 {
   category: "INTELLECT",
   keywords: [
     { word: "頭がいい", score: 5 },
     { word: "頭が良", score: 5 },
     { word: "知性", score: 5 },
     { word: "論理", score: 4 },
     { word: "分析", score: 4 },
     { word: "冷静", score: 3 },
     { word: "記憶", score: 4 },
     { word: "発想", score: 3 },
     { word: "理解力", score: 4 },
     { word: "賢い", score: 4 }
   ]
 },
 {
   category: "ACTION",
   keywords: [
     { word: "行動力", score: 5 },
     { word: "行動", score: 3 },
     { word: "積極", score: 4 },
     { word: "挑戦", score: 4 },
     { word: "チャレンジ", score: 4 },
     { word: "フットワーク", score: 5 },
     { word: "決断", score: 4 },
     { word: "実行", score: 4 },
     { word: "リーダー", score: 3 }
   ]
 },
 {
   category: "CONFIDENCE",
   keywords: [
     { word: "ポジティブ", score: 5 },
     { word: "前向き", score: 4 },
     { word: "自信", score: 4 },
     { word: "自己肯定", score: 5 },
     { word: "楽観", score: 4 },
     { word: "堂々", score: 4 },
     { word: "メンタル", score: 3 },
     { word: "打たれ強い", score: 4 }
   ]
 },
 {
   category: "RESPONSIBILITY",
   keywords: [
     { word: "責任感", score: 5 },
     { word: "責任", score: 3 },
     { word: "真面目", score: 4 },
     { word: "まじめ", score: 4 },
     { word: "誠実", score: 4 },
     { word: "丁寧", score: 3 },
     { word: "几帳面", score: 4 },
     { word: "約束", score: 3 },
     { word: "時間", score: 2 }
   ]
 },
 {
   category: "TALENT",
   keywords: [
     { word: "個性", score: 4 },
     { word: "才能", score: 5 },
     { word: "センス", score: 4 },
     { word: "独創", score: 4 },
     { word: "独特", score: 3 },
     { word: "器用", score: 4 },
     { word: "クリエイティブ", score: 4 },
     { word: "直感", score: 3 }
   ]
 },
 {
   category: "EMPATHY",
   keywords: [
     { word: "人の気持ち", score: 5 },
     { word: "気持ちを理解", score: 5 },
     { word: "感受性", score: 5 },
     { word: "共感", score: 4 },
     { word: "空気を読む", score: 4 },
     { word: "察する", score: 4 },
     { word: "繊細", score: 3 },
     { word: "寄り添", score: 4 }
   ]
 }
];
// ===== DOM要素 =====
const tabPlay = document.getElementById("tabPlay");
const tabDex = document.getElementById("tabDex");
const tabTitles = document.getElementById("tabTitles");
const viewPlay = document.getElementById("viewPlay");
const viewDex = document.getElementById("viewDex");
const viewTitles = document.getElementById("viewTitles");
const soundToggleBtn = document.getElementById("soundToggleBtn");
const soundIcon = document.getElementById("soundIcon");
const soundLabel = document.getElementById("soundLabel");
const form = document.getElementById("balanceForm");
const strengthInput = document.getElementById("strengthInput");
const charCount = document.getElementById("charCount");
const errorMessage = document.getElementById("errorMessage");
const chips = document.querySelectorAll(".chip");
const inputSection = document.getElementById("inputSection");
const resultSection = document.getElementById("resultSection");
const judgingOverlay = document.getElementById("judgingOverlay");
const judgingLight = document.getElementById("judgingLight");
const sparkleLayer = document.getElementById("sparkleLayer");
const judgingRarityBanner = document.getElementById("judgingRarityBanner");
const judgingText = document.getElementById("judgingText");
const resultCard = document.getElementById("resultCard");
const specialEventBanner = document.getElementById("specialEventBanner");
const resultCategoryBadge = document.getElementById("resultCategoryBadge");
const resultRarityBadge = document.getElementById("resultRarityBadge");
const resultStrength = document.getElementById("resultStrength");
const resultLeadSentence = document.getElementById("resultLeadSentence");
const resultWeaknessTitle = document.getElementById("resultWeaknessTitle");
const resultWeaknessDesc = document.getElementById("resultWeaknessDesc");
const resultGodComment = document.getElementById("resultGodComment");
const resultIdTag = document.getElementById("resultIdTag");
const shareXBtn = document.getElementById("shareXBtn");
const copyShareTextBtn = document.getElementById("copyShareTextBtn");
const shareTextPreview = document.getElementById("shareTextPreview");
const saveImageBtn = document.getElementById("saveImageBtn");
const imageStatusMsg = document.getElementById("imageStatusMsg");
const generatedImagePreviewWrap = document.getElementById("generatedImagePreviewWrap");
const generatedImagePreview = document.getElementById("generatedImagePreview");
const shareCanvas = document.getElementById("shareCanvas");
const retryBtn = document.getElementById("retryBtn");
const rerollSameBtn = document.getElementById("rerollSameBtn");
const dexRateValue = document.getElementById("dexRateValue");
const dexCountText = document.getElementById("dexCountText");
const dexRarityBreakdown = document.getElementById("dexRarityBreakdown");
const dexList = document.getElementById("dexList");
const filterBtns = document.querySelectorAll(".filter-btn");
const titleProgressText = document.getElementById("titleProgressText");
const statDrawCount = document.getElementById("statDrawCount");
const statSsrCount = document.getElementById("statSsrCount");
const statUrCount = document.getElementById("statUrCount");
const titleList = document.getElementById("titleList");
const titleToast = document.getElementById("titleToast");
const titleToastName = document.getElementById("titleToastName");
const titleToastDesc = document.getElementById("titleToastDesc");
// 状態管理
let weaknessDb = [];
let currentStrength = "";
let currentCategoryKey = "OTHER";
let currentWeakness = null;
let currentShareText = "";
let recentWeaknessIds = [];
const RECENT_HISTORY_LIMIT = 12;
let soundEnabled = true;
let audioCtx = null;
let currentDexFilter = "ALL";
let toastTimer = null;
let saveState = {
 drawCount: 0,
 ssrCount: 0,
 urCount: 0,
 unlockedIds: [],
 unlockedTitleIds: []
};
// ===== localStorage 読み書き =====
function loadSaveState() {
 try {
   const raw = window.localStorage.getItem(STORAGE_KEY);
   if (!raw) return;
   const parsed = JSON.parse(raw);
   if (parsed && typeof parsed === "object") {
     saveState = {
       drawCount: Number(parsed.drawCount) || 0,
       ssrCount: Number(parsed.ssrCount) || 0,
       urCount: Number(parsed.urCount) || 0,
       unlockedIds: Array.isArray(parsed.unlockedIds) ? parsed.unlockedIds : [],
       unlockedTitleIds: Array.isArray(parsed.unlockedTitleIds) ? parsed.unlockedTitleIds : []
     };
   }
 } catch (_e) {}
}
function persistSaveState() {
 try {
   window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saveState));
 } catch (_e) {}
}
// ===== Web Audio API 効果音エンジン =====
function getAudioContext() {
 if (!soundEnabled) return null;
 const AudioContextClass = window.AudioContext || window.webkitAudioContext;
 if (!AudioContextClass) return null;
 if (!audioCtx) {
   audioCtx = new AudioContextClass();
 }
 if (audioCtx.state === "suspended") {
   audioCtx.resume().catch(() => {});
 }
 return audioCtx;
}
function playTone(freq, duration, type = "sine", delay = 0, gainPeak = 0.14) {
 const ctx = getAudioContext();
 if (!ctx) return;
 const now = ctx.currentTime + delay;
 const osc = ctx.createOscillator();
 const gain = ctx.createGain();
 osc.type = type;
 osc.frequency.setValueAtTime(freq, now);
 gain.gain.setValueAtTime(0.0001, now);
 gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
 gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
 osc.connect(gain);
 gain.connect(ctx.destination);
 osc.start(now);
 osc.stop(now + duration + 0.03);
}
function playSoundEffect(name) {
 if (!soundEnabled) return;
 try {
   if (name === "click") {
     playTone(620, 0.08, "triangle", 0, 0.1);
   } else if (name === "judgeStart") {
     playTone(440, 0.16, "sine", 0, 0.11);
     playTone(554.37, 0.18, "sine", 0.11, 0.11);
     playTone(659.25, 0.25, "sine", 0.22, 0.12);
   } else if (name === "reveal_N") {
     playTone(523.25, 0.16, "triangle", 0, 0.12);
     playTone(659.25, 0.22, "triangle", 0.1, 0.12);
   } else if (name === "reveal_R") {
     playTone(587.33, 0.14, "triangle", 0, 0.13);
     playTone(783.99, 0.24, "triangle", 0.1, 0.13);
   } else if (name === "reveal_SR") {
     playTone(659.25, 0.14, "sawtooth", 0, 0.08);
     playTone(880, 0.16, "triangle", 0.1, 0.14);
     playTone(1174.66, 0.28, "triangle", 0.2, 0.14);
   } else if (name === "reveal_SSR") {
     [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
       playTone(freq, 0.24, "triangle", idx * 0.09, 0.15);
     });
   } else if (name === "reveal_UR") {
     [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98].forEach((freq, idx) => {
       playTone(freq, 0.3, "triangle", idx * 0.08, 0.16);
     });
   } else if (name === "titleUnlock" || name === "save") {
     playTone(880, 0.12, "sine", 0, 0.12);
     playTone(1174.66, 0.22, "sine", 0.1, 0.13);
   }
 } catch (_e) {}
}
function updateSoundButtonUI() {
 soundToggleBtn.setAttribute("aria-pressed", String(soundEnabled));
 soundToggleBtn.classList.toggle("muted", !soundEnabled);
 soundIcon.textContent = soundEnabled ? "🔊" : "🔇";
 soundLabel.textContent = soundEnabled ? "効果音：ON" : "効果音：OFF";
}
// ===== データベース構築（300件保証） =====
function buildFull300Database(loadedItems = []) {
 const validCategories = Object.keys(CATEGORIES);
 const sanitized = Array.isArray(loadedItems)
   ? loadedItems.filter(
       (item) =>
         item &&
         typeof item.title === "string" &&
         typeof item.description === "string" &&
         typeof item.godComment === "string" &&
         RARITY_CONFIG.some((r) => r.rarity === item.rarity) &&
         validCategories.includes(item.category)
     )
   : [];
 const result = [];
 const usedTitles = new Set();
 for (const item of sanitized) {
   if (!usedTitles.has(item.title)) {
     usedTitles.add(item.title);
     result.push({
       id: item.id || `W-${String(result.length + 1).padStart(3, "0")}`,
       rarity: item.rarity,
       category: item.category,
       title: item.title,
       description: item.description,
       godComment: item.godComment
     });
   }
 }
 const toneTemplates = {
   N: [
     {
       title: (catName, idx) => `${catName}が発揮された直後に小さな凡ミスをする（#${idx}）`,
       desc: (catName, idx) => `${catName}という強みが光った数分後、靴紐がほどけたり財布をポケットの中で探し回ったりする（調整コード#${idx}）。`,
       god: () => "「大輪の花のそばには、小さな雑草も揺れておるものじゃ。」"
     },
     {
       title: (catName, idx) => `${catName}のスイッチがONのまま夜更かししてしまう（#${idx}）`,
       desc: (catName, idx) => `${catName}を活かそうと頭や心が冴えわたり、気づけば時計の針が深夜を回っている（調整コード#${idx}）。`,
       god: () => "「夜更かしは天界の星見には良いが、明日の眠気には気をつけなさい。」"
     }
   ],
   R: [
     {
       title: (catName, idx) => `${catName}が裏目に出て、周囲のペースと微妙にズレる（#${idx}）`,
       desc: (catName, idx) => `自分では良かれと思って${catName}を発揮しているのに、相手の温度感と半歩ずれて空回りしがち（調整コード#${idx}）。`,
       god: () => "「良かれと思って放った矢が、少しだけ風向きに流されておるぞ。」"
     },
     {
       title: (catName, idx) => `${catName}を優先するあまり、自分の休息を後回しにする（#${idx}）`,
       desc: (catName, idx) => `${catName}を保とうとする意識が強く、心や体の小さな疲れサインを見逃しやすい（調整コード#${idx}）。`,
       god: () => "「長所を磨く砥石も、たまには冷ましてやらねば熱を持つぞ。」"
     }
   ],
   SR: [
     {
       title: (catName, idx) => `${catName}という武器があるからこそ、別の弱点が見えにくくなる（#${idx}）`,
       desc: (catName, idx) => `${catName}で多くの場面を乗り切れるため、苦手な領域を克服する機会を先送りにしてしまう（調整コード#${idx}）。`,
       god: () => "「得意な道が広いほど、別の道の存在を忘れやすくなるのじゃ。」"
     },
     {
       title: (catName, idx) => `${catName}を期待されるほど、本音の弱音を吐きづらくなる（#${idx}）`,
       desc: (catName, idx) => `周囲から${catName}の人として見られることで、迷いや戸惑いを抱えた時に孤独を感じやすい（調整コード#${idx}）。`,
       god: () => "「期待に応える強さの裏で、あなたの心が置き去りにならぬようにな。」"
     }
   ],
   SSR: [
     {
       title: (catName, idx) => `${catName}を貫く代償として、心の余白が削られていく（#${idx}）`,
       desc: (catName, idx) => `${catName}に全力を注ぐ生き方は美しいが、何者でもない素のままの自分を休ませる時間が少なくなる（調整コード#${idx}）。`,
       god: () => "「すべてを捧げる前に、あなた自身の器がひび割れていないか確かめなさい。」"
     },
     {
       title: (catName, idx) => `${catName}が強すぎるゆえに、人との距離感に深い葛藤を抱える（#${idx}）`,
       desc: (catName, idx) => `${catName}があるからこそ深く関われる反面、踏み込みすぎた後の傷つきやすさも大きくなっていく（調整コード#${idx}）。`,
       god: () => "「深くつながる力を持つ者ほど、心の境界線を見つめ直す時が来るのじゃ。」"
     }
   ],
   UR: [
     {
       title: (catName, idx) => `${catName}が失われた時の自分を想像できず、執着に変わる（#${idx}）`,
       desc: (catName, idx) => `人生の軸が${catName}に強く結びつくほど、それが揺らいだ時に自己価値までも大きく揺さぶられる（調整コード#${idx}）。`,
       god: () => "「その力が尽きる日が来ても、あなたの魂そのものの光は消えぬのじゃぞ。」"
     }
   ]
 };
 let seq = result.length + 1;
 for (const cfg of RARITY_CONFIG) {
   const currentRarityCount = result.filter((item) => item.rarity === cfg.rarity).length;
   const needed = Math.max(0, cfg.targetCount - currentRarityCount);
   for (let i = 0; i < needed; i++) {
     const catKey = validCategories[(currentRarityCount + i) % validCategories.length];
     const catLabel = CATEGORIES[catKey];
     const templates = toneTemplates[cfg.rarity];
     const tpl = templates[(currentRarityCount + i) % templates.length];
     const serialNum = currentRarityCount + i + 1;
     let title = tpl.title(catLabel, serialNum);
     while (usedTitles.has(title)) {
       title = `${tpl.title(catLabel, serialNum)}・改`;
     }
     usedTitles.add(title);
     result.push({
       id: `W-${String(seq).padStart(3, "0")}`,
       rarity: cfg.rarity,
       category: catKey,
       title,
       description: tpl.desc(catLabel, serialNum),
       godComment: tpl.god()
     });
     seq++;
   }
 }
 return result;
}
async function initDatabase() {
 try {
   const res = await fetch(DATA_URL, { cache: "no-store" });
   if (!res.ok) throw new Error(`HTTP ${res.status}`);
   const jsonData = await res.json();
   weaknessDb = buildFull300Database(jsonData);
 } catch (_err) {
   weaknessDb = buildFull300Database([]);
 }
 renderDexView();
 renderTitlesView();
}
// ===== 抽選・分類・隠しイベントエンジン =====
function classifyStrength(text) {
 const normalized = text.trim().toLowerCase();
 let bestCategory = "OTHER";
 let highestScore = 0;
 for (const rule of CATEGORY_RULES) {
   let score = 0;
   for (const entry of rule.keywords) {
     if (normalized.includes(entry.word.toLowerCase())) {
       score += entry.score;
     }
   }
   if (score > highestScore) {
     highestScore = score;
     bestCategory = rule.category;
   }
 }
 return bestCategory;
}
function drawRarity() {
 const totalWeight = RARITY_CONFIG.reduce((sum, item) => sum + item.weight, 0);
 let random = Math.random() * totalWeight;
 for (const item of RARITY_CONFIG) {
   if (random < item.weight) {
     return item;
   }
   random -= item.weight;
 }
 return RARITY_CONFIG[0];
}
function pickFromPool(pool) {
 if (!pool || pool.length === 0) return null;
 const nonRecent = pool.filter((item) => !recentWeaknessIds.includes(item.id));
 const candidates = nonRecent.length > 0 ? nonRecent : pool;
 return candidates[Math.floor(Math.random() * candidates.length)];
}
function drawWeakness(categoryKey, rarity) {
 const exactPool = weaknessDb.filter(
   (item) => item.category === categoryKey && item.rarity === rarity
 );
 let chosen = pickFromPool(exactPool);
 if (!chosen) {
   const relatedKeys = RELATED_CATEGORIES[categoryKey] || [];
   for (const relKey of relatedKeys) {
     const relPool = weaknessDb.filter(
       (item) => item.category === relKey && item.rarity === rarity
     );
     chosen = pickFromPool(relPool);
     if (chosen) break;
   }
 }
 if (!chosen) {
   const otherPool = weaknessDb.filter(
     (item) => item.category === "OTHER" && item.rarity === rarity
   );
   chosen = pickFromPool(otherPool);
 }
 if (!chosen) {
   const sameRarityPool = weaknessDb.filter((item) => item.rarity === rarity);
   chosen = pickFromPool(sameRarityPool) || weaknessDb[0];
 }
 if (chosen) {
   recentWeaknessIds.push(chosen.id);
   if (recentWeaknessIds.length > RECENT_HISTORY_LIMIT) {
     recentWeaknessIds.shift();
   }
 }
 return { ...chosen, isSpecialEvent: false };
}
function rollWhimEvent(strengthText, categoryKey) {
 if (Math.random() >= WHIM_EVENT_CONFIG.totalEventRate) {
   return null;
 }
 const totalWeight = WHIM_EVENT_CONFIG.events.reduce((sum, ev) => sum + ev.weight, 0);
 let r = Math.random() * totalWeight;
 let selectedEvent = WHIM_EVENT_CONFIG.events[0];
 for (const ev of WHIM_EVENT_CONFIG.events) {
   if (r < ev.weight) {
     selectedEvent = ev;
     break;
   }
   r -= ev.weight;
 }
 const outcome = selectedEvent.buildResult(strengthText, categoryKey, weaknessDb);
 return {
   ...outcome,
   bannerText: selectedEvent.bannerText,
   duration: outcome.rarity === "UR" ? 2450 : 1950
 };
}
// ===== X投稿文の自動生成＆共有 =====
function buildSharePostText(strengthText, weakness) {
 const punchlineByRarity = {
   N: "神様、ちょっと可愛すぎない？笑",
   R: "神様、意外と鋭いところ突いてくるな……！",
   SR: "……いや、これ完全に図星なんだけど。",
   SSR: "神様、長所の代償が重すぎるって……！",
   UR: "1%のURを引き当ててしまった……神様、容赦ない！"
 };
 let hookLine = punchlineByRarity[weakness.rarity] || "神様のバランス調整、おそるべし。";
 if (weakness.isSpecialEvent && weakness.eventLabel) {
   hookLine = `隠しイベント「${weakness.eventLabel}」が発生！神様、気まぐれすぎる……！`;
 }
 return [
   `${SITE_NAME}を受けた結果、${weakness.rarity}の代償を授けられました。`,
   ``,
   `長所：${strengthText}`,
   `短所：${weakness.title}`,
   ``,
   `${hookLine}`,
   ``,
   HASHTAG
 ].join("\n");
}
function openXShareIntent() {
 if (!currentWeakness) return;
 playSoundEffect("click");
 const text = currentShareText || buildSharePostText(currentStrength, currentWeakness);
 const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
 window.open(url, "_blank", "noopener,noreferrer");
}
async function copyShareText() {
 if (!currentShareText) return;
 playSoundEffect("click");
 try {
   if (navigator.clipboard && navigator.clipboard.writeText) {
     await navigator.clipboard.writeText(currentShareText);
     imageStatusMsg.textContent = "X投稿文をコピーしました！";
     return;
   }
 } catch (_e) {}
 // フォールバックコピー
 const tempArea = document.createElement("textarea");
 tempArea.value = currentShareText;
 document.body.appendChild(tempArea);
 tempArea.select();
 try {
   document.execCommand("copy");
   imageStatusMsg.textContent = "X投稿文をコピーしました！";
 } catch (_e2) {
   imageStatusMsg.textContent = "投稿文を選択してコピーしてください。";
 }
 document.body.removeChild(tempArea);
}
// ===== 称号解除＆トースト表示 =====
function showTitleToast(titleObj) {
 titleToastName.textContent = `「${titleObj.name}」`;
 titleToastDesc.textContent = titleObj.description;
 titleToast.classList.remove("hidden");
 playSoundEffect("titleUnlock");
 if (toastTimer) {
   clearTimeout(toastTimer);
 }
 toastTimer = setTimeout(() => {
   titleToast.classList.add("hidden");
 }, 3400);
}
function recordOutcomeAndCheckTitles(outcome) {
 saveState.drawCount += 1;
 if (outcome.rarity === "SSR") {
   saveState.ssrCount += 1;
 } else if (outcome.rarity === "UR") {
   saveState.urCount += 1;
 }
 const existsInDb = weaknessDb.some((item) => item.id === outcome.id);
 if (existsInDb && !saveState.unlockedIds.includes(outcome.id)) {
   saveState.unlockedIds.push(outcome.id);
 }
 const newlyUnlocked = [];
 for (const t of TITLES_CONFIG) {
   if (!saveState.unlockedTitleIds.includes(t.id) && t.check(saveState, weaknessDb.length)) {
     saveState.unlockedTitleIds.push(t.id);
     newlyUnlocked.push(t);
   }
 }
 persistSaveState();
 renderDexView();
 renderTitlesView();
 if (newlyUnlocked.length > 0) {
   showTitleToast(newlyUnlocked[0]);
 }
}
// ===== 演出＆結果描画 =====
function spawnLightSparkles(count = 14) {
 sparkleLayer.innerHTML = "";
 const safeCount = Math.min(count, 24);
 for (let i = 0; i < safeCount; i++) {
   const dot = document.createElement("span");
   dot.className = "sparkle-dot";
   dot.style.left = `${12 + Math.random() * 76}%`;
   dot.style.top = `${18 + Math.random() * 64}%`;
   dot.style.animationDelay = `${(Math.random() * 0.5).toFixed(2)}s`;
   sparkleLayer.appendChild(dot);
 }
}
function executeJudgment(strengthText) {
 const trimmed = strengthText.trim();
 if (!trimmed) {
   errorMessage.textContent = "※ 神様に審査してもらう長所を入力してください。";
   strengthInput.focus();
   return;
 }
 if (weaknessDb.length === 0) {
   weaknessDb = buildFull300Database([]);
 }
 errorMessage.textContent = "";
 currentStrength = trimmed;
 const categoryKey = classifyStrength(trimmed);
 const whimOutcome = rollWhimEvent(trimmed, categoryKey);
 let finalOutcome;
 let duration;
 if (whimOutcome) {
   finalOutcome = whimOutcome;
   duration = whimOutcome.duration;
 } else {
   const rarityObj = drawRarity();
   const baseWeakness = drawWeakness(categoryKey, rarityObj.rarity);
   finalOutcome = {
     ...baseWeakness,
     isSpecialEvent: false,
     bannerText: ""
   };
   duration = rarityObj.duration;
 }
 playSoundEffect("judgeStart");
 judgingOverlay.className = "judging-overlay";
 judgingRarityBanner.className = "judging-rarity-banner hidden";
 judgingRarityBanner.textContent = "";
 sparkleLayer.innerHTML = "";
 judgingLight.style.opacity = "0";
 judgingText.textContent = `「${trimmed}」……ふむ、その長所の輝きを測っておる……`;
 judgingOverlay.classList.remove("hidden");
 setTimeout(() => {
   judgingOverlay.classList.add(`effect-${finalOutcome.rarity}`);
   judgingLight.style.opacity = "1";
   if (finalOutcome.isSpecialEvent) {
     judgingRarityBanner.textContent = finalOutcome.bannerText;
     judgingRarityBanner.classList.remove("hidden");
     judgingRarityBanner.classList.add("banner-EVENT");
     judgingText.textContent = "……おや？ 天界の気まぐれが起きたようじゃ……！";
     spawnLightSparkles(18);
   } else if (finalOutcome.rarity === "UR") {
     judgingRarityBanner.textContent = "✦ UR 降臨 ✦";
     judgingRarityBanner.classList.remove("hidden");
     judgingRarityBanner.classList.add("banner-UR");
     judgingText.textContent = "……天界が震えておる！！ 魂の核心を突く『UR』の代償じゃ……！！";
     spawnLightSparkles(22);
   } else if (finalOutcome.rarity === "SSR") {
     judgingRarityBanner.textContent = "★ SSR 出現 ★";
     judgingRarityBanner.classList.remove("hidden");
     judgingRarityBanner.classList.add("banner-SSR");
     judgingText.textContent = "……黄金の天秤が大きく傾いたぞ……！！ 深い代償が選ばれし……";
     spawnLightSparkles(14);
   } else if (finalOutcome.rarity === "SR") {
     judgingText.textContent = "紫の光が揺らめく……図星を突く代償が浮かび上がったようじゃ。";
     spawnLightSparkles(8);
   } else if (finalOutcome.rarity === "R") {
     judgingText.textContent = "青き光が天秤を照らす……少し辛辣な代償が決まったぞ。";
   } else {
     judgingText.textContent = "静かな白い光の中、日常のバランス調整が決まったようじゃ。";
   }
 }, 550);
 setTimeout(() => {
   renderResult(trimmed, categoryKey, finalOutcome);
   recordOutcomeAndCheckTitles(finalOutcome);
   judgingOverlay.classList.add("hidden");
   playSoundEffect(`reveal_${finalOutcome.rarity}`);
 }, duration);
}
function renderResult(strengthText, categoryKey, weakness) {
 currentCategoryKey = categoryKey;
 currentWeakness = weakness;
 resultCard.className = `result-card rarity-${weakness.rarity}`;
 if (weakness.isSpecialEvent && weakness.bannerText) {
   specialEventBanner.textContent = weakness.bannerText;
   specialEventBanner.classList.remove("hidden");
   resultLeadSentence.textContent = "神様の気まぐれにより、特別な結果が下された……";
 } else {
   specialEventBanner.classList.add("hidden");
   resultLeadSentence.textContent = "あなたのバランス調整として与えられた短所は……";
 }
 resultCategoryBadge.textContent = `分類：${CATEGORIES[categoryKey]}`;
 resultRarityBadge.textContent = weakness.rarity;
 resultStrength.textContent = strengthText;
 resultWeaknessTitle.textContent = weakness.title;
 resultWeaknessDesc.textContent = weakness.description;
 resultGodComment.textContent = weakness.godComment;
 resultIdTag.textContent = `#${weakness.id}`;
 currentShareText = buildSharePostText(strengthText, weakness);
 shareTextPreview.textContent = currentShareText;
 imageStatusMsg.textContent = "";
 generatedImagePreviewWrap.classList.add("hidden");
 generatedImagePreview.removeAttribute("src");
 inputSection.classList.add("hidden");
 resultSection.classList.remove("hidden");
 window.scrollTo({ top: 0, behavior: "smooth" });
}
// ===== 図鑑＆称号描画 =====
function renderDexView() {
 if (!dexList || weaknessDb.length === 0) return;
 const unlockedSet = new Set(saveState.unlockedIds);
 const total = weaknessDb.length;
 const unlockedCount = weaknessDb.filter((item) => unlockedSet.has(item.id)).length;
 const rate = ((unlockedCount / total) * 100).toFixed(1);
 dexRateValue.textContent = `${rate}%`;
 dexCountText.textContent = `(${unlockedCount} / ${total})`;
 dexRarityBreakdown.innerHTML = RARITY_CONFIG.map((cfg) => {
   const subAll = weaknessDb.filter((w) => w.rarity === cfg.rarity);
   const subGot = subAll.filter((w) => unlockedSet.has(w.id));
   return `
<div class="dex-rarity-chip">
<span>${cfg.rarity}</span>
<strong>${subGot.length}/${subAll.length}</strong>
</div>
   `;
 }).join("");
 const filtered =
   currentDexFilter === "ALL"
     ? weaknessDb
     : weaknessDb.filter((item) => item.rarity === currentDexFilter);
 dexList.innerHTML = filtered
   .map((item) => {
     const isUnlocked = unlockedSet.has(item.id);
     if (isUnlocked) {
       return `
<article class="dex-item unlocked">
<div class="dex-item-top">
<span>${CATEGORIES[item.category]}</span>
<span><strong>${item.rarity}</strong> #${item.id}</span>
</div>
<h3 class="dex-item-title">${item.title}</h3>
<p class="dex-item-desc">${item.description}</p>
</article>
       `;
     }
     return `
<article class="dex-item locked">
<div class="dex-item-top">
<span>未獲得</span>
<span><strong>${item.rarity}</strong> #${item.id}</span>
</div>
<h3 class="dex-item-title">？？？・？？？</h3>
<p class="dex-item-desc">まだ天界で授かっていない代償です。</p>
</article>
     `;
   })
   .join("");
}
function renderTitlesView() {
 if (!titleList) return;
 const unlockedSet = new Set(saveState.unlockedTitleIds);
 titleProgressText.textContent = `獲得済み：${unlockedSet.size} / ${TITLES_CONFIG.length}`;
 statDrawCount.textContent = String(saveState.drawCount);
 statSsrCount.textContent = String(saveState.ssrCount);
 statUrCount.textContent = String(saveState.urCount);
 titleList.innerHTML = TITLES_CONFIG.map((t) => {
   const unlocked = unlockedSet.has(t.id);
   return `
<article class="title-card ${unlocked ? "unlocked" : "locked"}">
<div class="title-card-head">
<h3 class="title-name">${unlocked ? "🏅 " : "🔒 "}${t.name}</h3>
<span class="title-status">${unlocked ? "獲得済み" : "未獲得"}</span>
</div>
<p class="title-desc">条件：${t.description}</p>
</article>
   `;
 }).join("");
}
function switchView(viewName) {
 playSoundEffect("click");
 viewPlay.classList.toggle("hidden", viewName !== "play");
 viewDex.classList.toggle("hidden", viewName !== "dex");
 viewTitles.classList.toggle("hidden", viewName !== "titles");
 tabPlay.classList.toggle("active", viewName === "play");
 tabDex.classList.toggle("active", viewName === "dex");
 tabTitles.classList.toggle("active", viewName === "titles");
 if (viewName === "dex") {
   renderDexView();
 } else if (viewName === "titles") {
   renderTitlesView();
 }
}
// ===== HTML5 Canvas 結果カード画像生成 =====
function wrapCanvasText(ctx, text, maxWidth, lineHeight) {
 const lines = [];
 let currentLine = "";
 for (const ch of String(text)) {
   const testLine = currentLine + ch;
   if (ctx.measureText(testLine).width > maxWidth && currentLine.length > 0) {
     lines.push(currentLine);
     currentLine = ch;
   } else {
     currentLine = testLine;
   }
 }
 if (currentLine) {
   lines.push(currentLine);
 }
 return { lines, totalHeight: lines.length * lineHeight };
}
function drawWrappedText(ctx, text, x, startY, maxWidth, lineHeight) {
 const { lines } = wrapCanvasText(ctx, text, maxWidth, lineHeight);
 lines.forEach((line, idx) => {
   ctx.fillText(line, x, startY + idx * lineHeight);
 });
 return startY + lines.length * lineHeight;
}
function generateResultCardDataUrl(strengthText, categoryKey, weakness) {
 const canvas = shareCanvas;
 const ctx = canvas.getContext("2d");
 const w = canvas.width;
 const h = canvas.height;
 const bgGrad = ctx.createLinearGradient(0, 0, w, h);
 if (weakness.rarity === "UR") {
   bgGrad.addColorStop(0, "#1b1429");
   bgGrad.addColorStop(0.5, "#2f1c4d");
   bgGrad.addColorStop(1, "#121629");
 } else if (weakness.rarity === "SSR") {
   bgGrad.addColorStop(0, "#2b2108");
   bgGrad.addColorStop(0.5, "#59430d");
   bgGrad.addColorStop(1, "#1a1508");
 } else if (weakness.rarity === "SR") {
   bgGrad.addColorStop(0, "#221238");
   bgGrad.addColorStop(1, "#12182e");
 } else if (weakness.rarity === "R") {
   bgGrad.addColorStop(0, "#102542");
   bgGrad.addColorStop(1, "#0b132b");
 } else {
   bgGrad.addColorStop(0, "#16213e");
   bgGrad.addColorStop(1, "#0b132b");
 }
 ctx.fillStyle = bgGrad;
 ctx.fillRect(0, 0, w, h);
 const glow = ctx.createRadialGradient(w / 2, 240, 20, w / 2, 240, 560);
 glow.addColorStop(0, "rgba(253, 240, 194, 0.25)");
 glow.addColorStop(1, "rgba(253, 240, 194, 0)");
 ctx.fillStyle = glow;
 ctx.fillRect(0, 0, w, h);
 ctx.strokeStyle =
   weakness.rarity === "UR"
     ? "#fde047"
     : weakness.rarity === "SSR"
     ? "#eab308"
     : "rgba(253, 240, 194, 0.55)";
 ctx.lineWidth = 6;
 ctx.strokeRect(42, 42, w - 84, h - 84);
 ctx.textAlign = "center";
 ctx.fillStyle = "#fdf0c2";
 ctx.font = "bold 46px 'Shippori Mincho', serif";
 ctx.fillText(SITE_NAME, w / 2, 130);
 const eventSuffix = weakness.isSpecialEvent && weakness.eventLabel ? ` ／ ${weakness.eventLabel}` : "";
 ctx.fillStyle = "#e2e8f0";
 ctx.font = "26px 'Zen Kaku Gothic New', sans-serif";
 ctx.fillText(`レアリティ：${weakness.rarity} ／ 分類：${CATEGORIES[categoryKey]}${eventSuffix}`, w / 2, 185);
 ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
 ctx.fillRect(90, 225, w - 180, 140);
 ctx.fillStyle = "#cbd5e1";
 ctx.font = "24px 'Zen Kaku Gothic New', sans-serif";
 ctx.fillText("申告された長所", w / 2, 272);
 ctx.fillStyle = "#ffffff";
 ctx.font = "bold 42px 'Shippori Mincho', serif";
 drawWrappedText(ctx, strengthText, w / 2, 330, w - 220, 50);
 ctx.fillStyle = "#fde047";
 ctx.font = "26px 'Zen Kaku Gothic New', sans-serif";
 ctx.fillText("神様が授けたバランス調整の結果", w / 2, 445);
 ctx.fillStyle = "#ffffff";
 ctx.font = "bold 44px 'Shippori Mincho', serif";
 const afterTitleY = drawWrappedText(ctx, `「${weakness.title}」`, w / 2, 510, w - 180, 58);
 ctx.fillStyle = "#e2e8f0";
 ctx.font = "30px 'Zen Kaku Gothic New', sans-serif";
 drawWrappedText(ctx, weakness.description, w / 2, afterTitleY + 24, w - 200, 44);
 const commentBoxY = 890;
 ctx.fillStyle = "rgba(253, 240, 194, 0.12)";
 ctx.fillRect(90, commentBoxY, w - 180, 230);
 ctx.fillStyle = "#fde047";
 ctx.font = "bold 26px 'Zen Kaku Gothic New', sans-serif";
 ctx.fillText("👑 神様のお言葉", w / 2, commentBoxY + 46);
 ctx.fillStyle = "#fef9c3";
 ctx.font = "30px 'Shippori Mincho', serif";
 drawWrappedText(ctx, weakness.godComment, w / 2, commentBoxY + 98, w - 220, 44);
 ctx.fillStyle = "#cbd5e1";
 ctx.font = "24px 'Zen Kaku Gothic New', sans-serif";
 ctx.fillText(`${SITE_NAME}  |  #${weakness.id}`, w / 2, h - 85);
 return canvas.toDataURL("image/png");
}
function handleSaveImage() {
 if (!currentWeakness) return;
 try {
   const dataUrl = generateResultCardDataUrl(
     currentStrength,
     currentCategoryKey,
     currentWeakness
   );
   generatedImagePreview.src = dataUrl;
   generatedImagePreviewWrap.classList.remove("hidden");
   const link = document.createElement("a");
   link.href = dataUrl;
   link.download = `kamisama-balance-${currentWeakness.rarity}-${currentWeakness.id}.png`;
   document.body.appendChild(link);
   link.click();
   document.body.removeChild(link);
   playSoundEffect("save");
   imageStatusMsg.textContent = "結果カード画像を生成しました！保存されない場合は下の画像を長押ししてください。";
 } catch (_err) {
   imageStatusMsg.textContent = "画像生成に失敗しました。画面スクリーンショットをご利用ください。";
 }
}
// ===== イベントリスナー =====
tabPlay.addEventListener("click", () => switchView("play"));
tabDex.addEventListener("click", () => switchView("dex"));
tabTitles.addEventListener("click", () => switchView("titles"));
filterBtns.forEach((btn) => {
 btn.addEventListener("click", () => {
   playSoundEffect("click");
   currentDexFilter = btn.dataset.filter || "ALL";
   filterBtns.forEach((b) => b.classList.toggle("active", b === btn));
   renderDexView();
 });
});
soundToggleBtn.addEventListener("click", () => {
 soundEnabled = !soundEnabled;
 updateSoundButtonUI();
 if (soundEnabled) {
   playSoundEffect("click");
 }
});
strengthInput.addEventListener("input", () => {
 charCount.textContent = `${strengthInput.value.length} / 30`;
 if (errorMessage.textContent) {
   errorMessage.textContent = "";
 }
});
chips.forEach((chip) => {
 chip.addEventListener("click", () => {
   const val = chip.dataset.value || "";
   strengthInput.value = val;
   charCount.textContent = `${val.length} / 30`;
   errorMessage.textContent = "";
   playSoundEffect("click");
 });
});
form.addEventListener("submit", (e) => {
 e.preventDefault();
 executeJudgment(strengthInput.value);
});
shareXBtn.addEventListener("click", openXShareIntent);
copyShareTextBtn.addEventListener("click", copyShareText);
saveImageBtn.addEventListener("click", handleSaveImage);
retryBtn.addEventListener("click", () => {
 playSoundEffect("click");
 resultSection.classList.add("hidden");
 inputSection.classList.remove("hidden");
 strengthInput.value = "";
 charCount.textContent = "0 / 30";
 strengthInput.focus();
});
rerollSameBtn.addEventListener("click", () => {
 if (currentStrength) {
   executeJudgment(currentStrength);
 }
});
loadSaveState();
updateSoundButtonUI();
initDatabase();