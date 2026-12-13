// smoke パート1373（BS31 u11 / F10・F11：BS31-103 瞬身之術の sameNameAsLastTarget＋
// recordOnlyRefreshed、BS31-105 身代之術の lentPaidWithSoulCore）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroyTargetsBatch,
    endTurn,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SHUNSHIN = "BS31-103" // 瞬身之術（緑マジック・コスト3）
const MIGAWARI = "BS31-105" // 身代之術（緑マジック・コスト4）
const KIMADARA = "BS31-CP03" // 筆頭家臣キマダラ（緑・家臣/忍風/殻人・コスト4）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHUNSHIN).name === "瞬身之術" && getCard(SHUNSHIN).type === "magic", "SHUNSHINは瞬身之術")
    assert(getCard(MIGAWARI).name === "身代之術" && getCard(MIGAWARI).type === "magic", "MIGAWARIは身代之術")
    assert(getCard(KIMADARA).name === "筆頭家臣キマダラ" && getCard(KIMADARA).family.includes("忍風"), "KIMADARAは忍風持ち")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && !getCard(VANILLA).family.includes("忍風"), "VANILLAは忍風でない")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.soulCore = { zone: "reserve" }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cores = 1) {
    const inst = createInstance(ULTIMATE, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F10 動く（ソウルコア支払い：選んだ忍風と同名すべてが回復） ===")
{
    const s = game("case1")
    const a = put(s, "p1", KIMADARA, 1, true)
    const b = put(s, "p1", KIMADARA, 1, true)
    const other = put(s, "p1", VANILLA, 1, true)
    s.players.p1.hand = [SHUNSHIN]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true }) === null, "瞬身之術を使用できる")
    assert(!a.isRested && !b.isRested, "同名の自分のスピリットすべてが回復する")
    assert(other.isRested, "同名でないスピリットは回復しない")
}

console.log("=== 2. F10 動く（重疲労の忍風を選ぶと回復状態まで戻る。Q25417） ===")
{
    const s = game("case2")
    const a = put(s, "p1", KIMADARA, 1, true)
    a.heavyRested = true
    const b = put(s, "p1", KIMADARA, 1, true)
    s.players.p1.hand = [SHUNSHIN]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true }) === null, "瞬身之術を使用できる")
    assert(!a.isRested && a.heavyRested !== true, "重疲労だった1体が回復状態まで戻る")
    assert(!b.isRested, "同名も回復する")
}

console.log("=== 3. F10 動かない（ソウルコアなし：選んだ1体だけ） ===")
{
    const s = game("case3")
    const a = put(s, "p1", KIMADARA, 1, true)
    const b = put(s, "p1", KIMADARA, 1, true)
    s.players.p1.hand = [SHUNSHIN]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "瞬身之術を使用できる")
    assert(!a.isRested, "選んだ1体は回復する")
    assert(b.isRested, "ソウルコアを含めなければ同名は回復しない")
}

console.log("=== 4. F10 動かない（選んだ1体が元から回復状態：同名は回復しない） ===")
{
    const s = game("case4", true)
    const a = put(s, "p1", KIMADARA, 1, false)
    const b = put(s, "p1", KIMADARA, 1, true)
    s.players.p1.hand = [SHUNSHIN]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true }) === null, "瞬身之術を使用できる")
    assert(s.pendingChoice !== null, "回復させる対象の選択で止まる")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: a.instanceId }) === null, "回復状態の1体を選ぶ")
    assert(b.isRested, "この効果で回復したスピリットがいないので同名は回復しない")
}

console.log("=== 5. F10 動かない（忍風がいなければ使用できない） ===")
{
    const s = game("case5")
    put(s, "p1", VANILLA, 1, true)
    s.players.p1.hand = [SHUNSHIN]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true }) !== null, "忍風がいなければ使用できない")
}

console.log("=== 6. F11 動く（ソウルコア支払い：同時破壊の自分のスピリット全員が手札へ、アルティメットは戻らない） ===")
{
    const s = game("case6")
    const a = put(s, "p1", VANILLA, 1)
    const b = put(s, "p1", KIMADARA, 1)
    const ult = putUltimate(s, "p1", 1)
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [MIGAWARI]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main", paySoulCoreFromReserve: true }) === null, "身代之術をメインで使用できる")
    destroyTargetsBatch(s, "p2", [
        { pid: "p1", instanceId: a.instanceId },
        { pid: "p1", instanceId: b.instanceId },
        { pid: "p1", instanceId: ult.instanceId },
    ])
    assert(foe.isRested, "相手のスピリット1体が疲労する")
    assert(s.players.p1.hand.filter((id) => id === VANILLA).length === 1, "破壊された自分のスピリットが手札に戻る")
    assert(s.players.p1.hand.includes(KIMADARA), "同時に破壊されたもう1体も手札に戻る")
    assert(!s.players.p1.hand.includes(ULTIMATE), "同時に破壊された自分のアルティメットは手札に戻らない")
    assert(s.players.p1.trashCards.includes(ULTIMATE), "アルティメットはトラッシュへ行く")
}

console.log("=== 7. F11 動かない（ソウルコアなし：疲労は起きるが手札に戻らない） ===")
{
    const s = game("case7")
    const a = put(s, "p1", VANILLA, 1)
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [MIGAWARI]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "身代之術をメインで使用できる")
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: a.instanceId }])
    assert(foe.isRested, "相手のスピリット1体が疲労する")
    assert(!s.players.p1.hand.includes(VANILLA), "ソウルコアを含めなければ手札に戻らない")
    assert(s.players.p1.trashCards.includes(VANILLA), "破壊されたスピリットはトラッシュへ行く")
}

console.log("=== 8. F11 動かない（自分のアルティメットが破壊されても発揮しない） ===")
{
    const s = game("case8")
    const ult = putUltimate(s, "p1", 1)
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [MIGAWARI]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main", paySoulCoreFromReserve: true }) === null, "身代之術をメインで使用できる")
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: ult.instanceId }])
    assert(!foe.isRested, "アルティメットの破壊では疲労が起きない")
    assert(s.players.p1.trashCards.includes(ULTIMATE), "アルティメットはトラッシュへ行く")
}

console.log("=== 9. F11 動かない（次のターンに破壊されても何も起きない） ===")
{
    const s = game("case9")
    const a = put(s, "p1", VANILLA, 1)
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [MIGAWARI]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main", paySoulCoreFromReserve: true }) === null, "身代之術をメインで使用できる")
    endTurn(s)
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: a.instanceId }])
    assert(!foe.isRested, "次のターンでは疲労が起きない")
    assert(s.players.p1.trashCards.includes(VANILLA), "破壊されたスピリットはトラッシュへ行く")
}

console.log("すべてのチェックに合格しました 🎉（part1373）")
