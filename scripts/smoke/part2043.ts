// smoke パート2043（BS46 外した8枚：BS46-002・067・085・10thX03・CP01・X02・X03・X06）
import { assert, createGame, createInstance, enableSoulCore, handleAction, resolveAction } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instBaseCost } from "../../shared/rules/level"
import { canBlock } from "../../shared/block"
import { kourinTargetCostOptions } from "../../shared/rules/kourin"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const COST2 = "BS01-005" // アイバーン（赤・コスト2）
const BLUE_NEXUS = "BS03-116" // 英雄の喪失（青1色・通常ネクサス）
const RED_KAIWATARI = "BS44-006" // 赤・界渡スピリット
const RED_KAIWATARI_NEXUS = "BS46-087" // 赤効果でオープンすると界渡ブレイヴ扱い
const KOJUU_KOURIN = "BS43-010" // 天馬の神皇エグゼシード・W（赤・皇獣・《煌臨：赤＆コスト5以上》）
const APOLLON = "BS44-X07" // 創界神アポローン（赤）
const OSIRIS = "BS44-X08" // 創界神オシリス（紫・エジット）
const SET = "BS45-X09" // 創界神セト（青1色・エジット）
const SAKAI = "BS45-061" // 砂海の重戦士アルマフド（砂海）
const KENJU_C5 = "BS45-028" // 剣獣・コスト5
const YOUJA = "BS46-019" // 妖蛇スピリット
const JUKI_C6 = "BS46-028" // 呪鬼・コスト6
const BURST_SP = "BS46-037" // バースト持ちスピリット（anySpiritAttacked）
const ULT_BLUE = "BS45-072" // アルティメット
const SELF_COST0_BRAVE = "BS45-083" // 既存合体ブレイヴ（costDelta target:"self" setTo:0）

const WIESEL = "BS46-002"
const HAATE = "BS46-067"
const SUN_SHIP = "BS46-085"
const ASCLEPIOS = "BS46-10thX03"
const HAJIME = "BS46-CP01"
const JELLASIC = "BS46-X02"
const HERAC = "BS46-X03"
const TRIAINA = "BS46-X06"

function game(seed: string, phase: "main" | "attack" = "main"): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = phase
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 12
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 25 }, () => VANILLA)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number, rested = false) {
    const inst = createInstance(cardId, 1, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores: number, rested = false) {
    const inst = createInstance(cardId, 3, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    return inst
}

function putGW(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.grandwalkers.push(inst)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

function drainChoices(s: GameState, pickFirst = true): void {
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (c.kind === "option" && c.options && c.options.length > 0) {
            const opt = pickFirst ? c.options[0]! : c.options[c.options.length - 1]!
            assert(handleAction(s, c.pid, { type: "resolveChoice", option: opt }) === null, `option 解決: ${opt}`)
        } else if (c.kind === "card" && c.cardIndices && c.cardIndices.length > 0) {
            assert(handleAction(s, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices[0]! }) === null, "card 解決")
        } else if (c.candidates && c.candidates.length > 0) {
            assert(handleAction(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! }) === null, "target 解決")
        } else {
            break
        }
    }
}

console.log("=== 1. BS46-002-e1：召喚時オープンで赤の界渡スピリット・ブレイヴ扱いを手札へ ===")
{
    const s = game("p2043-002-e1")
    s.players.p1.hand = [WIESEL]
    s.players.p1.deck.unshift(RED_KAIWATARI, RED_KAIWATARI_NEXUS, VANILLA)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "BS46-002 召喚")
    assert(s.players.p1.hand.includes(RED_KAIWATARI), "赤の界渡スピリットを手札に加えた")
    assert(s.players.p1.hand.includes(RED_KAIWATARI_NEXUS), "赤効果で界渡ブレイヴ扱いのカードを手札に加えた")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === VANILLA, "残りはデッキの下へ戻った")
}

console.log("=== 2. BS46-002-e2：Lv2『自分のターン』皇獣煌臨時にコスト5にできる（メイン/アタック両方・相手ターン不可） ===")
{
    // メインステップでも phase:"any" が効いてコスト5候補に入る
    const sMain = game("p2043-002-e2-main", "main")
    const wLv2 = putSpirit(sMain, "p1", WIESEL, 3)
    const costsMain = kourinTargetCostOptions(sMain, "p1", KOJUU_KOURIN, wLv2).map((o) => o.cost)
    assert(costsMain.includes(5), `自分のメインステップでもコスト5になれる（${costsMain.join(",")}）`)
    const sOpp = game("p2043-002-e2-opp", "main")
    sOpp.turnPlayer = "p2"
    const wOpp = putSpirit(sOpp, "p1", WIESEL, 3)
    const costsOpp = kourinTargetCostOptions(sOpp, "p1", KOJUU_KOURIN, wOpp).map((o) => o.cost)
    assert(!costsOpp.includes(5), `相手のターンにはコスト5になれない（${costsOpp.join(",")}）`)

    // 実操作：自分のアタックステップ開始時に BS43-010 を煌臨（Lv1 は不可、Lv2 は可）
    for (const lv2 of [false, true]) {
        const s = game(`p2043-002-e2-kourin-${lv2}`, "main")
        enableSoulCore(s)
        const w = putSpirit(s, "p1", WIESEL, lv2 ? 3 : 1)
        s.players.p1.hand = [KOJUU_KOURIN]
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
        if (lv2) assert(w.cardId === KOJUU_KOURIN, `Lv2 はコスト5としてステップ開始時に煌臨できた（${w.cardId}）`)
        else assert(w.cardId === WIESEL, "Lv1 はコスト3のまま煌臨できない")
    }
}

console.log("=== 3. BS46-067-e1a/e1b：相手による破壊・消滅時にトラッシュの青1色創界神を手札へ戻す ===")
{
    const s1 = game("p2043-067-e1a")
    putSpirit(s1, "p1", HAATE, 1)
    const opp1 = putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p1.trashCards.push(APOLLON, SET)
    resolveAction(s1, "p2", opp1, { type: "destroy", count: 1 })
    assert(s1.players.p1.hand.includes(SET) && !s1.players.p1.hand.includes(APOLLON), "破壊時に青1色の創界神セトだけを手札に戻した")

    const s2 = game("p2043-067-e1b")
    putSpirit(s2, "p1", HAATE, 1)
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.trashCards.push(APOLLON, SET)
    resolveAction(s2, "p2", opp2, { type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    assert(s2.players.p1.hand.includes(SET) && !s2.players.p1.hand.includes(APOLLON), "消滅時に青1色の創界神セトだけを手札に戻した")
}

console.log("=== 4. BS46-067-e2：自分のアタックステップに砂海が相手によって破壊/消滅したら青1色ネクサス/創界神へボイドコア+1 ===")
{
    const s1 = game("p2043-067-e2-nexus", "attack")
    putSpirit(s1, "p1", HAATE, 2) // Lv2
    const sakai = putSpirit(s1, "p1", SAKAI, 1)
    const opp1 = putSpirit(s1, "p2", VANILLA, 1)
    const nx = putNexus(s1, "p1", BLUE_NEXUS, 0)
    resolveAction(s1, "p2", opp1, { type: "destroy", count: 1 }, sakai.instanceId)
    assert(nx.cores === 1, `青1色の通常ネクサスにコアが1個置かれた（${nx.cores}）`)

    const s2 = game("p2043-067-e2-gw", "attack")
    putSpirit(s2, "p1", HAATE, 2) // Lv2
    const sakai2 = putSpirit(s2, "p1", SAKAI, 1)
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    const gw = putGW(s2, "p1", SET, 0)
    resolveAction(s2, "p2", opp2, { type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 1 }, sakai2.instanceId)
    assert(gw.cores === 1, `青1色の創界神ネクサスにコアが1個置かれた（${gw.cores}）`)
}

console.log("=== 5. BS46-085-e1：召喚時にエジット創界神へボイドからコア+1 ===")
{
    const s = game("p2043-085-e1")
    const gw = putGW(s, "p1", SET, 0)
    s.players.p1.hand = [SUN_SHIP]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "太陽の船を召喚")
    assert(gw.cores === 1, `エジット創界神にコアが1個置かれた（${gw.cores}）`)
}

console.log("=== 6. BS46-085-e2：合体中このスピリットをコスト4として扱う（既存ブレイヴの target:self は不変） ===")
{
    const s = game("p2043-085-e2")
    const host = putSpirit(s, "p1", COST2, 2) // コスト2
    const brave = putSpirit(s, "p1", SUN_SHIP, 1) // コスト4
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId }) === null, "太陽の船を合体")
    assert(instBaseCost(host) === 4, `合体後のホストのコストが4として扱われる（${instBaseCost(host)}）`)

    // 既存ブレイヴ（BS45-083：target:"self", setTo:0）はブレイヴ自身を0にしてホスト本来のコストを保つ
    const s2 = game("p2043-085-e2-compat")
    const host2 = putSpirit(s2, "p1", KENJU_C5, 2) // コスト5
    const brave2 = putSpirit(s2, "p1", SELF_COST0_BRAVE, 1) // コスト4→合体中0
    assert(handleAction(s2, "p1", { type: "combineBrave", braveInstanceId: brave2.instanceId, hostInstanceId: host2.instanceId }) === null, "BS45-083を合体")
    assert(instBaseCost(host2) === 5, `既存ブレイヴはホストのコスト5+ブレイヴ0=5のまま（${instBaseCost(host2)}）`)
}

console.log("=== 7. BS46-085-e3：合体アタック時にターン1回、コスト2の自分スピリット2体を回復 ===")
{
    const s = game("p2043-085-e3", "main")
    const host = putSpirit(s, "p1", COST2, 2)
    const brave = putSpirit(s, "p1", SUN_SHIP, 1)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId }) === null, "太陽の船を合体")
    const c2a = putSpirit(s, "p1", COST2, 1, true)
    const c2b = putSpirit(s, "p1", COST2, 1, true)
    const c1 = putSpirit(s, "p1", VANILLA, 1, true)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットでアタック")
    assert(!c2a.isRested && !c2b.isRested, "コスト2の自分スピリット2体が回復した")
    assert(c1.isRested, "コスト1のスピリットは回復しない")
}

console.log("=== 8. BS46-10thX03-e1：召喚条件（紫創界神）＋summonPrelude で手札2枚破棄しコスト-2 ===")
{
    const sNo = game("p2043-10th-cond")
    sNo.players.p1.hand = [ASCLEPIOS]
    assert(handleAction(sNo, "p1", { type: "summon", handIndex: 0 }) !== null, "紫の創界神が無ければ召喚できない")

    const s = game("p2043-10th-e1")
    putGW(s, "p1", OSIRIS, 0) // 紫創界神（神シンボル1→軽減1、残りコスト7）
    s.players.p1.hand = [ASCLEPIOS, VANILLA, COST2, VANILLA]
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{ effectId: "BS46-10thX03-e1", instanceIds: ["hand:1", "hand:2"] }],
    })
    assert(err === null, `手札2枚破棄で召喚成功（${err}）`)
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === ASCLEPIOS), "場に出た")
    assert(s.players.p1.trashCards.length === 2, `手札2枚がトラッシュへ（${s.players.p1.trashCards.length}）`)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "破棄しなかった手札1枚が残った")
    // コスト8 - 神軽減1 - 破棄2 = 5
    assert(s.players.p1.trashCores === 5, `支払いコストが5（${s.players.p1.trashCores}）`)
}

console.log("=== 9. BS46-10thX03-e2/e3：妖蛇の相手効果破壊でハンデス＋ソウルドライブで相手スピリット全てコア3ボイド ===")
{
    const s = game("p2043-10th-e2-e3", "attack")
    enableSoulCore(s)
    const asc = putUlt(s, "p1", ASCLEPIOS, 3) // Lv4
    s.players.p1.soulCore = { zone: "instance", instanceId: asc.instanceId }
    const snake = putSpirit(s, "p1", YOUJA, 1)
    const opp0 = putSpirit(s, "p2", VANILLA, 1)
    s.players.p2.hand = [VANILLA, COST2]
    resolveAction(s, "p2", opp0, { type: "destroy", count: 1 }, snake.instanceId)
    assert(s.players.p2.hand.length === 1, `e2：相手の手札が1枚破棄された（残り${s.players.p2.hand.length}）`)

    const foe1 = putSpirit(s, "p2", COST2, 4)
    const foe2 = putSpirit(s, "p2", VANILLA, 3)
    s.interactiveTargets = true
    assert(handleAction(s, "p1", { type: "attack", instanceId: asc.instanceId }) === null, "アスクレピオーズでアタック")
    drainChoices(s, true)
    const scAfter: { zone: string } | undefined = s.players.p1.soulCore
    assert(scAfter?.zone === "removed", `e3：ソウルコアがゲームから除外された（${JSON.stringify(scAfter)}）`)
    assert(foe1.cores === 1, `e3：相手スピリット1のコアが4→1（${foe1.cores}）`)
    assert(!s.players.p2.field.spirits.includes(foe2), "e3：コア3だった相手スピリット2は消滅した")
}

console.log("=== 10. BS46-CP01：神託（バースト持ち含む）・e1（バースト発動後コア+1）・e2（神技3で手札バーストセット→1ドロー）・e3（神域破壊） ===")
{
    // 神託：配置時にデッキ上3枚（バースト持ち・界渡コスト3+・対象外）から2個コアが乗る
    const s = game("p2043-cp01")
    s.players.p1.hand = [HAJIME]
    s.players.p1.deck.unshift(BURST_SP, RED_KAIWATARI, VANILLA)
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "陽昇 ハジメを配置")
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === HAJIME)!
    assert(gw !== undefined && gw.cores === 2, `神託でバースト持ちと界渡コスト3+の2個が乗った（${gw?.cores}）`)

    // e2：【神技：3】手札にバーストが無ければ不可、あればセットして1ドロー
    gw.cores = 3
    s.phase = "attack"
    const atk = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS46-CP01-e2" }) !== null, "手札にバーストが無ければ神技は起動不可")
    s.players.p1.hand = [BURST_SP]
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS46-CP01-e2" }) === null, "神技：3でバーストセット＋1ドロー")
    assert(gw.cores === 0, `神技でコア3個消費（${gw.cores}）`)
    assert(s.players.p1.burst === BURST_SP, "手札のバーストがセットされた")
    assert(s.players.p1.deck.length === deckBefore - 1 && s.players.p1.hand.length === 1, "1枚ドローした")

    // e1 & e3：Lv2（コア5）で自分のバースト発動後 → コア+1 ＆ BP15000以下の相手スピリット破壊
    const s2 = game("p2043-cp01-e1-e3", "attack")
    const gw2 = putGW(s2, "p1", HAJIME, 5)
    s2.players.p1.burst = BURST_SP
    s2.turnPlayer = "p2"
    const foeAtk = putSpirit(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p2", { type: "attack", instanceId: foeAtk.instanceId }) === null, "相手がアタックしてバースト発動")
    assert(gw2.cores === 7, `e1：バースト発動後（e1 +1）＋バーストスピリット召喚（神託 +1）でコア5→7（${gw2.cores}）`)
    assert(!s2.players.p2.field.spirits.includes(foeAtk), "e3：神域でBP15000以下の相手スピリットを破壊した")
}

console.log("=== 11. BS46-X02-e1/e2：自/相手どちらの効果破棄でも召喚可＋召喚時1枚破棄でコスト分コアトラッシュ ===")
{
    for (const side of ["own", "opponent"] as const) {
        const s = game(`p2043-x02-e1-${side}`)
        s.players.p1.hand = [JELLASIC]
        s.players.p1.deck.unshift(JUKI_C6) // コスト6の呪鬼
        const foe = putSpirit(s, "p2", COST2, 6)
        s.interactiveTargets = true
        resolveAction(s, side === "own" ? "p1" : "p2", null, { type: "discard", from: "hand", side: side === "own" ? "own" : "opponent", count: 1 })
        drainChoices(s, true)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === JELLASIC), `e1(${side})：手札から破棄されて召喚された`)
        assert(!s.players.p2.field.spirits.includes(foe) && s.players.p2.trashCores === 6, `e2：呪鬼(コスト6)破棄で相手コア6個をトラッシュへ（${s.players.p2.trashCores}）`)
    }
}

console.log("=== 12. BS46-X02-e3a/e3b：界放2（アタック時・破壊時とも相手が選んで破壊＋紫創界神からコア2→トラッシュ回収） ===")
{
    // e3a（アタック時）
    const s1 = game("p2043-x02-e3a", "attack")
    const j = putSpirit(s1, "p1", JELLASIC, 3) // Lv2
    const gw = putGW(s1, "p1", OSIRIS, 2)
    s1.players.p1.trashCards.push(JUKI_C6)
    const foe = putSpirit(s1, "p2", VANILLA, 1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: j.instanceId }) === null, "ジェラシックドールでアタック")
    assert(!s1.players.p2.field.spirits.includes(foe), "e3a：相手スピリットを相手が破壊した")
    assert(gw.cores === 0 && j.cores === 5, `e3a：紫創界神からコア2個をこのスピリットに置いた（gw=${gw.cores}, j=${j.cores}）`)
    assert(s1.players.p1.hand.includes(JUKI_C6), "e3a：トラッシュの紫カードを手札に戻した")

    // e3b（破壊時）
    const s2 = game("p2043-x02-e3b", "main")
    const j2 = putSpirit(s2, "p1", JELLASIC, 3) // Lv2
    const gw2 = putGW(s2, "p1", OSIRIS, 2)
    s2.players.p1.trashCards.push(JUKI_C6)
    const foe2 = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", foe2, { type: "destroy", count: 1 }, j2.instanceId)
    assert(!s2.players.p2.field.spirits.includes(foe2), "e3b：破壊時に相手スピリットを破壊した")
    assert(gw2.cores === 0, `e3b：破壊時にも界放で紫創界神コア2個を移動した（gw=${gw2.cores}）`)
    assert(s2.players.p1.hand.includes(JUKI_C6), "e3b：破壊時にもトラッシュの紫カードを手札に戻した")
}

console.log("=== 13. BS46-X03-e1/e2/e3：アタックステップ開始時煌臨＋スピリット3体ブロック制限（U不可）＋相手創界神全てコア2ボイド ===")
{
    const s = game("p2043-x03", "main")
    enableSoulCore(s)
    const host = putSpirit(s, "p1", KENJU_C5, 3) // 剣獣・コスト5（コア3→煌臨後Lv2）
    s.players.p1.hand = [HERAC]
    const foeGw1 = putGW(s, "p2", APOLLON, 3)
    const foeGw2 = putGW(s, "p2", SET, 2)
    const b1 = putSpirit(s, "p2", VANILLA, 1)
    const b2 = putSpirit(s, "p2", VANILLA, 1)
    const b3 = putSpirit(s, "p2", VANILLA, 1)
    const bUlt = putUlt(s, "p2", ULT_BLUE, 1)

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "自分のアタックステップ開始時へ")
    assert(host.cardId === HERAC, "e1：アタックステップ開始時にヘラク・レイオスが煌臨した")

    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "ヘラク・レイオスでアタック")
    assert(foeGw1.cores === 1 && foeGw2.cores === 0, `e3：相手の創界神すべてのコア2個ずつボイド（${foeGw1.cores}, ${foeGw2.cores}）`)

    // フラッシュを閉じてブロック宣言へ
    assert(handleAction(s, "p2", { type: "pass" }) === null && handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ終了")
    const ultErr = canBlock(s, "p2", bUlt, "p1", host)
    assert(ultErr !== null, `e2：アルティメットではブロックできない（${ultErr}）`)
    assert(handleAction(s, "p2", { type: "block", instanceId: bUlt.instanceId }) !== null, "e2：アルティメットのブロック宣言は拒否される")
    assert(handleAction(s, "p2", { type: "block", instanceId: b1.instanceId }) === null, "1体目ブロック宣言")
    assert(s.battle?.blockerInstanceId === null && s.battle?.pendingBlockerIds?.length === 1, "1体ではまだ確定しない")
    assert(handleAction(s, "p2", { type: "block", instanceId: b2.instanceId }) === null, "2体目ブロック宣言")
    assert(s.battle?.blockerInstanceId === null && s.battle?.pendingBlockerIds?.length === 2, "2体でもまだ確定しない")
    assert(handleAction(s, "p2", { type: "block", instanceId: b3.instanceId }) === null, "3体目ブロック宣言で確定")
    assert(s.battle?.blockerInstanceId !== null && (s.battle?.extraBlockerIds?.length ?? 0) === 2, "3体でブロック成立し1体とだけバトルする")
}

console.log("=== 14. BS46-X06-e1/e2/e3：召喚時2択＋アタック時5枚破棄3体につきコア+1＋Lv2アタック中デッキ破棄+5 ===")
{
    // e1 モード0：相手の創界神コア3個ボイド
    const s0 = game("p2043-x06-e1-0")
    const foeGw = putGW(s0, "p2", APOLLON, 4)
    s0.players.p1.hand = [TRIAINA]
    assert(handleAction(s0, "p1", { type: "summon", handIndex: 0 }) === null, "トリアイナ召喚（モード0）")
    assert(foeGw.cores === 1, `e1モード0：相手創界神のコア4→1（${foeGw.cores}）`)

    // e1 モード1：最高コスト1体＋コスト3以下2体を破壊
    const s1 = game("p2043-x06-e1-1")
    s1.interactiveTargets = true
    const high = putSpirit(s1, "p2", JUKI_C6, 1) // コスト6（最高）
    const low1 = putSpirit(s1, "p2", VANILLA, 1) // コスト1
    const low2 = putSpirit(s1, "p2", COST2, 1) // コスト2
    const mid = putSpirit(s1, "p2", KENJU_C5, 1) // コスト5（残る）
    s1.players.p1.hand = [TRIAINA]
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "トリアイナ召喚（モード1選択待ち）")
    drainChoices(s1, false) // 2番目のモードを選ぶ
    assert(!s1.players.p2.field.spirits.includes(high), "e1モード1：最高コスト1体を破壊")
    assert(!s1.players.p2.field.spirits.includes(low1) && !s1.players.p2.field.spirits.includes(low2), "e1モード1：コスト3以下2体を破壊")
    assert(s1.players.p2.field.spirits.includes(mid), "e1モード1：対象外のコスト5は残る")

    // e2（Lv1）：5枚破棄、スピリット5枚→3枚につき1個＝コア+1
    const sLv1 = game("p2043-x06-e2-lv1", "attack")
    const t1 = putSpirit(sLv1, "p1", TRIAINA, 1) // Lv1
    const before1 = sLv1.players.p2.deck.length
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: t1.instanceId }) === null, "Lv1アタック")
    assert(before1 - sLv1.players.p2.deck.length === 5, `Lv1は5枚破棄（${before1 - sLv1.players.p2.deck.length}）`)
    assert(t1.cores === 2, `スピリット5枚破棄→コア1個追加で2個（${t1.cores}）`)

    // e3（Lv2）：非アタック中の破棄には+5されない、自身のアタック中は5+5=10枚破棄（スピリット10枚→コア+3）
    const sLv2 = game("p2043-x06-e3-lv2", "main")
    const t2 = putSpirit(sLv2, "p1", TRIAINA, 4) // Lv2
    const beforeMain = sLv2.players.p2.deck.length
    resolveAction(sLv2, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 2 })
    assert(beforeMain - sLv2.players.p2.deck.length === 2, `アタック中でなければ+5されない（${beforeMain - sLv2.players.p2.deck.length}）`)
    sLv2.phase = "attack"
    const beforeAtk = sLv2.players.p2.deck.length
    assert(handleAction(sLv2, "p1", { type: "attack", instanceId: t2.instanceId }) === null, "Lv2アタック")
    assert(beforeAtk - sLv2.players.p2.deck.length === 10, `e3：Lv2アタック時は5+5=10枚破棄（${beforeAtk - sLv2.players.p2.deck.length}）`)
    assert(t2.cores === 7, `スピリット10枚破棄→3個追加で4+3=7個（${t2.cores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2043）")
