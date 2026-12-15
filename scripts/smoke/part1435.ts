// smoke パート1435（#1269：起動能力の選択式コストを対話モードで持ち主に選ばせる）
// exhaustOwnFamilyOne（BS31-034）／discardHandColor（BS16-005）／discardHandFamily（BS13-062）。
// 候補2つ以上で選択待ちが立ち、実効BP最小・コスト最大でない方を選べること。
// 候補1つは即確定、costExhaustLocked（BS23-071）の個体は候補に入らないこと、AI が選択待ちに答えられること
import { act, assert, createGame, createInstance, getCard, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { activatableAbility } from "../../shared/rules/activation"

const ZOUMU = "BS31-034" // 異僧兵ゾウム（緑・異合。フラッシュ：自分の異合1体を疲労させることで相手1体を疲労）
const UGARURUMU = "BS04-064" // ウガルルム（青・異合・Lv1 BP4000）
const GOEMON = "BS16-005" // ゴエモン・シーフ・ドラゴン（赤・覇皇。フラッシュ：手札の赤1枚を破棄することでシンボル2つ）
const GALAXY = "BS13-062" // 光り輝く大銀河（赤ネクサス。Lv2フラッシュ：手札の神星/光導1枚を破棄することでBP+6000）
const CATHEDRAL = "BS23-071" // 聖ミカファール大聖堂（スピリットすべては効果では疲労しない）
const ROKU = "BS01-002" // ロクケラトプス（赤・コスト1）
const GORADON = "BS01-001" // ゴラドン（赤・コスト0）
const TERA = "BS01-003" // テラノセイバー（赤・コスト2）
const BOROS = "BS10-019" // 土星神龍クロノ・ボロス（神星・コスト6）
const CANCERD = "BS10-X03" // 巨蟹武神キャンサード（光導・コスト6）

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

// 自分のスピリットでアタックしてフラッシュを開き、防御側パスで攻撃側に優先権を渡す
function openFlash(s: GameState, attackerId: string): void {
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: attackerId }) === null, "アタック宣言")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パスで攻撃側に優先権")
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ZOUMU).name === "異僧兵ゾウム" && getCard(ZOUMU).family.includes("異合"), "ZOUMUは異僧兵ゾウム")
    assert(getCard(UGARURUMU).family.includes("異合"), "UGARURUMUは異合")
    assert(getCard(GOEMON).name === "ゴエモン・シーフ・ドラゴン", "GOEMON確認")
    assert(getCard(GALAXY).name === "光り輝く大銀河" && getCard(GALAXY).type === "nexus", "GALAXY確認")
    assert(getCard(CATHEDRAL).name === "聖ミカファール大聖堂", "CATHEDRAL確認")
}

console.log("=== 1. ゾウム：異合2体で選択待ちが立ち、実効BP最小でない方（ゾウム自身）を選べる ===")
{
    const s = game("t1435-zoumu")
    const zoumu = put(s, "p1", ZOUMU, 1) // Lv1 BP5000
    const uga = put(s, "p1", UGARURUMU, 2) // Lv1 BP4000（実効BP最小＝従来の自動選択先）
    const attacker = put(s, "p1", ROKU, 1)
    const opp = put(s, "p2", GORADON, 1)
    openFlash(s, attacker.instanceId)
    const effectId = getCard(ZOUMU).effects.find((e) => e.kind === "activated")!.id
    assert(act(s, "p1", { type: "activateAbility", instanceId: zoumu.instanceId, effectId }) === null, "ゾウムを起動")
    assert(s.pendingChoice?.activateCostPick !== undefined, "コストの選択待ちが立つ")
    assert(s.pendingChoice?.kind === "target", "対象選択の待ち")
    assert(
        (s.pendingChoice?.candidates ?? []).includes(zoumu.instanceId) && (s.pendingChoice?.candidates ?? []).includes(uga.instanceId),
        "候補は異合2体",
    )
    assert(!zoumu.isRested && !uga.isRested && !opp.isRested, "選択前は誰も疲労していない")
    // AI の手にも候補ぶんの応答が出る
    const aiMoves = enumerateLegalMoves(s, "p1").filter((m) => m.action.type === "resolveChoice")
    assert(aiMoves.length === 2, `AIが選択待ちに答えられる（実際 ${aiMoves.length} 手）`)
    // 候補外は拒否され、選択待ちは残る
    assert(act(s, "p1", { type: "resolveChoice", instanceId: attacker.instanceId }) !== null, "候補外は選べない")
    assert(s.pendingChoice?.activateCostPick !== undefined, "拒否後も選択待ちが残る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: zoumu.instanceId }) === null, "ゾウム自身を選ぶ")
    // 本体の対象選択（相手スピリット）が出たら答える
    if (s.pendingChoice?.kind === "target") {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId }) === null, "本体の対象に相手を選ぶ")
    }
    assert(zoumu.isRested, "選んだゾウム自身が疲労した")
    assert(!uga.isRested, "実効BP最小のウガルルムは疲労しない")
    assert(opp.isRested, "相手スピリットが疲労した")
}

console.log("=== 2. ゾウム：候補1体なら選択待ちなしで即確定 ===")
{
    const s = game("t1435-zoumu-one")
    const zoumu = put(s, "p1", ZOUMU, 1)
    const attacker = put(s, "p1", ROKU, 1)
    const opp = put(s, "p2", GORADON, 1)
    openFlash(s, attacker.instanceId)
    const effectId = getCard(ZOUMU).effects.find((e) => e.kind === "activated")!.id
    assert(act(s, "p1", { type: "activateAbility", instanceId: zoumu.instanceId, effectId }) === null, "ゾウムを起動")
    assert(s.pendingChoice?.activateCostPick === undefined, "コストの選択待ちは立たない")
    if (s.pendingChoice?.kind === "target") {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId }) === null, "本体の対象に相手を選ぶ")
    }
    assert(zoumu.isRested, "候補1体のゾウム自身が疲労した")
    assert(opp.isRested, "相手スピリットが疲労した")
}

console.log("=== 3. ゾウム：非対話は従来どおり実効BP最小を自動選択 ===")
{
    const s = game("t1435-zoumu-auto", false)
    const zoumu = put(s, "p1", ZOUMU, 1)
    const uga = put(s, "p1", UGARURUMU, 2)
    const attacker = put(s, "p1", ROKU, 1)
    const opp = put(s, "p2", GORADON, 1)
    openFlash(s, attacker.instanceId)
    const effectId = getCard(ZOUMU).effects.find((e) => e.kind === "activated")!.id
    assert(act(s, "p1", { type: "activateAbility", instanceId: zoumu.instanceId, effectId }) === null, "ゾウムを起動")
    assert(s.pendingChoice === null, "選択待ちは立たない")
    assert(uga.isRested, "実効BP最小のウガルルムが疲労した")
    assert(!zoumu.isRested, "ゾウムは疲労しない")
    assert(opp.isRested, "相手スピリットが疲労した")
}

console.log("=== 4. ゾウム：効果では疲労しない（BS23-071）間は候補が無く起動できない ===")
{
    const s = game("t1435-zoumu-locked")
    const zoumu = put(s, "p1", ZOUMU, 1)
    put(s, "p1", UGARURUMU, 2)
    const attacker = put(s, "p1", ROKU, 1)
    put(s, "p2", GORADON, 1)
    const cathedral = createInstance(CATHEDRAL, s.turn, 0)
    s.players.p1.field.nexuses.push(cathedral)
    openFlash(s, attacker.instanceId)
    assert(activatableAbility(s, "p1", zoumu) === null, "起動ボタンが出ない")
    const effectId = getCard(ZOUMU).effects.find((e) => e.kind === "activated")!.id
    assert(act(s, "p1", { type: "activateAbility", instanceId: zoumu.instanceId, effectId }) !== null, "サーバーも起動を拒否する")
    assert(s.pendingChoice === null, "選択待ちは立たない")
}

console.log("=== 5. ゴエモン：手札の赤2枚で選択待ちが立ち、コスト最大でない方を破棄できる ===")
{
    const s = game("t1435-goemon")
    const goemon = put(s, "p1", GOEMON, 2) // Lv2
    const attacker = put(s, "p1", ROKU, 1)
    put(s, "p2", GORADON, 1)
    s.players.p1.hand = [GORADON, TERA] // 赤コスト0と赤コスト2（従来はコスト最大＝テラノセイバーを自動破棄）
    openFlash(s, attacker.instanceId)
    const effectId = getCard(GOEMON).effects.find((e) => e.kind === "activated")!.id
    assert(act(s, "p1", { type: "activateAbility", instanceId: goemon.instanceId, effectId }) === null, "ゴエモンを起動")
    assert(s.pendingChoice?.activateCostPick !== undefined, "コストの選択待ちが立つ")
    assert(s.pendingChoice?.kind === "card", "手札選択の待ち")
    assert((s.pendingChoice?.cardIndices ?? []).length === 2, "候補は赤2枚")
    const aiMoves = enumerateLegalMoves(s, "p1").filter((m) => m.action.type === "resolveChoice")
    assert(aiMoves.length === 2, `AIが選択待ちに答えられる（実際 ${aiMoves.length} 手）`)
    assert(act(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "コスト0のゴラドンを選ぶ")
    if (s.pendingChoice?.kind === "target") {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: goemon.instanceId }) === null, "本体の対象にゴエモンを選ぶ")
    }
    assert(s.players.p1.trashCards.includes(GORADON), "選んだゴラドンが破棄された")
    assert(s.players.p1.hand.includes(TERA), "コスト最大のテラノセイバーは手札に残る")
}

console.log("=== 6. 光り輝く大銀河：手札の神星/光導2枚で選択待ちが立ち、選んだ方を破棄できる ===")
{
    const s = game("t1435-galaxy")
    const galaxy = createInstance(GALAXY, s.turn, 2) // Lv2
    s.players.p1.field.nexuses.push(galaxy)
    const attacker = put(s, "p1", ROKU, 1)
    put(s, "p2", GORADON, 1)
    s.players.p1.hand = [BOROS, CANCERD]
    openFlash(s, attacker.instanceId)
    const effectId = getCard(GALAXY).effects.find((e) => e.kind === "activated")!.id
    assert(act(s, "p1", { type: "activateAbility", instanceId: galaxy.instanceId, effectId }) === null, "大銀河を起動")
    assert(s.pendingChoice?.activateCostPick !== undefined, "コストの選択待ちが立つ")
    assert((s.pendingChoice?.cardIndices ?? []).length === 2, "候補は神星/光導2枚")
    assert(act(s, "p1", { type: "resolveChoice", cardIndex: 1 }) === null, "キャンサードを選ぶ")
    if (s.pendingChoice?.kind === "target") {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: attacker.instanceId }) === null, "本体の対象にアタッカーを選ぶ")
    }
    assert(s.players.p1.trashCards.includes(CANCERD), "選んだキャンサードが破棄された")
    assert(s.players.p1.hand.includes(BOROS), "ボロスは手札に残る")
}

console.log("すべてのチェックに合格しました 🎉（part1435）")
