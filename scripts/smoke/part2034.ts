// smoke パート2034（BS45-u09・u10 全17枚・38エントリ網羅＋【界放】【神技】コア不足＋公式Q&A「いいえ」の対テスト）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"
import { instBaseCost } from "../../shared/rules/level"
import { countSymbols, instanceSymbolCount } from "../../shared/rules/symbols"
import { nexusKindRules } from "../../shared/rules/grandwalker"
import { CARD_DB } from "../../server/src/logic/GameState"

// === テスト対象カード ===
// BS45-u09（10枚）
const RAMSETOS = "BS45-078" // 太陽の砂海王ラムセトス2世
const TARARIAN = "BS45-081" // タラリアン・パンサー
const ASET_KITE = "BS45-083" // アセト・カイト
const SETANI = "BS45-084" // セトアニ・アームズ
const CLAW_FANG = "BS45-093" // 英雄獣の爪牙
const ARTEMIC_RAIN = "BS45-094" // アルテミックレイン
const ISIS_POWER = "BS45-095" // イシスの力
const SETNAKHT = "BS45-096" // セトナクトアロー
const FOREST_CHARGE = "BS45-RV009" // フォレストチャージ
const ABS_ZERO = "BS45-RV011" // アブソリュートゼロ
// BS45-u10（7枚）
const IMPACT_ROAR = "BS45-RV012" // インパクトロア
const MUSASHIED = "BS45-RV001" // 刀の覇王ムサシード・アシュライガー
const LEADING_ORYX = "BS45-RV003" // リーディング・オリックス
const EXE_TIGA = "BS45-10thX01" // 究極神皇アルティメット・エグゼ・ティーガ
const TOPPA = "BS45-CP01" // 馬神 トッパ
const ISISTAR = "BS45-X05" // 星天使女神イシスター
const UNITE_HORN = "BS45-XX01" // 創神獣ユナイト・ホーン

// === 既存の補助カード ===
const APOLLON = "BS44-X07" // 赤・オリン・Lv2=5
const ARTEMIS = "BS44-X09" // 白・オリン・Lv2=5
const LOLO = "BS44-XX02" // 6色創界神
const DINO = "BS01-002" // 赤・コスト1・バニラ
const NEXUS = "BS04-086" // 通常ネクサス

// === テスト専用の軽量ダミーカード（finally で CARD_DB から削除） ===
const DUMMY_IDS: string[] = []
function reg(id: string, patch: Record<string, unknown>, baseId = DINO): string {
    CARD_DB.set(id, { ...getCard(baseId), ...patch, cardId: id } as never)
    DUMMY_IDS.push(id)
    return id
}

const GW_GREEN = reg("TEST-2034-GW-G", { name: "緑創界神テスト", colors: ["green"], family: ["創界神", "オリン"], effects: [], oracle: { targets: [{ cardType: "spirit", cost: { min: 1 } }], limit: null } }, APOLLON)
const GW_YELLOW = reg("TEST-2034-GW-Y", { name: "黄創界神テスト", colors: ["yellow"], family: ["創界神", "エジット"], effects: [], oracle: { targets: [{ cardType: "spirit", cost: { min: 1 } }], limit: null } }, APOLLON)
const GW_BLUE = reg("TEST-2034-GW-B", { name: "青創界神テスト", colors: ["blue"], family: ["創界神", "エジット"], effects: [], oracle: { targets: [{ cardType: "spirit", cost: { min: 1 } }], limit: null } }, APOLLON)

const OPEN_GREEN = reg("TEST-2034-OPEN-G", {
    name: "緑オープン役", type: "magic", colors: ["green"], cost: 0, reduction: [], flash: true,
    effects: [{ id: "TEST-2034-OPEN-G-e1", kind: "magic", timing: "main", action: { type: "sequence", actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" }] } }],
}, CLAW_FANG)
const OPEN_YELLOW = reg("TEST-2034-OPEN-Y", {
    name: "黄オープン役", type: "magic", colors: ["yellow"], cost: 0, reduction: [], flash: true,
    effects: [{ id: "TEST-2034-OPEN-Y-e1", kind: "magic", timing: "main", action: { type: "sequence", actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" }] } }],
}, ISIS_POWER)
const OPEN_BLUE = reg("TEST-2034-OPEN-B", {
    name: "青オープン役", type: "magic", colors: ["blue"], cost: 0, reduction: [], flash: true,
    effects: [{ id: "TEST-2034-OPEN-B-e1", kind: "magic", timing: "main", action: { type: "sequence", actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" }] } }],
}, SETNAKHT)

const MILL_GREEN = reg("TEST-2034-MILL-G", {
    name: "緑破棄役", type: "magic", colors: ["green"], cost: 0, reduction: [], flash: true,
    effects: [{ id: "TEST-2034-MILL-G-e1", kind: "magic", timing: "main", action: { type: "discard", from: "deck", side: "own", count: 1 } }],
}, CLAW_FANG)
const MILL_YELLOW = reg("TEST-2034-MILL-Y", {
    name: "黄破棄役", type: "magic", colors: ["yellow"], cost: 0, reduction: [], flash: true,
    effects: [{ id: "TEST-2034-MILL-Y-e1", kind: "magic", timing: "main", action: { type: "discard", from: "deck", side: "own", count: 1 } }],
}, ISIS_POWER)
const MILL_BLUE = reg("TEST-2034-MILL-B", {
    name: "青破棄役", type: "magic", colors: ["blue"], cost: 0, reduction: [], flash: true,
    effects: [{ id: "TEST-2034-MILL-B-e1", kind: "magic", timing: "main", action: { type: "discard", from: "deck", side: "own", count: 1 } }],
}, SETNAKHT)

const SP_JUTO = reg("TEST-2034-JUTO", { name: "獣頭テスト", colors: ["blue"], cost: 3, family: ["獣頭"], symbol: ["blue"], levels: [{ level: 1, cores: 1, bp: 3000 }], effects: [] })
const SP_C2 = reg("TEST-2034-C2", { name: "コスト2古竜", colors: ["red"], cost: 2, family: ["古竜"], levels: [{ level: 1, cores: 1, bp: 2000 }], effects: [] })
const SP_C3_KORYU = reg("TEST-2034-C3K", { name: "コスト3古竜", colors: ["red"], cost: 3, family: ["古竜"], levels: [{ level: 1, cores: 1, bp: 3000 }], effects: [] })
const SP_C4 = reg("TEST-2034-C4", { name: "コスト4スピリット", colors: ["red"], cost: 4, family: ["皇獣"], levels: [{ level: 1, cores: 1, bp: 4000 }], effects: [] })
const SP_C5_3LV = reg("TEST-2034-C5", {
    name: "コスト5三段スピリット", colors: ["red"], cost: 5, family: ["皇獣"],
    levels: [{ level: 1, cores: 1, bp: 5000 }, { level: 2, cores: 3, bp: 8000 }, { level: 3, cores: 5, bp: 12000 }],
    effects: [],
})
const SP_EGYPT_ANGEL = reg("TEST-2034-EANGEL", { name: "エジットの天使テスト", colors: ["yellow"], cost: 5, symbol: ["yellow"], levels: [{ level: 1, cores: 1, bp: 5000 }], effects: [] })
const SP_C7 = reg("TEST-2034-C7", { name: "コスト7スピリット", colors: ["blue"], cost: 7, symbol: ["blue"], levels: [{ level: 1, cores: 1, bp: 7000 }], effects: [] })
const SP_C10 = reg("TEST-2034-C10", { name: "コスト10スピリット", colors: ["red"], cost: 10, levels: [{ level: 1, cores: 1, bp: 10000 }], effects: [] })
const SP_C11 = reg("TEST-2034-C11", { name: "コスト11スピリット", colors: ["red"], cost: 11, levels: [{ level: 1, cores: 1, bp: 11000 }], effects: [] })
const SP_KOURIN_EFF = reg("TEST-2034-KEFF", {
    name: "煌臨時効果持ち", colors: ["red"], cost: 5, levels: [{ level: 1, cores: 1, bp: 5000 }],
    effects: [{ id: "TEST-2034-KEFF-e1", kind: "triggered", trigger: "onKourin", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
})
const SP_KENJU = reg("TEST-2034-KENJU", { name: "剣獣テスト", colors: ["green"], cost: 4, family: ["剣獣"], symbol: ["green"], levels: [{ level: 1, cores: 1, bp: 8000 }], effects: [] })
const SP_SIEG = reg("TEST-2034-SIEG", { name: "ジーク・テスト", colors: ["red"], cost: 4, family: ["古竜"], symbol: ["red"], levels: [{ level: 1, cores: 1, bp: 5000 }], effects: [] })
const SP_RW = reg("TEST-2034-RW", { name: "赤白多色", colors: ["red", "white"], cost: 3, symbol: ["red"], levels: [{ level: 1, cores: 1, bp: 3000 }], effects: [] })
const SP_Y1 = reg("TEST-2034-Y1", { name: "黄コスト1", colors: ["yellow"], cost: 1, symbol: ["yellow"], levels: [{ level: 1, cores: 1, bp: 1000 }], effects: [] })
const SP_B1 = reg("TEST-2034-B1", { name: "青コスト1", colors: ["blue"], cost: 1, symbol: ["blue"], levels: [{ level: 1, cores: 1, bp: 1000 }], effects: [] })

const END_ATK_MAGIC = reg("TEST-2034-ENDATK", {
    name: "アタックステップ終了マジック", type: "magic", colors: ["white"], cost: 0, reduction: [], flash: true,
    effects: [{ id: "TEST-2034-ENDATK-e1", kind: "magic", timing: "flash", action: { type: "endAttackStep" } }],
}, CLAW_FANG)
const DESTROY_1_MAGIC = reg("TEST-2034-DEST1", {
    name: "単体破壊マジック", type: "magic", colors: ["red"], cost: 0, reduction: [], flash: true,
    effects: [{ id: "TEST-2034-DEST1-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }],
}, CLAW_FANG)
const UTRIG_ULT = reg("TEST-2034-UTULT", {
    name: "Uトリガー役アルティメット", type: "ultimate", colors: ["red"], cost: 8, symbol: ["ultimate"],
    levels: [{ level: 3, cores: 1, bp: 12000 }],
    effects: [{ id: "TEST-2034-UTULT-e1", kind: "triggered", trigger: "onAttack", levels: [3], optional: false, action: { type: "uTrigger", count: 1, hit: [{ type: "draw", count: 2 }] } }],
}, EXE_TIGA)

const ULT_WEAK = reg("T-ULT-WEAK", {
    name: "弱いアルティメット", type: "ultimate", colors: ["red"], cost: 4, symbol: ["ultimate"], effect: "", effects: [],
    levels: [{ level: 3, cores: 1, bp: 1000 }],
})

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.trashCores = 0
        p.life = 5
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 20 }, () => DINO)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
        p.burst = null
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    const card = getCard(cardId)
    if (card.type === "nexus") s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    else if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function ok(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2]): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${action.type} が通る${err === null ? "" : `（${err}）`}`)
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) ok(s, s.priorityPlayer, { type: "pass" })
}

function pickMode(s: GameState, pid: PlayerId, idx: number): void {
    assert(s.pendingChoice?.kind === "option", `モード選択待ち（実際: ${s.pendingChoice?.kind} / ${s.pendingChoice?.prompt}）`)
    const opt = s.pendingChoice!.options![idx]
    assert(opt !== undefined, `モード${idx}が存在する（options=${JSON.stringify(s.pendingChoice!.options)}）`)
    ok(s, pid, { type: "resolveChoice", option: opt! })
}

function pickYes(s: GameState, pid: PlayerId): void {
    assert(s.pendingChoice?.kind === "option", `確認選択待ち（実際: ${s.pendingChoice?.kind} / ${s.pendingChoice?.prompt}）`)
    const opt = s.pendingChoice!.options!.find((o) => !/しない|使わない|いいえ/.test(o)) ?? s.pendingChoice!.options![0]!
    ok(s, pid, { type: "resolveChoice", option: opt })
}

function drainTarget(s: GameState): void {
    for (let i = 0; i < 6 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") ok(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else if (pc.kind === "card") ok(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        else break
    }
}

try {
    console.log("=== 前提: カードの機械確認 ===")
    {
        assert(getCard(RAMSETOS).name === "太陽の砂海王ラムセトス2世", "BS45-078")
        assert(getCard(TARARIAN).name === "タラリアン・パンサー", "BS45-081")
        assert(getCard(ASET_KITE).name === "アセト・カイト", "BS45-083")
        assert(getCard(SETANI).name === "セトアニ・アームズ", "BS45-084")
        assert(getCard(CLAW_FANG).name === "英雄獣の爪牙", "BS45-093")
        assert(getCard(ARTEMIC_RAIN).name === "アルテミックレイン", "BS45-094")
        assert(getCard(ISIS_POWER).name === "イシスの力", "BS45-095")
        assert(getCard(SETNAKHT).name === "セトナクトアロー", "BS45-096")
        assert(getCard(FOREST_CHARGE).name === "フォレストチャージ", "BS45-RV009")
        assert(getCard(ABS_ZERO).name === "アブソリュートゼロ", "BS45-RV011")
        assert(getCard(IMPACT_ROAR).name === "インパクトロア", "BS45-RV012")
        assert(getCard(MUSASHIED).name === "刀の覇王ムサシード・アシュライガー", "BS45-RV001")
        assert(getCard(LEADING_ORYX).name === "リーディング・オリックス", "BS45-RV003")
        assert(getCard(EXE_TIGA).name === "究極神皇アルティメット・エグゼ・ティーガ", "BS45-10thX01")
        assert(getCard(TOPPA).name === "馬神 トッパ", "BS45-CP01")
        assert(getCard(ISISTAR).name === "星天使女神イシスター", "BS45-X05")
        assert(getCard(UNITE_HORN).name === "創神獣ユナイト・ホーン", "BS45-XX01")
    }

    // =========================================================================
    // 1. BS45-078 太陽の砂海王ラムセトス2世（召喚条件：獣頭1体以上＋TUトリガー）
    // =========================================================================
    console.log("=== 1. BS45-078 太陽の砂海王ラムセトス2世 ===")
    {
        const s0 = game("078-cond")
        put(s0, "p1", SP_C4, 1) // 非獣頭
        s0.players.p1.hand = [RAMSETOS]
        assert(handleAction(s0, "p1", { type: "summon", handIndex: 0 }) !== null, "BS45-078: 獣頭0体では召喚不可")
        put(s0, "p1", SP_JUTO, 1)
        ok(s0, "p1", { type: "summon", handIndex: 0 })
        assert(s0.players.p1.field.ultimates.some((u) => u.cardId === RAMSETOS), "BS45-078: 獣頭1体以上で召喚可")

        // TUトリガー3ヒット：コスト10以下破壊＋ダブルヒット相手ライフ-1＋トリプルヒット相手創界神3コアボイド
        const s = game("078-3hit")
        const u = put(s, "p1", RAMSETOS, 1)
        put(s, "p2", SP_C10, 1)
        const oppGw = put(s, "p2", APOLLON, 4)
        s.players.p2.deck = [DINO, DINO, DINO, DINO, DINO]
        s.phase = "attack"
        ok(s, "p1", { type: "attack", instanceId: u.instanceId })
        assert(s.players.p2.field.spirits.length === 0, "BS45-078-e1: ヒットでコスト10以下を破壊")
        assert(s.players.p2.life === 4, "BS45-078-e1: ダブルヒットで相手ライフ-1")
        assert(oppGw.cores === 1, "BS45-078-e1: トリプルヒットで相手創界神コア3個ボイド")

        // 0ヒット（相手デッキがコスト11のみ）→ 何も起きない
        const sNg = game("078-0hit")
        const u2 = put(sNg, "p1", RAMSETOS, 1)
        put(sNg, "p2", SP_C10, 1)
        const oppGw2 = put(sNg, "p2", APOLLON, 4)
        sNg.players.p2.deck = [SP_C11, SP_C11, SP_C11, SP_C11]
        sNg.phase = "attack"
        ok(sNg, "p1", { type: "attack", instanceId: u2.instanceId })
        assert(sNg.pendingChoice === null, "BS45-078-e1(不発): 待機なし")
        assert(sNg.players.p2.field.spirits.length === 1 && sNg.players.p2.life === 5 && oppGw2.cores === 4, "BS45-078-e1(不発): 0ヒットなら何も起きない")
    }

    // =========================================================================
    // 2. BS45-081 タラリアン・パンサー（召喚時オリン創界神+1＋合体アタック時疲労）
    // =========================================================================
    console.log("=== 2. BS45-081 タラリアン・パンサー ===")
    {
        const s = game("081-ok")
        const ap = put(s, "p1", APOLLON, 0) // オリン
        const tp = put(s, "p1", TOPPA, 0) // ウル（非オリン）
        const host = put(s, "p1", SP_C5_3LV, 2)
        const opp = put(s, "p2", SP_C4, 1)
        s.players.p1.hand = [TARARIAN]
        ok(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
        assert(ap.cores === 1 && tp.cores === 0, "BS45-081-e1: 召喚時にオリン創界神のみ+1コア")
        s.phase = "attack"
        ok(s, "p1", { type: "attack", instanceId: host.instanceId })
        assert(opp.isRested === true, "BS45-081-e2: 合体アタック時に相手スピリット1体を疲労")
    }

    // =========================================================================
    // 3. BS45-083 アセト・カイト（召喚時エジット+1＋合体中自身コスト0＋合体アタック時ターン1回1ドロー）
    // =========================================================================
    console.log("=== 3. BS45-083 アセト・カイト ===")
    {
        const s = game("083-ok")
        const eg = put(s, "p1", GW_YELLOW, 0) // エジット
        const ap = put(s, "p1", APOLLON, 0) // オリン（非エジット）
        const host = put(s, "p1", SP_C5_3LV, 2)
        s.players.p1.hand = [ASET_KITE]
        ok(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
        assert(eg.cores === 1 && ap.cores === 0, "BS45-083-e1: 召喚時にエジット創界神のみ+1コア")
        assert(instBaseCost(host) === 5, `BS45-083-e2: 合体中ブレイヴコスト0でホストのコストが5のまま（実際: ${instBaseCost(host)}）`)
        const h0 = s.players.p1.hand.length
        s.phase = "attack"
        ok(s, "p1", { type: "attack", instanceId: host.instanceId })
        assert(s.players.p1.hand.length === h0 + 1, "BS45-083-e3: 合体アタック時に1ドロー")
    }

    // =========================================================================
    // 4. BS45-084 セトアニ・アームズ（召喚時エジット+1＋合体中自身コスト0＋合体アタック時最高Lv扱い）
    // =========================================================================
    console.log("=== 4. BS45-084 セトアニ・アームズ ===")
    {
        const s = game("084-ok")
        const eg = put(s, "p1", GW_BLUE, 0) // エジット
        const ap = put(s, "p1", APOLLON, 0) // オリン（非エジット）
        const host = put(s, "p1", SP_C5_3LV, 1) // コア1個（Lv1）
        s.players.p1.hand = [SETANI]
        ok(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
        assert(eg.cores === 1 && ap.cores === 0, "BS45-084-e1: 召喚時にエジット創界神のみ+1コア")
        assert(instBaseCost(host) === 5, `BS45-084-e2: 合体中ブレイヴコスト0でホストのコストが5のまま（実際: ${instBaseCost(host)}）`)
        assert(currentLevel(host).level === 1, "BS45-084-e3: アタック前はLv1")
        s.phase = "attack"
        ok(s, "p1", { type: "attack", instanceId: host.instanceId })
        assert(currentLevel(host).level === 3, `BS45-084-e3: 合体アタック時に最高Lv（Lv3）扱い（実際: ${currentLevel(host).level}）`)
    }

    // =========================================================================
    // 5. BS45-093 英雄獣の爪牙（オープン回収・トラッシュ回収+緑1色創界神+1・フラッシュ2択：2体疲労 / 1体重疲労）
    // =========================================================================
    console.log("=== 5. BS45-093 英雄獣の爪牙 ===")
    {
        const s1 = game("093-open")
        s1.players.p1.deck = [CLAW_FANG, DINO]
        s1.players.p1.hand = [OPEN_GREEN]
        ok(s1, "p1", { type: "castMagic", handIndex: 0 })
        assert(s1.players.p1.hand.includes(CLAW_FANG), "BS45-093-e1: 緑効果でオープンされたら手札回収")

        const s2 = game("093-mill")
        const gwG = put(s2, "p1", GW_GREEN, 0)
        const lolo = put(s2, "p1", LOLO, 0) // 6色（緑1色ではない）
        s2.players.p1.deck = [CLAW_FANG, DINO]
        s2.players.p1.hand = [MILL_GREEN]
        ok(s2, "p1", { type: "castMagic", handIndex: 0 })
        assert(s2.players.p1.hand.includes(CLAW_FANG), "BS45-093-e2: 緑効果の破棄で手札回収")
        assert(gwG.cores === 1 && lolo.cores === 0, "BS45-093-e2: トラッシュから回収時に緑1色創界神のみコア+1")

        // e3 モード1：相手2体疲労
        const s3 = game("093-flash1", true)
        const opp1 = put(s3, "p2", SP_C4, 1)
        const opp2 = put(s3, "p2", SP_C4, 1)
        s3.players.p1.hand = [CLAW_FANG]
        ok(s3, "p1", { type: "castMagic", handIndex: 0 })
        pickMode(s3, "p1", 0)
        drainTarget(s3)
        assert(opp1.isRested === true && opp2.isRested === true, "BS45-093-e3(モード1): 相手2体を疲労")

        // e3 モード2：相手1体を重疲労
        const s3b = game("093-flash2", true)
        const opp3 = put(s3b, "p2", SP_C4, 1)
        s3b.players.p1.hand = [CLAW_FANG]
        ok(s3b, "p1", { type: "castMagic", handIndex: 0 })
        pickMode(s3b, "p1", 1)
        drainTarget(s3b)
        assert(opp3.isRested === true && opp3.heavyRested === true, "BS45-093-e3(モード2): 相手1体を重疲労")
    }

    // =========================================================================
    // 6. BS45-094 アルテミックレイン（手札戻し / 白1色創界神1コアボイドでデッキ下戻し＋コア0不発）
    // =========================================================================
    console.log("=== 6. BS45-094 アルテミックレイン ===")
    {
        // モード1：手札戻し
        const s = game("094-ok", true)
        const arte = put(s, "p1", ARTEMIS, 1)
        put(s, "p2", SP_C4, 1)
        s.players.p1.hand = [ARTEMIC_RAIN]
        ok(s, "p1", { type: "castMagic", handIndex: 0 })
        pickMode(s, "p1", 0)
        drainTarget(s)
        assert(s.players.p2.hand.includes(SP_C4) && arte.cores === 1, "BS45-094-e1(モード1): 相手1体を手札戻し")

        // モード2：白1色創界神1コアボイドでデッキ下戻し
        const s2 = game("094-bottom", true)
        const arte2 = put(s2, "p1", ARTEMIS, 1)
        put(s2, "p2", SP_C4, 1)
        s2.players.p1.hand = [ARTEMIC_RAIN]
        ok(s2, "p1", { type: "castMagic", handIndex: 0 })
        pickMode(s2, "p1", 1)
        drainTarget(s2)
        assert(arte2.cores === 0 && s2.players.p2.field.spirits.length === 0 && s2.players.p2.deck[s2.players.p2.deck.length - 1] === SP_C4, "BS45-094-e1(モード2): 白1色創界神1コアボイドでデッキ下戻し")

        // コア0ではモード2は選べず（viableOnly）、手札戻しのみ実行される
        const sNg = game("094-nocore", true)
        const arte0 = put(sNg, "p1", ARTEMIS, 0)
        put(sNg, "p2", SP_C4, 1)
        sNg.players.p1.hand = [ARTEMIC_RAIN]
        ok(sNg, "p1", { type: "castMagic", handIndex: 0 })
        if (sNg.pendingChoice?.kind === "option") pickMode(sNg, "p1", 0)
        drainTarget(sNg)
        assert(sNg.pendingChoice === null && arte0.cores === 0 && sNg.players.p2.hand.includes(SP_C4), "BS45-094-e1(コア0): コア0ではデッキ下戻し不可で手札戻しのみ")
    }

    // =========================================================================
    // 7. BS45-095 イシスの力（オープン・破棄回収＋1ドロー＆「エジットの天使」1コスト任意召喚＋Q25582）
    // =========================================================================
    console.log("=== 7. BS45-095 イシスの力 ===")
    {
        const s1 = game("095-open")
        s1.players.p1.deck = [ISIS_POWER, DINO]
        s1.players.p1.hand = [OPEN_YELLOW]
        ok(s1, "p1", { type: "castMagic", handIndex: 0 })
        assert(s1.players.p1.hand.includes(ISIS_POWER), "BS45-095-e1: 黄効果オープンで手札回収")

        const s2 = game("095-mill")
        const gwY = put(s2, "p1", GW_YELLOW, 0)
        s2.players.p1.deck = [ISIS_POWER, DINO]
        s2.players.p1.hand = [MILL_YELLOW]
        ok(s2, "p1", { type: "castMagic", handIndex: 0 })
        assert(s2.players.p1.hand.includes(ISIS_POWER) && gwY.cores === 1, "BS45-095-e2: 黄効果破棄で回収＋黄1色創界神+1コア")

        // フラッシュ：1ドロー＋「エジットの天使」1コスト召喚する
        const s3 = game("095-flash-yes")
        s3.players.p1.hand = [ISIS_POWER, SP_EGYPT_ANGEL]
        ok(s3, "p1", { type: "castMagic", handIndex: 0 })
        assert(s3.players.p1.field.spirits.some((x) => x.cardId === SP_EGYPT_ANGEL), "BS45-095-e3: 1ドロー後にエジットの天使を1コスト召喚")
        assert(s3.players.p1.hand.length === 1, "BS45-095-e3: 1ドロー分が手札にある")

        // Q25582（「いいえ、召喚しなくてもかまいません」）
        const s3No = game("095-q25582", true)
        s3No.players.p1.hand = [ISIS_POWER, SP_EGYPT_ANGEL]
        ok(s3No, "p1", { type: "castMagic", handIndex: 0 })
        assert(s3No.pendingChoice !== null, "BS45-095-e3(Q25582): 召喚する札の選択待ち")
        const declineOpt = s3No.pendingChoice!.options?.find((o) => /しない/.test(o)) ?? "召喚しない"
        ok(s3No, "p1", { type: "resolveChoice", option: declineOpt })
        assert(s3No.pendingChoice === null, "BS45-095-e3(Q25582): 選択完了")
        assert(s3No.players.p1.field.spirits.length === 0 && s3No.players.p1.hand.includes(SP_EGYPT_ANGEL) && s3No.players.p1.hand.length === 2, "BS45-095-e3(Q25582): 1ドローのみで召喚しなくてよい")
    }

    // =========================================================================
    // 8. BS45-096 セトナクトアロー（オープン・破棄回収＋コスト7/8/9破壊＋青1色創界神1コアで煌臨時持ち破壊）
    // =========================================================================
    console.log("=== 8. BS45-096 セトナクトアロー ===")
    {
        const s1 = game("096-open")
        s1.players.p1.deck = [SETNAKHT, DINO]
        s1.players.p1.hand = [OPEN_BLUE]
        ok(s1, "p1", { type: "castMagic", handIndex: 0 })
        assert(s1.players.p1.hand.includes(SETNAKHT), "BS45-096-e1: 青効果オープンで手札回収")

        const s2 = game("096-mill")
        const gwB = put(s2, "p1", GW_BLUE, 0)
        s2.players.p1.deck = [SETNAKHT, DINO]
        s2.players.p1.hand = [MILL_BLUE]
        ok(s2, "p1", { type: "castMagic", handIndex: 0 })
        assert(s2.players.p1.hand.includes(SETNAKHT) && gwB.cores === 1, "BS45-096-e2: 青効果破棄で回収＋青1色創界神+1コア")

        // フラッシュ：コスト7破壊＋青1色創界神1コアで煌臨時効果持ち破壊
        const s3 = game("096-flash")
        const gwB3 = put(s3, "p1", GW_BLUE, 1)
        put(s3, "p2", SP_C7, 1)
        put(s3, "p2", SP_KOURIN_EFF, 1)
        s3.players.p1.hand = [SETNAKHT]
        ok(s3, "p1", { type: "castMagic", handIndex: 0 })
        assert(s3.players.p2.field.spirits.length === 0 && gwB3.cores === 0, "BS45-096-e3: コスト7破壊＋青1色創界神1コアで煌臨時持ち破壊")

        // コア0なら煌臨時持ちは破壊されない
        const s3Ng = game("096-nocore")
        const gwB0 = put(s3Ng, "p1", GW_BLUE, 0)
        put(s3Ng, "p2", SP_C7, 1)
        put(s3Ng, "p2", SP_KOURIN_EFF, 1)
        s3Ng.players.p1.hand = [SETNAKHT]
        ok(s3Ng, "p1", { type: "castMagic", handIndex: 0 })
        assert(gwB0.cores === 0 && s3Ng.players.p2.field.spirits.length === 1 && s3Ng.players.p2.field.spirits[0]!.cardId === SP_KOURIN_EFF, "BS45-096-e3(コア0): コア0なら後半不発")
    }

    // =========================================================================
    // 9. BS45-RV009 フォレストチャージ（剣獣BP勝ち回復＋Q25586/Q25587 緑創界神の有無）
    // =========================================================================
    console.log("=== 9. BS45-RV009 フォレストチャージ ===")
    {
        const s = game("rv009-ok")
        put(s, "p1", GW_GREEN, 0)
        const kenju = put(s, "p1", SP_KENJU, 1) // BP8000
        const opp = put(s, "p2", SP_C4, 1) // BP4000
        s.players.p1.hand = [FOREST_CHARGE]
        s.players.p2.hand = [END_ATK_MAGIC]
        s.phase = "attack"
        ok(s, "p1", { type: "attack", instanceId: kenju.instanceId })
        ok(s, "p2", { type: "pass" })
        ok(s, "p1", { type: "castMagic", handIndex: 0 })
        ok(s, "p2", { type: "castMagic", handIndex: 0 })
        assert(s.phase === "attack", "BS45-RV009-e1: 緑創界神ありなら相手の効果でアタックステップ終了できない")
        closeFlash(s)
        ok(s, "p2", { type: "block", instanceId: opp.instanceId })
        closeFlash(s)
        assert(s.battle === null, "BS45-RV009-e1: バトル終了")
        assert(kenju.isRested === false, "BS45-RV009-e1: 剣獣がBP勝ちで回復")

        // 「相手のスピリットだけを破壊したとき」：アルティメットに勝っても回復しない
        const sUlt = game("rv009-ultimate")
        const kenjuU = put(sUlt, "p1", SP_KENJU, 1)
        const oppUlt = put(sUlt, "p2", ULT_WEAK, 1)
        sUlt.players.p1.hand = [FOREST_CHARGE]
        sUlt.phase = "attack"
        ok(sUlt, "p1", { type: "attack", instanceId: kenjuU.instanceId })
        ok(sUlt, "p2", { type: "pass" })
        ok(sUlt, "p1", { type: "castMagic", handIndex: 0 })
        closeFlash(sUlt)
        ok(sUlt, "p2", { type: "block", instanceId: oppUlt.instanceId })
        closeFlash(sUlt)
        assert(sUlt.battle === null && sUlt.players.p2.field.ultimates.length === 0, "BS45-RV009-e1: 相手のアルティメットをバトルで破壊した（前提）")
        assert(kenjuU.isRested === true, "BS45-RV009-e1: アルティメットに勝っても回復しない")

        // Q25587（発揮時に緑創界神0→後から緑創界神を置いても終了阻止は付かない）
        const sNg = game("rv009-q25587")
        const kenju2 = put(sNg, "p1", SP_KENJU, 1)
        sNg.players.p1.hand = [FOREST_CHARGE]
        sNg.players.p2.hand = [END_ATK_MAGIC]
        sNg.phase = "attack"
        ok(sNg, "p1", { type: "attack", instanceId: kenju2.instanceId })
        ok(sNg, "p2", { type: "pass" })
        ok(sNg, "p1", { type: "castMagic", handIndex: 0 })
        put(sNg, "p1", GW_GREEN, 0)
        ok(sNg, "p2", { type: "castMagic", handIndex: 0 })
        closeFlash(sNg)
        if (sNg.battle !== null) ok(sNg, "p2", { type: "takeLife" })
        assert(sNg.phase !== "attack" || sNg.turnPlayer !== "p1", "BS45-RV009-e1(Q25587): 発揮時に緑創界神0なら後から置いても終了阻止は付かない")
    }

    // =========================================================================
    // 10. BS45-RV011 アブソリュートゼロ（トリガーカウンター黄/非黄＋フラッシュシンボル0＆黄1色創界神1コアBP-10000破壊）
    // =========================================================================
    console.log("=== 10. BS45-RV011 アブソリュートゼロ ===")
    {
        const s1 = game("rv011-tc-hit", true)
        s1.turnPlayer = "p2"
        const u = put(s1, "p2", UTRIG_ULT, 1)
        s1.players.p1.deck = [SP_Y1, DINO]
        s1.players.p1.hand = [ABS_ZERO]
        s1.phase = "attack"
        ok(s1, "p2", { type: "attack", instanceId: u.instanceId })
        pickYes(s1, "p1")
        drainTarget(s1)
        assert(s1.players.p2.hand.length === 0, "BS45-RV011-e1: 黄ヒットで相手U効果不発揮（2ドローされない）")

        const s1Ng = game("rv011-tc-red", true)
        s1Ng.turnPlayer = "p2"
        const uNg = put(s1Ng, "p2", UTRIG_ULT, 1)
        s1Ng.players.p1.deck = [DINO, DINO]
        s1Ng.players.p1.hand = [ABS_ZERO]
        s1Ng.phase = "attack"
        ok(s1Ng, "p2", { type: "attack", instanceId: uNg.instanceId })
        if (s1Ng.pendingChoice?.kind === "option") {
            pickYes(s1Ng, "p1")
            drainTarget(s1Ng)
        }
        assert(s1Ng.players.p2.hand.length === 2, "BS45-RV011-e1(非黄): 赤ヒットなら不発で相手が2ドロー")

        const s2 = game("rv011-flash")
        const gwY = put(s2, "p1", GW_YELLOW, 1)
        const oppBig = put(s2, "p2", SP_C11, 1)
        put(s2, "p2", SP_C4, 1)
        s2.players.p1.hand = [ABS_ZERO]
        ok(s2, "p1", { type: "castMagic", handIndex: 0 })
        assert(gwY.cores === 0, "BS45-RV011-e2: 黄1色創界神1コアボイド")
        assert(instanceSymbolCount(oppBig) === 0 || s2.players.p2.field.spirits.length === 1, "BS45-RV011-e2: シンボル0＆BP-10000適用")

        const s2Ng = game("rv011-nocore")
        const gwY0 = put(s2Ng, "p1", GW_YELLOW, 0)
        const opp4 = put(s2Ng, "p2", SP_C4, 1)
        s2Ng.players.p1.hand = [ABS_ZERO]
        ok(s2Ng, "p1", { type: "castMagic", handIndex: 0 })
        assert(gwY0.cores === 0 && s2Ng.players.p2.field.spirits.length === 1 && instanceSymbolCount(opp4) === 0 && effectiveBp(s2Ng, "p2", opp4) === 4000, "BS45-RV011-e2(コア0): コア0ならシンボル0のみ")
    }

    // =========================================================================
    // 11. BS45-RV012 インパクトロア（トリガーカウンター青/非青＋フラッシュ2体破壊＆破壊体数ぶん相手創界神コアボイド）
    // =========================================================================
    console.log("=== 11. BS45-RV012 インパクトロア ===")
    {
        const s1 = game("rv012-tc-blue", true)
        s1.turnPlayer = "p2"
        const u = put(s1, "p2", UTRIG_ULT, 1)
        s1.players.p1.deck = [SP_B1, DINO]
        s1.players.p1.hand = [IMPACT_ROAR]
        s1.phase = "attack"
        ok(s1, "p2", { type: "attack", instanceId: u.instanceId })
        pickYes(s1, "p1")
        drainTarget(s1)
        assert(s1.players.p2.field.ultimates.length === 0, "BS45-RV012-e1: 青ヒットでバトル中の相手U破壊")

        const s1Ng = game("rv012-tc-red", true)
        s1Ng.turnPlayer = "p2"
        const uNg = put(s1Ng, "p2", UTRIG_ULT, 1)
        s1Ng.players.p1.deck = [DINO, DINO]
        s1Ng.players.p1.hand = [IMPACT_ROAR]
        s1Ng.phase = "attack"
        ok(s1Ng, "p2", { type: "attack", instanceId: uNg.instanceId })
        if (s1Ng.pendingChoice?.kind === "option") {
            pickYes(s1Ng, "p1")
            drainTarget(s1Ng)
        }
        assert(s1Ng.players.p2.field.ultimates.length === 1, "BS45-RV012-e1(非青): 赤ヒットなら相手Uは破壊されない")

        const s2 = game("rv012-flash-2")
        put(s2, "p2", SP_C4, 1)
        put(s2, "p2", SP_C4, 1)
        const oppGw = put(s2, "p2", APOLLON, 3)
        s2.players.p1.hand = [IMPACT_ROAR]
        ok(s2, "p1", { type: "castMagic", handIndex: 0 })
        assert(s2.players.p2.field.spirits.length === 0 && oppGw.cores === 1, "BS45-RV012-e2: 2体破壊で相手創界神2コアボイド")

        const s2One = game("rv012-flash-1")
        put(s2One, "p2", SP_C4, 1)
        put(s2One, "p2", SP_C5_3LV, 1) // コスト5は対象外
        const oppGw1 = put(s2One, "p2", APOLLON, 3)
        s2One.players.p1.hand = [IMPACT_ROAR]
        ok(s2One, "p1", { type: "castMagic", handIndex: 0 })
        assert(s2One.players.p2.field.spirits.length === 1 && oppGw1.cores === 2, "BS45-RV012-e2: 1体破壊なら1コアのみボイド")
    }

    // =========================================================================
    // 12. BS45-RV001 刀の覇王ムサシード・アシュライガー
    // =========================================================================
    console.log("=== 12. BS45-RV001 刀の覇王ムサシード・アシュライガー ===")
    {
        const s1 = game("rv001-burst")
        s1.turnPlayer = "p2"
        placeBurst(s1, "p1", MUSASHIED)
        const oppAtk = put(s1, "p2", SP_C4, 1)
        s1.phase = "attack"
        ok(s1, "p2", { type: "attack", instanceId: oppAtk.instanceId })
        const musa = s1.players.p1.field.spirits.find((x) => x.cardId === MUSASHIED)
        assert(musa !== undefined, "BS45-RV001-e1: 相手アタック後バーストで無償召喚")
        assert(effectiveBp(s1, "p1", musa!) === 15000, `BS45-RV001-e1: BP+10000（実際: ${effectiveBp(s1, "p1", musa!)}）`)

        const sBlk = game("rv001-block")
        sBlk.turnPlayer = "p2"
        const musaB = put(sBlk, "p1", MUSASHIED, 3) // Lv2
        const oppAtk2 = put(sBlk, "p2", SP_C4, 1)
        put(sBlk, "p2", NEXUS, 1)
        sBlk.phase = "attack"
        ok(sBlk, "p2", { type: "attack", instanceId: oppAtk2.instanceId })
        closeFlash(sBlk)
        ok(sBlk, "p1", { type: "block", instanceId: musaB.instanceId })
        assert(sBlk.players.p2.field.nexuses.length === 0, "BS45-RV001-e3: Lv2ブロック時に相手ネクサス破壊")

        const sAtk = game("rv001-attack")
        const musa3 = put(sAtk, "p1", MUSASHIED, 5) // Lv3
        const ap = put(sAtk, "p1", APOLLON, 2)
        put(sAtk, "p2", NEXUS, 1)
        sAtk.phase = "attack"
        ok(sAtk, "p1", { type: "attack", instanceId: musa3.instanceId })
        assert(sAtk.players.p2.field.nexuses.length === 0, "BS45-RV001-e2: Lv3アタック時に相手ネクサス破壊")
        closeFlash(sAtk)
        ok(sAtk, "p2", { type: "takeLife" })
        assert(sAtk.battle === null, "BS45-RV001-e4/e5: バトル終了")
        assert(sAtk.players.p2.life === 3, `BS45-RV001-e4: バトル終了時に相手ライフ-1（実際: ${sAtk.players.p2.life}）`)
        assert(ap.cores === 1 && musa3.isRested === false, "BS45-RV001-e5: 赤創界神1コアボイドで回復")

        ok(sAtk, "p1", { type: "attack", instanceId: musa3.instanceId })
        closeFlash(sAtk)
        ok(sAtk, "p2", { type: "takeLife" })
        assert(sAtk.players.p2.life === 1 && ap.cores === 1 && musa3.isRested === true, "BS45-RV001-e5(2回目): ターン1回なので2回目は回復しない")

        const sNoCore = game("rv001-nocore")
        const musaNc = put(sNoCore, "p1", MUSASHIED, 5)
        const ap0 = put(sNoCore, "p1", APOLLON, 0)
        sNoCore.phase = "attack"
        ok(sNoCore, "p1", { type: "attack", instanceId: musaNc.instanceId })
        closeFlash(sNoCore)
        ok(sNoCore, "p2", { type: "takeLife" })
        assert(sNoCore.battle === null && ap0.cores === 0 && musaNc.isRested === true, "BS45-RV001-e5(コア0): 赤創界神コア0なら回復しない")
        // 払えなかったときは「ターンに1回」を使っていない：同じターンにコアが置かれてもう一度アタックすれば回復できる
        musaNc.isRested = false
        ap0.cores = 1
        ok(sNoCore, "p1", { type: "attack", instanceId: musaNc.instanceId })
        closeFlash(sNoCore)
        ok(sNoCore, "p2", { type: "takeLife" })
        assert(sNoCore.battle === null && ap0.cores === 0 && musaNc.isRested === false, "BS45-RV001-e5: 払えなかったあとでも、コアがあれば同じターンに回復できる")

        // 相手のアルティメットのアタック後でも発動できる
        const sU = game("rv001-ultimate-burst")
        sU.turnPlayer = "p2"
        placeBurst(sU, "p1", MUSASHIED)
        const atkU = put(sU, "p2", UTRIG_ULT, 3)
        sU.phase = "attack"
        ok(sU, "p2", { type: "attack", instanceId: atkU.instanceId })
        assert(sU.players.p1.field.spirits.some((x) => x.cardId === MUSASHIED), "BS45-RV001-e1: 相手のアルティメットのアタック後にも発動できる")
    }

    // =========================================================================
    // 13. BS45-RV003 リーディング・オリックス（離場＋追加ドローステップ＋Q7405/Q7406）
    // =========================================================================
    console.log("=== 13. BS45-RV003 リーディング・オリックス ===")
    {
        const s1 = game("rv003-leave")
        put(s1, "p1", LEADING_ORYX, 1)
        const arte = put(s1, "p1", ARTEMIS, 0)
        const lolo = put(s1, "p1", LOLO, 0)
        s1.turnPlayer = "p2"
        s1.players.p2.hand = [DESTROY_1_MAGIC]
        ok(s1, "p2", { type: "castMagic", handIndex: 0 })
        assert(arte.cores === 2 && lolo.cores === 0, "BS45-RV003-e1: 相手効果破壊時に白1色創界神のみ+2コア")

        const s1B = game("rv003-battle")
        const oryxB = put(s1B, "p1", LEADING_ORYX, 1)
        const arteB = put(s1B, "p1", ARTEMIS, 0)
        const oppBig = put(s1B, "p2", SP_C5_3LV, 1)
        s1B.phase = "attack"
        ok(s1B, "p1", { type: "attack", instanceId: oryxB.instanceId })
        closeFlash(s1B)
        ok(s1B, "p2", { type: "block", instanceId: oppBig.instanceId })
        closeFlash(s1B)
        assert(s1B.battle === null && s1B.players.p1.field.spirits.length === 0 && arteB.cores === 0, "BS45-RV003-e1(バトル破壊): バトル破壊では不発")

        const s2 = game("rv003-extra")
        put(s2, "p1", LEADING_ORYX, 2)
        put(s2, "p1", LEADING_ORYX, 2)
        const handBefore = s2.players.p1.hand.length
        s2.phase = "attack"
        ok(s2, "p1", { type: "endTurn" })
        assert(s2.players.p1.hand.length === handBefore + 1, `BS45-RV003-e2(Q7406): 2体いても追加ドローは1回のみ（手札増加: ${s2.players.p1.hand.length - handBefore}）`)

        const s2Ng = game("rv003-q7405")
        put(s2Ng, "p1", LEADING_ORYX, 2)
        put(s2Ng, "p1", SP_RW, 1)
        const handNg = s2Ng.players.p1.hand.length
        s2Ng.phase = "attack"
        ok(s2Ng, "p1", { type: "endTurn" })
        assert(s2Ng.players.p1.hand.length === handNg, "BS45-RV003-e2(Q7405): 赤白多色がいると追加ドローステップ不発")
    }

    // =========================================================================
    // 14. BS45-10thX01 究極神皇アルティメット・エグゼ・ティーガ
    // =========================================================================
    console.log("=== 14. BS45-10thX01 究極神皇アルティメット・エグゼ・ティーガ ===")
    {
        const s0 = game("10thx01-cond")
        s0.players.p1.hand = [EXE_TIGA]
        assert(handleAction(s0, "p1", { type: "summon", handIndex: 0 }) !== null, "BS45-10thX01: 赤創界神0では召喚不可")
        put(s0, "p1", APOLLON, 0)
        ok(s0, "p1", { type: "summon", handIndex: 0 })
        assert(s0.players.p1.field.ultimates.some((u) => u.cardId === EXE_TIGA), "BS45-10thX01: 赤創界神ありで召喚可")

        const s = game("10thx01-atk")
        const tiga = put(s, "p1", EXE_TIGA, 3) // Lv4
        const oppSp = put(s, "p2", SP_C4, 1)
        s.players.p2.deck = [DINO, DINO, DINO, DINO]
        s.phase = "attack"
        ok(s, "p1", { type: "attack", instanceId: tiga.instanceId, targetSpiritInstanceId: oppSp.instanceId })
        assert(s.battle?.blockerInstanceId === oppSp.instanceId, "BS45-10thX01-e1: 相手スピリットを指定アタック")
        assert(s.players.p1.hand.length === 2, "BS45-10thX01-e2: 2ヒットで2ドロー")
        assert(s.players.p2.life === 3, `BS45-10thX01-e2: ダブルヒットでシンボル2つぶん相手ライフ-2（実際: ${s.players.p2.life}）`)

        const sLv3 = game("10thx01-lv3")
        const tiga3 = put(sLv3, "p1", EXE_TIGA, 1) // Lv3
        sLv3.players.p2.deck = [DINO, DINO, DINO]
        sLv3.phase = "attack"
        ok(sLv3, "p1", { type: "attack", instanceId: tiga3.instanceId })
        assert(sLv3.players.p1.hand.length === 0 && sLv3.players.p2.life === 5, "BS45-10thX01-e2(Lv3): Lv3ではWUトリガー不発")
    }

    // =========================================================================
    // 15. BS45-CP01 馬神 トッパ（《神託》Q22897＋【神技：4】＋【神域】）
    // =========================================================================
    console.log("=== 15. BS45-CP01 馬神 トッパ ===")
    {
        const s = game("cp01-oracle")
        const tp = put(s, "p1", TOPPA, 0)
        s.players.p1.hand = [SP_C2, SP_C3_KORYU]
        ok(s, "p1", { type: "summon", handIndex: 0 })
        assert(tp.cores === 0, "BS45-CP01(Q22897): コスト2古竜は《神託》対象外")
        ok(s, "p1", { type: "summon", handIndex: 0 })
        assert(tp.cores === 1, "BS45-CP01: コスト3古竜召喚で《神託》+1コア")

        tp.cores = 3
        refreshLevelAsOverrides(s)
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: tp.instanceId, effectId: "BS45-CP01-e1" }) !== null, "BS45-CP01-e1(コア不足): コア3個では【神技：4】不可")
        tp.cores = 8
        refreshLevelAsOverrides(s)
        const h0 = s.players.p1.hand.length
        ok(s, "p1", { type: "activateAbility", instanceId: tp.instanceId, effectId: "BS45-CP01-e1" })
        assert(tp.cores === 4 && s.players.p1.hand.length === h0 + 2, "BS45-CP01-e1: コア4個ボイドで2ドロー")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: tp.instanceId, effectId: "BS45-CP01-e1" }) !== null, "BS45-CP01-e1(2回目): ターン1回のため2回目は不可")

        const sieg = put(s, "p1", SP_SIEG, 1)
        const other = put(s, "p1", SP_C4, 1)
        s.phase = "attack"
        refreshLevelAsOverrides(s)
        assert(countSymbols(s.players.p1, ["red"]) >= 3 && instanceSymbolCount(sieg) === 2, `BS45-CP01-e2: Lv2自分アタックステップでジークのシンボルが2（実際: ${instanceSymbolCount(sieg)}）`)
        assert(instanceSymbolCount(other) === 1, "BS45-CP01-e2: 非ジークは増えない")
        tp.cores = 3
        refreshLevelAsOverrides(s)
        assert(instanceSymbolCount(sieg) === 1, "BS45-CP01-e2(Lv1): Lv1ではシンボル追加なし")
    }

    // =========================================================================
    // 16. BS45-X05 星天使女神イシスター（【界放：2】＋Q19491＋Q19492）
    // =========================================================================
    console.log("=== 16. BS45-X05 星天使女神イシスター ===")
    {
        const s1 = game("x05-gw2", true)
        const isi = put(s1, "p1", ISISTAR, 1)
        const gwY = put(s1, "p1", GW_YELLOW, 2)
        put(s1, "p2", SP_C4, 1)
        put(s1, "p2", SP_C5_3LV, 1)
        s1.phase = "attack"
        ok(s1, "p1", { type: "attack", instanceId: isi.instanceId })
        pickYes(s1, "p1")
        pickMode(s1, "p1", 0)
        if (s1.pendingChoice?.kind === "option") ok(s1, "p1", { type: "resolveChoice", option: "2" })
        drainTarget(s1)
        assert(gwY.cores === 0 && isi.cores === 3, "BS45-X05-e1: 黄創界神から2コア移動")
        assert(s1.players.p2.field.spirits.length === 0 && s1.players.p2.hand.length === 2, "BS45-X05-e1: 相手スピリット2体を手札戻し")
        assert(s1.players.p2.life === 4 && s1.players.p2.trashCores === 1, "BS45-X05-e1: 相手ライフ1を相手トラッシュへ")

        const sQ = game("x05-q19491", true)
        const isiQ = put(sQ, "p1", ISISTAR, 1)
        const gwY1 = put(sQ, "p1", GW_YELLOW, 1)
        put(sQ, "p2", SP_C4, 1)
        sQ.phase = "attack"
        ok(sQ, "p1", { type: "attack", instanceId: isiQ.instanceId })
        pickYes(sQ, "p1")
        if (sQ.pendingChoice?.kind === "option") pickMode(sQ, "p1", 0)
        drainTarget(sQ)
        assert(sQ.pendingChoice === null, "BS45-X05-e1(Q19491): 選択完了")
        assert(gwY1.cores === 0 && isiQ.cores === 2, `BS45-X05-e1(Q19491): 1個だけ自身に移動（gw=${gwY1.cores}, isi=${isiQ.cores}, life=${sQ.players.p1.life}）`)
        assert(sQ.players.p2.field.spirits.length === 1 && sQ.players.p2.life === 5, "BS45-X05-e1(Q19491): 2個置けていないので後続不発")

        const s2 = game("x05-life-lv4", true)
        const isi2 = put(s2, "p1", ISISTAR, 3)
        put(s2, "p2", SP_C4, 1)
        s2.phase = "attack"
        ok(s2, "p1", { type: "attack", instanceId: isi2.instanceId })
        pickYes(s2, "p1")
        if (s2.pendingChoice?.kind === "option") pickMode(s2, "p1", 0)
        drainTarget(s2)
        assert(s2.players.p1.life === 4 && isi2.cores === 4, "BS45-X05-e1(モード2): 自ライフ1コア移動でコア4個（Lv4）")
        assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.life === 4 && s2.players.p2.trashCores === 1, "BS45-X05-e1(モード2): バウンス＆相手ライフ1トラッシュ")
        assert(isi2.isRested === false, "BS45-X05-e2(Q19492): Lv4になり自ライフ減少誘発で回復")
    }

    // =========================================================================
    // 17. BS45-XX01 創神獣ユナイト・ホーン（《煌臨》＋【煌臨中】神託回収＋【界放：1】）
    // =========================================================================
    console.log("=== 17. BS45-XX01 創神獣ユナイト・ホーン ===")
    {
        const s = game("xx01-kourin-oracle")
        enableSoulCore(s)
        const host = put(s, "p1", SP_C3_KORYU, 3)
        s.players.p1.hand = [UNITE_HORN, TOPPA]
        s.players.p1.deck = [SP_C4, SP_C5_3LV, DINO, DINO, DINO]
        ok(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
        const uh = s.players.p1.field.spirits.find((x) => x.cardId === UNITE_HORN)!
        assert(uh !== undefined && (uh.kourinOrigins?.length ?? 0) === 1, "BS45-XX01-e1: コスト3以上へ《煌臨》成功")

        ok(s, "p1", { type: "setNexus", handIndex: 0 })
        assert(s.players.p1.hand.includes(SP_C4) && s.players.p1.hand.includes(SP_C5_3LV) && s.players.p1.hand.includes(DINO), "BS45-XX01-e2: 《神託》でトラッシュに置かれた3枚すべてを手札回収")

        const oppBlocker = put(s, "p2", SP_C4, 1)
        s.phase = "attack"
        s.interactiveTargets = true
        ok(s, "p1", { type: "attack", instanceId: uh.instanceId })
        pickYes(s, "p1")
        if (s.pendingChoice?.kind === "option") pickMode(s, "p1", 0)
        drainTarget(s)
        assert((uh.kourinOrigins?.length ?? 0) === 0, "BS45-XX01-e3(モード1): 煌臨元1枚を破棄")
        assert(canBlock(s, "p2", oppBlocker, "p1", uh) !== null, "BS45-XX01-e3(モード1): ブロックされない")

        const s2 = game("xx01-gw1", true)
        const uh2 = put(s2, "p1", UNITE_HORN, 3)
        const ap2 = put(s2, "p1", APOLLON, 1)
        const oppB2 = put(s2, "p2", SP_C4, 1)
        s2.phase = "attack"
        ok(s2, "p1", { type: "attack", instanceId: uh2.instanceId })
        pickYes(s2, "p1")
        if (s2.pendingChoice?.kind === "option") pickMode(s2, "p1", 0)
        drainTarget(s2)
        assert(ap2.cores === 0 && uh2.cores === 4, "BS45-XX01-e3(モード2): 創界神1コア移動")
        assert(canBlock(s2, "p2", oppB2, "p1", uh2) !== null, "BS45-XX01-e3(モード2): ブロックされない")

        const sNg = game("xx01-nocore")
        const uhNg = put(sNg, "p1", UNITE_HORN, 3)
        put(sNg, "p1", APOLLON, 0)
        const oppBNg = put(sNg, "p2", SP_C4, 1)
        sNg.phase = "attack"
        ok(sNg, "p1", { type: "attack", instanceId: uhNg.instanceId })
        assert(sNg.pendingChoice === null && canBlock(sNg, "p2", oppBNg, "p1", uhNg) === null, "BS45-XX01-e3(コア不足): 煌臨元も創界神コアも無ければブロックされる")
    }

    console.log("すべてのチェックに合格しました 🎉（part2034）")
} finally {
    for (const id of DUMMY_IDS) CARD_DB.delete(id)
}
