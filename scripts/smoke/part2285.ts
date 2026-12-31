// smoke パート2285（BS51 gw05：【音速】BS51-031・037・038・041 と創界神ネクサスのコアで召喚コストを払う部品。#2525・Q1026〜Q1028）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardInstance } from "../../server/src/type"
import { nexusKindRules } from "../../shared/rules"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { summonModesFor } from "../../shared/rules/summonModes"
import { canBlock } from "../../shared/block"

const RABBIT = "BS51-031" // 音獣エイトーンラビット（緑・コスト3・軽減緑）
const DEER = "BS51-037" // 五線獣ディアースコア（緑・コスト4）
const BUFFALO = "BS51-038" // 五線獣バッファロースコア（緑・コスト4・遊精）
const GIRAFFE = "BS51-041" // 四分音獣ノーツジラフ（緑・コスト5・煌臨：遊精＆コスト3以上）
const RED_GW = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const GREEN_GW = "BS45-X07" // 創界神ヘルメス（緑・創界神ネクサス）
const BLUE_GW = "BS45-X09" // 創界神セト（青・創界神ネクサス）
const SURCHARGE_NEXUS = "SD02-013" // 転召の祭壇（相手のコスト3以下【転召】なし召喚に+1余分コスト）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GREEN_OPENER = "BS47-029" // ゴッドシーカー 天空鳥キジバトゥーラ（緑・召喚時4枚オープン）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RABBIT).name === "音獣エイトーンラビット" && getCard(RABBIT).cost === 3, "BS51-031")
    assert(getCard(DEER).name === "五線獣ディアースコア" && getCard(DEER).cost === 4, "BS51-037")
    assert(getCard(BUFFALO).name === "五線獣バッファロースコア" && getCard(BUFFALO).family.includes("遊精"), "BS51-038")
    assert(getCard(GIRAFFE).name === "四分音獣ノーツジラフ" && getCard(GIRAFFE).cost === 5, "BS51-041")
    assert(getCard(RED_GW).name === "創界神アポローン" && nexusKindRules(RED_GW).zone === "grandwalkers", "BS44-X07")
    assert(getCard(GREEN_GW).name === "創界神ヘルメス" && getCard(GREEN_GW).colors.includes("green"), "BS45-X07")
    assert(getCard(BLUE_GW).name === "創界神セト" && getCard(BLUE_GW).colors.includes("blue"), "BS45-X09")
    assert(getCard(SURCHARGE_NEXUS).name === "転召の祭壇", "SD02-013")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002")
    assert(getCard(GREEN_OPENER).name === "ゴッドシーカー 天空鳥キジバトゥーラ" && getCard(GREEN_OPENER).colors.includes("green"), "BS47-029")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores: number): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// attackerPid のアタック宣言でフラッシュタイミングに入り、優先権を summonerPid へ渡す
function enterAttackFlash(s: GameState, attackerPid: PlayerId, summonerPid: PlayerId): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const atk = putSpirit(s, attackerPid, VANILLA, 1)
    assert(handleAction(s, attackerPid, { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言が成立する")
    assert(s.isFlashTiming, "アタック宣言後はフラッシュタイミング")
    if (s.priorityPlayer !== summonerPid) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュパスで優先権を渡す")
    }
    assert(s.priorityPlayer === summonerPid, "優先権が召喚する側にある")
}

const onsokuMode = (effectId: string) => ({ kind: "flashSummon" as const, effectId })

console.log("=== 1. Q1027：召喚コストをリザーブ＋赤創界神＋緑創界神で混ぜ払い（緑創界神のシンボルで軽減1） ===")
{
    const s = game("onsoku-mix")
    const red = putGrandwalker(s, "p1", RED_GW, 2)
    const green = putGrandwalker(s, "p1", GREEN_GW, 2)
    putSpirit(s, "p2", VANILLA, 1) // 031召喚時の疲労対象
    s.players.p1.hand = [RABBIT]
    enterAttackFlash(s, "p1", "p1")
    s.players.p1.reserve = 1 // 置くコア1（コスト3は緑シンボル軽減で2、創界神1+1で払う）
    const modes = summonModesFor(s, "p1", RABBIT, "hand")
    assert(modes.some((m) => m.mode.kind === "flashSummon" && m.payment === "reserveOrGrandwalker"), "1: 【音速】の方式が出る")
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: onsokuMode("BS51-031-e2"),
        grandwalkerPay: [
            { instanceId: red.instanceId, count: 1 },
            { instanceId: green.instanceId, count: 1 },
        ],
        paySources: [],
    })
    assert(err === null, `1: 混ぜ払いで召喚できる (${String(err)})`)
    assert(red.cores === 1 && green.cores === 1, `1: 創界神のコアがボイドへ1個ずつ減る (赤=${red.cores} 緑=${green.cores})`)
    assert(s.players.p1.reserve === 0, `1: リザーブは置くコア1で0 (実=${s.players.p1.reserve})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RABBIT && sp.cores === 1), "1: エイトーンラビットがコア1個で召喚された")
}

console.log("=== 2. 青の創界神・相手の創界神・重複・負数・小数では払えない ===")
{
    const s = game("onsoku-reject-sources")
    const blue = putGrandwalker(s, "p1", BLUE_GW, 3)
    const oppRed = putGrandwalker(s, "p2", RED_GW, 3)
    const red = putGrandwalker(s, "p1", RED_GW, 3)
    s.players.p1.hand = [RABBIT]
    enterAttackFlash(s, "p1", "p1")
    s.players.p1.reserve = 1 // 置くコア分だけ
    const summon = (grandwalkerPay: { instanceId: string; count: number }[]) =>
        handleAction(s, "p1", { type: "summon", handIndex: 0, mode: onsokuMode("BS51-031-e2"), grandwalkerPay })
    assert(summon([{ instanceId: blue.instanceId, count: 3 }]) !== null, "2: 青の創界神のコアでは払えない")
    assert(summon([{ instanceId: oppRed.instanceId, count: 3 }]) !== null, "2: 相手の創界神のコアでは払えない")
    assert(
        summon([
            { instanceId: red.instanceId, count: 1 },
            { instanceId: red.instanceId, count: 2 },
        ]) !== null,
        "2: 同じ創界神の重複指定は拒否",
    )
    assert(summon([{ instanceId: red.instanceId, count: -1 }]) !== null, "2: 負数は拒否")
    assert(summon([{ instanceId: red.instanceId, count: 1.5 }]) !== null, "2: 小数は拒否")
    assert(summon([{ instanceId: red.instanceId, count: 4 }]) !== null, "2: 載っているコアを超える指定は拒否")
    assert(s.players.p1.hand.includes(RABBIT) && red.cores === 3, "2: 拒否された召喚で盤面は動かない")
    // 通常召喚（メインでない）や他方式に grandwalkerPay を付けても拒否
    assert(
        handleAction(s, "p1", { type: "summon", handIndex: 0, grandwalkerPay: [{ instanceId: red.instanceId, count: 3 }] }) !== null,
        "2: 【音速】の方式でない召喚に創界神支払いは付けられない",
    )
}

console.log("=== 3. Q1026：フィールドのコアは置くコアに使えるが召喚コストには使えない ===")
{
    const s = game("onsoku-field-cores")
    const red = putGrandwalker(s, "p1", RED_GW, 3)
    const field = putSpirit(s, "p1", VANILLA, 5)
    s.players.p1.hand = [RABBIT]
    enterAttackFlash(s, "p1", "p1")
    s.players.p1.reserve = 0
    // フィールド2個（置くコア1を超える分は召喚コスト行きになる）は拒否
    const errField = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: onsokuMode("BS51-031-e2"),
        grandwalkerPay: [{ instanceId: red.instanceId, count: 2 }],
        paySources: [{ instanceId: field.instanceId, count: 2 }],
    })
    assert(errField !== null, "3: フィールドのコアを召喚コストに回す指定は拒否")
    // 置くコア1個だけフィールドから、召喚コスト3は創界神から
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: onsokuMode("BS51-031-e2"),
        grandwalkerPay: [{ instanceId: red.instanceId, count: 3 }],
        paySources: [{ instanceId: field.instanceId, count: 1 }],
    })
    assert(err === null, `3: 置くコアはフィールドから払える (${String(err)})`)
    assert(field.cores === 4 && red.cores === 0, `3: フィールド-1・創界神-3 (場=${field.cores} 創=${red.cores})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RABBIT && sp.cores === 1), "3: 召喚された")
}

console.log("=== 4. Q1028：余分コストは創界神のコアで払えず、フィールド／リザーブで払う ===")
{
    const s = game("onsoku-surcharge")
    const altar = createInstance(SURCHARGE_NEXUS, s.turn, 1)
    s.players.p2.field.nexuses.push(altar)
    const red = putGrandwalker(s, "p1", RED_GW, 4)
    const field = putSpirit(s, "p1", VANILLA, 3)
    s.players.p1.hand = [RABBIT] // コスト3＋余分1＝4、置くコア1
    enterAttackFlash(s, "p1", "p1")
    s.players.p1.reserve = 1 // 置くコア分
    const errOver = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: onsokuMode("BS51-031-e2"),
        grandwalkerPay: [{ instanceId: red.instanceId, count: 4 }],
    })
    assert(errOver !== null, "4: 余分コストまで創界神で払う指定は拒否")
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: onsokuMode("BS51-031-e2"),
        grandwalkerPay: [{ instanceId: red.instanceId, count: 3 }],
        paySources: [{ instanceId: field.instanceId, count: 1 }],
    })
    assert(err === null, `4: 余分コストはフィールドから払える (${String(err)})`)
    assert(red.cores === 1 && field.cores === 2 && s.players.p1.reserve === 0, `4: 創界神-3・場-1・リザーブ-1 (創=${red.cores} 場=${field.cores} 予=${s.players.p1.reserve})`)
}

console.log("=== 5. 創界神のコアだけで召喚コスト全額（リザーブ0・置くコアはフィールド） ===")
{
    const s = game("onsoku-grandwalker-only")
    putGrandwalker(s, "p1", RED_GW, 2)
    putGrandwalker(s, "p1", GREEN_GW, 1)
    const field = putSpirit(s, "p1", VANILLA, 2)
    s.players.p1.hand = [RABBIT]
    enterAttackFlash(s, "p1", "p1")
    s.players.p1.reserve = 0
    const opt = handUsageOptions(s, "p1", 0).find((o) => o.kind === "summon" && o.mode.kind === "flashSummon")
    assert(opt !== undefined && (opt.usable || opt.usableField), "5: リザーブ0でも創界神合算で召喚可否が立つ")
    const red = s.players.p1.field.grandwalkers[0]!
    const green = s.players.p1.field.grandwalkers[1]!
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: onsokuMode("BS51-031-e2"),
        grandwalkerPay: [
            { instanceId: red.instanceId, count: 1 },
            { instanceId: green.instanceId, count: 1 },
        ],
        paySources: [{ instanceId: field.instanceId, count: 1 }],
    })
    assert(err === null, `5: 創界神だけで召喚コスト全額を払える (${String(err)})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RABBIT), "5: 召喚された")

    // 否定：創界神が無くフィールドのコアだけでは召喚可否が立たない
    const s2 = game("onsoku-field-only-denied")
    putSpirit(s2, "p1", VANILLA, 9)
    s2.players.p1.hand = [RABBIT]
    enterAttackFlash(s2, "p1", "p1")
    s2.players.p1.reserve = 0
    const opt2 = handUsageOptions(s2, "p1", 0).find((o) => o.kind === "summon" && o.mode.kind === "flashSummon")
    assert(opt2 !== undefined && !opt2.usable && !opt2.usableField, "5: フィールドのコアだけでは【音速】召喚は不可表示")
}

console.log("=== 6. 両アタックステップで使え、メインステップではこの払い方で使えない ===")
{
    // 相手のアタックステップ（リザーブのみで払う形）
    const s = game("onsoku-opp-attack")
    s.players.p1.hand = [DEER] // コスト4・軽減緑神
    enterAttackFlash(s, "p2", "p1")
    s.players.p1.reserve = 5 // コスト4＋置くコア1
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: onsokuMode("BS51-037-e2") })
    assert(err === null, `6: 相手アタックステップでリザーブ払い召喚できる (${String(err)})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DEER), "6: ディアースコアが召喚された")

    // メインステップ：【音速】方式は出ず、通常召喚は今までどおり
    const s2 = game("onsoku-main")
    const red = putGrandwalker(s2, "p1", RED_GW, 3)
    s2.players.p1.hand = [RABBIT]
    s2.players.p1.reserve = 4
    assert(s2.phase === "main" && !s2.isFlashTiming, "6: メインステップ前提")
    assert(!summonModesFor(s2, "p1", RABBIT, "hand").some((m) => m.payment === "reserveOrGrandwalker"), "6: メインでは【音速】方式が出ない")
    assert(
        handleAction(s2, "p1", {
            type: "summon",
            handIndex: 0,
            mode: onsokuMode("BS51-031-e2"),
            grandwalkerPay: [{ instanceId: red.instanceId, count: 3 }],
        }) !== null,
        "6: メインで創界神払い召喚は拒否",
    )
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "6: 通常召喚は今までどおりできる")
    assert(red.cores === 3, "6: 通常召喚で創界神のコアは減らない")
}

console.log("=== 7. BS51-041：煌臨後に登場した【音速】持ちも相手に破壊されると手札に戻り、次ターンは戻らない ===")
{
    const s = game("giraffe-kourin")
    const host = putSpirit(s, "p1", BUFFALO, 1) // 遊精・コスト4
    const red = putGrandwalker(s, "p1", RED_GW, 3)
    s.players.p1.hand = [GIRAFFE, RABBIT]
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.reserve = 5 // ソウルコア含む
    enterAttackFlash(s, "p1", "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "7: ノーツジラフが煌臨できる")
    assert(host.cardId === GIRAFFE, "7: 重ね先がノーツジラフになった")
    // 煌臨後に【音速】持ちを登場させる（優先権は相手へ移るのでパスで戻す）
    if (s.priorityPlayer !== "p1") assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "7: 優先権を戻す")
    s.players.p1.reserve = 1
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: onsokuMode("BS51-031-e2"),
        grandwalkerPay: [{ instanceId: red.instanceId, count: 2 }],
        paySources: [],
    })
    assert(err === null, `7: 煌臨後にエイトーンラビットを【音速】召喚 (${String(err)})`)
    assert(!s.players.p1.hand.includes(RABBIT) && s.players.p1.field.spirits.some((sp) => sp.cardId === RABBIT), "7: 登場前提")
    // 相手の効果で破壊（コスト3以下だけを対象にする）
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { cost: { max: 3 } } }, undefined, undefined, "magic")
    assert(s.players.p1.hand.includes(RABBIT), "7: 破壊された【音速】持ちが手札に戻る")
    assert(!s.players.p1.trashCards.includes(RABBIT), "7: トラッシュには行かない")

    // 次ターン：貸与が切れているので戻らない（PhaseManager のターン終了リセット相当）
    const s2 = game("giraffe-next-turn")
    const host2 = putSpirit(s2, "p1", BUFFALO, 1)
    putSpirit(s2, "p1", RABBIT, 1)
    s2.players.p1.hand = [GIRAFFE]
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.players.p1.reserve = 5
    enterAttackFlash(s2, "p1", "p1")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "7: 煌臨（次ターン検証用）")
    s2.turn += 1
    s2.players.p1.turnVirtualInstances = []
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { cost: { max: 3 } } }, undefined, undefined, "magic")
    assert(!s2.players.p1.hand.includes(RABBIT) && s2.players.p1.trashCards.includes(RABBIT), "7: 次ターンは手札に戻らずトラッシュへ")

    // Lv2-3 自分アタックステップ：転神中の赤/緑創界神すべて BP+5000
    const s3 = game("giraffe-aura")
    const giraffe = putSpirit(s3, "p1", GIRAFFE, 3) // Lv2
    const redGw = putGrandwalker(s3, "p1", RED_GW, 2)
    redGw.tenshin = { bp: 5000, until: "turn" }
    const blueGw = putGrandwalker(s3, "p1", BLUE_GW, 2)
    blueGw.tenshin = { bp: 5000, until: "turn" }
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    refreshLevelAsOverrides(s3)
    assert(effectiveBp(s3, "p1", redGw) === 10000, `7: 転神中の赤創界神はBP+5000 (実=${effectiveBp(s3, "p1", redGw)})`)
    assert(effectiveBp(s3, "p1", blueGw) === 5000, `7: 青創界神は対象外 (実=${effectiveBp(s3, "p1", blueGw)})`)
    assert(giraffe.cores === 3, "7: ノーツジラフLv2前提")
}


console.log("=== 8. オープンされたとき手札に加えられる（031・037・038） ===")
{
    const s = game("onsoku-opened")
    s.interactiveTargets = true
    const opener = putSpirit(s, "p1", GREEN_OPENER, 1)
    s.players.p1.hand = [VANILLA]
    s.players.p1.deck.unshift(RABBIT, DEER, BUFFALO, VANILLA)
    fireSummonTrigger(s, "p1", opener)
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const opts = s.pendingChoice.options ?? []
        const pick = opts.includes("手札に加える") ? "手札に加える" : opts.includes("発動する") ? "発動する" : opts[0]!
        assert(handleAction(s, "p1", { type: "resolveChoice", option: pick }) === null, `8: 選択「${pick}」`)
    }
    assert(s.players.p1.hand.includes(RABBIT) && s.players.p1.hand.includes(DEER) && s.players.p1.hand.includes(BUFFALO), "8: 3枚とも手札に加わった")
}

console.log("=== 9. 038召喚時：疲労状態の相手スピリットをデッキ下へ／037：「ブロックされない」相手もブロックできる ===")
{
    const s = game("buffalo-summon")
    const rested = putSpirit(s, "p2", VANILLA, 1)
    rested.isRested = true
    const standing = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [BUFFALO] // コスト4・軽減緑神
    enterAttackFlash(s, "p1", "p1")
    s.players.p1.reserve = 5
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: onsokuMode("BS51-038-e2") })
    assert(err === null, `9: バッファロースコアを【音速】召喚 (${String(err)})`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === rested.instanceId), "9: 疲労状態の相手スピリットが場を離れた")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "9: デッキの下に戻った")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === standing.instanceId), "9: 回復状態の相手は残る")

    const s2 = game("deer-block")
    const deer = putSpirit(s2, "p1", DEER, 1)
    const attacker = putSpirit(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    s2.timedEffects.push({ content: [{ type: "unblockable" }], target: { kind: "instance", instanceId: attacker.instanceId }, until: "attack", ownerPid: "p2" })
    assert(canBlock(s2, "p1", deer, "p2", attacker) === null, "9: ディアースコアは「ブロックされない」相手もブロックできる")
    const plain = putSpirit(s2, "p1", VANILLA, 1)
    assert(canBlock(s2, "p1", plain, "p2", attacker) !== null, "9: 対照：普通のスピリットはブロックできない")
}

console.log("すべてのチェックに合格しました 🎉（part2285）")
