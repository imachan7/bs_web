// smoke パート1415（BS33 u03：F5 真・激突の保持判定／F6 setBurstFromHand from:trash+pick／F7 symbolFix minBp／073-1 ソウルコア）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolColors } from "../../shared/rules"
import { attachBrave } from "../../server/src/logic/brave"

const CRAWLER = "BS33-003" // 軍師クローダードラゴン（赤・コスト3）
const CONDOR = "BS33-006" // センゴクコンドル（赤・コスト5・Sバースト）
const DRAW_MAGIC = "BS33-072" // 一発必中ドロー（赤・マジック・コスト2）
const FLAME_MAGIC = "BS33-073" // 激龍フレイム（赤・マジック・コスト6）
const HONMARU = "BS33-061" // 大龍城・本丸（赤・ネクサス・Lv2ドローステップ+1）
const CP03 = "BS33-CP03" // 双光気弾（赤・マジック・Sバースト）
const MAGNA = "BS33-XX01" // 六絶神 剛力のドラグ・マグナ（赤・コスト5）
const HIEN = "BS31-003" // ヒエンドラゴン（赤・コスト3・Lv2-3【真・激突】）
const JINRAI = "SD29-004" // ジンライドラゴン（赤・ソウルコアありで【真・激突】）
const GEKIRYUJO = "SD29-011" // 激龍城（赤・ネクサス・Lv2で武竜赤スピリットに【真・激突】付与）
const SHIN_BRAVE = "BS31-074" // 鎧飛竜オーソデルガー（赤・ブレイヴ・合体時【真・激突】）
const TESTAROSSA = "SD26-005" // テスタロッサ・ドラゴン（赤・スピリット・バースト持ち）
const WHITE_BRAVE = "BS10-071" // フェンリルキャノンType-B（白・ブレイヴ・白シンボル・+3000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CRAWLER).name === "軍師クローダードラゴン" && getCard(CRAWLER).type === "spirit", "CRAWLER確認")
    assert(getCard(CONDOR).name === "センゴクコンドル" && getCard(CONDOR).type === "spirit", "CONDOR確認")
    assert(getCard(DRAW_MAGIC).name === "一発必中ドロー" && getCard(DRAW_MAGIC).type === "magic", "DRAW_MAGIC確認")
    assert(getCard(FLAME_MAGIC).name === "激龍フレイム" && getCard(FLAME_MAGIC).type === "magic", "FLAME_MAGIC確認")
    assert(getCard(HONMARU).name === "大龍城・本丸" && getCard(HONMARU).type === "nexus", "HONMARU確認")
    assert(getCard(CP03).name === "双光気弾" && getCard(CP03).type === "magic", "CP03確認")
    assert(getCard(MAGNA).name === "六絶神 剛力のドラグ・マグナ" && getCard(MAGNA).type === "spirit", "MAGNA確認")
    assert(getCard(HIEN).name === "ヒエンドラゴン" && getCard(HIEN).type === "spirit", "HIEN確認")
    assert(getCard(JINRAI).name === "ジンライドラゴン" && getCard(JINRAI).type === "spirit", "JINRAI確認")
    assert(getCard(GEKIRYUJO).name === "激龍城" && getCard(GEKIRYUJO).type === "nexus", "GEKIRYUJO確認")
    assert(getCard(SHIN_BRAVE).name === "鎧飛竜オーソデルガー" && getCard(SHIN_BRAVE).type === "brave", "SHIN_BRAVE確認")
    assert(getCard(TESTAROSSA).name === "テスタロッサ・ドラゴン" && getCard(TESTAROSSA).type === "spirit", "TESTAROSSA確認")
    assert(getCard(WHITE_BRAVE).name === "フェンリルキャノンType-B" && getCard(WHITE_BRAVE).type === "brave", "WHITE_BRAVE確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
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

console.log("=== 1. F5: BS33-003 静的な【真・激突】Lv2でアタック→1枚ドロー／Lv1ではドローしない ===")
{
    const s = game("f5-static-ok")
    put(s, "p1", CRAWLER, 1)
    const hien = put(s, "p1", HIEN, 2) // Lv2で【真・激突】を持つ
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "attack", instanceId: hien.instanceId })
    assert(s.players.p1.hand.length === handBefore + 1, "Lv2ヒエンドラゴンのアタックで1枚ドローする")
}
{
    const s = game("f5-static-ng")
    put(s, "p1", CRAWLER, 1)
    const hien = put(s, "p1", HIEN, 1) // Lv1では【真・激突】を持たない
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "attack", instanceId: hien.instanceId })
    assert(s.players.p1.hand.length === handBefore, "Lv1ヒエンドラゴンのアタックではドローしない")
}

console.log("=== 2. F5: BS33-003 付与された【真・激突】（ソウルコアあり・ネクサス付与）でドロー／条件外でドローしない ===")
{
    const s = game("f5-grant-soulcore-ok")
    put(s, "p1", CRAWLER, 1)
    const jinrai = put(s, "p1", JINRAI, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: jinrai.instanceId }
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "attack", instanceId: jinrai.instanceId })
    assert(s.players.p1.hand.length === handBefore + 1, "ソウルコアありジンライドラゴンのアタックで1枚ドローする")
}
{
    const s = game("f5-grant-soulcore-ng")
    put(s, "p1", CRAWLER, 1)
    const jinrai = put(s, "p1", JINRAI, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "attack", instanceId: jinrai.instanceId })
    assert(s.players.p1.hand.length === handBefore, "ソウルコアなしジンライドラゴンのアタックではドローしない")
}
{
    const s = game("f5-grant-nexus-ok")
    const crawler = put(s, "p1", CRAWLER, 1) // 武竜・赤
    putNexus(s, "p1", GEKIRYUJO, 2) // Lv2で武竜の赤スピリットに【真・激突】付与
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "attack", instanceId: crawler.instanceId })
    assert(s.players.p1.hand.length === handBefore + 1, "激龍城Lv2で【真・激突】を付与された武竜のアタックで1枚ドローする")
}

console.log("=== 3. F5: BS33-072 一発必中ドローで【真・激突】スピリットを拾う／ブレイヴは拾わない ===")
{
    const s = game("f5-draw-ok")
    s.phase = "main"
    s.players.p1.hand = [DRAW_MAGIC]
    s.players.p1.deck = [VANILLA, VANILLA, HIEN, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand.includes(HIEN), "【真・激突】を持つスピリットカード（ヒエンドラゴン）を手札に加える")
    assert(s.players.p1.deck.length === 4, "残った4枚をデッキの下に戻す")
}
{
    const s = game("f5-draw-ng-brave")
    s.phase = "main"
    s.players.p1.hand = [DRAW_MAGIC]
    s.players.p1.deck = [VANILLA, VANILLA, SHIN_BRAVE, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand.length === 0, "【真・激突】を持つブレイヴカードはスピリットカードではないので手札に加えない")
    assert(s.players.p1.deck.length === 5, "5枚すべてをデッキの下に戻す")
}

console.log("=== 4. F6: BS33-006 センゴクコンドルLv2 トラッシュからバーストをセット／対象外はセット不可 ===")
{
    const s = game("f6-trash-ok")
    const condor = put(s, "p1", CONDOR, 3) // Lv2
    s.players.p1.trashCards = [TESTAROSSA]
    s.players.p1.burstSetThisTurn = true // そのターンすでにセット済みでもセットできる（Q5503）
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: condor.instanceId })
    assert(s.players.p1.burst === TESTAROSSA, "トラッシュのバースト持ちスピリットをセットできる（ターン1回制限を受けない）")
    assert(s.players.p1.trashCards.length === 0, "セットしたカードはトラッシュから除かれる")
}
{
    const s = game("f6-trash-ng")
    const condor = put(s, "p1", CONDOR, 3) // Lv2
    s.players.p1.trashCards = [CONDOR, CP03] // 同名とマジックは選べない
    s.players.p1.hand = [TESTAROSSA] // 手札は対象外
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: condor.instanceId })
    assert(s.players.p1.burst === null, "同名・マジック・手札のカードはセットできない")
    assert(s.players.p1.trashCards.length === 2, "トラッシュは変わらない")
}

console.log("=== 5. F7: BS33-XX01 symbolFix minBp（BP30000以上で赤3つ・ブレイヴ合体時も赤3つ／未満・メインは不発） ===")
{
    const s = game("f7-minbp-ok")
    const magna = put(s, "p1", MAGNA, 5) // Lv3 BP15000
    const ally = put(s, "p1", VANILLA, 1) // BP1000（30000未満）
    // 白シンボル付きブレイヴ（+3000）を合体させる（Q5605）
    const brave = createInstance(WHITE_BRAVE, s.turn, 0)
    attachBrave(s, "p1", magna, brave)
    refreshLevelAsOverrides(s)

    // メインステップでは BP30000未満かつステップ外なので赤1+白1
    assert(instanceSymbolColors(magna).length === 2, "メインステップでは元の赤1+白1")

    // アタックステップに入りドラグ・マグナ自身がアタック → XX01-1(+10000)とXX01-2(+10000)でBP38000
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: magna.instanceId })
    assert(effectiveBp(s, "p1", magna) >= 30000, "アタック後にBP30000以上になる")
    const syms = instanceSymbolColors(magna)
    assert(
        syms.length === 3 && syms.every((c) => c === "red"),
        `BP30000以上の合体スピリットは白ブレイヴを含めず赤シンボル3つに固定される（実際: ${syms.join(",")}）`,
    )
    const allySyms = instanceSymbolColors(ally)
    assert(
        allySyms.length === 1 && allySyms[0] === "red",
        `BP30000未満の味方スピリットは元の赤1つのまま（実際: ${allySyms.join(",")}）`,
    )

    // メインステップへ戻ると固定は外れる
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(instanceSymbolColors(magna).length === 2, "メインステップではBP30000以上でもシンボル固定されない")
}

console.log("=== 6. BS33-073 激龍フレイム（ソウルコアありでブロック時ライフ減／なしでは減らない） ===")
{
    const s = game("073-soulcore-ok")
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: attacker.instanceId }
    const smallOpp = put(s, "p2", VANILLA, 1) // BP1000（破壊対象）
    const blocker = put(s, "p2", MAGNA, 1) // BP10000（ブロック役）
    s.players.p1.hand = [FLAME_MAGIC]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const lifeBefore = s.players.p2.life
    handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === smallOpp.instanceId), "BP6000以下の相手スピリットを破壊")
    assert(s.players.p2.life === lifeBefore - 1, "ソウルコアありのアタッカーがブロックされ相手ライフが1減る")
}
{
    const s = game("073-soulcore-ng")
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    put(s, "p2", VANILLA, 1)
    const blocker = put(s, "p2", MAGNA, 1)
    s.players.p1.hand = [FLAME_MAGIC]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const lifeBefore = s.players.p2.life
    handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(s.players.p2.life === lifeBefore, "ソウルコアなしのアタッカーがブロックされても相手ライフは減らない")
}

console.log("=== 7. BS33-061 大龍城・本丸（Lv2ドローステップ+1） ===")
{
    const s = game("061-draw-bonus")
    s.turn = 2
    putNexus(s, "p1", HONMARU, 2)
    s.players.p1.hand = []
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    runTurnStart(s)
    assert(s.players.p1.hand.length === 2, `Lv2の大龍城・本丸でドローステップのドローが2枚になる（実際: ${s.players.p1.hand.length}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1415）")
