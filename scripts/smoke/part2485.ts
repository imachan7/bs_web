// smoke パート2485（CB15 u02 13枚：CB15-045〜056・058、および部品 C15B-2〜C15B-9）
import {
    act,
    assert,
    createGame,
    putOnField,
    resolveAction,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { countSymbols, instColors } from "../../shared/rules"
import { blockExhaustSpiritRequired, canBlock } from "../../shared/block"
import type { CardData, GameState } from "../../server/src/type"

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000）
const COST0_SPIRIT = "BS01-001" // ゴラドン（赤・コスト0）
const COST5_SPIRIT = "BS03-009" // 火吹きメルト（赤・コスト5・BP3000/5000）
const GREEN_NEXUS = "BS01-106" // 隠されたる賢者の樹（緑ネクサス）
const KAMEN_SENKI_5 = "CB10-064" // 仮面ライダータイガ（コスト6・仮面/戦騎）
const KAMEN_SENKI_3 = "CB10-005" // 仮面ライダー龍騎（コスト3・仮面/戦騎）
const KAMEN_DOMA = "CB09-008" // ディケイドウィザード（コスト3・仮面/導魔）
const SET_IMMUNE_BURST = "BS52-RV007" // 選ばれし探索者アレックス（セット耐性・ライフ減少後バースト）
const SUMMON_TRIGGER_SPIRIT = "BS01-007" // ハンマドレイク（赤・コスト2・召喚時持ち）
const DECK: Record<string, number> = { [RED_VANILLA]: 40 }

const TEMP_CARD_IDS: string[] = []
function reg(card: CardData): string {
    if (!CARD_DB.has(card.cardId)) {
        CARD_DB.set(card.cardId, card)
        TEMP_CARD_IDS.push(card.cardId)
    }
    return card.cardId
}

const SUPER_ARMOR_GREEN = reg({
    cardId: "T2485-SA-GREEN",
    name: "仮超装甲緑スピリット",
    type: "spirit",
    colors: ["white"],
    cost: 4,
    reduction: [],
    family: ["機人"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2485-SA-GREEN-e1",
            kind: "keyword",
            keyword: "superArmor",
            levels: [1],
            colors: ["green"],
        },
    ],
})

const CANT_EXHAUST_SPIRIT = reg({
    cardId: "T2485-CANT-EXHAUST",
    name: "仮疲労しないスピリット",
    type: "spirit",
    colors: ["white"],
    cost: 4,
    reduction: [],
    family: ["機人"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2485-CANT-EXHAUST-e1",
            kind: "exhaustImmunityGrant",
            levels: [1],
            scope: "self",
        },
    ],
})

const COST7_KAMEN = reg({
    cardId: "T2485-COST7-KAMEN",
    name: "仮コスト7仮面",
    type: "spirit",
    colors: ["green"],
    cost: 7,
    reduction: [],
    family: ["仮面"],
    levels: [{ level: 1, cores: 1, bp: 7000 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const COST8_SPIRIT = reg({
    cardId: "T2485-COST8",
    name: "仮コスト8スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 8,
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

const COST9_SPIRIT = reg({
    cardId: "T2485-COST9",
    name: "仮コスト9スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 9,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 9000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const IMMUNE_MAGIC_SPIRIT = reg({
    cardId: "T2485-IMMUNE-MAGIC",
    name: "仮マジック耐性スピリット",
    type: "spirit",
    colors: ["white"],
    cost: 4,
    reduction: [],
    family: ["機人"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2485-IMMUNE-MAGIC-e1",
            kind: "constraint",
            levels: [1],
            constraint: { type: "immuneToEffects", from: "opponent", against: ["magic"] },
        },
    ],
})

const C15B8_MOCK_MAGIC = reg({
    cardId: "T2485-C15B8-MAGIC",
    name: "仮C15B8離脱耐性マジック",
    type: "magic",
    colors: ["yellow"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2485-C15B8-MAGIC-e1",
            kind: "magic",
            timing: "flash",
            action: {
                type: "targetChoiceLendThisTurn",
                side: "own",
                filter: { familyAll: ["仮面", "導魔"] },
            },
        },
        {
            id: "T2485-C15B8-MAGIC-e2",
            kind: "reviveOnDestroy",
            levels: null,
            lentOnly: true,
            scope: "chosenInstance",
            when: { byOpponentEffect: true },
            alsoOnReturn: "leave",
            revived: { rested: true },
            optional: true,
        },
    ],
})

function drainYes(state: GameState, maxSteps = 20): void {
    for (let i = 0; i < maxSteps && state.pendingChoice !== null; i++) {
        const pc = state.pendingChoice
        if (pc.kind === "option") {
            const yes = pc.options?.[0]
            if (yes !== undefined) act(state, pc.pid, { type: "resolveChoice", option: yes })
            else act(state, pc.pid, { type: "resolveChoice" })
        } else if (pc.kind === "target") {
            const cand = pc.candidates[0]
            if (cand !== undefined) act(state, pc.pid, { type: "resolveChoice", instanceId: cand })
            else act(state, pc.pid, { type: "resolveChoice" })
        } else if (pc.kind === "card") {
            const raw = pc.candidates[0]; const idx = raw !== undefined ? Number(raw) : undefined
            if (idx !== undefined) act(state, pc.pid, { type: "resolveChoice", cardIndex: idx })
            else act(state, pc.pid, { type: "resolveChoice" })
        } else if (pc.kind === "order") {
            const keys = pc.orderPick?.keys
            if (keys !== undefined) act(state, pc.pid, { type: "resolveChoice", order: keys })
            else break
        } else {
            break
        }
    }
}

function advanceToAttack(state: GameState): void {
    state.phase = "attack"
    state.turnPlayer = "p1"
    state.turn = 2
    refreshLevelAsOverrides(state)
}

function setBurst(state: GameState, pid: "p1" | "p2", cardId: string): void {
    state.players[pid].burst = cardId
}

// ============================================================
// 1. CB15-045 仮面ライダーベルデ
// ============================================================
console.log("=== 1. CB15-045 仮面ライダーベルデ ===")
{
    // 1a. シンボル・軽減シンボルは赤としても扱うが、色は緑1色（Q14476）
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    s.phase = "main"
    s.turnPlayer = "p1"
    s.turn = 2
    putOnField(s, "p1", RED_VANILLA, 1) // 赤シンボル1
    s.players.p1.hand = ["CB15-045"]
    s.players.p1.reserve = 6 // コスト5(緑3軽減) → 赤シンボル1で軽減されてコスト2 + 維持コア1 = 3コア必要
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const verde = s.players.p1.field.spirits.find((i) => i.cardId === "CB15-045")!
    assert(verde !== undefined, "CB15-045: 赤シンボル軽減で召喚できる")
    assert(s.players.p1.reserve === 1, `CB15-045: コスト5-軽減1=4支払い+維持1で残1（実際:${s.players.p1.reserve}）`)
    const rSym = countSymbols(s.players.p1, ["red"]), gSym = countSymbols(s.players.p1, ["green"])
    assert(rSym >= 2 && gSym >= 1, `CB15-045: 場で赤/緑シンボルを供給（red:${rSym}, green:${gSym}）`)
    const cols = instColors(verde)
    assert(cols.includes("green") && !cols.includes("red"), `CB15-045: 色は緑1色のまま（実際:${cols.join(",")}）`)

    // 1b. Lv2 アタック時：ブロックされない／Lv1ではブロックされる
    const s2 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s2)
    const vLv1 = putOnField(s2, "p1", "CB15-045", 1) // Lv1
    const oppBlk = putOnField(s2, "p2", RED_VANILLA, 1)
    act(s2, "p1", { type: "attack", instanceId: vLv1.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    assert(canBlock(s2, "p2", oppBlk, "p1", vLv1) === null, "CB15-045: Lv1はブロックされる")
    act(s2, "p2", { type: "block", instanceId: oppBlk.instanceId })
    drainYes(s2)

    const s3 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s3)
    const vLv2 = putOnField(s3, "p1", "CB15-045", 3) // Lv2
    const oppBlk2 = putOnField(s3, "p2", RED_VANILLA, 1)
    act(s3, "p1", { type: "attack", instanceId: vLv2.instanceId })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "pass" })
    assert(canBlock(s3, "p2", oppBlk2, "p1", vLv2) !== null, "CB15-045: Lv2はブロックされない")

    // 1c. Lv1-2 自分のアタックステップ：仮面+戦騎コスト5以上がアタック中、セット耐性持ちバーストも発揮不可（Q14477）
    const s4 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s4)
    putOnField(s4, "p1", "CB15-045", 1)
    const att5 = putOnField(s4, "p1", KAMEN_SENKI_5, 1)
    setBurst(s4, "p2", SET_IMMUNE_BURST)
    s4.players.p2.reserve = 5
    act(s4, "p1", { type: "attack", instanceId: att5.instanceId })
    act(s4, "p2", { type: "pass" })
    act(s4, "p1", { type: "pass" })
    act(s4, "p2", { type: "takeLife" })
    drainYes(s4)
    assert(s4.players.p2.field.spirits.every((i) => i.cardId !== SET_IMMUNE_BURST), "CB15-045: 仮面+戦騎コスト5以上アタック中はセット耐性バーストも効果発揮不可")

    // 1d. コスト4以下の仮面+戦騎のアタック中はバーストを止めない
    const s5 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s5)
    putOnField(s5, "p1", "CB15-045", 1)
    const att3 = putOnField(s5, "p1", KAMEN_SENKI_3, 1)
    setBurst(s5, "p2", SET_IMMUNE_BURST)
    s5.players.p2.reserve = 5
    act(s5, "p1", { type: "attack", instanceId: att3.instanceId })
    act(s5, "p2", { type: "pass" })
    act(s5, "p1", { type: "pass" })
    act(s5, "p2", { type: "takeLife" })
    drainYes(s5)
    assert(s5.players.p2.field.spirits.some((i) => i.cardId === SET_IMMUNE_BURST), "CB15-045: コスト4以下のアタック中はバーストが発揮する")
}

// ============================================================
// 2. CB15-046 仮面ライダーバルカン アサルトウルフ ［2］
// ============================================================
console.log("=== 2. CB15-046 仮面ライダーバルカン アサルトウルフ ［2］ ===")
{
    // 2a. 【チェンジ】1体疲労＋1体重疲労＋仮面コスト6以下と回復入れ替え（1体しかいなければ同一対象可）
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s)
    const ally = putOnField(s, "p1", KAMEN_SENKI_3, 1)
    ally.isRested = true
    const att = putOnField(s, "p1", RED_VANILLA, 1)
    const opp1 = putOnField(s, "p2", RED_VANILLA, 1)
    s.players.p1.hand = ["CB15-046"]
    s.players.p1.reserve = 10
    act(s, "p1", { type: "attack", instanceId: att.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-046-e1" })
    drainYes(s)
    assert(opp1.heavyRested === true, "CB15-046: 相手1体のみでも疲労＋重疲労で重疲労状態になる")
    const swapped = s.players.p1.field.spirits.find((i) => i.cardId === "CB15-046")
    assert(swapped !== undefined && !swapped.isRested, "CB15-046: 仮面コスト6以下と回復状態で入れ替わる")

    // 2b. コスト7以上の仮面とは入れ替えられない
    const s2 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s2)
    putOnField(s2, "p1", COST7_KAMEN, 1)
    const att2 = putOnField(s2, "p1", RED_VANILLA, 1)
    putOnField(s2, "p2", RED_VANILLA, 1)
    s2.players.p1.hand = ["CB15-046"]
    s2.players.p1.reserve = 10
    act(s2, "p1", { type: "attack", instanceId: att2.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-046-e1" })
    drainYes(s2)
    assert(s2.players.p1.field.spirits.every((i) => i.cardId !== "CB15-046") && s2.players.p1.trashCards.includes("CB15-046"), "CB15-046: コスト7以上とは入れ替えられずトラッシュへ")

    // 2c. Lv2アタック時：コア+1＋バトル中バースト不可（セット耐性貫通 Q14481）、Lv1では不発
    const s3 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s3)
    const vul = putOnField(s3, "p1", "CB15-046", 3) // Lv2
    setBurst(s3, "p2", SET_IMMUNE_BURST)
    s3.players.p2.reserve = 5
    act(s3, "p1", { type: "attack", instanceId: vul.instanceId })
    assert(vul.cores === 4, `CB15-046: Lv2アタック時にコア+1（実際:${vul.cores}）`)
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "takeLife" })
    drainYes(s3)
    assert(s3.players.p2.field.spirits.every((i) => i.cardId !== SET_IMMUNE_BURST), "CB15-046: バトル中はセット耐性バーストも効果発揮不可")

    // Lv1ではバースト発揮する
    const s4 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s4)
    const vul1 = putOnField(s4, "p1", "CB15-046", 1) // Lv1
    setBurst(s4, "p2", SET_IMMUNE_BURST)
    s4.players.p2.reserve = 5
    act(s4, "p1", { type: "attack", instanceId: vul1.instanceId })
    assert(vul1.cores === 1, "CB15-046: Lv1ではコア+1しない")
    act(s4, "p2", { type: "pass" })
    act(s4, "p1", { type: "pass" })
    act(s4, "p2", { type: "takeLife" })
    drainYes(s4)
    assert(s4.players.p2.field.spirits.some((i) => i.cardId === SET_IMMUNE_BURST), "CB15-046: Lv1ではバーストが発揮する")
}

// ============================================================
// 3. CB15-047 仮面ライダーW サイクロンジョーカーエクストリーム ［3］（C15B-2・C15B-3）
// ============================================================
console.log("=== 3. CB15-047 仮面ライダーW サイクロンジョーカーエクストリーム ［3］ ===")
{
    // 3a. e1: 相手トラッシュ5枚以上→コア+2＋相手手札+手元4枚以上の間バースト不可（セット耐性貫通・Q14483/Q14484）
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s)
    const w = putOnField(s, "p1", "CB15-047", 1) // Lv1
    s.players.p2.trashCards = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]
    s.players.p2.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA]
    s.players.p2.tegamoto = [RED_VANILLA] // 合計4枚
    setBurst(s, "p2", SET_IMMUNE_BURST)
    s.players.p2.reserve = 5
    act(s, "p1", { type: "attack", instanceId: w.instanceId })
    drainYes(s)
    assert(w.cores === 3, `CB15-047-e1: 相手トラッシュ5枚以上でコア+2（実際:${w.cores}）`)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    drainYes(s)
    assert(s.players.p2.field.spirits.every((i) => i.cardId !== SET_IMMUNE_BURST), "CB15-047-e1: 手札+手元4枚以上でセット耐性バースト不可")

    // 3b. バトル途中で相手手札+手元が3枚以下になれば解除される（C15B-2 activeWhile動的評価）
    const sDyn = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(sDyn)
    const wDyn = putOnField(sDyn, "p1", "CB15-047", 1)
    sDyn.players.p2.trashCards = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]
    sDyn.players.p2.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA] // 解決時4枚
    setBurst(sDyn, "p2", SET_IMMUNE_BURST)
    sDyn.players.p2.reserve = 5
    act(sDyn, "p1", { type: "attack", instanceId: wDyn.instanceId })
    drainYes(sDyn)
    sDyn.players.p2.hand.pop() // 3枚に減る
    act(sDyn, "p2", { type: "pass" })
    act(sDyn, "p1", { type: "pass" })
    act(sDyn, "p2", { type: "takeLife" })
    drainYes(sDyn)
    assert(sDyn.players.p2.field.spirits.some((i) => i.cardId === SET_IMMUNE_BURST), "CB15-047-e1: 途中で手札+手元3枚以下ならバースト可")

    // 3c. 解決時に相手トラッシュ4枚以下なら手札4枚以上でもバースト可（Q14483）
    const sNo = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(sNo)
    const wNo = putOnField(sNo, "p1", "CB15-047", 1)
    sNo.players.p2.trashCards = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA] // 4枚
    sNo.players.p2.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]
    setBurst(sNo, "p2", SET_IMMUNE_BURST)
    sNo.players.p2.reserve = 5
    act(sNo, "p1", { type: "attack", instanceId: wNo.instanceId })
    drainYes(sNo)
    assert(wNo.cores === 1, "CB15-047-e1: トラッシュ4枚以下でコア+2しない")
    act(sNo, "p2", { type: "pass" })
    act(sNo, "p1", { type: "pass" })
    act(sNo, "p2", { type: "takeLife" })
    drainYes(sNo)
    assert(sNo.players.p2.field.spirits.some((i) => i.cardId === SET_IMMUNE_BURST), "CB15-047-e1: トラッシュ4枚以下ならバースト可（Q14483）")

    // 3d. e2: Lv2-3 相手ライフ3以上で3体疲労＋相手3体以下の間緑シンボル+1（C15B-3 activeWhile動的評価・Q14485）
    const s2 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s2)
    const w2 = putOnField(s2, "p1", "CB15-047", 3) // Lv2
    const o1 = putOnField(s2, "p2", RED_VANILLA, 1)
    const o2 = putOnField(s2, "p2", RED_VANILLA, 1)
    const o3 = putOnField(s2, "p2", RED_VANILLA, 1)
    s2.players.p2.life = 4
    act(s2, "p1", { type: "attack", instanceId: w2.instanceId })
    drainYes(s2)
    assert(o1.isRested && o2.isRested && o3.isRested, "CB15-047-e2: 相手3体を疲労")
    assert(countSymbols(s2.players.p1, ["green"]) === 2, `CB15-047-e2: 相手3体以下で緑シンボル+1（実際:${countSymbols(s2.players.p1, ["green"])}）`)
    // 相手が4体になるとシンボル+1が消える
    putOnField(s2, "p2", RED_VANILLA, 1)
    refreshLevelAsOverrides(s2)
    assert(countSymbols(s2.players.p1, ["green"]) === 1, `CB15-047-e2: 相手4体以上で緑シンボル+1が消える（実際:${countSymbols(s2.players.p1, ["green"])}）`)

    // 解決時に相手ライフ2以下なら相手3体以下でもシンボル増えない（Q14485）
    const s2No = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s2No)
    const w2No = putOnField(s2No, "p1", "CB15-047", 3)
    const oNo = putOnField(s2No, "p2", RED_VANILLA, 1)
    s2No.players.p2.life = 2
    act(s2No, "p1", { type: "attack", instanceId: w2No.instanceId })
    drainYes(s2No)
    assert(!oNo.isRested && countSymbols(s2No.players.p1, ["green"]) === 1, "CB15-047-e2: 相手ライフ2以下では疲労もシンボル追加もしない（Q14485）")
}

// ============================================================
// 4. CB15-048 仮面ライダーW ファングジョーカー ［2］（C15B-4）
// ============================================================
console.log("=== 4. CB15-048 仮面ライダーW ファングジョーカー ［2］ ===")
{
    // 4a. C15B-4: 自分の緑ネクサスが相手の効果で破壊されたとき1コスト支払って召喚
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    s.phase = "main"
    s.turnPlayer = "p2"
    s.turn = 2
    putOnField(s, "p1", GREEN_NEXUS, 1)
    s.players.p1.hand = ["CB15-048"]
    s.players.p1.reserve = 3 // コスト1 + 維持1
    const oppSrc = putOnField(s, "p2", RED_VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, nexus: "only" })
    drainYes(s)
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "CB15-048"), "CB15-048-e1: 緑ネクサスが相手効果で破壊されると1コストで召喚")
    assert(s.players.p1.reserve === 2, `CB15-048-e1: 破壊ネクサス+1・1コスト支払い・維持1で残2（実際:${s.players.p1.reserve}）`)

    // 自分の効果で破壊されたときは召喚できない
    const sOwn = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    sOwn.phase = "main"
    sOwn.turnPlayer = "p1"
    sOwn.turn = 2
    putOnField(sOwn, "p1", GREEN_NEXUS, 1)
    sOwn.players.p1.hand = ["CB15-048"]
    sOwn.players.p1.reserve = 3
    const ownSrc = putOnField(sOwn, "p1", RED_VANILLA, 1)
    resolveAction(sOwn, "p1", ownSrc, { type: "destroy", count: 1, side: "own", nexus: "only" })
    drainYes(sOwn)
    assert(sOwn.players.p1.field.spirits.every((i) => i.cardId !== "CB15-048"), "CB15-048-e1: 自分の効果での破壊では召喚できない")

    // 4b. e2 & e3: アタック時相手1枚破棄＋相手2体以上で2体重疲労、Lv2バトル終了時ターン1回回復
    const s2 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s2)
    const fj = putOnField(s2, "p1", "CB15-048", 3) // Lv2
    s2.players.p2.hand = [RED_VANILLA, COST5_SPIRIT]
    const op1 = putOnField(s2, "p2", RED_VANILLA, 1)
    const op2 = putOnField(s2, "p2", RED_VANILLA, 1)
    act(s2, "p1", { type: "attack", instanceId: fj.instanceId })
    drainYes(s2)
    assert(s2.players.p2.hand.length === 1, "CB15-048-e2: 相手が1枚手札破棄")
    assert(op1.heavyRested === true && op2.heavyRested === true, "CB15-048-e2: 相手2体以上で2体を重疲労")
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "takeLife" })
    drainYes(s2)
    assert(!fj.isRested, "CB15-048-e3: バトル終了時に回復できる（1回目）")

    // 同ターン2回目のアタックでは回復できない
    act(s2, "p1", { type: "attack", instanceId: fj.instanceId })
    drainYes(s2)
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "takeLife" })
    drainYes(s2)
    assert(fj.isRested, "CB15-048-e3: 同ターン2回目は回復できない")

    // 相手1体だけのときは重疲労しない
    const s3 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s3)
    const fj1 = putOnField(s3, "p1", "CB15-048", 1) // Lv1
    const sole = putOnField(s3, "p2", RED_VANILLA, 1)
    act(s3, "p1", { type: "attack", instanceId: fj1.instanceId })
    drainYes(s3)
    assert(!sole.heavyRested && !sole.isRested, "CB15-048-e2: 相手1体のみでは重疲労しない")
}

// ============================================================
// 5. CB15-049 仮面ライダーバルキリー ライトニングホーネット ［2］（C15B-5）
// ============================================================
console.log("=== 5. CB15-049 仮面ライダーバルキリー ライトニングホーネット ［2］ ===")
{
    // 5a. 【チェンジ】相手1体疲労でボイド→リザーブ+1＋入れ替え
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s)
    const ally = putOnField(s, "p1", KAMEN_SENKI_3, 1)
    const opp = putOnField(s, "p2", RED_VANILLA, 1)
    s.players.p1.hand = ["CB15-049"]
    s.players.p1.reserve = 6
    act(s, "p1", { type: "attack", instanceId: ally.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-049-e1" })
    drainYes(s)
    assert(opp.isRested, "CB15-049-e1: 相手1体を疲労")
    assert(s.players.p1.reserve === 3, `CB15-049-e1: 4支払い+1回復=残3（実際:${s.players.p1.reserve}）`)
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "CB15-049"), "CB15-049-e1: 仮面コスト6以下と入れ替え成功")

    // 5b. Q14490: 疲労できる相手がいなければコア+1も入れ替えも起きずトラッシュへ
    const sFail = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(sFail)
    const allyF = putOnField(sFail, "p1", KAMEN_SENKI_3, 1)
    sFail.players.p1.hand = ["CB15-049"]
    sFail.players.p1.reserve = 6
    act(sFail, "p1", { type: "attack", instanceId: allyF.instanceId })
    act(sFail, "p2", { type: "pass" })
    act(sFail, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-049-e1" })
    drainYes(sFail)
    assert(sFail.players.p1.reserve === 2, `CB15-049-e1 Q14490: コア+1しない（実際:${sFail.players.p1.reserve}）`)
    assert(sFail.players.p1.field.spirits.every((i) => i.cardId !== "CB15-049") && sFail.players.p1.trashCards.includes("CB15-049"), "CB15-049-e1 Q14490: 入れ替えも起きずトラッシュへ")

    // 5c. C15B-5 Lv2: 仮面アタック時、相手は別スピリット1体を疲労させなければブロックできない（Q14491-Q14494）
    const s2 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s2)
    putOnField(s2, "p1", "CB15-049", 3) // Lv2
    const kAtt = putOnField(s2, "p1", KAMEN_SENKI_3, 1)
    const saOpp = putOnField(s2, "p2", SUPER_ARMOR_GREEN, 1)
    act(s2, "p1", { type: "attack", instanceId: kAtt.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    assert(blockExhaustSpiritRequired(s2, "p1", kAtt) === true, "CB15-049-e2: 必要疲労数1")
    // 1体しかいないと超装甲：緑でもブロック不可（Q14492/Q14493）
    assert(canBlock(s2, "p2", saOpp, "p1", kAtt) !== null, "CB15-049-e2 Q14492/93: 相手1体のみは超装甲：緑でもブロック不可")
    // 「疲労しない」持ちがもう1体いても疲労させられないのでブロック不可（Q14492）
    putOnField(s2, "p2", CANT_EXHAUST_SPIRIT, 1)
    assert(canBlock(s2, "p2", saOpp, "p1", kAtt) !== null, "CB15-049-e2 Q14492: 疲労できないスピリットはコストにできない")
    // 通常の回復スピリットがいれば、それを疲労させて超装甲：緑でブロック可能（Q14491/Q14493）
    const sac = putOnField(s2, "p2", RED_VANILLA, 1)
    assert(canBlock(s2, "p2", saOpp, "p1", kAtt) === null, "CB15-049-e2 Q14491: 別に疲労できる相手がいればブロック可能")
    act(s2, "p2", { type: "block", instanceId: saOpp.instanceId })
    drainYes(s2)
    assert(sac.isRested, "CB15-049-e2 Q14491: 別の相手スピリットが疲労してブロック成立")

    // Lv1では制約なし
    const sLv1 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(sLv1)
    putOnField(sLv1, "p1", "CB15-049", 1) // Lv1
    const kAtt1 = putOnField(sLv1, "p1", KAMEN_SENKI_3, 1)
    const soleOpp = putOnField(sLv1, "p2", RED_VANILLA, 1)
    act(sLv1, "p1", { type: "attack", instanceId: kAtt1.instanceId })
    act(sLv1, "p2", { type: "pass" })
    act(sLv1, "p1", { type: "pass" })
    assert(canBlock(sLv1, "p2", soleOpp, "p1", kAtt1) === null, "CB15-049-e2: Lv1では制約なし")
}

// ============================================================
// 6. CB15-050 仮面ライダーゼロワン メタルクラスタホッパー ［2］
// ============================================================
console.log("=== 6. CB15-050 仮面ライダーゼロワン メタルクラスタホッパー ［2］ ===")
{
    // 6a. バースト：相手の召喚時発揮後にコスト合計15まで好きなだけ疲労（途中で止める・16以上不可）＋無償召喚
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    s.interactiveTargets = true
    s.phase = "main"
    s.turnPlayer = "p2"
    s.turn = 2
    setBurst(s, "p1", "CB15-050")
    s.players.p1.reserve = 4
    const o8 = putOnField(s, "p2", COST8_SPIRIT, 2)
    const o9 = putOnField(s, "p2", COST9_SPIRIT, 1) // 8+9=17 > 15
    s.players.p2.hand = [SUMMON_TRIGGER_SPIRIT]
    s.players.p2.reserve = 5
    act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
    for (let i = 0; i < 5 && s.pendingChoice && s.pendingChoice.pid === "p2"; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target" && pc.candidates[0] !== undefined) act(s, "p2", { type: "resolveChoice", instanceId: pc.candidates[0] })
        else if (pc.kind === "option" && pc.options?.[0] !== undefined) act(s, "p2", { type: "resolveChoice", option: pc.options[0] })
        else break
    }
    // バースト発動確認 → 発動
    assert(s.pendingChoice?.kind === "option", "CB15-050-e1: 相手召喚時発揮後にバースト確認が出る")
    const bOpt = s.pendingChoice?.kind === "option" ? s.pendingChoice.options?.[0] : undefined
    if (bOpt !== undefined) act(s, "p1", { type: "resolveChoice", option: bOpt })
    // コスト8を選ぶ → 残り枠7なのでコスト9は候補に入らない、コスト2(召喚したやつ)は入るがここで任意に止める
    assert(s.pendingChoice?.kind === "target", "CB15-050-e1: 疲労対象選択が出る")
    act(s, "p1", { type: "resolveChoice", instanceId: o8.instanceId })
    assert(s.pendingChoice?.kind === "target" && !s.pendingChoice.candidates.includes(o9.instanceId), "CB15-050-e1: 合計15を超えるコスト9は選べない")
    // 途中で止める（skip）
    act(s, "p1", { type: "resolveChoice" })
    drainYes(s)
    assert(o8.isRested && !o9.isRested, "CB15-050-e1: コスト8のみ疲労し途中で止められる")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "CB15-050"), "CB15-050-e1: 効果発揮後に無償召喚")

    // 6b. Lv2アタック時：コスト合計15まで疲労状態の相手を好きなだけデッキ下へ（途中停止・回復除外）
    const s2 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    s2.interactiveTargets = true
    advanceToAttack(s2)
    const z0 = putOnField(s2, "p1", "CB15-050", 3) // Lv2
    const r8 = putOnField(s2, "p2", COST8_SPIRIT, 1)
    r8.isRested = true
    const r5 = putOnField(s2, "p2", COST5_SPIRIT, 1)
    r5.isRested = true
    const fresh = putOnField(s2, "p2", RED_VANILLA, 1) // 回復状態
    act(s2, "p1", { type: "attack", instanceId: z0.instanceId })
    assert(s2.pendingChoice?.kind === "target" && !s2.pendingChoice.candidates.includes(fresh.instanceId), "CB15-050-e2: 回復状態の相手は対象外")
    act(s2, "p1", { type: "resolveChoice", instanceId: r8.instanceId })
    // 途中で止める
    act(s2, "p1", { type: "resolveChoice" })
    drainYes(s2)
    assert(s2.players.p2.field.spirits.every((i) => i.instanceId !== r8.instanceId), "CB15-050-e2: 選んだ疲労スピリットをデッキ下へ")
    assert(s2.players.p2.field.spirits.some((i) => i.instanceId === r5.instanceId), "CB15-050-e2: 途中で止めると残りは場に残る")
}

// ============================================================
// 7. CB15-051 仮面ライダーランペイジバルカン ［2］（C15B-6）
// ============================================================
console.log("=== 7. CB15-051 仮面ライダーランペイジバルカン ［2］ ===")
{
    // 7a. 【チェンジ】疲労状態の相手2体をデッキ下へ＋仮面コスト6以下と入れ替え
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s)
    const ally = putOnField(s, "p1", KAMEN_SENKI_3, 1)
    const r1 = putOnField(s, "p2", RED_VANILLA, 1)
    const r2 = putOnField(s, "p2", RED_VANILLA, 1)
    r1.isRested = true
    r2.isRested = true
    const fresh = putOnField(s, "p2", RED_VANILLA, 1)
    s.players.p1.hand = ["CB15-051"]
    s.players.p1.reserve = 10
    act(s, "p1", { type: "attack", instanceId: ally.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-051-e1" })
    drainYes(s)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.instanceId === fresh.instanceId, "CB15-051-e1: 疲労2体をデッキ下へ戻し回復は残る")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "CB15-051"), "CB15-051-e1: 仮面コスト6以下と入れ替え")

    // 7b. C15B-6 Lv2-3 アタック時フラッシュ：トラッシュの「ゼロワン」/「バルカン」の【チェンジ】を無償使用、トラッシュから移動しない（入れ替え無し）、ターン1回
    const s2 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s2)
    const ramp = putOnField(s2, "p1", "CB15-051", 3) // Lv2
    s2.players.p1.trashCards = ["CB15-046"] // 仮面ライダーバルカン
    const opp = putOnField(s2, "p2", RED_VANILLA, 1)
    act(s2, "p1", { type: "attack", instanceId: ramp.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "activateAbility", instanceId: ramp.instanceId, effectId: "CB15-051-e2" })
    drainYes(s2)
    assert(opp.heavyRested === true, "CB15-051-e2: トラッシュのバルカンの【チェンジ】効果が解決")
    assert(s2.players.p1.trashCards.includes("CB15-046"), "CB15-051-e2: 使用したカードはトラッシュから移動しない")
    assert(s2.players.p1.field.spirits.some((i) => i.instanceId === ramp.instanceId), "CB15-051-e2: 入れ替えは起きない")
    // 同ターン2回目は使えない
    act(s2, "p2", { type: "pass" })
    const secondRes = act(s2, "p1", { type: "activateAbility", instanceId: ramp.instanceId, effectId: "CB15-051-e2" })
    assert(secondRes !== null, "CB15-051-e2: 同ターン2回目は起動できない")
}

// ============================================================
// 8. CB15-052 仮面ライダーファム
// ============================================================
console.log("=== 8. CB15-052 仮面ライダーファム ===")
{
    // 8a. 赤軽減＋赤/白シンボル、色は白1色（Q14499）＋召喚時コア+1
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    s.phase = "main"
    s.turnPlayer = "p1"
    s.turn = 2
    putOnField(s, "p1", RED_VANILLA, 1) // 赤シンボル1
    s.players.p1.hand = ["CB15-052"]
    s.players.p1.reserve = 4 // コスト3(白2軽減)→赤シンボル1で2支払い+維持1=3
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const fem = s.players.p1.field.spirits.find((i) => i.cardId === "CB15-052")!
    assert(fem !== undefined && fem.cores === 2, `CB15-052: 召喚時コア+1（実際:${fem?.cores}）`)
    const rSym = countSymbols(s.players.p1, ["red"]), wSym = countSymbols(s.players.p1, ["white"])
    assert(rSym >= 2 && wSym >= 1, "CB15-052: 赤/白シンボルを供給")
    const cols = instColors(fem)
    assert(cols.includes("white") && !cols.includes("red"), "CB15-052 Q14499: 色は白1色のまま")

    // 8b. ブロック時コア+1＋Lv2-3は相手のスピリット/マジック効果を受けない
    const s2 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s2)
    const oppAtt = putOnField(s2, "p1", RED_VANILLA, 1)
    const fem2 = putOnField(s2, "p2", "CB15-052", 3) // Lv2
    // 相手スピリット効果（破壊）は受けない
    resolveAction(s2, "p1", oppAtt, { type: "destroy", count: 1 })
    assert(s2.players.p2.field.spirits.some((i) => i.instanceId === fem2.instanceId), "CB15-052-e4: Lv2は相手スピリット効果を受けない")
    // ブロック時コア+1
    act(s2, "p1", { type: "attack", instanceId: oppAtt.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "block", instanceId: fem2.instanceId })
    drainYes(s2)
    assert(fem2.cores === 4, `CB15-052-e3b: ブロック時コア+1（実際:${fem2.cores}）`)
}

// ============================================================
// 9. CB15-053 仮面ライダービースト
// ============================================================
console.log("=== 9. CB15-053 仮面ライダービースト ===")
{
    // 9a. 召喚時：2枚破棄→仮面+導魔が破棄されたらデッキ下から1枚ドロー
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    s.phase = "main"
    s.turnPlayer = "p1"
    s.turn = 2
    s.players.p1.deck = [KAMEN_DOMA, RED_VANILLA, COST5_SPIRIT] // 上から2枚に仮面+導魔、底にCOST5_SPIRIT
    s.players.p1.hand = ["CB15-053"]
    s.players.p1.reserve = 5
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    drainYes(s)
    const beast = s.players.p1.field.spirits.find((i) => i.cardId === "CB15-053")!
    assert(s.players.p1.hand.includes(COST5_SPIRIT) && !beast.isRested, "CB15-053-e1: 仮面+導魔破棄でデッキ下から1枚ドロー、疲労しない")

    // 9b. 仮面+導魔が破棄されなかったら疲労する
    const sMiss = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    sMiss.phase = "main"
    sMiss.turnPlayer = "p1"
    sMiss.turn = 2
    sMiss.players.p1.deck = [RED_VANILLA, RED_VANILLA, COST5_SPIRIT]
    sMiss.players.p1.hand = ["CB15-053"]
    sMiss.players.p1.reserve = 5
    act(sMiss, "p1", { type: "summon", handIndex: 0, cores: 1 })
    drainYes(sMiss)
    const beastM = sMiss.players.p1.field.spirits.find((i) => i.cardId === "CB15-053")!
    assert(sMiss.players.p1.hand.length === 0 && beastM.isRested, "CB15-053-e1: 仮面+導魔無しでドローせず疲労する")

    // 9c. Lv2アタック時：相手1体をBP-3000、BP0になったら破壊
    const s2 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s2)
    const b2 = putOnField(s2, "p1", "CB15-053", 3) // Lv2
    const weak = putOnField(s2, "p2", RED_VANILLA, 1) // BP1000
    act(s2, "p1", { type: "attack", instanceId: b2.instanceId })
    drainYes(s2)
    assert(s2.players.p2.field.spirits.every((i) => i.instanceId !== weak.instanceId), "CB15-053-e2: BP-3000でBP0になり破壊")
}

// ============================================================
// 10. CB15-054 仮面ライダーウィザード ランドスタイル
// ============================================================
console.log("=== 10. CB15-054 仮面ライダーウィザード ランドスタイル ===")
{
    // 10a. マジックカード扱い（トラッシュ回収対象 Q14500）＋フラッシュで相手1体シンボル0（マジック耐性不可 Q14501）
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s)
    const att = putOnField(s, "p1", RED_VANILLA, 1)
    const opp = putOnField(s, "p2", RED_VANILLA, 1)
    const imm = putOnField(s, "p2", IMMUNE_MAGIC_SPIRIT, 1)
    s.players.p1.hand = ["CB15-054"]
    s.players.p1.reserve = 10
    act(s, "p1", { type: "attack", instanceId: att.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0 })
    // マジック耐性持ちは対象に取れない（Q14501）→ opp が自動選択または候補から imm 除外
    if (s.pendingChoice?.kind === "target") {
        assert(!s.pendingChoice.candidates.includes(imm.instanceId), "CB15-054-e2 Q14501: マジック耐性持ちは対象にできない")
    }
    drainYes(s)
    assert(countSymbols(s.players.p2, ["red"]) === 0, "CB15-054-e2: 相手スピリット1体のシンボルが0になる")
    // トラッシュにある間はマジックカード扱い（Q14500）
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { cardType: "magic" } })
    drainYes(s)
    assert(s.players.p1.hand.includes("CB15-054"), "CB15-054-e1 Q14500: トラッシュからマジックカードとして回収できる")

    // 10b. Lv2アタック時：デッキ上3枚オープン→「ウィザード」1枚手札・残り破棄
    const s2 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s2)
    const wiz = putOnField(s2, "p1", "CB15-054", 3) // Lv2
    s2.players.p1.deck = [RED_VANILLA, KAMEN_DOMA, COST5_SPIRIT, RED_VANILLA] // KAMEN_DOMA = ディケイドウィザード
    act(s2, "p1", { type: "attack", instanceId: wiz.instanceId })
    drainYes(s2)
    assert(s2.players.p1.hand.includes(KAMEN_DOMA), "CB15-054-e3: 「ウィザード」を手札に加える")
    assert(s2.players.p1.trashCards.length === 2, `CB15-054-e3: 残り2枚を破棄（実際:${s2.players.p1.trashCards.length}）`)
}

// ============================================================
// 11. CB15-055 仮面ライダービースト カメレオマント
// ============================================================
console.log("=== 11. CB15-055 仮面ライダービースト カメレオマント ===")
{
    // 11a. 【チェンジ】仮面+導魔1体に「Lv2/3からブロックされない」付与＋入れ替え（Lv1はブロック可）
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    s.interactiveTargets = true
    advanceToAttack(s)
    const ally = putOnField(s, "p1", KAMEN_DOMA, 1)
    const oppLv2 = putOnField(s, "p2", RED_VANILLA, 3) // Lv2
    const oppLv1 = putOnField(s, "p2", RED_VANILLA, 1) // Lv1
    s.players.p1.hand = ["CB15-055"]
    s.players.p1.reserve = 10
    act(s, "p1", { type: "attack", instanceId: ally.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-055-e1" })
    // 効果対象に ally を選び、入れ替えはスキップして ally のまま判定
    assert(s.pendingChoice?.kind === "option" || s.pendingChoice?.kind === "target", "CB15-055-e1: チェンジ解決開始")
    // 入れ替えを断って ally が場に残る形でブロック可否を見る
    for (let i = 0; i < 10 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            if (pc.optional) act(s, pc.pid, { type: "resolveChoice" })
            else { const last = pc.options?.[pc.options.length - 1]; if (last !== undefined) act(s, pc.pid, { type: "resolveChoice", option: last }) }
        } else if (pc.kind === "target") {
            act(s, pc.pid, { type: "resolveChoice", instanceId: ally.instanceId })
        } else {
            break
        }
    }
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(canBlock(s, "p2", oppLv2, "p1", ally) !== null, "CB15-055-e1: Lv2相手からはブロックされない")
    assert(canBlock(s, "p2", oppLv1, "p1", ally) === null, "CB15-055-e1: Lv1相手からはブロックされる")

    // 11b. Lv2アタック時：デッキ下から1枚ドロー
    const s2 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s2)
    const ch = putOnField(s2, "p1", "CB15-055", 3) // Lv2
    s2.players.p1.deck = [RED_VANILLA, COST5_SPIRIT] // 底は COST5_SPIRIT
    act(s2, "p1", { type: "attack", instanceId: ch.instanceId })
    drainYes(s2)
    assert(s2.players.p1.hand.includes(COST5_SPIRIT), "CB15-055-e2: デッキ下から1枚ドロー")
}

// ============================================================
// 12. CB15-056 仮面ライダービースト ファルコマント（C15B-7）
// ============================================================
console.log("=== 12. CB15-056 仮面ライダービースト ファルコマント ===")
{
    // 12a. コスト5破棄 → BP-5000 で BP5000 相手を破壊＋入れ替え
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s)
    const ally = putOnField(s, "p1", KAMEN_DOMA, 1)
    const opp5 = putOnField(s, "p2", COST5_SPIRIT, 1) // Lv1 BP4000
    s.players.p1.deck = [COST5_SPIRIT, RED_VANILLA]
    s.players.p1.hand = ["CB15-056"]
    s.players.p1.reserve = 10
    act(s, "p1", { type: "attack", instanceId: ally.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-056-e1" })
    drainYes(s)
    assert(s.players.p2.field.spirits.every((i) => i.instanceId !== opp5.instanceId), "CB15-056-e1: コスト5破棄でBP-5000破壊")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "CB15-056"), "CB15-056-e1: 仮面コスト6以下と入れ替え")

    // 12b. コスト0破棄 → BP-0 で破壊されない
    const s0 = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s0)
    const ally0 = putOnField(s0, "p1", KAMEN_DOMA, 1)
    const opp1 = putOnField(s0, "p2", RED_VANILLA, 1) // BP1000
    s0.players.p1.deck = [COST0_SPIRIT, RED_VANILLA]
    s0.players.p1.hand = ["CB15-056"]
    s0.players.p1.reserve = 10
    act(s0, "p1", { type: "attack", instanceId: ally0.instanceId })
    act(s0, "p2", { type: "pass" })
    act(s0, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-056-e1" })
    drainYes(s0)
    assert(s0.players.p2.field.spirits.some((i) => i.instanceId === opp1.instanceId), "CB15-056-e1: コスト0破棄ではBPが下がらず破壊されない")
}

// ============================================================
// 13. C15B-8 仮カード検証（reviveOnDestroy scope:"chosenInstance" + alsoOnReturn:"leave"）
// ============================================================
console.log("=== 13. C15B-8 chosenInstance + alsoOnReturn:leave ===")
{
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    s.interactiveTargets = true
    advanceToAttack(s)
    const chosen = putOnField(s, "p1", KAMEN_DOMA, 2)
    const other = putOnField(s, "p1", KAMEN_DOMA, 2)
    const oppSrc = putOnField(s, "p2", RED_VANILLA, 1)
    s.players.p1.hand = [C15B8_MOCK_MAGIC]
    s.players.p1.reserve = 10
    act(s, "p1", { type: "attack", instanceId: chosen.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(s.pendingChoice?.kind === "target", "C15B-8: 付与先選択が出る")
    act(s, "p1", { type: "resolveChoice", instanceId: chosen.instanceId })
    drainYes(s)
    // 相手の効果で破壊 → 疲労状態で残れる
    chosen.isRested = false
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 })
    // 候補2体なら chosen を選ぶ
    if (s.pendingChoice?.kind === "target") {
        act(s, "p2", { type: "resolveChoice", instanceId: chosen.instanceId })
    }
    drainYes(s)
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === chosen.instanceId && i.isRested), "C15B-8: 相手効果破壊から疲労状態で残る")
    // 相手の効果でバウンス → 疲労状態で残れる
    chosen.isRested = false
    resolveAction(s, "p2", oppSrc, { type: "return", to: "hand", count: 1 })
    if (s.pendingChoice?.kind === "target") {
        act(s, "p2", { type: "resolveChoice", instanceId: chosen.instanceId })
    }
    drainYes(s)
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === chosen.instanceId && i.isRested), "C15B-8: 相手効果バウンスからも疲労状態で残る")
    // 選ばれていない味方 other は残れない
    resolveAction(s, "p2", oppSrc, { type: "return", to: "hand", count: 1 })
    if (s.pendingChoice?.kind === "target") {
        act(s, "p2", { type: "resolveChoice", instanceId: other.instanceId })
    }
    drainYes(s)
    assert(s.players.p1.field.spirits.every((i) => i.instanceId !== other.instanceId), "C15B-8: 選ばれなかった味方は残れない")
}

// ============================================================
// 14. CB15-058 仮面ライダーメイジ（C15B-9）
// ============================================================
console.log("=== 14. CB15-058 仮面ライダーメイジ ===")
{
    // 14a. 自分ターン：1回目の回収は強制でボイド→ライフ+1に置換（Q14509）、2体目がいても2回目は手札に戻る（Q14510）
    const s = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    advanceToAttack(s)
    putOnField(s, "p1", "CB15-058", 1)
    putOnField(s, "p1", "CB15-058", 1) // 同名2体目
    s.players.p1.hand = []
    s.players.p1.trashCards = [KAMEN_DOMA, "CB15-053"]
    s.players.p1.life = 3
    // 自分のライフ減少 → 1体目・2体目が誘発
    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    drainYes(s)
    // ライフ 3 - 1(減少) + 1(1回目置換) = 3、手札に1枚（2回目のみ手札へ）
    assert(s.players.p1.life === 3, `CB15-058 Q14509/10: 1回目のみライフ+1に置換（実際:${s.players.p1.life}）`)
    assert(s.players.p1.hand.length === 1, `CB15-058 Q14510: 2回目は同名別個体でも置換されず手札に戻る（実際:${s.players.p1.hand.length}）`)

    // 14b. 相手ターン：相手のライフ減少でも回収でき、置換されず手札に戻る
    const sOpp = createGame("cb15-u02", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    sOpp.phase = "attack"
    sOpp.turnPlayer = "p2"
    sOpp.turn = 2
    putOnField(sOpp, "p1", "CB15-058", 1)
    sOpp.players.p1.hand = []
    sOpp.players.p1.trashCards = [KAMEN_DOMA]
    sOpp.players.p1.life = 3
    resolveAction(sOpp, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    drainYes(sOpp)
    assert(sOpp.players.p1.life === 3 && sOpp.players.p1.hand.includes(KAMEN_DOMA), "CB15-058: 相手ターンでは置換されず手札に戻る")
}

// 仮カードの後片付け
for (const id of TEMP_CARD_IDS) CARD_DB.delete(id)
console.log("すべてのチェックに合格しました 🎉（part2485）")
