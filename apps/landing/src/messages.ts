import type { Lang } from "./i18n";

/**
 * The landing page's words in each language, keyed by the English that `t()` is given. A key
 * missing here shows in English; `test/i18n.test.ts` checks every `t()` literal is covered in every
 * language. Every translation is a draft: Lana picks the words, in every language.
 */
export const MESSAGES: Record<Exclude<Lang, "en">, Record<string, string>> = {
  zh: {
    Docs: "文档",
    "Cards With Rules": "有规则的卡片",
    "The Network Keeps": "由网络来守护",
    "Give your family, your staff or your AI agent a card that only pays where you allow, up to the limit you set. When a card breaks its rules, the payment is refused before any money moves.":
      "给家人、员工或您的 AI 智能体一张卡片：只在您允许的地方付款，不超过您设定的限额。卡片一旦违反规则，付款会在资金转出之前被拒绝。",
    "It Pays Here": "这里能付",
    "Choose where a card can pay and how much. The pharmacy goes through. The electronics shop is turned away, and the money never leaves your account.":
      "可选择卡片能在哪里付款、能付多少。药店的付款顺利通过。电器店的付款被拒绝，钱始终留在您的账户里。",
    "Not There": "那里不行",
    "You:": "您：",
    "Send money.": "把钱汇出去。",
    "Or pay a QR abroad.": "或在国外扫码付款。",
    "A transfer is gone the moment it lands. A card is not: you set the limit, the shops and the end date. And when a shop abroad only shows a QR code, scan it: Gaian pays them in their money, from your USDC.":
      "转账一到账就收不回了。卡片不一样：限额、商店和截止日期由您设定。在国外遇到只出示二维码的商店，扫一下就行：Gaian 用当地货币付给对方，钱从您的 USDC 里出。",
    "A hand holding a phone that pays a shop's QR code with Eldia":
      "一只手拿着手机，用 Eldia 支付商店的二维码",
    "Show the next step": "显示下一步",
    "The rules go with the card": "规则随卡而行",
    "Send it abroad.": "汇往海外。",
    "Keep the limits.": "限额不变。",
    "A globe with payments travelling between cities": "一个地球仪，付款在城市之间往来",
    "Scroll to look around": "滚动来看看",
    "Previous place": "上一个地方",
    "Next place": "下一个地方",
    Indonesia: "印度尼西亚",
    "South Korea": "韩国",
    Japan: "日本",
    Singapore: "新加坡",
    "United Arab Emirates": "阿联酋",
    India: "印度",
    "United Kingdom": "英国",
    "United States": "美国",
    Jakarta: "雅加达",
    Seoul: "首尔",
    Tokyo: "东京",
    Dubai: "迪拜",
    Mumbai: "孟买",
    London: "伦敦",
    "New York": "纽约",
    "Mum's card pays the pharmacy, up to 10.00 a week, and nothing else.":
      "妈妈的卡只能在药店付款，每周最多 10.00，别处都不行。",
    "Where the account lives. Every card it hands out is set from here.":
      "账户在这里。它发出的每张卡都在这里设定。",
    "A student's card covers rent and the train, with a limit that resets each month.":
      "学生的卡支付房租和电车，限额每月重置。",
    "Staff pay suppliers on the card. Anything larger waits for your yes.":
      "员工用卡向供应商付款。更大的金额要等您同意。",
    "Work abroad, send a card home, and keep the limits from here.":
      "在海外工作，把一张卡寄回家，限额仍由您在这里掌握。",
    "Family spends at the shops you pick. Freeze it whenever you need to.":
      "家人只能在您选定的商店消费。需要时随时冻结。",
    "A trip card that stops working on the day you fly home.":
      "一张旅行卡，在您回国那天就停止使用。",
    "An AI agent pays per request and stops at its budget.": "AI 智能体按次付费，用完预算就停下。",
    "Built to be checked": "经得起检验",
    "What a card can do": "卡片能做什么",
    "Also in the account": "账户里还有",
    "More than cards": "不止是卡片",
    "The same account changes money, pays for an agent, gets you paid and gets you back in. All of it works today, with test money.":
      "同一个账户还能兑换货币、为智能体付款、帮您收款，并在需要时帮您找回账户。这些功能今天都能用，使用的是测试资金。",
    "On testnet, today": "今天就在测试网上",
    "Try it in three steps": "三步试用",
    "Get Eldia Card": "领取 Eldia 卡片",
    "Have a Stellar wallet? Connect it on the first screen.":
      "有 Stellar 钱包？在第一个页面就能连接。",
    Language: "语言",
    "Close menu": "关闭菜单",
    "Toggle menu": "切换菜单",
    "Why Eldia": "为什么选择 Eldia",
    "How it works": "使用方法",
    "pay the pharmacy 4 dollars": "给药店付 4 美元",
    "done. 4 USDC to Apotek Sehat, 6 left this week.":
      "好了。已向 Apotek Sehat 支付 4 USDC，本周还剩 6。",
    "and the electronics shop?": "那电器店呢？",
    "this card cannot pay there.": "这张卡片不能在那里付款。",
    "what if I need more?": "如果我需要更多呢？",
    "ask the owner. they approve it from their phone.": "请问卡片主人。他们在手机上就能批准。",
    "Verified once": "只需验证一次",
    "One identity check for you, none for the people you give cards to":
      "您只需验证一次身份，拿到卡片的人无需验证",
    "A limit that resets": "会重置的限额",
    "Per day, week or month, with a cap on any single payment":
      "按天、周或月重置，并设有单笔付款上限",
    "Only where you allow": "仅限您允许的地方",
    "Pick the shops, or the kinds of shop, a card can pay": "选择卡片可以付款的商店或商店类型",
    "Your approval above a line": "超过一定金额需您批准",
    "Larger payments wait until you say yes": "较大的付款要等您同意",
    "Your own Stellar wallet": "您自己的 Stellar 钱包",
    "Open the account with Freighter, xBull, Lobstr or another Stellar wallet. It signs every payment, and we never hold its key":
      "用 Freighter、xBull、Lobstr 或其他 Stellar 钱包开立账户。每笔付款都由它签名，我们从不持有它的密钥",
    "Change between USDC, XLM and EURC inside the account. If the price moves before it goes through, nothing changes hands":
      "在账户内兑换 USDC、XLM 和 EURC。如果成交前价格变动，这笔兑换就不会进行",
    "Agents that pay per use": "按次付费的智能体",
    "An AI agent's card pays for the services it uses, one request at a time, only the ones you name, until its budget runs out":
      "AI 智能体的卡片为它使用的服务付款，每次请求付一次，只付给您指定的服务，直到预算用完",
    "Cards with their own money": "有自己资金的卡片",
    "Put an amount on a card. It spends that and nothing more, whatever its limit says":
      "往卡片里放一笔钱。无论限额是多少，它最多只花这么多",
    "Trusted contacts": "可信联系人",
    "Lose your phone and the people you chose can hand the account back to you, after a wait you can stop":
      "手机丢了，您选定的人可以帮您找回账户，中间有一段等待期，您可以随时叫停",
    "Other chains": "其他链",
    "Move USDC to and from Ethereum, Base and Arc, through Circle":
      "通过 Circle 在 Ethereum、Base 和 Arc 之间转入转出 USDC",
    "Get paid": "收款",
    "Turn an amount and a note into a code anyone can pay, from a card or an account":
      "把金额和备注变成一个付款码，任何人都可以用卡片或账户支付",
    "Cash out": "提现",
    "Send USDC to a bank account through a Stellar anchor. Your bank details never reach us":
      "通过 Stellar 锚点把 USDC 转到银行账户。您的银行信息不会经过我们",
    "Open an account": "开立账户",
    "In your browser with a passkey, or with the Stellar wallet you already have. It takes about a minute.":
      "在浏览器中用通行密钥开立，或使用您已有的 Stellar 钱包。大约一分钟即可完成。",
    "Add test money": "添加测试资金",
    "Everything runs on Stellar testnet, so the money is free. Add money sends you test USDC in one tap, and fills your own wallet too if you came with one.":
      "一切都在 Stellar 测试网上运行，所以资金是免费的。点一下“充值”就能收到测试 USDC，如果您连接了钱包，也会一并为它充值。",
    "Issue a card": "发一张卡片",
    "Pick family, AI agent or staff, set the limit and the shops, and send the link. Then try to make it break its rules.":
      "选择家人、AI 智能体或员工，设定限额和商店，然后发送链接。再试着让它违反规则。",
    "Every agent, on one map": "所有智能体，尽在一张图",
    "See where each agent's money comes from, what it paid, what it was refused, and which APIs it may call. Freeze one and its lines stop.":
      "查看每个智能体的资金来源、付了什么、被拒绝了什么，以及它可以调用哪些 API。冻结其中一个，它的连线就会停下。",
    "Your account": "您的账户",
    Active: "可用",
    Paid: "已付款",
    Refused: "已拒绝",
    "May call {first} and {second}.": "可调用 {first} 和 {second}。",
    "May call {api}.": "可调用 {api}。",
    "Price watcher": "价格监测",
    "2.00 a day": "每天 2.00",
    "0.00 left": "剩余 0.00",
    "Data API, 0.50": "Data API，0.50",
    "Ledger API, not on the card": "Ledger API，不在卡片上",
    "Data API, budget used": "Data API，预算已用完",
    "Research agent": "研究智能体",
    "5.00 a day": "每天 5.00",
    "3.90 left": "剩余 3.90",
    "Account API, 1.00": "Account API，1.00",
    "Ledger API, 0.10": "Ledger API，0.10",
    "Data API": "Data API",
    "Ledger API": "Ledger API",
    "Account API": "Account API",
    "For AI agents": "面向 AI 智能体",
    "Give your agent a budget, not your card": "给智能体一份预算，而不是您的卡片",
    "More APIs now ask to be paid per request. An agent card answers that ask by itself, within the rules you set, and the network refuses anything outside them.":
      "越来越多的 API 要求按请求付费。智能体卡片会自行完成这些付款，遵守您设定的规则，超出规则的一律由网络拒绝。",
    "Data API only, 2.00 a day": "仅限 Data API，每天 2.00",
    "of 2.00 spent today": "今日已花费，共 2.00",
    "Asks the {api}": "请求 {api}",
    "Payment required": "需要付款",
    "Paid over x402, from the agent's own card": "通过 x402 付款，来自智能体自己的卡片",
    "Run it again": "再运行一次",
    "XLM is 0.387 USDC": "XLM 为 0.387 USDC",
    "XLM is 0.388 USDC": "XLM 为 0.388 USDC",
    "Not an API this card may pay": "这张卡片不能向此 API 付款",
    "XLM is 0.386 USDC": "XLM 为 0.386 USDC",
    "Today's budget is used": "今日预算已用完",
    "A budget, not your card": "给的是预算，不是您的卡片",
    "Give the agent a daily amount. When it is spent, the next request is turned away.":
      "给智能体一个每日额度。用完之后，下一个请求就会被拒绝。",
    "Only the APIs you name": "仅限您指定的 API",
    "An API that is not on the card is refused before any money moves.":
      "不在卡片上的 API，会在资金转出之前被拒绝。",
    "Paid per request": "按请求付费",
    "Works with x402's own code": "兼容 x402 官方代码",
    "Each payment can be settled by Eldia or by the x402 Foundation's own facilitator. Either way the network checks the card's rules.":
      "每笔付款可以由 Eldia 结算，也可以由 x402 基金会官方的 facilitator 结算。无论哪种方式，网络都会检查卡片的规则。",
    "Run an agent from the map and watch each step: the 402, the card's signature, the payment.":
      "在地图上运行一个智能体，看清每一步：402、卡片的签名、付款。",
    "No subscription and no stored card details. The agent pays for each answer as it asks.":
      "无需订阅，也不存储卡片信息。智能体每次提问时为每个回答付款。",
    "Send it.": "汇出去。",
    "Set the rules.": "规则您定。",
    "Open an account and give your first card a limit": "开立账户，为您的第一张卡片设定限额",
    "One account, a card for everyone who spends from it, and the rules you choose.":
      "一个账户，每位使用者一张卡片，规则由您选择。",
    "Try it now": "立即试用",
    "It works on Stellar testnet today, with free test money.":
      "今天就能在 Stellar 测试网上使用，测试资金免费。",
    "Open the app": "打开应用",
    "Eldia, 2026": "Eldia，2026",
    "Testnet only. Every token here is a test token.": "仅限测试网。这里的每个代币都是测试代币。",
    "What do I need to get started?": "开始使用需要什么？",
    "A browser, or the Stellar wallet you already use. You open an account, add test money from inside the app, and issue your first card in a couple of minutes.":
      "一个浏览器，或您已在使用的 Stellar 钱包。开立账户、在应用内添加测试资金、发出第一张卡片，几分钟就能完成。",
    "Is this real money?": "这是真钱吗？",
    "Not yet. Eldia runs on Stellar testnet, where every token is a test token and free. The rules are checked exactly the way they would be with real USDC.":
      "还不是。Eldia 运行在 Stellar 测试网上，每个代币都是免费的测试代币。规则的检查方式与使用真实 USDC 时完全一样。",
    "Can I use the Stellar wallet I already have?": "我能用已有的 Stellar 钱包吗？",
    "Yes. Freighter, xBull, Lobstr, Hana, Rabet and Albedo can open and own the account. Your wallet signs each payment, and the same wallet opens the same account in any browser.":
      "可以。Freighter、xBull、Lobstr、Hana、Rabet 和 Albedo 都可以开立并拥有账户。每笔付款由您的钱包签名，同一个钱包在任何浏览器中都会打开同一个账户。",
    "Does the person I give a card to need an account?": "拿到卡片的人需要开账户吗？",
    "No. They open the card from a link or a QR code on their own phone and pay. Nothing to install, nothing to sign up for.":
      "不需要。他们在自己的手机上通过链接或二维码打开卡片，就能付款。无需安装，无需注册。",
    "Who decides what a card can pay for?": "谁决定卡片能付什么？",
    "You do. Pick a limit, how often it resets, the shops or kinds of shop, an end date, and an amount above which you approve each payment.":
      "由您决定。选择限额、重置周期、商店或商店类型、截止日期，以及超过多少金额需要您逐笔批准。",
    "What happens when a card tries to break its rules?": "卡片想违反规则时会怎样？",
    "The payment is refused before any money moves, and the card is told why. Not by our app: the network checks every payment against the card's rules.":
      "付款会在资金转出之前被拒绝，卡片也会收到原因。拒绝的不是我们的应用：每笔付款都由网络按照卡片的规则进行检查。",
    "What if a card is lost?": "卡片丢了怎么办？",
    "Freeze it or remove it from your account, from any device, and it stops working at once. The rest of your money is never reachable from a card.":
      "在任何设备上冻结它或从账户中移除，它会立即停止工作。卡片永远碰不到您账户里的其他资金。",
    "What if I lose my phone?": "手机丢了怎么办？",
    "Name a few people you trust beforehand. If you lose your phone, enough of them agree, a wait begins that you can stop, and then your new phone owns the account.":
      "提前指定几位您信任的人。如果手机丢了，只要足够多的人同意，就会开始一段您可以叫停的等待期，之后您的新手机将拥有这个账户。",
    "Money with a say in it": "由您做主的钱",
    "One account, a card for everyone who spends from it": "一个账户，每位使用者一张卡片",
    "Stellar wallets that can own your account": "可以拥有您账户的 Stellar 钱包",
    "Cards ready to issue: family, AI agent and staff": "可直接发出的卡片：家人、AI 智能体和员工",
    "Seconds for a payment to settle, wherever the card is": "一笔付款到账所需秒数，无论卡片在哪里",
    "Fees the person holding a card pays to use it": "持卡人使用卡片需支付的费用",
    "The short version": "简而言之",
    "Three numbers worth knowing before you sign up": "注册前值得了解的三个数字",
    "5 sec": "5 秒",
    "From pay to paid. A card payment settles in about five seconds":
      "从付款到到账。一笔卡片付款大约五秒完成",
    "1 link": "1 个链接",
    "Is all it takes to hand a card over. They open it, no sign-up":
      "就能把卡片交出去。对方打开即可，无需注册",
    "Payments a card can make outside the rules you set for it":
      "卡片在您设定的规则之外能完成的付款",
    "One account, many cards": "一个账户，多张卡片",
    "A card for each person, or agent, who spends from it. Each with its own rules.":
      "每个使用者或智能体一张卡片，各有各的规则。",
    Family: "家人",
    "A card for family abroad": "给海外家人的卡片",
    "Send it as a link. It pays the shops you chose, up to the limit you set, and nothing else.":
      "以链接发送。它只在您选定的商店付款，不超过您设定的限额，别的都不行。",
    Mum: "妈妈",
    "Only at Apotek Sehat": "仅限 Apotek Sehat",
    "Electronics shop": "电器店",
    "AI agent": "AI 智能体",
    "A card for your agent": "给智能体的卡片",
    "It pays the APIs you allow, one request at a time, and stops when the day's budget is used.":
      "它只向您允许的 API 付款，每次请求付一次，当天预算用完就停止。",
    "Not on the card": "不在卡片上",
    "Budget used": "预算已用完",
    Staff: "员工",
    "Larger payments wait for you": "较大的付款等您批准",
    "Under the amount you set, the card pays. Over it, the payment waits for your approval.":
      "低于您设定的金额，卡片直接付款。超过这个金额，付款要等您批准。",
    "Staff card asks": "员工卡片请求",
    "to a supplier": "付给供应商",
    Approve: "批准",
    Decline: "拒绝",
    Pockets: "零钱包",
    "A card with its own balance": "有独立余额的卡片",
    "Move an amount into a pocket. The card in it spends that, whatever its limit says.":
      "把一笔钱转入零钱包。里面的卡片只花这笔钱，无论限额是多少。",
    "Trip pocket": "旅行零钱包",
    "30.00 of 50.00": "30.00 / 50.00",
    "The main account is not touched": "主账户不受影响",
    Subscriptions: "订阅",
    "Charged once a period": "每个周期扣款一次",
    "A service can take its price once each period. A second charge in the same period is refused.":
      "服务每个周期可以收取一次费用。同一周期内的第二次扣款会被拒绝。",
    "1 Dec": "12月1日",
    "1 Dec, again": "12月1日，再次",
    "1 Jan": "1月1日",
    "Apotek Sehat": "Apotek Sehat",
    "Limit 10.00": "限额 10.00",
    Spent: "已花费",
    "Open the app: {label}": "打开应用：{label}",
    "Cards abroad": "海外卡片",
    "Mum's card, in Jakarta": "妈妈的卡片，在雅加达",
    Alerts: "提醒",
    "This week on Mum's card": "妈妈的卡片本周动态",
    "Mum's card": "妈妈的卡片",
    "4.00 USDC to Apotek Sehat. 6.00 left this week.":
      "已向 Apotek Sehat 支付 4.00 USDC。本周还剩 6.00。",
    "2m ago": "2分钟前",
    "Refused at an electronics shop. Not a shop this card may pay.":
      "在电器店被拒绝。这张卡片不能在这家店付款。",
    "Staff card": "员工卡片",
    "8m ago": "8分钟前",
    "120.00 USDC to a supplier needs your approval.": "向供应商支付 120.00 USDC，需要您批准。",
    "Agent card": "智能体卡片",
    "12m ago": "12分钟前",
    "0.50 USDC to Data API, paid per request.": "向 Data API 支付 0.50 USDC，按请求付费。",
    "Trip card": "旅行卡片",
    "1h ago": "1小时前",
    "Its limit is now 50.00 USDC a day.": "限额已改为每天 50.00 USDC。",
    "Old card": "旧卡片",
    "3h ago": "3小时前",
    "Frozen by you. It cannot pay until you unfreeze it.": "已被您冻结。解冻之前无法付款。",
    "Send a card to family in another country.": "给在另一个国家的家人寄一张卡片。",
    "It pays their shops there, from your account here.": "在当地商店付款，钱从您这里的账户出。",
    "Every payment, as it happens.": "每笔付款，实时可见。",
    "And every refusal, with the rule that stopped it.": "每次拒绝也一样，附上拦下它的规则。",
    "A limit that resets every week.": "每周重置的限额。",
    "4.00 spent, 6.00 left, and the shop it refused cost nothing.":
      "已花费 4.00，剩余 6.00，被拒绝的那家店一分钱也没花。",
    "A card with its own balance.": "有独立余额的卡片。",
    "Put an amount on it. It spends that and nothing more.":
      "放一笔钱进去。它只花这么多，不会多花。",
    Recovery: "找回账户",
    "Lose your phone, keep the account.": "手机丢了，账户还在。",
    "Trusted contacts agree, you wait, and a new key takes over.":
      "可信联系人同意，您等待一段时间，然后由新密钥接管。",
    Steps: "步骤",
    "Step {n}: {title}": "第 {n} 步：{title}",
    "A passkey on this device, or the Stellar wallet you already have. The same key always finds the same account":
      "在此设备上使用通行密钥，或使用您已有的 Stellar 钱包。同一个密钥总能找到同一个账户",
    "Add money": "充值",
    "Test XLM from the faucet, test USDC from Circle, then move it in. On testnet none of it is real money":
      "从水龙头领取测试 XLM，从 Circle 领取测试 USDC，然后转入账户。在测试网上，这些都不是真钱",
    "Set the rules": "设定规则",
    "A limit that resets, the shops the card may pay, and an amount above which a payment waits for you":
      "会重置的限额、卡片可付款的商店，以及超过多少金额付款需要等您批准",
    "Send the card": "发送卡片",
    "It travels as a link and opens on a phone or a laptop. Whoever holds it spends within its rules, and you can freeze it at any time":
      "卡片以链接形式发送，在手机或笔记本电脑上都能打开。持有它的人只能在规则内消费，您随时可以冻结它",
    "Every payment is checked": "每笔付款都经过检查",
    "The network checks each payment against the card's rules. One that breaks them is refused before any money moves":
      "网络按照卡片的规则检查每笔付款。违反规则的付款会在资金转出之前被拒绝",
    "5 steps": "5 步",
    "from opening an account to the first payment": "从开立账户到第一笔付款",
    Passkey: "通行密钥",
    Wallet: "钱包",
    Account: "账户",
    "Test XLM": "测试 XLM",
    "Test USDC": "测试 USDC",
    "Move in": "转入",
    Approval: "审批",
    Shops: "商店",
    Limit: "限额",
    "As a link": "以链接发送",
    "On a laptop": "在笔记本电脑上",
    "On a phone": "在手机上",
    "On chain": "链上",
    Mon: "周一",
    Tue: "周二",
    Wed: "周三",
    Thu: "周四",
    Fri: "周五",
    Sat: "周六",
    Sun: "周日",
    now: "刚刚",
    GitHub: "GitHub",
    Product: "产品",
    Company: "公司",
    "Ana agreed": "Ana 已同意",
    "Budi agreed": "Budi 已同意",
    "Waiting for one more": "还需一人同意",
  },
  id: {
    Docs: "Dokumentasi",
    "Cards With Rules": "Kartu dengan Aturan",
    "The Network Keeps": "Dijaga oleh Jaringan",
    "Give your family, your staff or your AI agent a card that only pays where you allow, up to the limit you set. When a card breaks its rules, the payment is refused before any money moves.":
      "Beri keluarga, staf, atau agen AI Anda kartu yang hanya bisa membayar di tempat yang Anda izinkan, sampai batas yang Anda tetapkan. Jika kartu melanggar aturannya, pembayaran ditolak sebelum uang berpindah.",
    "It Pays Here": "Bisa Bayar di Sini",
    "Choose where a card can pay and how much. The pharmacy goes through. The electronics shop is turned away, and the money never leaves your account.":
      "Pilih di mana kartu bisa membayar dan berapa banyak. Pembayaran di apotek berhasil. Toko elektronik ditolak, dan uangnya tidak pernah keluar dari akun Anda.",
    "Not There": "Tidak di Sana",
    "You:": "Anda:",
    "Send money.": "Kirim uang.",
    "Or pay a QR abroad.": "Atau bayar QR di luar negeri.",
    "A transfer is gone the moment it lands. A card is not: you set the limit, the shops and the end date. And when a shop abroad only shows a QR code, scan it: Gaian pays them in their money, from your USDC.":
      "Transfer langsung lepas begitu diterima. Kartu tidak: Anda menetapkan batas, toko, dan tanggal berakhirnya. Dan saat toko di luar negeri hanya punya kode QR, pindai saja: Gaian membayarnya dalam mata uang mereka, dari USDC Anda.",
    "A hand holding a phone that pays a shop's QR code with Eldia":
      "Tangan memegang ponsel yang membayar kode QR toko dengan Eldia",
    "Show the next step": "Tampilkan langkah berikutnya",
    "The rules go with the card": "Aturannya ikut bersama kartu",
    "Send it abroad.": "Kirim ke luar negeri.",
    "Keep the limits.": "Batasnya tetap berlaku.",
    "A globe with payments travelling between cities":
      "Bola dunia dengan pembayaran yang berpindah antarkota",
    "Scroll to look around": "Gulir untuk melihat-lihat",
    "Previous place": "Tempat sebelumnya",
    "Next place": "Tempat berikutnya",
    Indonesia: "Indonesia",
    "South Korea": "Korea Selatan",
    Japan: "Jepang",
    Singapore: "Singapura",
    "United Arab Emirates": "Uni Emirat Arab",
    India: "India",
    "United Kingdom": "Inggris",
    "United States": "Amerika Serikat",
    Jakarta: "Jakarta",
    Seoul: "Seoul",
    Tokyo: "Tokyo",
    Dubai: "Dubai",
    Mumbai: "Mumbai",
    London: "London",
    "New York": "New York",
    "Mum's card pays the pharmacy, up to 10.00 a week, and nothing else.":
      "Kartu Ibu membayar apotek, maksimal 10.00 seminggu, dan tidak di tempat lain.",
    "Where the account lives. Every card it hands out is set from here.":
      "Di sinilah akunnya. Setiap kartu yang dibagikan diatur dari sini.",
    "A student's card covers rent and the train, with a limit that resets each month.":
      "Kartu mahasiswa membayar sewa dan kereta, dengan limit yang diatur ulang tiap bulan.",
    "Staff pay suppliers on the card. Anything larger waits for your yes.":
      "Staf membayar pemasok dengan kartu. Yang lebih besar menunggu persetujuan Anda.",
    "Work abroad, send a card home, and keep the limits from here.":
      "Bekerja di luar negeri, kirim kartu ke rumah, dan atur limitnya dari sini.",
    "Family spends at the shops you pick. Freeze it whenever you need to.":
      "Keluarga belanja di toko yang Anda pilih. Bekukan kapan pun perlu.",
    "A trip card that stops working on the day you fly home.":
      "Kartu perjalanan yang berhenti berlaku pada hari Anda pulang.",
    "An AI agent pays per request and stops at its budget.":
      "Agen AI membayar per permintaan dan berhenti di batas anggarannya.",
    "Built to be checked": "Dibuat untuk diperiksa",
    "What a card can do": "Yang bisa dilakukan kartu",
    "Also in the account": "Juga di akun ini",
    "More than cards": "Lebih dari sekadar kartu",
    "The same account changes money, pays for an agent, gets you paid and gets you back in. All of it works today, with test money.":
      "Akun yang sama bisa menukar uang, membayar untuk agen, menerima bayaran, dan memulihkan akses Anda. Semuanya sudah berjalan hari ini, dengan uang uji coba.",
    "On testnet, today": "Di testnet, hari ini",
    "Try it in three steps": "Coba dalam tiga langkah",
    "Get Eldia Card": "Dapatkan Kartu Eldia",
    "Have a Stellar wallet? Connect it on the first screen.":
      "Punya dompet Stellar? Hubungkan di layar pertama.",
    Language: "Bahasa",
    "Close menu": "Tutup menu",
    "Toggle menu": "Buka atau tutup menu",
    "Why Eldia": "Mengapa Eldia",
    "How it works": "Cara kerjanya",
    "pay the pharmacy 4 dollars": "bayar apotek 4 dolar",
    "done. 4 USDC to Apotek Sehat, 6 left this week.":
      "selesai. 4 USDC ke Apotek Sehat, sisa 6 minggu ini.",
    "and the electronics shop?": "kalau toko elektronik?",
    "this card cannot pay there.": "kartu ini tidak bisa membayar di sana.",
    "what if I need more?": "kalau saya butuh lebih?",
    "ask the owner. they approve it from their phone.":
      "minta ke pemilik. mereka menyetujuinya dari ponsel.",
    "Verified once": "Verifikasi sekali",
    "One identity check for you, none for the people you give cards to":
      "Satu verifikasi identitas untuk Anda, tidak ada untuk orang yang Anda beri kartu",
    "A limit that resets": "Batas yang diatur ulang",
    "Per day, week or month, with a cap on any single payment":
      "Per hari, minggu, atau bulan, dengan batas untuk setiap satu pembayaran",
    "Only where you allow": "Hanya di tempat yang Anda izinkan",
    "Pick the shops, or the kinds of shop, a card can pay":
      "Pilih toko, atau jenis toko, tempat kartu bisa membayar",
    "Your approval above a line": "Persetujuan Anda di atas jumlah tertentu",
    "Larger payments wait until you say yes": "Pembayaran lebih besar menunggu sampai Anda setuju",
    "Your own Stellar wallet": "Dompet Stellar Anda sendiri",
    "Open the account with Freighter, xBull, Lobstr or another Stellar wallet. It signs every payment, and we never hold its key":
      "Buka akun dengan Freighter, xBull, Lobstr, atau dompet Stellar lain. Dompet itu menandatangani setiap pembayaran, dan kami tidak pernah memegang kuncinya",
    "Change between USDC, XLM and EURC inside the account. If the price moves before it goes through, nothing changes hands":
      "Tukar antara USDC, XLM, dan EURC di dalam akun. Jika harga berubah sebelum transaksi selesai, tidak ada uang yang berpindah",
    "Agents that pay per use": "Agen yang membayar per pemakaian",
    "An AI agent's card pays for the services it uses, one request at a time, only the ones you name, until its budget runs out":
      "Kartu agen AI membayar layanan yang dipakainya, satu permintaan setiap kali, hanya yang Anda sebutkan, sampai anggarannya habis",
    "Cards with their own money": "Kartu dengan uangnya sendiri",
    "Put an amount on a card. It spends that and nothing more, whatever its limit says":
      "Isi kartu dengan sejumlah uang. Kartu hanya memakai jumlah itu, berapa pun batasnya",
    "Trusted contacts": "Kontak tepercaya",
    "Lose your phone and the people you chose can hand the account back to you, after a wait you can stop":
      "Jika ponsel Anda hilang, orang yang Anda pilih bisa mengembalikan akun kepada Anda, setelah masa tunggu yang bisa Anda hentikan",
    "Other chains": "Chain lain",
    "Move USDC to and from Ethereum, Base and Arc, through Circle":
      "Pindahkan USDC dari dan ke Ethereum, Base, dan Arc, melalui Circle",
    "Get paid": "Terima bayaran",
    "Turn an amount and a note into a code anyone can pay, from a card or an account":
      "Ubah jumlah dan catatan menjadi kode yang bisa dibayar siapa saja, dari kartu atau akun",
    "Cash out": "Tarik tunai",
    "Send USDC to a bank account through a Stellar anchor. Your bank details never reach us":
      "Kirim USDC ke rekening bank melalui anchor Stellar. Data bank Anda tidak pernah sampai ke kami",
    "Open an account": "Buka akun",
    "In your browser with a passkey, or with the Stellar wallet you already have. It takes about a minute.":
      "Di browser dengan passkey, atau dengan dompet Stellar yang sudah Anda punya. Hanya sekitar satu menit.",
    "Add test money": "Tambah uang uji coba",
    "Everything runs on Stellar testnet, so the money is free. Add money sends you test USDC in one tap, and fills your own wallet too if you came with one.":
      "Semuanya berjalan di testnet Stellar, jadi uangnya gratis. Tambah uang mengirimkan USDC uji coba dalam satu ketukan, dan juga mengisi dompet Anda sendiri jika Anda datang dengan dompet.",
    "Issue a card": "Terbitkan kartu",
    "Pick family, AI agent or staff, set the limit and the shops, and send the link. Then try to make it break its rules.":
      "Pilih keluarga, agen AI, atau staf, tetapkan batas dan tokonya, lalu kirim tautannya. Setelah itu, coba buat kartu itu melanggar aturannya.",
    "Every agent, on one map": "Semua agen, dalam satu peta",
    "See where each agent's money comes from, what it paid, what it was refused, and which APIs it may call. Freeze one and its lines stop.":
      "Lihat dari mana uang tiap agen berasal, apa yang dibayarnya, apa yang ditolak, dan API mana yang boleh dipanggilnya. Bekukan satu, dan alirannya berhenti.",
    "Your account": "Akun Anda",
    Active: "Aktif",
    Paid: "Dibayar",
    Refused: "Ditolak",
    "May call {first} and {second}.": "Boleh memanggil {first} dan {second}.",
    "May call {api}.": "Boleh memanggil {api}.",
    "Price watcher": "Pemantau harga",
    "2.00 a day": "2.00 sehari",
    "0.00 left": "sisa 0.00",
    "Data API, 0.50": "Data API, 0.50",
    "Ledger API, not on the card": "Ledger API, tidak ada di kartu",
    "Data API, budget used": "Data API, anggaran habis",
    "Research agent": "Agen riset",
    "5.00 a day": "5.00 sehari",
    "3.90 left": "sisa 3.90",
    "Account API, 1.00": "Account API, 1.00",
    "Ledger API, 0.10": "Ledger API, 0.10",
    "Data API": "Data API",
    "Ledger API": "Ledger API",
    "Account API": "Account API",
    "For AI agents": "Untuk agen AI",
    "Give your agent a budget, not your card": "Beri agen Anda anggaran, bukan kartu Anda",
    "More APIs now ask to be paid per request. An agent card answers that ask by itself, within the rules you set, and the network refuses anything outside them.":
      "Makin banyak API kini meminta bayaran per permintaan. Kartu agen menjawab permintaan itu sendiri, sesuai aturan yang Anda tetapkan, dan jaringan menolak apa pun di luar aturan itu.",
    "Data API only, 2.00 a day": "Hanya Data API, 2.00 sehari",
    "of 2.00 spent today": "dari 2.00 terpakai hari ini",
    "Asks the {api}": "Meminta ke {api}",
    "Payment required": "Pembayaran diperlukan",
    "Paid over x402, from the agent's own card": "Dibayar lewat x402, dari kartu agen itu sendiri",
    "Run it again": "Jalankan lagi",
    "XLM is 0.387 USDC": "XLM = 0.387 USDC",
    "XLM is 0.388 USDC": "XLM = 0.388 USDC",
    "Not an API this card may pay": "Bukan API yang boleh dibayar kartu ini",
    "XLM is 0.386 USDC": "XLM = 0.386 USDC",
    "Today's budget is used": "Anggaran hari ini sudah habis",
    "A budget, not your card": "Anggaran, bukan kartu Anda",
    "Give the agent a daily amount. When it is spent, the next request is turned away.":
      "Beri agen jumlah harian. Jika sudah habis, permintaan berikutnya ditolak.",
    "Only the APIs you name": "Hanya API yang Anda sebutkan",
    "An API that is not on the card is refused before any money moves.":
      "API yang tidak ada di kartu ditolak sebelum uang berpindah.",
    "Paid per request": "Dibayar per permintaan",
    "Works with x402's own code": "Bekerja dengan kode resmi x402",
    "Each payment can be settled by Eldia or by the x402 Foundation's own facilitator. Either way the network checks the card's rules.":
      "Setiap pembayaran bisa diselesaikan oleh Eldia atau oleh facilitator resmi x402 Foundation. Dengan cara mana pun, jaringan memeriksa aturan kartu.",
    "Run an agent from the map and watch each step: the 402, the card's signature, the payment.":
      "Jalankan agen dari peta dan lihat setiap langkahnya: 402, tanda tangan kartu, pembayarannya.",
    "No subscription and no stored card details. The agent pays for each answer as it asks.":
      "Tanpa langganan dan tanpa data kartu tersimpan. Agen membayar setiap jawaban saat memintanya.",
    "Send it.": "Kirim saja.",
    "Set the rules.": "Tetapkan aturannya.",
    "Open an account and give your first card a limit":
      "Buka akun dan beri kartu pertama Anda batas",
    "One account, a card for everyone who spends from it, and the rules you choose.":
      "Satu akun, kartu untuk setiap orang yang memakai saldonya, dan aturan yang Anda pilih.",
    "Try it now": "Coba sekarang",
    "It works on Stellar testnet today, with free test money.":
      "Sudah berjalan di testnet Stellar hari ini, dengan uang uji coba gratis.",
    "Open the app": "Buka aplikasi",
    "Eldia, 2026": "Eldia, 2026",
    "Testnet only. Every token here is a test token.":
      "Hanya testnet. Setiap token di sini adalah token uji coba.",
    "What do I need to get started?": "Apa yang saya perlukan untuk mulai?",
    "A browser, or the Stellar wallet you already use. You open an account, add test money from inside the app, and issue your first card in a couple of minutes.":
      "Browser, atau dompet Stellar yang sudah Anda pakai. Anda membuka akun, menambah uang uji coba dari dalam aplikasi, dan menerbitkan kartu pertama dalam beberapa menit.",
    "Is this real money?": "Apakah ini uang sungguhan?",
    "Not yet. Eldia runs on Stellar testnet, where every token is a test token and free. The rules are checked exactly the way they would be with real USDC.":
      "Belum. Eldia berjalan di testnet Stellar, tempat setiap token adalah token uji coba dan gratis. Aturannya diperiksa persis seperti dengan USDC sungguhan.",
    "Can I use the Stellar wallet I already have?":
      "Bisakah saya memakai dompet Stellar yang sudah saya punya?",
    "Yes. Freighter, xBull, Lobstr, Hana, Rabet and Albedo can open and own the account. Your wallet signs each payment, and the same wallet opens the same account in any browser.":
      "Bisa. Freighter, xBull, Lobstr, Hana, Rabet, dan Albedo bisa membuka dan memiliki akun. Dompet Anda menandatangani setiap pembayaran, dan dompet yang sama membuka akun yang sama di browser mana pun.",
    "Does the person I give a card to need an account?":
      "Apakah orang yang saya beri kartu perlu punya akun?",
    "No. They open the card from a link or a QR code on their own phone and pay. Nothing to install, nothing to sign up for.":
      "Tidak. Mereka membuka kartu dari tautan atau kode QR di ponsel mereka sendiri, lalu membayar. Tidak perlu memasang apa pun, tidak perlu mendaftar.",
    "Who decides what a card can pay for?": "Siapa yang menentukan apa yang bisa dibayar kartu?",
    "You do. Pick a limit, how often it resets, the shops or kinds of shop, an end date, and an amount above which you approve each payment.":
      "Anda. Pilih batas, seberapa sering batas itu diatur ulang, toko atau jenis toko, tanggal berakhir, dan jumlah yang di atasnya setiap pembayaran perlu persetujuan Anda.",
    "What happens when a card tries to break its rules?":
      "Apa yang terjadi jika kartu mencoba melanggar aturannya?",
    "The payment is refused before any money moves, and the card is told why. Not by our app: the network checks every payment against the card's rules.":
      "Pembayaran ditolak sebelum uang berpindah, dan kartu diberi tahu alasannya. Bukan oleh aplikasi kami: jaringan memeriksa setiap pembayaran terhadap aturan kartu.",
    "What if a card is lost?": "Bagaimana jika kartu hilang?",
    "Freeze it or remove it from your account, from any device, and it stops working at once. The rest of your money is never reachable from a card.":
      "Bekukan atau hapus dari akun Anda, dari perangkat mana pun, dan kartu langsung berhenti berfungsi. Sisa uang Anda tidak pernah bisa dijangkau dari kartu.",
    "What if I lose my phone?": "Bagaimana jika ponsel saya hilang?",
    "Name a few people you trust beforehand. If you lose your phone, enough of them agree, a wait begins that you can stop, and then your new phone owns the account.":
      "Tunjuk beberapa orang yang Anda percayai sebelumnya. Jika ponsel Anda hilang, cukup banyak dari mereka setuju, masa tunggu dimulai yang bisa Anda hentikan, lalu ponsel baru Anda memiliki akun itu.",
    "Money with a say in it": "Uang yang tetap dalam kendali Anda",
    "One account, a card for everyone who spends from it":
      "Satu akun, kartu untuk setiap orang yang memakai saldonya",
    "Stellar wallets that can own your account": "Dompet Stellar yang bisa memiliki akun Anda",
    "Cards ready to issue: family, AI agent and staff":
      "Kartu siap diterbitkan: keluarga, agen AI, dan staf",
    "Seconds for a payment to settle, wherever the card is":
      "Detik untuk menyelesaikan pembayaran, di mana pun kartunya",
    "Fees the person holding a card pays to use it":
      "Biaya yang dibayar pemegang kartu untuk memakainya",
    "The short version": "Versi singkatnya",
    "Three numbers worth knowing before you sign up":
      "Tiga angka yang perlu diketahui sebelum mendaftar",
    "5 sec": "5 dtk",
    "From pay to paid. A card payment settles in about five seconds":
      "Dari bayar sampai lunas. Pembayaran kartu selesai dalam sekitar lima detik",
    "1 link": "1 tautan",
    "Is all it takes to hand a card over. They open it, no sign-up":
      "Hanya itu yang perlu untuk menyerahkan kartu. Mereka membukanya, tanpa mendaftar",
    "Payments a card can make outside the rules you set for it":
      "Pembayaran yang bisa dilakukan kartu di luar aturan yang Anda tetapkan",
    "One account, many cards": "Satu akun, banyak kartu",
    "A card for each person, or agent, who spends from it. Each with its own rules.":
      "Kartu untuk setiap orang, atau agen, yang memakai saldonya. Masing-masing dengan aturannya sendiri.",
    Family: "Keluarga",
    "A card for family abroad": "Kartu untuk keluarga di luar negeri",
    "Send it as a link. It pays the shops you chose, up to the limit you set, and nothing else.":
      "Kirim sebagai tautan. Kartu membayar di toko yang Anda pilih, sampai batas yang Anda tetapkan, dan tidak di tempat lain.",
    Mum: "Ibu",
    "Only at Apotek Sehat": "Hanya di Apotek Sehat",
    "Electronics shop": "Toko elektronik",
    "AI agent": "Agen AI",
    "A card for your agent": "Kartu untuk agen Anda",
    "It pays the APIs you allow, one request at a time, and stops when the day's budget is used.":
      "Kartu membayar API yang Anda izinkan, satu permintaan setiap kali, dan berhenti saat anggaran hari itu habis.",
    "Not on the card": "Tidak ada di kartu",
    "Budget used": "Anggaran habis",
    Staff: "Staf",
    "Larger payments wait for you": "Pembayaran besar menunggu Anda",
    "Under the amount you set, the card pays. Over it, the payment waits for your approval.":
      "Di bawah jumlah yang Anda tetapkan, kartu langsung membayar. Di atasnya, pembayaran menunggu persetujuan Anda.",
    "Staff card asks": "Kartu staf meminta",
    "to a supplier": "ke pemasok",
    Approve: "Setujui",
    Decline: "Tolak",
    Pockets: "Kantong",
    "A card with its own balance": "Kartu dengan saldonya sendiri",
    "Move an amount into a pocket. The card in it spends that, whatever its limit says.":
      "Pindahkan sejumlah uang ke kantong. Kartu di dalamnya memakai jumlah itu, berapa pun batasnya.",
    "Trip pocket": "Kantong perjalanan",
    "30.00 of 50.00": "30.00 dari 50.00",
    "The main account is not touched": "Akun utama tidak tersentuh",
    Subscriptions: "Langganan",
    "Charged once a period": "Ditagih sekali per periode",
    "A service can take its price once each period. A second charge in the same period is refused.":
      "Layanan bisa menagih harganya sekali setiap periode. Tagihan kedua dalam periode yang sama ditolak.",
    "1 Dec": "1 Des",
    "1 Dec, again": "1 Des, lagi",
    "1 Jan": "1 Jan",
    "Apotek Sehat": "Apotek Sehat",
    "Limit 10.00": "Batas 10.00",
    Spent: "Terpakai",
    "Open the app: {label}": "Buka aplikasi: {label}",
    "Cards abroad": "Kartu di luar negeri",
    "Mum's card, in Jakarta": "Kartu Ibu, di Jakarta",
    Alerts: "Pemberitahuan",
    "This week on Mum's card": "Minggu ini di kartu Ibu",
    "Mum's card": "Kartu Ibu",
    "4.00 USDC to Apotek Sehat. 6.00 left this week.":
      "4.00 USDC ke Apotek Sehat. Sisa 6.00 minggu ini.",
    "2m ago": "2 mnt lalu",
    "Refused at an electronics shop. Not a shop this card may pay.":
      "Ditolak di toko elektronik. Bukan toko yang boleh dibayar kartu ini.",
    "Staff card": "Kartu staf",
    "8m ago": "8 mnt lalu",
    "120.00 USDC to a supplier needs your approval.":
      "120.00 USDC ke pemasok perlu persetujuan Anda.",
    "Agent card": "Kartu agen",
    "12m ago": "12 mnt lalu",
    "0.50 USDC to Data API, paid per request.": "0.50 USDC ke Data API, dibayar per permintaan.",
    "Trip card": "Kartu perjalanan",
    "1h ago": "1 jam lalu",
    "Its limit is now 50.00 USDC a day.": "Batasnya sekarang 50.00 USDC sehari.",
    "Old card": "Kartu lama",
    "3h ago": "3 jam lalu",
    "Frozen by you. It cannot pay until you unfreeze it.":
      "Dibekukan oleh Anda. Kartu tidak bisa membayar sampai Anda mencairkannya.",
    "Send a card to family in another country.": "Kirim kartu untuk keluarga di negara lain.",
    "It pays their shops there, from your account here.":
      "Kartu membayar toko mereka di sana, dari akun Anda di sini.",
    "Every payment, as it happens.": "Setiap pembayaran, saat itu juga.",
    "And every refusal, with the rule that stopped it.":
      "Dan setiap penolakan, beserta aturan yang menghentikannya.",
    "A limit that resets every week.": "Batas yang diatur ulang setiap minggu.",
    "4.00 spent, 6.00 left, and the shop it refused cost nothing.":
      "4.00 terpakai, sisa 6.00, dan toko yang ditolaknya tidak memakan biaya apa pun.",
    "A card with its own balance.": "Kartu dengan saldonya sendiri.",
    "Put an amount on it. It spends that and nothing more.":
      "Isi dengan sejumlah uang. Kartu hanya memakai jumlah itu.",
    Recovery: "Pemulihan",
    "Lose your phone, keep the account.": "Ponsel hilang, akun tetap aman.",
    "Trusted contacts agree, you wait, and a new key takes over.":
      "Kontak tepercaya setuju, Anda menunggu, dan kunci baru mengambil alih.",
    Steps: "Langkah",
    "Step {n}: {title}": "Langkah {n}: {title}",
    "A passkey on this device, or the Stellar wallet you already have. The same key always finds the same account":
      "Passkey di perangkat ini, atau dompet Stellar yang sudah Anda punya. Kunci yang sama selalu menemukan akun yang sama",
    "Add money": "Tambah uang",
    "Test XLM from the faucet, test USDC from Circle, then move it in. On testnet none of it is real money":
      "XLM uji coba dari faucet, USDC uji coba dari Circle, lalu pindahkan ke akun. Di testnet, semuanya bukan uang sungguhan",
    "Set the rules": "Tetapkan aturan",
    "A limit that resets, the shops the card may pay, and an amount above which a payment waits for you":
      "Batas yang diatur ulang, toko tempat kartu boleh membayar, dan jumlah yang di atasnya pembayaran menunggu Anda",
    "Send the card": "Kirim kartunya",
    "It travels as a link and opens on a phone or a laptop. Whoever holds it spends within its rules, and you can freeze it at any time":
      "Kartu dikirim sebagai tautan dan terbuka di ponsel atau laptop. Siapa pun yang memegangnya bisa berbelanja sesuai aturannya, dan Anda bisa membekukannya kapan saja",
    "Every payment is checked": "Setiap pembayaran diperiksa",
    "The network checks each payment against the card's rules. One that breaks them is refused before any money moves":
      "Jaringan memeriksa setiap pembayaran terhadap aturan kartu. Pembayaran yang melanggarnya ditolak sebelum uang berpindah",
    "5 steps": "5 langkah",
    "from opening an account to the first payment": "dari membuka akun sampai pembayaran pertama",
    Passkey: "Passkey",
    Wallet: "Dompet",
    Account: "Akun",
    "Test XLM": "XLM uji coba",
    "Test USDC": "USDC uji coba",
    "Move in": "Pindahkan",
    Approval: "Persetujuan",
    Shops: "Toko",
    Limit: "Batas",
    "As a link": "Sebagai tautan",
    "On a laptop": "Di laptop",
    "On a phone": "Di ponsel",
    "On chain": "Di jaringan",
    Mon: "Sen",
    Tue: "Sel",
    Wed: "Rab",
    Thu: "Kam",
    Fri: "Jum",
    Sat: "Sab",
    Sun: "Min",
    now: "sekarang",
    GitHub: "GitHub",
    Product: "Produk",
    Company: "Perusahaan",
    "Ana agreed": "Ana setuju",
    "Budi agreed": "Budi setuju",
    "Waiting for one more": "Menunggu satu lagi",
  },
  ja: {
    Docs: "ドキュメント",
    "Cards With Rules": "ルールのあるカード",
    "The Network Keeps": "守るのはネットワーク",
    "Give your family, your staff or your AI agent a card that only pays where you allow, up to the limit you set. When a card breaks its rules, the payment is refused before any money moves.":
      "ご家族やスタッフ、AI エージェントに、あなたが許した場所で、決めた上限まで支払えるカードを渡せます。ルールに反する支払いは、お金が動く前にお断りします。",
    "It Pays Here": "ここでは払える",
    "Choose where a card can pay and how much. The pharmacy goes through. The electronics shop is turned away, and the money never leaves your account.":
      "カードが支払える場所と金額を選べます。薬局での支払いは通ります。家電店では断られ、お金はあなたの口座から出ません。",
    "Not There": "あちらでは払えない",
    "You:": "あなた：",
    "Send money.": "お金を送る。",
    "Or pay a QR abroad.": "海外ではQRで払う。",
    "A transfer is gone the moment it lands. A card is not: you set the limit, the shops and the end date. And when a shop abroad only shows a QR code, scan it: Gaian pays them in their money, from your USDC.":
      "送金は、届いた瞬間に手を離れます。カードは違います。上限、使えるお店、有効期限を決められます。海外のお店がQRコードしか出していなくても、読み取るだけ。Gaianが現地の通貨で支払い、代金はあなたのUSDCから出ます。",
    "A hand holding a phone that pays a shop's QR code with Eldia":
      "Eldiaでお店のQRコードを支払うスマートフォンを持つ手",
    "Show the next step": "次のステップを表示",
    "The rules go with the card": "ルールはカードと一緒に届きます",
    "Send it abroad.": "海外へ送る。",
    "Keep the limits.": "上限はそのままに。",
    "A globe with payments travelling between cities": "都市のあいだを支払いが行き交う地球儀",
    "Scroll to look around": "スクロールして見てみる",
    "Previous place": "前の場所",
    "Next place": "次の場所",
    Indonesia: "インドネシア",
    "South Korea": "韓国",
    Japan: "日本",
    Singapore: "シンガポール",
    "United Arab Emirates": "アラブ首長国連邦",
    India: "インド",
    "United Kingdom": "イギリス",
    "United States": "アメリカ",
    Jakarta: "ジャカルタ",
    Seoul: "ソウル",
    Tokyo: "東京",
    Dubai: "ドバイ",
    Mumbai: "ムンバイ",
    London: "ロンドン",
    "New York": "ニューヨーク",
    "Mum's card pays the pharmacy, up to 10.00 a week, and nothing else.":
      "母のカードは薬局だけで、週 10.00 まで支払えます。ほかでは使えません。",
    "Where the account lives. Every card it hands out is set from here.":
      "口座があるのはここ。発行するカードはすべてここで設定します。",
    "A student's card covers rent and the train, with a limit that resets each month.":
      "学生のカードで家賃と電車代を。上限は毎月リセットされます。",
    "Staff pay suppliers on the card. Anything larger waits for your yes.":
      "スタッフはカードで仕入れ先に支払います。高額な支払いはあなたの承認待ちに。",
    "Work abroad, send a card home, and keep the limits from here.":
      "海外で働き、カードを家族に送り、上限はここから管理します。",
    "Family spends at the shops you pick. Freeze it whenever you need to.":
      "家族が使えるのは、あなたが選んだお店だけ。いつでも凍結できます。",
    "A trip card that stops working on the day you fly home.":
      "帰国する日に使えなくなる旅行用カード。",
    "An AI agent pays per request and stops at its budget.":
      "AI エージェントはリクエストごとに支払い、予算で止まります。",
    "Built to be checked": "確かめられるつくり",
    "What a card can do": "カードでできること",
    "Also in the account": "口座でできること",
    "More than cards": "カードだけではありません",
    "The same account changes money, pays for an agent, gets you paid and gets you back in. All of it works today, with test money.":
      "同じ口座で、通貨の交換、エージェントの支払い、代金の受け取り、口座の復旧ができます。どれもテスト用のお金で、今日から使えます。",
    "On testnet, today": "テストネットで、今日から",
    "Try it in three steps": "3 つのステップで試す",
    "Get Eldia Card": "Eldia カードを作る",
    "Have a Stellar wallet? Connect it on the first screen.":
      "Stellar ウォレットをお持ちですか？最初の画面で接続できます。",
    Language: "言語",
    "Close menu": "メニューを閉じる",
    "Toggle menu": "メニューを開閉",
    "Why Eldia": "Eldia を選ぶ理由",
    "How it works": "しくみ",
    "pay the pharmacy 4 dollars": "薬局に 4 ドル払って",
    "done. 4 USDC to Apotek Sehat, 6 left this week.":
      "完了しました。Apotek Sehat に 4 USDC、今週の残りは 6 です。",
    "and the electronics shop?": "家電店は？",
    "this card cannot pay there.": "このカードはそこでは支払えません。",
    "what if I need more?": "もっと必要なときは？",
    "ask the owner. they approve it from their phone.":
      "持ち主に頼んでください。スマートフォンから承認できます。",
    "Verified once": "本人確認は一度だけ",
    "One identity check for you, none for the people you give cards to":
      "本人確認はあなただけ。カードを渡す相手には不要です",
    "A limit that resets": "リセットされる上限",
    "Per day, week or month, with a cap on any single payment":
      "日・週・月ごとに設定でき、1 回の支払いにも上限を設けられます",
    "Only where you allow": "許した場所だけで",
    "Pick the shops, or the kinds of shop, a card can pay":
      "カードが支払えるお店や、お店の種類を選べます",
    "Your approval above a line": "一定額を超えたら承認",
    "Larger payments wait until you say yes": "高額の支払いは、あなたが承認するまで保留されます",
    "Your own Stellar wallet": "お手持ちの Stellar ウォレット",
    "Open the account with Freighter, xBull, Lobstr or another Stellar wallet. It signs every payment, and we never hold its key":
      "Freighter、xBull、Lobstr などの Stellar ウォレットで口座を開けます。支払いのたびにウォレットが署名し、その鍵を私たちが預かることはありません",
    "Change between USDC, XLM and EURC inside the account. If the price moves before it goes through, nothing changes hands":
      "口座の中で USDC、XLM、EURC を交換できます。処理の前に価格が動いたら、取引は成立しません",
    "Agents that pay per use": "使った分だけ払うエージェント",
    "An AI agent's card pays for the services it uses, one request at a time, only the ones you name, until its budget runs out":
      "AI エージェントのカードは、使ったサービスの代金を 1 回ごとに支払います。支払うのはあなたが指定したサービスだけで、予算がなくなれば止まります",
    "Cards with their own money": "専用の残高を持つカード",
    "Put an amount on a card. It spends that and nothing more, whatever its limit says":
      "カードに金額を入れておけます。上限がいくらでも、使えるのはその金額までです",
    "Trusted contacts": "信頼できる連絡先",
    "Lose your phone and the people you chose can hand the account back to you, after a wait you can stop":
      "スマートフォンをなくしても、あなたが選んだ人たちが口座を戻してくれます。途中の待機期間中なら、あなたが止めることもできます",
    "Other chains": "他のチェーン",
    "Move USDC to and from Ethereum, Base and Arc, through Circle":
      "Circle を通じて、Ethereum、Base、Arc との間で USDC を移動できます",
    "Get paid": "受け取る",
    "Turn an amount and a note into a code anyone can pay, from a card or an account":
      "金額とメモから、カードや口座で誰でも支払えるコードを作れます",
    "Cash out": "出金",
    "Send USDC to a bank account through a Stellar anchor. Your bank details never reach us":
      "Stellar アンカーを通じて、USDC を銀行口座へ送れます。銀行口座の情報が私たちに届くことはありません",
    "Open an account": "口座を開く",
    "In your browser with a passkey, or with the Stellar wallet you already have. It takes about a minute.":
      "ブラウザでパスキーを使うか、お持ちの Stellar ウォレットで。1 分ほどで終わります。",
    "Add test money": "テスト用のお金を入れる",
    "Everything runs on Stellar testnet, so the money is free. Add money sends you test USDC in one tap, and fills your own wallet too if you came with one.":
      "すべて Stellar のテストネットで動くので、お金は無料です。「入金」を 1 回押すとテスト用の USDC が届き、ウォレットで来た場合はそちらにも入ります。",
    "Issue a card": "カードを発行する",
    "Pick family, AI agent or staff, set the limit and the shops, and send the link. Then try to make it break its rules.":
      "ご家族、AI エージェント、スタッフから選び、上限とお店を決めてリンクを送ります。そのあと、ルールを破らせてみてください。",
    "Every agent, on one map": "すべてのエージェントを 1 枚の地図に",
    "See where each agent's money comes from, what it paid, what it was refused, and which APIs it may call. Freeze one and its lines stop.":
      "各エージェントのお金の出どころ、支払った先、断られた支払い、呼び出せる API がわかります。1 つを凍結すると、その線が止まります。",
    "Your account": "あなたの口座",
    Active: "有効",
    Paid: "支払い済み",
    Refused: "お断り",
    "May call {first} and {second}.": "{first} と {second} を呼び出せます。",
    "May call {api}.": "{api} を呼び出せます。",
    "Price watcher": "価格ウォッチャー",
    "2.00 a day": "1 日 2.00",
    "0.00 left": "残り 0.00",
    "Data API, 0.50": "Data API、0.50",
    "Ledger API, not on the card": "Ledger API、カード対象外",
    "Data API, budget used": "Data API、予算を使い切り",
    "Research agent": "リサーチエージェント",
    "5.00 a day": "1 日 5.00",
    "3.90 left": "残り 3.90",
    "Account API, 1.00": "Account API、1.00",
    "Ledger API, 0.10": "Ledger API、0.10",
    "Data API": "Data API",
    "Ledger API": "Ledger API",
    "Account API": "Account API",
    "For AI agents": "AI エージェント向け",
    "Give your agent a budget, not your card": "エージェントに渡すのは、カードではなく予算",
    "More APIs now ask to be paid per request. An agent card answers that ask by itself, within the rules you set, and the network refuses anything outside them.":
      "リクエストごとに支払いを求める API が増えています。エージェントのカードは、あなたが決めたルールの範囲でその請求に自動で応え、範囲外のものはネットワークが断ります。",
    "Data API only, 2.00 a day": "Data API のみ、1 日 2.00",
    "of 2.00 spent today": "/ 2.00（本日の利用額）",
    "Asks the {api}": "{api} に問い合わせ",
    "Payment required": "支払いが必要です",
    "Paid over x402, from the agent's own card": "x402 で、エージェント自身のカードから支払い",
    "Run it again": "もう一度実行",
    "XLM is 0.387 USDC": "XLM は 0.387 USDC",
    "XLM is 0.388 USDC": "XLM は 0.388 USDC",
    "Not an API this card may pay": "このカードで支払えない API です",
    "XLM is 0.386 USDC": "XLM は 0.386 USDC",
    "Today's budget is used": "今日の予算を使い切りました",
    "A budget, not your card": "カードではなく予算を",
    "Give the agent a daily amount. When it is spent, the next request is turned away.":
      "エージェントに 1 日の金額を渡します。使い切ると、次のリクエストは断られます。",
    "Only the APIs you name": "指定した API だけ",
    "An API that is not on the card is refused before any money moves.":
      "カードにない API への支払いは、お金が動く前に断られます。",
    "Paid per request": "リクエストごとの支払い",
    "Works with x402's own code": "x402 公式のコードで動く",
    "Each payment can be settled by Eldia or by the x402 Foundation's own facilitator. Either way the network checks the card's rules.":
      "各支払いは Eldia でも、x402 Foundation 公式の facilitator でも決済できます。どちらでも、カードのルールはネットワークが確認します。",
    "Run an agent from the map and watch each step: the 402, the card's signature, the payment.":
      "地図からエージェントを動かし、402、カードの署名、支払いと、一歩ずつ確かめられます。",
    "No subscription and no stored card details. The agent pays for each answer as it asks.":
      "定額契約も、カード情報の保存もありません。エージェントは答えを受け取るたびに、その分を支払います。",
    "Send it.": "送金する。",
    "Set the rules.": "ルールを決める。",
    "Open an account and give your first card a limit": "口座を開いて、最初のカードに上限を",
    "One account, a card for everyone who spends from it, and the rules you choose.":
      "1 つの口座に、使う人それぞれのカードと、あなたが選ぶルール。",
    "Try it now": "今すぐ試す",
    "It works on Stellar testnet today, with free test money.":
      "Stellar のテストネットで、無料のテスト用のお金を使って、今日から使えます。",
    "Open the app": "アプリを開く",
    "Eldia, 2026": "Eldia、2026",
    "Testnet only. Every token here is a test token.":
      "テストネット専用です。ここにあるトークンはすべてテスト用です。",
    "What do I need to get started?": "始めるには何が必要ですか？",
    "A browser, or the Stellar wallet you already use. You open an account, add test money from inside the app, and issue your first card in a couple of minutes.":
      "ブラウザ、またはお使いの Stellar ウォレットだけです。口座を開き、アプリ内でテスト用のお金を入れれば、数分で最初のカードを発行できます。",
    "Is this real money?": "本物のお金ですか？",
    "Not yet. Eldia runs on Stellar testnet, where every token is a test token and free. The rules are checked exactly the way they would be with real USDC.":
      "まだ違います。Eldia は Stellar のテストネットで動いており、トークンはすべて無料のテスト用です。ルールの確認は、本物の USDC とまったく同じように行われます。",
    "Can I use the Stellar wallet I already have?": "お持ちの Stellar ウォレットは使えますか？",
    "Yes. Freighter, xBull, Lobstr, Hana, Rabet and Albedo can open and own the account. Your wallet signs each payment, and the same wallet opens the same account in any browser.":
      "はい。Freighter、xBull、Lobstr、Hana、Rabet、Albedo で口座を開いて所有できます。支払いのたびにウォレットが署名し、同じウォレットならどのブラウザでも同じ口座が開きます。",
    "Does the person I give a card to need an account?": "カードを受け取る人にも口座が必要ですか？",
    "No. They open the card from a link or a QR code on their own phone and pay. Nothing to install, nothing to sign up for.":
      "いいえ。自分のスマートフォンでリンクや QR コードからカードを開き、そのまま支払えます。インストールも登録も不要です。",
    "Who decides what a card can pay for?": "カードで何に支払えるかは誰が決めますか？",
    "You do. Pick a limit, how often it resets, the shops or kinds of shop, an end date, and an amount above which you approve each payment.":
      "あなたです。上限、リセットの頻度、お店やお店の種類、有効期限、そして 1 件ごとに承認が必要になる金額を選べます。",
    "What happens when a card tries to break its rules?":
      "カードがルールを破ろうとするとどうなりますか？",
    "The payment is refused before any money moves, and the card is told why. Not by our app: the network checks every payment against the card's rules.":
      "お金が動く前に支払いは断られ、その理由がカードに伝えられます。断るのは私たちのアプリではありません。ネットワークが、すべての支払いをカードのルールと照らし合わせます。",
    "What if a card is lost?": "カードをなくしたら？",
    "Freeze it or remove it from your account, from any device, and it stops working at once. The rest of your money is never reachable from a card.":
      "どの端末からでも、口座からカードを凍結または削除すれば、すぐに使えなくなります。カードから残りのお金に手が届くことはありません。",
    "What if I lose my phone?": "スマートフォンをなくしたら？",
    "Name a few people you trust beforehand. If you lose your phone, enough of them agree, a wait begins that you can stop, and then your new phone owns the account.":
      "前もって信頼できる人を何人か選んでおきます。スマートフォンをなくしたら、必要な人数が同意すると待機期間が始まり、あなたはそれを止めることもできます。期間が過ぎると、新しいスマートフォンが口座の持ち主になります。",
    "Money with a say in it": "使い道にも目が届くお金",
    "One account, a card for everyone who spends from it": "1 つの口座に、使う人それぞれのカード",
    "Stellar wallets that can own your account": "口座を所有できる Stellar ウォレット",
    "Cards ready to issue: family, AI agent and staff":
      "すぐ発行できるカード：ご家族、AI エージェント、スタッフ",
    "Seconds for a payment to settle, wherever the card is":
      "カードがどこにあっても、支払いが確定するまでの秒数",
    "Fees the person holding a card pays to use it": "カードを持つ人が支払う手数料",
    "The short version": "かいつまんで言うと",
    "Three numbers worth knowing before you sign up": "登録の前に知っておきたい 3 つの数字",
    "5 sec": "5 秒",
    "From pay to paid. A card payment settles in about five seconds":
      "支払いから完了まで。カードの支払いは約 5 秒で確定します",
    "1 link": "リンク 1 つ",
    "Is all it takes to hand a card over. They open it, no sign-up":
      "それだけでカードを渡せます。開くだけで、登録は不要です",
    "Payments a card can make outside the rules you set for it":
      "決めたルールの外でカードができる支払い",
    "One account, many cards": "1 つの口座に、たくさんのカード",
    "A card for each person, or agent, who spends from it. Each with its own rules.":
      "使う人やエージェントごとに 1 枚。それぞれに独自のルールがあります。",
    Family: "ご家族",
    "A card for family abroad": "海外のご家族にカードを",
    "Send it as a link. It pays the shops you chose, up to the limit you set, and nothing else.":
      "リンクで送れます。選んだお店で、決めた上限まで支払え、それ以外には使えません。",
    Mum: "お母さん",
    "Only at Apotek Sehat": "Apotek Sehat でのみ",
    "Electronics shop": "家電店",
    "AI agent": "AI エージェント",
    "A card for your agent": "エージェントにカードを",
    "It pays the APIs you allow, one request at a time, and stops when the day's budget is used.":
      "許可した API に 1 回ずつ支払い、その日の予算を使い切ると止まります。",
    "Not on the card": "カード対象外",
    "Budget used": "予算を使い切り",
    Staff: "スタッフ",
    "Larger payments wait for you": "高額の支払いはあなたを待ちます",
    "Under the amount you set, the card pays. Over it, the payment waits for your approval.":
      "決めた金額未満ならカードで支払えます。超える場合は、あなたの承認を待ちます。",
    "Staff card asks": "スタッフのカードから申請",
    "to a supplier": "仕入れ先へ",
    Approve: "承認",
    Decline: "却下",
    Pockets: "ポケット",
    "A card with its own balance": "専用の残高を持つカード",
    "Move an amount into a pocket. The card in it spends that, whatever its limit says.":
      "ポケットに金額を移します。中のカードは、上限がいくらでもその金額だけを使います。",
    "Trip pocket": "旅行用ポケット",
    "30.00 of 50.00": "30.00 / 50.00",
    "The main account is not touched": "メインの口座には手をつけません",
    Subscriptions: "定期支払い",
    "Charged once a period": "期間ごとに 1 回の請求",
    "A service can take its price once each period. A second charge in the same period is refused.":
      "サービスは期間ごとに 1 回、料金を受け取れます。同じ期間の 2 回目の請求は断られます。",
    "1 Dec": "12月1日",
    "1 Dec, again": "12月1日（2 回目）",
    "1 Jan": "1月1日",
    "Apotek Sehat": "Apotek Sehat",
    "Limit 10.00": "上限 10.00",
    Spent: "利用額",
    "Open the app: {label}": "アプリを開く：{label}",
    "Cards abroad": "海外で使うカード",
    "Mum's card, in Jakarta": "ジャカルタのお母さんのカード",
    Alerts: "お知らせ",
    "This week on Mum's card": "お母さんのカードの今週",
    "Mum's card": "お母さんのカード",
    "4.00 USDC to Apotek Sehat. 6.00 left this week.":
      "Apotek Sehat に 4.00 USDC。今週の残りは 6.00 です。",
    "2m ago": "2分前",
    "Refused at an electronics shop. Not a shop this card may pay.":
      "家電店で断られました。このカードで支払えないお店です。",
    "Staff card": "スタッフのカード",
    "8m ago": "8分前",
    "120.00 USDC to a supplier needs your approval.":
      "仕入れ先への 120.00 USDC には、あなたの承認が必要です。",
    "Agent card": "エージェントのカード",
    "12m ago": "12分前",
    "0.50 USDC to Data API, paid per request.": "Data API に 0.50 USDC、リクエストごとの支払い。",
    "Trip card": "旅行用カード",
    "1h ago": "1時間前",
    "Its limit is now 50.00 USDC a day.": "上限は 1 日 50.00 USDC になりました。",
    "Old card": "古いカード",
    "3h ago": "3時間前",
    "Frozen by you. It cannot pay until you unfreeze it.":
      "あなたが凍結しました。凍結を解除するまで支払えません。",
    "Send a card to family in another country.": "別の国にいるご家族にカードを送る。",
    "It pays their shops there, from your account here.":
      "こちらの口座から、あちらのお店で支払えます。",
    "Every payment, as it happens.": "すべての支払いを、その場で。",
    "And every refusal, with the rule that stopped it.":
      "お断りした支払いも、止めたルールと一緒に。",
    "A limit that resets every week.": "毎週リセットされる上限。",
    "4.00 spent, 6.00 left, and the shop it refused cost nothing.":
      "利用 4.00、残り 6.00。断られたお店では、お金は引き落とされていません。",
    "A card with its own balance.": "専用の残高を持つカード。",
    "Put an amount on it. It spends that and nothing more.":
      "金額を入れておけば、使えるのはその分だけです。",
    Recovery: "口座の復旧",
    "Lose your phone, keep the account.": "スマートフォンをなくしても、口座は残ります。",
    "Trusted contacts agree, you wait, and a new key takes over.":
      "信頼できる連絡先が同意し、待機期間のあと、新しい鍵に引き継がれます。",
    Steps: "ステップ",
    "Step {n}: {title}": "ステップ {n}：{title}",
    "A passkey on this device, or the Stellar wallet you already have. The same key always finds the same account":
      "この端末のパスキー、またはお持ちの Stellar ウォレット。同じ鍵なら、いつも同じ口座が見つかります",
    "Add money": "入金",
    "Test XLM from the faucet, test USDC from Circle, then move it in. On testnet none of it is real money":
      "テスト用 XLM はフォーセットから、テスト用 USDC は Circle から受け取り、口座に移します。テストネットなので、どれも本物のお金ではありません",
    "Set the rules": "ルールを決める",
    "A limit that resets, the shops the card may pay, and an amount above which a payment waits for you":
      "リセットされる上限、カードで支払えるお店、そしてあなたの承認を待つ金額",
    "Send the card": "カードを送る",
    "It travels as a link and opens on a phone or a laptop. Whoever holds it spends within its rules, and you can freeze it at any time":
      "リンクで届き、スマートフォンでもパソコンでも開けます。持っている人はルールの範囲で使え、あなたはいつでも凍結できます",
    "Every payment is checked": "すべての支払いを確認",
    "The network checks each payment against the card's rules. One that breaks them is refused before any money moves":
      "ネットワークが、支払いを 1 件ずつカードのルールと照らし合わせます。ルールに反する支払いは、お金が動く前に断られます",
    "5 steps": "5 ステップ",
    "from opening an account to the first payment": "口座を開いてから最初の支払いまで",
    Passkey: "パスキー",
    Wallet: "ウォレット",
    Account: "口座",
    "Test XLM": "テスト用 XLM",
    "Test USDC": "テスト用 USDC",
    "Move in": "口座へ移す",
    Approval: "承認",
    Shops: "お店",
    Limit: "上限",
    "As a link": "リンクで",
    "On a laptop": "パソコンで",
    "On a phone": "スマホで",
    "On chain": "オンチェーン",
    Mon: "月",
    Tue: "火",
    Wed: "水",
    Thu: "木",
    Fri: "金",
    Sat: "土",
    Sun: "日",
    now: "たった今",
    GitHub: "GitHub",
    Product: "プロダクト",
    Company: "会社",
    "Ana agreed": "アナが同意",
    "Budi agreed": "ブディが同意",
    "Waiting for one more": "あと 1 人を待っています",
  },
  ko: {
    Docs: "문서",
    "Cards With Rules": "규칙이 있는 카드",
    "The Network Keeps": "네트워크가 지킵니다",
    "Give your family, your staff or your AI agent a card that only pays where you allow, up to the limit you set. When a card breaks its rules, the payment is refused before any money moves.":
      "가족, 직원, AI 에이전트에게 허용한 곳에서, 정한 한도까지만 결제하는 카드를 주세요. 카드가 규칙을 어기면 돈이 움직이기 전에 결제가 거절됩니다.",
    "It Pays Here": "여기서는 결제되고",
    "Choose where a card can pay and how much. The pharmacy goes through. The electronics shop is turned away, and the money never leaves your account.":
      "카드로 결제할 수 있는 곳과 금액을 정하세요. 약국 결제는 통과됩니다. 전자제품 매장은 거절되고, 돈은 계좌에서 나가지 않습니다.",
    "Not There": "저기서는 안 됩니다",
    "You:": "나:",
    "Send money.": "돈을 보내세요.",
    "Or pay a QR abroad.": "해외에선 QR로 냅니다.",
    "A transfer is gone the moment it lands. A card is not: you set the limit, the shops and the end date. And when a shop abroad only shows a QR code, scan it: Gaian pays them in their money, from your USDC.":
      "송금은 도착하는 순간 끝입니다. 카드는 다릅니다. 한도, 매장, 종료일을 직접 정합니다. 해외 매장이 QR 코드만 내밀어도 스캔하면 됩니다. Gaian이 현지 통화로 대신 내고, 돈은 내 USDC에서 나갑니다.",
    "A hand holding a phone that pays a shop's QR code with Eldia":
      "Eldia로 매장의 QR 코드를 결제하는 휴대폰을 든 손",
    "Show the next step": "다음 단계 보기",
    "The rules go with the card": "규칙은 카드와 함께 갑니다",
    "Send it abroad.": "해외로 보내세요.",
    "Keep the limits.": "한도는 그대로입니다.",
    "A globe with payments travelling between cities": "도시 사이를 오가는 결제가 보이는 지구본",
    "Scroll to look around": "스크롤해서 둘러보기",
    "Previous place": "이전 장소",
    "Next place": "다음 장소",
    Indonesia: "인도네시아",
    "South Korea": "대한민국",
    Japan: "일본",
    Singapore: "싱가포르",
    "United Arab Emirates": "아랍에미리트",
    India: "인도",
    "United Kingdom": "영국",
    "United States": "미국",
    Jakarta: "자카르타",
    Seoul: "서울",
    Tokyo: "도쿄",
    Dubai: "두바이",
    Mumbai: "뭄바이",
    London: "런던",
    "New York": "뉴욕",
    "Mum's card pays the pharmacy, up to 10.00 a week, and nothing else.":
      "엄마의 카드는 약국에서만, 주 10.00까지 결제됩니다. 다른 곳은 안 됩니다.",
    "Where the account lives. Every card it hands out is set from here.":
      "계좌는 여기에 있습니다. 발급하는 모든 카드를 여기서 설정합니다.",
    "A student's card covers rent and the train, with a limit that resets each month.":
      "유학생 카드로 월세와 전철 요금을 냅니다. 한도는 매달 초기화됩니다.",
    "Staff pay suppliers on the card. Anything larger waits for your yes.":
      "직원은 카드로 거래처에 결제합니다. 큰 금액은 당신의 승인을 기다립니다.",
    "Work abroad, send a card home, and keep the limits from here.":
      "해외에서 일하며 카드를 집으로 보내고, 한도는 여기서 관리하세요.",
    "Family spends at the shops you pick. Freeze it whenever you need to.":
      "가족은 당신이 고른 가게에서만 씁니다. 필요하면 언제든 정지하세요.",
    "A trip card that stops working on the day you fly home.":
      "귀국하는 날 사용이 멈추는 여행용 카드.",
    "An AI agent pays per request and stops at its budget.":
      "AI 에이전트는 요청마다 결제하고 예산에서 멈춥니다.",
    "Built to be checked": "확인할 수 있게 만들었습니다",
    "What a card can do": "카드로 할 수 있는 일",
    "Also in the account": "계좌에서 할 수 있는 다른 일",
    "More than cards": "카드 그 이상",
    "The same account changes money, pays for an agent, gets you paid and gets you back in. All of it works today, with test money.":
      "같은 계좌에서 환전하고, 에이전트 대신 결제하고, 결제를 받고, 계좌를 되찾을 수 있습니다. 모두 지금 테스트 자금으로 사용할 수 있습니다.",
    "On testnet, today": "지금 테스트넷에서",
    "Try it in three steps": "세 단계로 사용해 보세요",
    "Get Eldia Card": "Eldia 카드 받기",
    "Have a Stellar wallet? Connect it on the first screen.":
      "Stellar 지갑이 있으신가요? 첫 화면에서 연결하세요.",
    Language: "언어",
    "Close menu": "메뉴 닫기",
    "Toggle menu": "메뉴 열기/닫기",
    "Why Eldia": "왜 Eldia인가",
    "How it works": "이용 방법",
    "pay the pharmacy 4 dollars": "약국에 4달러 결제해 줘",
    "done. 4 USDC to Apotek Sehat, 6 left this week.":
      "완료. Apotek Sehat에 4 USDC, 이번 주 6 남았어.",
    "and the electronics shop?": "전자제품 매장은?",
    "this card cannot pay there.": "이 카드로는 거기서 결제할 수 없어.",
    "what if I need more?": "더 필요하면?",
    "ask the owner. they approve it from their phone.":
      "주인에게 요청해. 휴대폰에서 승인해 줄 거야.",
    "Verified once": "인증은 한 번만",
    "One identity check for you, none for the people you give cards to":
      "본인 인증은 나만 한 번, 카드를 받는 사람은 필요 없습니다",
    "A limit that resets": "다시 채워지는 한도",
    "Per day, week or month, with a cap on any single payment":
      "일, 주, 월 단위로, 1회 결제 상한도 함께",
    "Only where you allow": "허용한 곳에서만",
    "Pick the shops, or the kinds of shop, a card can pay":
      "카드로 결제할 수 있는 매장이나 업종을 고르세요",
    "Your approval above a line": "일정 금액 이상은 내 승인",
    "Larger payments wait until you say yes": "큰 결제는 승인할 때까지 대기합니다",
    "Your own Stellar wallet": "내 Stellar 지갑",
    "Open the account with Freighter, xBull, Lobstr or another Stellar wallet. It signs every payment, and we never hold its key":
      "Freighter, xBull, Lobstr 등 Stellar 지갑으로 계좌를 여세요. 모든 결제는 지갑이 서명하며, 저희는 지갑의 키를 보관하지 않습니다",
    "Change between USDC, XLM and EURC inside the account. If the price moves before it goes through, nothing changes hands":
      "계좌 안에서 USDC, XLM, EURC를 서로 바꾸세요. 처리 전에 가격이 바뀌면 아무것도 교환되지 않습니다",
    "Agents that pay per use": "사용한 만큼 결제하는 에이전트",
    "An AI agent's card pays for the services it uses, one request at a time, only the ones you name, until its budget runs out":
      "AI 에이전트의 카드는 지정한 서비스에만, 요청마다 하나씩, 예산이 다할 때까지 결제합니다",
    "Cards with their own money": "전용 잔액이 있는 카드",
    "Put an amount on a card. It spends that and nothing more, whatever its limit says":
      "카드에 금액을 넣어 두세요. 한도와 관계없이 그 금액만큼만 씁니다",
    "Trusted contacts": "신뢰할 수 있는 연락처",
    "Lose your phone and the people you chose can hand the account back to you, after a wait you can stop":
      "휴대폰을 잃어버려도 지정한 사람들이 계좌를 돌려줄 수 있습니다. 대기 기간이 있으며, 그동안 직접 중단할 수 있습니다",
    "Other chains": "다른 체인",
    "Move USDC to and from Ethereum, Base and Arc, through Circle":
      "Circle을 통해 Ethereum, Base, Arc와 USDC를 주고받으세요",
    "Get paid": "결제 받기",
    "Turn an amount and a note into a code anyone can pay, from a card or an account":
      "금액과 메모로 누구나 카드나 계좌로 결제할 수 있는 코드를 만드세요",
    "Cash out": "출금",
    "Send USDC to a bank account through a Stellar anchor. Your bank details never reach us":
      "Stellar 앵커를 통해 은행 계좌로 USDC를 보내세요. 은행 정보는 저희에게 전달되지 않습니다",
    "Open an account": "계좌 개설",
    "In your browser with a passkey, or with the Stellar wallet you already have. It takes about a minute.":
      "브라우저에서 패스키로, 또는 이미 가진 Stellar 지갑으로 여세요. 1분 정도 걸립니다.",
    "Add test money": "테스트 자금 넣기",
    "Everything runs on Stellar testnet, so the money is free. Add money sends you test USDC in one tap, and fills your own wallet too if you came with one.":
      "모든 것이 Stellar 테스트넷에서 실행되므로 자금은 무료입니다. 돈 넣기를 한 번 누르면 테스트 USDC가 들어오고, 지갑으로 오셨다면 지갑에도 채워집니다.",
    "Issue a card": "카드 발급",
    "Pick family, AI agent or staff, set the limit and the shops, and send the link. Then try to make it break its rules.":
      "가족, AI 에이전트, 직원 중 하나를 고르고, 한도와 매장을 정한 뒤 링크를 보내세요. 그리고 규칙을 어기게 해 보세요.",
    "Every agent, on one map": "모든 에이전트를 한 지도에",
    "See where each agent's money comes from, what it paid, what it was refused, and which APIs it may call. Freeze one and its lines stop.":
      "각 에이전트의 자금 출처, 결제 내역, 거절 내역, 호출할 수 있는 API를 확인하세요. 하나를 동결하면 그 선이 멈춥니다.",
    "Your account": "내 계좌",
    Active: "사용 중",
    Paid: "결제됨",
    Refused: "거절됨",
    "May call {first} and {second}.": "{first}, {second} 호출 가능.",
    "May call {api}.": "{api} 호출 가능.",
    "Price watcher": "가격 감시",
    "2.00 a day": "하루 2.00",
    "0.00 left": "0.00 남음",
    "Data API, 0.50": "Data API, 0.50",
    "Ledger API, not on the card": "Ledger API, 카드에 없음",
    "Data API, budget used": "Data API, 예산 소진",
    "Research agent": "리서치 에이전트",
    "5.00 a day": "하루 5.00",
    "3.90 left": "3.90 남음",
    "Account API, 1.00": "Account API, 1.00",
    "Ledger API, 0.10": "Ledger API, 0.10",
    "Data API": "Data API",
    "Ledger API": "Ledger API",
    "Account API": "Account API",
    "For AI agents": "AI 에이전트용",
    "Give your agent a budget, not your card": "에이전트에게는 내 카드 대신 예산을",
    "More APIs now ask to be paid per request. An agent card answers that ask by itself, within the rules you set, and the network refuses anything outside them.":
      "요청마다 결제를 요구하는 API가 늘고 있습니다. 에이전트 카드는 정한 규칙 안에서 스스로 결제하고, 규칙을 벗어난 결제는 네트워크가 거절합니다.",
    "Data API only, 2.00 a day": "Data API만, 하루 2.00",
    "of 2.00 spent today": "/ 2.00 오늘 사용",
    "Asks the {api}": "{api}에 요청",
    "Payment required": "결제 필요",
    "Paid over x402, from the agent's own card": "에이전트 카드로 x402를 통해 결제됨",
    "Run it again": "다시 실행",
    "XLM is 0.387 USDC": "XLM = 0.387 USDC",
    "XLM is 0.388 USDC": "XLM = 0.388 USDC",
    "Not an API this card may pay": "이 카드로 결제할 수 없는 API",
    "XLM is 0.386 USDC": "XLM = 0.386 USDC",
    "Today's budget is used": "오늘 예산 소진",
    "A budget, not your card": "내 카드 대신 예산",
    "Give the agent a daily amount. When it is spent, the next request is turned away.":
      "에이전트에게 하루 금액을 정해 주세요. 다 쓰면 다음 요청은 거절됩니다.",
    "Only the APIs you name": "지정한 API에만",
    "An API that is not on the card is refused before any money moves.":
      "카드에 없는 API는 돈이 움직이기 전에 거절됩니다.",
    "Paid per request": "요청마다 결제",
    "Works with x402's own code": "x402 공식 코드와 함께 작동",
    "Each payment can be settled by Eldia or by the x402 Foundation's own facilitator. Either way the network checks the card's rules.":
      "각 결제는 Eldia가 정산할 수도, x402 Foundation 공식 facilitator가 정산할 수도 있습니다. 어느 쪽이든 카드의 규칙은 네트워크가 확인합니다.",
    "Run an agent from the map and watch each step: the 402, the card's signature, the payment.":
      "지도에서 에이전트를 실행하고 402, 카드의 서명, 결제까지 한 단계씩 지켜보세요.",
    "No subscription and no stored card details. The agent pays for each answer as it asks.":
      "구독도, 저장된 카드 정보도 없습니다. 에이전트는 요청할 때마다 그 응답에 대해 결제합니다.",
    "Send it.": "보내세요.",
    "Set the rules.": "규칙은 직접 정하세요.",
    "Open an account and give your first card a limit": "계좌를 열고 첫 카드에 한도를 정하세요",
    "One account, a card for everyone who spends from it, and the rules you choose.":
      "하나의 계좌, 그 계좌에서 쓰는 모든 사람을 위한 카드, 그리고 직접 정한 규칙.",
    "Try it now": "지금 사용해 보기",
    "It works on Stellar testnet today, with free test money.":
      "지금 Stellar 테스트넷에서 무료 테스트 자금으로 사용할 수 있습니다.",
    "Open the app": "앱 열기",
    "Eldia, 2026": "Eldia, 2026",
    "Testnet only. Every token here is a test token.":
      "테스트넷 전용입니다. 여기의 모든 토큰은 테스트 토큰입니다.",
    "What do I need to get started?": "시작하려면 무엇이 필요한가요?",
    "A browser, or the Stellar wallet you already use. You open an account, add test money from inside the app, and issue your first card in a couple of minutes.":
      "브라우저나 이미 쓰고 있는 Stellar 지갑이면 됩니다. 계좌를 열고, 앱 안에서 테스트 자금을 넣고, 몇 분 안에 첫 카드를 발급할 수 있습니다.",
    "Is this real money?": "실제 돈인가요?",
    "Not yet. Eldia runs on Stellar testnet, where every token is a test token and free. The rules are checked exactly the way they would be with real USDC.":
      "아직은 아닙니다. Eldia는 Stellar 테스트넷에서 운영되며, 모든 토큰은 무료 테스트 토큰입니다. 규칙은 실제 USDC일 때와 똑같이 확인됩니다.",
    "Can I use the Stellar wallet I already have?": "이미 가진 Stellar 지갑을 쓸 수 있나요?",
    "Yes. Freighter, xBull, Lobstr, Hana, Rabet and Albedo can open and own the account. Your wallet signs each payment, and the same wallet opens the same account in any browser.":
      "네. Freighter, xBull, Lobstr, Hana, Rabet, Albedo로 계좌를 열고 소유할 수 있습니다. 결제마다 지갑이 서명하며, 같은 지갑이면 어느 브라우저에서든 같은 계좌가 열립니다.",
    "Does the person I give a card to need an account?": "카드를 받는 사람도 계좌가 필요한가요?",
    "No. They open the card from a link or a QR code on their own phone and pay. Nothing to install, nothing to sign up for.":
      "아니요. 자신의 휴대폰에서 링크나 QR 코드로 카드를 열고 결제하면 됩니다. 설치할 것도, 가입할 것도 없습니다.",
    "Who decides what a card can pay for?": "카드로 무엇을 결제할지는 누가 정하나요?",
    "You do. Pick a limit, how often it resets, the shops or kinds of shop, an end date, and an amount above which you approve each payment.":
      "직접 정합니다. 한도, 한도가 다시 채워지는 주기, 매장이나 업종, 종료일, 그리고 결제마다 승인이 필요한 금액을 고르세요.",
    "What happens when a card tries to break its rules?":
      "카드가 규칙을 어기려 하면 어떻게 되나요?",
    "The payment is refused before any money moves, and the card is told why. Not by our app: the network checks every payment against the card's rules.":
      "돈이 움직이기 전에 결제가 거절되고, 카드에 그 이유가 표시됩니다. 저희 앱이 아니라 네트워크가 모든 결제를 카드의 규칙과 대조해 확인합니다.",
    "What if a card is lost?": "카드를 잃어버리면요?",
    "Freeze it or remove it from your account, from any device, and it stops working at once. The rest of your money is never reachable from a card.":
      "어느 기기에서든 계좌에서 카드를 동결하거나 삭제하면 바로 사용이 중지됩니다. 카드로는 나머지 자금에 절대 접근할 수 없습니다.",
    "What if I lose my phone?": "휴대폰을 잃어버리면요?",
    "Name a few people you trust beforehand. If you lose your phone, enough of them agree, a wait begins that you can stop, and then your new phone owns the account.":
      "미리 믿을 수 있는 사람 몇 명을 지정해 두세요. 휴대폰을 잃어버리면 그중 충분한 수가 동의하고, 직접 중단할 수 있는 대기 기간이 지난 뒤 새 휴대폰이 계좌를 소유하게 됩니다.",
    "Money with a say in it": "쓰임새를 정할 수 있는 돈",
    "One account, a card for everyone who spends from it":
      "하나의 계좌, 쓰는 사람마다 한 장의 카드",
    "Stellar wallets that can own your account": "계좌를 소유할 수 있는 Stellar 지갑",
    "Cards ready to issue: family, AI agent and staff":
      "바로 발급할 수 있는 카드: 가족, AI 에이전트, 직원",
    "Seconds for a payment to settle, wherever the card is":
      "카드가 어디에 있든 결제가 완료되기까지 걸리는 초",
    "Fees the person holding a card pays to use it": "카드를 가진 사람이 내는 이용 수수료",
    "The short version": "간단히 말하면",
    "Three numbers worth knowing before you sign up": "가입 전에 알아 두면 좋은 세 가지 숫자",
    "5 sec": "5초",
    "From pay to paid. A card payment settles in about five seconds":
      "결제부터 완료까지. 카드 결제는 약 5초 만에 완료됩니다",
    "1 link": "링크 1개",
    "Is all it takes to hand a card over. They open it, no sign-up":
      "카드를 건네는 데 필요한 전부입니다. 열기만 하면 되고, 가입은 필요 없습니다",
    "Payments a card can make outside the rules you set for it":
      "정한 규칙을 벗어나 카드가 할 수 있는 결제",
    "One account, many cards": "하나의 계좌, 여러 장의 카드",
    "A card for each person, or agent, who spends from it. Each with its own rules.":
      "계좌에서 쓰는 사람이나 에이전트마다 카드 한 장. 각각 고유한 규칙이 있습니다.",
    Family: "가족",
    "A card for family abroad": "해외 가족을 위한 카드",
    "Send it as a link. It pays the shops you chose, up to the limit you set, and nothing else.":
      "링크로 보내세요. 고른 매장에서, 정한 한도까지만 결제하고 그 외에는 결제하지 않습니다.",
    Mum: "엄마",
    "Only at Apotek Sehat": "Apotek Sehat에서만",
    "Electronics shop": "전자제품 매장",
    "AI agent": "AI 에이전트",
    "A card for your agent": "에이전트를 위한 카드",
    "It pays the APIs you allow, one request at a time, and stops when the day's budget is used.":
      "허용한 API에 요청마다 결제하고, 하루 예산을 다 쓰면 멈춥니다.",
    "Not on the card": "카드에 없음",
    "Budget used": "예산 소진",
    Staff: "직원",
    "Larger payments wait for you": "큰 결제는 승인을 기다립니다",
    "Under the amount you set, the card pays. Over it, the payment waits for your approval.":
      "정한 금액 이하는 카드로 결제되고, 넘으면 승인을 기다립니다.",
    "Staff card asks": "직원 카드 요청",
    "to a supplier": "공급업체에",
    Approve: "승인",
    Decline: "거절",
    Pockets: "포켓",
    "A card with its own balance": "전용 잔액이 있는 카드",
    "Move an amount into a pocket. The card in it spends that, whatever its limit says.":
      "포켓에 금액을 옮기세요. 그 안의 카드는 한도와 관계없이 그 금액만 씁니다.",
    "Trip pocket": "여행 포켓",
    "30.00 of 50.00": "30.00 / 50.00",
    "The main account is not touched": "주 계좌는 그대로입니다",
    Subscriptions: "구독",
    "Charged once a period": "기간마다 한 번 청구",
    "A service can take its price once each period. A second charge in the same period is refused.":
      "서비스는 기간마다 한 번 요금을 청구할 수 있습니다. 같은 기간의 두 번째 청구는 거절됩니다.",
    "1 Dec": "12월 1일",
    "1 Dec, again": "12월 1일, 다시",
    "1 Jan": "1월 1일",
    "Apotek Sehat": "Apotek Sehat",
    "Limit 10.00": "한도 10.00",
    Spent: "사용",
    "Open the app: {label}": "앱 열기: {label}",
    "Cards abroad": "해외 카드",
    "Mum's card, in Jakarta": "자카르타에 있는 엄마의 카드",
    Alerts: "알림",
    "This week on Mum's card": "이번 주 엄마의 카드",
    "Mum's card": "엄마의 카드",
    "4.00 USDC to Apotek Sehat. 6.00 left this week.":
      "Apotek Sehat에 4.00 USDC. 이번 주 6.00 남음.",
    "2m ago": "2분 전",
    "Refused at an electronics shop. Not a shop this card may pay.":
      "전자제품 매장에서 거절됨. 이 카드로 결제할 수 없는 매장입니다.",
    "Staff card": "직원 카드",
    "8m ago": "8분 전",
    "120.00 USDC to a supplier needs your approval.":
      "공급업체에 보내는 120.00 USDC는 승인이 필요합니다.",
    "Agent card": "에이전트 카드",
    "12m ago": "12분 전",
    "0.50 USDC to Data API, paid per request.": "Data API에 0.50 USDC, 요청마다 결제.",
    "Trip card": "여행 카드",
    "1h ago": "1시간 전",
    "Its limit is now 50.00 USDC a day.": "한도가 이제 하루 50.00 USDC입니다.",
    "Old card": "이전 카드",
    "3h ago": "3시간 전",
    "Frozen by you. It cannot pay until you unfreeze it.":
      "내가 동결함. 동결을 해제할 때까지 결제할 수 없습니다.",
    "Send a card to family in another country.": "다른 나라에 있는 가족에게 카드를 보내세요.",
    "It pays their shops there, from your account here.":
      "여기 내 계좌에서, 그곳의 매장에 결제합니다.",
    "Every payment, as it happens.": "모든 결제를 실시간으로.",
    "And every refusal, with the rule that stopped it.": "모든 거절도, 막은 규칙과 함께.",
    "A limit that resets every week.": "매주 다시 채워지는 한도.",
    "4.00 spent, 6.00 left, and the shop it refused cost nothing.":
      "4.00 사용, 6.00 남음. 거절된 매장에서는 한 푼도 나가지 않았습니다.",
    "A card with its own balance.": "전용 잔액이 있는 카드.",
    "Put an amount on it. It spends that and nothing more.": "금액을 넣어 두면 그만큼만 씁니다.",
    Recovery: "복구",
    "Lose your phone, keep the account.": "휴대폰은 잃어도 계좌는 지킵니다.",
    "Trusted contacts agree, you wait, and a new key takes over.":
      "신뢰할 수 있는 연락처가 동의하고, 대기 기간이 지나면 새 키가 이어받습니다.",
    Steps: "단계",
    "Step {n}: {title}": "{n}단계: {title}",
    "A passkey on this device, or the Stellar wallet you already have. The same key always finds the same account":
      "이 기기의 패스키, 또는 이미 가진 Stellar 지갑. 같은 키는 언제나 같은 계좌를 찾습니다",
    "Add money": "돈 넣기",
    "Test XLM from the faucet, test USDC from Circle, then move it in. On testnet none of it is real money":
      "faucet에서 테스트 XLM을, Circle에서 테스트 USDC를 받아 옮기세요. 테스트넷에서는 모두 실제 돈이 아닙니다",
    "Set the rules": "규칙 정하기",
    "A limit that resets, the shops the card may pay, and an amount above which a payment waits for you":
      "다시 채워지는 한도, 카드로 결제할 수 있는 매장, 그리고 승인을 기다리게 할 금액",
    "Send the card": "카드 보내기",
    "It travels as a link and opens on a phone or a laptop. Whoever holds it spends within its rules, and you can freeze it at any time":
      "링크로 전달되며 휴대폰이나 노트북에서 열립니다. 가진 사람은 규칙 안에서 쓰고, 언제든 동결할 수 있습니다",
    "Every payment is checked": "모든 결제를 확인합니다",
    "The network checks each payment against the card's rules. One that breaks them is refused before any money moves":
      "네트워크가 모든 결제를 카드의 규칙과 대조해 확인합니다. 규칙을 어기면 돈이 움직이기 전에 거절됩니다",
    "5 steps": "5단계",
    "from opening an account to the first payment": "계좌 개설부터 첫 결제까지",
    Passkey: "패스키",
    Wallet: "지갑",
    Account: "계좌",
    "Test XLM": "테스트 XLM",
    "Test USDC": "테스트 USDC",
    "Move in": "옮기기",
    Approval: "승인",
    Shops: "매장",
    Limit: "한도",
    "As a link": "링크로",
    "On a laptop": "노트북에서",
    "On a phone": "휴대폰에서",
    "On chain": "온체인",
    Mon: "월",
    Tue: "화",
    Wed: "수",
    Thu: "목",
    Fri: "금",
    Sat: "토",
    Sun: "일",
    now: "방금",
    GitHub: "GitHub",
    Product: "제품",
    Company: "회사",
    "Ana agreed": "아나 동의함",
    "Budi agreed": "부디 동의함",
    "Waiting for one more": "한 명 더 기다리는 중",
  },
  fr: {
    Docs: "Documentation",
    "Cards With Rules": "Des cartes avec des règles",
    "The Network Keeps": "que le réseau fait respecter",
    "Give your family, your staff or your AI agent a card that only pays where you allow, up to the limit you set. When a card breaks its rules, the payment is refused before any money moves.":
      "Donnez à votre famille, à votre équipe ou à votre agent IA une carte qui ne paie que là où vous l'autorisez, jusqu'à la limite que vous fixez. Si une carte enfreint ses règles, le paiement est refusé avant que l'argent ne bouge.",
    "It Pays Here": "Elle paie ici",
    "Choose where a card can pay and how much. The pharmacy goes through. The electronics shop is turned away, and the money never leaves your account.":
      "Choisissez où une carte peut payer, et combien. La pharmacie passe. Le magasin d'électronique est refusé, et l'argent ne quitte jamais votre compte.",
    "Not There": "pas là-bas",
    "You:": "Vous :",
    "Send money.": "Envoyez de l'argent.",
    "Or pay a QR abroad.": "Ou payez un QR à l'étranger.",
    "A transfer is gone the moment it lands. A card is not: you set the limit, the shops and the end date. And when a shop abroad only shows a QR code, scan it: Gaian pays them in their money, from your USDC.":
      "Un virement est parti dès qu'il arrive. Une carte, non : vous fixez la limite, les commerces et la date de fin. Et quand un commerce à l'étranger n'affiche qu'un QR code, scannez-le : Gaian le paie dans sa monnaie, avec vos USDC.",
    "A hand holding a phone that pays a shop's QR code with Eldia":
      "Une main tient un téléphone qui paie le QR code d'un commerce avec Eldia",
    "Show the next step": "Afficher l'étape suivante",
    "The rules go with the card": "Les règles suivent la carte",
    "Send it abroad.": "Envoyez à l'étranger.",
    "Keep the limits.": "Gardez les limites.",
    "A globe with payments travelling between cities":
      "Un globe où les paiements voyagent entre les villes",
    "Scroll to look around": "Faites défiler pour explorer",
    "Previous place": "Lieu précédent",
    "Next place": "Lieu suivant",
    Indonesia: "Indonésie",
    "South Korea": "Corée du Sud",
    Japan: "Japon",
    Singapore: "Singapour",
    "United Arab Emirates": "Émirats arabes unis",
    India: "Inde",
    "United Kingdom": "Royaume-Uni",
    "United States": "États-Unis",
    Jakarta: "Jakarta",
    Seoul: "Séoul",
    Tokyo: "Tokyo",
    Dubai: "Dubaï",
    Mumbai: "Mumbai",
    London: "Londres",
    "New York": "New York",
    "Mum's card pays the pharmacy, up to 10.00 a week, and nothing else.":
      "La carte de maman paie la pharmacie, jusqu'à 10.00 par semaine, et rien d'autre.",
    "Where the account lives. Every card it hands out is set from here.":
      "C'est ici que vit le compte. Chaque carte qu'il distribue se règle d'ici.",
    "A student's card covers rent and the train, with a limit that resets each month.":
      "La carte d'un étudiant paie le loyer et le train, avec une limite qui repart chaque mois.",
    "Staff pay suppliers on the card. Anything larger waits for your yes.":
      "Le personnel paie les fournisseurs avec la carte. Au-delà, il attend votre accord.",
    "Work abroad, send a card home, and keep the limits from here.":
      "Travaillez à l'étranger, envoyez une carte à la maison et gardez les limites d'ici.",
    "Family spends at the shops you pick. Freeze it whenever you need to.":
      "La famille dépense dans les magasins que vous choisissez. Gelez-la quand il le faut.",
    "A trip card that stops working on the day you fly home.":
      "Une carte de voyage qui s'arrête le jour de votre retour.",
    "An AI agent pays per request and stops at its budget.":
      "Un agent IA paie à la requête et s'arrête à son budget.",
    "Built to be checked": "Conçu pour être vérifié",
    "What a card can do": "Ce que peut faire une carte",
    "Also in the account": "Aussi dans le compte",
    "More than cards": "Bien plus que des cartes",
    "The same account changes money, pays for an agent, gets you paid and gets you back in. All of it works today, with test money.":
      "Le même compte change votre argent, paie pour un agent, vous fait encaisser et vous rend l'accès. Tout fonctionne dès aujourd'hui, avec de l'argent de test.",
    "On testnet, today": "Sur le testnet, dès aujourd'hui",
    "Try it in three steps": "Essayez en trois étapes",
    "Get Eldia Card": "Obtenir la carte Eldia",
    "Have a Stellar wallet? Connect it on the first screen.":
      "Vous avez un portefeuille Stellar ? Connectez-le dès le premier écran.",
    Language: "Langue",
    "Close menu": "Fermer le menu",
    "Toggle menu": "Afficher le menu",
    "Why Eldia": "Pourquoi Eldia",
    "How it works": "Comment ça marche",
    "pay the pharmacy 4 dollars": "paie 4 dollars à la pharmacie",
    "done. 4 USDC to Apotek Sehat, 6 left this week.":
      "c'est fait. 4 USDC à Apotek Sehat, il reste 6 cette semaine.",
    "and the electronics shop?": "et le magasin d'électronique ?",
    "this card cannot pay there.": "cette carte ne peut pas payer là-bas.",
    "what if I need more?": "et si j'ai besoin de plus ?",
    "ask the owner. they approve it from their phone.":
      "demande au titulaire du compte. il approuve depuis son téléphone.",
    "Verified once": "Vérifié une seule fois",
    "One identity check for you, none for the people you give cards to":
      "Une vérification d'identité pour vous, aucune pour ceux à qui vous donnez une carte",
    "A limit that resets": "Une limite qui se renouvelle",
    "Per day, week or month, with a cap on any single payment":
      "Par jour, par semaine ou par mois, avec un plafond par paiement",
    "Only where you allow": "Seulement là où vous l'autorisez",
    "Pick the shops, or the kinds of shop, a card can pay":
      "Choisissez les commerces, ou les types de commerce, où une carte peut payer",
    "Your approval above a line": "Votre accord au-delà d'un montant",
    "Larger payments wait until you say yes":
      "Les paiements plus importants attendent votre accord",
    "Your own Stellar wallet": "Votre propre portefeuille Stellar",
    "Open the account with Freighter, xBull, Lobstr or another Stellar wallet. It signs every payment, and we never hold its key":
      "Ouvrez le compte avec Freighter, xBull, Lobstr ou un autre portefeuille Stellar. Il signe chaque paiement, et nous ne détenons jamais sa clé",
    "Change between USDC, XLM and EURC inside the account. If the price moves before it goes through, nothing changes hands":
      "Échangez entre USDC, XLM et EURC dans le compte. Si le cours change avant l'exécution, rien n'est échangé",
    "Agents that pay per use": "Des agents qui paient à l'usage",
    "An AI agent's card pays for the services it uses, one request at a time, only the ones you name, until its budget runs out":
      "La carte d'un agent IA paie les services qu'il utilise, une requête à la fois, uniquement ceux que vous nommez, jusqu'à épuisement de son budget",
    "Cards with their own money": "Des cartes avec leur propre argent",
    "Put an amount on a card. It spends that and nothing more, whatever its limit says":
      "Mettez un montant sur une carte. Elle dépense ce montant et rien de plus, quelle que soit sa limite",
    "Trusted contacts": "Contacts de confiance",
    "Lose your phone and the people you chose can hand the account back to you, after a wait you can stop":
      "Si vous perdez votre téléphone, les personnes que vous avez choisies peuvent vous rendre le compte, après un délai que vous pouvez interrompre",
    "Other chains": "Autres chaînes",
    "Move USDC to and from Ethereum, Base and Arc, through Circle":
      "Transférez des USDC vers et depuis Ethereum, Base et Arc, via Circle",
    "Get paid": "Encaisser",
    "Turn an amount and a note into a code anyone can pay, from a card or an account":
      "Transformez un montant et une note en un code que tout le monde peut payer, avec une carte ou un compte",
    "Cash out": "Retirer",
    "Send USDC to a bank account through a Stellar anchor. Your bank details never reach us":
      "Envoyez des USDC vers un compte bancaire via un anchor Stellar. Vos coordonnées bancaires ne nous parviennent jamais",
    "Open an account": "Ouvrir un compte",
    "In your browser with a passkey, or with the Stellar wallet you already have. It takes about a minute.":
      "Dans votre navigateur avec une clé d'accès, ou avec le portefeuille Stellar que vous avez déjà. Cela prend environ une minute.",
    "Add test money": "Ajouter de l'argent de test",
    "Everything runs on Stellar testnet, so the money is free. Add money sends you test USDC in one tap, and fills your own wallet too if you came with one.":
      "Tout fonctionne sur le testnet Stellar, l'argent est donc gratuit. Ajouter de l'argent vous envoie des USDC de test en un geste, et alimente aussi votre portefeuille si vous en avez un.",
    "Issue a card": "Émettre une carte",
    "Pick family, AI agent or staff, set the limit and the shops, and send the link. Then try to make it break its rules.":
      "Choisissez famille, agent IA ou équipe, fixez la limite et les commerces, puis envoyez le lien. Essayez ensuite de lui faire enfreindre ses règles.",
    "Every agent, on one map": "Tous les agents, sur une seule carte",
    "See where each agent's money comes from, what it paid, what it was refused, and which APIs it may call. Freeze one and its lines stop.":
      "Voyez d'où vient l'argent de chaque agent, ce qu'il a payé, ce qui lui a été refusé et quelles API il peut appeler. Gelez-en un et ses lignes s'arrêtent.",
    "Your account": "Votre compte",
    Active: "Active",
    Paid: "Payé",
    Refused: "Refusé",
    "May call {first} and {second}.": "Peut appeler {first} et {second}.",
    "May call {api}.": "Peut appeler {api}.",
    "Price watcher": "Veille des prix",
    "2.00 a day": "2.00 par jour",
    "0.00 left": "0.00 restant",
    "Data API, 0.50": "Data API, 0.50",
    "Ledger API, not on the card": "Ledger API, hors carte",
    "Data API, budget used": "Data API, budget épuisé",
    "Research agent": "Agent de recherche",
    "5.00 a day": "5.00 par jour",
    "3.90 left": "3.90 restant",
    "Account API, 1.00": "Account API, 1.00",
    "Ledger API, 0.10": "Ledger API, 0.10",
    "Data API": "Data API",
    "Ledger API": "Ledger API",
    "Account API": "Account API",
    "For AI agents": "Pour les agents IA",
    "Give your agent a budget, not your card": "Donnez à votre agent un budget, pas votre carte",
    "More APIs now ask to be paid per request. An agent card answers that ask by itself, within the rules you set, and the network refuses anything outside them.":
      "De plus en plus d'API demandent à être payées à la requête. Une carte d'agent répond seule à cette demande, dans les règles que vous fixez, et le réseau refuse tout ce qui en sort.",
    "Data API only, 2.00 a day": "Data API uniquement, 2.00 par jour",
    "of 2.00 spent today": "sur 2.00 dépensés aujourd'hui",
    "Asks the {api}": "Interroge {api}",
    "Payment required": "Paiement requis",
    "Paid over x402, from the agent's own card": "Payé via x402, depuis la carte de l'agent",
    "Run it again": "Relancer",
    "XLM is 0.387 USDC": "XLM vaut 0.387 USDC",
    "XLM is 0.388 USDC": "XLM vaut 0.388 USDC",
    "Not an API this card may pay": "Cette carte ne peut pas payer cette API",
    "XLM is 0.386 USDC": "XLM vaut 0.386 USDC",
    "Today's budget is used": "Le budget du jour est épuisé",
    "A budget, not your card": "Un budget, pas votre carte",
    "Give the agent a daily amount. When it is spent, the next request is turned away.":
      "Donnez à l'agent un montant par jour. Une fois dépensé, la requête suivante est refusée.",
    "Only the APIs you name": "Seulement les API que vous nommez",
    "An API that is not on the card is refused before any money moves.":
      "Une API qui ne figure pas sur la carte est refusée avant que l'argent ne bouge.",
    "Paid per request": "Payé à la requête",
    "Works with x402's own code": "Fonctionne avec le code officiel de x402",
    "Each payment can be settled by Eldia or by the x402 Foundation's own facilitator. Either way the network checks the card's rules.":
      "Chaque paiement peut être réglé par Eldia ou par le facilitator officiel de la x402 Foundation. Dans les deux cas, le réseau vérifie les règles de la carte.",
    "Run an agent from the map and watch each step: the 402, the card's signature, the payment.":
      "Lancez un agent depuis la carte et suivez chaque étape : le 402, la signature de la carte, le paiement.",
    "No subscription and no stored card details. The agent pays for each answer as it asks.":
      "Pas d'abonnement, aucune donnée de carte enregistrée. L'agent paie chaque réponse au moment où il la demande.",
    "Send it.": "Envoyez l'argent.",
    "Set the rules.": "Fixez les règles.",
    "Open an account and give your first card a limit":
      "Ouvrez un compte et donnez une limite à votre première carte",
    "One account, a card for everyone who spends from it, and the rules you choose.":
      "Un compte, une carte pour chaque personne qui en dépense, et les règles que vous choisissez.",
    "Try it now": "Essayer maintenant",
    "It works on Stellar testnet today, with free test money.":
      "Ça fonctionne dès aujourd'hui sur le testnet Stellar, avec de l'argent de test gratuit.",
    "Open the app": "Ouvrir l'application",
    "Eldia, 2026": "Eldia, 2026",
    "Testnet only. Every token here is a test token.":
      "Testnet uniquement. Chaque jeton ici est un jeton de test.",
    "What do I need to get started?": "De quoi ai-je besoin pour commencer ?",
    "A browser, or the Stellar wallet you already use. You open an account, add test money from inside the app, and issue your first card in a couple of minutes.":
      "D'un navigateur, ou du portefeuille Stellar que vous utilisez déjà. Vous ouvrez un compte, ajoutez de l'argent de test depuis l'application et émettez votre première carte en quelques minutes.",
    "Is this real money?": "Est-ce de l'argent réel ?",
    "Not yet. Eldia runs on Stellar testnet, where every token is a test token and free. The rules are checked exactly the way they would be with real USDC.":
      "Pas encore. Eldia fonctionne sur le testnet Stellar, où chaque jeton est un jeton de test, gratuit. Les règles sont vérifiées exactement comme elles le seraient avec de vrais USDC.",
    "Can I use the Stellar wallet I already have?":
      "Puis-je utiliser le portefeuille Stellar que j'ai déjà ?",
    "Yes. Freighter, xBull, Lobstr, Hana, Rabet and Albedo can open and own the account. Your wallet signs each payment, and the same wallet opens the same account in any browser.":
      "Oui. Freighter, xBull, Lobstr, Hana, Rabet et Albedo peuvent ouvrir et détenir le compte. Votre portefeuille signe chaque paiement, et le même portefeuille ouvre le même compte dans n'importe quel navigateur.",
    "Does the person I give a card to need an account?":
      "La personne à qui je donne une carte doit-elle avoir un compte ?",
    "No. They open the card from a link or a QR code on their own phone and pay. Nothing to install, nothing to sign up for.":
      "Non. Elle ouvre la carte depuis un lien ou un QR code sur son propre téléphone, et elle paie. Rien à installer, aucune inscription.",
    "Who decides what a card can pay for?": "Qui décide de ce qu'une carte peut payer ?",
    "You do. Pick a limit, how often it resets, the shops or kinds of shop, an end date, and an amount above which you approve each payment.":
      "Vous. Choisissez une limite, sa fréquence de renouvellement, les commerces ou types de commerce, une date de fin, et un montant au-delà duquel vous approuvez chaque paiement.",
    "What happens when a card tries to break its rules?":
      "Que se passe-t-il quand une carte tente d'enfreindre ses règles ?",
    "The payment is refused before any money moves, and the card is told why. Not by our app: the network checks every payment against the card's rules.":
      "Le paiement est refusé avant que l'argent ne bouge, et la carte en connaît la raison. Ce n'est pas notre application qui décide : le réseau vérifie chaque paiement au regard des règles de la carte.",
    "What if a card is lost?": "Et si une carte est perdue ?",
    "Freeze it or remove it from your account, from any device, and it stops working at once. The rest of your money is never reachable from a card.":
      "Gelez-la ou retirez-la de votre compte, depuis n'importe quel appareil, et elle cesse aussitôt de fonctionner. Le reste de votre argent n'est jamais accessible depuis une carte.",
    "What if I lose my phone?": "Et si je perds mon téléphone ?",
    "Name a few people you trust beforehand. If you lose your phone, enough of them agree, a wait begins that you can stop, and then your new phone owns the account.":
      "Désignez à l'avance quelques personnes de confiance. Si vous perdez votre téléphone et que suffisamment d'entre elles sont d'accord, un délai commence, que vous pouvez interrompre, puis votre nouveau téléphone devient titulaire du compte.",
    "Money with a say in it": "De l'argent sur lequel vous gardez la main",
    "One account, a card for everyone who spends from it":
      "Un compte, une carte pour chaque personne qui en dépense",
    "Stellar wallets that can own your account":
      "Portefeuilles Stellar qui peuvent détenir votre compte",
    "Cards ready to issue: family, AI agent and staff":
      "Cartes prêtes à émettre : famille, agent IA et équipe",
    "Seconds for a payment to settle, wherever the card is":
      "Secondes pour qu'un paiement soit réglé, où que soit la carte",
    "Fees the person holding a card pays to use it":
      "Frais payés par la personne qui utilise une carte",
    "The short version": "En bref",
    "Three numbers worth knowing before you sign up":
      "Trois chiffres à connaître avant de vous inscrire",
    "5 sec": "5 s",
    "From pay to paid. A card payment settles in about five seconds":
      "Du paiement au règlement. Un paiement par carte est réglé en cinq secondes environ",
    "1 link": "1 lien",
    "Is all it takes to hand a card over. They open it, no sign-up":
      "Suffit pour remettre une carte. On l'ouvre, sans inscription",
    "Payments a card can make outside the rules you set for it":
      "Paiements qu'une carte peut faire en dehors des règles que vous lui fixez",
    "One account, many cards": "Un compte, plusieurs cartes",
    "A card for each person, or agent, who spends from it. Each with its own rules.":
      "Une carte pour chaque personne, ou agent, qui en dépense. Chacune avec ses propres règles.",
    Family: "Famille",
    "A card for family abroad": "Une carte pour la famille à l'étranger",
    "Send it as a link. It pays the shops you chose, up to the limit you set, and nothing else.":
      "Envoyez-la sous forme de lien. Elle paie les commerces que vous avez choisis, jusqu'à la limite que vous fixez, et rien d'autre.",
    Mum: "Maman",
    "Only at Apotek Sehat": "Seulement chez Apotek Sehat",
    "Electronics shop": "Magasin d'électronique",
    "AI agent": "Agent IA",
    "A card for your agent": "Une carte pour votre agent",
    "It pays the APIs you allow, one request at a time, and stops when the day's budget is used.":
      "Elle paie les API que vous autorisez, une requête à la fois, et s'arrête quand le budget du jour est épuisé.",
    "Not on the card": "Hors carte",
    "Budget used": "Budget épuisé",
    Staff: "Équipe",
    "Larger payments wait for you": "Les gros paiements vous attendent",
    "Under the amount you set, the card pays. Over it, the payment waits for your approval.":
      "Sous le montant que vous fixez, la carte paie. Au-delà, le paiement attend votre accord.",
    "Staff card asks": "Demande de la carte équipe",
    "to a supplier": "à un fournisseur",
    Approve: "Approuver",
    Decline: "Refuser",
    Pockets: "Poches",
    "A card with its own balance": "Une carte avec son propre solde",
    "Move an amount into a pocket. The card in it spends that, whatever its limit says.":
      "Placez un montant dans une poche. La carte qu'elle contient dépense ce montant, quelle que soit sa limite.",
    "Trip pocket": "Poche voyage",
    "30.00 of 50.00": "30.00 sur 50.00",
    "The main account is not touched": "Le compte principal n'est pas touché",
    Subscriptions: "Abonnements",
    "Charged once a period": "Prélevé une fois par période",
    "A service can take its price once each period. A second charge in the same period is refused.":
      "Un service peut prélever son prix une fois par période. Un second prélèvement sur la même période est refusé.",
    "1 Dec": "1 déc.",
    "1 Dec, again": "1 déc., à nouveau",
    "1 Jan": "1 janv.",
    "Apotek Sehat": "Apotek Sehat",
    "Limit 10.00": "Limite 10.00",
    Spent: "Dépensé",
    "Open the app: {label}": "Ouvrir l'application : {label}",
    "Cards abroad": "Cartes à l'étranger",
    "Mum's card, in Jakarta": "La carte de Maman, à Jakarta",
    Alerts: "Alertes",
    "This week on Mum's card": "Cette semaine sur la carte de Maman",
    "Mum's card": "Carte de Maman",
    "4.00 USDC to Apotek Sehat. 6.00 left this week.":
      "4.00 USDC à Apotek Sehat. 6.00 restants cette semaine.",
    "2m ago": "il y a 2 min",
    "Refused at an electronics shop. Not a shop this card may pay.":
      "Refusé dans un magasin d'électronique. Cette carte ne peut pas payer dans ce commerce.",
    "Staff card": "Carte équipe",
    "8m ago": "il y a 8 min",
    "120.00 USDC to a supplier needs your approval.":
      "120.00 USDC à un fournisseur : votre accord est requis.",
    "Agent card": "Carte agent",
    "12m ago": "il y a 12 min",
    "0.50 USDC to Data API, paid per request.": "0.50 USDC à Data API, payé à la requête.",
    "Trip card": "Carte voyage",
    "1h ago": "il y a 1 h",
    "Its limit is now 50.00 USDC a day.": "Sa limite est désormais de 50.00 USDC par jour.",
    "Old card": "Ancienne carte",
    "3h ago": "il y a 3 h",
    "Frozen by you. It cannot pay until you unfreeze it.":
      "Gelée par vous. Elle ne peut pas payer tant que vous ne la dégelez pas.",
    "Send a card to family in another country.":
      "Envoyez une carte à votre famille dans un autre pays.",
    "It pays their shops there, from your account here.":
      "Elle paie leurs commerces là-bas, depuis votre compte ici.",
    "Every payment, as it happens.": "Chaque paiement, en temps réel.",
    "And every refusal, with the rule that stopped it.":
      "Et chaque refus, avec la règle qui l'a bloqué.",
    "A limit that resets every week.": "Une limite qui se renouvelle chaque semaine.",
    "4.00 spent, 6.00 left, and the shop it refused cost nothing.":
      "4.00 dépensés, 6.00 restants, et le commerce refusé n'a rien coûté.",
    "A card with its own balance.": "Une carte avec son propre solde.",
    "Put an amount on it. It spends that and nothing more.":
      "Mettez-y un montant. Elle dépense ce montant et rien de plus.",
    Recovery: "Récupération",
    "Lose your phone, keep the account.": "Perdez votre téléphone, gardez le compte.",
    "Trusted contacts agree, you wait, and a new key takes over.":
      "Vos contacts de confiance donnent leur accord, vous patientez, et une nouvelle clé prend le relais.",
    Steps: "Étapes",
    "Step {n}: {title}": "Étape {n} : {title}",
    "A passkey on this device, or the Stellar wallet you already have. The same key always finds the same account":
      "Une clé d'accès sur cet appareil, ou le portefeuille Stellar que vous avez déjà. La même clé retrouve toujours le même compte",
    "Add money": "Ajouter de l'argent",
    "Test XLM from the faucet, test USDC from Circle, then move it in. On testnet none of it is real money":
      "Des XLM de test depuis le faucet, des USDC de test depuis Circle, puis transférez-les. Sur le testnet, rien de tout cela n'est de l'argent réel",
    "Set the rules": "Fixer les règles",
    "A limit that resets, the shops the card may pay, and an amount above which a payment waits for you":
      "Une limite qui se renouvelle, les commerces où la carte peut payer, et un montant au-delà duquel un paiement attend votre accord",
    "Send the card": "Envoyer la carte",
    "It travels as a link and opens on a phone or a laptop. Whoever holds it spends within its rules, and you can freeze it at any time":
      "Elle voyage sous forme de lien et s'ouvre sur un téléphone ou un ordinateur portable. Qui la détient dépense dans ses règles, et vous pouvez la geler à tout moment",
    "Every payment is checked": "Chaque paiement est vérifié",
    "The network checks each payment against the card's rules. One that breaks them is refused before any money moves":
      "Le réseau vérifie chaque paiement au regard des règles de la carte. Un paiement qui les enfreint est refusé avant que l'argent ne bouge",
    "5 steps": "5 étapes",
    "from opening an account to the first payment": "de l'ouverture du compte au premier paiement",
    Passkey: "Clé d'accès",
    Wallet: "Portefeuille",
    Account: "Compte",
    "Test XLM": "XLM de test",
    "Test USDC": "USDC de test",
    "Move in": "Transférer",
    Approval: "Accord",
    Shops: "Commerces",
    Limit: "Limite",
    "As a link": "Par lien",
    "On a laptop": "Sur ordinateur",
    "On a phone": "Sur téléphone",
    "On chain": "Sur la chaîne",
    Mon: "lun.",
    Tue: "mar.",
    Wed: "mer.",
    Thu: "jeu.",
    Fri: "ven.",
    Sat: "sam.",
    Sun: "dim.",
    now: "maintenant",
    GitHub: "GitHub",
    Product: "Produit",
    Company: "Entreprise",
    "Ana agreed": "Ana a accepté",
    "Budi agreed": "Budi a accepté",
    "Waiting for one more": "Plus qu'un accord attendu",
  },
};
