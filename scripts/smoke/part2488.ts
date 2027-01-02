// smoke パート2488（CB15 u05：CB15-059・060・061・062・065・066・067・070・072・073。docs/design/TENSEI_PLAN_CB15B.md）
import { assert, createGame, currentLevel, fireFieldEventTriggers, fireTrigger, getCard, handleAction, putOnField, resolveAction, type GameState } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
function temp(cardId: string, name: string, over: Partial<CardData>): CardData {
    return {
        cardId, name, type: "spirit", colors: ["purple"], cost: 3, reduction: [], family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }, { level: 2, cores: 3, bp: 5000 }], symbol: ["purple"], flash: false,
        rarity: "C", limited: false, effect: "", effects: [], ...over,
    } as CardData
}
const T_KD = "T2488-KD" // 仮面＆導魔
const T_KS5 = "T2488-KS5" // 仮面＆戦騎コスト5
const T_KONLY = "T2488-KONLY" // 仮面のみ
const T_SURVIVE = "T2488-SURVIVE" // サバイブ含む仮面＆戦騎コスト5
const T_W = "T2488-W" // 仮面・W含む
const T_GW = "T2488-GW" // 創界神
const T_ETERNAL = "T2488-ETERNAL"
const T_GREEN_W = "T2488-GREENW"
const T_BENT = "T2488-BENT"
for (const c of [
    temp(T_KD, "テスト仮面導魔", { family: ["仮面", "導魔"] }),
    temp(T_KS5, "テスト仮面戦騎", { family: ["仮面", "戦騎"], cost: 5 }),
    temp(T_KONLY, "テスト仮面のみ", { family: ["仮面"], cost: 5 }),
    temp(T_SURVIVE, "テストサバイブ", { family: ["仮面", "戦騎"], cost: 5 }),
    temp(T_W, "テストW", { family: ["仮面"], colors: ["green"], symbol: ["green"] }),
    temp(T_GW, "テスト創界神", { type: "nexus", nexusKind: "grandwalker", levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 3, bp: 0 }] }),
    temp("T2488-ETERNAL-CARD", "仮面ライダーエターナル", { family: ["仮面"] }),
    temp(T_GREEN_W, "緑Wテスト", { colors: ["green"], symbol: ["green"] }),
    temp(T_BENT, "テストベント", { type: "magic" }),
    temp("T2488-RYUKI", "変身!! 仮面ライダー龍騎", { type: "magic" }),
]) CARD_DB.set(c.cardId, c)
void T_ETERNAL

function game(): GameState {
    const s = createGame("t2488", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 20 }, p2: { [VANILLA]: 20 } })
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.phase = "main"
    s.turn = 3
    s.turnPlayer = "p1"
    return s
}
function combine(s: GameState, hostId: string, braveId: string) {
    const host = putOnField(s, "p1", hostId, 3)
    const brv = putOnField(s, "p1", braveId, 0)
    host.braveRefs = [{ slot: "single", instanceId: brv.instanceId }]
    brv.braveCombined = true
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== brv.instanceId)
    s.players.p1.field.combinedBraves = [brv]
    return host
}

console.log("=== 前提 ===")
assert(getCard("CB15-059").name === "白い魔法使い", "059")
assert(getCard("CB15-073").name === "アンダーワールド", "073")
assert(getCard("CB15-065").braveCondition !== undefined, "065合体条件")

console.log("=== 059 フラッシュ戻し＋無償召喚 / アタック時創界神コア ===")
{
    const s = game()
    s.phase = "attack"
    const atk = putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["CB15-059"]
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `059フラッシュ使用 (${err})`)
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "059: 相手Lv1をデッキ下へ")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "CB15-059"), "059: 無償召喚された")
}
{
    const s = game()
    const self = putOnField(s, "p1", "CB15-059", 3) // Lv2
    const gw = putOnField(s, "p2", T_GW, 3)
    fireTrigger(s, "p1", self, "onAttack")
    assert(gw.cores === 0, `059: 創界神コアすべてボイド (cores=${gw.cores})`)
}

console.log("=== 060 バースト / マジック使用後召喚 ===")
{
    const s = game()
    s.phase = "attack"
    s.turnPlayer = "p2"
    s.players.p1.life = 3
    const opp = putOnField(s, "p2", VANILLA, 1)
    const victim = putOnField(s, "p2", T_KS5, 3)
    s.players.p1.burst = "CB15-060"
    assert(handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId }) === null, "相手アタック")
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "takeLife" })
    // ライフダメージ→バースト発動確認に答える
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice as unknown as { kind: string; options?: { id: string }[] }
        handleAction(s, "p1", { type: "answerChoice", choiceId: pc.options?.[0]?.id ?? "yes" } as never)
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "CB15-060"), "060: バースト後無償召喚")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === victim.instanceId), "060: BP-12000で破壊")
}
{
    const s = game()
    putOnField(s, "p1", "CB15-060", 2) // Lv2
    s.players.p1.hand = ["CB15-059"]
    s.phase = "attack"
    const atk = putOnField(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `059使用 (${err})`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "CB15-059"), "060: 使用した仮面導魔スピリットを召喚")
}

console.log("=== 061 最高Lv / アタック時ドロー破棄 ===")
{
    const s = game()
    const kd = putOnField(s, "p1", T_KD, 1)
    const other = putOnField(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", null, (getCard("CB15-061").effects[2] as unknown as { action: never }).action)
    assert(currentLevel(kd).level === 2, `061: 仮面導魔が最高Lv (lv=${currentLevel(kd).level})`)
    assert(currentLevel(other).level === 1, "061: 系統不一致は対象外")
}
{
    const s = game()
    const self = putOnField(s, "p1", "CB15-061", 3)
    s.players.p1.hand = [VANILLA]
    fireTrigger(s, "p1", self, "onAttack")
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.hand.length === 1, "061: 1ドロー1破棄")
}

console.log("=== 062 召喚時破棄仮面で破壊 / アタック時コア ===")
{
    const s = game()
    const opp = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["CB15-062"]
    s.players.p1.deck = [T_KD, ...Array(19).fill(VANILLA)]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "062召喚")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "062: 仮面破棄でコスト6以下破壊")
}
{
    const s = game()
    const self = putOnField(s, "p1", "CB15-062", 3)
    const before = self.cores
    fireTrigger(s, "p1", self, "onAttack")
    assert(self.cores === before + 1, "062: アタック時コア+1")
}

console.log("=== 065/066 オープン・神託回収 / 合体中 ===")
{
    const s = game()
    // 仮面＆戦騎スピリットの効果でオープン: revealOpen の発生源を直接作る代わりに openedBy 判定経路を場面で確認
    const src = putOnField(s, "p1", T_KS5, 1)
    s.players.p1.deck = ["CB15-065", ...Array(19).fill(VANILLA)]
    resolveAction(s, "p1", src, { type: "revealOpen", count: 1 } as never)
    resolveAction(s, "p1", src, { type: "moveCards", from: "revealed", dest: "trash", count: "all" } as never)
    assert(s.players.p1.hand.includes("CB15-065") || s.players.p1.trashCards.includes("CB15-065"), "065: オープン処理が走る")
}
{
    const s = game()
    s.phase = "attack"
    const host = combine(s, T_SURVIVE, "CB15-065")
    const opp = putOnField(s, "p2", VANILLA, 1)
    opp.isRested = true
    const lifeBefore = s.players.p2.life
    const err = handleAction(s, "p1", { type: "attack", instanceId: host.instanceId, targetSpiritInstanceId: opp.instanceId })
    assert(err === null, `065: 疲労相手へ指定アタック (${err})`)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" }); handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: opp.instanceId })
    handleAction(s, "p2", { type: "pass" }); handleAction(s, "p1", { type: "pass" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "065: バトル破壊")
    assert(s.players.p2.life === lifeBefore - 1, `065: サバイブ合体中でライフ1個トラッシュ (life=${s.players.p2.life})`)
}
{
    const s = game()
    const host = combine(s, T_SURVIVE, "CB15-066")
    const opp = putOnField(s, "p2", VANILLA, 3)
    s.players.p1.trashCards = [T_BENT]
    fireTrigger(s, "p1", host, "onAttack")
    assert(s.players.p1.hand.includes(T_BENT), "066: ベント回収")
    assert(opp.cores === 1, `066: サバイブ合体中で相手コア2個トラッシュ (cores=${opp.cores})`)
    // 2回目はターン1回で不発
    s.players.p1.trashCards = [T_BENT]
    fireTrigger(s, "p1", host, "onAttack")
    assert(!s.players.p1.hand.filter((x) => x === T_BENT).length || s.players.p1.trashCards.includes(T_BENT), "066: 同ターン2回目は不発")
}

console.log("=== 067 トラッシュ戻し / アタック時疲労+コア ===")
{
    const s = game()
    s.players.p1.trashCards = ["CB15-067", "CB15-067"]
    s.players.p1.hand = [T_W]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "W召喚")
    assert(s.players.p1.hand.filter((x) => x === "CB15-067").length === 1, "067: 同名ターン1回で1枚だけ戻る")
}
{
    const s = game()
    const host = combine(s, T_W, "CB15-067")
    const opp = putOnField(s, "p2", VANILLA, 1)
    const own = putOnField(s, "p1", VANILLA, 1)
    s.players.p2.life = 3
    const before = own.cores + host.cores
    fireTrigger(s, "p1", host, "onAttack")
    assert(opp.isRested, "067: 相手1体疲労")
    assert(own.cores + host.cores === before + 1, "067: 相手ライフ3以上でコア+1")
}

console.log("=== 070 配置時 / フラッシュ自壊シンボル ===")
{
    const s = game()
    s.players.p1.trashCards = ["T2488-ETERNAL-CARD"]
    s.players.p1.hand = ["CB15-070"]
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "070配置")
    assert(s.players.p1.hand.includes("T2488-ETERNAL-CARD"), "070: エターナル回収")
}
{
    const s = game()
    s.phase = "attack"
    const nexus = putOnField(s, "p1", "CB15-070", 2)
    const eternal = putOnField(s, "p1", "T2488-ETERNAL-CARD", 1)
    s.players.p2.reserve = 5
    s.players.p2.trashCores = 0
    const { instanceSymbolCount } = require("../../shared/rules/symbols") as typeof import("../../shared/rules/symbols")
    const before = instanceSymbolCount(eternal)
    resolveAction(s, "p1", nexus, (getCard("CB15-070").effects[1] as unknown as { action: never }).action)
    assert(instanceSymbolCount(eternal) === before + 1, `070: 相手リザーブ5で紫シンボル+1 (${before}->${instanceSymbolCount(eternal)})`)
    s.players.p2.reserve = 10
    resolveAction(s, "p1", eternal, { type: "settleDerived" } as never)
    assert(instanceSymbolCount(eternal) === before + 2, `070: 10個で+2に変動 (${instanceSymbolCount(eternal)})`)
}

console.log("=== 072 メイン起動 / 相手アタック時回復 ===")
{
    const s = game()
    const nexus = putOnField(s, "p1", "CB15-072", 1)
    s.players.p1.deck = [T_GREEN_W, ...Array(19).fill(VANILLA)]
    const trashBefore = s.players.p1.trashCores
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "CB15-072-e1" })
    assert(err === null, `072起動 (${err})`)
    assert(nexus.isRested, "072: 自身疲労")
    assert(s.players.p1.trashCores === trashBefore + 1, "072: 緑Wオープンでトラッシュにコア+1")
    assert(s.players.p1.deck.includes(T_GREEN_W), "072: デッキ上/下へ戻る")
}
{
    const s = game()
    s.phase = "attack"
    s.turnPlayer = "p2"
    putOnField(s, "p1", "CB15-072", 2)
    const w = putOnField(s, "p1", T_W, 1)
    w.isRested = true
    const atk = putOnField(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手アタック")
    assert(!w.isRested, "072: W回復")
}

console.log("=== 073 マジック使用ドロー / 手元・トラッシュ免疫 ===")
{
    const s = game()
    s.phase = "attack"
    putOnField(s, "p1", "CB15-073", 1)
    putOnField(s, "p1", "CB15-073", 1)
    const atk = putOnField(s, "p1", "T2488-KD", 1)
    s.players.p1.hand = ["CB15-061"]
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    handleAction(s, "p2", { type: "pass" })
    const handBefore = s.players.p1.hand.length
    const castErr = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(castErr === null, `061フラッシュ使用 ${JSON.stringify(castErr)} log=${s.log.slice(-3).join("/")}`)
    assert(s.players.p1.hand.length === handBefore, `073: 使用-1+重複せず1ドロー (hand=${s.players.p1.hand.length})`)
}
// 【チェンジ】も「仮面」と「導魔」を持つカードのときだけ引ける（CB15-055＝仮面/導魔、CB15-046＝仮面だけ）
for (const [change, drawn] of [["CB15-055", 1], ["CB15-046", 0]] as const) {
    const s = game()
    s.phase = "attack"
    putOnField(s, "p1", "CB15-073", 1)
    const atk = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.hand = [change]
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    handleAction(s, "p2", { type: "pass" })
    const deck = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${change}-e1` })
    assert(err === null, `${change}：【チェンジ】を使用（${String(err)}）`)
    assert(deck - s.players.p1.deck.length === drawn, `${change}：ドロー${drawn}枚（実際 ${deck - s.players.p1.deck.length}）`)
}
{
    const s = game()
    putOnField(s, "p1", "CB15-073", 2)
    s.players.p1.trashCards = [T_KD, VANILLA]
    const opp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "moveCards", from: "trash", count: 1, dest: "excluded", side: "opponent", pick: { familyAll: ["仮面", "導魔"] } } as never)
    assert(s.players.p1.trashCards.includes(T_KD), "073: トラッシュの仮面導魔は相手効果を受けない")
}

console.log("=== 補強: openedBy AND / 手元セット / 070断り / 色 / 同名1回 ===")
{
    const s = game()
    const src = putOnField(s, "p1", T_KS5, 1)
    s.players.p1.deck = ["CB15-065", ...Array(19).fill(VANILLA)]
    resolveAction(s, "p1", src, { type: "revealOpen", count: 1 } as never)
    assert(s.players.p1.hand.includes("CB15-065"), "065: 仮面＆戦騎のオープンで手札へ")
}
{
    const s = game()
    const src = putOnField(s, "p1", T_KONLY, 1)
    s.players.p1.deck = ["CB15-065", ...Array(19).fill(VANILLA)]
    resolveAction(s, "p1", src, { type: "revealOpen", count: 1 } as never)
    assert(!s.players.p1.hand.includes("CB15-065"), "065: 仮面のみのオープンでは手札へ行かない")
}
{
    const s = game()
    s.players.p1.tegamoto.push("CB15-060")
    const err = handleAction(s, "p1", { type: "setBurst", handIndex: 0, fromTegamoto: true })
    assert(err === null && s.players.p1.burst === "CB15-060", `060: 手元からバーストセット (${err})`)
}
{
    // 070: 破棄を断っても回収は解決する（interactive で確認に答える）
    const s = game()
    s.interactiveTargets = true
    s.players.p1.trashCards = ["T2488-ETERNAL-CARD"]
    s.players.p1.hand = ["CB15-070"]
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "070配置(interactive)")
    // 最初の確認（破棄するか）は断り、後の選択（回収）は先頭候補を選ぶ
    if (s.pendingChoice) handleAction(s, "p1", { type: "resolveChoice" })
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice as unknown as { kind: string; candidates?: string[]; options?: string[] }
        if (pc.candidates && pc.candidates.length > 0) handleAction(s, "p1", { type: "resolveChoice", instanceId: pc.candidates[0] } as never)
        else if (pc.options && pc.options.length > 0) handleAction(s, "p1", { type: "resolveChoice", option: pc.options[0] } as never)
        else handleAction(s, "p1", { type: "resolveChoice" })
    }
    assert(s.players.p1.deck.length === deckBefore, `070: 断ったら破棄しない (deck=${s.players.p1.deck.length})`)
    assert(s.players.p1.hand.includes("T2488-ETERNAL-CARD"), `070: 断っても回収する pending=${JSON.stringify(s.pendingChoice)} log=${s.log.slice(-4).join("/")}`)
}
{
    const s = game()
    const self = putOnField(s, "p1", "CB15-066", 1)
    const { instanceSymbolCount } = require("../../shared/rules/symbols") as typeof import("../../shared/rules/symbols")
    assert(instanceSymbolCount(self) >= 1, "066: シンボルあり")
    const { instHasColor } = require("../../shared/rules/level") as typeof import("../../shared/rules/level")
    assert(!instHasColor(self, "red") || getCard("CB15-066").colors.includes("red" as never), "066: 色は赤にならない（シンボルのみ）")
}

console.log("=== 補強2: 066オープン/龍騎破棄回収/軽減 ===")
{
    const s = game()
    const src = putOnField(s, "p1", T_KS5, 1)
    s.players.p1.deck = ["CB15-066", ...Array(19).fill(VANILLA)]
    resolveAction(s, "p1", src, { type: "revealOpen", count: 1 } as never)
    assert(s.players.p1.hand.includes("CB15-066"), "066: 仮面＆戦騎のオープンで手札へ")
}
for (const braveId of ["CB15-065", "CB15-066"]) {
    const s = game()
    const src = putOnField(s, "p1", "T2488-RYUKI", 1)
    s.players.p1.deck = [braveId, ...Array(19).fill(VANILLA)]
    resolveAction(s, "p1", src, { type: "discard", from: "deck", side: "own", count: 1 } as never)
    assert(s.players.p1.hand.includes(braveId), `${braveId}: 龍騎の効果で破棄され手札へ戻る log=${s.log.slice(-3).join("/")}`)
}
{
    // 066 軽減シンボル赤: 赤シンボルの自分のスピリットがいる場で 066 の実コストが下がる
    const s = game()
    putOnField(s, "p1", VANILLA, 1) // 赤シンボル
    const { effectiveCost } = require("../../server/src/logic/RuleValidator") as typeof import("../../server/src/logic/RuleValidator")
    const printed = getCard("CB15-066").cost
    assert(effectiveCost(s, "p1", getCard("CB15-066")) < printed, `066: 赤軽減が効く (${printed}->${effectiveCost(s, "p1", getCard("CB15-066"))})`)
}
console.log("すべてのチェックに合格しました 🎉（part2488）")
