// smoke パート2454（裏がブレイヴになる《転醒》の仕組み（docs/design/TENSEI_LATTER.md §2）＋ 創界石3枚6面 BS54-061/063/064）
import { act, assert, createGame, effectiveBp, getCard, handleAction, placeBurst, putOnField, resolveAction, runTurnStart, takeLifeAndResolve } from "./helpers"
import type { GameState } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData, CardInstance } from "../../server/src/type"
import { flipCard, previewFlip } from "../../server/src/logic/flip"
import { addCount, countOf } from "../../server/src/logic/count"
import { attachBrave } from "../../server/src/logic/brave"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜）
const DRAGNO_LOW = "BS01-004" // ドラグノ偵察兵（赤・コスト2・竜人）
const DRAGNO_A = "BS54-006" // ドラグノ総軍団長（赤・コスト5・起幻/竜人）
const DRAGNO_B = "BS54-008" // ドラグノ攻城兵（赤・コスト6・起幻/竜人）
const JUMA_LOW = "BS01-054" // ショックイーター（緑・コスト2・樹魔）
const JUMA_A = "BS54-023" // 西の大樹ワーズワース（緑・コスト3・起幻/樹魔）
const JUMA_B = "BS54-029" // 大樹獣カルマ・カラマ（緑・コスト7・樹魔）
const KOKI_A = "BS54-036" // ワルキューレ・スリマ（白・コスト5・起幻/氷姫）
const ZEK = "SD06-016" // 絶甲氷盾（白フラッシュ：このアタックステップを終了する）

// 仕組み検証用の一時カード（テスト終了時に必ず削除する）
const T_COND_HOST = "TEST-P2454-CONDHOST" // 自分のカウント1につきコスト+2（カウント0→コスト2、カウント1→コスト4）
const T_NORM_F = "TEST-P2454-NORMF" // 表：通常スピリット（コア残存→裏の通常ブレイヴへ転醒）
const T_NORM_B = "TEST-P2454-NORMB" // 裏：通常ブレイヴ（合体条件コスト4以上・最低Lv1コア1・召喚時1ドロー・転醒時1ドロー）
const T_WATCH_SUMMON = "TEST-P2454-WATCHSUM" // 自分のスピリット/ブレイヴ召喚監視
const T_DESTROY_DRAW = "TEST-P2454-DESTDRAW" // 破壊時1ドロー持ち相手スピリット（BP8000）
const T_BIG_SPIRIT = "TEST-P2454-BIGSP" // BP13000 相手スピリット
const T_LOW_KOKI = "TEST-P2454-LOWKOKI" // コスト2・氷姫スピリット（解封条件外）
const T_BURST = "TEST-P2454-BURST" // 相手のアタック後バースト（1ドロー）
const T_FLIP_RYUJIN_F = "TEST-P2454-FLIPRF" // 表：コスト3・竜人スピリット（転醒で解封が動く確認）
const T_FLIP_RYUJIN_B = "TEST-P2454-FLIPRB" // 裏：コスト5・竜人スピリット

const tempCards: CardData[] = [
    {
        cardId: T_COND_HOST,
        name: "テストカウント条件ホスト",
        type: "spirit",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "自分のカウント1につき、このスピリットのコストを+2する。",
        effects: [
            {
                id: `${T_COND_HOST}-e1`,
                kind: "costDelta",
                levels: [1],
                target: "self",
                amount: 2,
                amountCounter: "ownCount",
            },
        ],
    },
    {
        cardId: T_NORM_F,
        name: "テスト表スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "テスト用表",
        face: "front",
        backFace: T_NORM_B,
        rebirth: [{ name: "転醒", levels: [1], countMax: 5, when: [{ on: "ownCoresReached", count: 3 }], cores: { type: "none" }, pay: null }],
        effects: [],
    },
    {
        cardId: T_NORM_B,
        name: "テスト裏通常ブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["星魂"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 4000 }],
        braveCondition: { minCost: 4 },
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "テスト用裏ブレイヴ（召喚時1ドロー・転醒時1ドロー）",
        face: "back",
        frontFace: T_NORM_F,
        countOnFlip: 1,
        effects: [
            {
                id: `${T_NORM_B}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
            {
                id: `${T_NORM_B}-e2`,
                kind: "triggered",
                trigger: "onFlip",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_WATCH_SUMMON,
        name: "テスト召喚監視ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "自分のスピリット/ブレイヴが召喚されたとき1ドロー",
        effects: [
            {
                id: `${T_WATCH_SUMMON}-e1`,
                kind: "fieldEvent",
                event: "ownSpiritSummoned",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
            {
                id: `${T_WATCH_SUMMON}-e2`,
                kind: "fieldEvent",
                event: "anyBraveSummoned",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_DESTROY_DRAW,
        name: "テスト破壊時ドロー",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1『このスピリットの破壊時』1ドロー",
        effects: [
            {
                id: `${T_DESTROY_DRAW}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_BIG_SPIRIT,
        name: "テスト大型スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 7,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 13000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_LOW_KOKI,
        name: "テスト小型氷姫",
        type: "spirit",
        colors: ["white"],
        cost: 2,
        reduction: [],
        family: ["氷姫"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BURST,
        name: "テストアタック後バースト",
        type: "magic",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "【バースト：相手スピリットのアタック後】1ドロー",
        effects: [
            {
                id: `${T_BURST}-e1`,
                kind: "burst",
                event: "anySpiritAttacked",
                subjectSide: "opponent",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_FLIP_RYUJIN_F,
        name: "テスト転醒竜人表",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["竜人"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        face: "front",
        backFace: T_FLIP_RYUJIN_B,
        rebirth: [{ name: "転醒", levels: [1], countMax: 5, when: [{ on: "ownCoresReached", count: 3 }], cores: { type: "none" }, pay: null }],
        effects: [],
    },
    {
        cardId: T_FLIP_RYUJIN_B,
        name: "テスト転醒竜人裏",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["竜人"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        face: "back",
        frontFace: T_FLIP_RYUJIN_F,
        countOnFlip: 1,
        effects: [],
    },
]

for (const c of tempCards) {
    assert(!CARD_DB.has(c.cardId), `一時カードID重複なし: ${c.cardId}`)
    CARD_DB.set(c.cardId, c)
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putStone(s: GameState, pid: "p1" | "p2", cardId: string, cores: number): CardInstance {
    const inst = putOnField(s, pid, cardId, cores)
    assert(s.players[pid].field.creationStones.includes(inst), `創界石置き場に置かれる: ${cardId}`)
    return inst
}

function hasBrave(host: CardInstance, braveId: string): boolean {
    return (host.braveRefs ?? []).some((r) => r.instanceId === braveId)
}

function braveSlotOf(host: CardInstance, braveId: string): string | undefined {
    return (host.braveRefs ?? []).find((r) => r.instanceId === braveId)?.slot
}

function answerTarget(s: GameState, pid: "p1" | "p2", instanceId: string): void {
    const err = handleAction(s, pid, { type: "resolveChoice", instanceId })
    assert(err === null, `resolveChoice(instanceId=${instanceId}) 成功 err=${err}`)
}

function skipTarget(s: GameState, pid: "p1" | "p2"): void {
    const err = handleAction(s, pid, { type: "resolveChoice" })
    assert(err === null, `resolveChoice(skip) 成功 err=${err}`)
}

function answerOption(s: GameState, pid: "p1" | "p2", matcher: (opt: string) => boolean, label: string): void {
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option" && pc.pid === pid, `${label}: option待ち`)
    const opt = (pc!.options ?? []).find(matcher)
    assert(opt !== undefined, `${label}: 選択肢あり (${JSON.stringify(pc!.options)})`)
    const err = handleAction(s, pid, { type: "resolveChoice", option: opt! })
    assert(err === null, `${label}: 選択成功 err=${err}`)
}

function finishBattle(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
    if (s.battle !== null) {
        const def = s.turnPlayer === "p1" ? "p2" : "p1"
        takeLifeAndResolve(s, def)
    }
}

try {
    console.log("=== 前提: 実在カード確認 ===")
    assert(getCard("BS54-061").name === "竜人の創界石" && getCard("BS54-061_B").name === "ドラグノ魔神", "BS54-061表裏")
    assert(getCard("BS54-063").name === "樹魔の創界石" && getCard("BS54-063_B").name === "樹魔神", "BS54-063表裏")
    assert(getCard("BS54-064").name === "氷姫の創界石" && getCard("BS54-064_B").name === "氷魔神姫", "BS54-064表裏")
    assert(getCard(DRAGNO_LOW).cost === 2 && getCard(DRAGNO_LOW).family.includes("竜人"), "DRAGNO_LOW")
    assert(getCard(DRAGNO_A).cost >= 3 && getCard(DRAGNO_A).family.includes("竜人") && getCard(DRAGNO_A).name.includes("ドラグノ"), "DRAGNO_A")
    assert(getCard(JUMA_LOW).cost === 2 && getCard(JUMA_LOW).family.includes("樹魔"), "JUMA_LOW")
    assert(getCard(JUMA_A).cost >= 3 && getCard(JUMA_A).family.includes("樹魔"), "JUMA_A")
    assert(getCard(KOKI_A).cost >= 3 && getCard(KOKI_A).family.includes("氷姫"), "KOKI_A")

    console.log("=== 1. §2 Q28145: カウント+1前の状態で合体先を判定する ===")
    {
        // カウント0：T_COND_HOST はコスト2なので合体条件(コスト4以上)を満たさず、スピリット状態になる
        const s = game("q28145-c0")
        const host = putOnField(s, "p1", T_COND_HOST, 1)
        const src = putOnField(s, "p1", T_NORM_F, 1)
        refreshLevelAsOverrides(s)
        const ok = flipCard(s, "p1", src)
        assert(ok === true, "Q28145(C0): スピリット状態で残存")
        assert(s.players.p1.field.spirits.includes(src) && src.cardId === T_NORM_B, "Q28145(C0): 合体せずスピリット状態")
        assert(!hasBrave(host, src.instanceId), "Q28145(C0): カウント+1後に条件を満たしても合体していない")
        assert(countOf(s, "p1") === 1, "Q28145(C0): 裏返り後にカウント+1")
    }
    {
        // 比較：裏返し前からカウント1なら T_COND_HOST はコスト4なので合体できる
        const s = game("q28145-c1")
        addCount(s, "p1", 1)
        const host = putOnField(s, "p1", T_COND_HOST, 1)
        const src = putOnField(s, "p1", T_NORM_F, 1)
        refreshLevelAsOverrides(s)
        const ok = flipCard(s, "p1", src)
        assert(ok === true, "Q28145(C1): 合体で残存")
        assert(hasBrave(host, src.instanceId), "Q28145(C1): 既にカウント1なら合体先になる")
        assert(s.players.p1.field.combinedBraves.includes(src), "Q28145(C1): combinedBraves に移る")
    }

    console.log("=== 2. §2 Q1319 & Q1327: 召喚ではない（召喚時不発・コア移動不可）＋ 残コアの合体先移動 ===")
    {
        const s = game("q1319-1327", true)
        putOnField(s, "p1", T_WATCH_SUMMON, 0)
        const host = putOnField(s, "p1", DRAGNO_A, 1) // コスト5（合体条件コスト4以上を満たす）
        const src = putOnField(s, "p1", T_NORM_F, 2)
        s.players.p1.soulCore = { zone: "instance", instanceId: src.instanceId }
        src.soulCoreOn = true
        const reserveBefore = s.players.p1.reserve
        const handBefore = s.players.p1.hand.length
        flipCard(s, "p1", src)
        assert(s.pendingChoice?.kind === "target", "Q1319(対話): 合体先選択が提示される")
        // host を選んで合体
        answerTarget(s, "p1", host.instanceId)
        assert(s.pendingChoice === null, "Q1319(対話): 合体後のコア移動選択は出ない")
        assert(hasBrave(host, src.instanceId), "Q1319: 合体している")
        assert(host.cores === 3, `Q1327: 元のカードのコア2個が合体先へ移る (1+2=3, got=${host.cores})`)
        assert(src.cores === 0, "Q1327: 合体したブレイヴ側のコアは0")
        assert(s.players.p1.soulCore.zone === "instance" && s.players.p1.soulCore.instanceId === host.instanceId && host.soulCoreOn === true, "Q1327: ソウルコアも合体先へ移る")
        assert(s.players.p1.reserve === reserveBefore, "Q1319: リザーブからコア移動しない")
        // 召喚時効果(1ドロー)および召喚監視(1ドロー)は不発。転醒時効果(1ドロー)だけ発火して +1
        assert(s.players.p1.hand.length === handBefore + 1, `Q1319 & Q23198: 転醒時1ドローのみ発火 (got +${s.players.p1.hand.length - handBefore})`)
    }

    console.log("=== 3. §2 Q1314: 合体もスピリット状態もできないときは中断（カウント不増・表でトラッシュ） ===")
    for (const interactive of [false, true]) {
        const s = game(`q1314-${interactive}`, interactive)
        // コア0（T_NORM_B は最低Lv1コア1なのでスピリット状態不可）＆合体先なし（VANILLA はコスト1で合体条件コスト4未満）
        putOnField(s, "p1", VANILLA, 1)
        const src = putOnField(s, "p1", T_NORM_F, 0)
        const handBefore = s.players.p1.hand.length
        const ok = flipCard(s, "p1", src)
        assert(ok === false, `Q1314(interactive=${interactive}): 中断で false`)
        assert(s.pendingChoice === null, `Q1314(interactive=${interactive}): 選択待ちにならない`)
        assert(countOf(s, "p1") === 0, `Q1314(interactive=${interactive}): カウントは増えない`)
        assert(s.players.p1.hand.length === handBefore, `Q1314(interactive=${interactive}): 転醒時効果は出ない`)
        assert(s.players.p1.trashCards.includes(T_NORM_F), `Q1314(interactive=${interactive}): 表のカード番号でトラッシュへ`)
        assert(!s.players.p1.trashCards.includes(T_NORM_B), `Q1314(interactive=${interactive}): 場の外に裏面が残らない`)
        assert(!s.players.p1.field.spirits.includes(src) && !s.players.p1.field.combinedBraves.includes(src), `Q1314(interactive=${interactive}): 場に残らない`)
    }
    {
        // previewFlip も中断（willDeplete: true）を正しく予告する
        const s = game("q1314-preview")
        const src = putOnField(s, "p1", T_NORM_F, 1)
        const pv = previewFlip(s, "p1", src.instanceId, getCard(T_NORM_B), 0)
        assert(pv.willDeplete === true, "previewFlip: 合体もスピリット状態も不可なら willDeplete=true")
        const pvOk = previewFlip(s, "p1", src.instanceId, getCard(T_NORM_B), 1)
        assert(pvOk.willDeplete === false && pvOk.bp === 4000, "previewFlip: スピリット状態になれるなら willDeplete=false")
    }

    console.log("=== 4. §2 Q565 & Q23198 & 対話あり/なし/CPU: 異魔神は1体のみ合体・スピリット状態選択・転醒時両方発揮 ===")
    {
        // 対話あり：竜人2体いる状態で BS54-061 を転醒 → 1体選び左右スロット選択 → 2体目選択は出ず即転醒時破壊
        const s = game("q565-interactive-combine", true)
        const stone = putStone(s, "p1", "BS54-061", 3)
        const host1 = putOnField(s, "p1", DRAGNO_A, 1)
        const host2 = putOnField(s, "p1", DRAGNO_B, 1)
        const prey = putOnField(s, "p2", T_DESTROY_DRAW, 1)
        const oppHandBefore = s.players.p2.hand.length
        flipCard(s, "p1", stone)
        const pcQ565 = s.pendingChoice
        assert(pcQ565?.kind === "target", "Q565(対話): 合体先選択待ち")
        assert(pcQ565?.kind === "target" && pcQ565.optional === true, "Q565(対話): スピリット状態も選べるため optional=true")
        assert(pcQ565?.kind === "target" && pcQ565.candidates.includes(host1.instanceId) && pcQ565.candidates.includes(host2.instanceId), "Q565(対話): 竜人2体が候補")
        // CPU legalMoves が合体先選択を合法手として返せること
        const aiHostMoves = enumerateLegalMoves(s, "p1")
        assert(aiHostMoves.length >= 2, `CPU legalMoves: 合体先選択で合法手が返る (${aiHostMoves.length})`)
        answerTarget(s, "p1", host1.instanceId)
        assert(s.pendingChoice?.kind === "option", "Q565(対話): 異魔神の左右スロット選択")
        const aiSlotMoves = enumerateLegalMoves(s, "p1")
        assert(aiSlotMoves.length === 2, `CPU legalMoves: 左右スロット2択 (${aiSlotMoves.length})`)
        // 右スロットを選ぶ
        answerOption(s, "p1", (o) => o.includes("右"), "右スロット選択")
        assert(braveSlotOf(host1, stone.instanceId) === "right" && hasBrave(host1, stone.instanceId), "Q565: host1 に右合体")
        assert(!hasBrave(host2, stone.instanceId), "Q565: 2体目には合体していない（片側1体のみ）")
        assert(s.players.p1.field.combinedBraves.includes(stone), "Q565: combinedBraves にいる")
        assert(countOf(s, "p1") === 1, "Q565: カウント+1")
        if (s.pendingChoice?.kind === "target") {
            answerTarget(s, "p1", prey.instanceId)
        }
        assert(s.pendingChoice === null, "Q565: 転醒完了")
        assert(!s.players.p2.field.spirits.includes(prey), "Q23198(合体): 転醒時破壊が発揮")
        assert(s.players.p2.hand.length === oppHandBefore, "BS54-061_B-e1: 破壊した相手の破壊時効果(1ドロー)は発揮されない")
    }
    {
        // 対話あり：合体先がいても skip でスピリット状態を選べる＋転醒時発揮＋異魔神はアタック/ブロック不可
        const s = game("q23198-interactive-spirit", true)
        const stone = putStone(s, "p1", "BS54-061", 3)
        const host1 = putOnField(s, "p1", DRAGNO_A, 1)
        const prey = putOnField(s, "p2", T_DESTROY_DRAW, 1)
        flipCard(s, "p1", stone)
        assert(s.pendingChoice?.kind === "target", "スピリット状態選択: 候補ありで選択待ち")
        skipTarget(s, "p1") // 合体せずスピリット状態
        if (s.pendingChoice?.kind === "target") {
            answerTarget(s, "p1", prey.instanceId)
        }
        assert(s.pendingChoice === null, "スピリット状態: 完了")
        assert(s.players.p1.field.spirits.includes(stone) && stone.cardId === "BS54-061_B", "スピリット状態として spirits に置かれる")
        assert(!hasBrave(host1, stone.instanceId), "合体していない")
        assert(countOf(s, "p1") === 1, "スピリット状態でもカウント+1")
        assert(!s.players.p2.field.spirits.includes(prey), "Q23198(スピリット状態): 転醒時破壊が発揮")
        // 異魔神はスピリット状態でアタック・ブロック不可
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: stone.instanceId }) !== null, "異魔神スピリット状態はアタック不可")
        s.turnPlayer = "p2"
        const oppAtk = putOnField(s, "p2", VANILLA, 1)
        act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
        for (let i = 0; i < 4 && s.isFlashTiming; i++) act(s, s.priorityPlayer, { type: "pass" })
        assert(handleAction(s, "p1", { type: "block", instanceId: stone.instanceId }) !== null, "異魔神スピリット状態はブロック不可")
    }
    {
        // 対話なし：合体候補あり→先頭に合体／合体候補なし→スピリット状態
        const s1 = game("noninteractive-combine", false)
        const stone1 = putStone(s1, "p1", "BS54-061", 3)
        const host1 = putOnField(s1, "p1", DRAGNO_A, 1)
        flipCard(s1, "p1", stone1)
        assert(s1.pendingChoice === null && hasBrave(host1, stone1.instanceId), "非対話: 候補ありで合体完走")

        const s2 = game("noninteractive-spirit", false)
        const stone2 = putStone(s2, "p1", "BS54-061", 3)
        putOnField(s2, "p1", VANILLA, 1) // 竜人ではない
        flipCard(s2, "p1", stone2)
        assert(s2.pendingChoice === null && s2.players.p1.field.spirits.includes(stone2), "非対話: 候補なしでスピリット状態完走")
    }

    console.log("=== 5. BS54-061 竜人の創界石（解封・転醒・【神秘】）＆ BS54-061_B ドラグノ魔神 ===")
    {
        // 解封（召喚・転醒でコア+1／コスト2以下・非竜人は不発）＆ 転醒（コア3＆カウント3以下で可、カウント4は不可、全コアボイドへ）
        const s = game("bs54-061-unseal-rebirth", false)
        const stone = putStone(s, "p1", "BS54-061", 0)
        s.players.p1.hand = [DRAGNO_LOW]
        assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "コスト2竜人召喚")
        assert(stone.cores === 0, "BS54-061 解封(動かない): コスト2竜人では増えない")
        s.players.p1.hand = [JUMA_A]
        assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "非竜人召喚")
        assert(stone.cores === 0, "BS54-061 解封(動かない): 非竜人では増えない")
        s.players.p1.hand = [DRAGNO_A]
        assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "コスト5竜人召喚")
        assert(stone.cores === 1, "BS54-061 解封(動く): コスト5竜人召喚でコア1")
        const flipRyujin = putOnField(s, "p1", T_FLIP_RYUJIN_F, 1)
        flipCard(s, "p1", flipRyujin)
        assert(stone.cores === 2, "BS54-061 解封(動く): コスト3竜人転醒でコア2")
        addCount(s, "p1", 3) // 計4
        s.players.p1.hand = [DRAGNO_B]
        assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "コスト6竜人召喚(カウント4)")
        assert(stone.cores === 3 && stone.cardId === "BS54-061", "BS54-061 転醒(動かない): カウント4では転醒できない")
    }
    {
        // 対話ありで解封→コア3到達→転醒確認→全コアボイド→合体まで一気通貫
        const s = game("bs54-061-rebirth-flow", true)
        const stone = putStone(s, "p1", "BS54-061", 2)
        s.players.p1.hand = [DRAGNO_A]
        assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "竜人召喚")
        for (let i = 0; i < 8 && s.pendingChoice !== null; i++) {
            const pc = s.pendingChoice
            if (pc.kind === "option") {
                const opt = (pc.options ?? [])[0]!
                assert(handleAction(s, pc.pid, { type: "resolveChoice", option: opt }) === null, `option解決(${opt})`)
            } else if (pc.kind === "target") {
                answerTarget(s, pc.pid, pc.candidates[0]!)
            } else {
                break
            }
        }
        assert(s.pendingChoice === null, "BS54-061 転醒一気通貫完了")
        assert(stone.cardId === "BS54-061_B", "BS54-061_B に裏返った")
        assert(stone.cores === 0, "全コアはボイドへ")
        const host = s.players.p1.field.spirits.find((sp) => sp.cardId === DRAGNO_A)!
        assert(host.cores === 1, "創界石のコアはボイドへ行ったのでホストのコアは増えない")
        assert(hasBrave(host, stone.instanceId), "合体している")
    }
    {
        // BS54-061-e1（【神秘】バウンス耐性：手札・デッキ両方防ぐ／非ドラグノや相手ターンは防がない）
        const s = game("bs54-061-e1")
        putStone(s, "p1", "BS54-061", 0)
        const dragno = putOnField(s, "p1", DRAGNO_A, 1)
        const other = putOnField(s, "p1", VANILLA, 1)
        s.phase = "attack"
        s.turnPlayer = "p1"
        resolveAction(s, "p2", null, { type: "return", to: "hand", all: true })
        assert(s.players.p1.field.spirits.includes(dragno), "BS54-061-e1(動く): ドラグノは手札に戻らない")
        assert(!s.players.p1.field.spirits.includes(other), "BS54-061-e1(動かない): 非ドラグノは手札に戻る")
        resolveAction(s, "p2", null, { type: "return", to: "deckBottom", all: true })
        assert(s.players.p1.field.spirits.includes(dragno), "BS54-061-e1(動く): ドラグノはデッキにも戻らない")
        s.turnPlayer = "p2"
        resolveAction(s, "p2", null, { type: "return", to: "hand", all: true })
        assert(!s.players.p1.field.spirits.includes(dragno), "BS54-061-e1(動かない): 相手ターンでは戻る")
    }
    {
        // BS54-061-e2（【神秘】ドラグノのアタック中は相手の効果でアタックステップ終了不可／非ドラグノは終了可）
        const s = game("bs54-061-e2")
        putStone(s, "p1", "BS54-061", 0)
        const dragno = putOnField(s, "p1", DRAGNO_A, 1)
        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: dragno.instanceId })
        s.players.p2.hand = [ZEK]
        assert(s.isFlashTiming && s.priorityPlayer === "p2", "アタック後フラッシュでp2に優先権")
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手が絶甲氷盾を使用")
        finishBattle(s)
        assert(s.turnPlayer === "p1" && s.phase === "attack", "BS54-061-e2(動く): ドラグノのアタック中はアタックステップが終了しない")

        const s2 = game("bs54-061-e2-no")
        putStone(s2, "p1", "BS54-061", 0)
        const other = putOnField(s2, "p1", VANILLA, 1)
        s2.phase = "attack"
        act(s2, "p1", { type: "attack", instanceId: other.instanceId })
        s2.players.p2.hand = [ZEK]
        assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "非ドラグノ時に絶甲氷盾")
        finishBattle(s2)
        assert(s2.turnPlayer !== "p1" || s2.phase !== "attack", `BS54-061-e2(動かない): 非ドラグノのアタック中はアタックステップが終了する (turn=${s2.turnPlayer}, phase=${s2.phase})`)
    }
    {
        // BS54-061_B-e1（BP13000は破壊されない）＆ BS54-061_B-e2（合体中アタック時：このターンの間アタックステップ終了不可）
        const s = game("bs54-061b-e1-e2")
        const stone = putStone(s, "p1", "BS54-061", 3)
        const host = putOnField(s, "p1", DRAGNO_A, 1)
        const other = putOnField(s, "p1", VANILLA, 1)
        const big = putOnField(s, "p2", T_BIG_SPIRIT, 1) // BP13000
        flipCard(s, "p1", stone)
        assert(s.players.p2.field.spirits.includes(big), "BS54-061_B-e1(動かない): BP13000は破壊されない")
        assert(hasBrave(host, stone.instanceId), "ドラグノ魔神が合体")
        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: host.instanceId })
        finishBattle(s)
        assert(s.battle === null && s.phase === "attack", "1回目のバトル終了")
        act(s, "p1", { type: "attack", instanceId: other.instanceId })
        s.players.p2.hand = [ZEK]
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "2回目アタックに絶甲氷盾")
        finishBattle(s)
        assert(s.phase === "attack", "BS54-061_B-e2(動く): このターンの間は別スピリットでもアタックステップが終了しない")
    }

    console.log("=== 6. BS54-063 樹魔の創界石（解封・転醒・【神秘】重複不可）＆ BS54-063_B 樹魔神 ===")
    {
        const s = game("bs54-063-unseal-rebirth")
        const stone = putStone(s, "p1", "BS54-063", 2)
        s.players.p1.hand = [JUMA_LOW]
        assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "コスト2樹魔召喚")
        assert(stone.cores === 2, "BS54-063 解封(動かない): コスト2樹魔は不発")
        s.players.p1.hand = [JUMA_A]
        assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "コスト3樹魔召喚(コア3)")
        assert(stone.cores === 3 && stone.cardId === "BS54-063", "BS54-063 転醒(動かない): コア3ではまだ転醒しない")
    }
    {
        // BS54-063-e1（【神秘】樹魔アタック時コア+1・重複不可・非樹魔は不発）
        const s = game("bs54-063-e1")
        putStone(s, "p1", "BS54-063", 0)
        putStone(s, "p1", "BS54-063", 0) // 2枚並べて重複不可を確認
        const juma = putOnField(s, "p1", JUMA_A, 1)
        const nonJuma = putOnField(s, "p1", VANILLA, 1)
        s.phase = "attack"
        const totalBefore = () => s.players.p1.field.spirits.reduce((sum, sp) => sum + sp.cores, 0)
        const b1 = totalBefore()
        act(s, "p1", { type: "attack", instanceId: nonJuma.instanceId })
        assert(totalBefore() === b1, "BS54-063-e1(動かない): 非樹魔のアタックではコアが増えない")
        finishBattle(s)
        const b2 = totalBefore()
        act(s, "p1", { type: "attack", instanceId: juma.instanceId })
        assert(totalBefore() === b2 + 1, `BS54-063-e1(動く・重複不可): 2枚あってもコアは+1だけ (got +${totalBefore() - b2})`)
    }
    {
        // BS54-063_B-e1（転醒時：樹魔スピリットにボイドからコア2個・非樹魔には置かない）
        const s = game("bs54-063b-e1", true)
        const stone = putStone(s, "p1", "BS54-063", 0) // 全コアボイド後の裏返しを再現
        const juma1 = putOnField(s, "p1", JUMA_A, 1)
        const juma2 = putOnField(s, "p1", JUMA_B, 1)
        const nonJuma = putOnField(s, "p1", VANILLA, 1)
        flipCard(s, "p1", stone)
        answerTarget(s, "p1", juma1.instanceId)
        answerOption(s, "p1", (o) => o.includes("左"), "左合体")
        const pc63b = s.pendingChoice
        assert(pc63b?.kind === "target", "BS54-063_B-e1: 1個目の置き先選択")
        assert(pc63b?.kind === "target" && !pc63b.candidates.includes(nonJuma.instanceId), "BS54-063_B-e1(動かない): 非樹魔は置き先候補に入らない")
        answerTarget(s, "p1", juma1.instanceId)
        assert(s.pendingChoice?.kind === "target", "BS54-063_B-e1: 2個目の置き先選択")
        answerTarget(s, "p1", juma2.instanceId)
        assert(s.pendingChoice === null, "BS54-063_B-e1: 完了")
        assert(juma1.cores === 2 && juma2.cores === 2 && nonJuma.cores === 1, "BS54-063_B-e1(動く): 樹魔2体に1個ずつ分配")
    }
    {
        // BS54-063_B-e2（左/右合体中アタック時：相手はバースト効果を発揮できない／別スピリットのアタックでは発揮する）
        const s = game("bs54-063b-e2")
        const host = putOnField(s, "p1", JUMA_A, 1)
        const brave = putOnField(s, "p1", "BS54-063_B", 0)
        attachBrave(s, "p1", host, brave, { slot: "left" })
        placeBurst(s, "p2", T_BURST)
        const oppHandBefore = s.players.p2.hand.length
        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: host.instanceId })
        finishBattle(s)
        assert(s.players.p2.hand.length === oppHandBefore, "BS54-063_B-e2(動く): 合体アタック中は相手のバースト効果が発揮されない")

        const s2 = game("bs54-063b-e2-no")
        const host2 = putOnField(s2, "p1", JUMA_A, 1)
        const brave2 = putOnField(s2, "p1", "BS54-063_B", 0)
        attachBrave(s2, "p1", host2, brave2, { slot: "left" })
        const other2 = putOnField(s2, "p1", VANILLA, 1)
        placeBurst(s2, "p2", T_BURST)
        const oppHandBefore2 = s2.players.p2.hand.length
        s2.phase = "attack"
        act(s2, "p1", { type: "attack", instanceId: other2.instanceId })
        finishBattle(s2)
        assert(s2.players.p2.hand.length === oppHandBefore2 + 1, "BS54-063_B-e2(動かない): 合体していない別スピリットのアタックならバースト発揮")
    }

    console.log("=== 7. BS54-064 氷姫の創界石（解封・転醒・【神秘】BP+5000＆初回ブロック回復）＆ BS54-064_B 氷魔神姫 ===")
    {
        const s = game("bs54-064-unseal")
        const stone = putStone(s, "p1", "BS54-064", 0)
        s.players.p1.hand = [T_LOW_KOKI]
        assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "コスト2氷姫召喚")
        assert(stone.cores === 0, "BS54-064 解封(動かない): コスト2氷姫は不発")
        s.players.p1.hand = [KOKI_A]
        assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "コスト5氷姫召喚")
        assert(stone.cores === 1, "BS54-064 解封(動く): コスト5氷姫召喚でコア1")
    }
    {
        const s = game("bs54-064-e1-e2")
        putStone(s, "p1", "BS54-064", 0)
        const koki = putOnField(s, "p1", KOKI_A, 1)
        const nonKoki = putOnField(s, "p1", VANILLA, 1)
        const baseKokiBp = getCard(KOKI_A).levels[0]!.bp
        const baseNonKokiBp = getCard(VANILLA).levels[0]!.bp
        s.phase = "attack"
        s.turnPlayer = "p1"
        assert(effectiveBp(s, "p1", koki) === baseKokiBp, "BS54-064-e1(動かない): 自分アタックステップでは増えない")
        s.turnPlayer = "p2"
        assert(effectiveBp(s, "p1", koki) === baseKokiBp + 5000, "BS54-064-e1(動く): 相手アタックステップで氷姫BP+5000")
        assert(effectiveBp(s, "p1", nonKoki) === baseNonKokiBp, "BS54-064-e1(動かない): 非氷姫は増えない")

        const atk1 = putOnField(s, "p2", VANILLA, 1)
        const atk2 = putOnField(s, "p2", VANILLA, 1)
        const restedAlly = putOnField(s, "p1", KOKI_A, 1)
        restedAlly.isRested = true
        act(s, "p2", { type: "attack", instanceId: atk1.instanceId })
        for (let i = 0; i < 4 && s.isFlashTiming; i++) act(s, s.priorityPlayer, { type: "pass" })
        assert(act(s, "p1", { type: "block", instanceId: koki.instanceId }) === null, "1回目ブロック")
        const refreshedCount1 = [!koki.isRested, !restedAlly.isRested].filter(Boolean).length
        assert(refreshedCount1 === 1, `BS54-064-e2(動く): 最初のブロックで自分のスピリット1体が回復 (refreshed=${refreshedCount1})`)
        finishBattle(s)

        const blocker2 = putOnField(s, "p1", KOKI_A, 1)
        koki.isRested = true
        restedAlly.isRested = true
        act(s, "p2", { type: "attack", instanceId: atk2.instanceId })
        for (let i = 0; i < 4 && s.isFlashTiming; i++) act(s, s.priorityPlayer, { type: "pass" })
        assert(act(s, "p1", { type: "block", instanceId: blocker2.instanceId }) === null, "2回目ブロック")
        assert(blocker2.isRested && koki.isRested && restedAlly.isRested, "BS54-064-e2(動かない): 2回目のブロックでは回復しない")
    }
    {
        const s = game("bs54-064b-e1-e2")
        const stone = putStone(s, "p1", "BS54-064", 4)
        const host = putOnField(s, "p1", KOKI_A, 1)
        const e1 = putOnField(s, "p2", VANILLA, 1)
        const e2 = putOnField(s, "p2", T_BIG_SPIRIT, 1)
        const e3 = putOnField(s, "p2", DRAGNO_A, 1)
        flipCard(s, "p1", stone)
        assert(hasBrave(host, stone.instanceId), "氷魔神姫が合体")
        assert(s.players.p2.field.spirits.length === 1, "BS54-064_B-e1(動く): 相手2体を手札に戻し残り1体")
        assert(s.players.p2.hand.length === 2, "BS54-064_B-e1(動く): 手札に2枚戻った")
        assert(e1.cardId === VANILLA && e2.cardId === T_BIG_SPIRIT && e3.cardId === DRAGNO_A, "前提")

        s.phase = "attack"
        const blocker = s.players.p2.field.spirits[0]!
        act(s, "p1", { type: "attack", instanceId: host.instanceId })
        for (let i = 0; i < 4 && s.isFlashTiming; i++) act(s, s.priorityPlayer, { type: "pass" })
        const blockErr = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
        assert(blockErr !== null, "BS54-064_B-e2(動く): 合体アタック中はブロックできない")

        finishBattle(s)
        const other = putOnField(s, "p1", VANILLA, 1)
        act(s, "p1", { type: "attack", instanceId: other.instanceId })
        for (let i = 0; i < 4 && s.isFlashTiming; i++) act(s, s.priorityPlayer, { type: "pass" })
        assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "BS54-064_B-e2(動かない): 非合体スピリットのアタックはブロックできる")
    }

    console.log("part2454 OK")
} finally {
    for (const c of tempCards) CARD_DB.delete(c.cardId)
}
