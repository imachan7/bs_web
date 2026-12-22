// smoke パート1802（BS39 u10：BS39-028・029・RV013・X04、N4・N5・F16）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    declareBlock,
    fireStepTriggers,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { hasSuperArmorAgainst, instColors, countSymbols, instanceSymbolCount } from "../../shared/rules"
import { battleLockedByConstraint } from "../../shared/rules/constraints"

const C028 = "BS39-028" // 己の整備士シールドポーラベア（白・コスト4）
const C029 = "BS39-029" // 丁の駆逐獣艦デストリックス（白・コスト5・機獣）
const RV013 = "BS39-RV013" // 衛星ロボ テレスコード（白・コスト4）
const X04 = "BS39-X04" // 己械王ブライオン（白・コスト8）
const BS13_068 = "BS13-068" // 遥かなる衛星砲（白ネクサス・ちょうど2シンボルのスピリットのみ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BRAVE_RED = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤ブレイヴ・非異魔神・シンボル0）
const BRAVE_YELLOW = "BS10-075" // オニユリン（黄ブレイヴ・非異魔神・シンボル黄1・合体条件コスト5以上）
const IMAJIN_USAGI = "SD35-010" // 兎魔神（緑・異魔神・シンボル緑1・右:バースト封じ・左:ターン1回バウンス→回復）
const IMAJIN_RYU = "SD34-X01" // 龍魔神（紫・異魔神・シンボル紫1・右:疲労破壊→コア+1・左:疲労→1ドロー）
const ULT = "BS25-X03" // アルティメット・ガイ・アスラ（赤アルティメット・シンボル極1）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C028).name === "己の整備士シールドポーラベア" && getCard(C028).type === "spirit", "C028確認")
    assert(getCard(C029).name === "丁の駆逐獣艦デストリックス" && getCard(C029).family.includes("機獣"), "C029確認")
    assert(getCard(RV013).name === "衛星ロボ テレスコード" && getCard(RV013).type === "spirit", "RV013確認")
    assert(getCard(X04).name === "己械王ブライオン" && getCard(X04).type === "spirit", "X04確認")
    assert(getCard(IMAJIN_USAGI).name === "兎魔神" && getCard(IMAJIN_USAGI).family.includes("異魔神"), "兎魔神確認")
    assert(getCard(IMAJIN_RYU).name === "龍魔神" && getCard(IMAJIN_RYU).family.includes("異魔神"), "龍魔神確認")
    assert(getCard(BRAVE_RED).type === "brave" && !getCard(BRAVE_RED).family.includes("異魔神"), "非異魔神赤ブレイヴ確認")
    assert(getCard(BRAVE_YELLOW).type === "brave" && getCard(BRAVE_YELLOW).symbol.length === 1, "非異魔神黄ブレイヴ確認")
    assert(getCard(ULT).type === "ultimate", "アルティメット確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (getCard(cardId).type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== 1. BS39-028: バウンス耐性・手札耐性・合体スピリットアタック不可・Lv3赤扱い ===")
{
    const s = game("028")
    const bear = put(s, "p1", C028, 4) // Lv3
    s.players.p1.hand = [VANILLA]
    // e1a: 相手の効果で手札/デッキに戻らない
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, bear.instanceId, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === bear.instanceId), "028-e1a: 手札に戻らない")
    resolveAction(s, "p2", null, { type: "return", to: "deckBottom", count: 1 }, bear.instanceId, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === bear.instanceId), "028-e1a: デッキに戻らない")
    // e1b: 自分の手札は相手の効果を受けない
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["purple"], "magic")
    assert(s.players.p1.hand.length === 1, "028-e1b: 手札が破棄されない")
    // e3: Lv3は赤としても扱い、赤シンボルにもなる
    assert(instColors(bear).includes("white") && instColors(bear).includes("red"), "028-e3: 白と赤の両方を持つ")
    assert(countSymbols(s.players.p1, ["red"]) === 1, "028-e3: 赤シンボルとしても数える")
    // e2: 相手のアタックステップ開始時に相手の合体スピリットを指定してアタック不可
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppHost = put(s, "p2", VANILLA, 2)
    attachBrave(s, "p2", oppHost, BRAVE_RED)
    fireStepTriggers(s, "attack")
    refreshLevelAsOverrides(s)
    const r = handleAction(s, "p2", { type: "attack", instanceId: oppHost.instanceId })
    assert(r !== null, "028-e2: 指定された相手の合体スピリットはアタックできない")
}

console.log("=== 2. BS39-029: 相手アタックステップの機獣ブロック時回復・Lv2超装甲赤/緑 ===")
{
    const s = game("029")
    const dest = put(s, "p1", C029, 2) // Lv2・機獣
    put(s, "p1", VANILLA, 1) // 非機獣
    const oppAtk = put(s, "p2", VANILLA, 1)
    assert(hasSuperArmorAgainst(s, dest, ["red"]) && hasSuperArmorAgainst(s, dest, ["green"]), "029-e2: Lv2で超装甲赤/緑")
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    declareBlock(s, "p1", dest.instanceId)
    assert(!dest.isRested, "029-e1: 機獣スピリットがブロックしたとき回復する")
    // 非機獣は回復しない
    const s2 = game("029-non")
    put(s2, "p1", C029, 1)
    const nk = put(s2, "p1", VANILLA, 1)
    const oa = put(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    handleAction(s2, "p2", { type: "attack", instanceId: oa.instanceId })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "pass" })
    declareBlock(s2, "p1", nk.instanceId)
    assert(nk.isRested, "029-e1 動かない: 機獣以外のスピリットは回復しない")
}

console.log("=== 3. F16 BS39-RV013: シンボル2つ以上のスピリット/アルティメットはターン1回 ===")
{
    const s = game("rv013")
    const tele = put(s, "p2", RV013, 2) // Lv2・超装甲紫/緑
    assert(hasSuperArmorAgainst(s, tele, ["purple"]) && hasSuperArmorAgainst(s, tele, ["green"]), "RV013-e2: 超装甲紫/緑")
    const sp2 = put(s, "p1", X04, 1)
    attachBrave(s, "p1", sp2, BRAVE_YELLOW) // シンボル2
    const sp3 = put(s, "p1", X04, 1)
    attachBrave(s, "p1", sp3, BRAVE_YELLOW)
    resolveAction(s, "p1", sp3, { type: "timedEffect", content: [{ type: "symbolAdd", color: "white", count: 1 }], duration: "turn", target: "self" }) // シンボル3
    const sp1 = put(s, "p1", VANILLA, 1) // シンボル1
    const ult2 = put(s, "p1", ULT, 1)
    resolveAction(s, "p1", ult2, { type: "timedEffect", content: [{ type: "symbolAdd", color: "ultimate", count: 1 }], duration: "turn", target: "self" }) // アルティメット・シンボル2
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(sp2) === 2 && instanceSymbolCount(sp3) === 3 && instanceSymbolCount(ult2) === 2, `F16 前提: シンボル数 sp2=${instanceSymbolCount(sp2)} sp3=${instanceSymbolCount(sp3)} ult2=${instanceSymbolCount(ult2)}`)
    s.phase = "attack"
    // 各個体が1回アタック済み（回復状態）
    sp2.attackedThisTurn = true
    sp3.attackedThisTurn = true
    sp1.attackedThisTurn = true
    ult2.attackedThisTurn = true
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp2.instanceId }) !== null, "F16 動く: シンボル2スピリットの2回目アタック不可")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp3.instanceId }) !== null, "F16 動く: シンボル3スピリットの2回目アタック不可")
    assert(handleAction(s, "p1", { type: "attack", instanceId: ult2.instanceId }) !== null, "F16 動く: シンボル2アルティメットの2回目アタック不可")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId }) === null, "F16 動かない: シンボル1スピリットは2回目もアタック可能")
}

console.log("=== 4. F16 既存BS13-068 回帰: ちょうど2シンボルのスピリットのみ制限 ===")
{
    const s = game("bs13-068")
    put(s, "p2", BS13_068, 1)
    const sp2 = put(s, "p1", X04, 1)
    attachBrave(s, "p1", sp2, BRAVE_YELLOW) // シンボル2
    const sp3 = put(s, "p1", X04, 1)
    attachBrave(s, "p1", sp3, BRAVE_YELLOW)
    resolveAction(s, "p1", sp3, { type: "timedEffect", content: [{ type: "symbolAdd", color: "white", count: 1 }], duration: "turn", target: "self" }) // シンボル3
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(sp2) === 2 && instanceSymbolCount(sp3) === 3, `BS13-068 前提: sp2=${instanceSymbolCount(sp2)} sp3=${instanceSymbolCount(sp3)}`)
    s.phase = "attack"
    sp2.attackedThisTurn = true
    sp3.attackedThisTurn = true
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp2.instanceId }) !== null, "BS13-068: ちょうど2シンボルのスピリットは不可")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp3.instanceId }) === null, "BS13-068: 3シンボルのスピリットは可")
    const s2 = game("bs13-068-ult")
    put(s2, "p2", BS13_068, 1)
    const u2 = put(s2, "p1", ULT, 1)
    resolveAction(s2, "p1", u2, { type: "timedEffect", content: [{ type: "symbolAdd", color: "ultimate", count: 1 }], duration: "turn", target: "self" })
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolCount(u2) === 2, `BS13-068 前提: u2=${instanceSymbolCount(u2)}`)
    s2.phase = "attack"
    u2.attackedThisTurn = true
    assert(handleAction(s2, "p1", { type: "attack", instanceId: u2.instanceId }) === null, "BS13-068: 2シンボルのアルティメットは可")
}

console.log("=== 5. N4 BS39-X04: 手元ブレイヴの色のみ得る（シンボル色は白のまま）＋超装甲：可変 ===")
{
    const s = game("n4")
    const brion = put(s, "p1", X04, 1)
    s.players.p1.tegamoto = [BRAVE_RED, BRAVE_YELLOW]
    refreshLevelAsOverrides(s)
    const cols = instColors(brion)
    assert(cols.includes("white") && cols.includes("red") && cols.includes("yellow"), `N4 動く: 手元ブレイヴの色を得る (${cols.join(",")})`)
    assert(hasSuperArmorAgainst(s, brion, ["red"]) && hasSuperArmorAgainst(s, brion, ["yellow"]), "X04-e1: 得た色も超装甲：可変に反映")
    assert(countSymbols(s.players.p1, ["red"]) === 0 && countSymbols(s.players.p1, ["yellow"]) === 0, "N4 Q6294: シンボル色は変わらず赤・黄シンボル0")
    assert(countSymbols(s.players.p1, ["white"]) === 1, "N4 Q6294: 白シンボルは1のまま")
    // 動かない: 手元のスピリットカードの色は得ない
    s.players.p1.tegamoto = [VANILLA] // 赤スピリット
    refreshLevelAsOverrides(s)
    assert(!instColors(brion).includes("red"), "N4 動かない: 手元のスピリットカードの色は得ない")
    assert(!hasSuperArmorAgainst(s, brion, ["red"]), "N4 動かない: 手元ブレイヴが消えれば赤の超装甲も消える")
}

console.log("=== 6. N5 BS39-X04: 対話選択・シンボル追加・左合体時即時発火（Q6295）・ターン1回共有（Q6293） ===")
{
    const s = game("n5-left", true)
    const brion = put(s, "p1", X04, 2) // Lv2
    attachBrave(s, "p1", brion, BRAVE_YELLOW) // 合体中（白1＋黄1＝2シンボル）
    s.players.p1.tegamoto = [IMAJIN_USAGI, IMAJIN_RYU] // 異魔神2枚（緑1＋紫1）
    const oppRested = put(s, "p2", VANILLA, 1)
    oppRested.isRested = true
    const oppRefreshed = put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    s.phase = "attack"

    // 1回目アタック → 左/右の選択で止まる
    handleAction(s, "p1", { type: "attack", instanceId: brion.instanceId })
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.includes("【左合体時】効果すべて") ?? false), "N5 対話: 左右の選択が出る")
    // 左を選択
    handleAction(s, "p1", { type: "resolveChoice", option: "【左合体時】効果すべて" })
    // シンボルは 2（白＋黄）＋ 2（緑＋紫）＝ 4
    assert(instanceSymbolCount(brion) === 4, `N5 動く: 手元の異魔神2枚のシンボルを追加 (actual=${instanceSymbolCount(brion)})`)
    // 兎魔神（左・任意）の発動確認に承諾 → 疲労状態の相手スピリットをデッキ下へ戻してブライオン回復
    assert(s.pendingChoice?.kind === "option", "N5 Q6295: 兎魔神【左合体時】の発動確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    // 龍魔神（左・任意）の発動確認に承諾 → 相手スピリット疲労＆1ドロー
    if (s.pendingChoice?.kind === "option") {
        handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), "N5 Q6295: 兎魔神【左合体時】で相手スピリットがデッキ下へ戻った")
    assert(!brion.isRested, "N5 Q6295: 兎魔神【左合体時】でブライオンが回復した")
    assert(oppRefreshed.isRested, "N5 Q6295: 龍魔神【左合体時】で相手スピリットが疲労した")
    assert(s.players.p1.hand.length === handBefore + 1, "N5 Q6295: 龍魔神【左合体時】で1ドローした")

    // バトルを終わらせる（ライフ受け）
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    // バトル終了後は追加シンボルが消えて2に戻る
    assert(instanceSymbolCount(brion) === 2, `N5 バトル終了: 追加シンボルが消えて2に戻る (actual=${instanceSymbolCount(brion)})`)

    // Q6293: 同じターンに2回目のアタック → 兎魔神のターン1回効果は再発揮できない
    const oppRested2 = put(s, "p2", VANILLA, 1)
    oppRested2.isRested = true
    handleAction(s, "p1", { type: "attack", instanceId: brion.instanceId })
    assert(s.pendingChoice?.kind === "option", "N5 2回目アタック: 左右の選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "【左合体時】効果すべて" })
    // 龍魔神（ターン1回なし）の発動確認が出たら断る
    if (s.pendingChoice?.kind === "option") {
        handleAction(s, "p1", { type: "resolveChoice", option: "発動しない" })
    }
    assert(brion.isRested, "N5 Q6293: ターン1回の兎魔神【左合体時】は2回目アタックで再発揮せず回復しない")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppRested2.instanceId), "N5 Q6293: 相手の疲労スピリットは戻されない")
}

console.log("=== 7. N5 BS39-X04: 右合体時の継続効果（バースト封じ）と非異魔神ブレイヴ不発 ===")
{
    const s = game("n5-right", true)
    const brion = put(s, "p1", X04, 2)
    attachBrave(s, "p1", brion, BRAVE_YELLOW)
    s.players.p1.tegamoto = [IMAJIN_USAGI] // 右: バースト封じ
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: brion.instanceId })
    handleAction(s, "p1", { type: "resolveChoice", option: "【右合体時】効果すべて" })
    assert(battleLockedByConstraint(s, "p2", "burst"), "N5 動く: 兎魔神【右合体時】で相手のバーストを封じる")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(!battleLockedByConstraint(s, "p2", "burst"), "N5 バトル終了: バースト封じが切れる")

    // 動かない: 非異魔神ブレイヴだけでは得ない
    const s2 = game("n5-non-imajin", true)
    const brion2 = put(s2, "p1", X04, 2)
    attachBrave(s2, "p1", brion2, BRAVE_YELLOW)
    s2.players.p1.tegamoto = [BRAVE_RED, BRAVE_YELLOW] // 非異魔神のみ
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: brion2.instanceId })
    assert(s2.pendingChoice === null, "N5 動かない: 手元に異魔神ブレイヴが無ければ選択も出ない")
    assert(instanceSymbolCount(brion2) === 2, "N5 動かない: 非異魔神ブレイヴのシンボルは追加されない")
}

console.log("=== 8. N5: 【左合体中/右合体中】【左合体時/右合体時】は、どちらの側を選んでも得る（Q29461） ===")
for (const side of ["左", "右"] as const) {
    const s = game(`n5-both-${side}`, true)
    const brion = put(s, "p1", X04, 2)
    attachBrave(s, "p1", brion, BRAVE_YELLOW)
    s.players.p1.tegamoto = ["BS39-049", "BS39-RV027"] // 赤魔神（1ドロー）・レチクル・アームズ（【粉砕】）
    const hand = s.players.p1.hand.length
    const deck = s.players.p2.deck.length
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: brion.instanceId })
    handleAction(s, "p1", { type: "resolveChoice", option: `【${side}合体時】効果すべて` })
    assert(s.players.p1.hand.length === hand + 1, `N5 ${side}: 赤魔神の両方書きの効果で1ドロー（${s.players.p1.hand.length - hand}）`)
    assert(s.players.p2.deck.length === deck - 2, `N5 ${side}: 【粉砕】でLvと同じ2枚を破棄（${deck - s.players.p2.deck.length}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1802）")
