// smoke パート2028（SDBSC47 u05：固定額支払い・割り込み召喚の系統のうち書ける7枚17エントリ。docs/design/SDBSC47_PLAN_basic.md）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    resolveAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const SD43_005 = "SD43-005" // 砲凰機神フェニック・セイザー（白スピリット・コスト7）
const SD43_010 = "SD43-010" // ライジングフレイム（赤マジック・コスト4）
const SD44_009 = "SD44-009" // シャイニングバースト（赤マジック・コスト3）
const BSC32_031 = "BSC32-031" // やっぱ拾ったカードは弱い（赤マジック・コスト3）
const BSC32_035 = "BSC32-035" // ワンドロー！（紫マジック・コスト3）
const BSC32_036 = "BSC32-036" // 銀河三羽がらす参上（紫/白/赤マジック・コスト4）
const BSC33_007 = "BSC33-007" // ［学園制服］ポロン・サジータ（黄スピリット・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BRAVE = "BS17-057" // ギョクジーグ（ブレイヴ・コスト2）
const SEIRYU = "BS07-001" // レイニードル（赤・星竜・コスト1）
const SHIKITSURU = "BS14-016" // シキツル（紫・コスト3）
const WHITE_BURST = "BSC15-006" // ヘヴィ・タンクモービルT-35（白・バースト持ちスピリット）
const AWAKEN = "BS29-001" // ドラゴンヘッド（赤・【覚醒】持ちスピリット）
const ULTIMATE = "BS38-054" // 自分のアルティメット（効果は使わない）
const ACCEL_SPIRIT = "BSC28-033" // ［学園制服］ダイヤ・ルーン（黄・【アクセル】持ち・コスト2）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SD43_005).name === "砲凰機神フェニック・セイザー" && getCard(SD43_005).type === "spirit", "SD43-005確認")
    assert(getCard(SD43_010).name === "ライジングフレイム" && getCard(SD43_010).type === "magic", "SD43-010確認")
    assert(getCard(SD44_009).name === "シャイニングバースト" && getCard(SD44_009).cost === 3, "SD44-009確認")
    assert(getCard(BSC32_031).name === "やっぱ拾ったカードは弱い", "BSC32-031確認")
    assert(getCard(BSC32_035).name === "ワンドロー！", "BSC32-035確認")
    assert(getCard(BSC32_036).name === "銀河三羽がらす参上", "BSC32-036確認")
    assert(getCard(BSC33_007).name === "［学園制服］ポロン・サジータ" && getCard(BSC33_007).team?.includes("シャイニーハーツ") === true, "BSC33-007確認（チーム欄）")
    assert(getCard(SEIRYU).family.includes("星竜"), "SEIRYUは星竜")
    assert(getCard(SHIKITSURU).name === "シキツル", "SHIKITSURU確認")
    assert(getCard(BRAVE).type === "brave", "BRAVE確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    const type = getCard(cardId).type
    if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 選択待ちを、含む言葉の優先順で答え続ける（バースト発動・thenPay・任意確認）
function answerChoices(s: GameState, prefer: string[], max = 16): void {
    const seenPrompts = new Set<string>()
    for (let i = 0; i < max && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const opt = prefer.map((w) => pc.options?.find((o) => o.includes(w))).find((o) => o !== undefined)
        if (opt !== undefined) {
            handleAction(s, pc.pid, { type: "resolveChoice", option: opt })
        } else if (pc.cardIndices && pc.cardIndices.length > 0) {
            handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        } else if (pc.candidates.length > 0 && !seenPrompts.has(pc.prompt)) {
            // BP合計などの複数選択は同じ候補を押し直すと外れるので、2回目は確定（skip）する
            seenPrompts.add(pc.prompt)
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.options && pc.options.length > 0) {
            handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else {
            handleAction(s, pc.pid, { type: "resolveChoice" })
        }
    }
}

function attackAndTakeLife(s: GameState, atkPid: PlayerId, atkId: string): void {
    s.phase = "attack"
    s.turnPlayer = atkPid
    assert(handleAction(s, atkPid, { type: "attack", instanceId: atkId }) === null, "アタック宣言")
    let guard = 0
    while (s.isFlashTiming && s.battle && guard++ < 10) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
    const defPid: PlayerId = atkPid === "p1" ? "p2" : "p1"
    assert(handleAction(s, defPid, { type: "takeLife" }) === null, "ライフを受ける")
}

console.log("=== 1. SD43-005 砲凰機神フェニック・セイザー ===")
{
    // e1：ライフ減少後バースト。相手スピリット2体を手札に戻し、このカードを無償召喚（対話でモード選択）
    const s = game("sd43-005-burst", true)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    const atk = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", SD43_005)
    attackAndTakeLife(s, "p2", atk.instanceId)
    answerChoices(s, ["発動", "スピリット2体"])
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId || x.instanceId === opp2.instanceId), "SD43-005-e1：相手スピリット2体が場を離れた")
    assert(s.players.p2.hand.filter((id) => id === VANILLA).length >= 2, "SD43-005-e1：相手の手札に戻った")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === SD43_005), "SD43-005-e1：このカードが召喚された")

    // e1 負例：ネクサス側を選ぶとネクサスが戻り、スピリットは残る
    const sN = game("sd43-005-burst-nexus", true)
    const oppS = put(sN, "p2", VANILLA, 1)
    const oppNexus = put(sN, "p2", NEXUS, 0)
    const atkN = put(sN, "p2", VANILLA, 1)
    placeBurst(sN, "p1", SD43_005)
    attackAndTakeLife(sN, "p2", atkN.instanceId)
    answerChoices(sN, ["発動", "ネクサス2つ"])
    assert(sN.players.p2.field.spirits.some((x) => x.instanceId === oppS.instanceId), "SD43-005-e1：ネクサス側ではスピリットは残る")
    assert(!sN.players.p2.field.nexuses.some((x) => x.instanceId === oppNexus.instanceId), "SD43-005-e1：相手ネクサスが手札に戻った")

    // e2：召喚時に手札のブレイヴを1コスト（固定額）支払って召喚
    const s2 = game("sd43-005-e2")
    const me = put(s2, "p1", SD43_005, 1)
    s2.players.p1.hand = [BRAVE]
    const reserveBefore = s2.players.p1.reserve
    fireTrigger(s2, "p1", me, "onSummon")
    answerChoices(s2, ["召喚", "支払"])
    assert(!s2.players.p1.hand.includes(BRAVE), "SD43-005-e2：手札のブレイヴが召喚された")
    assert(s2.players.p1.reserve < reserveBefore, "SD43-005-e2：固定額1コストを支払った")

    // e2 負例：払えるコアが無ければ召喚できない
    const s2n = game("sd43-005-e2-nopay")
    const meN = put(s2n, "p1", SD43_005, 1)
    s2n.players.p1.hand = [BRAVE]
    s2n.players.p1.reserve = 0
    fireTrigger(s2n, "p1", meN, "onSummon")
    answerChoices(s2n, ["召喚", "支払"])
    assert(s2n.players.p1.hand.includes(BRAVE), "SD43-005-e2：払えなければブレイヴは手札に残る")

    // e3：破壊時も同じ
    const s3 = game("sd43-005-e3")
    const me3 = put(s3, "p1", SD43_005, 1)
    s3.players.p1.hand = [BRAVE]
    fireTrigger(s3, "p1", me3, "onDestroy")
    answerChoices(s3, ["召喚", "支払"])
    assert(!s3.players.p1.hand.includes(BRAVE), "SD43-005-e3：破壊時にブレイヴを召喚した")

    // e4：Lv2アタック時、ターンに1回回復
    const s4 = game("sd43-005-e4")
    const me4 = put(s4, "p1", SD43_005, 3, true) // Lv2・疲労
    fireTrigger(s4, "p1", me4, "onAttack")
    assert(me4.isRested === false, "SD43-005-e4：アタック時に回復した")
    me4.isRested = true
    fireTrigger(s4, "p1", me4, "onAttack")
    assert(me4.isRested === true, "SD43-005-e4：同じターン2回目は回復しない")
}

console.log("=== 2. SD43-010 ライジングフレイム ===")
{
    // e1：相手に破壊された星竜を1コスト支払って召喚し、thenPayでフラッシュ効果
    const s = game("sd43-010-burst", true)
    const seiryu = put(s, "p1", SEIRYU, 1)
    const oppBig = put(s, "p2", VANILLA, 3) // BP3000
    placeBurst(s, "p1", SD43_010)
    const reserveBefore = s.players.p1.reserve
    const oppSrc = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { family: "星竜" } })
    answerChoices(s, ["発動", "召喚", "支払", "フラッシュ"])
    assert(s.players.p1.field.spirits.some((x) => x.cardId === SEIRYU), "SD43-010-e1：破壊された星竜が召喚された")
    assert(s.players.p1.reserve < reserveBefore, "SD43-010-e1：固定額1コストを支払った（thenPay分含む）")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppBig.instanceId), "SD43-010-e2：thenPayのフラッシュで相手スピリットを破壊した")

    // e1 負例：星竜でない自分のスピリットが破壊されても、そのカードは召喚できない
    const sN = game("sd43-010-burst-nonseiryu", true)
    const vanilla = put(sN, "p1", VANILLA, 1)
    placeBurst(sN, "p1", SD43_010)
    const oppSrcN = put(sN, "p2", VANILLA, 1)
    resolveAction(sN, "p2", oppSrcN, { type: "destroy", count: 1 })
    answerChoices(sN, ["発動", "召喚", "支払"])
    assert(!sN.players.p1.field.spirits.some((x) => x.cardId === VANILLA), "SD43-010-e1：星竜でないカードは召喚されない")

    // e2：フラッシュ単体。BP合計8000まで破壊
    const s2 = game("sd43-010-flash")
    const atkMe = put(s2, "p1", VANILLA, 1)
    const oppA = put(s2, "p2", VANILLA, 3) // BP3000
    const oppB = put(s2, "p2", SD43_005, 3) // Lv2 BP10000（合計を超える）
    s2.players.p1.hand = [SD43_010]
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: atkMe.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "SD43-010-e2：フラッシュ使用")
    answerChoices(s2, [])
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppA.instanceId), "SD43-010-e2：BP合計8000以内の相手を破壊")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === oppB.instanceId), "SD43-010-e2：BP合計を超える相手は残る")
}

console.log("=== 3. SD44-009 シャイニングバースト（F47-26） ===")
{
    // e2 負例：手札から通常にメイン効果を使ったら1枚だけ
    const s = game("sd44-009-main")
    s.players.p1.hand = [SD44_009]
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "SD44-009-e2：メイン使用")
    assert(s.players.p1.hand.length === handBefore, "SD44-009-e2：通常使用は1枚ドロー（使用分と相殺）")

    // e1+e2：バースト発動後にコストを支払ってメイン効果を発揮したら2枚
    const s2 = game("sd44-009-burst", true)
    const mine = put(s2, "p1", VANILLA, 1)
    const oppTarget = put(s2, "p2", VANILLA, 1)
    placeBurst(s2, "p1", SD44_009)
    const handBefore2 = s2.players.p1.hand.length
    const oppSrc2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSrc2, { type: "destroy", count: 1, filter: { maxBp: 1000 } })
    answerChoices(s2, ["発動", "支払", "メイン"])
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppTarget.instanceId), "SD44-009-e1：BP10000以下の相手を破壊")
    assert(s2.players.p1.hand.length === handBefore2 + 2, "SD44-009-e2：バースト経由は2枚ドロー")
}

console.log("=== 4. BSC32-031 やっぱ拾ったカードは弱い（F47-36） ===")
{
    // e1：相手によって破壊されたとき、トラッシュのこのカードを手札に戻せる（同名ターン1回・Q26191）
    const s = game("bsc32-031-e1", true)
    const mine = put(s, "p1", VANILLA, 1)
    s.players.p1.trashCards = [BSC32_031, BSC32_031]
    destroySpirit(s, "p1", mine.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "BSC32-031-e1：戻す確認が出る（任意）")
    handleAction(s, "p1", { type: "resolveChoice", option: "戻す" })
    answerChoices(s, ["戻す"])
    assert(s.players.p1.hand.filter((id) => id === BSC32_031).length === 1, "BSC32-031-e1：戻ったのは1枚だけ")
    assert(s.players.p1.trashCards.filter((id) => id === BSC32_031).length === 1, "BSC32-031-e1：2枚目はトラッシュに残る")

    // e1 負例1：自分の効果による破壊では戻らない
    const sOwn = game("bsc32-031-own")
    const mineOwn = put(sOwn, "p1", VANILLA, 1)
    sOwn.players.p1.trashCards = [BSC32_031]
    destroySpirit(sOwn, "p1", mineOwn.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceColors: ["red"] })
    answerChoices(sOwn, ["戻す"])
    assert(!sOwn.players.p1.hand.includes(BSC32_031), "BSC32-031-e1：自分の効果による破壊では戻らない")

    // e1 負例2：消滅では戻らない
    const sVan = game("bsc32-031-vanish")
    const mineVan = put(sVan, "p1", VANILLA, 1)
    sVan.players.p1.trashCards = [BSC32_031]
    destroySpirit(sVan, "p1", mineVan.instanceId, "deplete", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    answerChoices(sVan, ["戻す"])
    assert(!sVan.players.p1.hand.includes(BSC32_031), "BSC32-031-e1：消滅では戻らない")

    // e1 負例3：自分のアルティメットの破壊では戻らない（「自分のスピリットが」）
    const sUlt = game("bsc32-031-ultimate")
    const mineUlt = put(sUlt, "p1", ULTIMATE, 1)
    sUlt.players.p1.trashCards = [BSC32_031]
    destroySpirit(sUlt, "p1", mineUlt.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    answerChoices(sUlt, ["戻す"])
    assert(!sUlt.players.p1.field.ultimates.some((u) => u.instanceId === mineUlt.instanceId), "BSC32-031-e1：アルティメットが破壊された（前提）")
    assert(!sUlt.players.p1.hand.includes(BSC32_031), "BSC32-031-e1：アルティメットの破壊では戻らない")

    // e2：メイン。トラッシュの【アクセル】を持たないコスト6以下スピリットを手札に戻す
    const s2 = game("bsc32-031-e2")
    s2.players.p1.trashCards = [ACCEL_SPIRIT, VANILLA]
    s2.players.p1.hand = [BSC32_031]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "BSC32-031-e2：メイン使用")
    answerChoices(s2, [])
    assert(s2.players.p1.hand.includes(VANILLA), "BSC32-031-e2：アクセルを持たないスピリットが手札に戻った")
    assert(s2.players.p1.trashCards.includes(ACCEL_SPIRIT), "BSC32-031-e2：アクセル持ちは戻らない")
    // 候補がアクセル持ちだけなら、何も戻らない（自動で選ぶ順に頼らない）
    const s2n = game("bsc32-031-e2-accel-only")
    s2n.players.p1.trashCards = [ACCEL_SPIRIT]
    s2n.players.p1.hand = [BSC32_031]
    assert(handleAction(s2n, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "BSC32-031-e2負例：メイン使用")
    answerChoices(s2n, [])
    assert(!s2n.players.p1.hand.includes(ACCEL_SPIRIT), "BSC32-031-e2：候補がアクセル持ちだけなら戻らない")

    // e3：フラッシュ。スピリット1体をBP+1000
    const s3 = game("bsc32-031-e3")
    const atkMe = put(s3, "p1", VANILLA, 1)
    const bpBefore = effectiveBp(s3, "p1", atkMe)
    s3.players.p1.hand = [BSC32_031]
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: atkMe.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BSC32-031-e3：フラッシュ使用")
    answerChoices(s3, [])
    assert(effectiveBp(s3, "p1", atkMe) === bpBefore + 1000, "BSC32-031-e3：BP+1000された")
}

console.log("=== 5. BSC32-035 ワンドロー！ ===")
{
    const s = game("bsc32-035-e1")
    s.players.p1.hand = [BSC32_035]
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "BSC32-035-e1：メイン使用")
    assert(s.players.p1.hand.length === handBefore, "BSC32-035-e1：1枚ドロー（使用分と相殺）")

    // e2：フラッシュ。トラッシュのシキツルを1コスト支払って召喚
    const s2 = game("bsc32-035-e2")
    const atkMe = put(s2, "p1", VANILLA, 1)
    s2.players.p1.trashCards = [SHIKITSURU, VANILLA]
    s2.players.p1.hand = [BSC32_035]
    const reserveBefore = s2.players.p1.reserve
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: atkMe.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BSC32-035-e2：フラッシュ使用")
    answerChoices(s2, ["召喚", "支払"])
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === SHIKITSURU), "BSC32-035-e2：シキツルが召喚された")
    assert(s2.players.p1.reserve < reserveBefore, "BSC32-035-e2：固定額1コストを支払った")
    assert(s2.players.p1.trashCards.includes(VANILLA), "BSC32-035-e2：名前の合わないカードは召喚されない")
}

console.log("=== 6. BSC32-036 銀河三羽がらす参上（F47-39） ===")
{
    // e1：相手のアタック後バースト。オープン3枚から白バースト持ちと【覚醒】持ちを無償召喚、残り破棄
    const s = game("bsc32-036-burst", true)
    const atk = put(s, "p2", VANILLA, 1)
    s.players.p1.deck = [WHITE_BURST, AWAKEN, VANILLA, ...Array.from({ length: 27 }, () => VANILLA)]
    placeBurst(s, "p1", BSC32_036)
    s.phase = "attack"
    s.turnPlayer = "p2"
    assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手アタック宣言")
    answerChoices(s, ["発動", "召喚"])
    assert(s.players.p1.field.spirits.some((x) => x.cardId === WHITE_BURST), "BSC32-036-e1：バースト持ち白スピリットを召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === AWAKEN), "BSC32-036-e1：【覚醒】持ちスピリットを召喚")
    assert(s.players.p1.trashCards.includes(VANILLA), "BSC32-036-e1：残ったカードは破棄")

    // e1→e2：召喚できるカードが無く自分のスピリットがいないとき、thenPayのフラッシュでこのカード自身を再セット
    const sR = game("bsc32-036-thenpay-reset", true)
    const atkR = put(sR, "p2", VANILLA, 1)
    placeBurst(sR, "p1", BSC32_036)
    sR.phase = "attack"
    sR.turnPlayer = "p2"
    handleAction(sR, "p2", { type: "attack", instanceId: atkR.instanceId })
    answerChoices(sR, ["発動", "支払", "フラッシュ"])
    assert(sR.players.p1.burst === BSC32_036 && !sR.players.p1.trashCards.includes(BSC32_036), "BSC32-036-e2：thenPay経由でもこのカード自身を再セットできる")

    // e2：自分のスピリットがいないとき、このカードをセット（同じターン2回目でも可・Q26201）
    const s2 = game("bsc32-036-e2")
    const atkMe = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [BSC32_036]
    s2.players.p1.burst = VANILLA
    s2.players.p1.burstSet = true
    s2.players.p1.burstSetThisTurn = true
    s2.phase = "attack"
    s2.turnPlayer = "p2"
    handleAction(s2, "p2", { type: "attack", instanceId: atkMe.instanceId })
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BSC32-036-e2：フラッシュ使用")
    answerChoices(s2, [])
    assert(s2.players.p1.burst === BSC32_036, "BSC32-036-e2：このカードがバーストとしてセットされた")
    assert(!s2.players.p1.trashCards.includes(BSC32_036), "BSC32-036-e2：セットしたカードがトラッシュにも増えていない")
    assert(s2.players.p1.trashCards.includes(VANILLA), "BSC32-036-e2：前にセットしていたバーストはトラッシュへ")

    // e2 負例：自分のスピリットがいる間はセットできずトラッシュへ
    const s3 = game("bsc32-036-e2-neg")
    const atkMe3 = put(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [BSC32_036]
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: atkMe3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BSC32-036-e2負例：フラッシュ使用")
    answerChoices(s3, [])
    assert(s3.players.p1.burst !== BSC32_036 && s3.players.p1.trashCards.includes(BSC32_036), "BSC32-036-e2：スピリットがいる間はセットされずトラッシュへ")
}

console.log("=== 7. BSC33-007 ［学園制服］ポロン・サジータ ===")
{
    // e1：召喚時に学器/翼船ブレイヴ2枚までを1コストずつ支払って召喚
    const s = game("bsc33-007-e1")
    const me = put(s, "p1", BSC33_007, 1)
    s.players.p1.hand = ["BSC28-048", "BSC16-032", BRAVE] // 学器・翼船・系統違い
    const reserveBefore = s.players.p1.reserve
    fireTrigger(s, "p1", me, "onSummon")
    answerChoices(s, ["召喚", "支払"])
    assert(!s.players.p1.hand.includes("BSC28-048") && !s.players.p1.hand.includes("BSC16-032"), "BSC33-007-e1：学器/翼船ブレイヴ2枚を召喚")
    assert(s.players.p1.hand.includes(BRAVE), "BSC33-007-e1：系統の合わないブレイヴは召喚されない")
    assert(reserveBefore - s.players.p1.reserve >= 2, "BSC33-007-e1：1枚につき1コスト支払った")

    // e2：ブレイヴ2つまで合体できる（データ確認＋2つ合体した状態を作れる）
    const s2 = game("bsc33-007-e2")
    const host = put(s2, "p1", BSC33_007, 3) // Lv2
    const brave1 = createInstance("BSC28-048", s2.turn, 1)
    const brave2 = createInstance("BSC16-032", s2.turn, 1)
    attachBrave(s2, "p1", host, brave1, { slot: "left" })
    attachBrave(s2, "p1", host, brave2, { slot: "right" })
    assert(s2.players.p1.field.combinedBraves.length === 2, "BSC33-007-e2：ブレイヴ2つと合体している")

    // e3：合体中Lv2アタック時、ターンに1回回復できる（翼船ブレイヴ自身の回復効果と混ざらないよう1つだけの場面で）
    const s3 = game("bsc33-007-e3")
    const host3 = put(s3, "p1", BSC33_007, 3)
    attachBrave(s3, "p1", host3, createInstance("BSC28-048", s3.turn, 1), { slot: "left" })
    host3.isRested = true
    fireTrigger(s3, "p1", host3, "onAttack")
    answerChoices(s3, ["発動", "回復"])
    assert(Boolean(host3.isRested) === false, "BSC33-007-e3：合体中アタック時に回復した")
    host3.isRested = true
    fireTrigger(s3, "p1", host3, "onAttack")
    answerChoices(s3, ["発動", "回復"])
    assert(Boolean(host3.isRested) === true, "BSC33-007-e3：同じターン2回目は回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part2028）")
