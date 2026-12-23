// smoke パート1832（BSC26 u06：BSC26-038〜042・046・049・X04。F7 mustBlock・F8 両方の場を数えるフラッシュ召喚）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    fireStepTriggers,
    placeBurst,
    resolveAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { handUsageOptions } from "../../shared/rules/handUsage"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const WHITE = "BSC26-038" // 特殊戦闘機グリフォン（白・コスト4・効果なし）

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        if (s.priorityPlayer && handleAction(s, s.priorityPlayer, { type: "pass" }) === null) continue
        break
    }
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BSC26-038").name === "特殊戦闘機グリフォン" && getCard("BSC26-038").effects.length === 0, "038は効果なし")
    assert(getCard("BSC26-041").name === "対G特殊兵器3式機龍（暴走）", "041")
    assert(getCard("BSC26-042").name === "対G特殊兵器3式機龍〈改〉", "042")
    assert(getCard("BSC26-003").name.includes("ゴジラ"), "003はゴジラ")
}

console.log("=== 1. BSC26-039 アタック時バウンス＋ソウルコアで回復、Lv2赤としても扱う ===")
{
    const s = game("u06-039")
    s.turnPlayer = "p1"
    s.phase = "main"
    const me = put(s, "p1", "BSC26-039", 2)
    me.isRested = true
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    const foe = put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    // 疲労状態ではアタックできないので回復させてから宣言（宣言で疲労→効果で回復を確認）
    me.isRested = false
    const err = handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(err === null, `アタック宣言: ${err}`)
    passFlash(s)
    assert(s.players.p2.hand.includes(VANILLA), "コスト5以下の相手スピリットが手札に戻る")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === foe.instanceId), "相手スピリットが場から離れた")
    assert(!me.isRested, "ソウルコアをトラッシュに置いて回復する")
    assert((s.players.p1.soulCore?.zone as string) === "trash", `ソウルコアはトラッシュ（実際 ${s.players.p1.soulCore?.zone}）`)
}

console.log("=== 2. BSC26-040 超装甲・ブロック時BP+5000・疲労ブロック ===")
{
    const s = game("u06-040")
    s.turnPlayer = "p2"
    s.phase = "main"
    const me = put(s, "p1", "BSC26-040", 2)
    me.isRested = true
    const atk = put(s, "p2", VANILLA, 1)
    handleAction(s, "p2", { type: "nextPhase" })
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    passFlash(s)
    const err = handleAction(s, "p1", { type: "block", instanceId: me.instanceId })
    assert(err === null, `Lv2は疲労状態でブロックできる: ${err}`)
    assert(effectiveBp(s, "p1", me) === 7000 + 5000, `ブロック時BP+5000（実際 ${effectiveBp(s, "p1", me)}）`)
}

console.log("=== 3. BSC26-041 F7 必ずブロック（他の回復スピリット可・疲労ならライフ可）＋アタック時全体バウンス ===")
{
    const s = game("u06-041-block")
    s.turnPlayer = "p2"
    s.phase = "main"
    put(s, "p1", "BSC26-041", 1)
    const other = put(s, "p1", WHITE, 1)
    const atk = put(s, "p2", VANILLA, 1)
    handleAction(s, "p2", { type: "nextPhase" })
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    passFlash(s)
    const lifeErr = handleAction(s, "p1", { type: "takeLife" })
    assert(lifeErr !== null, "ブロックできる間はライフで受けられない")
    const blockErr = handleAction(s, "p1", { type: "block", instanceId: other.instanceId })
    assert(blockErr === null, `ほかの回復スピリットでブロックしてもよい（Q12003）: ${blockErr}`)
}
{
    const s = game("u06-041-rested")
    s.turnPlayer = "p2"
    s.phase = "main"
    const me = put(s, "p1", "BSC26-041", 1)
    me.isRested = true
    const atk = put(s, "p2", VANILLA, 1)
    handleAction(s, "p2", { type: "nextPhase" })
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    passFlash(s)
    const lifeErr = handleAction(s, "p1", { type: "takeLife" })
    assert(lifeErr === null, `疲労状態でブロックできないときはライフで受けられる: ${lifeErr}`)
}
{
    const s = game("u06-041-attack")
    s.turnPlayer = "p1"
    s.phase = "main"
    const me = put(s, "p1", "BSC26-041", 3)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", WHITE, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    passFlash(s)
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.length === 2, "BP以下の相手スピリットすべてが手札に戻る")
}

console.log("=== 4. BSC26-042 F8 相手の場のゴジラで無償フラッシュ召喚／いなければ不可、ブロック勝利で回復 ===")
{
    const s = game("u06-042-opp-godzilla")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const atk = put(s, "p2", "BSC26-003", 1)
    s.players.p1.hand = ["BSC26-042"]
    s.players.p1.reserve = 1
    s.battle = { attackerInstanceId: atk.instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const opts = handUsageOptions(s, "p1", 0)
    assert(opts.some((o) => o.kind === "summon" && o.usable), "相手の場のゴジラでも召喚の選択肢が出る")
    const err = handleAction(s, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BSC26-042-e1" }, handIndex: 0 })
    assert(err === null, `無償フラッシュ召喚: ${err}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BSC26-042"), "042が場に出た")
}
{
    const s = game("u06-042-no-godzilla")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const atk = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BSC26-042"]
    s.battle = { attackerInstanceId: atk.instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const err = handleAction(s, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BSC26-042-e1" }, handIndex: 0 })
    assert(err !== null, "両陣営にゴジラがいなければ召喚できない")
}
{
    const s = game("u06-042-block-win")
    s.turnPlayer = "p2"
    s.phase = "main"
    const me = put(s, "p1", "BSC26-042", 3)
    const atk = put(s, "p2", VANILLA, 1)
    handleAction(s, "p2", { type: "nextPhase" })
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    passFlash(s)
    handleAction(s, "p1", { type: "block", instanceId: me.instanceId })
    passFlash(s)
    assert(!me.isRested, "BPを比べ相手だけ破壊したら回復する")
}

console.log("=== 5. BSC26-046 相手アタックステップ白BP+3000・エンドステップ回復 ===")
{
    const s = game("u06-046")
    s.turnPlayer = "p2"
    s.phase = "attack"
    put(s, "p1", "BSC26-046", 1)
    const white = put(s, "p1", WHITE, 1)
    white.isRested = true
    assert(effectiveBp(s, "p1", white) === 7000 + 3000, `白スピリットBP+3000（実際 ${effectiveBp(s, "p1", white)}）`)
    s.turnPlayer = "p1"
    s.phase = "end"
    const mech = put(s, "p1", "BSC26-041", 1)
    mech.isRested = true
    // エンドステップ誘発を直接起こす代わりにステップ遷移で確認する
    fireStepTriggers(s, "end")
    assert(!mech.isRested, "エンドステップで3式機龍が回復する")
}

console.log("=== 6. BSC26-049 フラッシュバウンス＋ソウルコア使用でギドラ回復 ===")
{
    const s = game("u06-049")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const atk = put(s, "p2", VANILLA, 1)
    const ghidorah = put(s, "p1", "BSC26-009", 1)
    ghidorah.isRested = true
    s.players.p1.hand = ["BSC26-049"]
    s.players.p1.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.battle = { attackerInstanceId: atk.instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `フラッシュ使用: ${err}`)
    assert(s.players.p2.hand.includes(VANILLA), "相手スピリット1体が手札に戻る")
    assert(!ghidorah.isRested, "ソウルコア使用でギドラが回復する")
}

console.log("=== 7. BSC26-X04 バースト召喚＋ソウルコア白スピリットはブロックされない ===")
{
    const s = game("u06-x04-burst")
    s.turnPlayer = "p2"
    s.phase = "main"
    placeBurst(s, "p1", "BSC26-X04")
    s.players.p1.deck = ["BSC26-041", VANILLA, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    resolveAction(s, "p1", null, { type: "activateBurstIgnoringCondition", from: "set" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BSC26-041"), "オープンした3式機龍が無償召喚される")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BSC26-X04"), "効果発揮後このカードも無償召喚される")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 2, "残ったカードは破棄される")
}
{
    const s = game("u06-x04-unblockable")
    s.turnPlayer = "p1"
    s.phase = "attack"
    put(s, "p1", "BSC26-X04", 3)
    const white = put(s, "p1", WHITE, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: white.instanceId }
    const blocker = put(s, "p2", VANILLA, 1)
    s.battle = { attackerInstanceId: white.instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = false
    const err = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(err !== null, "ソウルコアが置かれた白スピリットは相手スピリットからブロックされない")
}

console.log("すべてのチェックに合格しました 🎉（part1832）")
