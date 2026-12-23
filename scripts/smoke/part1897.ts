// smoke パート1897（BS41 u16：BS41-025 タケノコラクーン・BS41-030 勇輝トビカミキリー・BS41-X02 黒龍神ゼオ・デュラム、
// および戻し時の任意残留確認 BS19-X02・PX13-01）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    draw,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { flushBounces, markBounce } from "../../server/src/logic/bounce"
import { destroyTargetsBatch } from "../../server/src/logic/removal"
import { endTurn } from "../../server/src/logic/PhaseManager"

const RACCOON = "BS41-025" // タケノコラクーン（緑・コスト3・Lv2コア2）
const TOBIKAMI = "BS41-030" // 勇輝トビカミキリー（緑・コスト5・Lv1コア1/Lv2コア3）
const ZEO = "BS41-X02" // 黒龍神ゼオ・デュラム（紫・コスト5・妖蛇・Lv1コア1/Lv2コア3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PYTHON = "BS01-034" // バイ・パイソン（紫・コスト3・妖蛇）
const ULT = "BSC17-001" // アルティメット・ブレイドラ（赤・アルティメット・コスト1）
const TANSHOSHIN = "BS40-CP01" // 輝石十二晶 七月帝ジュライア（赤・コスト6・誕晶神）
const BAROQUE = "BS19-X02" // 冥府三巨頭バロック・ボルドー（紫・コスト8）
const TIGER = "PX13-01" // 焔聖獣イグニス・ティーガー（赤・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RACCOON).name === "タケノコラクーン" && getCard(RACCOON).cost === 3, "RACCOON")
    assert(getCard(TOBIKAMI).name === "勇輝トビカミキリー" && getCard(TOBIKAMI).cost === 5, "TOBIKAMI")
    assert(getCard(ZEO).name === "黒龍神ゼオ・デュラム" && getCard(ZEO).family.includes("妖蛇"), "ZEO")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(PYTHON).name === "バイ・パイソン" && getCard(PYTHON).family.includes("妖蛇"), "PYTHON")
    assert(getCard(ULT).name === "アルティメット・ブレイドラ" && getCard(ULT).type === "ultimate", "ULT")
    assert(getCard(TANSHOSHIN).name === "輝石十二晶 七月帝ジュライア" && getCard(TANSHOSHIN).family.includes("誕晶神"), "TANSHOSHIN")
    assert(getCard(BAROQUE).name === "冥府三巨頭バロック・ボルドー" && getCard(BAROQUE).cost === 8, "BAROQUE")
    assert(getCard(TIGER).name === "焔聖獣イグニス・ティーガー", "TIGER")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function disableEffects(s: GameState, _targetPid: PlayerId, instId: string): void {
    s.timedEffects.push({
        ownerPid: "p2",
        target: { kind: "instance", instanceId: instId },
        content: [{ type: "effectsDisabled" }],
        until: "turn",
    })
    refreshLevelAsOverrides(s)
}

console.log("=== 1. BS41-025 召喚時：ボイドからコア1個をこのスピリットに置く ===")
{
    const s = game("025-summon")
    s.players.p1.hand = [RACCOON]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `025召喚が通る: ${err}`)
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === RACCOON)
    assert(sp !== undefined && sp.cores === 2, `召喚時でコア1→2個になる（cores=${sp?.cores}）`)
}

console.log("=== 2. BS41-025 Lv2破壊時：相手スピリット2体で手札に戻る／1体・アルティメット混在・Lv1・自効果では戻らない ===")
{
    // 2a. 相手スピリット2体で相手の効果による破壊 → 手札に戻る
    const s1 = game("025-2spirits")
    const sp = put(s1, "p1", RACCOON, 2) // Lv2
    put(s1, "p2", VANILLA, 1)
    put(s1, "p2", VANILLA, 1)
    s1.players.p1.hand = []
    destroySpirit(s1, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "2a: 場から離れる")
    assert(s1.players.p1.hand.includes(RACCOON), "2a: 相手スピリット2体で手札に戻る")
    assert(!s1.players.p1.trashCards.includes(RACCOON), "2a: トラッシュには行かない")

    // 2b. 相手スピリット1体 → 戻らずトラッシュへ
    const s2 = game("025-1spirit")
    const sp2 = put(s2, "p1", RACCOON, 2)
    put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = []
    destroySpirit(s2, "p1", sp2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s2.players.p1.hand.includes(RACCOON) && s2.players.p1.trashCards.includes(RACCOON), "2b: 相手スピリット1体では戻らない")

    // 2c. 相手スピリット1体＋アルティメット1体 → 戻らない（アルティメットは数えない）
    const s3 = game("025-spirit-and-ult")
    const sp3 = put(s3, "p1", RACCOON, 2)
    put(s3, "p2", VANILLA, 1)
    put(s3, "p2", ULT, 1)
    s3.players.p1.hand = []
    destroySpirit(s3, "p1", sp3.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s3.players.p1.hand.includes(RACCOON) && s3.players.p1.trashCards.includes(RACCOON), "2c: スピリット1体＋アルティメット1体では戻らない")

    // 2d. Lv1では相手スピリット2体いても戻らない
    const s4 = game("025-lv1")
    const sp4 = put(s4, "p1", RACCOON, 1) // Lv1
    put(s4, "p2", VANILLA, 1)
    put(s4, "p2", VANILLA, 1)
    s4.players.p1.hand = []
    destroySpirit(s4, "p1", sp4.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s4.players.p1.hand.includes(RACCOON) && s4.players.p1.trashCards.includes(RACCOON), "2d: Lv1では戻らない")

    // 2e. 自分の効果による破壊では戻らない
    const s5 = game("025-own-effect")
    const sp5 = put(s5, "p1", RACCOON, 2)
    put(s5, "p2", VANILLA, 1)
    put(s5, "p2", VANILLA, 1)
    s5.players.p1.hand = []
    destroySpirit(s5, "p1", sp5.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!s5.players.p1.hand.includes(RACCOON) && s5.players.p1.trashCards.includes(RACCOON), "2e: 自分の効果では戻らない")
}

console.log("=== 3. BS41-030 同時破壊：自身と誕晶神2体にそれぞれ聞かれ、ボイドから1個置いて疲労で残る（1体だけ断ることも可） ===")
{
    // 3a. 3体とも残る
    const s = game("030-simultaneous-all", true)
    const tobi = put(s, "p1", TOBIKAMI, 1)
    const t1 = put(s, "p1", TANSHOSHIN, 1)
    const t2 = put(s, "p1", TANSHOSHIN, 1)
    disableEffects(s, "p1", t1.instanceId)
    disableEffects(s, "p1", t2.instanceId)
    destroyTargetsBatch(
        s,
        "p2",
        [
            { pid: "p1", instanceId: tobi.instanceId },
            { pid: "p1", instanceId: t1.instanceId },
            { pid: "p1", instanceId: t2.instanceId },
        ],
        { sourcePid: "p2", sourceType: "magic" },
    )
    let confirmCount = 0
    while (s.pendingChoice) {
        const pc = s.pendingChoice
        if (pc.triggerOrder) {
            const err = handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
            assert(err === null, `3a 順番選択: ${err}`)
        } else if (pc.reviveConfirm) {
            confirmCount += 1
            const err = handleAction(s, pc.pid, { type: "resolveChoice", option: "復活させる" })
            assert(err === null, `3a 復活承諾(${confirmCount}): ${err}`)
        } else {
            assert(false, `3a 想定外の選択待ち: ${pc.prompt}`)
            break
        }
    }
    assert(confirmCount === 3, `3a: 3体それぞれに聞かれた（count=${confirmCount}）`)
    for (const inst of [tobi, t1, t2]) {
        const onField = s.players.p1.field.spirits.find((x) => x.instanceId === inst.instanceId)
        assert(onField !== undefined && onField.isRested === true && onField.cores === 2, `3a: ${getCard(inst.cardId).name}がコア+1・疲労状態で残る（cores=${onField?.cores}, rested=${onField?.isRested}）`)
    }

    // 3b. 1体だけ断って2体残る
    const sb = game("030-simultaneous-partial", true)
    const tobiB = put(sb, "p1", TOBIKAMI, 1)
    const t1B = put(sb, "p1", TANSHOSHIN, 1)
    const t2B = put(sb, "p1", TANSHOSHIN, 1)
    disableEffects(sb, "p1", t1B.instanceId)
    disableEffects(sb, "p1", t2B.instanceId)
    destroyTargetsBatch(
        sb,
        "p2",
        [
            { pid: "p1", instanceId: tobiB.instanceId },
            { pid: "p1", instanceId: t1B.instanceId },
            { pid: "p1", instanceId: t2B.instanceId },
        ],
        { sourcePid: "p2", sourceType: "magic" },
    )
    let declinedOne = false
    while (sb.pendingChoice) {
        const pc = sb.pendingChoice
        if (pc.triggerOrder) {
            handleAction(sb, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        } else if (pc.reviveConfirm) {
            if (!declinedOne && pc.reviveConfirm.instanceId === t2B.instanceId) {
                declinedOne = true
                const err = handleAction(sb, pc.pid, { type: "resolveChoice" })
                assert(err === null, `3b 断る: ${err}`)
            } else {
                const err = handleAction(sb, pc.pid, { type: "resolveChoice", option: "復活させる" })
                assert(err === null, `3b 承諾: ${err}`)
            }
        } else {
            assert(false, `3b 想定外の選択待ち: ${pc.prompt}`)
            break
        }
    }
    assert(declinedOne, "3b: t2Bを断った")
    assert(sb.players.p1.field.spirits.some((x) => x.instanceId === tobiB.instanceId && x.cores === 2 && x.isRested), "3b: 自身は残る")
    assert(sb.players.p1.field.spirits.some((x) => x.instanceId === t1B.instanceId && x.cores === 2 && x.isRested), "3b: 誕晶神1は残る")
    assert(!sb.players.p1.field.spirits.some((x) => x.instanceId === t2B.instanceId) && sb.players.p1.trashCards.includes(TANSHOSHIN), "3b: 断った誕晶神2はトラッシュへ")
}

console.log("=== 4. BS41-030 消滅・手札へ戻す・デッキの下へ戻すでも残れる（戻しは1体ずつ聞かれ片方だけ残せる） ===")
{
    // 4a. 相手の効果による消滅（自身＋誕晶神）
    const s1 = game("030-vanish", false)
    const tobi = put(s1, "p1", TOBIKAMI, 1)
    const t1 = put(s1, "p1", TANSHOSHIN, 1)
    disableEffects(s1, "p1", t1.instanceId)
    resolveAction(s1, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: "all", target: "all" }, undefined, ["purple"], "magic")
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === tobi.instanceId && x.cores === 1 && x.isRested), "4a: 消滅でも自身はコア1・疲労で残る")
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === t1.instanceId && x.cores === 1 && x.isRested), "4a: 消滅でも誕晶神はコア1・疲労で残る")

    // 4b. 相手の効果で手札へ戻す（対話：自身と誕晶神1体に1体ずつ聞かれ、自身は残り誕晶神は戻る）
    const s2 = game("030-bounce-hand", true)
    const tobi2 = put(s2, "p1", TOBIKAMI, 1)
    const t2 = put(s2, "p1", TANSHOSHIN, 1)
    s2.players.p1.hand = []
    s2.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s2, "p1", tobi2, "hand")
    markBounce(s2, "p1", t2, "hand")
    delete s2.currentEffectSource
    flushBounces(s2)
    assert(s2.pendingChoice?.bounceStayChoice?.instanceId === tobi2.instanceId, "4b: まず自身に聞かれる")
    let err = handleAction(s2, "p1", { type: "resolveChoice", option: "フィールドに残る" })
    assert(err === null, `4b 自身残る: ${err}`)
    assert(s2.pendingChoice?.bounceStayChoice?.instanceId === t2.instanceId, "4b: 次に誕晶神に聞かれる")
    err = handleAction(s2, "p1", { type: "resolveChoice", option: "残らない" })
    assert(err === null, `4b 誕晶神残らない: ${err}`)
    assert(s2.pendingChoice === null, "4b: 選択待ち終了")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === tobi2.instanceId && x.cores === 2 && x.isRested), "4b: 自身はボイド+1・疲労で残る")
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === t2.instanceId) && s2.players.p1.hand.includes(TANSHOSHIN), "4b: 断った誕晶神は手札へ戻る")

    // 4c. 相手の効果でデッキの下へ戻す（対話：自身は戻り、誕晶神は残る）
    const s3 = game("030-bounce-deck", true)
    const tobi3 = put(s3, "p1", TOBIKAMI, 1)
    const t3 = put(s3, "p1", TANSHOSHIN, 1)
    const deckLenBefore = s3.players.p1.deck.length
    s3.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s3, "p1", tobi3, "deckBottom")
    markBounce(s3, "p1", t3, "deckBottom")
    delete s3.currentEffectSource
    flushBounces(s3)
    assert(s3.pendingChoice?.bounceStayChoice?.instanceId === tobi3.instanceId, "4c: まず自身に聞かれる")
    err = handleAction(s3, "p1", { type: "resolveChoice", option: "残らない" })
    assert(err === null, `4c 自身残らない: ${err}`)
    assert(s3.pendingChoice?.bounceStayChoice?.instanceId === t3.instanceId, "4c: 次に誕晶神に聞かれる")
    err = handleAction(s3, "p1", { type: "resolveChoice", option: "フィールドに残る" })
    assert(err === null, `4c 誕晶神残る: ${err}`)
    assert(s3.pendingChoice === null, "4c: 選択待ち終了")
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === tobi3.instanceId) && s3.players.p1.deck.length === deckLenBefore + 1 && s3.players.p1.deck[s3.players.p1.deck.length - 1] === TOBIKAMI, "4c: 断った自身はデッキの下へ")
    assert(s3.players.p1.field.spirits.some((x) => x.instanceId === t3.instanceId && x.cores === 2 && x.isRested), "4c: 誕晶神はボイド+1・疲労で残る")
}

console.log("=== 5. BS41-030 動かない場面：BP比べ・自分の効果・誕晶神でないスピリット ===")
{
    // 5a. BP比べの破壊では残れない
    const s1 = game("030-battle")
    const tobi = put(s1, "p1", TOBIKAMI, 1)
    destroySpirit(s1, "p1", tobi.instanceId, "destroy", { battle: { attackerLevel: 1, attackerColors: ["red"], attackerBp: 5000 } })
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === tobi.instanceId), "5a: BP比べの破壊では残れない")

    // 5b. 自分の効果では残れない
    const s2 = game("030-own-effect")
    const tobi2 = put(s2, "p1", TOBIKAMI, 1)
    destroySpirit(s2, "p1", tobi2.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === tobi2.instanceId), "5b: 自分の効果では残れない")

    // 5c. 誕晶神でないスピリットは残れない
    const s3 = game("030-non-tanshoshin")
    put(s3, "p1", TOBIKAMI, 1)
    const v = put(s3, "p1", VANILLA, 1)
    destroySpirit(s3, "p1", v.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === v.instanceId), "5c: 誕晶神でないスピリットは残れない")
}

console.log("=== 6. BS19-X02（手札バウンスで任意確認）＆ PX13-01（聞かれずに残る） ===")
{
    // 6a. BS19-X02 断ると手札に戻り、下のカードはトラッシュへ
    const s1 = game("baroque-decline", true)
    const b1 = put(s1, "p1", BAROQUE, 1)
    b1.underCards = [VANILLA, VANILLA]
    s1.players.p1.hand = []
    s1.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s1, "p1", b1, "hand")
    delete s1.currentEffectSource
    flushBounces(s1)
    assert(s1.pendingChoice?.bounceStayChoice?.instanceId === b1.instanceId, "6a: BS19-X02はバウンス時に聞かれる")
    const err1 = handleAction(s1, "p1", { type: "resolveChoice", option: "残らない" })
    assert(err1 === null, `6a 断る: ${err1}`)
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === b1.instanceId), "6a: 場から離れる")
    assert(s1.players.p1.hand.includes(BAROQUE), "6a: 手札に戻る")
    assert(s1.players.p1.trashCards.filter((id) => id === VANILLA).length === 2, "6a: 下のカード2枚はトラッシュへ")

    // 6b. BS19-X02 受けると下のカード1枚を破棄して回復状態で残る
    const s2 = game("baroque-accept", true)
    const b2 = put(s2, "p1", BAROQUE, 1)
    b2.isRested = true
    b2.underCards = [VANILLA, VANILLA]
    s2.players.p1.hand = []
    s2.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s2, "p1", b2, "hand")
    delete s2.currentEffectSource
    flushBounces(s2)
    assert(s2.pendingChoice?.bounceStayChoice?.instanceId === b2.instanceId, "6b: BS19-X02はバウンス時に聞かれる")
    const err2 = handleAction(s2, "p1", { type: "resolveChoice", option: "フィールドに残る" })
    assert(err2 === null, `6b 受ける: ${err2}`)
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === b2.instanceId && !x.isRested), "6b: 回復状態で残る")
    assert((b2.underCards?.length ?? 0) === 1 && s2.players.p1.trashCards.filter((id) => id === VANILLA).length === 1, "6b: 下のカード1枚だけ破棄")

    // 6c. PX13-01 は今までどおり聞かれずに回復状態で残る
    const s3 = game("px13-auto", true)
    const t = put(s3, "p1", TIGER, 1)
    t.isRested = true
    s3.players.p1.hand = []
    s3.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s3, "p1", t, "hand")
    delete s3.currentEffectSource
    flushBounces(s3)
    assert(s3.pendingChoice === null, "6c: PX13-01は確認を出さない")
    assert(s3.players.p1.field.spirits.some((x) => x.instanceId === t.instanceId && !x.isRested), "6c: 回復状態で残る")
}

console.log("=== 7. BS41-X02 召喚時（妖蛇の数だけドロー）＋ドロー時（1枚につき相手コア1個をリザーブへ） ===")
{
    // 7a. 召喚時（妖蛇2体＋自身＝3体で3枚ドロー）→ X02-e2 も発火して相手スピリット/アルティメットから合計3個リザーブへ
    const s = game("x02-summon-and-draw3")
    put(s, "p1", PYTHON, 1)
    put(s, "p1", PYTHON, 1)
    const oppSp = put(s, "p2", VANILLA, 2)
    const oppUlt = put(s, "p2", ULT, 2)
    const oppResBefore = s.players.p2.reserve
    s.players.p1.hand = [ZEO]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `7a X02召喚: ${err}`)
    assert(s.players.p1.hand.length === 3, `7a: 妖蛇3体ぶん3枚ドロー（hand=${s.players.p1.hand.length}）`)
    const removed = (2 - oppSp.cores) + (2 - oppUlt.cores)
    assert(removed === 3 && s.players.p2.reserve === oppResBefore + 3, `7a: 3枚ドローで合計3個が相手リザーブへ（removed=${removed}, res=${s.players.p2.reserve - oppResBefore}）`)

    // 7b. ドローステップの1枚で1個取り除く
    const s2 = game("x02-drawstep")
    put(s2, "p1", ZEO, 1)
    const oppSp2 = put(s2, "p2", VANILLA, 3)
    const oppRes2Before = s2.players.p2.reserve
    s2.turnPlayer = "p2"
    endTurn(s2) // p1のターン開始 → スタート・コア・ドローステップ（1枚ドロー）
    assert(oppSp2.cores === 2 && s2.players.p2.reserve === oppRes2Before + 1, `7b: ドローステップの1枚で1個リザーブへ（cores=${oppSp2.cores}）`)

    // 7c. 「手札に加える」（ドローでない）では働かない
    const s3 = game("x02-add-hand-not-draw")
    put(s3, "p1", ZEO, 1)
    const oppSp3 = put(s3, "p2", VANILLA, 3)
    s3.players.p1.trashCards = [VANILLA]
    resolveAction(s3, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: {} })
    assert(s3.players.p1.hand.includes(VANILLA), "7c: トラッシュから手札に加えた")
    assert(oppSp3.cores === 3, `7c: 手札に加えるではコアを取り除かない（cores=${oppSp3.cores}）`)

    // 7d. 1回で3枚ドロー（アルティメットのみいる場面でも3個取れる）
    const s4 = game("x02-draw3-ult")
    put(s4, "p1", ZEO, 1)
    const oppUlt4 = put(s4, "p2", ULT, 4)
    draw(s4, "p1", 3)
    assert(oppUlt4.cores === 1, `7d: 3枚ドローで相手アルティメットのコア3個をリザーブへ（cores=${oppUlt4.cores}）`)
}

console.log("=== 8. BS41-X02 Lv2破壊時：手札3枚破棄で同じ状態のまま残る（対話で選んだ3枚だけ破棄）／2枚以下では聞かれない ===")
{
    // 8a. 手札4枚（対話）：選んだ3枚だけ破棄され、回復状態なら回復のまま残る
    const s1 = game("x02-revive-interactive", true)
    const zeo = put(s1, "p1", ZEO, 3) // Lv2・回復状態
    zeo.isRested = false
    s1.players.p1.hand = [VANILLA, PYTHON, RACCOON, TOBIKAMI]
    destroySpirit(s1, "p1", zeo.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s1.pendingChoice?.reviveConfirm !== undefined, "8a: 復活確認が出る")
    let err = handleAction(s1, "p1", { type: "resolveChoice", option: "復活させる" })
    assert(err === null, `8a 承諾: ${err}`)
    // 1枚目：index 0（VANILLA）
    assert(s1.pendingChoice?.reviveCostPick !== undefined && s1.pendingChoice.cardZone === "hand", "8a: 1枚目の手札選択が出る")
    err = handleAction(s1, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(err === null, `8a 1枚目: ${err}`)
    // 2枚目：index 2（RACCOON）
    assert(s1.pendingChoice?.reviveCostPick !== undefined && s1.pendingChoice.reviveCostPick.pickedCardIndices?.length === 1, "8a: 2枚目の手札選択が出る")
    err = handleAction(s1, "p1", { type: "resolveChoice", cardIndex: 2 })
    assert(err === null, `8a 2枚目: ${err}`)
    // 3枚目：index 3（TOBIKAMI）
    assert(s1.pendingChoice?.reviveCostPick !== undefined && s1.pendingChoice.reviveCostPick.pickedCardIndices?.length === 2, "8a: 3枚目の手札選択が出る")
    err = handleAction(s1, "p1", { type: "resolveChoice", cardIndex: 3 })
    assert(err === null, `8a 3枚目: ${err}`)
    assert(s1.pendingChoice === null, "8a: 選択待ちが解消された")
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === zeo.instanceId && !x.isRested), "8a: 回復状態のままフィールドに残る")
    assert(s1.players.p1.hand.length === 1 && s1.players.p1.hand[0] === PYTHON, `8a: 選ばなかったPYTHONだけが手札に残る（hand=${s1.players.p1.hand.join(",")}）`)
    assert(
        s1.players.p1.trashCards.includes(VANILLA) && s1.players.p1.trashCards.includes(RACCOON) && s1.players.p1.trashCards.includes(TOBIKAMI),
        "8a: 選んだ3枚がトラッシュへ破棄された",
    )

    // 8b. 疲労状態なら疲労のまま残る（手札ちょうど3枚なら選ばずに一括破棄）
    const s2 = game("x02-revive-rested", true)
    const zeo2 = put(s2, "p1", ZEO, 3)
    zeo2.isRested = true
    s2.players.p1.hand = [VANILLA, PYTHON, RACCOON]
    destroySpirit(s2, "p1", zeo2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.pendingChoice?.reviveConfirm !== undefined, "8b: 復活確認が出る")
    err = handleAction(s2, "p1", { type: "resolveChoice", option: "復活させる" })
    assert(err === null && s2.pendingChoice === null, `8b: 手札ちょうど3枚なので追加選択なしで確定（err=${err}）`)
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === zeo2.instanceId && x.isRested), "8b: 疲労状態のまま残る")
    assert(s2.players.p1.hand.length === 0, "8b: 手札3枚すべて破棄")

    // 8c. 手札2枚以下では残れず、確認も出されない
    const s3 = game("x02-revive-short-hand", true)
    const zeo3 = put(s3, "p1", ZEO, 3)
    s3.players.p1.hand = [VANILLA, PYTHON]
    destroySpirit(s3, "p1", zeo3.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s3.pendingChoice === null, "8c: 手札2枚以下では確認を出さない")
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === zeo3.instanceId) && s3.players.p1.trashCards.includes(ZEO), "8c: 残れず破壊される")
    assert(s3.players.p1.hand.length === 2, "8c: 手札は破棄されない")
}

console.log("=== 9. BS41-X02-e2：相手のアルティメットのコアも取れる ===")
{
    const s = game("x02-ultimate")
    put(s, "p1", ZEO, 1)
    const ult = put(s, "p2", ULT, 5)
    const before = s.players.p2.reserve
    draw(s, "p1", 2)
    assert(ult.cores === 3 && s.players.p2.reserve === before + 2, `X02-e2: 相手がアルティメットだけでも2枚で2個をリザーブへ（残り${ult.cores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1897）")
