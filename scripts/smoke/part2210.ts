// smoke パート2210（BS48 u08：BS48-X01・BS48-X05・BS48-RV008 と部品 FW1-15・FW1-18・FW1-19）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    giveBp,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { instanceSymbolMarks } from "../../shared/rules/symbols"

setCardLookup(getCard)

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

const X01 = "BS48-X01" // 創聖神龍ジェネレイタードラゴン・ゼロ（赤・コスト7・創造）
const X05 = "BS48-X05" // 神華聖霊アプロ・ウラニアー（黄・コスト6・Lv2コア3）
const RV008 = "BS48-RV008" // グリムリーパー（紫・マジック・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const AVATAR_Y = "BS49-007" // アバタードラゴン・イエロー（赤・コスト4・創造・openedBy→tegamoto）
const GW_RED = "BS48-X08" // 創造の創界神ブラフマー（赤・創界神）
const GW_PURPLE = "BS48-X09" // 破壊の創界神シヴァ（紫1色・創界神）
const GW_YELLOW = "BS46-X12" // 創界神ラー（黄・創界神）
const GW_SIX = "BS44-XX02" // 創界神ロロ（6色・創界神）
const FIELD_MAGIC = "BS48-092" // プリムローズフィールド（黄・マジック）
const ARMOR_PURPLE = "BS02-045" // Lv1【装甲：紫】

// テスト用の系統：「創造」スピリット（召喚時に自分スピリット4体以上なら1ドロー：同時召喚の解決順を検証）
const SOZO_DRAW = "TEST-U08-SOZO-DRAW"
const SOZO_COST2 = "TEST-U08-SOZO-C2"
const SOZO_HIGH = "TEST-U08-SOZO-HIGH"
const GW_DUAL_PR = "TEST-U08-GW-PR"
const BP15K = "TEST-U08-BP15K"
const BP16K = "TEST-U08-BP16K"
const BP8K = "TEST-U08-BP8K"

registerCard({
    cardId: SOZO_DRAW,
    name: "テスト創造ドロー",
    type: "spirit",
    colors: ["red"],
    cost: 1,
    reduction: [],
    family: ["創造"],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv1『このスピリットの召喚時』他の自分のスピリットが3体以上のとき、自分はデッキから1枚ドローする。",
    effects: [
        {
            id: "TEST-U08-SOZO-DRAW-e1",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: {
                type: "if",
                cond: { count: "ownOtherSpirits", atLeast: 3 },
                then: { type: "draw", count: 1 },
            },
        },
    ],
})

registerCard({
    cardId: SOZO_COST2,
    name: "テスト創造コスト2",
    type: "spirit",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: ["創造"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: SOZO_HIGH,
    name: "テスト創造高コスト",
    type: "spirit",
    colors: ["red"],
    cost: 9,
    reduction: [],
    family: ["創造"],
    levels: [{ level: 1, cores: 1, bp: 8000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: GW_DUAL_PR,
    name: "テスト紫赤創界神",
    type: "nexus",
    colors: ["purple", "red"],
    cost: 2,
    reduction: [],
    family: ["創界神"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["god"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    nexusKind: "grandwalker",
    oracle: { targets: [], limit: null },
    coreLimit: null,
    effects: [],
})

registerCard({
    cardId: BP15K,
    name: "テストBP15000",
    type: "spirit",
    colors: ["red"],
    cost: 5,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 15000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: BP16K,
    name: "テストBP16000",
    type: "spirit",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 16000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: BP8K,
    name: "テストBP8000",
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
    effect: "",
    effects: [],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X01).name === "創聖神龍ジェネレイタードラゴン・ゼロ" && getCard(X01).cost === 7, "BS48-X01は創聖神龍ジェネレイタードラゴン・ゼロ")
    assert(getCard(X05).name === "神華聖霊アプロ・ウラニアー" && getCard(X05).cost === 6, "BS48-X05は神華聖霊アプロ・ウラニアー")
    assert(getCard(RV008).name === "グリムリーパー" && getCard(RV008).type === "magic", "BS48-RV008はグリムリーパー")
    assert(getCard(AVATAR_Y).name === "アバタードラゴン・イエロー" && (getCard(AVATAR_Y).family ?? []).includes("創造"), "BS49-007は創造持ち")
    assert(getCard(GW_RED).nexusKind === "grandwalker" && getCard(GW_RED).colors.includes("red"), "BS48-X08は赤創界神")
    assert(getCard(GW_PURPLE).nexusKind === "grandwalker" && getCard(GW_PURPLE).colors.length === 1 && getCard(GW_PURPLE).colors[0] === "purple", "BS48-X09は紫1色創界神")
    assert(getCard(GW_YELLOW).nexusKind === "grandwalker" && getCard(GW_YELLOW).colors.includes("yellow"), "BS46-X12は黄創界神")
    assert(getCard(GW_SIX).nexusKind === "grandwalker" && getCard(GW_SIX).colors.length === 6, "BS44-XX02は6色創界神")
    assert(getCard(FIELD_MAGIC).type === "magic", "BS48-092はマジック")
    assert(getCard(ARMOR_PURPLE).type === "spirit", "BS02-045は紫装甲スピリット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).nexusKind === "grandwalker") {
        s.players[pid].field.grandwalkers.push(inst)
    } else {
        s.players[pid].field.nexuses.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

function putFieldMagic(s: GameState, pid: PlayerId, cardId: string, isRested = false) {
    const inst = createInstance(cardId, s.turn, 0)
    inst.isRested = isRested
    s.players[pid].field.magics.push(inst)
    return inst
}

function toAttackStep(s: GameState): void {
    const err = handleAction(s, "p1", { type: "nextPhase" })
    assert(err === null && s.phase === "attack", `アタックステップへ進める（phase=${s.phase}, err=${err}）`)
}

function pickOptionMatching(s: GameState, pid: PlayerId, predicate: (opt: string) => boolean, label: string): void {
    const pc = s.pendingChoice
    assert(pc?.kind === "option" && (pc.options?.length ?? 0) > 0, `${label}: option待ちのはず（実際: ${pc?.kind} / prompt=${pc?.prompt}）`)
    const opt = pc!.options!.find(predicate)
    assert(opt !== undefined, `${label}: 該当選択肢が見つかるはず（options=${JSON.stringify(pc!.options)}）`)
    const err = handleAction(s, pid, { type: "resolveChoice", option: opt! })
    assert(err === null, `${label}: 選択が成立する（err=${err}）`)
}

function confirmYes(s: GameState, pid: PlayerId, label: string): void {
    const pc = s.pendingChoice
    assert(pc?.kind === "option" && (pc.options?.length ?? 0) >= 1, `${label}: 確認待ちのはず（実際: ${pc?.kind} / prompt=${pc?.prompt}）`)
    const err = handleAction(s, pid, { type: "resolveChoice", option: pc!.options![0]! })
    assert(err === null, `${label}: 承認が成立する（err=${err}）`)
}

function skipChoice(s: GameState, pid: PlayerId, label: string): void {
    const pc = s.pendingChoice
    assert(pc !== null && pc.optional === true, `${label}: スキップ可能な選択待ちのはず（kind=${pc?.kind}, optional=${pc?.optional}）`)
    const err = handleAction(s, pid, { type: "resolveChoice" })
    assert(err === null, `${label}: スキップが成立する（err=${err}）`)
}

// ============================================================
// 1. BS48-X01 e1：手札/手元の「創造」0〜3枚をデッキ上へ戻す→1枚以上ならBP15000以下破壊
// ============================================================
console.log("=== 1a. BS48-X01 e1: 手札＋手元から好きな順で戻し、戻した後に相手BP15000以下を破壊 ===")
{
    const s = game("x01-e1-ok", true)
    const x01 = putSpirit(s, "p1", X01, 2)
    s.players.p1.hand = [SOZO_DRAW, VANILLA]
    s.players.p1.tegamoto = [SOZO_COST2]
    const opp15 = putSpirit(s, "p2", BP15K, 1)
    const opp15b = putSpirit(s, "p2", BP15K, 1)
    const opp16 = putSpirit(s, "p2", BP16K, 1)

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "アタック宣言が成功する")

    // X01 は e1 と e2 が同時誘発するので、まず e1（手札/手元を戻す）を選ぶ
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => !o.includes("創聖"), "e1を選択")
    }

    // 手札/手元の「創造」カード選択（VANILLAは候補に含まれない）
    assert(s.pendingChoice?.kind === "option", `戻すカード選択待ち（実際: ${s.pendingChoice?.kind} / prompt=${s.pendingChoice?.prompt}）`)
    assert(s.pendingChoice!.options!.length === 2, `創造2枚だけが候補（実際: ${JSON.stringify(s.pendingChoice!.options)}）`)
    assert(s.pendingChoice!.options!.some((o) => o.includes("手元") && o.includes("テスト創造コスト2")), "手元の創造が候補に含まれる")
    assert(s.pendingChoice!.options!.some((o) => o.includes("手札") && o.includes("テスト創造ドロー")), "手札の創造が候補に含まれる")

    // 1枚目に手元の SOZO_COST2 を戻す
    pickOptionMatching(s, "p1", (o) => o.includes("手元"), "1枚目に手元を戻す")
    // 2枚目に手札の SOZO_DRAW を戻す（1枚ずつ積むので SOZO_DRAW が一番上になる）
    pickOptionMatching(s, "p1", (o) => o.includes("手札"), "2枚目に手札を戻す")

    // デッキの上2枚が戻した順番（SOZO_DRAW → SOZO_COST2）になっている
    assert(s.players.p1.deck[0] === SOZO_DRAW && s.players.p1.deck[1] === SOZO_COST2, `デッキ上の順番が選んだ通り（実際: ${s.players.p1.deck.slice(0, 2).join(", ")}）`)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "手札には非創造のみ残る")
    assert(s.players.p1.tegamoto.length === 0, "手元は空")

    // 戻した後に破壊対象選択（BP15000の2体のみ候補、BP16000は対象外）
    assert(s.pendingChoice?.kind === "target", `破壊対象選択待ち（実際: ${s.pendingChoice?.kind}）`)
    assert(s.pendingChoice!.candidates.length === 2 && s.pendingChoice!.candidates.includes(opp15.instanceId) && s.pendingChoice!.candidates.includes(opp15b.instanceId) && !s.pendingChoice!.candidates.includes(opp16.instanceId), "BP15000の2体のみ破壊候補（BP16000は対象外）")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp15.instanceId }) === null, "BP15000を破壊")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp15.instanceId), "BP15000が破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp16.instanceId), "BP16000は残る")
}

console.log("=== 1b. BS48-X01 e1: 0枚で終了したら破壊は起きない ===")
{
    const s = game("x01-e1-zero", true)
    const x01 = putSpirit(s, "p1", X01, 2)
    s.players.p1.hand = [SOZO_DRAW]
    const opp15 = putSpirit(s, "p2", BP15K, 1)

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => !o.includes("創聖"), "e1選択")
    }
    skipChoice(s, "p1", "0枚で終了")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp15.instanceId), "0枚戻しでは相手は破壊されない")
    assert(s.players.p1.hand.includes(SOZO_DRAW), "手札のカードはそのまま")
}

console.log("=== 1c. BS48-X01 e1: 合わないカードしか無いときは何も起きない ===")
{
    const s = game("x01-e1-nomatch", true)
    const x01 = putSpirit(s, "p1", X01, 2)
    s.players.p1.hand = [VANILLA]
    s.players.p1.tegamoto = [VANILLA]
    const opp15 = putSpirit(s, "p2", BP15K, 1)

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => !o.includes("創聖"), "e1選択")
    }
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp15.instanceId), "創造なしなら破壊されない")
    assert(s.players.p1.hand.length === 1 && s.players.p1.tegamoto.length === 1, "非創造は動かない")
}

// ============================================================
// 2. BS48-X01 e2（【創聖】：FW1-15）
// ============================================================
console.log("=== 2a. BS48-X01 e2: 3回繰り返して3体同時召喚・コスト支払い・1コアのみ配置・召喚時は全部出てから解決 ===")
{
    const s = game("x01-e2-3x", true)
    const x01 = putSpirit(s, "p1", X01, 2)
    const gwRed = putNexus(s, "p1", GW_RED, 3)
    s.players.p1.reserve = 10
    // デッキ順：VANILLA, SOZO_DRAW(1回目), VANILLA, SOZO_DRAW(2回目), SOZO_DRAW(3回目), 残りVANILLA
    s.players.p1.deck = [VANILLA, SOZO_DRAW, VANILLA, SOZO_DRAW, SOZO_DRAW, ...Array.from({ length: 10 }, () => VANILLA)]

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => o.includes("創聖"), "e2（創聖）を選択")
    }
    // 任意オープン（optional: true）の確認
    confirmYes(s, "p1", "創聖の1回目オープン")
    // 1回目の創造で停止 → 続ける確認
    confirmYes(s, "p1", "2回目へ続ける")
    // 2回目の創造で停止 → 続ける確認
    confirmYes(s, "p1", "3回目へ続ける")

    // 3回目で上限に達し、召喚処理へ（3体分のカード選択・維持コア出どころ選択・コスト支払い選択）
    let costPayCount = 0
    let guard = 0
    while (s.pendingChoice && guard++ < 40) {
        const pc = s.pendingChoice
        if (pc.kind === "card") {
            assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, "召喚する創造カードを選択")
        } else if (pc.kind === "target" && pc.candidates.includes(gwRed.instanceId)) {
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gwRed.instanceId }) === null, "維持コアを赤創界神から置く")
        } else if (pc.kind === "option" && pc.effectCostPay !== undefined) {
            costPayCount++
            assert(pc.options?.length === 1 && pc.effectCostPay.keepByOption?.join(",") === "1", `置く数は1個だけ（実際: ${JSON.stringify(pc.options)}）`)
            assert(handleAction(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "召喚コストを支払う")
        } else if (pc.kind === "option" && pc.prompt.includes("解決する効果")) {
            const drawOpt = pc.options?.find((o) => o.includes("テスト創造ドロー"))
            if (!drawOpt) break
            assert(handleAction(s, "p1", { type: "resolveChoice", option: drawOpt }) === null, "召喚時効果を解決")
        } else {
            break
        }
    }
    assert(costPayCount === 3, `3体分のコスト支払い選択が開いた（実際: ${costPayCount}）`)

    const summoned = s.players.p1.field.spirits.filter((sp) => sp.cardId === SOZO_DRAW)
    assert(summoned.length === 3, `創造3体がすべて同時召喚された（実際: ${summoned.length}）`)
    assert(summoned.every((sp) => sp.cores === 1), `各召喚スピリットのコアはちょうど1個（実際: ${summoned.map((sp) => sp.cores).join(",")}）`)
    assert(gwRed.cores === 0, `赤創界神からコア3個移動した（残り: ${gwRed.cores}）`)
    assert(s.players.p1.reserve === 7, `コスト1×3＝3をリザーブから支払った（残りリザーブ: ${s.players.p1.reserve}）`)
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 2, `残った非創造2枚が破棄された（trash: ${s.players.p1.trashCards.length}）`)
    assert(s.players.p1.hand.length === 3, `3体同時召喚後に全部が場に出てから召喚時が解決し3枚ドロー（手札: ${s.players.p1.hand.length}）`)
}

console.log("=== 2b. BS48-X01 e2: 1回目で繰り返しを止めると1体だけ召喚し2枚目はデッキに残る ===")
{
    const s = game("x01-e2-stop1", true)
    const x01 = putSpirit(s, "p1", X01, 2)
    const gwRed = putNexus(s, "p1", GW_RED, 2)
    s.players.p1.deck = [VANILLA, SOZO_COST2, SOZO_COST2, VANILLA, VANILLA]

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => o.includes("創聖"), "創聖選択")
    }
    confirmYes(s, "p1", "創聖を実行")
    pickOptionMatching(s, "p1", (o) => o === "オープンを終える", "1回目で終了")

    let guard = 0
    while (s.pendingChoice && guard++ < 15) {
        const pc = s.pendingChoice
        if (pc.kind === "card") {
            assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, "召喚カード選択")
        } else if (pc.kind === "target" && pc.candidates.includes(gwRed.instanceId)) {
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gwRed.instanceId }) === null, "赤創界神から1コア置く")
        } else if (pc.kind === "option" && pc.effectCostPay !== undefined) {
            assert(pc.options?.length === 1 && pc.effectCostPay.keepByOption?.join(",") === "1", `置く数は1個だけ（実際: ${JSON.stringify(pc.options)}）`)
            assert(handleAction(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "召喚コストを支払う")
        } else {
            break
        }
    }

    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === SOZO_COST2).length === 1, "1体だけ召喚された")
    assert(s.players.p1.deck[0] === SOZO_COST2, "2枚目の創造はデッキに残っている")
    assert(s.players.p1.trashCards.includes(VANILLA), "残りの非創造1枚は破棄された")
}

console.log("=== 2c. BS48-X01 e2: 黄創界神は維持コア不可・コスト不足の創造は召喚できず破棄される ===")
{
    const s = game("x01-e2-cantpay", true)
    const x01 = putSpirit(s, "p1", X01, 2)
    const gwYellow = putNexus(s, "p1", GW_YELLOW, 5)
    s.players.p1.reserve = 2
    s.players.p1.deck = [SOZO_HIGH, SOZO_COST2, VANILLA]

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => o.includes("創聖"), "創聖選択")
    }
    confirmYes(s, "p1", "創聖を実行")
    confirmYes(s, "p1", "2回目へ続ける")
    pickOptionMatching(s, "p1", (o) => o === "オープンを終える", "2回目で終了")

    // SOZO_HIGH はコスト不足で候補外、SOZO_COST2 だけ召喚対象。維持コア候補は X01 のみで黄創界神は入らない
    let sawTargetCheck = false
    let guard = 0
    while (s.pendingChoice && guard++ < 15) {
        const pc = s.pendingChoice
        if (pc.kind === "card") {
            assert(pc.cardIndices!.length === 1, `支払えるSOZO_COST2のみ候補（実際: ${pc.cardIndices!.length}）`)
            assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, "SOZO_COST2選択")
        } else if (pc.kind === "target") {
            sawTargetCheck = true
            assert(!pc.candidates.includes(gwYellow.instanceId), "黄の創界神は維持コア候補に入らない")
            assert(pc.candidates.includes(x01.instanceId), "フィールドのX01は候補に入る")
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: x01.instanceId }) === null, "X01からコア1個移動")
        } else if (pc.kind === "option" && pc.effectCostPay !== undefined) {
            assert(pc.options?.length === 1 && pc.effectCostPay.keepByOption?.join(",") === "1", `置く数は1個だけ（実際: ${JSON.stringify(pc.options)}）`)
            assert(handleAction(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "SOZO_COST2のコスト支払い")
        } else {
            break
        }
    }

    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOZO_COST2), "コストの足りるSOZO_COST2は召喚された")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === SOZO_HIGH), "コスト不足のSOZO_HIGHは召喚されない")
    assert(s.players.p1.trashCards.includes(SOZO_HIGH), "召喚できなかったSOZO_HIGHは破棄された")
    assert(gwYellow.cores === 5, "黄の創界神のコアは減らない")
    assert(x01.cores === 1, `フィールドのX01から1コア移動した（sawTarget=${sawTargetCheck}, cores=${x01.cores}）`)
}

console.log("=== 2d. BS48-X01 e2: リザーブからは維持コアを置けず、フィールドから1個だけ置かれる（Q7743） ===")
{
    const s = game("x01-e2-no-reserve-core", false)
    const x01 = putSpirit(s, "p1", X01, 2)
    putNexus(s, "p1", GW_YELLOW, 5)
    s.players.p1.reserve = 10
    s.players.p1.deck = [SOZO_COST2, VANILLA, VANILLA]

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "アタック宣言")
    assert(s.players.p1.reserve === 8, `維持コアはリザーブから取られない（リザーブ: ${s.players.p1.reserve}）`)
    assert(x01.cores === 1, `フィールドのX01から維持コア1個が移動した（X01 cores: ${x01.cores}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOZO_COST2 && sp.cores === 1), "SOZO_COST2がコア1個で召喚された")
}

console.log("=== 2e. BS48-X01 e2: デッキが尽きるまで創造が出なかった場面 ===")
{
    const s = game("x01-e2-deckout", true)
    const x01 = putSpirit(s, "p1", X01, 2)
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA]

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => o.includes("創聖"), "創聖選択")
    }
    confirmYes(s, "p1", "創聖を実行")

    assert(s.players.p1.deck.length === 0, "デッキが尽きるまでオープンした")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 3, "オープンした3枚はすべて破棄された")
    assert(s.players.p1.field.spirits.length === 1, "召喚は起きない")
}

console.log("=== 2f. BS48-X01 e2: オープン中にBS49-007（openedBy→tegamoto）が出ても壊れない ===")
{
    const s = game("x01-e2-openedby", true)
    const x01 = putSpirit(s, "p1", X01, 2)
    const gwRed = putNexus(s, "p1", GW_RED, 2)
    s.players.p1.deck = [AVATAR_Y, VANILLA, SOZO_COST2, VANILLA, VANILLA]

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => o.includes("創聖"), "創聖選択")
    }
    confirmYes(s, "p1", "創聖を実行")

    // AVATAR_Y がオープンされ、openedBy（手元に置ける）の確認が出る
    confirmYes(s, "p1", "BS49-007を手元に置く")
    assert(s.players.p1.tegamoto.includes(AVATAR_Y), "BS49-007が手元に置かれた")

    // AVATAR_Y は「創造」なので1回目終了→2回目へ続ける
    confirmYes(s, "p1", "2回目へ続ける")
    // 2回目（SOZO_COST2）後 → 終了
    pickOptionMatching(s, "p1", (o) => o === "オープンを終える", "2回目で終了")

    let guard = 0
    while (s.pendingChoice && guard++ < 15) {
        const pc = s.pendingChoice
        if (pc.kind === "card") {
            assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, "SOZO_COST2選択")
        } else if (pc.kind === "target" && pc.candidates.includes(gwRed.instanceId)) {
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gwRed.instanceId }) === null, "赤創界神から1コア置く")
        } else if (pc.kind === "option" && pc.effectCostPay !== undefined) {
            assert(handleAction(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "SOZO_COST2コスト支払い")
        } else {
            break
        }
    }

    assert(s.players.p1.tegamoto.includes(AVATAR_Y), "BS49-007は手元に残る")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOZO_COST2), "2枚目の創造は正常に召喚された")
    assert(s.players.p1.trashCards.includes(VANILLA), "残りの非創造は破棄された")
}

function totalCoresOf(s: GameState, pid: PlayerId): number {
    const p = s.players[pid]
    return (
        p.reserve +
        p.trashCores +
        p.field.spirits.reduce((sum, sp) => sum + sp.cores, 0) +
        p.field.ultimates.reduce((sum, u) => sum + u.cores, 0) +
        p.field.nexuses.reduce((sum, n) => sum + n.cores, 0) +
        p.field.grandwalkers.reduce((sum, g) => sum + g.cores, 0)
    )
}

console.log("=== 2g. BS48-X01 e2: コストをフィールドのスピリットから払える・置く数は1個のみ・コア総数一致 ===")
{
    const s = game("x01-e2-pay-from-field", true)
    const x01 = putSpirit(s, "p1", X01, 2)
    const helper = putSpirit(s, "p1", VANILLA, 3)
    const gwRed = putNexus(s, "p1", GW_RED, 2)
    s.players.p1.reserve = 10
    s.players.p1.deck = [SOZO_COST2, VANILLA, VANILLA]
    const beforeTotal = totalCoresOf(s, "p1")

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => o.includes("創聖"), "創聖選択")
    }
    confirmYes(s, "p1", "創聖を実行")
    pickOptionMatching(s, "p1", (o) => o === "オープンを終える", "1回目で終了")

    // 維持コア1個の出どころに赤創界神を選ぶ
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(gwRed.instanceId), "維持コア出どころ選択待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gwRed.instanceId }) === null, "赤創界神から1コア選択")

    // コスト支払い選択：置く数は1個だけ（2個以上の選択肢は出ない）、コスト2をフィールドの helper から支払う
    const payPc = s.pendingChoice
    assert(payPc?.kind === "option" && payPc.effectCostPay !== undefined, "コスト支払い選択待ちが立つ")
    assert(payPc!.options?.length === 1 && payPc!.options[0] === "コア1個（Lv1）", `置く数を2個以上にする選択肢は出ない（実際: ${JSON.stringify(payPc!.options)}）`)
    assert(payPc!.effectCostPay!.keepByOption?.join(",") === "1", `keepByOptionは[1]のみ（実際: ${JSON.stringify(payPc!.effectCostPay!.keepByOption)}）`)
    assert(
        handleAction(s, "p1", {
            type: "resolveChoice",
            option: payPc!.options![0]!,
            paySources: [{ instanceId: helper.instanceId, count: 2 }],
        }) === null,
        "フィールドのスピリットからコスト2を支払う",
    )

    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === SOZO_COST2)
    assert(summoned !== undefined && summoned.cores === 1, `SOZO_COST2がコア1個で召喚された（cores=${summoned?.cores}）`)
    assert(gwRed.cores === 1, `赤創界神から1個取った（残り: ${gwRed.cores}）`)
    assert(helper.cores === 1, `フィールドのスピリットからコスト2個を払った（残り: ${helper.cores}）`)
    assert(s.players.p1.reserve === 10, `リザーブは使っていない（リザーブ: ${s.players.p1.reserve}）`)
    assert(s.players.p1.trashCores === 2, `トラッシュにコスト2個が置かれた（trashCores: ${s.players.p1.trashCores}）`)
    assert(totalCoresOf(s, "p1") === beforeTotal, `召喚前後でコア総数が一致（前=${beforeTotal}, 後=${totalCoresOf(s, "p1")}）`)
}

console.log("=== 2h. BS48-X01 e2: 2体同時召喚で別の出どころを選択・出どころ0個で消滅・召喚時は全部出てから解決 ===")
{
    const s = game("x01-e2-two-sources-deplete", true)
    const x01 = putSpirit(s, "p1", X01, 2)
    const sac = putSpirit(s, "p1", VANILLA, 1) // 1コアを取ると0個になって消滅する
    const gwRed = putNexus(s, "p1", GW_RED, 1)
    s.players.p1.reserve = 10
    s.players.p1.deck = [SOZO_DRAW, SOZO_DRAW, ...Array.from({ length: 10 }, () => VANILLA)]
    const beforeTotal = totalCoresOf(s, "p1")

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => o.includes("創聖"), "創聖選択")
    }
    confirmYes(s, "p1", "創聖を実行")
    confirmYes(s, "p1", "2回目へ続ける")
    pickOptionMatching(s, "p1", (o) => o === "オープンを終える", "2回目で終了")

    // 1枚目：出どころに sac（1コア→0コアで消滅）を選ぶ → コスト1支払い
    if (s.pendingChoice?.kind === "card") {
        assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice.cardIndices![0]! }) === null, "1枚目選択")
    }
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(sac.instanceId), "1枚目の維持コア出どころにsacが候補")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sac.instanceId }) === null, "1枚目の出どころにsacを選ぶ")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.effectCostPay !== undefined, "1枚目のコスト支払い選択")
    assert(s.pendingChoice!.options?.length === 1, "1枚目も置く数は1個だけ")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "1枚目のコスト1を支払う")

    // 1体目が出た時点で sac は0個になり消滅待機（通常の召喚の消滅と同じ時点）、召喚時ドローはまだ解決していない
    assert(sac.cores === 0 && (sac.waiting?.kind === "vanish" || !s.players.p1.field.spirits.some((sp) => sp.instanceId === sac.instanceId)), `出どころのsacは0個になって消滅（待機）に入った（cores=${sac.cores}, waiting=${sac.waiting?.kind}）`)
    assert(s.players.p1.hand.length === 0, "2体目がまだ出ていないので1体目の召喚時は未解決")

    // 2枚目：出どころに別の gwRed を選ぶ（消滅待機の sac は候補に入らない） → コスト1支払い
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(gwRed.instanceId) && !s.pendingChoice.candidates.includes(sac.instanceId), "2枚目の維持コア出どころに赤創界神が候補でsacは除外")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gwRed.instanceId }) === null, "2枚目の出どころに赤創界神を選ぶ")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.effectCostPay !== undefined, "2枚目のコスト支払い選択")
    assert(s.pendingChoice!.options?.length === 1, "2枚目も置く数は1個だけ")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "2枚目のコスト1を支払う")

    // 2体とも出てから召喚時効果を解決
    let guard = 0
    while (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果") && guard++ < 10) {
        const opt = s.pendingChoice.options?.find((o) => o.includes("テスト創造ドロー"))
        if (!opt) break
        assert(handleAction(s, "p1", { type: "resolveChoice", option: opt }) === null, "召喚時効果を解決")
    }

    const summoned = s.players.p1.field.spirits.filter((sp) => sp.cardId === SOZO_DRAW)
    assert(summoned.length === 2 && summoned.every((sp) => sp.cores === 1), `2体ともコア1個で召喚された（数=${summoned.length}）`)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === sac.instanceId), "消滅したsacはフィールドから離れている")
    assert(s.players.p1.trashCards.includes(VANILLA), "消滅したsacがトラッシュにある")
    assert(gwRed.cores === 0, "2枚目は赤創界神から1個取った")
    assert(x01.cores === 2, "選ばなかったX01のコアは減らない")
    assert(s.players.p1.hand.length === 2, `2体とも出てから召喚時が解決して2枚ドロー（手札: ${s.players.p1.hand.length}）`)
    assert(s.players.p1.trashCores === 2 && s.players.p1.reserve === 8, `コスト2個がトラッシュへ（reserve=${s.players.p1.reserve}, trashCores=${s.players.p1.trashCores}）`)
    assert(totalCoresOf(s, "p1") === beforeTotal, `召喚前後でコア総数が一致（前=${beforeTotal}, 後=${totalCoresOf(s, "p1")}）`)
}

console.log("=== 2i. BS48-X01 e2: [ソウルコア]が置く1個・コストのどちらに使われても二重に数えない・消えない ===")
{
    // (i) 出どころのスピリット上の[ソウルコア]が置く1個として召喚先へ移る
    const s = game("x01-e2-soul-maintain", true)
    const x01 = putSpirit(s, "p1", X01, 2)
    const sac = putSpirit(s, "p1", VANILLA, 1)
    sac.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: sac.instanceId }
    s.players.p1.reserve = 5
    s.players.p1.deck = [SOZO_COST2, VANILLA, VANILLA]
    const beforeTotal = totalCoresOf(s, "p1")

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => o.includes("創聖"), "創聖選択")
    }
    confirmYes(s, "p1", "創聖を実行")
    pickOptionMatching(s, "p1", (o) => o === "オープンを終える", "1回目で終了")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(sac.instanceId), "ソウルコア持ちsacが候補")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sac.instanceId }) === null, "ソウルコア持ちsacを出どころに選択")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.effectCostPay !== undefined, "コスト支払い選択待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "コスト2をリザーブから支払う")

    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === SOZO_COST2)
    assert(summoned !== undefined && summoned.cores === 1 && summoned.soulCoreOn === true, "召喚先に[ソウルコア]1個が置かれた")
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === summoned!.instanceId, "[ソウルコア]の所在が召喚先と一致")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === sac.instanceId), "sacは0個になって消滅した")
    assert(s.players.p1.reserve === 3 && s.players.p1.trashCores === 2, `リザーブ3・トラッシュ2（reserve=${s.players.p1.reserve}, trash=${s.players.p1.trashCores}）`)
    assert(totalCoresOf(s, "p1") === beforeTotal, `ソウルコアを置く1個に使っても総数一致（前=${beforeTotal}, 後=${totalCoresOf(s, "p1")}）`)
}
{
    // (ii) リザーブの[ソウルコア]をコスト支払いに使い、置く1個は赤創界神の通常コア
    const s = game("x01-e2-soul-cost", true)
    const x01 = putSpirit(s, "p1", X01, 2)
    const gwRed = putNexus(s, "p1", GW_RED, 2)
    s.players.p1.reserve = 3 // 通常2 + ソウルコア1
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.deck = [SOZO_COST2, VANILLA, VANILLA]
    const beforeTotal = totalCoresOf(s, "p1")

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => o.includes("創聖"), "創聖選択")
    }
    confirmYes(s, "p1", "創聖を実行")
    pickOptionMatching(s, "p1", (o) => o === "オープンを終える", "1回目で終了")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(gwRed.instanceId), "赤創界神が候補")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gwRed.instanceId }) === null, "赤創界神を出どころに選択")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.effectCostPay !== undefined, "コスト支払い選択待ち")
    assert(
        handleAction(s, "p1", {
            type: "resolveChoice",
            option: s.pendingChoice!.options![0]!,
            paySoulCoreFromReserve: true,
        }) === null,
        "リザーブの[ソウルコア]を含めてコスト2を支払う",
    )

    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === SOZO_COST2)
    assert(summoned !== undefined && summoned.cores === 1 && !summoned.soulCoreOn, "召喚先には通常コア1個が置かれた")
    assert((s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "[ソウルコア]はコストとしてトラッシュに置かれた")
    assert(gwRed.cores === 1 && s.players.p1.reserve === 1 && s.players.p1.trashCores === 2, `gwRed=1, reserve=1, trash=2（実際: gw=${gwRed.cores}, r=${s.players.p1.reserve}, t=${s.players.p1.trashCores}）`)
    assert(totalCoresOf(s, "p1") === beforeTotal, `ソウルコアをコストに使っても総数一致（前=${beforeTotal}, 後=${totalCoresOf(s, "p1")}）`)
}

// ============================================================
// 3. BS48-X05 e1a / e1b（召喚時・アタック時：BP-8000 → その後、BP0の相手1体破壊できる）
// ============================================================
console.log("=== 3a. BS48-X05 e1a: 召喚時BP-8000をAに当て、その後の破壊で別のBP0（B）を選べる ===")
{
    const s = game("x05-e1a-diff-bp0", true)
    s.players.p1.hand = [X05]
    s.players.p1.reserve = 10
    const oppA = putSpirit(s, "p2", BP8K, 1) // BP8000 → BP-8000で0になる
    const oppB = putSpirit(s, "p2", VANILLA, 1) // BP1000 → 事前に-1000してBP0にしておく
    giveBp(s, oppB, -1000)
    assert(effectiveBp(s, "p2", oppB) === 0, "oppBは事前にBP0")

    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 }) === null, "X05召喚が成功する")
    // BP-8000 の対象に oppA を選ぶ
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(oppA.instanceId), "BP-8000対象選択")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId }) === null, "oppAにBP-8000")
    assert(effectiveBp(s, "p2", oppA) === 0, "oppAがBP0になった")

    // その後の任意破壊：oppA と oppB の両方が候補にあり、oppB を選んで破壊できる
    assert(s.pendingChoice?.kind === "target", `BP0破壊の対象選択（実際: ${s.pendingChoice?.kind}）`)
    assert(s.pendingChoice!.candidates.includes(oppA.instanceId) && s.pendingChoice!.candidates.includes(oppB.instanceId), "BPを下げたAだけでなく別のBP0のBも選べる")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId }) === null, "別のBP0(oppB)を破壊")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppB.instanceId), "oppBが破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppA.instanceId), "oppAはBP0のまま残る")
}

console.log("=== 3b. BS48-X05 e1b: アタック時BP-8000後、任意破壊を断れる ===")
{
    const s = game("x05-e1b-skip", true)
    const x05 = putSpirit(s, "p1", X05, 1) // Lv1なのでe2は誘発せずe1bのみ
    const oppA = putSpirit(s, "p2", BP8K, 1)

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x05.instanceId }) === null, "アタック宣言")
    // 相手が1体なので BP-8000 は自動で oppA に当たり、BP0 になった直後の任意破壊選択待ちになる
    assert(effectiveBp(s, "p2", oppA) === 0, "oppAがBP0になった")

    skipChoice(s, "p1", "任意破壊を断る")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppA.instanceId), "断ったのでoppAは破壊されない")
}

console.log("=== 3c. BS48-X05 e1b: BP0の相手がいなければ破壊は起きない ===")
{
    const s = game("x05-e1b-nobp0", true)
    const x05 = putSpirit(s, "p1", X05, 1)
    const opp15 = putSpirit(s, "p2", BP15K, 1)

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x05.instanceId }) === null, "アタック宣言")
    assert(effectiveBp(s, "p2", opp15) === 7000, "BP7000になる")
    assert(s.pendingChoice === null, "BP0がいないので破壊選択は開かない")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp15.instanceId), "opp15は生存")
}

// ============================================================
// 4. BS48-X05 e2（【界放：2】Lv2･Lv3アタック時：FW1-18＋CONJUNCTION「その後」）
// ============================================================
console.log("=== 4a. BS48-X05 e2: フィールドのマジック疲労＋回復が同時、その後【界放：2】で黄シンボル追加 ===")
{
    const s = game("x05-e2-both", true)
    const x05 = putSpirit(s, "p1", X05, 3) // Lv2
    const fm = putFieldMagic(s, "p1", FIELD_MAGIC, false)
    const gwY = putNexus(s, "p1", GW_YELLOW, 3)
    putSpirit(s, "p2", BP15K, 1)

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x05.instanceId }) === null, "アタック宣言")
    assert(x05.isRested === true, "アタック直後は疲労状態")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => o.includes("界放"), "e2（界放）選択")
    }

    // 前半：フィールドマジックを疲労させる確認
    confirmYes(s, "p1", "フィールドマジック疲労を払う")
    if (s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(fm.instanceId)) {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: fm.instanceId }) === null, "フィールドマジック選択")
    }
    assert(fm.isRested === true, "フィールドマジックが疲労した")
    assert(x05.isRested === false, "X05が同時に回復した")

    // 後半：【界放：2】の確認
    confirmYes(s, "p1", "界放：2を払う")
    if (s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(gwY.instanceId)) {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gwY.instanceId }) === null, "黄創界神選択")
    }
    assert(gwY.cores === 1, `黄創界神のコアが2個減った（残り: ${gwY.cores}）`)
    assert(x05.cores === 5, `X05のコアが2個増えた（実際: ${x05.cores}）`)
    assert(instanceSymbolMarks(x05).filter((m) => m === "yellow").length === 2, `黄シンボルが1つ追加された（実際: ${instanceSymbolMarks(x05).filter((m) => m === "yellow").length}）`)
}

console.log("=== 4b. BS48-X05 e2: 疲労済みマジックでは払えないが、「その後」の【界放：2】は実行できる ===")
{
    const s = game("x05-e2-rested-magic", true)
    const x05 = putSpirit(s, "p1", X05, 3) // Lv2
    const fm = putFieldMagic(s, "p1", FIELD_MAGIC, true) // すでに疲労済み
    const gwY = putNexus(s, "p1", GW_YELLOW, 2)

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x05.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => o.includes("界放"), "e2（界放）選択")
    }

    // 前半は疲労済みマジックで払えないためスキップされ、直接後半の payConfirm が出る
    assert(x05.isRested === true, "疲労済みマジックでは払えず回復しない")
    assert(fm.isRested === true, "マジックは疲労のまま")
    confirmYes(s, "p1", "後半【界放：2】を実行")
    if (s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(gwY.instanceId)) {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gwY.instanceId }) === null, "黄創界神選択")
    }
    assert(gwY.cores === 0, "黄創界神から2コア置いた")
    assert(x05.cores === 5, "X05に2コア増えた")
    assert(instanceSymbolMarks(x05).filter((m) => m === "yellow").length === 2, "前半ができなくても「その後」で黄シンボル追加できる")
}

console.log("=== 4c. BS48-X05 e2: 前半を実行して後半の【界放：2】だけを断る ===")
{
    const s = game("x05-e2-skip-part2", true)
    const x05 = putSpirit(s, "p1", X05, 3)
    const fm = putFieldMagic(s, "p1", FIELD_MAGIC, false)
    const gwY = putNexus(s, "p1", GW_YELLOW, 3)

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x05.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => o.includes("界放"), "e2選択")
    }

    confirmYes(s, "p1", "前半を実行")
    assert(fm.isRested === true && x05.isRested === false, "マジック疲労と回復が成立")

    skipChoice(s, "p1", "後半【界放：2】を断る")
    assert(gwY.cores === 3 && x05.cores === 3, "創界神コアは動かない")
    assert(instanceSymbolMarks(x05).filter((m) => m === "yellow").length === 1, "シンボルは追加されない")
}

console.log("=== 4d. BS48-X05 e2: マジックも黄創界神コアも不足していれば何も起きない ===")
{
    const s = game("x05-e2-none", true)
    const x05 = putSpirit(s, "p1", X05, 3)
    putNexus(s, "p1", GW_YELLOW, 1) // コア1個で2個に足りない

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x05.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("解決する効果")) {
        pickOptionMatching(s, "p1", (o) => o.includes("界放"), "e2選択")
    }
    assert(x05.isRested === true, "回復しない")
    assert(instanceSymbolMarks(x05).filter((m) => m === "yellow").length === 1, "シンボル増えない")
}

console.log("=== 4e. BS48-X05 e2: Lv1では【界放：2】は発揮しない ===")
{
    const s = game("x05-e2-lv1", true)
    const x05 = putSpirit(s, "p1", X05, 1) // Lv1
    const fm = putFieldMagic(s, "p1", FIELD_MAGIC, false)
    const gwY = putNexus(s, "p1", GW_YELLOW, 3)

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x05.instanceId }) === null, "アタック宣言")
    assert(s.pendingChoice === null, "Lv1なのでe2は発揮せず選択待ちも出ない")
    assert(fm.isRested === false && x05.isRested === true && gwY.cores === 3, "マジックも創界神も動かない")
}

console.log("=== 4f. FW1-18: リフレッシュステップで疲労したフィールドマジックが回復する（Q7748） ===")
{
    const s = game("fw1-18-refresh", false)
    const fm = putFieldMagic(s, "p1", FIELD_MAGIC, true)
    assert(fm.isRested === true, "開始前は疲労状態")
    runTurnStart(s)
    assert(fm.isRested === false, "リフレッシュステップでフィールドマジックが回復した")
}

// ============================================================
// 5. BS48-RV008 e1（グリムリーパー：FW1-19 モード別無色化）
// ============================================================
console.log("=== 5a. BS48-RV008: ふつうのモードは紫の効果・コア1個以下のみ（装甲：紫に防がれ、コア2個は対象外） ===")
{
    const s = game("rv008-normal", true)
    s.players.p1.hand = [RV008]
    s.players.p1.reserve = 10
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const oppC1 = putSpirit(s, "p2", VANILLA, 1)
    const oppC1b = putSpirit(s, "p2", VANILLA, 1)
    const oppC2 = putSpirit(s, "p2", VANILLA, 2)
    const oppArmor = putSpirit(s, "p2", ARMOR_PURPLE, 1) // Lv1【装甲：紫】・コア1個

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    // 紫1色創界神が無いので、かわりのモードは選べず自動的にふつうのモードで破壊対象選択になる
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "グリムリーパー使用")

    assert(s.pendingChoice?.kind === "target", `ふつうのモードの対象選択（実際: ${s.pendingChoice?.kind}）`)
    assert(s.pendingChoice!.candidates.includes(oppC1.instanceId) && s.pendingChoice!.candidates.includes(oppC1b.instanceId), "コア1個の2体は候補に入る")
    assert(!s.pendingChoice!.candidates.includes(oppC2.instanceId), "コア2個は候補に入らない")
    assert(!s.pendingChoice!.candidates.includes(oppArmor.instanceId), "紫の効果なので【装甲：紫】持ちは候補に入らない")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppC1.instanceId }) === null, "コア1個を破壊")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppC1.instanceId), "oppC1が破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor.instanceId), "装甲：紫は残る")
}

console.log("=== 5b. BS48-RV008: かわりのモードは無色として扱い、コア2個以下の【装甲：紫】も破壊できる ===")
{
    const s = game("rv008-alt-colorless", true)
    s.players.p1.hand = [RV008]
    s.players.p1.reserve = 10
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const gwP = putNexus(s, "p1", GW_PURPLE, 1)
    const oppC1 = putSpirit(s, "p2", VANILLA, 1) // モード0も成立させ、モード選択が出る状態にする
    const oppArmorC2 = putSpirit(s, "p2", ARMOR_PURPLE, 2) // コア2個・【装甲：紫】
    const oppC3 = putSpirit(s, "p2", VANILLA, 3) // コア3個（対象外）

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "グリムリーパー使用")

    // モード選択が出る（0: ふつう, 1: かわりに無色でコア2個以下）
    pickOptionMatching(s, "p1", (o) => o.includes("無色") || o.includes("2個以下"), "かわりのモードを選ぶ")
    // 創界神のコア1個をボイドへ→破壊対象選択
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.confirm === true) {
            confirmYes(s, "p1", "コスト支払い確認")
        } else if (pc.kind === "target" && pc.candidates.includes(gwP.instanceId)) {
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gwP.instanceId }) === null, "紫創界神からコア移動")
        } else if (pc.kind === "target" && pc.candidates.includes(oppArmorC2.instanceId)) {
            assert(!pc.candidates.includes(oppC3.instanceId), "コア3個は対象外")
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppArmorC2.instanceId }) === null, "無色扱いで装甲：紫のコア2個を破壊")
        } else {
            break
        }
    }
    assert(gwP.cores === 0, "紫1色創界神のコア1個がボイドに置かれた")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmorC2.instanceId), "無色扱いなので【装甲：紫】持ちコア2個が破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppC3.instanceId), "コア3個は残る")
}

console.log("=== 5c. BS48-RV008: 2色・6色の創界神は「紫1色」に数えず、かわりのモードは選べない ===")
{
    const s = game("rv008-multicolor-gw", true)
    s.players.p1.hand = [RV008]
    s.players.p1.reserve = 10
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const gwDual = putNexus(s, "p1", GW_DUAL_PR, 3) // 紫・赤の2色創界神
    const gwSix = putNexus(s, "p1", GW_SIX, 3) // 6色創界神
    const oppArmorC2 = putSpirit(s, "p2", ARMOR_PURPLE, 2)
    const oppC1 = putSpirit(s, "p2", VANILLA, 1)
    const oppC1b = putSpirit(s, "p2", VANILLA, 1)

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "グリムリーパー使用")

    // 紫1色創界神が無いのでモード選択にならず、ふつうのモードの破壊対象選択のみになる
    assert(s.pendingChoice?.kind === "target", `かわりのモードは選べずふつうのモードのみ（実際: ${s.pendingChoice?.kind}）`)
    assert(s.pendingChoice!.candidates.includes(oppC1.instanceId) && s.pendingChoice!.candidates.includes(oppC1b.instanceId) && !s.pendingChoice!.candidates.includes(oppArmorC2.instanceId), "ふつうのモードの候補のみ")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppC1.instanceId }) === null, "oppC1を破壊")
    assert(gwDual.cores === 3 && gwSix.cores === 3, "多色創界神のコアは使われない")
}

console.log("=== 5d. BS48-RV008: 紫1色創界神のコアが0個ならかわりのモードは選べない ===")
{
    const s = game("rv008-zero-core", true)
    s.players.p1.hand = [RV008]
    s.players.p1.reserve = 10
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putNexus(s, "p1", GW_PURPLE, 0) // コア0個
    const oppC1 = putSpirit(s, "p2", VANILLA, 1)
    const oppC1b = putSpirit(s, "p2", VANILLA, 1)
    const oppC2 = putSpirit(s, "p2", VANILLA, 2)

    toAttackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "グリムリーパー使用")

    // かわりのモードは払えないため選べず、ふつうのモードの破壊対象選択のみになる
    assert(s.pendingChoice?.kind === "target", `払えないかわりのモードは選べずふつうのモードのみ（pendingChoice: ${s.pendingChoice?.kind}）`)
    assert(s.pendingChoice!.candidates.includes(oppC1.instanceId) && s.pendingChoice!.candidates.includes(oppC1b.instanceId) && !s.pendingChoice!.candidates.includes(oppC2.instanceId), "コア1個のみ候補（コア2個は対象外）")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppC1.instanceId }) === null, "oppC1を破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppC2.instanceId), "oppC2は破壊されない")
}

console.log("すべてのチェックに合格しました 🎉（part2210）")
