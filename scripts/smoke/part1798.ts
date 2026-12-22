// smoke パート1798（BS39 u08：BS39-023・035・037・038・040、足りない部品 N3・N6・F17）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { resolveAction } from "../../server/src/logic/EffectModules"

const CROWN = "BS39-023" // 辛騎士クラウン・クレイン（緑・スピリット・コスト5・Lv1:1/Lv2:3）
const HAMTAN = "BS39-035" // ハムタン（黄・スピリット・コスト3・漂精・Lv1:1）
const CHINCHILLA = "BS39-037" // 壬の道化チンチラー（黄・スピリット・コスト5・漂精）
const DOLCE = "BS39-038" // 美食の妖精ドルチェ（黄・スピリット・コスト5・楽族・Lv2:2）
const PITAYA = "BS39-040" // 火龍果ピタージャ（黄・スピリット・コスト10・軽減Y4・漂精・Lv2:2）

const SOKU = "BS38-X03" // 乙の白騎士アルパイン・ビット（緑・スピリット・コスト4・軽減G3・【神速】）
const SOUL_SOKU = "BS38-RV010" // 星騎士ハーキュリーΩ（緑・スピリット・コスト7・軽減G3・【ソウル神速】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const VANILLA5 = "BS01-016" // スケルトン・ジョウ（赤・スピリット・コスト5）
const YELLOW_MAGIC = "BS02-109" // エンジェルボイス（黄・マジック・コスト5）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CROWN).name === "辛騎士クラウン・クレイン" && getCard(CROWN).cost === 5, "BS39-023確認")
    assert(getCard(HAMTAN).name === "ハムタン" && getCard(HAMTAN).family.includes("漂精"), "BS39-035確認")
    assert(getCard(CHINCHILLA).name === "壬の道化チンチラー" && getCard(CHINCHILLA).cost === 5, "BS39-037確認")
    assert(getCard(DOLCE).name === "美食の妖精ドルチェ" && getCard(DOLCE).cost === 5, "BS39-038確認")
    assert(getCard(PITAYA).name === "火龍果ピタージャ" && getCard(PITAYA).cost === 10, "BS39-040確認")
    assert(getCard(SOKU).cost === 4 && getCard(SOUL_SOKU).cost === 7, "神速・ソウル神速カード確認")
    assert(getCard(VANILLA).cost === 1 && getCard(VANILLA5).cost === 5, "バニラ確認")
    assert(getCard(YELLOW_MAGIC).type === "magic" && getCard(YELLOW_MAGIC).colors.includes("yellow"), "黄マジック確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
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

function startAttackFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が通る（${err ?? ""}）`)
}

console.log("=== 1. N3 (field): BS39-023-e1 動く場面（アタックステップに【神速】召喚で相手疲労＋コスト軽減） ===")
{
    const s = game("n3-crown-soku", false)
    const crown = putSpirit(s, "p1", CROWN, 3) // 緑シンボル1、Lv2
    const oppSp = putSpirit(s, "p2", VANILLA5, 1) // コスト5
    s.players.p1.hand = [SOKU] // コスト4・緑軽減3
    s.players.p1.reserve = 1 // コスト4 - 5(疲労) = 0 + 乗せるコア1 = 1で召喚可能
    s.players.p1.soulCore = { zone: "removed" }

    // 相手のアタックステップのフラッシュで p1 が【神速】召喚
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    startAttackFlash(s, "p2", oppAtk.instanceId)
    assert(s.isFlashTiming && s.priorityPlayer === "p1", "防御側 p1 にフラッシュ優先権がある")

    const err = handleAction(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    assert(err === null, `クラウン・クレイン軽減でリザーブ1でも【神速】召喚できる（${err ?? ""}）`)
    assert(oppSp.isRested === true, "相手のコスト5スピリットが疲労している")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOKU), "【神速】スピリットが召喚された")
    assert(s.players.p1.reserve === 0, "コスト0＋乗せるコア1だけリザーブから消費")
    assert(crown.cores === 3, "場のコアは使われていない")
}

console.log("=== 2. N3 (field): BS39-023-e1 動く場面（対話あり・疲労対象を選んでから軽減召喚） ===")
{
    const s = game("n3-crown-interactive", true)
    putSpirit(s, "p1", CROWN, 1) // 緑シンボル1
    const opp1 = putSpirit(s, "p2", VANILLA, 1) // コスト1
    const opp5 = putSpirit(s, "p2", VANILLA5, 1) // コスト5
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SOKU] // コスト4
    s.players.p1.reserve = 1 // opp5(コスト5)を疲労させればコスト0＋コア1で払える

    startAttackFlash(s, "p2", oppAtk.instanceId)
    const err = handleAction(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    assert(err === null, `対話モードで召喚開始できる（${err ?? ""}）`)
    assert(s.pendingChoice?.kind === "target", "疲労させる相手スピリットの対象選択が出る")
    assert(s.pendingChoice?.candidates?.includes(opp5.instanceId) === true, "コスト5スピリットが候補にある")

    const errPick = handleAction(s, "p1", { type: "resolveChoice", instanceId: opp5.instanceId })
    assert(errPick === null, `対象選択が通る（${errPick ?? ""}）`)
    assert(s.pendingChoice === null, "選択完了")
    assert(opp5.isRested === true && opp1.isRested === false, "選んだ opp5 だけ疲労している")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOKU), "軽減後のコストで召喚完了")
}

console.log("=== 3. N3 (field): BS39-023-e1 動く場面（【ソウル神速】でも発動し、ソウルコアはトラッシュへ・Q6239/Q6240） ===")
{
    const s = game("n3-crown-soulsoku", false)
    putSpirit(s, "p1", CROWN, 1)
    const opp5 = putSpirit(s, "p2", VANILLA5, 1) // コスト5
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SOUL_SOKU] // コスト7・緑軽減3・【ソウル神速】
    s.players.p1.reserve = 2 // リザーブにソウルコア含む2個（支払いにソウルコア1＋乗せるコア1）
    s.players.p1.soulCore = { zone: "reserve" }

    startAttackFlash(s, "p2", oppAtk.instanceId)
    const err = handleAction(s, "p1", { type: "summon", mode: { kind: "soulSoku" }, handIndex: 0, level: 1 })
    assert(err === null, `【ソウル神速】でも召喚できる（${err ?? ""}）`)
    assert(opp5.isRested === true, "効果名に「神速」が入る【ソウル神速】でも相手が疲労する（Q6239）")
    assert((s.players.p1.soulCore.zone as string) === "trash", "【ソウル神速】のソウルコアはトラッシュに置かれる（Q6240）")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOUL_SOKU), "星騎士ハーキュリーΩが召喚された")
}

console.log("=== 4. N3 (field): BS39-023-e1 動かない場面（メインステップ／非神速／相手が全員疲労済み） ===")
{
    // (a) メインステップではクラウン・クレインの軽減は使えない
    const s1 = game("n3-crown-main", false)
    putSpirit(s1, "p1", CROWN, 1)
    const opp5 = putSpirit(s1, "p2", VANILLA5, 1)
    s1.players.p1.hand = [SOKU] // コスト4・緑軽減1 → 実質3＋コア1＝4必要
    s1.players.p1.reserve = 2 // 軽減が無ければ足りない
    s1.phase = "main"
    const errMain = handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(errMain !== null, "メインステップではクラウン・クレインの軽減が効かず召喚不可")
    assert(opp5.isRested === false, "相手スピリットも疲労していない")

    // (b) 相手スピリットが全員疲労済みのときは疲労させられず軽減 0
    const s2 = game("n3-crown-all-rested", false)
    putSpirit(s2, "p1", CROWN, 1)
    const opp5b = putSpirit(s2, "p2", VANILLA5, 1)
    opp5b.isRested = true
    const oppAtk = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [SOKU] // コスト4 - 緑1 = 3、コア1 → 4必要
    s2.players.p1.reserve = 2 // 疲労可能0体なので軽減0、召喚不可
    startAttackFlash(s2, "p2", oppAtk.instanceId)
    const errRested = handleAction(s2, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    assert(errRested !== null, "回復状態の相手スピリットがいないため軽減0で召喚不可")
}

console.log("=== 5. BS39-023-e2: クラウン・クレインのアタック時（Lv2でボイドからリザーブにコア2個） ===")
{
    const s = game("crown-e2", false)
    const crown = putSpirit(s, "p1", CROWN, 3) // Lv2
    const resBefore = s.players.p1.reserve
    startAttackFlash(s, "p1", crown.instanceId)
    assert(s.players.p1.reserve === resBefore + 2, "Lv2アタック時でリザーブが+2された")
}

console.log("=== 6. N3 (self): BS39-040-e1 動く場面（漂精5体破壊でコスト10→0・Q6258、および対話あり2体破壊） ===")
{
    // (a) 漂精5体破壊でコスト0召喚（非対話）
    const s = game("n3-pitaya-5", false)
    for (let i = 0; i < 5; i++) putSpirit(s, "p1", HAMTAN, 1) // 漂精5体
    s.players.p1.hand = [PITAYA] // コスト10
    s.players.p1.reserve = 1 // コスト0＋乗せるコア1
    s.phase = "main"

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `漂精5体破壊でリザーブ1からコスト10のピタージャを召喚できる（${err ?? ""}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PITAYA), "ピタージャが召喚された")
    assert(s.players.p1.trashCards.filter((id) => id === HAMTAN).length === 5, "漂精5体が破壊されてトラッシュにある")

    // (b) 対話ありで漂精2体だけ選んで破壊（コスト10 - 軽減3(残り漂精1+残る軽減) ではなく、破壊後の盤面軽減も含めて計算）
    const s2 = game("n3-pitaya-interactive", true)
    const h1 = putSpirit(s2, "p1", HAMTAN, 1)
    const h2 = putSpirit(s2, "p1", HAMTAN, 1)
    const h3 = putSpirit(s2, "p1", HAMTAN, 1)
    s2.players.p1.hand = [PITAYA] // コスト10・軽減Y4
    s2.players.p1.reserve = 6 // 2体破壊(-4)＋残りh3の黄シンボル(-1)＝実質コスト5＋コア1＝6
    s2.phase = "main"

    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(err2 === null, `対話モードで召喚開始できる（${err2 ?? ""}）`)
    assert(s2.pendingChoice?.kind === "target", "破壊する漂精の対象選択が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: h1.instanceId }) === null, "1体目選択")
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: h2.instanceId }) === null, "2体目選択")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "3体目は選ばず確定")
    assert(s2.pendingChoice === null, "召喚完了")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === PITAYA), "ピタージャが召喚された")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === h3.instanceId), "選ばなかった漂精は場に残っている")
    assert(s2.players.p1.trashCards.filter((id) => id === HAMTAN).length === 2, "選んだ2体だけ破壊された")
}

console.log("=== 7. N3 (self): BS39-040-e1 動かない場面（漂精でないスピリットは破壊できない） ===")
{
    const s = game("n3-pitaya-non-hyosei", false)
    for (let i = 0; i < 5; i++) putSpirit(s, "p1", VANILLA, 1) // 漂精ではない
    s.players.p1.hand = [PITAYA] // コスト10
    s.players.p1.reserve = 5 // コスト10払えず、漂精も0体
    s.phase = "main"

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err !== null, "漂精がいないため軽減されず召喚できない")
    assert(s.players.p1.field.spirits.length === 5, "漂精でないスピリットは破壊されていない")
}

console.log("=== 8. N6: BS39-037-e1 動く場面（相手スピリットをデッキ下→相手トラッシュから相手フィールドに無料召喚・相手がコア移動） ===")
{
    // (a) 非対話
    const s = game("n6-chinchilla-auto", false)
    const oppField = putSpirit(s, "p2", VANILLA, 2)
    s.players.p2.trashCards = [VANILLA5]
    s.players.p2.reserve = 3
    s.players.p1.hand = [CHINCHILLA]
    s.phase = "main"

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `チンチラー召喚が通る（${err ?? ""}）`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppField.instanceId), "相手の場のスピリットがデッキ下に戻った")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "デッキの一番下に戻っている")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA5), "相手トラッシュのスピリットが相手フィールドに召喚された（Q6255）")
    assert(s.players.p2.trashCards.length === 0, "相手トラッシュから移動している")

    // (b) 対話あり（p1がデッキ下対象と相手トラッシュのカードを選び、p2が置くコアを選ぶ）
    const s2 = game("n6-chinchilla-interactive", true)
    const oppA = putSpirit(s2, "p2", VANILLA, 2)
    s2.players.p2.trashCards = [VANILLA5, HAMTAN]
    s2.players.p2.reserve = 4
    s2.players.p1.hand = [CHINCHILLA]
    s2.phase = "main"

    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "対話モードでチンチラー召喚")
    // 任意効果の発揮確認（pay cost の対象選択または任意確認）
    if (s2.pendingChoice?.kind === "option") {
        assert(s2.pendingChoice.pid === "p1", "発動確認は p1")
        handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice.options![0]! })
    }
    if (s2.pendingChoice?.kind === "target") {
        assert(s2.pendingChoice.pid === "p1", "デッキ下に戻す対象選択は p1")
        handleAction(s2, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
    }
    assert(s2.pendingChoice?.kind === "card" && s2.pendingChoice.pid === "p1", "相手トラッシュから召喚するカード選択は p1")
    handleAction(s2, "p1", { type: "resolveChoice", cardIndex: 0 }) // VANILLA5 を選択
    assert(s2.pendingChoice?.pid === "p2", "召喚時に置くコアの移動は相手（p2）が選ぶ（Q26940）")
    if (s2.pendingChoice?.kind === "option") {
        handleAction(s2, "p2", { type: "resolveChoice", option: s2.pendingChoice.options![0]! })
    }
    assert(s2.pendingChoice === null, "すべて完了")
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA5), "p1が選んだ VANILLA5 が p2 の場に召喚された")
}

console.log("=== 9. N6: BS39-037-e1 動かない場面（相手フィールドにスピリットがいないとコストを払えず召喚されない） ===")
{
    const s = game("n6-chinchilla-no-opp", false)
    s.players.p2.trashCards = [VANILLA5]
    s.players.p1.hand = [CHINCHILLA]
    s.phase = "main"

    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "チンチラー召喚自体は通る")
    assert(s.players.p2.field.spirits.length === 0, "デッキ下に戻す相手スピリットがいないので召喚は起きない")
    assert(s.players.p2.trashCards.includes(VANILLA5), "相手トラッシュのカードは動いていない")
}

console.log("=== 10. F17: BS39-037-e2 動く場面（相手による破壊時／消滅時に黄のスピリットカード破棄で手札に戻る） ===")
{
    // (a) 相手による破壊時
    const s1 = game("f17-destroy", false)
    const chin1 = putSpirit(s1, "p1", CHINCHILLA, 1)
    s1.players.p1.hand = [HAMTAN] // 黄のスピリットカード
    destroySpirit(s1, "p1", chin1.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s1.players.p1.hand.includes(CHINCHILLA), "相手による破壊時、黄のスピリット破棄で手札に戻る")
    assert(s1.players.p1.trashCards.includes(HAMTAN), "コストにした黄のスピリットがトラッシュにある")

    // (b) 相手による消滅時
    const s2 = game("f17-vanish", false)
    putSpirit(s2, "p1", CHINCHILLA, 1)
    s2.players.p1.hand = [HAMTAN] // 黄のスピリットカード
    resolveAction(s2, "p2", null, { type: "removeCores", from: ["spirit"], side: "opponent", targets: 1, count: 1 }, undefined, ["purple"], "magic")
    assert(s2.players.p1.hand.includes(CHINCHILLA), "相手による消滅時でも黄のスピリット破棄で手札に戻る")
    assert(s2.players.p1.trashCards.includes(HAMTAN), "コストにした黄のスピリットがトラッシュにある")
}

console.log("=== 11. F17: BS39-037-e2 動かない場面（赤のスピリット・黄のマジック・自分による破壊） ===")
{
    // (a) 赤のスピリットしか手札にない → 発動しない
    const s1 = game("f17-wrong-color", false)
    const chin1 = putSpirit(s1, "p1", CHINCHILLA, 1)
    s1.players.p1.hand = [VANILLA] // 赤スピリット
    destroySpirit(s1, "p1", chin1.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s1.players.p1.hand.includes(CHINCHILLA) && s1.players.p1.trashCards.includes(CHINCHILLA), "赤スピリットではコストを払えずトラッシュへ")

    // (b) 黄のマジックしか手札にない → 発動しない
    const s2 = game("f17-yellow-magic", false)
    const chin2 = putSpirit(s2, "p1", CHINCHILLA, 1)
    s2.players.p1.hand = [YELLOW_MAGIC] // 黄マジック
    destroySpirit(s2, "p1", chin2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s2.players.p1.hand.includes(CHINCHILLA) && s2.players.p1.trashCards.includes(CHINCHILLA), "黄マジックではコストを払えずトラッシュへ")

    // (c) 自分による破壊 → 発動しない
    const s3 = game("f17-own-destroy", false)
    const chin3 = putSpirit(s3, "p1", CHINCHILLA, 1)
    s3.players.p1.hand = [HAMTAN]
    destroySpirit(s3, "p1", chin3.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!s3.players.p1.hand.includes(CHINCHILLA) && s3.players.p1.trashCards.includes(CHINCHILLA), "自分による破壊では発動しない")
}

console.log("=== 12. BS39-035 ハムタン: e1（相手コア除去の下限Lv1コスト）と e2（コスト3以下の相手アタック時ライフ+1） ===")
{
    const s = game("hamtan-e1-e2", false)
    const ham = putSpirit(s, "p1", HAMTAN, 1) // Lv1コスト1
    const oppLow = putSpirit(s, "p2", VANILLA, 1) // コスト1（3以下）
    const oppHigh = putSpirit(s, "p2", VANILLA5, 1) // コスト5（4以上）

    // e1: 相手によってLv1コスト(1)未満にならない
    resolveAction(s, "p2", null, { type: "removeCores", from: ["spirit"], side: "opponent", targets: 1, count: 1 }, undefined, ["purple"], "magic")
    assert(ham.cores === 1 && s.players.p1.field.spirits.some((sp) => sp.instanceId === ham.instanceId), "ハムタンのe1で相手によるコア除去でLv1コスト未満にならない")

    // e2: コスト3以下の相手スピリットがアタックするとライフ+1
    const lifeBefore = s.players.p1.life
    startAttackFlash(s, "p2", oppLow.instanceId)
    assert(s.players.p1.life === lifeBefore + 1, "コスト3以下の相手アタックでライフが+1された")

    // コスト5の相手スピリットのアタックでは増えない
    const s2 = game("hamtan-e2-high", false)
    putSpirit(s2, "p1", HAMTAN, 1)
    const oppH = putSpirit(s2, "p2", VANILLA5, 1)
    const lifeBefore2 = s2.players.p1.life
    startAttackFlash(s2, "p2", oppH.instanceId)
    assert(s2.players.p1.life === lifeBefore2, "コスト5の相手アタックではライフが増えない")
}

console.log("=== 13. BS39-038 美食の妖精ドルチェ: e1（召喚時）・e2（破壊時）・e3（Lv2フラッシュ） ===")
{
    // e1: 召喚時
    const s = game("dolce-all", false)
    s.players.p1.trashCards = [HAMTAN]
    s.players.p1.hand = [DOLCE]
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "ドルチェをLv2で召喚")
    assert(s.players.p1.hand.includes(HAMTAN), "e1: 召喚時でトラッシュの漂精を手札に戻した")

    // e3: Lv2フラッシュ（自分のアタックステップ、漂精1体を手札に戻してそのコスト以下の相手スピリット1体を手札に戻す）
    const dolce = s.players.p1.field.spirits.find((sp) => sp.cardId === DOLCE)!
    const ownHyosei = putSpirit(s, "p1", HAMTAN, 1) // コスト3の漂精
    const oppCost1 = putSpirit(s, "p2", VANILLA, 1) // コスト1（3以下）
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    startAttackFlash(s, "p1", attacker.instanceId)
    // フラッシュ優先権を攻撃側 p1 に回す（p2 パス）
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 がフラッシュパス")
    const errE3 = handleAction(s, "p1", { type: "activateAbility", instanceId: dolce.instanceId, effectId: "BS39-038-e3" })
    assert(errE3 === null, `e3: ドルチェのLv2フラッシュが発動する（${errE3 ?? ""}）`)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === ownHyosei.instanceId), "コストにした漂精が手札に戻った")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppCost1.instanceId), "コスト以下の相手スピリットが手札に戻った")

    // e2: 破壊時
    s.players.p1.trashCards = [CHINCHILLA] // 漂精
    destroySpirit(s, "p1", dolce.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.includes(CHINCHILLA), "e2: 破壊時でトラッシュの漂精を手札に戻した")
}

console.log("=== 14. BS39-040 火龍果ピタージャ: e2（アタック時回復）・e3（ブロック時回復） ===")
{
    // e2: Lv2アタック時（ターンに1回、トラッシュの漂精を手札に戻して回復）
    const s1 = game("pitaya-e2", false)
    const pit1 = putSpirit(s1, "p1", PITAYA, 2) // Lv2
    s1.players.p1.trashCards = [HAMTAN]
    startAttackFlash(s1, "p1", pit1.instanceId)
    assert(pit1.isRested === false, "e2: アタック時効果でピタージャが回復している")
    assert(s1.players.p1.hand.includes(HAMTAN), "e2: トラッシュの漂精が手札に戻っている")

    // e3: Lv2ブロック時（ターンに1回、トラッシュの漂精を手札に戻して回復）
    const s2 = game("pitaya-e3", false)
    const pit2 = putSpirit(s2, "p1", PITAYA, 2) // Lv2
    const oppAtk = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.trashCards = [HAMTAN]
    startAttackFlash(s2, "p2", oppAtk.instanceId)
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1 フラッシュパス")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2 フラッシュパス")
    assert(handleAction(s2, "p1", { type: "block", instanceId: pit2.instanceId }) === null, "ピタージャでブロック宣言")
    assert(pit2.isRested === false, "e3: ブロック時効果でピタージャが回復している")
    assert(s2.players.p1.hand.includes(HAMTAN), "e3: トラッシュの漂精が手札に戻っている")
}

console.log("part1798 完了")
