// smoke パート1776（#1771：anyOf の中だけに kinds がある filter でアルティメットが無言で落ちていた）
// filterKinds() がトップレベルの kinds しか見ず省略時 spirit のみだったため、
// BS30-X06 アルティメット・アヴリエル【Uトリガー】ヒット時の「Lv3の相手のアルティメット1体を
// デッキの下に戻す」が効かなかった。同型：BS31-036 甲蛾上忍ベッコウ e2（pay コスト exhaust）、
// BS35-063 キメライオン e3（unblockableBy）。あわせて pay exhaust の成立判定が
// field.spirits だけを走査していたため、相手がアルティメットだけだとコストを払えなかった点も見る。
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"
import { attachBrave } from "../../server/src/logic/brave"
import type { EffectAction } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ、Lv1）
const AVRIEL = "BS30-X06" // アルティメット・アヴリエル（Lv3 コア1 BP12000／Lv4 コア2）
const BEKKOU = "BS31-036" // 甲蛾上忍ベッコウ（緑・スピリット・コスト7、Lv2 コア3）
const KIMERAI = "BS35-063" // キメライオン（青・スピリット・コスト5、Lv3 コア6）
const BRAVE = "BS11-057" // バタホルン（黄・ブレイヴ。合体用）
const BRIGAND = "BSC15-010" // ブリガン・ゴレム（自分のスピリット/アルティメット1体を疲労させることで〜破壊する）
const SPINO = "BS01-015" // スピノアックス（「ブロックされない」効果を持つ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(AVRIEL).name === "アルティメット・アヴリエル" && getCard(AVRIEL).type === "ultimate", "AVRIELはアルティメット・アヴリエル")
    assert(getCard(BEKKOU).name === "甲蛾上忍ベッコウ" && getCard(BEKKOU).type === "spirit", "BEKKOUは甲蛾上忍ベッコウ")
    assert(getCard(KIMERAI).name === "キメライオン" && getCard(KIMERAI).type === "spirit", "KIMERAIはキメライオン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(BRAVE).type === "brave", "BRAVEはブレイヴ")
    assert(getCard(BRIGAND).name === "ブリガン・ゴレム", "BRIGANDはブリガン・ゴレム")
    assert(getCard(SPINO).name === "スピノアックス", "SPINOはスピノアックス")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function effectAction(cardId: string, effectId: string): EffectAction {
    const e = getCard(cardId).effects.find((x) => x.id === effectId)
    if (!e || !("action" in e)) throw new Error(`${effectId} が見つからない`)
    return e.action as EffectAction
}

console.log("=== 1. 動く：アヴリエル【Uトリガー】ヒット時、Lv3の相手アルティメットをデッキの下に戻す ===")
{
    const s = game("1771-avriel-ult")
    const self = put(s, "p1", AVRIEL, 2) // Lv4
    put(s, "p2", AVRIEL, 1) // Lv3
    const deckBefore = s.players.p2.deck.length
    const hit = effectAction(AVRIEL, "BS30-X06-e2")
    if (hit.type !== "uTrigger") throw new Error("BS30-X06-e2 は uTrigger のはず")
    resolveAction(s, "p1", self, hit.hit[0]!)
    assert(s.players.p2.field.ultimates.length === 0, `相手のLv3アルティメットが場から戻る（実際は残り${s.players.p2.field.ultimates.length}体）`)
    assert(s.players.p2.deck.length === deckBefore + 1, `相手のデッキが1枚増える（実際は${s.players.p2.deck.length - deckBefore}枚増）`)
}

console.log("=== 2. 動かない：Lv4の相手アルティメットは戻せない（Lv3だけ） ===")
{
    const s = game("1771-avriel-lv4")
    const self = put(s, "p1", AVRIEL, 2) // Lv4
    put(s, "p2", AVRIEL, 2) // Lv4
    const hit = effectAction(AVRIEL, "BS30-X06-e2")
    if (hit.type !== "uTrigger") throw new Error("BS30-X06-e2 は uTrigger のはず")
    resolveAction(s, "p1", self, hit.hit[0]!)
    assert(s.players.p2.field.ultimates.length === 1, "相手のLv4アルティメットは場に残る")
}

console.log("=== 3. 動く：ベッコウ e2、相手がBP20000以下のアルティメットだけでもコストを払って疲労させ、ライフを減らす ===")
{
    const s = game("1771-bekkou-ult")
    const self = put(s, "p1", BEKKOU, 3) // Lv2
    const foe = put(s, "p2", AVRIEL, 1) // Lv3 BP12000
    const lifeBefore = s.players.p2.life
    resolveAction(s, "p1", self, effectAction(BEKKOU, "BS31-036-e2"))
    assert(foe.isRested, "相手のアルティメットが疲労する")
    assert(s.players.p2.life === lifeBefore - 1, `相手のライフが1個減る（実際: ${lifeBefore}→${s.players.p2.life}）`)
}

console.log("=== 4. 動かない：ベッコウ e2、BP20000を超える相手アルティメットだけでは払えない ===")
{
    const s = game("1771-bekkou-big")
    const self = put(s, "p1", BEKKOU, 3) // Lv2
    const foe = put(s, "p2", AVRIEL, 5) // Lv5 BP26000
    const lifeBefore = s.players.p2.life
    resolveAction(s, "p1", self, effectAction(BEKKOU, "BS31-036-e2"))
    assert(!foe.isRested, "BP20000を超える相手アルティメットは疲労しない")
    assert(s.players.p2.life === lifeBefore, "相手のライフは減らない")
}

console.log("=== 5. 動く：キメライオン【合体時】Lv3、相手アルティメットではブロックできない ===")
{
    const s = game("1771-kimerai-ult")
    const self = put(s, "p1", KIMERAI, 6) // Lv3
    attachBrave(s, "p1", self, createInstance(BRAVE, s.turn, 0))
    refreshLevelAsOverrides(s)
    const blocker = put(s, "p2", AVRIEL, 1) // Lv3
    assert(canBlock(s, "p2", blocker, "p1", self) !== null, "相手アルティメットはブロックできない")
}

console.log("=== 6. 動かない側：キメライオン【合体時】Lv3でも、相手の合体スピリットはブロックできる ===")
{
    const s = game("1771-kimerai-combined")
    const self = put(s, "p1", KIMERAI, 6) // Lv3
    attachBrave(s, "p1", self, createInstance(BRAVE, s.turn, 0))
    refreshLevelAsOverrides(s)
    const blocker = put(s, "p2", VANILLA, 1)
    attachBrave(s, "p2", blocker, createInstance(BRAVE, s.turn, 0))
    refreshLevelAsOverrides(s)
    assert(canBlock(s, "p2", blocker, "p1", self) === null, "相手の合体スピリットはブロックできる")
}

console.log("=== 7. 動く：ブリガン・ゴレム、自分のスピリットが疲労済みでも回復状態の自分のアルティメットでコストを払える ===")
{
    const s = game("1771-brigand-ult")
    const brigand = put(s, "p1", BRIGAND, 1)
    brigand.isRested = true
    const ownUlt = put(s, "p1", AVRIEL, 1) // Lv3・回復状態
    const spino = put(s, "p2", SPINO, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: spino.instanceId }) === null, "相手がアタック")
    assert(act(s, "p1", { type: "activateAbility", instanceId: brigand.instanceId, effectId: "BSC15-010-e2" }) === null, "自分のアルティメットを疲労させることで起動できる")
    assert(ownUlt.isRested, "コストで自分のアルティメットが疲労した")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === spino.instanceId), "スピノアックスが破壊された")
}

console.log("すべてのチェックに合格しました 🎉（part1776）")
