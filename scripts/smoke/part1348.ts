// smoke パート1348（BSC19-u06：F30 BSC19-034-2 新轟天号 Lv2『このスピリットのアタック時』
// 「自分のライフが2以下のとき、このスピリットは相手のスピリットからブロックされない」。
// 専用欄は足さず constraint の一般 condition { ownLifeAtMost: 2 } で書き（issue #1057）、
// アタック中にライフが3→2で効き始める／2→3で止まることを確かめる）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"

const GOTEN = "BSC19-034" // 新轟天号（白・コスト5）
const ULTIMATE = "BSC17-001" // アルティメット・ブレイドラ（白・アルティメット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GOTEN).name === "新轟天号" && getCard(GOTEN).type === "spirit", "GOTENは新轟天号")
    assert(getCard(ULTIMATE).name === "アルティメット・ブレイドラ" && getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット・ブレイドラ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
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
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// Lv2（コア2個）の新轟天号でアタック宣言まで進める。ライフは呼び出し側で先に置く
function attackWithGoten(s: GameState): void {
    const goten = put(s, "p1", GOTEN, 2)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: goten.instanceId }) === null, "新轟天号のアタック宣言")
}

console.log("=== F30 ライフ3のままなら相手のスピリットはブロックできる（対照） ===")
{
    const s = game("f30-life3")
    const blocker = put(s, "p2", VANILLA)
    s.players.p1.life = 3
    attackWithGoten(s)
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ライフ3ではブロックできる")
}

console.log("=== F30 アタック中にライフが3→2になると効き始める ===")
{
    const s = game("f30-life3to2")
    const blocker = put(s, "p2", VANILLA)
    s.players.p1.life = 3
    attackWithGoten(s)
    s.players.p1.life = 2 // アタックの途中でライフが2以下になった
    assert(declareBlock(s, "p2", blocker.instanceId) !== null, "ライフ2以下になった時点からスピリットはブロックできない")
}

console.log("=== F30 アタック中にライフが2→3に戻ると止まる ===")
{
    const s = game("f30-life2to3")
    const blocker = put(s, "p2", VANILLA)
    s.players.p1.life = 2
    attackWithGoten(s)
    s.players.p1.life = 3 // アタックの途中でライフが3以上に戻った
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ライフ3以上に戻ればブロックできる")
}

console.log("=== F30 ライフ2でも相手のアルティメットはブロックできる（「スピリットから」） ===")
{
    const s = game("f30-ultimate-blocker")
    const blocker = put(s, "p2", ULTIMATE, 3)
    s.players.p1.life = 2
    attackWithGoten(s)
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "アルティメットはブロックできる")
}

console.log("=== BSC19-035-3 【合体時】Lv2 疲労状態でブロックできる（coverage 用） ===")
{
    const MECHAGODZILLA = "BSC19-035" // メカゴジラ［1993］（白・コスト5）
    const BRAVE = "BS19-074" // 砲獣アークィドリー（白ブレイヴ。合体条件コスト4以上）
    assert(getCard(MECHAGODZILLA).deckName === "メカゴジラ［1993］", "MECHAGODZILLAはメカゴジラ［1993］")
    assert(getCard(BRAVE).type === "brave", "BRAVEはブレイヴ")

    const setup = (seed: string, combine: boolean) => {
        const s = game(seed)
        const host = put(s, "p2", MECHAGODZILLA, 2) // Lv2
        if (combine) {
            // 合体は自分のメインステップで行い、その後相手のアタックステップへ移す
            s.turnPlayer = "p2"
            s.phase = "main"
            const brave = put(s, "p2", BRAVE, 1)
            act(s, "p2", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId })
            assert(s.players.p2.field.combinedBraves.length === 1, "合体できた")
        }
        s.turnPlayer = "p1"
        s.phase = "attack"
        host.isRested = true
        const attacker = put(s, "p1", VANILLA)
        assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "相手のアタック宣言")
        return { s, host }
    }
    const combined = setup("mechagodzilla-rested-block", true)
    assert(declareBlock(combined.s, "p2", combined.host.instanceId) === null, "合体中の Lv2 は疲労状態でブロックできる")
    const plain = setup("mechagodzilla-rested-block-nocombine", false)
    assert(declareBlock(plain.s, "p2", plain.host.instanceId) !== null, "合体していなければ疲労状態ではブロックできない")
}

console.log("=== BSC19-033-1 Lv2 ブロック時 BP5000以下の相手1体を疲労させる（coverage 用） ===")
{
    const JAGUAR = "BSC19-033" // ジェット・ジャガー［1973］（白・コスト4）
    assert(getCard(JAGUAR).deckName === "ジェット・ジャガー［1973］", "JAGUARはジェット・ジャガー［1973］")
    const s = game("jet-jaguar-block-exhaust")
    const attacker = put(s, "p1", "BSC19-029", 2) // スターファルコン Lv2 BP6000（BP5000超で候補外）
    const bystander = put(s, "p1", VANILLA)
    const jaguar = put(s, "p2", JAGUAR, 2) // Lv2
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "相手のアタック宣言")
    assert(declareBlock(s, "p2", jaguar.instanceId) === null, "ジェット・ジャガーでブロック")
    assert(attacker.isRested && bystander.isRested, "ブロック時に相手のスピリット1体が疲労した（アタッカーは宣言で疲労済み）")
}

console.log("すべてのチェックに合格しました 🎉（part1348）")
