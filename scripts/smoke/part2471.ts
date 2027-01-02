// smoke パート2471（BS55 u16 9枚11面：BS55-034/034_B, 035, 036, 041, 042, 043, 044/044_B, 046, 048）
import {
    act,
    assert,
    createGame,
    putOnField,
    resolveAction,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { countSymbols, instColors, nexusEffectsDisabledFor } from "../../shared/rules"
import type { CardData, GameState } from "../../server/src/type"

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const GREEN_SEIHOU = "BS53-X03" // 醒獣王レオ・ジーヴェン（緑・醒皇）
const GREEN_KYOUOU = "BS54-TX03_B" // 凶虎王ジェイ・ガゥル（6色・凶王）
const RED_SEIHOU = "BS52-X01" // 醒龍皇リバーサルドラゴン（赤・醒皇）
const GREEN_MULTI = "BS05-X20" // 大甲帝デスタウロス（紫/緑多色）
const COST4_JUMA = "BS01-062" // ハングリートゥリー（緑・コスト4・樹魔）
const COST3_REIJU = "BS01-036" // シャ・ズー（紫・コスト3・霊獣）
const OWARINO_SEKAI = "SD57-006" // オワリノ世界（ネクサス）
const ROKUTEN_ALLY = "SD57-001" // ロクテンヘイ（スピリット）
const WHITE_MULTI_KIGEN = "BS52-RV007" // 選ばれし探索者アレックス（6色・起幻）
const COST4_KORI = "BS07-033" // 六花の司書長サーガ（白・コスト4・氷姫）
const COST8_KORI = "BS01-096" // 妖機妃ソール（白・コスト8・氷姫）
const YUSHO_ALLY = "BS15-024" // グアン・チョーウン（緑・雄将）
const RED_ULT_SUMMON = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・召喚時持ち）
const ULT_COST7 = "BS24-064" // アルティメット・ケツァルカトル（紫・コスト7）
const SILENT_WALL = "BS01-144" // サイレントウォール（アタックステップ終了マジック）
const DECK: Record<string, number> = { [RED_VANILLA]: 40 }

const TEMP_CARD_IDS: string[] = []
function reg(card: CardData): string {
    if (!CARD_DB.has(card.cardId)) {
        CARD_DB.set(card.cardId, card)
        TEMP_CARD_IDS.push(card.cardId)
    }
    return card.cardId
}

// ---- テスト用仮カード ----
const NO_VOID_CORE_NEXUS = reg({
    cardId: "T2471-NO-VOID-CORE",
    name: "仮コア増加禁止ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2471-NO-VOID-CORE-e1",
            kind: "globalConstraint",
            levels: [1],
            constraint: { type: "noVoidCoreGainByEffect", side: "opponent" },
        },
    ],
})

const OPP_NEXUS_DISABLE = reg({
    cardId: "T2471-NEXUS-DISABLE",
    name: "仮ネクサス無効ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["blue"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2471-NEXUS-DISABLE-e1",
            kind: "nexusEffectsDisabled",
            levels: [1],
            target: "opponentAll",
        },
    ],
})

const OTHER_NEXUS = reg({
    cardId: "T2471-OTHER-NEXUS",
    name: "仮別ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["white"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const WHITE_ONLY_KIGEN = reg({
    cardId: "T2471-WHITE-KIGEN",
    name: "仮白単起幻スピリット",
    type: "spirit",
    colors: ["white"],
    cost: 5,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const OPP_SUMMON_SPIRIT = reg({
    cardId: "T2471-OPP-SUMMON",
    name: "仮召喚時スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2471-OPP-SUMMON-e1",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

const DUMMY_BURST = reg({
    cardId: "T2471-BURST",
    name: "仮バースト",
    type: "magic",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2471-BURST-e1",
            kind: "burst",
            event: "ownLifeDamaged",
            action: { type: "draw", count: 1 },
        },
    ],
})

function setup(interactive = true): GameState {
    const s = createGame("p2471", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK }, "p1", { soulCore: true })
    s.phase = "main"
    s.turnPlayer = "p1"
    s.turn = 2
    s.interactiveTargets = interactive
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 10
    s.players.p2.life = 10
    return s
}

function passBothFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

function finishUnblockedBattle(s: GameState, defenderPid: "p1" | "p2"): void {
    passBothFlash(s)
    if (s.battle && !s.pendingChoice && !s.isFlashTiming) {
        act(s, defenderPid, { type: "takeLife" })
    }
    passBothFlash(s)
}

function pickOption(s: GameState, pid: "p1" | "p2", substr: string): void {
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option", `option 選択待ちであるべき (${substr}, 実際=${pc?.kind})`)
    const found = (pc?.options ?? []).find((o) => o.includes(substr))
    assert(found !== undefined, `選択肢「${substr}」が存在する: ${JSON.stringify(pc?.options)}`)
    const err = act(s, pid, { type: "resolveChoice", option: found! })
    assert(err === null, `option 確定成功 (${substr}): ${err ?? ""}`)
}

function confirmYes(s: GameState, pid: "p1" | "p2"): void {
    pickOption(s, pid, "発動する")
}

function confirmNo(s: GameState, pid: "p1" | "p2"): void {
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option" && pc.optional === true, `任意確認待ちであるべき (実際=${pc?.kind}, optional=${pc?.optional})`)
    const err = act(s, pid, { type: "resolveChoice" })
    assert(err === null, `任意確認の辞退成功: ${err ?? ""}`)
}

function clearChoices(s: GameState, prefer: "yes" | "no" = "yes"): void {
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.orderPick) {
            act(s, pc.pid, { type: "resolveChoice", order: [...pc.orderPick.keys] })
        } else if (pc.kind === "option") {
            const opts = pc.options ?? []
            if (prefer === "no" && pc.optional) {
                act(s, pc.pid, { type: "resolveChoice" })
            } else {
                const chosen =
                    prefer === "no"
                        ? opts.find((o) => o.includes("しない") || o.includes("いいえ") || o.includes("発動しない") || o.includes("転醒しない")) ?? opts[opts.length - 1]!
                        : opts.find((o) => !o.includes("しない") && !o.includes("いいえ")) ?? opts[0]!
                act(s, pc.pid, { type: "resolveChoice", option: chosen })
            }
        } else if (pc.kind === "target") {
            if (prefer === "no" && pc.optional) act(s, pc.pid, { type: "resolveChoice" })
            else act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "card") {
            if (prefer === "no" && pc.optional) act(s, pc.pid, { type: "resolveChoice" })
            else act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        } else {
            break
        }
    }
}

// ============================================================================
// 1. BS55-034 / BS55-034_B ゴマバラ・イーグル / 突風狩人ゴマバラ・イーグル
// ============================================================================
{
    // 1a. 034-e1: 召喚時任意ボイド+1（受諾・辞退・コア増加禁止）
    const s1 = setup(true)
    s1.players.p1.hand = ["BS55-034"]
    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1.pendingChoice?.kind === "option", "034-e1: 召喚時任意確認が出る")
    confirmYes(s1, "p1")
    const eagle1 = s1.players.p1.field.spirits.find((x) => x.cardId === "BS55-034")!
    assert(eagle1.cores === 2, `034-e1: 受諾でコア+1 (got ${eagle1.cores})`)

    const s1b = setup(true)
    s1b.players.p1.hand = ["BS55-034"]
    act(s1b, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1b.pendingChoice?.kind === "option", "034-e1: 辞退テストで確認が出る")
    confirmNo(s1b, "p1")
    const eagle1b = s1b.players.p1.field.spirits.find((x) => x.cardId === "BS55-034")!
    assert(eagle1b.cores === 1, `034-e1: 辞退でコア変化なし (got ${eagle1b.cores})`)

    const s1c = setup(false)
    putOnField(s1c, "p2", NO_VOID_CORE_NEXUS, 0)
    s1c.players.p1.hand = ["BS55-034"]
    act(s1c, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const eagle1c = s1c.players.p1.field.spirits.find((x) => x.cardId === "BS55-034")!
    assert(eagle1c.cores === 1, `034-e1: コア増加禁止中は増えない (got ${eagle1c.cores})`)

    // 1b. 034-e2 (Lv2 【旋風：1】 Q8645) & Lv1不発
    const s2 = setup(true)
    s2.phase = "attack"
    const eLv1 = putOnField(s2, "p1", "BS55-034", 1) // Lv1
    const oppUlt = putOnField(s2, "p2", RED_ULT_SUMMON, 1)
    s2.players.p1.count = 4 // 転醒させない
    act(s2, "p1", { type: "attack", instanceId: eLv1.instanceId })
    assert(!oppUlt.heavyRested && !oppUlt.isRested, "034-e2: Lv1では【旋風：1】不発")

    const s2b = setup(true)
    s2b.phase = "attack"
    const eLv2 = putOnField(s2b, "p1", "BS55-034", 3) // Lv2
    const oppUlt2 = putOnField(s2b, "p2", RED_ULT_SUMMON, 1)
    s2b.players.p1.count = 4 // 転醒させない
    act(s2b, "p1", { type: "attack", instanceId: eLv2.instanceId })
    clearChoices(s2b, "yes")
    assert(oppUlt2.heavyRested === true, "034-e2: Lv2アタック時に相手アルティメットを重疲労させる (Q8645)")

    // 1c. 034 転醒 (Q8642〜Q8644): 自緑1色アタック疲労→転醒→034_B-e1同時配置（緑醒皇○、赤醒皇×）
    const s3 = setup(true)
    s3.phase = "attack"
    s3.players.p1.count = 3
    const e3 = putOnField(s3, "p1", "BS55-034", 2) // Lv1（旋風なし）
    const gSeihou = putOnField(s3, "p1", GREEN_SEIHOU, 1)
    const rSeihou = putOnField(s3, "p1", RED_SEIHOU, 1)
    act(s3, "p1", { type: "attack", instanceId: e3.instanceId })
    assert(s3.pendingChoice?.kind === "option" && (s3.pendingChoice.options ?? []).some((o) => o.includes("転醒")), "034転醒: 自身（緑1色）のアタック疲労で転醒確認が出る (Q8644)")
    pickOption(s3, "p1", "を転醒")
    clearChoices(s3, "yes")
    assert(e3.cardId === "BS55-034_B", "034転醒: 裏返ってBS55-034_Bになる")
    assert(s3.players.p1.count === 4, `034_B: カウント+1 (got ${s3.players.p1.count})`)
    assert(e3.cores === 3, `034_B-e1: 自身にボイド+1 (2->3, got ${e3.cores})`)
    assert(gSeihou.cores === 2, `034_B-e1: 緑の醒皇にボイド+1 (1->2, got ${gSeihou.cores})`)
    assert(rSeihou.cores === 1, `034_B-e1: 緑以外の醒皇には置かれない (got ${rSeihou.cores})`)

    // 034_B-e1: 醒皇不在でも自身に1個置く
    const s3Solo = setup(true)
    s3Solo.phase = "attack"
    s3Solo.players.p1.count = 0
    const eSolo = putOnField(s3Solo, "p1", "BS55-034", 1)
    act(s3Solo, "p1", { type: "attack", instanceId: eSolo.instanceId })
    pickOption(s3Solo, "p1", "を転醒")
    clearChoices(s3Solo, "yes")
    assert(eSolo.cardId === "BS55-034_B" && eSolo.cores === 2, `034_B-e1: 醒皇不在でも自身に+1 (got ${eSolo.cores})`)

    // 034転醒: 相手アルティメットの疲労でも転醒できる / 緑多色自スピリット・カウント4以上では転醒不可
    const s3Opp = setup(true)
    s3Opp.phase = "attack"
    s3Opp.turnPlayer = "p2"
    s3Opp.players.p1.count = 2
    putOnField(s3Opp, "p1", "BS55-034", 1)
    const p2Ult = putOnField(s3Opp, "p2", RED_ULT_SUMMON, 1)
    act(s3Opp, "p2", { type: "attack", instanceId: p2Ult.instanceId })
    assert(s3Opp.pendingChoice?.kind === "option" && s3Opp.pendingChoice.pid === "p1" && (s3Opp.pendingChoice.options ?? []).some((o) => o.includes("転醒")), "034転醒: 相手アルティメットのアタック疲労でも転醒確認が出る")

    const s3Multi = setup(true)
    s3Multi.phase = "attack"
    s3Multi.players.p1.count = 0
    putOnField(s3Multi, "p1", "BS55-034", 1)
    const multi = putOnField(s3Multi, "p1", GREEN_MULTI, 1)
    act(s3Multi, "p1", { type: "attack", instanceId: multi.instanceId })
    assert(!(s3Multi.pendingChoice?.kind === "option" && (s3Multi.pendingChoice.options ?? []).some((o) => o.includes("転醒"))), "034転醒: 自分の緑多色スピリットの疲労では転醒できない")

    const s3Cnt4 = setup(true)
    s3Cnt4.phase = "attack"
    s3Cnt4.players.p1.count = 4
    const eCnt4 = putOnField(s3Cnt4, "p1", "BS55-034", 1)
    act(s3Cnt4, "p1", { type: "attack", instanceId: eCnt4.instanceId })
    assert(s3Cnt4.pendingChoice === null, "034転醒: カウント4以上では転醒できない")

    // 1d. 034_B-e2a / e2b: Lv2自アタックステップ、自身・緑醒皇・緑凶王がそれぞれターン1回任意回復、重複しない、Lv1/非緑は不可
    const s4 = setup(true)
    s4.phase = "attack"
    const b1 = putOnField(s4, "p1", "BS55-034_B", 4) // Lv2
    putOnField(s4, "p1", "BS55-034_B", 4) // 同名2体目（重複しない検証）
    const gS = putOnField(s4, "p1", GREEN_SEIHOU, 1)
    const gK = putOnField(s4, "p1", GREEN_KYOUOU, 1)
    const rS = putOnField(s4, "p1", RED_SEIHOU, 1)

    act(s4, "p1", { type: "attack", instanceId: b1.instanceId })
    assert(s4.pendingChoice?.kind === "option", "034_B-e2a: 自身アタック時に回復確認が出る")
    confirmYes(s4, "p1")
    assert(!b1.isRested, "034_B-e2a: 受諾で自身が回復する")
    finishUnblockedBattle(s4, "p2")
    assert(s4.battle === null, "034_B-e2a: 1回目バトル終了")

    act(s4, "p1", { type: "attack", instanceId: b1.instanceId })
    assert(s4.pendingChoice === null && b1.isRested, "034_B-e2a: 自身の2回目アタックでは回復確認が出ない")
    finishUnblockedBattle(s4, "p2")

    // 緑醒皇アタック（同名2体いても1回のみ回復）
    act(s4, "p1", { type: "attack", instanceId: gS.instanceId })
    clearChoices(s4, "yes")
    assert(!gS.isRested, "034_B-e2b: 緑醒皇が回復する")
    finishUnblockedBattle(s4, "p2")

    act(s4, "p1", { type: "attack", instanceId: gS.instanceId })
    // 緑醒皇自身の効果がある場合はそちらだけ処理、034_Bからは回復しない
    clearChoices(s4, "no")
    assert(gS.isRested, "034_B-e2b: 同名2体いても緑醒皇の2回目アタックでは回復しない（重複しない）")
    finishUnblockedBattle(s4, "p2")

    // 緑凶王アタック→回復する
    act(s4, "p1", { type: "attack", instanceId: gK.instanceId })
    clearChoices(s4, "yes")
    assert(!gK.isRested, "034_B-e2b: 緑凶王が回復する")
    finishUnblockedBattle(s4, "p2")

    // 赤醒皇アタック→回復しない
    act(s4, "p1", { type: "attack", instanceId: rS.instanceId })
    clearChoices(s4, "no")
    assert(rS.isRested, "034_B-e2b: 緑以外の醒皇アタックでは回復しない")

    // Lv1では不発
    const s4Lv1 = setup(true)
    s4Lv1.phase = "attack"
    const bLv1 = putOnField(s4Lv1, "p1", "BS55-034_B", 1) // Lv1
    act(s4Lv1, "p1", { type: "attack", instanceId: bLv1.instanceId })
    assert(s4Lv1.pendingChoice === null && bLv1.isRested, "034_B-e2: Lv1では回復確認が出ない")
}

// ============================================================================
// 2. BS55-035 神産ノ風神シナツヒコ & 3. BS55-036 神産ノ獣ジュモクノリョウケン
// ============================================================================
{
    // 2a. 035-e1: 召喚時 ボイド2個を霊獣/樹魔へ（任意）→その後、手札のコスト4/6霊獣/樹魔を有償召喚（コスト3は不可）
    const s1 = setup(true)
    s1.players.p1.hand = ["BS55-035", COST4_JUMA, COST3_REIJU]
    s1.players.p1.reserve = 15
    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1.pendingChoice?.kind === "option", "035-e1: コア配置の任意確認が出る")
    confirmYes(s1, "p1")
    const shina = s1.players.p1.field.spirits.find((x) => x.cardId === "BS55-035")!
    assert(shina.cores === 3, `035-e1: ボイド2個が置かれる (1->3, got ${shina.cores})`)
    assert(s1.pendingChoice?.kind === "option", "035-e1: 召喚の任意確認が出る")
    const resBeforeSummon = s1.players.p1.reserve
    confirmYes(s1, "p1")
    if (s1.pendingChoice?.kind === "card") {
        assert((s1.pendingChoice.cardIndices ?? []).length === 1, `035-e1: コスト4/6のみ候補 (got ${(s1.pendingChoice.cardIndices ?? []).length})`)
        act(s1, "p1", { type: "resolveChoice", cardIndex: s1.pendingChoice.cardIndices![0]! })
    }
    clearChoices(s1, "yes")
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === COST4_JUMA), "035-e1: コスト4樹魔を召喚できた")
    assert(s1.players.p1.reserve < resBeforeSummon, "035-e1: 通常コスト支払い（有償）で召喚される")
    assert(s1.players.p1.hand.includes(COST3_REIJU), "035-e1: コスト3霊獣は手札に残る")

    // 「その後」：ボイド配置を断っても手札召喚できる
    const s1b = setup(true)
    s1b.players.p1.hand = ["BS55-035", COST4_JUMA]
    s1b.players.p1.reserve = 15
    act(s1b, "p1", { type: "summon", handIndex: 0, cores: 1 })
    confirmNo(s1b, "p1")
    assert(s1b.pendingChoice?.kind === "option", "035-e1(辞退): コア配置を断っても手札召喚の確認が出る")
    confirmYes(s1b, "p1")
    clearChoices(s1b, "yes")
    assert(s1b.players.p1.field.spirits.some((x) => x.cardId === COST4_JUMA), "035-e1(辞退): 「その後」で手札召喚が成立")

    // 2b. 035-e2 (Q8646): Lv2で霊獣/樹魔アタック中、相手のアタックステップ終了マジックが止まる（Lv1・非霊獣/樹魔では止まらない）
    const s2 = setup(false)
    s2.phase = "attack"
    const shinaLv2 = putOnField(s2, "p1", "BS55-035", 3) // Lv2
    s2.players.p2.hand = [SILENT_WALL]
    s2.players.p2.reserve = 10
    act(s2, "p1", { type: "attack", instanceId: shinaLv2.instanceId })
    act(s2, "p2", { type: "castMagic", handIndex: 0 })
    finishUnblockedBattle(s2, "p2")
    assert(s2.phase === "attack", `035-e2: Lv2霊獣/樹魔アタック中は相手のアタックステップ終了効果が止まる (phase=${s2.phase}, Q8646)`)

    const s2Lv1 = setup(false)
    s2Lv1.phase = "attack"
    const shinaLv1 = putOnField(s2Lv1, "p1", "BS55-035", 1) // Lv1
    s2Lv1.players.p2.hand = [SILENT_WALL]
    s2Lv1.players.p2.reserve = 10
    act(s2Lv1, "p1", { type: "attack", instanceId: shinaLv1.instanceId })
    act(s2Lv1, "p2", { type: "castMagic", handIndex: 0 })
    finishUnblockedBattle(s2Lv1, "p2")
    assert(s2Lv1.phase !== "attack", `035-e2: Lv1では相手のアタックステップ終了を止めない (phase=${s2Lv1.phase})`)

    const s2Other = setup(false)
    s2Other.phase = "attack"
    putOnField(s2Other, "p1", "BS55-035", 3) // Lv2
    const nonReiju = putOnField(s2Other, "p1", RED_VANILLA, 1)
    s2Other.players.p2.hand = [SILENT_WALL]
    s2Other.players.p2.reserve = 10
    act(s2Other, "p1", { type: "attack", instanceId: nonReiju.instanceId })
    act(s2Other, "p2", { type: "castMagic", handIndex: 0 })
    finishUnblockedBattle(s2Other, "p2")
    assert(s2Other.phase !== "attack", `035-e2: 霊獣/樹魔以外のアタック中は止めない (phase=${s2Other.phase})`)

    // 3a. 036-e1 & 036-e2: コスト5以上の霊獣/樹魔召喚時に手札から無償召喚＋召喚時相手アルティメット疲労
    const s3 = setup(true)
    s3.players.p1.hand = ["BS55-035", "BS55-036"]
    const oppUlt = putOnField(s3, "p2", RED_ULT_SUMMON, 1)
    act(s3, "p1", { type: "summon", handIndex: 0, cores: 1 })
    for (let i = 0; i < 15 && s3.pendingChoice; i++) {
        const pc = s3.pendingChoice
        if (pc.kind === "option") {
            const opts = pc.options ?? []
            const pick036 = opts.find((o) => o.includes("ジュモクノリョウケン"))
            if (pick036) {
                act(s3, pc.pid, { type: "resolveChoice", option: pick036 })
            } else if (pc.prompt.includes("ジュモクノリョウケン")) {
                act(s3, pc.pid, { type: "resolveChoice", option: opts.find((o) => !o.includes("しない") && !o.includes("いいえ")) ?? opts[0]! })
            } else {
                if (pc.optional) act(s3, pc.pid, { type: "resolveChoice" }); else act(s3, pc.pid, { type: "resolveChoice", option: opts[opts.length - 1]! })
            }
        } else if (pc.kind === "target") {
            act(s3, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else break
    }
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === "BS55-036"), "036-e1: コスト5樹魔召喚時に手札から無償召喚された")
    assert(oppUlt.isRested === true, "036-e2: 召喚時効果で相手アルティメットを疲労させた")

    // 036-e1: コスト4樹魔召喚では誘発しない / トラッシュでは誘発しない
    const s3Low = setup(true)
    s3Low.players.p1.hand = [COST4_JUMA, "BS55-036"]
    act(s3Low, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s3Low.pendingChoice === null, "036-e1: コスト4樹魔の召喚では誘発しない")

    const s3Trash = setup(true)
    s3Trash.players.p1.hand = ["BS55-035"]
    s3Trash.players.p1.trashCards = ["BS55-036"]
    act(s3Trash, "p1", { type: "summon", handIndex: 0, cores: 1 })
    clearChoices(s3Trash, "no")
    assert(!s3Trash.players.p1.field.spirits.some((x) => x.cardId === "BS55-036"), "036-e1: トラッシュからは召喚できない")
}

// ============================================================================
// 4. BS55-041 ロクテン・ブショウ
// ============================================================================
{
    // 4a. 041-e1: 召喚時にボイドから1個を自分のトラッシュに置く
    const s1 = setup(false)
    s1.players.p1.hand = ["BS55-041"]
    s1.players.p1.trashCores = 0
    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    // 支払い3コア + ボイドから1コア = 4コア
    assert(s1.players.p1.trashCores === 4, `041-e1: ボイドからコア1個がトラッシュに置かれる (got ${s1.players.p1.trashCores})`)

    // 4b. 041-e2: 色とシンボルを赤としても扱う（白も残る）
    const roku = s1.players.p1.field.spirits.find((x) => x.cardId === "BS55-041")!
    refreshLevelAsOverrides(s1)
    const cols = instColors(roku)
    assert(cols.includes("white") && cols.includes("red"), `041-e2: 白と赤の両色として扱う (${cols.join(",")})`)
    const redSyms = countSymbols(s1.players.p1, ["red"])
    const whiteSyms = countSymbols(s1.players.p1, ["white"])
    assert(redSyms >= 1 && whiteSyms >= 1, `041-e2: シンボルも赤/白両方数える (red=${redSyms}, white=${whiteSyms})`)

    // 4c. 041-e3: 相手スピリットの効果を受けない（相手マジックは受ける）
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === roku.instanceId), "041-e3: 相手スピリットの効果で破壊されない")
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === roku.instanceId), "041-e3: 相手マジックの効果では破壊される")

    // 4d. 041-e4a / e4b: Lv2で自ロクテンスピリット＆自オワリノ世界が相手ネクサス効果耐性（Lv1・非対象は耐性なし）
    const s2 = setup(false)
    const rLv2 = putOnField(s2, "p1", "BS55-041", 2) // Lv2
    const rAlly = putOnField(s2, "p1", ROKUTEN_ALLY, 1)
    const plain = putOnField(s2, "p1", RED_VANILLA, 1)
    const owari = putOnField(s2, "p1", OWARINO_SEKAI, 0)
    const otherNx = putOnField(s2, "p1", OTHER_NEXUS, 0)
    putOnField(s2, "p2", OPP_NEXUS_DISABLE, 0)
    refreshLevelAsOverrides(s2)

    resolveAction(s2, "p2", null, { type: "destroy", all: true }, undefined, ["blue"], "nexus")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === rLv2.instanceId), "041-e4a: Lv2自身は相手ネクサス効果を受けない")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === rAlly.instanceId), "041-e4a: 味方ロクテンも相手ネクサス効果を受けない")
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === plain.instanceId), "041-e4a: ロクテンを含まない味方は相手ネクサス効果で破壊される")

    assert(!nexusEffectsDisabledFor(s2, "p1", owari), "041-e4b: オワリノ世界は相手ネクサスの無効化を受けない")
    assert(nexusEffectsDisabledFor(s2, "p1", otherNx), "041-e4b: オワリノ世界以外のネクサスは無効化を受ける")
    resolveAction(s2, "p2", null, { type: "destroy", nexus: "only", all: true }, undefined, ["blue"], "nexus")
    assert(s2.players.p1.field.nexuses.some((x) => x.instanceId === owari.instanceId), "041-e4b: オワリノ世界は相手ネクサス効果で破壊されない")
    assert(!s2.players.p1.field.nexuses.some((x) => x.instanceId === otherNx.instanceId), "041-e4b: 別ネクサスは相手ネクサス効果で破壊される")

    // Lv1では耐性付与されない
    const s2Lv1 = setup(false)
    const rLv1 = putOnField(s2Lv1, "p1", "BS55-041", 1) // Lv1
    const owariLv1 = putOnField(s2Lv1, "p1", OWARINO_SEKAI, 0)
    refreshLevelAsOverrides(s2Lv1)
    resolveAction(s2Lv1, "p2", null, { type: "destroy", all: true }, undefined, ["blue"], "nexus")
    assert(!s2Lv1.players.p1.field.spirits.some((x) => x.instanceId === rLv1.instanceId), "041-e4a: Lv1では相手ネクサス耐性が効かない")
    resolveAction(s2Lv1, "p2", null, { type: "destroy", nexus: "only", all: true }, undefined, ["blue"], "nexus")
    assert(!s2Lv1.players.p1.field.nexuses.some((x) => x.instanceId === owariLv1.instanceId), "041-e4b: Lv1ではオワリノ世界に耐性が効かない")
}

// ============================================================================
// 5. BS55-042 神機賢者クヴァシル
// ============================================================================
{
    // 5a. 042-e1 (Q8652): 手札5枚以下で手札耐性（ネクサス含む）、7枚から同時3枚破棄は3枚全部破棄されたあと4枚で耐性有効
    const s1 = setup(false)
    putOnField(s1, "p1", "BS55-042", 1)
    s1.players.p1.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA] // 5枚
    resolveAction(s1, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["blue"], "nexus")
    assert(s1.players.p1.hand.length === 5, `042-e1: 手札5枚以下なら相手ネクサス効果でも破棄されない (got ${s1.players.p1.hand.length})`)

    const s1Q = setup(false)
    putOnField(s1Q, "p1", "BS55-042", 1)
    s1Q.players.p1.hand = Array(7).fill(RED_VANILLA) // 7枚
    resolveAction(s1Q, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 3 }, undefined, ["blue"], "spirit")
    assert(s1Q.players.p1.hand.length === 4, `042-e1(Q8652): 7枚から3枚同時破棄は途中で止まらず4枚になる (got ${s1Q.players.p1.hand.length})`)
    resolveAction(s1Q, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["blue"], "spirit")
    assert(s1Q.players.p1.hand.length === 4, `042-e1(Q8652): 4枚になった後は耐性が有効になり破棄されない (got ${s1Q.players.p1.hand.length})`)

    // 5b. 042-e2: 相手アタックステップ、相手スピリットのアタックで回復（アルティメットでは回復しない）
    const s2 = setup(false)
    s2.phase = "attack"
    s2.turnPlayer = "p2"
    const kva = putOnField(s2, "p1", "BS55-042", 1)
    kva.isRested = true
    const oppUlt = putOnField(s2, "p2", RED_ULT_SUMMON, 1)
    act(s2, "p2", { type: "attack", instanceId: oppUlt.instanceId })
    assert(kva.isRested === true, "042-e2: 相手アルティメットのアタックでは回復しない")
    finishUnblockedBattle(s2, "p1")

    const oppSp = putOnField(s2, "p2", RED_VANILLA, 1)
    act(s2, "p2", { type: "attack", instanceId: oppSp.instanceId })
    assert(!(kva.isRested as boolean), "042-e2: 相手スピリットのアタックで回復する")

    // 5c. 042-e3: Lv2相手による破壊時、白1色起幻スピリットを1コスト支払いで召喚（白多色不可・Lv1不可・自破壊不可）
    const s3 = setup(true)
    const kva2 = putOnField(s3, "p1", "BS55-042", 3) // Lv2
    s3.players.p1.hand = [WHITE_ONLY_KIGEN, WHITE_MULTI_KIGEN]
    s3.players.p1.reserve = 5
    resolveAction(s3, "p2", null, { type: "destroy", count: 1 }, kva2.instanceId, ["red"], "spirit")
    assert(s3.pendingChoice?.kind === "option", "042-e3: Lv2相手破壊時に召喚確認が出る")
    const resBefore = s3.players.p1.reserve
    confirmYes(s3, "p1")
    if (s3.pendingChoice?.kind === "card") {
        assert((s3.pendingChoice.cardIndices ?? []).length === 1, `042-e3: 白1色起幻のみ候補 (got ${(s3.pendingChoice.cardIndices ?? []).length})`)
        act(s3, "p1", { type: "resolveChoice", cardIndex: s3.pendingChoice.cardIndices![0]! })
    }
    clearChoices(s3, "yes")
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === WHITE_ONLY_KIGEN), "042-e3: 白1色起幻が召喚された")
    assert(s3.players.p1.reserve === resBefore + 3 - 2, `042-e3: 固定1コスト＋維持1コア支払い (before=${resBefore}, after=${s3.players.p1.reserve})`)
    assert(s3.players.p1.hand.includes(WHITE_MULTI_KIGEN), "042-e3: 白多色起幻は選ばれず手札に残る")

    // Lv1・自効果破壊では不発
    const s3Lv1 = setup(true)
    const kvaLv1 = putOnField(s3Lv1, "p1", "BS55-042", 1)
    s3Lv1.players.p1.hand = [WHITE_ONLY_KIGEN]
    resolveAction(s3Lv1, "p2", null, { type: "destroy", count: 1 }, kvaLv1.instanceId, ["red"], "spirit")
    assert(s3Lv1.pendingChoice === null, "042-e3: Lv1では不発")

    const s3Self = setup(true)
    const kvaSelf = putOnField(s3Self, "p1", "BS55-042", 3)
    s3Self.players.p1.hand = [WHITE_ONLY_KIGEN]
    resolveAction(s3Self, "p1", null, { type: "destroy", side: "own", count: 1 }, kvaSelf.instanceId, ["red"], "spirit")
    assert(s3Self.pendingChoice === null, "042-e3: 自分の効果での破壊では不発")
}

// ============================================================================
// 6. BS55-043 妖星機兵グラジストン
// ============================================================================
{
    // 6a. 043-e1 (Q8653): 自スピリットすべてに【重装甲：赤】（赤スピリット/マジック防ぐ、赤アルティメットは防げない）
    // 6b. 043-e2: Lv2-3 自身は相手アルティメット効果を受けない（Lv1は受ける）
    const s1 = setup(false)
    const glad = putOnField(s1, "p1", "BS55-043", 3) // Lv2
    const ally = putOnField(s1, "p1", RED_VANILLA, 1)
    refreshLevelAsOverrides(s1)
    resolveAction(s1, "p2", null, { type: "destroy", all: true }, undefined, ["red"], "magic")
    assert(s1.players.p1.field.spirits.length === 2, "043-e1: 【重装甲：赤】で自身と味方が赤マジックを防ぐ (Q8653)")

    resolveAction(s1, "p2", null, { type: "destroy", all: true }, undefined, ["red"], "ultimate")
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === glad.instanceId), "043-e2: Lv2自身は相手アルティメット効果を防ぐ")
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === ally.instanceId), "043-e1: 【重装甲：赤】だけでは相手赤アルティメットを防げない")

    const s2 = setup(false)
    const gladLv1 = putOnField(s2, "p1", "BS55-043", 1) // Lv1
    refreshLevelAsOverrides(s2)
    resolveAction(s2, "p2", null, { type: "destroy", all: true }, undefined, ["red"], "ultimate")
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === gladLv1.instanceId), "043-e2: Lv1自身は相手アルティメット効果を受ける")
}

// ============================================================================
// 7. BS55-044 / BS55-044_B 氷刃姫プリヘーリア / 大氷斧の姫君プリヘーリア
// ============================================================================
{
    // 7a. 044-e1 (Q8656): Lv1-2 【重装甲：赤/紫】
    const s1 = setup(false)
    const pri = putOnField(s1, "p1", "BS55-044", 1)
    refreshLevelAsOverrides(s1)
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 }, pri.instanceId, ["red"], "spirit")
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 }, pri.instanceId, ["purple"], "magic")
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === pri.instanceId), "044-e1: 【重装甲：赤/紫】で赤/紫効果を防ぐ (Q8656)")
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 }, pri.instanceId, ["white"], "magic")
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === pri.instanceId), "044-e1: 白マジックでは破壊される")

    // 7b. 044-e2a & e2b (Q8658): Lv2アタック/ブロック時共有ターン1回、ボイド+1は強制・回復は任意（回復を断ってもコア増＋ターン1回消費）
    const s2 = setup(true)
    s2.phase = "attack"
    s2.players.p1.count = 4 // 転醒させない
    const pri2 = putOnField(s2, "p1", "BS55-044", 2) // Lv2
    act(s2, "p1", { type: "attack", instanceId: pri2.instanceId })
    assert(pri2.cores === 3, `044-e2a: ボイド+1は強制で先に置かれる (2->3, got ${pri2.cores}, Q8658)`)
    assert(s2.pendingChoice?.kind === "option", "044-e2a: 回復のみ任意確認が出る (Q8658)")
    confirmNo(s2, "p1") // 回復を断る
    assert(pri2.isRested === true && pri2.cores === 3, "044-e2a: 回復辞退でもコア+1は維持")
    finishUnblockedBattle(s2, "p2")
    pri2.isRested = false
    act(s2, "p1", { type: "attack", instanceId: pri2.instanceId })
    assert(pri2.cores === 3 && s2.pendingChoice === null, "044-e2a: 回復辞退でもターン1回を消費済みのため2回目は発動しない (Q8658)")

    // ブロック時 (044-e2b) でも発動してコア+1＆回復できる
    const s2Blk = setup(true)
    s2Blk.phase = "attack"
    s2Blk.turnPlayer = "p2"
    const priBlk = putOnField(s2Blk, "p1", "BS55-044", 2) // Lv2
    const oppAtk = putOnField(s2Blk, "p2", RED_VANILLA, 1)
    act(s2Blk, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    passBothFlash(s2Blk)
    act(s2Blk, "p1", { type: "block", instanceId: priBlk.instanceId })
    assert(priBlk.cores === 3, `044-e2b: ブロック時にもボイド+1 (2->3, got ${priBlk.cores})`)
    assert(s2Blk.pendingChoice?.kind === "option", "044-e2b: ブロック時に回復確認が出る")
    confirmYes(s2Blk, "p1")
    assert(priBlk.isRested === false, "044-e2b: ブロック時に回復した")

    // 7c. 044 転醒 + 044_B-e1a (転醒時バースト破棄→同ターンアタック時はターン1回消費済み)
    const s3 = setup(true)
    s3.phase = "attack"
    s3.players.p1.count = 3
    const pri3 = putOnField(s3, "p1", "BS55-044", 2) // Lv2
    const kori5 = putOnField(s3, "p1", COST8_KORI, 1)
    const oppSp3 = putOnField(s3, "p2", RED_VANILLA, 1)
    s3.players.p2.burst = DUMMY_BURST
    act(s3, "p1", { type: "attack", instanceId: kori5.instanceId })
    assert(s3.pendingChoice?.kind === "option" && (s3.pendingChoice.options ?? []).some((o) => o.includes("転醒")), "044転醒: コスト5以上の氷姫アタックで転醒確認が出る")
    pickOption(s3, "p1", "を転醒")
    clearChoices(s3, "yes")
    assert(pri3.cardId === "BS55-044_B", "044転醒: BS55-044_Bに裏返る")
    assert(s3.players.p1.count === 4, "044_B: カウント+1")
    assert(s3.players.p2.burst === null, "044_B-e1a: 転醒時に相手バーストを破棄した")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === oppSp3.instanceId), "044_B-e1a: バースト破棄成功時はデッキ下戻しは起きない")
    finishUnblockedBattle(s3, "p2")
    act(s3, "p1", { type: "attack", instanceId: pri3.instanceId })
    clearChoices(s3, "yes")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === oppSp3.instanceId), "044_B-e1b: 同ターン転醒時で消費済みならアタック時は不発")

    // 044転醒: コスト4氷姫アタックでは不可
    const s3Low = setup(true)
    s3Low.phase = "attack"
    s3Low.players.p1.count = 0
    putOnField(s3Low, "p1", "BS55-044", 1)
    const kori4 = putOnField(s3Low, "p1", COST4_KORI, 1)
    act(s3Low, "p1", { type: "attack", instanceId: kori4.instanceId })
    assert(!(s3Low.pendingChoice?.kind === "option" && (s3Low.pendingChoice.options ?? []).some((o) => o.includes("転醒"))), "044転醒: コスト4氷姫のアタックでは転醒不可")

    // 7d. 044_B-e1b (Q8657): バースト無しでアタック時→相手アルティメットをデッキ下に戻す
    const s4 = setup(false)
    s4.phase = "attack"
    const priB = putOnField(s4, "p1", "BS55-044_B", 2) // Lv2
    const oppUltB = putOnField(s4, "p2", RED_ULT_SUMMON, 1)
    s4.players.p2.burst = null
    act(s4, "p1", { type: "attack", instanceId: priB.instanceId })
    assert(!s4.players.p2.field.ultimates.some((x) => x.instanceId === oppUltB.instanceId), "044_B-e1b(Q8657): バースト不在時は相手アルティメットをデッキ下に戻す")
    assert(s4.players.p2.deck[s4.players.p2.deck.length - 1] === RED_ULT_SUMMON, "044_B-e1b(Q8657): デッキの下に戻っている")

    // 7e. 044_B-e2: Lv2-3で自氷姫すべてに【重装甲：赤/紫】（非氷姫は不可、Lv1は不可）
    const s5 = setup(false)
    const priB2 = putOnField(s5, "p1", "BS55-044_B", 2) // Lv2
    const koriAlly = putOnField(s5, "p1", COST4_KORI, 1)
    const plainAlly = putOnField(s5, "p1", RED_VANILLA, 1)
    refreshLevelAsOverrides(s5)
    resolveAction(s5, "p2", null, { type: "destroy", all: true }, undefined, ["red"], "magic")
    assert(s5.players.p1.field.spirits.some((x) => x.instanceId === priB2.instanceId), "044_B-e2: 自身に【重装甲：赤/紫】")
    assert(s5.players.p1.field.spirits.some((x) => x.instanceId === koriAlly.instanceId), "044_B-e2: 味方氷姫に【重装甲：赤/紫】")
    assert(!s5.players.p1.field.spirits.some((x) => x.instanceId === plainAlly.instanceId), "044_B-e2: 氷姫以外には付与されない")
}

// ============================================================================
// 8. BS55-046 猟神機アルテミックハウンド
// ============================================================================
{
    // 8a. 046-e1 (Q8659): Lv1-3 【重装甲：紫/白/青】
    const s1 = setup(false)
    const hound = putOnField(s1, "p1", "BS55-046", 1)
    refreshLevelAsOverrides(s1)
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 }, hound.instanceId, ["purple"], "spirit")
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 }, hound.instanceId, ["white"], "magic")
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 }, hound.instanceId, ["blue"], "nexus")
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === hound.instanceId), "046-e1: 【重装甲：紫/白/青】で防ぐ (Q8659)")
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 }, hound.instanceId, ["red"], "magic")
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === hound.instanceId), "046-e1: 赤マジックでは破壊される")

    // 8b. 046-e2: Lv2-3 相手スピリット/アルティメットのアタックごとにボイド+1＆回復（回数制限なし）、Lv1は不発、コア増加禁止でも回復は実行
    const s2 = setup(false)
    s2.phase = "attack"
    s2.turnPlayer = "p2"
    const hLv2 = putOnField(s2, "p1", "BS55-046", 2) // Lv2
    hLv2.isRested = true
    const oppSp = putOnField(s2, "p2", RED_VANILLA, 1)
    const oppUlt = putOnField(s2, "p2", RED_ULT_SUMMON, 1)

    act(s2, "p2", { type: "attack", instanceId: oppSp.instanceId })
    assert(hLv2.cores === 3 && !hLv2.isRested, `046-e2: 相手スピリットアタックで+1＆回復 (cores=${hLv2.cores}, rested=${hLv2.isRested})`)
    finishUnblockedBattle(s2, "p1")

    hLv2.isRested = true
    act(s2, "p2", { type: "attack", instanceId: oppUlt.instanceId })
    assert(hLv2.cores === 4 && !hLv2.isRested, `046-e2: 相手アルティメットアタックでも+1＆回復・回数制限なし (cores=${hLv2.cores}, rested=${hLv2.isRested})`)

    // コア増加禁止下でも回復は実行される
    const s2Block = setup(false)
    s2Block.phase = "attack"
    s2Block.turnPlayer = "p2"
    const hBlk = putOnField(s2Block, "p1", "BS55-046", 2)
    hBlk.isRested = true
    putOnField(s2Block, "p2", NO_VOID_CORE_NEXUS, 0)
    const oppSpB = putOnField(s2Block, "p2", RED_VANILLA, 1)
    act(s2Block, "p2", { type: "attack", instanceId: oppSpB.instanceId })
    assert(hBlk.cores === 2 && !hBlk.isRested, `046-e2: コア増加禁止でも回復は実行 (cores=${hBlk.cores}, rested=${hBlk.isRested})`)

    // Lv1では不発
    const s2Lv1 = setup(false)
    s2Lv1.phase = "attack"
    s2Lv1.turnPlayer = "p2"
    const hLv1 = putOnField(s2Lv1, "p1", "BS55-046", 1)
    hLv1.isRested = true
    const oppSp1 = putOnField(s2Lv1, "p2", RED_VANILLA, 1)
    act(s2Lv1, "p2", { type: "attack", instanceId: oppSp1.instanceId })
    assert(hLv1.cores === 1 && hLv1.isRested, "046-e2: Lv1では不発")
}

// ============================================================================
// 9. BS55-048 永遠の覇王ミブロック・ガムシン
// ============================================================================
{
    // 9a. 048-e1 (Q8663): 相手スピリット召喚時発揮後に発動→コスト6以下の相手スピリット/アルティメットすべてをデッキ下に戻し無償召喚（コスト7以上は残る）
    const s1 = setup(true)
    s1.turnPlayer = "p2"
    s1.players.p1.burst = "BS55-048"
    s1.players.p2.hand = [OPP_SUMMON_SPIRIT]
    const oppLowUlt = putOnField(s1, "p2", RED_ULT_SUMMON, 1) // cost 4
    const oppHighUlt = putOnField(s1, "p2", ULT_COST7, 1) // cost 7
    act(s1, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1.pendingChoice?.kind === "option" && s1.pendingChoice.pid === "p1", "048-e1: 相手スピリット召喚時発揮後にバースト確認が出る (Q8663)")
    clearChoices(s1, "yes")
    assert(!s1.players.p2.field.spirits.some((x) => x.cardId === OPP_SUMMON_SPIRIT), "048-e1: コスト3スピリットがデッキ下に戻った")
    assert(!s1.players.p2.field.ultimates.some((x) => x.instanceId === oppLowUlt.instanceId), "048-e1: コスト4アルティメットがデッキ下に戻った")
    assert(s1.players.p2.field.ultimates.some((x) => x.instanceId === oppHighUlt.instanceId), "048-e1: コスト7アルティメットは場に残る")
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === "BS55-048"), "048-e1: ガムシンが無償召喚された")

    // 相手アルティメット召喚時発揮後にも発動する
    const s1Ult = setup(true)
    s1Ult.turnPlayer = "p2"
    s1Ult.players.p1.burst = "BS55-048"
    s1Ult.players.p2.hand = [RED_ULT_SUMMON]
    putOnField(s1Ult, "p2", RED_VANILLA, 1) // アルティメット召喚条件の赤スピリット
    act(s1Ult, "p2", { type: "summon", handIndex: 0, cores: 1 })
    let sawBurst = false
    for (let i = 0; i < 10 && s1Ult.pendingChoice; i++) {
        if (s1Ult.pendingChoice.kind === "option" && s1Ult.pendingChoice.pid === "p1") {
            sawBurst = true
        }
        clearChoices(s1Ult, "yes")
    }
    assert(sawBurst, "048-e1: 相手アルティメット召喚時発揮後にも発動する")
    assert(s1Ult.players.p1.field.spirits.some((x) => x.cardId === "BS55-048"), "048-e1: アルティメット召喚時後にも無償召喚された")

    // 9b. 048-e2 (Q8664): Lv2-3で自覇皇/雄将すべてに【重装甲：紫/白】（非該当・Lv1は不可）
    const s2 = setup(false)
    const gam = putOnField(s2, "p1", "BS55-048", 2) // Lv2（覇皇）
    const yusho = putOnField(s2, "p1", YUSHO_ALLY, 1) // 雄将
    const plain = putOnField(s2, "p1", RED_VANILLA, 1)
    refreshLevelAsOverrides(s2)
    resolveAction(s2, "p2", null, { type: "destroy", all: true }, undefined, ["purple"], "magic")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === gam.instanceId), "048-e2: 自身（覇皇）に【重装甲：紫/白】 (Q8664)")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === yusho.instanceId), "048-e2: 味方（雄将）に【重装甲：紫/白】 (Q8664)")
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === plain.instanceId), "048-e2: 覇皇/雄将以外には付与されない")

    const s2Lv1 = setup(false)
    const gamLv1 = putOnField(s2Lv1, "p1", "BS55-048", 1) // Lv1
    refreshLevelAsOverrides(s2Lv1)
    resolveAction(s2Lv1, "p2", null, { type: "destroy", all: true }, undefined, ["white"], "magic")
    assert(!s2Lv1.players.p1.field.spirits.some((x) => x.instanceId === gamLv1.instanceId), "048-e2: Lv1では付与されない")
}

// テスト用仮カードを後片付け
for (const id of TEMP_CARD_IDS) CARD_DB.delete(id)
console.log("part2471 OK (BS55 u16 9枚11面)")
