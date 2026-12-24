// smoke パート1576（十二神皇編 段4：BS38-CP02 超・風魔神 / battleLockWhileBattling lock:"handCards"・Q20600〜Q20603）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { handCardBanned, spiritHasLabeledKeyword } from "../../shared/rules"
import { ownedKeywordsOf } from "../../public/src/deck/logic/keywords"

const TARGET = "BS38-CP02" // 超・風魔神（緑・異魔神ブレイヴ・コスト5）
const SHINOU_L = "BS38-X04" // 丑の十二神皇アバランシュ・バイソン（白・コスト8・系統「神皇」）
const SHINOU_R = "BS38-RVX04" // 獅機龍神ストライクヴルム・レオ（白・コスト8・系統「神皇」）
const NON_SHINOU = "BS37-004" // スピノスレッガー（赤・コスト4・系統「地竜」、フラッシュ【アクセル】）
const FLASH_MAGIC = "BS01-127" // キラーテレスコープ（紫・コスト4・フラッシュ：スピリット1体BP+2000）
const SOKU = "BS01-053" // リーヴォルフ（緑・コスト2・【神速】）
const LIFE_HAND = "BS08-038" // 猫娘アニー（黄・コスト2・相手アタックステップにライフ減で手札から無償召喚）
const UHAND = "BS28-054" // 炎極天リューマン・バースト（赤・アルティメット・【Uハンド：赤】）
const RED_BURST = "BS14-092" // 烈光閃刃（赤・マジック・【バースト：自分のライフ減少後】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "超・風魔神" && getCard(TARGET).type === "brave", "TARGETは超・風魔神")
    assert(getCard(SHINOU_L).name === "丑の十二神皇アバランシュ・バイソン" && getCard(SHINOU_L).family.includes("神皇"), "SHINOU_Lは神皇")
    assert(getCard(SHINOU_R).name === "獅機龍神ストライクヴルム・レオ" && getCard(SHINOU_R).family.includes("神皇"), "SHINOU_Rは神皇")
    assert(getCard(NON_SHINOU).name === "スピノスレッガー" && !getCard(NON_SHINOU).family.includes("神皇"), "NON_SHINOUは非神皇＋アクセル")
    assert(getCard(FLASH_MAGIC).name === "キラーテレスコープ" && getCard(FLASH_MAGIC).type === "magic", "FLASH_MAGICはキラーテレスコープ")
    assert(getCard(SOKU).name === "リーヴォルフ" && getCard(SOKU).type === "spirit", "SOKUはリーヴォルフ")
    assert(getCard(LIFE_HAND).name === "猫娘アニー" && getCard(LIFE_HAND).type === "spirit", "LIFE_HANDは猫娘アニー")
    assert(getCard(UHAND).name === "炎極天リューマン・バースト" && getCard(UHAND).type === "ultimate", "UHANDは炎極天リューマン・バースト")
    assert(getCard(RED_BURST).name === "烈光閃刃" && getCard(RED_BURST).type === "magic", "RED_BURSTは烈光閃刃")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(ownedKeywordsOf(getCard(TARGET)).has("doubleDrive"), "超・風魔神はラベルキーワード【ダブルドライブ】を持つ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachImajin(
    s: GameState,
    pid: PlayerId,
    leftHost: ReturnType<typeof createInstance> | null,
    rightHost: ReturnType<typeof createInstance> | null,
): ReturnType<typeof createInstance> {
    const brave = createInstance(TARGET, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    if (leftHost) leftHost.braveRefs = [{ slot: "left", instanceId: brave.instanceId }]
    if (rightHost) rightHost.braveRefs = [{ slot: "right", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== 1. 左右に神皇が合体中：相手は手札のマジック・フラッシュ召喚・アクセルを使えない（右側アタックも含む） ===")
{
    for (const attackSide of ["left", "right"] as const) {
        const s = game(`case1-${attackSide}`)
        const left = putSpirit(s, "p1", SHINOU_L, 1)
        const right = putSpirit(s, "p1", SHINOU_R, 1)
        attachImajin(s, "p1", left, right)
        assert(spiritHasLabeledKeyword(s, "p1", left, "doubleDrive"), `${attackSide}: 左合体スピリットが【ダブルドライブ】を持つ`)
        assert(spiritHasLabeledKeyword(s, "p1", right, "doubleDrive"), `${attackSide}: 右合体スピリットが【ダブルドライブ】を持つ`)

        const accelEid = getCard(NON_SHINOU).effects.find((e) => e.kind === "handActivated")!.id
        s.players.p2.hand = [FLASH_MAGIC, SOKU, NON_SHINOU]
        s.players.p2.tegamoto = [FLASH_MAGIC]

        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, `${attackSide}: アタックステップへ`)
        const attacker = attackSide === "left" ? left : right
        assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, `${attackSide}: アタック宣言`)

        // 画面とサーバーの共通判定関数が禁止を返す（GameView 経由でも一致）
        const viewP2 = viewFor(s, { kind: "player", pid: "p2" })
        assert(handCardBanned(s, "p2", FLASH_MAGIC) !== null, `${attackSide}: サーバー側 handCardBanned が真`)
        assert(handCardBanned(viewP2, "p2", FLASH_MAGIC) !== null, `${attackSide}: 画面側(GameView) handCardBanned が真`)

        // 手札のマジック使用・【神速】召喚・【アクセル】はすべて拒否
        const errMagic = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(errMagic?.includes("手札のカードを使用できません") ?? false, `${attackSide}: 手札のマジックは使用不可（実際: ${String(errMagic)}）`)
        const errSoku = handleAction(s, "p2", { type: "summon", mode: { kind: "soku" }, handIndex: 1 })
        assert(errSoku?.includes("手札のカードを使用できません") ?? false, `${attackSide}: 手札の【神速】召喚は不可（実際: ${String(errSoku)}）`)
        const errAccel = handleAction(s, "p2", { type: "useHandAbility", handIndex: 2, effectId: accelEid })
        assert(errAccel?.includes("手札のカードを使用できません") ?? false, `${attackSide}: 手札の【アクセル】は使用不可（実際: ${String(errAccel)}）`)

        // 手元のマジックは止めない
        const errTegamoto = handleAction(s, "p2", { type: "castMagic", handIndex: 0, fromTegamoto: true, timing: "flash" })
        assert(errTegamoto === null, `${attackSide}: 手元のマジックは使用できる（実際: ${String(errTegamoto)}）`)
    }
}

console.log("=== 2. 左右に神皇が合体中：ライフ減少時に手札で発揮する効果は止まり、セット中バーストも止まる（Q20601） ===")
{
    const s = game("case2")
    const left = putSpirit(s, "p1", SHINOU_L, 1)
    const right = putSpirit(s, "p1", SHINOU_R, 1)
    attachImajin(s, "p1", left, right)
    const oppWeak = putSpirit(s, "p2", VANILLA, 1)
    placeBurst(s, "p2", RED_BURST)
    s.players.p2.hand = [LIFE_HAND]

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "左合体スピリットでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    takeLifeAndResolve(s, "p2")

    assert(s.players.p2.hand.includes(LIFE_HAND), "ライフ減少時の手札効果（猫娘アニー）は発揮できず手札に残る")
    assert(s.players.p2.burst === RED_BURST, "セット中のバーストは発動できず残る")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppWeak.instanceId), "バースト不発なのでBP3000以下は破壊されない")
}

console.log("=== 3. 左右に神皇が合体中でも【Uハンド】で手札のバーストを発動できる（Q20600） ===")
{
    const s = game("case3")
    const left = putSpirit(s, "p1", SHINOU_L, 1)
    const right = putSpirit(s, "p1", SHINOU_R, 1)
    attachImajin(s, "p1", left, right)
    const uHandInst = createInstance(UHAND, s.turn, 1)
    s.players.p2.field.ultimates.push(uHandInst)
    const oppWeak = putSpirit(s, "p2", VANILLA, 1)
    s.players.p2.hand = [RED_BURST]

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "左合体スピリットでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    takeLifeAndResolve(s, "p2")

    assert(!s.players.p2.hand.includes(RED_BURST), "【Uハンド】で手札の赤バーストを発動できた")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppWeak.instanceId), "【Uハンド】のバースト効果でBP3000以下が破壊された")
}

console.log("=== 4. 片側だけ合体中：相手は手札のマジック・フラッシュ召喚・アクセルを使える（バーストのみ不可） ===")
{
    const s = game("case4-magic-soku")
    const left = putSpirit(s, "p1", SHINOU_L, 1)
    attachImajin(s, "p1", left, null)
    s.players.p2.hand = [FLASH_MAGIC, SOKU]
    placeBurst(s, "p2", RED_BURST)

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "片側合体でアタック")
    assert(handCardBanned(s, "p2", FLASH_MAGIC) === null, "片側合体では handCardBanned は null")

    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "片側合体なら手札のマジックを使える")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s, "p2", { type: "summon", mode: { kind: "soku" }, handIndex: 0 }) === null, "片側合体なら手札の【神速】召喚ができる")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス2")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス2")
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.burst === RED_BURST, "片側合体でも【左合体中/右合体中】のバースト不可は効く")
}

console.log("=== 5. 左右合体でも片側が神皇でないとき：ダブルドライブは発揮しない ===")
{
    const s = game("case5-non-shinou")
    const left = putSpirit(s, "p1", SHINOU_L, 1)
    const right = putSpirit(s, "p1", NON_SHINOU, 1)
    attachImajin(s, "p1", left, right)
    s.players.p2.hand = [FLASH_MAGIC]

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "アタック宣言")
    assert(handCardBanned(s, "p2", FLASH_MAGIC) === null, "片側が神皇でなければ handCardBanned は null")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "手札のマジックを使用できる")
}

console.log("すべてのチェックに合格しました 🎉（part1576）")
