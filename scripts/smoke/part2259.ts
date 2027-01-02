// smoke パート2259（CB09・CB10 p8：ライダーフォーム・マスクドフォーム11枚【キャストオフ】【クロックアップ】【ハイパーキャストオフ】）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { isBurstSetImmune } from "../../shared/rules/level"

setCardLookup(getCard)

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

const C001 = "CB09-001" // 仮面ライダーガタック マスクドフォーム（赤・コスト3・Lv1:1/Lv2:3）
const C002 = "CB09-002" // 仮面ライダーカブト マスクドフォーム（赤・コスト3・Lv1:1/Lv2:3）
const C004 = "CB09-004" // 仮面ライダーサソード ライダーフォーム（赤・コスト3・Lv1:1/Lv2:2）
const C005 = "CB09-005" // 仮面ライダーザビー マスクドフォーム（赤・コスト3・Lv1:1/Lv2:2）
const C009 = "CB09-009" // 仮面ライダーカブト ライダーフォーム（赤・コスト4・Lv1:1/Lv2:3）
const C013 = "CB09-013" // 仮面ライダードレイク ライダーフォーム（赤・コスト4・Lv1:1/Lv2:2）
const C015 = "CB09-015" // 仮面ライダーガタック ライダーフォーム（赤・コスト5・Lv1:1/Lv2:2/Lv3:5）
const C016 = "CB09-016" // 仮面ライダーザビー ライダーフォーム（赤・コスト5・Lv1:1/Lv2:2/Lv3:4）
const C025 = "CB09-025" // 仮面ライダーカブト ライダーフォーム ［2］（赤・コスト6・Lv1:1/Lv2:2/Lv3:5）
const D001 = "CB10-001" // 仮面ライダーサソード マスクドフォーム（赤・コスト2・Lv1:1/Lv2:2）
const D002 = "CB10-002" // 仮面ライダードレイク マスクドフォーム（赤・コスト3・Lv1:1/Lv2:2）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const ON_DESTROY = "BS01-032" // 紫・コスト3・Lv2(3コア)BP5000・破壊時手札戻し
const NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3 BP6000）
const KUUGA_CHANGE = "CB09-011" // 仮面ライダークウガ マイティフォーム ［2］（赤・コスト4・仮面・【チェンジ】）

// テスト用仮カード
const T_HYPER = "TEST-P2259-HYPER" // 仮面ライダーカブト ハイパーフォーム（未収録のためテスト用に登録）
const T_BP3K = "TEST-P2259-BP3K" // BP3000
const T_BP4K = "TEST-P2259-BP4K" // BP4000
const T_BP6K = "TEST-P2259-BP6K" // BP6000
const T_BP8K = "TEST-P2259-BP8K" // BP8000
const T_BP11K = "TEST-P2259-BP11K" // BP11000
const T_HIME = "TEST-P2259-HIME" // 系統：「氷姫」スピリット
const T_ULT_CLOCK = "TEST-P2259-ULT-CLOCK" // 【クロックアップ】を持つアルティメット（Q1199検証用）

registerCard({
    cardId: T_HYPER,
    name: "仮面ライダーカブト ハイパーフォーム",
    type: "spirit",
    colors: ["red"],
    cost: 7,
    reduction: ["red", "red"],
    family: ["仮面"],
    levels: [{ level: 1, cores: 1, bp: 7000 }, { level: 2, cores: 3, bp: 11000 }],
    symbol: ["red"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [],
})
for (const [id, bp] of [[T_BP3K, 3000], [T_BP4K, 4000], [T_BP6K, 6000], [T_BP8K, 8000], [T_BP11K, 11000]] as const) {
    registerCard({
        cardId: id,
        name: `テストBP${bp}`,
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
}
registerCard({
    cardId: T_HIME,
    name: "テスト氷姫",
    type: "spirit",
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: ["氷姫"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
registerCard({
    cardId: T_ULT_CLOCK,
    name: "テストクロックアップアルティメット",
    type: "ultimate",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["新生"],
    levels: [{ level: 3, cores: 1, bp: 12000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [
        {
            id: "TEST-ULT-CLOCK-e1",
            kind: "triggered",
            keyword: "clockUp",
            trigger: "onAttack",
            levels: [3],
            optional: true,
            action: { type: "draw", count: 1 },
        },
    ],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C001).name === "仮面ライダーガタック マスクドフォーム" && getCard(C001).cost === 3, "CB09-001")
    assert(getCard(C002).name === "仮面ライダーカブト マスクドフォーム" && getCard(C002).cost === 3, "CB09-002")
    assert(getCard(C004).name === "仮面ライダーサソード ライダーフォーム" && getCard(C004).cost === 3, "CB09-004")
    assert(getCard(C005).name === "仮面ライダーザビー マスクドフォーム" && getCard(C005).cost === 3, "CB09-005")
    assert(getCard(C009).name === "仮面ライダーカブト ライダーフォーム" && getCard(C009).cost === 4, "CB09-009")
    assert(getCard(C013).name === "仮面ライダードレイク ライダーフォーム" && getCard(C013).cost === 4, "CB09-013")
    assert(getCard(C015).name === "仮面ライダーガタック ライダーフォーム" && getCard(C015).cost === 5, "CB09-015")
    assert(getCard(C016).name === "仮面ライダーザビー ライダーフォーム" && getCard(C016).cost === 5, "CB09-016")
    assert(getCard(C025).deckName === "仮面ライダーカブト ライダーフォーム ［2］" && getCard(C025).cost === 6, "CB09-025")
    assert(getCard(D001).name === "仮面ライダーサソード マスクドフォーム" && getCard(D001).cost === 2, "CB10-001")
    assert(getCard(D002).name === "仮面ライダードレイク マスクドフォーム" && getCard(D002).cost === 3, "CB10-002")
    assert(getCard(ULTIMATE).type === "ultimate" && getCard(NEXUS).type === "nexus", "補助カード")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const c = getCard(cardId)
    if (c.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (c.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putWithSoul(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    enableSoulCore(s)
    const inst = put(s, pid, cardId, cores)
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    refreshLevelAsOverrides(s)
    return inst
}

function passFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && guard++ < 10) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `passFlash: ${err}`)
    }
}

console.log("=== 1. CB09-001 仮面ライダーガタック マスクドフォーム（e1 召喚時 / e2 キャストオフ） ===")
{
    // e1: 破壊対象あり＋オープン3枚からガタック回収・残り破棄
    const s = game("c001-e1-both")
    s.phase = "main"
    s.players.p1.hand = [C001]
    s.players.p1.deck = [C015, VANILLA, T_BP4K, VANILLA]
    put(s, "p2", T_BP3K, 1)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "001召喚")
    assert(s.players.p2.field.spirits.length === 0, "BP3000以下を破壊")
    assert(s.players.p1.hand.includes(C015), "ガタックを手札に加えた")
    assert(s.players.p1.trashCards.includes(VANILLA) && s.players.p1.trashCards.includes(T_BP4K), "残りは破棄")
}
{
    // e1: 破壊対象が0体（BP4000のみ）でもオープンできる
    const s = game("c001-e1-no-destroy")
    s.phase = "main"
    s.players.p1.hand = [C001]
    s.players.p1.deck = [C009, VANILLA, VANILLA, VANILLA]
    put(s, "p2", T_BP4K, 1)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "001召喚（破壊対象なし）")
    assert(s.players.p2.field.spirits.length === 1, "BP4000は破壊されない")
    assert(s.players.p1.hand.includes(C009), "破壊対象がいなくてもオープンしてカブトを手札に加えた")
}
{
    // e1: 合わないカードしか無いときは手札に加わらず破棄
    const s = game("c001-e1-miss")
    s.phase = "main"
    s.players.p1.hand = [C001]
    s.players.p1.deck = [VANILLA, T_BP4K, T_BP6K, VANILLA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "001召喚（ヒットなし）")
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.length === 3, "3枚すべて破棄")
}
{
    // e1 対話あり: 破壊をスキップしてオープンだけ行う
    const s = game("c001-e1-interactive", true)
    s.phase = "main"
    s.players.p1.hand = [C001]
    s.players.p1.deck = [C009, VANILLA, VANILLA, VANILLA]
    put(s, "p2", T_BP3K, 1)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "001召喚（対話）")
    assert(s.pendingChoice?.kind === "target", "破壊対象選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "破壊をスキップ")
    assert(s.pendingChoice?.kind === "option", "オープン確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "オープンを発揮")
    assert(s.players.p2.field.spirits.length === 1, "破壊スキップで相手は残る")
    assert(s.players.p1.hand.includes(C009), "オープンしてカブトを手札に加えた")
}
{
    // e2 キャストオフ: BP5000以下全破壊が召喚時効果より先（Q1194・Q1198）、召喚したスピリットはアタック中にならない（Q1197）
    const s = game("c001-e2-castoff-order")
    s.phase = "attack"
    const masked = put(s, "p1", C001, 3) // Lv2
    s.players.p1.hand = [C015] // ガタック RF（召喚時BP7000以下2体破壊＋破壊1体につき1ドロー）
    put(s, "p2", T_BP3K, 1) // BP5000以下 → キャストオフで先に破壊
    put(s, "p2", T_BP6K, 1) // BP5000超・7000以下 → 後のガタックRF召喚時で1体だけ破壊→1ドロー
    put(s, "p2", T_BP8K, 1) // どちらも対象外
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: masked.instanceId }) === null, "001アタック")
    const gatack = s.players.p1.field.spirits.find((x) => x.cardId === C015)
    assert(gatack !== undefined, "ガタックRFが無償召喚された")
    assert(s.players.p1.hand.includes(C001), "マスクドフォームが手札に戻った")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === T_BP8K, "BP3000とBP6000が破壊されBP8000だけ残る")
    // 手札: -1(C015召喚) +1(C001戻り) +1(C015召喚時で1体破壊→1ドロー) = handBefore + 1
    assert(s.players.p1.hand.length === handBefore + 1, "キャストオフの破壊が先なのでガタックRF召喚時ドローは1枚だけ（2枚ではない）")
    assert(s.battle !== null && s.battle.attackerInstanceId !== gatack!.instanceId, "Q1197: 召喚したガタックRFはアタックしているスピリットにならない")
}
{
    // e2 キャストオフ Q1195: 戻すスピリットのコアを全部移しても消滅せず手札に戻る（対話あり）
    const s = game("c001-e2-q1195", true)
    s.phase = "attack"
    s.players.p1.reserve = 0 // リザーブ0なので、戻すスピリット(3コア)のコアを召喚先に使う
    const masked = put(s, "p1", C001, 3) // Lv2
    s.players.p1.hand = [C015]
    assert(handleAction(s, "p1", { type: "attack", instanceId: masked.instanceId }) === null, "001アタック（Q1195）")
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const opt = pc.options?.find((o) => o.includes("発動") || o.includes("発揮") || o.includes("召喚") || o.includes("はい")) ?? pc.options?.[0]
        const err = handleAction(s, pc.pid, {
            type: "resolveChoice",
            ...(opt !== undefined ? { option: opt } : {}),
            ...(pc.candidates.length > 0 ? { instanceId: pc.candidates[0] } : {}),
            ...(pc.cardIndices !== undefined && pc.cardIndices.length > 0 ? { cardIndex: pc.cardIndices[0] } : {}),
        })
        assert(err === null, `Q1195選択応答: ${err}`)
    }
    assert(s.players.p1.hand.includes(C001), "Q1195: コアを全部移しても消滅せず手札に戻る")
    assert(!s.players.p1.trashCards.includes(C001), "トラッシュには行かない")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C015 && x.cores >= 1), "ガタックRFが戻ったコアで召喚された")
}
{
    // e2 動かない場面: 手札に指定名なし／Lv1
    const s1 = game("c001-e2-no-hand")
    s1.phase = "attack"
    const m1 = put(s1, "p1", C001, 3) // Lv2
    s1.players.p1.hand = [C009] // カブトRF（対象外）
    put(s1, "p2", T_BP3K, 1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: m1.instanceId }) === null, "手札不一致でアタック")
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === m1.instanceId), "指定名が手札に無いので戻らない")
    assert(s1.players.p2.field.spirits.length === 1, "BP5000以下破壊も起きない")

    const s2 = game("c001-e2-lv1")
    s2.phase = "attack"
    const m2 = put(s2, "p1", C001, 1) // Lv1
    s2.players.p1.hand = [C015]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: m2.instanceId }) === null, "Lv1アタック")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === m2.instanceId), "Lv1ではキャストオフしない")
}

console.log("=== 2. CB09-002 仮面ライダーカブト マスクドフォーム（e1 2枠オープン / e2 キャストオフ） ===")
{
    // e1: カブト1枚＋ライダーフォーム1枚
    const s = game("c002-e1-two")
    s.phase = "main"
    s.players.p1.hand = [C002]
    s.players.p1.deck = [C009, C004, VANILLA, VANILLA] // C009(カブト+RF) と C004(RF)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "002召喚")
    assert(s.players.p1.hand.includes(C009) && s.players.p1.hand.includes(C004), "2枚手札に加わった")
    assert(s.players.p1.trashCards.includes(VANILLA) && s.players.p1.trashCards.length === 1, "残り1枚破棄")
}
{
    // e1: 両方の条件に合う1枚（C009）だけでも2回は数えず1枚だけ手札に加わる
    const s = game("c002-e1-one-overlap")
    s.phase = "main"
    s.players.p1.hand = [C002]
    s.players.p1.deck = [C009, VANILLA, T_BP4K, VANILLA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "002召喚（1枚重複）")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === C009, "1枚だけ手札に加わる")
    assert(s.players.p1.trashCards.length === 2, "残り2枚破棄")
}
{
    // e1: 合わないカードしか無い
    const s = game("c002-e1-miss")
    s.phase = "main"
    s.players.p1.hand = [C002]
    s.players.p1.deck = [VANILLA, T_BP4K, T_BP6K, VANILLA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "002召喚（不一致）")
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.length === 3, "3枚すべて破棄")
}
{
    // e2: キャストオフ
    const s = game("c002-e2")
    s.phase = "attack"
    const m = put(s, "p1", C002, 3)
    s.players.p1.hand = [C009]
    put(s, "p2", T_BP3K, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: m.instanceId }) === null, "002アタック")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C009) && s.players.p1.hand.includes(C002), "カブトRFへキャストオフ")
    assert(s.players.p2.field.spirits.length === 0, "BP5000以下破壊")
}

console.log("=== 3. CB09-004 仮面ライダーサソード ライダーフォーム（e1 トラッシュ回収 / e2 クロックアップ Q1199-Q1201） ===")
{
    // e1: 同名以外のフォーム回収／同名のみ・不一致は回収しない
    const s = game("c004-e1")
    s.phase = "main"
    s.players.p1.hand = [C004]
    s.players.p1.trashCards = [C004, D001, VANILLA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "004召喚")
    assert(s.players.p1.hand.includes(D001) && !s.players.p1.hand.includes(C004), "同名以外のマスクドフォームを回収")

    const s2 = game("c004-e1-miss")
    s2.phase = "main"
    s2.players.p1.hand = [C004]
    s2.players.p1.trashCards = [C004, VANILLA]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "004召喚（回収不可）")
    assert(s2.players.p1.hand.length === 0, "同名と不一致カードは回収しない")
}
{
    // e2 クロックアップ: 持つスピリットはブロック可、持たないスピリット＆アルティメット（クロックアップ持ちアルティメット含む）はブロック不可（Q1199）
    const s = game("c004-e2-block")
    s.phase = "attack"
    const atk = putWithSoul(s, "p1", C004, 3) // 3コア→ソウルコア戻しても2コア(Lv2維持)
    const blkNoClock = put(s, "p2", VANILLA, 1)
    const blkClock = put(s, "p2", C015, 1) // Lv1からクロックアップ持ち
    const blkUlt = put(s, "p2", ULTIMATE, 1)
    const blkUltClock = put(s, "p2", T_ULT_CLOCK, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "004アタック")
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアがリザーブに移動")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blkNoClock.instanceId }) !== null, "クロックアップ無しスピリットはブロック不可")
    assert(handleAction(s, "p2", { type: "block", instanceId: blkUlt.instanceId }) !== null, "アルティメットはブロック不可")
    assert(handleAction(s, "p2", { type: "block", instanceId: blkUltClock.instanceId }) !== null, "Q1199: クロックアップ持ちアルティメットでもブロック不可")
    assert(handleAction(s, "p2", { type: "block", instanceId: blkClock.instanceId }) === null, "クロックアップ持ちスピリットはブロック可")
}
{
    // e2 クロックアップ Q1200: ソウルコアを置いて Lv1 になると一時無効→Lv2 に戻すと再び有効
    const s = game("c004-e2-q1200")
    s.phase = "attack"
    const atk = putWithSoul(s, "p1", C004, 2) // 2コア(Lv2)→ソウルコア戻すと1コア(Lv1)に下がる
    const blkNoClock = put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "004 Lv2アタック→Lv1低下")
    assert(atk.cores === 1, "Lv1に低下した")
    passFlash(s)
    // Lv1 のままではブロックできる
    const sLv1 = structuredClone(s)
    assert(handleAction(sLv1, "p2", { type: "block", instanceId: blkNoClock.instanceId }) === null, "Q1200: Lv1に下がったので通常スピリットでブロック可能")
    // コアを戻して Lv2 に上げ直すと再びブロックできない
    atk.cores = 2
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blkNoClock.instanceId }) !== null, "Q1200: Lv2に戻したら再びブロック不可")
}
{
    // e2 クロックアップ Q1201: 【チェンジ】で別スピリットになったらブロックされない効果は消える
    const s = game("c004-e2-q1201")
    s.phase = "attack"
    const atk = putWithSoul(s, "p1", C004, 3) // 3コア→Lv2維持
    s.players.p1.hand = [KUUGA_CHANGE]
    const blkNoClock = put(s, "p2", T_BP8K, 1) // クウガ［2］のBP5000以下破壊に巻き込まれないようBP8000
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "004アタック")
    // 相手優先のフラッシュをパスし、自分フラッシュで【チェンジ】
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-011-e1" }) === null, "クウガ［2］へ【チェンジ】")
    assert(atk.cardId === KUUGA_CHANGE, "別スピリットに入れ替わった")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blkNoClock.instanceId }) === null, "Q1201: チェンジ後はクロックアップのブロック不可が消えてブロック可")
}
{
    // e2 動かない場面: ソウルコアが乗っていなければ使えない
    const s = game("c004-e2-no-soul")
    enableSoulCore(s, { zone: "reserve" })
    s.phase = "attack"
    const atk = put(s, "p1", C004, 3) // ソウルコア無し
    const blkNoClock = put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "ソウルコア無しでアタック")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blkNoClock.instanceId }) === null, "ソウルコア無しではクロックアップ不可でブロック可")
}

console.log("=== 4. CB09-005 仮面ライダーザビー マスクドフォーム（e1 ネクサス破壊 / e2 キャストオフ） ===")
{
    const s = game("c005")
    s.phase = "main"
    s.players.p1.hand = [C005, C016]
    put(s, "p2", NEXUS, 0)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "005召喚")
    assert(s.players.p2.field.nexuses.length === 0, "相手ネクサス破壊")
    const m = s.players.p1.field.spirits[0]!
    m.cores = 2 // Lv2
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    put(s, "p2", T_BP3K, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: m.instanceId }) === null, "005キャストオフ")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C016) && s.players.p1.hand.includes(C005), "ザビーRFへキャストオフ")
}

console.log("=== 5. CB09-009 仮面ライダーカブト ライダーフォーム（e1 クロックアップ / e2 ハイパーキャストオフ） ===")
{
    // e1: Lv1･Lv2 の節なので、Lv1（コア2個＝通常1＋ソウル1→支払い後1個＝Lv1）でも効く（Q1200）
    const s = game("c009-e1-lv1")
    s.phase = "attack"
    const atk = putWithSoul(s, "p1", C009, 2) // Lv1 (Lv2は3コア)
    const blk = put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "009 Lv1アタック")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId }) !== null, "Lv1でもクロックアップ有効")
}
{
    // e2: ライフ3以下・Lv2で手札のハイパーフォームと回復状態で入れ替え
    const s = game("c009-e2-ok")
    s.phase = "attack"
    s.players.p1.life = 3
    const atk = put(s, "p1", C009, 3) // Lv2
    s.players.p1.hand = [T_HYPER]
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "009アタック（ライフ3）")
    assert(atk.cardId === T_HYPER && !atk.isRested, "ハイパーフォームと回復状態で入れ替わった")
    assert(s.players.p1.hand.includes(C009), "009は手札に戻った")
}
{
    // e2 動かない場面: ライフ4では入れ替えられない
    const s = game("c009-e2-life4")
    s.phase = "attack"
    s.players.p1.life = 4
    const atk = put(s, "p1", C009, 3) // Lv2
    s.players.p1.hand = [T_HYPER]
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "009アタック（ライフ4）")
    assert(atk.cardId === C009 && atk.isRested, "ライフ4では入れ替わらない")
}

console.log("=== 6. CB09-013 仮面ライダードレイク ライダーフォーム（e1 回復 / e2 クロックアップ） ===")
{
    const s = game("c013-e1-ok")
    s.phase = "attack"
    const atk = putWithSoul(s, "p1", C013, 3) // Lv2維持
    const hime = put(s, "p1", T_HIME, 1)
    hime.isRested = true
    const other = put(s, "p1", VANILLA, 1)
    other.isRested = true
    const blk = put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "013アタック")
    assert(!hime.isRested && other.isRested, "氷姫だけが回復した")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId }) !== null, "013-e2クロックアップ有効")
}

console.log("=== 7. CB09-015 仮面ライダーガタック ライダーフォーム（e1 2体破壊＋ドロー / e2 クロックアップ） ===")
{
    const s = game("c015")
    s.phase = "main"
    s.players.p1.hand = [C015]
    put(s, "p2", T_BP3K, 1)
    put(s, "p2", T_BP6K, 1)
    put(s, "p2", T_BP8K, 1)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "015召喚")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === T_BP8K, "BP7000以下2体破壊")
    assert(s.players.p1.hand.length === 2, "2体破壊で2ドロー")

    const s2 = game("c015-e2")
    s2.phase = "attack"
    const atk = putWithSoul(s2, "p1", C015, 2)
    const blk = put(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "015アタック")
    passFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: blk.instanceId }) !== null, "015-e2クロックアップ有効")
}

console.log("=== 8. CB09-016 仮面ライダーザビー ライダーフォーム（e1 エンド自壊 / e2a・e2b 破壊時封じ / e3 クロックアップ） ===")
{
    // e1: Lv1でお互いのエンドステップに自壊、Lv2なら破壊されない
    const s1 = game("c016-e1-own")
    put(s1, "p1", C016, 1) // Lv1
    endTurn(s1)
    assert(s1.players.p1.field.spirits.length === 0, "自分エンドステップでLv1自壊")

    const s2 = game("c016-e1-opp")
    put(s2, "p2", C016, 1) // 相手のLv1
    endTurn(s2) // p1のエンドステップ
    assert(s2.players.p2.field.spirits.length === 0, "相手エンドステップでもLv1自壊")

    const s3 = game("c016-e1-lv2")
    put(s3, "p1", C016, 2) // Lv2
    endTurn(s3)
    assert(s3.players.p1.field.spirits.length === 1, "Lv2以上は破壊されない")
}
{
    // e2a / e2b / e3: 召喚時・アタック時とも破壊時効果を発揮させない＋クロックアップ
    const s = game("c016-e2-e3")
    s.phase = "main"
    s.players.p1.hand = [C016]
    s.players.p2.hand = []
    put(s, "p2", ON_DESTROY, 3) // Lv2 BP5000・破壊時手札戻し
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "016召喚")
    assert(s.players.p2.trashCards.includes(ON_DESTROY) && !s.players.p2.hand.includes(ON_DESTROY), "e2a: 破壊時効果が発揮せずトラッシュへ")

    const atk = s.players.p1.field.spirits[0]!
    enableSoulCore(s)
    atk.cores = 2
    s.players.p1.soulCore = { zone: "instance", instanceId: atk.instanceId }
    refreshLevelAsOverrides(s)
    put(s, "p2", ON_DESTROY, 3)
    const blk = put(s, "p2", T_BP8K, 1) // BP7000超で破壊対象外
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "016アタック")
    assert(s.players.p2.trashCards.filter((id) => id === ON_DESTROY).length === 2, "e2b: アタック時も破壊時効果封じ")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId }) !== null, "016-e3クロックアップ有効")
}

console.log("=== 9. CB09-025 仮面ライダーカブト ライダーフォーム ［2］（e1 セット耐性 / e2 バースト / e3 クロックアップ） ===")
{
    // e1: トラッシュに仮面がある間だけ相手の効果を受けない
    const s = game("c025-e1")
    s.players.p1.burst = C025
    assert(!isBurstSetImmune(s, "p1", C025, "p2"), "トラッシュに仮面が無ければ耐性なし")
    s.players.p1.trashCards = [C001] // 系統:仮面
    assert(isBurstSetImmune(s, "p1", C025, "p2"), "トラッシュに仮面があれば相手の効果を受けない")
    assert(!isBurstSetImmune(s, "p1", C025, "p1"), "自分の効果は受ける")
}
{
    // e2: ライフ減少後バースト→BP10000以下スピリット/アルティメット3体破壊→無償召喚
    const s = game("c025-e2")
    s.players.p1.burst = C025
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppAtk = put(s, "p2", T_BP6K, 1)
    put(s, "p2", ULTIMATE, 1) // BP6000 アルティメット
    put(s, "p2", T_BP8K, 1)
    put(s, "p2", T_BP11K, 1) // BP10000超・対象外
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける→バースト発動")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === T_BP11K, "BP10000以下スピリット破壊、BP11000は残る")
    assert(s.players.p2.field.ultimates.length === 0, "BP10000以下アルティメットも破壊")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C025) && s.players.p1.burst === null, "効果発揮後に無償召喚")
}
{
    // e3: クロックアップ
    const s = game("c025-e3")
    s.phase = "attack"
    const atk = putWithSoul(s, "p1", C025, 2)
    const blk = put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "025アタック")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId }) !== null, "025-e3クロックアップ有効")
}

console.log("=== 10. CB10-001 仮面ライダーサソード マスクドフォーム（e1 キャストオフ / e2 Lv2ドロー） ===")
{
    // Lv1: キャストオフ可・ドロー不可
    const s = game("d001-lv1")
    s.phase = "attack"
    const m = put(s, "p1", D001, 1) // Lv1
    s.players.p1.hand = [C004]
    put(s, "p2", T_BP3K, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: m.instanceId }) === null, "CB10-001 Lv1アタック")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C004) && s.players.p1.hand.includes(D001), "Lv1でもキャストオフ可")
    assert(s.players.p1.hand.length === 1, "Lv1ではドローしない")

    // Lv2: キャストオフ対象なし→ドローだけ発動
    const s2 = game("d001-lv2-draw")
    s2.phase = "attack"
    const m2 = put(s2, "p1", D001, 2) // Lv2
    s2.players.p1.hand = []
    assert(handleAction(s2, "p1", { type: "attack", instanceId: m2.instanceId }) === null, "CB10-001 Lv2アタック")
    assert(s2.players.p1.hand.length === 1, "Lv2で1ドロー")
}

console.log("=== 11. CB10-002 仮面ライダードレイク マスクドフォーム（e1 3枚オープン / e2 キャストオフ） ===")
{
    // e1: ライダーフォーム/ハイパーフォームすべて手札・残りデッキ下
    const s = game("d002-e1")
    s.phase = "attack"
    const m = put(s, "p1", D002, 1) // Lv1
    s.players.p1.deck = [C013, T_HYPER, T_BP4K, VANILLA]
    assert(handleAction(s, "p1", { type: "attack", instanceId: m.instanceId }) === null, "CB10-002 Lv1アタック")
    assert(s.players.p1.hand.includes(C013) && s.players.p1.hand.includes(T_HYPER), "RFとHFすべて手札に加わった")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === T_BP4K, "残りはデッキの下に戻った")

    // e2: キャストオフ
    const s2 = game("d002-e2")
    s2.phase = "attack"
    const m2 = put(s2, "p1", D002, 2) // Lv2
    s2.players.p1.hand = [C013]
    put(s2, "p2", T_BP3K, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: m2.instanceId }) === null, "CB10-002 Lv2アタック")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === C013) && s2.players.p1.hand.includes(D002), "ドレイクRFへキャストオフ")
    assert(s2.players.p2.field.spirits.length === 0, "BP5000以下破壊")
}

summary()
