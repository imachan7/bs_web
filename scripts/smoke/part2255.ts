// smoke パート2255（CB10・CB12 p5：CB12-011 ゴ・ジャラジ・ダ / CB10-071 大天空寺の地下 / CB10-073 ミラーワールド + F1012-22/23/24/29）
import { handleAction } from "../../server/src/logic/GameEngine"
import { createGame, createInstance, getCard, viewFor } from "../../server/src/logic/GameState"
import { resolveAction } from "../../server/src/logic/EffectModules"
import type { CardInstance, GameState, PlayerId } from "../../server/src/type"

function assert(cond: boolean, msg: string): void {
    if (!cond) throw new Error(`ASSERT FAIL: ${msg}`)
}

const JARAZI = "CB12-011" // ゴ・ジャラジ・ダ（紫・スピリット・コスト5・夜族）
const CHIKA = "CB10-071" // 大天空寺の地下（紫・ネクサス・コスト3・軽減紫1）
const MIRROR = "CB10-073" // ミラーワールド（6色・ネクサス・コスト3）

const VANILLA_C1 = "BS01-001" // ゴラドン（赤・スピリット・コスト1）
const SPIRIT_C3 = "BS01-031" // デス・ハーデス（紫・スピリット・コスト3）
const SPIRIT_C4_KM = "CB10-020" // 仮面ライダーゴースト ニュートン魂（紫・コスト4・仮面/魔影）
const SPIRIT_C3_K = "CB10-003" // 仮面ライダーカブト ライダーフォーム ［3］（赤・コスト3・仮面のみ）
const SPIRIT_C1_M = "CB10-013" // ユルセン（紫・コスト1・魔影のみ）
const SPIRIT_C3_KS = "CB10-005" // 仮面ライダー龍騎（赤・コスト3・仮面/戦騎）
const ULT_C4 = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const MAGIC_VENT_FLASH = "CB10-074" // ストライクベント（赤・マジック・フラッシュ）
const MAGIC_VENT_MAIN = "SD37-012" // アドベントドロー（赤・マジック・メイン）
const MAGIC_OTHER = "BS01-120" // 非ベントマジック（フレイムダンス等）

assert(getCard(JARAZI).name === "ゴ・ジャラジ・ダ", "CB12-011")
assert(getCard(CHIKA).name === "大天空寺の地下", "CB10-071")
assert(getCard(MIRROR).name === "ミラーワールド", "CB10-073")
assert(getCard(SPIRIT_C4_KM).family.includes("仮面") && getCard(SPIRIT_C4_KM).family.includes("魔影"), "CB10-020 仮面+魔影")
assert(getCard(SPIRIT_C3_K).family.includes("仮面") && !getCard(SPIRIT_C3_K).family.includes("魔影"), "CB10-003 仮面のみ")
assert(!getCard(SPIRIT_C1_M).family.includes("仮面") && getCard(SPIRIT_C1_M).family.includes("魔影"), "CB10-013 魔影のみ")
assert(getCard(SPIRIT_C3_KS).family.includes("仮面") && getCard(SPIRIT_C3_KS).family.includes("戦騎"), "CB10-005 仮面+戦騎")
assert(getCard(MAGIC_VENT_FLASH).type === "magic" && getCard(MAGIC_VENT_FLASH).name.includes("ベント"), "CB10-074 ベントフラッシュ")
assert(getCard(MAGIC_VENT_MAIN).type === "magic" && getCard(MAGIC_VENT_MAIN).name.includes("ベント"), "SD37-012 ベントメイン")
assert(getCard(MAGIC_OTHER).type === "magic" && !getCard(MAGIC_OTHER).name.includes("ベント"), "BS01-120 非ベントマジック")
assert(getCard(ULT_C4).type === "ultimate" && getCard(ULT_C4).cost === 4, "BS24-058 アルティメットコスト4")

function makeState(seed: string, interactive = false): GameState {
    const deck = { [VANILLA_C1]: 40 }
    const s = createGame(seed, { p1: "P1", p2: "P2" }, { p1: deck, p2: deck })
    s.turn = 2
    s.turnPlayer = "p1"
    s.phase = "main"
    s.interactiveTargets = interactive
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

// =========================================================================
// 1. CB12-011 ゴ・ジャラジ・ダ（召喚/アタック時＋F1012-29 手元指定破壊）
// =========================================================================
console.log("=== 1. CB12-011 ゴ・ジャラジ・ダ ===")
{
    // 1-A: 召喚時：置いたカードのコストが4なら1ドロー
    const s = makeState("cb12-011-draw4")
    s.players.p1.hand = [JARAZI]
    s.players.p2.hand = [SPIRIT_C4_KM] // コスト4
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `召喚成功: ${err}`)
    assert(s.players.p2.tegamoto.includes(SPIRIT_C4_KM) && s.players.p2.hand.length === 0, "相手の手札1枚が相手の手元に置かれる")
    assert(s.players.p1.hand.length === 1, `コスト4以下なので1枚ドロー（実際: ${s.players.p1.hand.length}）`)
}
{
    // 1-B: 召喚時：置いたカードのコストが5ならドローしない
    const s = makeState("cb12-011-nodraw5")
    s.players.p1.hand = [JARAZI]
    s.players.p2.hand = [JARAZI] // コスト5
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `召喚成功: ${err}`)
    assert(s.players.p2.tegamoto.includes(JARAZI), "コスト5のカードが相手の手元に置かれる")
    assert(s.players.p1.hand.length === 0, `コスト5なのでドローしない（実際: ${s.players.p1.hand.length}）`)
}
{
    // 1-C: アタック時：相手の手札が無いときは何も起きない
    const s = makeState("cb12-011-empty-hand")
    const sp = putSpirit(s, "p1", JARAZI, 1)
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(err === null, `アタック成功: ${err}`)
    assert(s.players.p2.tegamoto.length === 0 && s.players.p1.hand.length === 0, "相手の手札が空なら何も起きずドローもしない")
}
{
    // 1-D: アタック時でもコスト4以下なら1ドロー
    const s = makeState("cb12-011-atk-draw4")
    const sp = putSpirit(s, "p1", JARAZI, 1)
    s.players.p2.hand = [SPIRIT_C3] // コスト3
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(err === null, `アタック成功: ${err}`)
    assert(s.players.p2.tegamoto.includes(SPIRIT_C3) && s.players.p1.hand.length === 1, "アタック時にもコスト4以下なら1ドロー")
}
{
    // 1-E: Lv2 相手エンドステップ：指定したカードよりコストの高いスピリットは破壊できない／以下なら破壊できる（アルティメットも対象）
    const s = makeState("cb12-011-end-cost")
    putSpirit(s, "p1", JARAZI, 2) // Lv2
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    s.players.p2.tegamoto = [SPIRIT_C3] // コスト3
    putSpirit(s, "p2", JARAZI, 1) // コスト5（破壊できない）
    const err = handleAction(s, "p2", { type: "endTurn" }) // attack → end
    assert(err === null, `エンドステップ移行: ${err}`)
    assert(s.players.p2.field.spirits.length === 1, "指定カード(コスト3)より高いコスト5のスピリットは破壊されない")
    assert(s.players.p2.tegamoto.length === 1, "指定した手元のカードは移動しない")

    // コスト4指定でコスト4アルティメットは破壊できる
    const s2 = makeState("cb12-011-end-ult")
    putSpirit(s2, "p1", JARAZI, 2) // Lv2
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.phase = "attack"
    s2.players.p2.tegamoto = [SPIRIT_C4_KM] // コスト4
    putUlt(s2, "p2", ULT_C4, 1) // コスト4 アルティメット
    const err2 = handleAction(s2, "p2", { type: "endTurn" })
    assert(err2 === null, `エンドステップ移行2: ${err2}`)
    assert(s2.players.p2.field.ultimates.length === 0, "指定カード(コスト4)以下の相手アルティメットを破壊できる")
    assert(s2.players.p2.tegamoto.length === 1, "指定した手元のカードは手元に残る")
}
{
    // 1-F: 相手の手元が空なら2つ目の効果は出ない／Lv1でも出ない
    const s = makeState("cb12-011-end-empty")
    putSpirit(s, "p1", JARAZI, 2) // Lv2
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    s.players.p2.tegamoto = []
    putSpirit(s, "p2", VANILLA_C1, 1)
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "エンドステップ移行")
    assert(s.players.p2.field.spirits.length === 1, "相手の手元が空なら破壊は起きない")

    const sLv1 = makeState("cb12-011-end-lv1")
    putSpirit(sLv1, "p1", JARAZI, 1) // Lv1
    sLv1.turnPlayer = "p2"
    sLv1.priorityPlayer = "p2"
    sLv1.phase = "attack"
    sLv1.players.p2.tegamoto = [JARAZI] // コスト5
    putSpirit(sLv1, "p2", VANILLA_C1, 1)
    assert(handleAction(sLv1, "p2", { type: "endTurn" }) === null, "エンドステップ移行(Lv1)")
    assert(sLv1.players.p2.field.spirits.length === 1, "Lv1では相手エンドステップ効果は発揮しない")
}
{
    // 1-G: 対話モード：相手の手元3枚の中から選べる＋破壊は任意（断れる）
    const s = makeState("cb12-011-interactive-3", true)
    putSpirit(s, "p1", JARAZI, 2) // Lv2
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    s.players.p2.tegamoto = [VANILLA_C1, SPIRIT_C3, JARAZI] // コスト1, 3, 5
    const sp1 = putSpirit(s, "p2", VANILLA_C1, 1) // コスト1
    const sp3 = putSpirit(s, "p2", SPIRIT_C3, 1) // コスト3
    const sp5 = putSpirit(s, "p2", JARAZI, 1) // コスト5
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "エンドステップ移行")
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "tegamoto" && s.pendingChoice.cardIndices?.length === 3 && s.pendingChoice.optional === false, "手元3枚からの強制選択が出る")
    // コスト3（index 1）を指定
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 }) === null, "手元index 1(コスト3)を指定")
    // 破壊の候補はコスト3以下の2体（sp1, sp3）だけで、sp5は含まれない
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional === true, "破壊の任意選択が出る")
    assert(s.pendingChoice!.candidates.includes(sp1.instanceId) && s.pendingChoice!.candidates.includes(sp3.instanceId) && !s.pendingChoice!.candidates.includes(sp5.instanceId), "指定コスト(3)以下のみが破壊候補")
    // 破壊を任意で断る
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "破壊を断る")
    assert(s.players.p2.field.spirits.length === 3 && s.players.p2.tegamoto.length === 3, "破壊を断れば誰も破壊されず手元もそのまま")
}

// =========================================================================
// 2. CB10-071 大天空寺の地下（F1012-22 トラッシュ配置＋配置時ターン1回＋F1012-23 トラッシュ耐性）
// =========================================================================
console.log("=== 2. CB10-071 大天空寺の地下 ===")
{
    // 2-A: コスト不足・相手ターン・アタックステップではトラッシュから配置できない
    const sPoor = makeState("cb10-071-poor")
    sPoor.players.p1.trashCards = [CHIKA]
    sPoor.players.p1.reserve = 2 // コスト3・軽減なし
    assert((viewFor(sPoor, { kind: "player", pid: "p1" }).trashDeployable ?? []).length === 0, "コスト不足なら trashDeployable に出ない")
    assert(handleAction(sPoor, "p1", { type: "setNexus", from: "trash", trashIndex: 0 }) !== null, "コスト不足でトラッシュ配置拒否")

    const sOpp = makeState("cb10-071-opp")
    sOpp.turnPlayer = "p2"
    sOpp.players.p1.trashCards = [CHIKA]
    assert((viewFor(sOpp, { kind: "player", pid: "p1" }).trashDeployable ?? []).length === 0, "相手ターンは trashDeployable に出ない")
    assert(handleAction(sOpp, "p1", { type: "setNexus", from: "trash", trashIndex: 0 }) !== null, "相手ターンでトラッシュ配置拒否")

    const sAtk = makeState("cb10-071-atk")
    sAtk.phase = "attack"
    sAtk.players.p1.trashCards = [CHIKA]
    assert((viewFor(sAtk, { kind: "player", pid: "p1" }).trashDeployable ?? []).length === 0, "アタックステップは trashDeployable に出ない")
    assert(handleAction(sAtk, "p1", { type: "setNexus", from: "trash", trashIndex: 0 }) !== null, "アタックステップでトラッシュ配置拒否")
}
{
    // 2-B: 自分のメインステップでトラッシュから軽減あり配置＋配置時効果が出る＋2枚目は配置時が出ない（onceScope: "name"）
    const s = makeState("cb10-071-deploy-twice")
    putSpirit(s, "p1", SPIRIT_C3, 1) // 紫シンボル1つ（軽減紫1でコスト3→2）
    s.players.p1.reserve = 4
    s.players.p1.trashCards = [CHIKA, CHIKA]
    s.players.p1.deck = [SPIRIT_C3_K, SPIRIT_C1_M, SPIRIT_C4_KM, SPIRIT_C4_KM, VANILLA_C1, VANILLA_C1, VANILLA_C1]

    const view1 = viewFor(s, { kind: "player", pid: "p1" })
    assert(view1.trashDeployable?.includes(0) === true && view1.trashDeployable?.includes(1) === true, "配置可能なとき trashDeployable に出る")

    const err1 = handleAction(s, "p1", { type: "setNexus", from: "trash", trashIndex: 0 })
    assert(err1 === null, `1枚目トラッシュ配置成功: ${err1}`)
    assert(s.players.p1.reserve === 2, `軽減紫1でコスト2支払い（残り: ${s.players.p1.reserve}）`)
    assert(s.players.p1.field.nexuses.length === 1, "1枚目がフィールドに配置された")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === SPIRIT_C4_KM, "配置時：仮面+魔影の1枚だけ手札に加わる（片方のみの2枚は破棄）")
    assert(s.players.p1.trashCards.includes(SPIRIT_C3_K) && s.players.p1.trashCards.includes(SPIRIT_C1_M), "残った2枚は破棄された")

    // 同じターンに2枚目をトラッシュから配置 → 配置はできるが配置時の効果は同名ターン1回のため出ない
    const chikaIdx = s.players.p1.trashCards.indexOf(CHIKA)
    assert(chikaIdx >= 0, "2枚目の大天空寺の地下がトラッシュにある")
    const deckBefore2 = s.players.p1.deck.length
    const err2 = handleAction(s, "p1", { type: "setNexus", from: "trash", trashIndex: chikaIdx })
    assert(err2 === null, `2枚目トラッシュ配置成功: ${err2}`)
    assert(s.players.p1.field.nexuses.length === 2, "2枚目も配置された")
    assert(s.players.p1.deck.length === deckBefore2 && s.players.p1.hand.length === 1, "同名ターン1回のため2枚目の配置時効果は発揮しない")
}
{
    // 2-C: F1012-23 Lv2 トラッシュ耐性：相手効果で仮面+魔影は動かせない／片方だけ・自分効果・Lv1なら動かせる
    const s = makeState("cb10-071-trash-immune")
    const nx = putNexus(s, "p1", CHIKA, 1) // Lv2
    s.players.p1.trashCards = [SPIRIT_C4_KM, SPIRIT_C3_K, SPIRIT_C1_M]

    // 相手の効果でトラッシュのカードすべてをデッキ下へ送ろうとする
    resolveAction(s, "p2", null, { type: "moveCards", from: "trash", side: "opponent", dest: "deckBottom", count: "all" })
    assert(s.players.p1.trashCards.includes(SPIRIT_C4_KM), "Lv2：相手の効果で仮面+魔影のカードはトラッシュから動かない")
    assert(!s.players.p1.trashCards.includes(SPIRIT_C3_K), "片方のみ（仮面のみ）は相手の効果で動かせる")
    assert(!s.players.p1.trashCards.includes(SPIRIT_C1_M), "片方のみ（魔影のみ）は相手の効果で動かせる")

    // 自分の効果なら仮面+魔影もトラッシュから動かせる
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 1 })
    assert(s.players.p1.hand.includes(SPIRIT_C4_KM) && s.players.p1.trashCards.length === 0, "自分の効果なら仮面+魔影もトラッシュから動かせる")

    // Lv1（コア0）の間は相手の効果で動かせる
    nx.cores = 0
    s.players.p1.trashCards = [SPIRIT_C4_KM]
    resolveAction(s, "p2", null, { type: "moveCards", from: "trash", side: "opponent", dest: "deckBottom", count: "all" })
    assert(!s.players.p1.trashCards.includes(SPIRIT_C4_KM), "Lv1ではトラッシュ耐性が働かず相手効果で動く")
}

// =========================================================================
// 3. CB10-073 ミラーワールド（Lv1-2耐性＋F1012-24 オープン「ベント」無償発揮・Q23816順番・重複しない）
// =========================================================================
console.log("=== 3. CB10-073 ミラーワールド ===")
{
    // 3-A: Lv1-2 仮面+戦騎スピリットがいれば相手効果を受けない／いなければ破壊される
    const s = makeState("cb10-073-immune")
    putNexus(s, "p1", MIRROR, 0) // Lv1
    const sp = putSpirit(s, "p1", SPIRIT_C3_KS, 1) // 仮面+戦騎
    const oppSp = putSpirit(s, "p2", VANILLA_C1, 1)
    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1, nexus: "only" })
    assert(s.players.p1.field.nexuses.length === 1, "仮面+戦騎がいる間はミラーワールドは相手の効果を受けない")

    // スピリットが離れると破壊される
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== sp.instanceId)
    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1, nexus: "only" })
    assert(s.players.p1.field.nexuses.length === 0, "仮面+戦騎がいなければ破壊される")
}
{
    // 3-B: 「ベント」フラッシュマジック（CB10-074 ストライクベント）→ 発揮して手札にも加わる（対話で選択）
    const s = makeState("cb10-073-vent-flash", true)
    putNexus(s, "p1", MIRROR, 2) // Lv2
    const atk = putSpirit(s, "p1", SPIRIT_C3_KS, 1) // 仮面+戦騎
    putSpirit(s, "p2", SPIRIT_C3, 1) // BP低い相手スピリット（ストライクベントで破壊される）
    s.players.p1.deck.unshift(MAGIC_VENT_FLASH)
    s.phase = "attack"

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(s.pendingChoice?.kind === "option", "ミラーワールド Lv2 の発動確認")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "ミラーワールドを発動する")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.optional === true && s.pendingChoice.options!.some((o) => o.includes("フラッシュ")), "フラッシュ効果を選ぶ確認が出る")
    const flashOpt = s.pendingChoice!.options!.find((o) => o.includes("フラッシュ"))!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: flashOpt }) === null, "フラッシュ効果を発揮する")
    // ストライクベント：BP8000以下破壊＋仮面+戦騎がいるので1ドロー。さらにオープンしたストライクベント自身も手札にある
    assert(s.players.p2.field.spirits.length === 0, "ストライクベントのフラッシュ効果で相手スピリット破壊")
    assert(s.players.p1.hand.includes(MAGIC_VENT_FLASH), "オープンしたストライクベントが手札に加わっている")
    assert(s.players.p1.hand.length === 2, `手札に加えた1枚＋ストライクベントの1ドロー＝2枚（実際: ${s.players.p1.hand.length}）`)
}
{
    // 3-C: 「ベント」メインマジック（SD37-012 アドベントドロー）→ メイン効果も選べる＋Q23816順番（先に手札へ加わってから効果解決）
    const s = makeState("cb10-073-vent-main", true)
    putNexus(s, "p1", MIRROR, 2) // Lv2
    const atk = putSpirit(s, "p1", SPIRIT_C3_KS, 1)
    s.players.p1.deck.unshift(MAGIC_VENT_MAIN)
    s.phase = "attack"

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "ミラーワールド発動")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options!.some((o) => o.includes("メイン")), "メイン効果を選ぶ確認が出る")
    const mainOpt = s.pendingChoice!.options!.find((o) => o.includes("メイン"))!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: mainOpt }) === null, "メイン効果を発揮する")
    // アドベントドローのメイン効果：2ドローした後、3枚オープンするか選ぶ選択肢で止まる
    // この時点で既にアドベントドロー自身は手札に加わっている（Q23816: 先に手札に加えてから効果解決）
    assert(s.players.p1.hand.includes(MAGIC_VENT_MAIN), "Q23816：メイン効果解決中にアドベントドローは既に手札に加わっている")
    assert(s.players.p1.hand.length === 3, `手札1枚(アドベントドロー)＋2ドロー＝3枚（実際: ${s.players.p1.hand.length}）`)
    if (s.pendingChoice) {
        const lastOpt = s.pendingChoice.options?.[s.pendingChoice.options.length - 1]
        assert(handleAction(s, "p1", lastOpt !== undefined ? { type: "resolveChoice", option: lastOpt } : { type: "resolveChoice" }) === null, "3枚オープンをスキップ")
    }
    assert(s.players.p1.hand.includes(MAGIC_VENT_MAIN) && s.pendingChoice === null, "解決後も手札に残り、選択待ちは空")
}
{
    // 3-D: 発揮しないことも選べる（手札に加わるだけ）
    const s = makeState("cb10-073-vent-decline", true)
    putNexus(s, "p1", MIRROR, 2) // Lv2
    const atk = putSpirit(s, "p1", SPIRIT_C3_KS, 1)
    putSpirit(s, "p2", SPIRIT_C3, 1)
    s.players.p1.deck.unshift(MAGIC_VENT_FLASH)
    s.phase = "attack"

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "ミラーワールド発動")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.optional === true, "発揮するか確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "発揮しないを選ぶ")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === MAGIC_VENT_FLASH, "発揮しなくても手札には加わる")
    assert(s.players.p2.field.spirits.length === 1, "発揮しなかったので相手スピリットは破壊されない")
}
{
    // 3-E: 「ベント」でないマジック・マジック以外は手札に加わるだけ
    const s1 = makeState("cb10-073-non-vent-magic", true)
    putNexus(s1, "p1", MIRROR, 2)
    const atk1 = putSpirit(s1, "p1", SPIRIT_C3_KS, 1)
    s1.players.p1.deck.unshift(MAGIC_OTHER)
    s1.phase = "attack"
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk1.instanceId }) === null, "アタック宣言")
    assert(handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! }) === null, "ミラーワールド発動")
    assert(s1.pendingChoice === null, "非ベントマジックでは発揮確認が出ない")
    assert(s1.players.p1.hand.length === 1 && s1.players.p1.hand[0] === MAGIC_OTHER, "非ベントマジックは手札に加わるだけ")

    const s2 = makeState("cb10-073-non-magic", true)
    putNexus(s2, "p1", MIRROR, 2)
    const atk2 = putSpirit(s2, "p1", SPIRIT_C3_KS, 1)
    s2.players.p1.deck.unshift(VANILLA_C1)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "アタック宣言")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! }) === null, "ミラーワールド発動")
    assert(s2.pendingChoice === null, "マジック以外では発揮確認が出ない")
    assert(s2.players.p1.hand.length === 1 && s2.players.p1.hand[0] === VANILLA_C1, "マジック以外は手札に加わるだけ")
}
{
    // 3-F: 2枚あっても1回だけ（uniqueByName: true）／仮面+戦騎でないスピリットのアタックでは発揮しない
    const s = makeState("cb10-073-unique")
    putNexus(s, "p1", MIRROR, 2)
    putNexus(s, "p1", MIRROR, 2)
    const atk = putSpirit(s, "p1", SPIRIT_C3_KS, 1)
    s.players.p1.deck.unshift(VANILLA_C1, VANILLA_C1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(s.players.p1.hand.length === 1, `ミラーワールドが2枚あっても重複せず1枚だけオープン→手札（実際: ${s.players.p1.hand.length}）`)

    const sNo = makeState("cb10-073-wrong-attacker")
    putNexus(sNo, "p1", MIRROR, 2)
    const wrongAtk = putSpirit(sNo, "p1", SPIRIT_C3_K, 1) // 仮面のみ（戦騎なし）
    sNo.phase = "attack"
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: wrongAtk.instanceId }) === null, "仮面のみスピリットでアタック")
    assert(sNo.players.p1.hand.length === 0, "仮面+戦騎でないスピリットのアタックでは発揮しない")
}

console.log("PASS part2255")
