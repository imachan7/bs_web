// smoke パート1260（P13：未実行だった効果8件の確認。issue #815）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BODY = "BS05-006" // 城塞龍メガロン（赤・コスト5・バニラ・Lv1でBP5000）
const MIRANSA = "BS19-049" // 天使ミランサ（召喚時に相手のスピリット1体をBP-2000する道具）
const CAESAR = "BS01-063" // エメラルドシーザー（召喚時に相手のスピリット1体を疲労させる道具）
const FLAMEDANCE = "BS01-121" // フレイムダンス（BP4000以下のスピリット1体を破壊するフラッシュマジック）
const HAMMER = "BS03-144" // マジックハンマー（メインで相手のデッキを上から5枚破棄する道具）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("P13-05").name === "光の天使エンジュ・ライト" && getCard("P13-05").type === "spirit", "P13-05は光の天使エンジュ・ライト")
    assert(getCard("P13-06").name === "爆光巨人ライト・ダグラス" && getCard("P13-06").type === "spirit", "P13-06は爆光巨人ライト・ダグラス")
    assert(getCard("P13-07").name === "電脳天使レーナ" && getCard("P13-07").type === "spirit", "P13-07は電脳天使レーナ")
    assert(getCard("P13-21").name === "アルビノ・サイクロワインダー" && getCard("P13-21").type === "spirit", "P13-21はアルビノ・サイクロワインダー")
    assert(getCard("P13-22").name === "ハクビシャモン" && getCard("P13-22").type === "spirit", "P13-22はハクビシャモン")
    assert(getCard("P13-23").name === "ダーク・ライオライダーVツイン" && getCard("P13-23").type === "spirit", "P13-23はダーク・ライオライダーVツイン")
    assert(getCard("P13-25").name === "十二代目ゴドフリー" && getCard("P13-25").type === "spirit", "P13-25は十二代目ゴドフリー")
    assert(getCard("P13-26").name === "バトスピ部へようこそ!" && getCard("P13-26").type === "nexus", "P13-26はバトスピ部へようこそ!（ネクサス）")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(BODY).name === "城塞龍メガロン" && getCard(BODY).levels[0]?.bp === 5000, "BODYはLv1でBP5000のバニラ")
    assert(getCard(MIRANSA).name === "天使ミランサ" && getCard(CAESAR).name === "エメラルドシーザー", "道具のスピリット2種")
    assert(getCard(FLAMEDANCE).name === "フレイムダンス" && getCard(FLAMEDANCE).type === "magic", "FLAMEDANCEはマジック")
    assert(getCard(HAMMER).name === "マジックハンマー" && getCard(HAMMER).type === "magic", "HAMMERはマジック")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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

// フラッシュタイミングを両者パスで閉じる
function closeFlash(s: GameState): void {
    while (s.isFlashTiming && s.battle) {
        const err = act(s, s.priorityPlayer, { type: "pass" })
        if (err) throw new Error(`フラッシュを閉じるパスに失敗: ${err}`)
    }
}

console.log("=== 1. P13-05-e1【強化】自分のBP-効果を-1000する（成立） ===")
{
    const s = game("p13-05-pos")
    put(s, "p1", "P13-05", 1)
    const target = put(s, "p2", BODY, 1)
    s.players.p1.hand = [MIRANSA]
    const err = act(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "ミランサを召喚できる")
    assert(effectiveBp(s, "p2", target) === 2000, "エンジュの【強化】でBP-2000がBP-3000になり、BP5000がBP2000になる")
}

console.log("=== 2. P13-05-e1（不成立: エンジュがいない） ===")
{
    const s = game("p13-05-neg")
    const target = put(s, "p2", BODY, 1)
    s.players.p1.hand = [MIRANSA]
    const err = act(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "ミランサを召喚できる")
    assert(effectiveBp(s, "p2", target) === 3000, "【強化】がなければBP-2000のままで、BP5000がBP3000になる")
}

console.log("=== 3. P13-06-e3 Lv3【強化】デッキ破棄の枚数+1（成立） ===")
{
    const s = game("p13-06-pos")
    const douglas = put(s, "p1", "P13-06", 4)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: douglas.instanceId })
    assert(err === null, "ダグラスでアタックできる")
    assert(s.players.p2.deck.length === 36, "Lv3の【粉砕】3枚に【強化】の+1枚で、相手のデッキが40枚から36枚になる")
    takeLifeAndResolve(s, "p2")
}

console.log("=== 4. P13-06-e3（不成立: Lv2では【強化】が付かない） ===")
{
    const s = game("p13-06-neg")
    const douglas = put(s, "p1", "P13-06", 2)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: douglas.instanceId })
    assert(err === null, "ダグラスでアタックできる")
    assert(s.players.p2.deck.length === 38, "Lv2の【粉砕】は2枚だけで、相手のデッキが40枚から38枚になる")
    takeLifeAndResolve(s, "p2")
}

console.log("=== 5. P13-07-e1 相手によって破壊されたとき1枚ドロー（成立） ===")
{
    const s = game("p13-07-pos")
    const attacker = put(s, "p1", BODY, 1)
    const rena = put(s, "p1", "P13-07", 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    s.players.p2.hand = [FLAMEDANCE]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    act(s, "p1", { type: "pass" })
    const err = act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: rena.instanceId })
    assert(err === null, "相手がフラッシュでフレイムダンスを使える")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(!s.players.p1.field.spirits.includes(rena), "レーナは破壊されてフィールドにいない")
    assert(s.players.p1.trashCards.includes("P13-07"), "レーナはトラッシュにある")
    assert(s.players.p1.hand.length === 4, "相手によって破壊されたので1枚ドローして手札が3枚から4枚になる")
}

console.log("=== 6. P13-07-e1（不成立: 自分の効果で破壊された） ===")
{
    const s = game("p13-07-neg")
    const attacker = put(s, "p1", BODY, 1)
    const rena = put(s, "p1", "P13-07", 1)
    s.players.p1.hand = [FLAMEDANCE, VANILLA, VANILLA]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    act(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: rena.instanceId })
    assert(err === null, "自分がフラッシュでフレイムダンスを使える")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(!s.players.p1.field.spirits.includes(rena), "レーナは破壊されてフィールドにいない")
    assert(s.players.p1.hand.length === 2, "自分の効果で破壊されたのでドローせず、手札はマジックを使った分だけ減って2枚になる")
}

console.log("=== 7. P13-22-e1【強化】相手への疲労効果の体数+1（成立） ===")
{
    const s = game("p13-22-pos")
    put(s, "p1", "P13-22", 1)
    const oppA = put(s, "p2", VANILLA, 1)
    const oppB = put(s, "p2", BODY, 1)
    s.players.p1.hand = [CAESAR]
    const err = act(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "エメラルドシーザーを召喚できる")
    assert(oppA.isRested && oppB.isRested, "ハクビシャモンの【強化】で疲労させる体数が1体から2体になり、相手のスピリット2体とも疲労する")
}

console.log("=== 8. P13-22-e1（不成立: ハクビシャモンがいない） ===")
{
    const s = game("p13-22-neg")
    const oppA = put(s, "p2", VANILLA, 1)
    const oppB = put(s, "p2", BODY, 1)
    s.players.p1.hand = [CAESAR]
    const err = act(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "エメラルドシーザーを召喚できる")
    const restedCount = [oppA, oppB].filter((x) => x.isRested).length
    assert(restedCount === 1, "【強化】がなければ疲労するのは1体だけ")
}

console.log("=== 9. P13-23-e2 Lv2ブロック時、相手だけを破壊したとき回復する（成立） ===")
{
    const s = game("p13-23-pos")
    const vtwin = put(s, "p1", "P13-23", 2)
    const attacker = put(s, "p2", BODY, 1)
    act(s, "p1", { type: "endTurn" })
    act(s, "p2", { type: "nextPhase" })
    const err = act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(err === null, "相手がメガロンでアタックできる")
    const blockErr = declareBlock(s, "p1", vtwin.instanceId)
    assert(blockErr === null, "Vツインでブロックできる")
    closeFlash(s)
    assert(!s.players.p2.field.spirits.includes(attacker), "BPを比べ相手のスピリットだけが破壊される")
    assert(s.players.p1.field.spirits.includes(vtwin), "Vツインはフィールドに残る")
    assert(vtwin.isRested === false, "相手だけを破壊したのでVツインは回復する")
}

console.log("=== 10. P13-23-e2（不成立: Lv1では回復しない） ===")
{
    const s = game("p13-23-neg")
    const vtwin = put(s, "p1", "P13-23", 1)
    const attacker = put(s, "p2", BODY, 1)
    act(s, "p1", { type: "endTurn" })
    act(s, "p2", { type: "nextPhase" })
    const err = act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(err === null, "相手がメガロンでアタックできる")
    const blockErr = declareBlock(s, "p1", vtwin.instanceId)
    assert(blockErr === null, "Vツインでブロックできる")
    closeFlash(s)
    assert(!s.players.p2.field.spirits.includes(attacker), "BPを比べ相手のスピリットだけが破壊される")
    assert(s.players.p1.field.spirits.includes(vtwin), "Vツインはフィールドに残る")
    assert(vtwin.isRested === true, "Lv1では回復の効果が無いので、ブロックしたVツインは疲労したまま")
}

console.log("=== 11. P13-25-e2【強化】相手のデッキ破棄効果の枚数+1（成立） ===")
{
    const s = game("p13-25-pos")
    put(s, "p1", "P13-25", 1)
    s.players.p1.hand = [HAMMER]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, "マジックハンマーを使える")
    assert(s.players.p2.deck.length === 34, "ゴドフリーの【強化】で破棄が5枚から6枚になり、相手のデッキが40枚から34枚になる")
}

console.log("=== 12. P13-25-e2（不成立: ゴドフリーがいない） ===")
{
    const s = game("p13-25-neg")
    s.players.p1.hand = [HAMMER]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, "マジックハンマーを使える")
    assert(s.players.p2.deck.length === 35, "【強化】がなければ破棄は5枚のままで、相手のデッキが40枚から35枚になる")
}

console.log("=== 13. P13-26-e2 Lv2アタックステップ、アタックしている自分のスピリットすべてをBP+2000（成立） ===")
{
    const s = game("p13-26-pos")
    putNexus(s, "p1", "P13-26", 1)
    const attacker = put(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(err === null, "ロクケラトプスでアタックできる")
    assert(effectiveBp(s, "p1", attacker) === 3000, "Lv2のネクサスで、アタックしているスピリットはBP1000からBP+2000されてBP3000になる")
    takeLifeAndResolve(s, "p2")
}

console.log("=== 14. P13-26-e2（不成立: ネクサスがLv1） ===")
{
    const s = game("p13-26-neg")
    putNexus(s, "p1", "P13-26", 0)
    const attacker = put(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(err === null, "ロクケラトプスでアタックできる")
    assert(effectiveBp(s, "p1", attacker) === 1000, "Lv1ではBP+2000が付かず、アタックしているスピリットはBP1000のまま")
    takeLifeAndResolve(s, "p2")
}

console.log("すべてのチェックに合格しました 🎉（part1260）")
