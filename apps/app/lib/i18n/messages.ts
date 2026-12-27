import { PAGES } from "./pages";

/**
 * The app's words in each language, keyed by the English: here the shell (the sidebar, the bottom
 * tabs, the top bar and the settings page), and in `pages.ts` the screens translated so far. Every
 * other screen is still English, whichever language is chosen, and the settings page says so.
 *
 * Every translation here is a draft. Lana picks the words, in every language.
 */

export const LANGS = [
  { code: "en", name: "English" },
  { code: "zh", name: "中文（简体）" },
  { code: "id", name: "Bahasa Indonesia" },
  { code: "ja", name: "日本語" },
  { code: "ko", name: "한국어" },
  { code: "fr", name: "Français" },
] as const;

export type Lang = (typeof LANGS)[number]["code"];

export const SOURCE = [
  "Overview",
  "Activity",
  "Swap",
  "Cards",
  "Agents",
  "Agent map",
  "Get paid",
  "Report",
  "Trusted contacts",
  "Settings",
  "Money",
  "Business",
  "Security",
  "Account",
  "Home",
  "Send",
  "Cash out",
  "Other chains",
  "Markets",
  "Trade",
  "Pools",
  "Portfolio",
  "Fund",
  "Scheduled",
  "Scheduled payments",
  "Alerts",
  "Find a card",
  "Open the sidebar",
  "Close the sidebar",
  "Language",
  "The words in the app. Amounts, card numbers and addresses stay as they are.",
  "The menus, Overview and Cards are translated so far. The other screens are still in English.",
] as const;

export type Msg = (typeof SOURCE)[number];

/** Each language lists every message: a missing one is a type error, not a silent fallback. */
export const MESSAGES: Record<Exclude<Lang, "en">, Record<Msg, string>> = {
  zh: {
    Overview: "总览",
    Activity: "动态",
    Swap: "兑换",
    Cards: "卡片",
    Agents: "智能体",
    "Agent map": "智能体地图",
    "Get paid": "收款",
    Report: "报告",
    "Trusted contacts": "可信联系人",
    Settings: "设置",
    Money: "资金",
    Business: "商户",
    Security: "安全",
    Account: "账户",
    Home: "首页",
    Send: "转账",
    "Cash out": "提现",
    "Other chains": "其他链",
    Markets: "市场",
    Trade: "交易",
    Pools: "资金池",
    Portfolio: "资产",
    Fund: "充值",
    Scheduled: "定期付款",
    "Scheduled payments": "定期付款",
    Alerts: "提醒",
    "Find a card": "查找卡片",
    "Open the sidebar": "展开侧边栏",
    "Close the sidebar": "收起侧边栏",
    Language: "语言",
    "The words in the app. Amounts, card numbers and addresses stay as they are.":
      "应用中显示的文字。金额、卡号和地址保持不变。",
    "The menus, Overview and Cards are translated so far. The other screens are still in English.":
      "目前已翻译菜单、总览和卡片。其他页面仍为英文。",
  },
  id: {
    Overview: "Ringkasan",
    Activity: "Aktivitas",
    Swap: "Tukar",
    Cards: "Kartu",
    Agents: "Agen",
    "Agent map": "Peta agen",
    "Get paid": "Terima bayaran",
    Report: "Laporan",
    "Trusted contacts": "Kontak tepercaya",
    Settings: "Pengaturan",
    Money: "Uang",
    Business: "Bisnis",
    Security: "Keamanan",
    Account: "Akun",
    Home: "Beranda",
    Send: "Kirim",
    "Cash out": "Tarik tunai",
    "Other chains": "Chain lain",
    Markets: "Pasar",
    Trade: "Trade",
    Pools: "Pool",
    Portfolio: "Portofolio",
    Fund: "Isi dana",
    Scheduled: "Terjadwal",
    "Scheduled payments": "Pembayaran terjadwal",
    Alerts: "Pemberitahuan",
    "Find a card": "Cari kartu",
    "Open the sidebar": "Buka sidebar",
    "Close the sidebar": "Tutup sidebar",
    Language: "Bahasa",
    "The words in the app. Amounts, card numbers and addresses stay as they are.":
      "Bahasa yang dipakai aplikasi. Jumlah uang, nomor kartu dan alamat tetap seperti aslinya.",
    "The menus, Overview and Cards are translated so far. The other screens are still in English.":
      "Sejauh ini menu, Ringkasan, dan Kartu sudah diterjemahkan. Layar lainnya masih dalam bahasa Inggris.",
  },
  ja: {
    Overview: "概要",
    Activity: "アクティビティ",
    Swap: "スワップ",
    Cards: "カード",
    Agents: "エージェント",
    "Agent map": "エージェントマップ",
    "Get paid": "受け取る",
    Report: "レポート",
    "Trusted contacts": "信頼できる連絡先",
    Settings: "設定",
    Money: "お金",
    Business: "ビジネス",
    Security: "セキュリティ",
    Account: "アカウント",
    Home: "ホーム",
    Send: "送金",
    "Cash out": "出金",
    "Other chains": "他のチェーン",
    Markets: "マーケット",
    Trade: "トレード",
    Pools: "プール",
    Portfolio: "ポートフォリオ",
    Fund: "入金",
    Scheduled: "定期送金",
    "Scheduled payments": "定期送金",
    Alerts: "お知らせ",
    "Find a card": "カードを検索",
    "Open the sidebar": "サイドバーを開く",
    "Close the sidebar": "サイドバーを閉じる",
    Language: "言語",
    "The words in the app. Amounts, card numbers and addresses stay as they are.":
      "アプリに表示される言語です。金額、カード番号、アドレスはそのまま表示されます。",
    "The menus, Overview and Cards are translated so far. The other screens are still in English.":
      "現在、メニュー、概要、カードが翻訳済みです。その他の画面はまだ英語です。",
  },
  ko: {
    Overview: "개요",
    Activity: "활동",
    Swap: "스왑",
    Cards: "카드",
    Agents: "에이전트",
    "Agent map": "에이전트 맵",
    "Get paid": "결제 받기",
    Report: "보고서",
    "Trusted contacts": "신뢰할 수 있는 연락처",
    Settings: "설정",
    Money: "자금",
    Business: "비즈니스",
    Security: "보안",
    Account: "계정",
    Home: "홈",
    Send: "보내기",
    "Cash out": "출금",
    "Other chains": "다른 체인",
    Markets: "마켓",
    Trade: "거래",
    Pools: "풀",
    Portfolio: "포트폴리오",
    Fund: "입금",
    Scheduled: "정기 송금",
    "Scheduled payments": "정기 송금",
    Alerts: "알림",
    "Find a card": "카드 찾기",
    "Open the sidebar": "사이드바 열기",
    "Close the sidebar": "사이드바 닫기",
    Language: "언어",
    "The words in the app. Amounts, card numbers and addresses stay as they are.":
      "앱에 표시되는 언어입니다. 금액, 카드 번호, 주소는 그대로 표시됩니다.",
    "The menus, Overview and Cards are translated so far. The other screens are still in English.":
      "현재 메뉴, 개요, 카드가 번역되어 있습니다. 다른 화면은 아직 영어입니다.",
  },
  fr: {
    Overview: "Vue d'ensemble",
    Activity: "Activité",
    Swap: "Échanger",
    Cards: "Cartes",
    Agents: "Agents",
    "Agent map": "Carte des agents",
    "Get paid": "Encaisser",
    Report: "Rapport",
    "Trusted contacts": "Contacts de confiance",
    Settings: "Réglages",
    Money: "Argent",
    Business: "Entreprise",
    Security: "Sécurité",
    Account: "Compte",
    Home: "Accueil",
    Send: "Envoyer",
    "Cash out": "Retirer",
    "Other chains": "Autres chaînes",
    Markets: "Marchés",
    Trade: "Trader",
    Pools: "Pools",
    Portfolio: "Portefeuille",
    Fund: "Approvisionner",
    Scheduled: "Programmés",
    "Scheduled payments": "Virements programmés",
    Alerts: "Alertes",
    "Find a card": "Trouver une carte",
    "Open the sidebar": "Ouvrir le menu latéral",
    "Close the sidebar": "Fermer le menu latéral",
    Language: "Langue",
    "The words in the app. Amounts, card numbers and addresses stay as they are.":
      "La langue de l'application. Les montants, numéros de carte et adresses restent tels quels.",
    "The menus, Overview and Cards are translated so far. The other screens are still in English.":
      "Pour l'instant, les menus, l'aperçu et les cartes sont traduits. Les autres écrans restent en anglais.",
  },
};

const isMsg = (s: string): s is Msg => (SOURCE as readonly string[]).includes(s);

/**
 * `text` in `lang`, or `text` itself when it is English or not translated yet, with each `{name}`
 * filled in from `vars`.
 */
export function translate(
  lang: Lang,
  text: string,
  vars?: Record<string, string | number>,
): string {
  const out =
    lang === "en" ? text : isMsg(text) ? MESSAGES[lang][text] : (PAGES[text]?.[lang] ?? text);
  return vars
    ? out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
    : out;
}

export const isLang = (s: string | null): s is Lang => LANGS.some((l) => l.code === s);
