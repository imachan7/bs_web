// smoke パート1504（BSC20_24 u24：F3 simultaneous の相手側＋自分側return／F32 return{to:"hand"} の excludeTarget／F33 cantAttack の赤アルティメット許容）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const HER_BRINDI = "BSC22-090" // ヘル・ブリンディ（白・コスト4）
const DIS = "BSC22-093" // 甲精ディース（白・コスト5）
const BEAR_GERMIR = "BSC22-095" // 鎧装獣ベア・ゲルミル（白・コスト8）
const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const WHITE_VANILLA = "BS01-076" // レイ・ブレット（白・コスト2・バニラ）
const RED_ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HER_BRINDI).name === "ヘル・ブリンディ" && getCard(HER_BRINDI).colors.includes("white"), "BSC22-090 はヘル・ブリンディ")
    assert(getCard(DIS).name === "甲精ディース" && getCard(DIS).colors.includes("white"), "BSC22-093 は甲精ディース")
    assert(getCard(BEAR_GERMIR).name === "鎧装獣ベア・ゲルミル" && getCard(BEAR_GERMIR).colors.includes("white"), "BSC22-095 は鎧装獣ベア・ゲルミル")
    assert(getCard(RED_VANILLA).name === "ロクケラトプス" && getCard(RED_VANILLA).colors.includes("red"), "BS01-002 は赤スピリット")
    assert(getCard(WHITE_VANILLA).name === "レイ・ブレット" && getCard(WHITE_VANILLA).colors.includes("white"), "BS01-076 は白スピリット")
    assert(getCard(RED_ULT).name === "アルティメット・ドラグサウルス" && getCard(RED_ULT).type === "ultimate" && getCard(RED_ULT).colors.includes("red"), "BS24-058 は赤アルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => WHITE_VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED_VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F3 動く：BSC22-090 をソウルコア支払いで召喚し、相手1体と自分1体（自身可）を対話で同時指定して手札へ ===")
{
    const s = game("u24-f3-soul", true)
    s.phase = "main"
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [HER_BRINDI]
    const ownAlly = putSpirit(s, "p1", WHITE_VANILLA, 1)
    const oppA = putSpirit(s, "p2", RED_VANILLA, 1)
    const oppB = putSpirit(s, "p2", WHITE_VANILLA, 1)

    // ソウルコアを使って召喚
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1, paySoulCoreFromReserve: true }) === null, "ヘル・ブリンディをソウルコア支払いで召喚できる")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "1つ目：相手スピリットの選択待ちになる")
    assert(s.pendingChoice!.candidates.includes(oppA.instanceId) && s.pendingChoice!.candidates.includes(oppB.instanceId), "相手スピリット2体が候補に入る")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId }) === null, "相手1体目を選べる")

    // まだ戻らず、続けて自分のスピリットを選ぶ選択待ちになる
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppA.instanceId), "自分対象を選ぶ前はまだ相手スピリットが場にいる（同時指定）")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "2つ目：自分スピリットの選択待ちになる")
    const selfInst = s.players.p1.field.spirits.find((x) => x.cardId === HER_BRINDI)!
    assert(s.pendingChoice!.candidates.includes(selfInst.instanceId) && s.pendingChoice!.candidates.includes(ownAlly.instanceId), "自分自身と味方の両方が候補に入る")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: selfInst.instanceId }) === null, "自分自身を選んで再開できる")

    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppA.instanceId), "選んだ相手スピリットが手札に戻った")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppB.instanceId), "選ばなかった相手スピリットは場に残る")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === selfInst.instanceId), "選んだ自分スピリット（自身）が手札に戻った")
    assert(s.players.p1.hand.includes(HER_BRINDI), "ヘル・ブリンディが自分の手札に戻っている")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === ownAlly.instanceId), "選ばなかった味方は場に残る")
}

console.log("=== 2. F3 動かない：BSC22-090 をソウルコア未使用で召喚すると相手1体のみ、アルティメットは対象外 ===")
{
    const s = game("u24-f3-nosoul", false)
    s.phase = "main"
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [HER_BRINDI]
    const ownAlly = putSpirit(s, "p1", WHITE_VANILLA, 1)
    const oppUlt = putUltimate(s, "p2", RED_ULT, 1)

    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1, paySoulCoreFromReserve: false }) === null, "ソウルコア未使用で召喚できる")
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "相手アルティメットは手札に戻らない")
    assert(s.players.p1.field.spirits.length === 2 && s.players.p1.field.spirits.some((x) => x.instanceId === ownAlly.instanceId), "ソウルコア未使用なので自分のスピリットは戻らない")
}

console.log("=== 3. F32 動く：BSC22-093 ブロック宣言時、ブロッカー以外1体を対話で選んで手札へ戻し自身にコア2個 ===")
{
    const s = game("u24-f32-ok", true)
    s.phase = "attack"
    const dis = putSpirit(s, "p1", DIS, 1)
    const blocker = putSpirit(s, "p2", RED_VANILLA, 1)
    const otherA = putSpirit(s, "p2", WHITE_VANILLA, 1)
    const otherB = putSpirit(s, "p2", RED_VANILLA, 2)

    assert(act(s, "p1", { type: "attack", instanceId: dis.instanceId }) === null, "甲精ディースでアタックできる")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "相手がブロック宣言できる")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "ブロッカー以外の対象選択待ちになる")
    assert(!s.pendingChoice!.candidates.includes(blocker.instanceId), "ブロッカー自身は候補から除外される")
    assert(s.pendingChoice!.candidates.includes(otherA.instanceId) && s.pendingChoice!.candidates.includes(otherB.instanceId), "ブロッカー以外の2体が候補に入る")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: otherA.instanceId }) === null, "対象を選んで再開できる")

    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === otherA.instanceId), "選んだ相手スピリットが手札に戻った")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === blocker.instanceId), "ブロッカーは場に残る")
    assert(dis.cores === 3, "戻したのでボイドからコア2個が甲精ディースに置かれた（1+2=3）")
}

console.log("=== 4. F32 動かない：BSC22-093 ブロッカーしかいないときは戻せずコアも増えない ===")
{
    const s = game("u24-f32-none", false)
    s.phase = "attack"
    const dis = putSpirit(s, "p1", DIS, 1)
    const blocker = putSpirit(s, "p2", RED_VANILLA, 1)

    assert(act(s, "p1", { type: "attack", instanceId: dis.instanceId }) === null, "甲精ディースでアタックできる")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "相手がブロック宣言できる")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === blocker.instanceId), "ブロッカーは手札に戻らない")
    assert(dis.cores === 1, "戻せなかったのでコアは増えない")
}

console.log("=== 5. F33 動く／動かない：BSC22-095 は赤アルティメットだけでもアタック可、赤がいなければアタック不可 ===")
{
    // 動かない：相手の場に白スピリットのみ
    const sNo = game("u24-f33-no", false)
    sNo.phase = "attack"
    const bearNo = putSpirit(sNo, "p1", BEAR_GERMIR, 1)
    putSpirit(sNo, "p2", WHITE_VANILLA, 1)
    assert(act(sNo, "p1", { type: "attack", instanceId: bearNo.instanceId }) !== null, "相手に赤のスピリット/アルティメットがいなければアタックできない")

    // 動く：相手の場に赤アルティメットのみ
    const sUlt = game("u24-f33-ult", false)
    sUlt.phase = "attack"
    const bearUlt = putSpirit(sUlt, "p1", BEAR_GERMIR, 1)
    putUltimate(sUlt, "p2", RED_ULT, 1)
    assert(act(sUlt, "p1", { type: "attack", instanceId: bearUlt.instanceId }) === null, "相手に赤アルティメットがいればアタックできる")
}

console.log("すべてのチェックに合格しました 🎉（part1504）")
