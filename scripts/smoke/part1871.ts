// smoke パート1871（BS40 u03：F2 TargetFilter.kourin と BS40-056/071/085/095・SD38-012/013）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { matchesTarget } from "../../shared/rules/targetFilter"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { effectiveBp } from "../../shared/rules/bp"
import { coreProtectedBy } from "../../shared/rules/coreGate"

const C056 = "BS40-056" // 剣闘士巨人ジェイソン（青・スピリット・コスト3）
const C071 = "BS40-071" // 千年樹林（緑・ネクサス・コスト4）
const C085 = "BS40-085" // マンティスエッジ（緑・マジック・コスト4）
const C095 = "BS40-095" // タイタスボディプレス（青・マジック・コスト6）
const SD012 = "SD38-012" // バードキック（緑・マジック・コスト3）
const SD013 = "SD38-013" // ソニックウィンド（緑・マジック・コスト4）

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1）
const VANILLA_GREEN = "BS01-051" // スタッグビートル（緑・コスト2）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C056).name === "剣闘士巨人ジェイソン" && getCard(C056).type === "spirit", "BS40-056")
    assert(getCard(C071).name === "千年樹林" && getCard(C071).type === "nexus", "BS40-071")
    assert(getCard(C085).name === "マンティスエッジ" && getCard(C085).type === "magic", "BS40-085")
    assert(getCard(C095).name === "タイタスボディプレス" && getCard(C095).type === "magic", "BS40-095")
    assert(getCard(SD012).name === "バードキック" && getCard(SD012).type === "magic", "SD38-012")
    assert(getCard(SD013).name === "ソニックウィンド" && getCard(SD013).type === "magic", "SD38-013")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "blue" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA_RED)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA_RED)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, kourinOrigins?: string[]): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (kourinOrigins) inst.kourinOrigins = [...kourinOrigins]
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterAttack(s: GameState): void {
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.battle = null
}

function endTurn(s: GameState): void {
    handleAction(s, s.turnPlayer, { type: "endTurn" })
}

console.log("=== 1. F2: TargetFilter.kourin true / false（Q1041・Q1042） ===")
{
    const s = game("f2-kourin")
    const kourinInst = putSpirit(s, "p1", VANILLA_RED, 1, [VANILLA_RED])
    const plainInst = putSpirit(s, "p1", VANILLA_RED, 1)
    const underOnlyInst = putSpirit(s, "p1", VANILLA_RED, 1)
    underOnlyInst.underCards = [VANILLA_RED]

    assert(matchesTarget(s, "p1", kourinInst, { kourin: true }), "煌臨元ありは kourin:true に合う")
    assert(!matchesTarget(s, "p1", kourinInst, { kourin: false }), "煌臨元ありは kourin:false に合わない")
    assert(!matchesTarget(s, "p1", plainInst, { kourin: true }), "煌臨元なしは kourin:true に合わない")
    assert(matchesTarget(s, "p1", plainInst, { kourin: false }), "煌臨元なしは kourin:false に合う")
    assert(!matchesTarget(s, "p1", underOnlyInst, { kourin: true }), "裏向き underCards のみは kourin:true に合わない（Q1042）")
    assert(matchesTarget(s, "p1", underOnlyInst, { kourin: false }), "裏向き underCards のみは kourin:false に合う（Q1042）")
}

console.log("=== 2. BS40-056 剣闘士巨人ジェイソン ===")
{
    // 動く：【煌臨中】がいる → 2枚ドロー、1枚破棄（手札差 +1）
    const s1 = game("bs40-056-on")
    putSpirit(s1, "p1", VANILLA_RED, 1, [VANILLA_RED])
    s1.players.p1.hand = [C056]
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "056 召喚")
    assert(s1.players.p1.hand.length === 1, `056 煌臨中あり: 2引き1捨てで手札1枚（実際 ${s1.players.p1.hand.length}）`)
    assert(s1.players.p1.trashCards.length === 1, `056 煌臨中あり: トラッシュ1枚（実際 ${s1.players.p1.trashCards.length}）`)

    // 動かない：裏向き underCards のみ（非【煌臨中】）→ 2枚ドロー、2枚破棄（手札差 0）
    const s2 = game("bs40-056-off")
    const u = putSpirit(s2, "p1", VANILLA_RED, 1)
    u.underCards = [VANILLA_RED]
    s2.players.p1.hand = [C056]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "056 召喚(非煌臨中)")
    assert(s2.players.p1.hand.length === 0, `056 煌臨中なし: 2引き2捨てで手札0枚（実際 ${s2.players.p1.hand.length}）`)
    assert(s2.players.p1.trashCards.length === 2, `056 煌臨中なし: トラッシュ2枚（実際 ${s2.players.p1.trashCards.length}）`)
}

console.log("=== 3. BS40-071 千年樹林 ===")
{
    // e1 動く：このターン《煌臨》した＋トラッシュにソウルコア＋疲労緑スピリット
    const s1 = game("bs40-071-e1-on")
    putNexus(s1, "p1", C071, 0)
    const sp = putSpirit(s1, "p1", VANILLA_GREEN, 1)
    sp.isRested = true
    s1.kourinsThisTurn = { p1: [{ cardId: VANILLA_GREEN }] }
    s1.players.p1.soulCore = { zone: "trash" }
    s1.players.p1.trashCores += 1 // 数値にもソウルコアぶんを含める（案B-inside）
    s1.phase = "attack"
    endTurn(s1)
    assert((s1.players.p1.soulCore as { zone: string } | null)?.zone === "reserve", `071 e1: ソウルコアがリザーブへ戻る（実際 ${s1.players.p1.soulCore?.zone}）`)
    assert(!sp.isRested, "071 e1: 疲労スピリットが回復する")

    // e1 動かない：このターン《煌臨》していない
    const s2 = game("bs40-071-e1-off")
    putNexus(s2, "p1", C071, 0)
    const sp2 = putSpirit(s2, "p1", VANILLA_GREEN, 1)
    sp2.isRested = true
    s2.players.p1.soulCore = { zone: "trash" }
    s2.players.p1.trashCores += 1
    s2.phase = "attack"
    endTurn(s2)
    assert(s2.players.p1.soulCore?.zone === "trash", `071 e1 未煌臨: ソウルコアはトラッシュのまま（実際 ${s2.players.p1.soulCore?.zone}）`)
    assert(sp2.isRested, "071 e1 未煌臨: スピリットは疲労のまま")

    // e2 動く：Lv2で【煌臨中】の緑の自分のスピリットは相手の効果でコアを取り除かれない
    const s3 = game("bs40-071-e2")
    putNexus(s3, "p1", C071, 1) // Lv2
    const greenKourin = putSpirit(s3, "p1", VANILLA_GREEN, 2, [VANILLA_GREEN])
    const greenPlain = putSpirit(s3, "p1", VANILLA_GREEN, 2)
    assert(
        coreProtectedBy(s3, { ownerPid: "p1", actorPid: "p2", target: greenKourin, cause: "effect", amount: 1 }),
        "071 e2: Lv2【煌臨中】緑は相手の効果でコアを取り除かれない",
    )
    assert(
        !coreProtectedBy(s3, { ownerPid: "p1", actorPid: "p2", target: greenPlain, cause: "effect", amount: 1 }),
        "071 e2: 非【煌臨中】緑は相手の効果でコアを取り除かれる",
    )
}

console.log("=== 4. BS40-085 マンティスエッジ ===")
{
    // 動く：赤シンボル2つ以上＋【煌臨中】あり → 相手疲労＋緑シンボル+1
    const s1 = game("bs40-085-on")
    const k = putSpirit(s1, "p1", VANILLA_RED, 1, [VANILLA_RED])
    putSpirit(s1, "p1", VANILLA_RED, 1)
    const foe = putSpirit(s1, "p2", VANILLA_RED, 1)
    const symBefore = instanceSymbolCount(k)
    s1.players.p1.hand = [C085]
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "085 使用")
    assert(foe.isRested, "085: 相手スピリットが疲労する")
    assert(instanceSymbolCount(k) === symBefore + 1, `085 連鎖成立: 緑シンボル+1（前 ${symBefore} 後 ${instanceSymbolCount(k)}）`)

    // 動かない：赤シンボル1つ → 相手疲労のみ、シンボル追加なし
    const s2 = game("bs40-085-off")
    const k2 = putSpirit(s2, "p1", VANILLA_RED, 1, [VANILLA_RED])
    const foe2 = putSpirit(s2, "p2", VANILLA_RED, 1)
    const symBefore2 = instanceSymbolCount(k2)
    s2.players.p1.hand = [C085]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "085 使用(赤1)")
    assert(foe2.isRested, "085 赤1: 相手スピリットは疲労する")
    assert(instanceSymbolCount(k2) === symBefore2, `085 赤1: 連鎖不成立でシンボルは増えない（前 ${symBefore2} 後 ${instanceSymbolCount(k2)}）`)
}

console.log("=== 5. BS40-095 タイタスボディプレス ===")
{
    // 動く：アタックステップのフラッシュで【煌臨中】青スピリットあり → 最高コスト相手破壊＋そのコストぶん相手デッキ破棄
    const s1 = game("bs40-095-on")
    const atk1 = putSpirit(s1, "p1", C056, 1, [C056]) // 青・【煌臨中】
    const low = putSpirit(s1, "p2", VANILLA_RED, 1) // コスト1
    const high = putSpirit(s1, "p2", C056, 1) // コスト3
    const deckBefore = s1.players.p2.deck.length
    s1.players.p1.hand = [C095]
    enterAttack(s1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk1.instanceId }) === null, "095 アタック")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "095 p2パス")
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "095 使用")
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === high.instanceId), "095: 最もコストの高い相手が破壊される")
    assert(s1.players.p2.field.spirits.some((x) => x.instanceId === low.instanceId), "095: 低コストの相手は残る")
    assert(s1.players.p2.deck.length === deckBefore - getCard(C056).cost, `095 煌臨中青あり: コスト${getCard(C056).cost}枚破棄（実際 ${deckBefore - s1.players.p2.deck.length}）`)

    // 動かない：【煌臨中】青スピリットなし → 破壊のみ、デッキ破棄なし
    const s2 = game("bs40-095-off")
    const atk2 = putSpirit(s2, "p1", C056, 1) // 青だが非【煌臨中】
    putSpirit(s2, "p2", C056, 1)
    const deckBefore2 = s2.players.p2.deck.length
    s2.players.p1.hand = [C095]
    enterAttack(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "095 アタック(非煌臨中)")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "095 p2パス(非煌臨中)")
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "095 使用(非煌臨中)")
    assert(s2.players.p2.field.spirits.length === 0, "095 非煌臨中: 相手は破壊される")
    assert(s2.players.p2.deck.length === deckBefore2, `095 非煌臨中: 相手デッキは破棄されない（実際 ${deckBefore2 - s2.players.p2.deck.length}）`)

    // 動かない：メインステップでは使えない
    const s3 = game("bs40-095-main")
    putSpirit(s3, "p2", C056, 1)
    s3.players.p1.hand = [C095]
    const err = handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err !== null, "095: メインステップでは使えない")
}

console.log("=== 6. SD38-012 バードキック ===")
{
    // 動く：【煌臨中】あり → BP+5000 かつ回復
    const s1 = game("sd38-012-on")
    const sp1 = putSpirit(s1, "p1", VANILLA_GREEN, 1, [VANILLA_GREEN])
    sp1.isRested = true
    const bpBefore = effectiveBp(s1, "p1", sp1)
    s1.players.p1.hand = [SD012]
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "SD38-012 使用")
    assert(effectiveBp(s1, "p1", sp1) === bpBefore + 5000, `SD38-012: BP+5000（前 ${bpBefore} 後 ${effectiveBp(s1, "p1", sp1)}）`)
    assert(!sp1.isRested, "SD38-012 煌臨中あり: 回復する")

    // 動かない：【煌臨中】なし → BP+5000 のみで回復しない
    const s2 = game("sd38-012-off")
    const sp2 = putSpirit(s2, "p1", VANILLA_GREEN, 1)
    sp2.isRested = true
    const bpBefore2 = effectiveBp(s2, "p1", sp2)
    s2.players.p1.hand = [SD012]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "SD38-012 使用(非煌臨中)")
    assert(effectiveBp(s2, "p1", sp2) === bpBefore2 + 5000, "SD38-012 煌臨中なし: BP+5000は入る")
    assert(sp2.isRested, "SD38-012 煌臨中なし: 回復しない")
}

console.log("=== 7. SD38-013 ソニックウィンド ===")
{
    // 動く：【煌臨中】の自分のスピリットのアタックでライフを減らすと、追加でライフのコア1個がリザーブへ
    const s1 = game("sd38-013-on")
    const atk1 = putSpirit(s1, "p1", VANILLA_GREEN, 1, [VANILLA_GREEN])
    const foe1 = putSpirit(s1, "p2", VANILLA_RED, 1)
    s1.players.p1.hand = [SD013]
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "SD38-013 使用")
    assert(foe1.isRested, "SD38-013: 相手スピリットが疲労する")
    enterAttack(s1)
    const lifeBefore1 = s1.players.p2.life
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk1.instanceId }) === null, "SD38-013 アタック")
    handleAction(s1, "p2", { type: "pass" })
    handleAction(s1, "p1", { type: "pass" })
    handleAction(s1, "p2", { type: "takeLife" })
    assert(s1.players.p2.life === lifeBefore1 - 2, `SD38-013 煌臨中: アタック1＋効果1でライフ-2（前 ${lifeBefore1} 後 ${s1.players.p2.life}）`)

    // 動かない：非【煌臨中】のスピリットのアタックでは追加のライフ減なし
    const s2 = game("sd38-013-off")
    const atk2 = putSpirit(s2, "p1", VANILLA_GREEN, 1)
    putSpirit(s2, "p2", VANILLA_RED, 1)
    s2.players.p1.hand = [SD013]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "SD38-013 使用(非煌臨中)")
    enterAttack(s2)
    const lifeBefore2 = s2.players.p2.life
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "SD38-013 アタック(非煌臨中)")
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "takeLife" })
    assert(s2.players.p2.life === lifeBefore2 - 1, `SD38-013 非煌臨中: ライフ-1のみ（前 ${lifeBefore2} 後 ${s2.players.p2.life}）`)
}

console.log("=== part1871 完了 ===")
