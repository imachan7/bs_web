// smoke パート2338（BS50-010 龍星皇メテオヴルムX：【激突X】と onBlockerGone。docs/design/REST_PARTS_gw11.md・Q7901〜Q7903）
import { spiritHasKeywordOrLabel } from "../../shared/rules"
import {
    assert,
    createGame,
    effectiveBp,
    getCard,
    handleAction,
    putOnField,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const METEOR_X = "BS50-010" // 龍星皇メテオヴルムX（赤・コスト7・Lv1(1):6000 / Lv2(3):10000 / Lv3(4):13000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1(1):2000 / Lv2(3):4000）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・フラッシュ：BP4000以下のスピリット1体破壊）
const POISON_SHOOT = "BS01-129" // ポイズンシュート（紫・フラッシュ：スピリット1体のコア1個をリザーブへ）
const DREAM_RIBBON = "BS01-146" // ドリームリボン（白・フラッシュ：相手のスピリット1体を手札に戻す）
const ULTIMATE_DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3(1):6000 / Lv4(3):10000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(METEOR_X).name === "龍星皇メテオヴルムX" && getCard(METEOR_X).type === "spirit", "METEOR_Xは龍星皇メテオヴルムX")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(FLAME_DANCE).name === "フレイムダンス" && getCard(FLAME_DANCE).type === "magic", "FLAME_DANCEはフレイムダンス")
    assert(getCard(POISON_SHOOT).name === "ポイズンシュート" && getCard(POISON_SHOOT).type === "magic", "POISON_SHOOTはポイズンシュート")
    assert(getCard(DREAM_RIBBON).name === "ドリームリボン" && getCard(DREAM_RIBBON).type === "magic", "DREAM_RIBBONはドリームリボン")
    assert(getCard(ULTIMATE_DRAG).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE_DRAG).type === "ultimate", "ULTIMATE_DRAGはアルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function passBothFlash(s: GameState): void {
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 pass")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 pass")
}

console.log("=== 1. ブロックした相手を効果で破壊 → 相手ライフ1個をトラッシュへ ===")
{
    const s = game("gekitotsuX-effect-destroy")
    putOnField(s, "p1", METEOR_X, 1)
    const atk = putOnField(s, "p1", VANILLA, 1)
    const blk = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [FLAME_DANCE]

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    passBothFlash(s)
    // 【激突X】で相手は可能ならブロック（ライフ受けは拒否）
    assert(handleAction(s, "p2", { type: "takeLife" }) !== null, "ブロック可能ならライフで受けられない")
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId }) === null, "相手がブロック")

    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p2", { type: "pass" }) === null, "ブロック後 p2 pass")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フレイムダンスでブロッカーを破壊")

    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blk.instanceId), "ブロッカーが破壊された")
    assert(s.players.p2.life === lifeBefore - 1, `効果破壊で相手ライフ1減少 (${lifeBefore} -> ${s.players.p2.life})`)
    assert(s.players.p2.trashCores === trashBefore + 1, "減ったライフのコアが相手のトラッシュに置かれた")
}

console.log("=== 2. ブロックした相手を消滅 → 相手ライフ1個をトラッシュへ ===")
{
    const s = game("gekitotsuX-vanish")
    putOnField(s, "p1", METEOR_X, 1)
    const atk = putOnField(s, "p1", VANILLA, 1)
    const blk = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [POISON_SHOOT]

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    passBothFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId }) === null, "相手がブロック")

    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p2", { type: "pass" }) === null, "ブロック後 p2 pass")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ポイズンシュートでブロッカーを消滅")

    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blk.instanceId), "ブロッカーが消滅した")
    assert(s.players.p2.life === lifeBefore - 1, `消滅で相手ライフ1減少 (${lifeBefore} -> ${s.players.p2.life})`)
    assert(s.players.p2.trashCores === trashBefore + 1, "減ったライフのコアが相手のトラッシュに置かれた")
}

console.log("=== 3. 同じ BP で相打ち（Q7903：アタックしたスピリット自身も破壊）→ 相手ライフ1個をトラッシュへ ===")
{
    const s = game("gekitotsuX-mutual")
    const me = putOnField(s, "p1", METEOR_X, 1) // Lv1 BP6000
    const blk = putOnField(s, "p2", METEOR_X, 1) // Lv1 BP6000
    assert(effectiveBp(s, "p1", me) === effectiveBp(s, "p2", blk), "同じBP（6000）であること")

    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "メテオヴルムXでアタック")
    passBothFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId }) === null, "同BPでブロック")
    passBothFlash(s)

    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "アタッカーも破壊された")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blk.instanceId), "ブロッカーも破壊された")
    assert(s.players.p2.life === lifeBefore - 1, `相打ちでも相手ライフ1減少 (${lifeBefore} -> ${s.players.p2.life})`)
    assert(s.players.p2.trashCores === trashBefore + 1, "減ったライフのコアが相手のトラッシュに置かれた")
}

console.log("=== 4. BS50-010 が2体いるとき合計2個（Q7902） ===")
{
    const s = game("gekitotsuX-two-copies")
    const m1 = putOnField(s, "p1", METEOR_X, 1) // BP6000
    putOnField(s, "p1", METEOR_X, 1)
    const blk = putOnField(s, "p2", VANILLA, 1) // BP2000

    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p1", { type: "attack", instanceId: m1.instanceId }) === null, "アタック宣言")
    passBothFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId }) === null, "ブロック")
    passBothFlash(s)

    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blk.instanceId), "ブロッカーが破壊された")
    assert(s.players.p2.life === lifeBefore - 2, `2体いれば相手ライフ2減少 (${lifeBefore} -> ${s.players.p2.life})`)
    assert(s.players.p2.trashCores === trashBefore + 2, "2個とも相手のトラッシュに置かれた")
}

console.log("=== 5. ブロックした相手を手札に戻してもライフは減らない ===")
{
    const s = game("gekitotsuX-bounce-no-trigger")
    putOnField(s, "p1", METEOR_X, 1)
    const atk = putOnField(s, "p1", VANILLA, 1)
    const blk = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DREAM_RIBBON]

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    passBothFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId }) === null, "ブロック")

    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p2", { type: "pass" }) === null, "ブロック後 p2 pass")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ドリームリボンで手札に戻す")
    passBothFlash(s)

    assert(s.players.p2.hand.includes(VANILLA), "ブロッカーが手札に戻った")
    assert(s.players.p2.life === lifeBefore, `手札に戻してもライフは減らない (${lifeBefore} -> ${s.players.p2.life})`)
}

console.log("=== 6. 【激突】持ちとは数えない（Q7901） ===")
{
    const s = game("gekitotsuX-not-clash")
    const me = putOnField(s, "p1", METEOR_X, 1)
    const ally = putOnField(s, "p1", VANILLA, 1)
    assert(spiritHasKeywordOrLabel(s, "p1", me, "gekitotsuX"), "BS50-010は【激突X】を持つ")
    assert(!spiritHasKeywordOrLabel(s, "p1", me, "clash"), "BS50-010は【激突】持ちとしては扱わない（Q7901）")
    assert(!spiritHasKeywordOrLabel(s, "p1", ally, "clash"), "付与先も【激突】持ちとしては扱わない（Q7901）")
}

console.log("=== 7. アルティメットのアタックには付かない・アルティメットのブロックには効く ===")
{
    // 7a. 味方アルティメットのアタックには付かない
    const s = game("gekitotsuX-no-ultimate-attacker")
    putOnField(s, "p1", METEOR_X, 1)
    const ultAtk = putOnField(s, "p1", ULTIMATE_DRAG, 1) // Lv3 BP6000
    putOnField(s, "p2", VANILLA, 1) // BP2000

    assert(handleAction(s, "p1", { type: "attack", instanceId: ultAtk.instanceId }) === null, "アルティメットでアタック")
    passBothFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "アルティメットのアタックには強制ブロックが付かずライフ受けできる")

    // 7b. 味方アルティメットがブロックされてブロッカーを破壊しても onBlockerGone は付かない
    const s2 = game("gekitotsuX-no-ultimate-attacker-destroy")
    putOnField(s2, "p1", METEOR_X, 1)
    const ultAtk2 = putOnField(s2, "p1", ULTIMATE_DRAG, 1) // BP6000
    const blk2 = putOnField(s2, "p2", VANILLA, 1) // BP2000
    const lifeBefore2 = s2.players.p2.life
    assert(handleAction(s2, "p1", { type: "attack", instanceId: ultAtk2.instanceId }) === null, "アルティメットでアタック")
    passBothFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: blk2.instanceId }) === null, "相手スピリットがブロック")
    passBothFlash(s2)
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === blk2.instanceId), "ブロッカーはBP比較で破壊")
    assert(s2.players.p2.life === lifeBefore2, "アルティメットのアタックではライフは減らない")

    // 7c. 相手のアルティメットが強制ブロックし、破壊されたら相手ライフ1個をトラッシュへ
    const s3 = game("gekitotsuX-ultimate-blocker")
    const me3 = putOnField(s3, "p1", METEOR_X, 3) // Lv2 BP10000
    const ultBlk = putOnField(s3, "p2", ULTIMATE_DRAG, 1) // Lv3 BP6000
    const lifeBefore3 = s3.players.p2.life
    const trashBefore3 = s3.players.p2.trashCores
    assert(handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId }) === null, "スピリットでアタック")
    passBothFlash(s3)
    assert(handleAction(s3, "p2", { type: "takeLife" }) !== null, "相手アルティメットも強制ブロック対象でライフ受け不可")
    assert(handleAction(s3, "p2", { type: "block", instanceId: ultBlk.instanceId }) === null, "相手アルティメットがブロック")
    passBothFlash(s3)
    assert(!s3.players.p2.field.ultimates.some((x) => x.instanceId === ultBlk.instanceId), "ブロッカーのアルティメットが破壊された")
    assert(s3.players.p2.life === lifeBefore3 - 1 && s3.players.p2.trashCores === trashBefore3 + 1, "相手アルティメットの破壊でもライフ1個がトラッシュへ")
}

console.log("すべてのチェックに合格しました 🎉（part2338）")
