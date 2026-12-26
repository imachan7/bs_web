// smoke パート1475（#1343：XX02 と X01 の中断をまたぐ処理の不具合1〜8）
import {
    assert,
    autoPickTarget,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { collectBattleOpponentLeftTriggers } from "../../server/src/logic/battleOutcomeTriggers"
import { resolveAttackEndedZoneFreeSummonInternal } from "../../server/src/logic/handFreeSummon"
import type { CollectedTrigger } from "../../server/src/logic/blockDeclared"

const ZEKS_HA = "BS34-XX02" // 天魔王ゴッド・ゼクス -破ノ型-
const ZEKS_ORIG = "SD32-X02" // 天魔王ゴッド・ゼクス
const X01 = "BS34-X01" // 戦国龍皇バーニング・ソウルドラゴン
const VANILLA = "BS01-002" // ロクケラトプス（コスト1・BP1000）
const BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（ブレイヴ）
const SHERIFF = "BS18-034" // シェリフ・イーグル（ブロック時、自身のコア1個をトラッシュへ）
const BURST_DISCARD = "BS14-030" // グラント・ベンケイ（バースト：相手手札1枚破棄）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ZEKS_HA).name === "天魔王ゴッド・ゼクス -破ノ型-", "ZEKS_HAは破ノ型")
    assert(getCard(ZEKS_ORIG).name === "天魔王ゴッド・ゼクス", "ZEKS_ORIGは天魔王ゴッド・ゼクス")
    assert(getCard(X01).name === "戦国龍皇バーニング・ソウルドラゴン", "X01は戦国龍皇バーニング・ソウルドラゴン")
    assert(getCard(BRAVE).type === "brave", "BRAVEはブレイヴ")
    assert(getCard(SHERIFF).name === "シェリフ・イーグル", "SHERIFFはシェリフ・イーグル")
    assert(getCard(BURST_DISCARD).name === "グラント・ベンケイ", "BURST_DISCARDはグラント・ベンケイ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    enableSoulCore(s, { zone: "reserve" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    if (rested) inst.isRested = true
    const t = getCard(cardId).type
    const zone = t === "ultimate" ? s.players[pid].field.ultimates : t === "nexus" ? s.players[pid].field.nexuses : s.players[pid].field.spirits
    zone.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulOn(s: GameState, pid: PlayerId, instId: string): void {
    const p = s.players[pid]
    const inst = [...p.field.spirits, ...p.field.ultimates].find((x) => x.instanceId === instId)!
    p.soulCore = { zone: "instance", instanceId: instId }
    inst.soulCoreOn = true
    refreshLevelAsOverrides(s)
}

// 選択待ちを、オプションは先頭（発動する／召喚する優先）・対象は自動選択で解き切る
function drainPending(s: GameState, skipBurst = false): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 30) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = skipBurst && pc.options?.includes("発動しない")
                ? undefined
                : pc.options?.includes("発動する") ? "発動する"
                : pc.options?.includes("召喚する") ? "召喚する"
                : pc.options?.[0]
            const err = handleAction(s, pc.pid, { type: "resolveChoice", ...(opt !== undefined ? { option: opt } : {}) })
            assert(err === null, `option応答エラーなし: ${err}（${pc.prompt}）`)
        } else if (pc.kind === "target") {
            const pick = autoPickTarget(pc)
            const err = handleAction(s, pc.pid, pick ? { type: "resolveChoice", instanceId: pick } : { type: "resolveChoice" })
            assert(err === null, `target応答エラーなし: ${err}（${pc.prompt}）`)
        } else {
            break
        }
    }
}

console.log("=== 1. バトル終了時の誘発が選択待ちを立てても XX02 の確認が消えない ===")
{
    const s = game("i1343-1", true)
    const orig = put(s, "p1", ZEKS_ORIG, 2)
    // バトル終了時の任意誘発（ドロー）をアタッカーへ付与して、先に選択待ちを立てる
    resolveAction(s, "p1", orig, {
        type: "timedEffect",
        content: [{ type: "grantTrigger", trigger: "onBattleEnd", battleRole: "attacker", optional: true, action: { type: "draw", count: 1 } }],
        duration: "battle",
        target: "self",
    } as never)
    s.players.p1.hand = [ZEKS_HA]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: orig.instanceId }) === null, "アタック")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフ受け")
    assert(s.pendingChoice !== null && s.pendingChoice.handFreeSummon === undefined, "先にバトル終了時の誘発の確認が出る")
    drainPending(s)
    // 誘発を解き切ったあと、XX02 の召喚確認が出て召喚まで進む（drainPending が召喚するを選ぶ）
    assert(s.players.p1.hand.includes(ZEKS_ORIG), "アタッカーが手札に戻った")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZEKS_HA), "誘発の後に破ノ型の確認が出て召喚された")
}

console.log("=== 2. アタッカーを手札に戻す途中で選択待ちが立っても召喚を捨てない／残り候補が選択待ちを上書きしない ===")
{
    const s = game("i1343-2", true)
    const orig = put(s, "p1", ZEKS_ORIG, 2)
    // 合体ブレイヴを付け、手札に戻るときに「ブレイヴを残すか」の選択待ちが立つ形にする
    const brave = createInstance(BRAVE, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    orig.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [ZEKS_HA]
    s.players.p1.trashCards = [ZEKS_HA] // 残り候補（上書き防止の確認用）
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: orig.instanceId }) === null, "アタック")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフ受け")
    assert(s.pendingChoice?.handFreeSummon?.cardId === ZEKS_HA, "破ノ型の召喚確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "召喚を承諾")
    // ここでブレイヴを残すかの選択待ちが立っているはず（残り候補の確認に上書きされていない）
    assert(s.pendingChoice !== null && s.pendingChoice.handFreeSummon === undefined, "戻す途中の選択待ちが残り候補の確認に上書きされていない")
    drainPending(s)
    assert(s.players.p1.hand.includes(ZEKS_ORIG), "アタッカーが手札に戻った")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZEKS_HA), "戻し終わってから破ノ型が召喚された")
    assert(s.players.p1.trashCards.includes(ZEKS_HA), "トラッシュの2枚目は召喚されず残る")
}

console.log("=== 3. 非対話で最初の候補が召喚できなかったら次の候補を試す ===")
{
    const s = game("i1343-3")
    const orig = put(s, "p1", ZEKS_ORIG, 2)
    s.players.p1.hand = []
    s.players.p1.trashCards = [ZEKS_HA]
    // 先頭候補（手札の破ノ型）は確認の間に手札から失われていて召喚できない形を再現する
    resolveAttackEndedZoneFreeSummonInternal(s, {
        type: "attackEndedZoneFreeSummonInternal",
        stage: "ask",
        candidates: [
            { pid: "p1", cardId: ZEKS_HA, zone: "hand", pay: "free", attackerInstanceId: orig.instanceId, returnAttackerAsCost: true },
            { pid: "p1", cardId: ZEKS_HA, zone: "trash", pay: "free", attackerInstanceId: orig.instanceId, returnAttackerAsCost: true },
        ],
    })
    drainPending(s)
    assert(s.players.p1.hand.includes(ZEKS_ORIG), "アタッカーが手札に戻った")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZEKS_HA), "次の候補（トラッシュの破ノ型）が召喚された")
}

console.log("=== 4. ブロック宣言時の誘発で指定先が破壊されてもバトル相手として数える ===")
{
    const s = game("i1343-4")
    s.phase = "attack"
    const x01 = put(s, "p1", X01, 6) // ソウルコア支払い後5個、ブロック時コア除去後4個でLv2維持
    putSoulOn(s, "p1", x01.instanceId)
    put(s, "p2", SHERIFF, 1)
    const oppVanilla = put(s, "p2", VANILLA, 1) // ブロック宣言時の誘発で破壊される指定先
    // ブロックされたとき相手1体破壊を付与し、ブロック宣言時の誘発で指定先を破壊させる
    resolveAction(s, "p1", x01, {
        type: "timedEffect",
        content: [{ type: "grantTrigger", trigger: "onBlocked", battleRole: "attacker", action: { type: "destroy", count: 1 } }],
        duration: "battle",
        target: "self",
    } as never)
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "X01アタック")
    drainPending(s)
    assert(s.battle?.blockerInstanceId !== null, "強制ブロック成立")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppVanilla.instanceId), "指定先がブロック宣言時の誘発で破壊された")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    drainPending(s)
    assert(s.players.p2.life === lifeBefore - 2, `ブロック宣言時に破壊された指定先とバトルで破壊された指定先の2体ぶんライフが減った（${lifeBefore} → ${s.players.p2.life}）`)
}

console.log("=== 5. Sバースト召喚後のコア置き先は召喚した個体（記録の枠に奪われない） ===")
{
    const s = game("i1343-5")
    s.players.p1.life = 3
    s.players.p1.trashCores = 3
    s.players.p1.reserve = 1
    const opp = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", X01)
    // 先に対象を記録する別の効果（bpMinus）で記録の枠を相手スピリットにしておく。
    // BS34-X01-e1 は summon{from:"burst", then: placeCores{to:"self"}} で、置き先は
    // 記録（lastTargets）ではなく召喚した個体（self）で決まるので、X01 に置かれなければならない
    const burstAction = (getCard(X01).effects.find((e) => e.id === "BS34-X01-e1") as unknown as { action: never }).action
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [{ type: "bpMinus", amount: 1000, count: 1 }, burstAction],
    } as never)
    drainPending(s)
    const x01 = s.players.p1.field.spirits.find((x) => x.cardId === X01)
    assert(x01 !== undefined, "X01が無償召喚された")
    assert(s.players.p1.trashCores === 0, "トラッシュのコアがすべて移動した")
    assert(x01!.cores >= 4, `トラッシュのコアがX01に置かれた（コア${x01!.cores}個）`)
    assert(opp.cores === 1, "記録の枠にいた相手スピリットには置かれていない")
}

console.log("=== 5b. 召喚が置くコアの選択待ちで中断しても、再開後にトラッシュのコアがX01に置かれる ===")
{
    const s = game("i1343-5b", true)
    s.players.p1.life = 3
    s.players.p1.trashCores = 3
    s.players.p1.reserve = 4
    placeBurst(s, "p1", X01)
    const burstAction = (getCard(X01).effects.find((e) => e.id === "BS34-X01-e1") as unknown as { action: never }).action
    resolveAction(s, "p1", null, burstAction as never)
    // 置くコアの数を選ぶ待ちで中断している（まだ場に出ていない）
    assert(s.pendingChoice !== null, "置くコアの選択待ちで中断する")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === X01), "中断時点ではX01はまだ場にいない")
    drainPending(s) // 先頭の選択肢（コア1個）を選ぶ
    const x01 = s.players.p1.field.spirits.find((x) => x.cardId === X01)
    assert(x01 !== undefined, "再開後にX01が召喚された")
    assert(s.players.p1.trashCores === 0, "トラッシュのコアがすべて移動した")
    assert(x01!.cores === 4, `置いた1個＋トラッシュの3個がX01に置かれた（コア${x01!.cores}個）`)
}

console.log("=== 6. 連刃が指定アタックを取り消すとき付随項目も消す ===")
{
    const s = game("i1343-6")
    s.phase = "attack"
    const x01 = put(s, "p1", X01, 4)
    putSoulOn(s, "p1", x01.instanceId)
    const opp1 = put(s, "p2", VANILLA, 1, true)
    const opp2 = put(s, "p2", VANILLA, 1, true)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "X01アタック")
    // 指定アタックが立った状態を再現してから連刃を発揮させる
    s.battle!.directed = true
    s.battle!.directedTargetInstanceId = opp1.instanceId
    s.battle!.directedCoTargetInstanceId = opp2.instanceId
    s.battle!.directedMinLevel = 2
    s.battle!.directedOpponentLeftEffectId = "BS34-X01-e4"
    s.battle = { ...s.battle!, blockerInstanceId: null }
    resolveAction(s, "p1", x01, { type: "renjin" } as never)
    assert(s.battle?.directed !== true, "指定アタックが取り消された")
    assert(s.battle?.directedTargetInstanceId === undefined, "指定先が消えた")
    assert(s.battle?.directedCoTargetInstanceId === undefined, "2体目の指定先も消えた")
    assert(s.battle?.directedMinLevel === undefined, "最低Lvも消えた")
    assert(s.battle?.directedOpponentLeftEffectId === undefined, "離脱効果IDも消えた")
}

console.log("=== 7. ライフ減少の途中でバーストの選択待ちが立っても残り回数が消えない ===")
{
    const s = game("i1343-7", true)
    s.phase = "attack"
    const x01 = put(s, "p1", X01, 4)
    putSoulOn(s, "p1", x01.instanceId)
    put(s, "p2", VANILLA, 1, true)
    put(s, "p2", VANILLA, 1, true)
    placeBurst(s, "p2", BURST_DISCARD) // ライフ減少後バースト（発動確認で中断する）
    s.players.p1.hand = [VANILLA]
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "X01アタック")
    drainPending(s)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    // 1回目のライフ減少でバースト確認が立った時点では、2回目はまだ減っていない
    assert(s.pendingChoice !== null, "バーストの発動確認が出る")
    assert(s.players.p2.life === lifeBefore - 1, `確認の時点ではライフは1だけ減っている（${lifeBefore} → ${s.players.p2.life}）`)
    drainPending(s, true) // バーストは発動しない
    assert(s.players.p2.life === lifeBefore - 2, `バースト確認を挟んでも2体ぶんライフが減った（${lifeBefore} → ${s.players.p2.life}）`)
}

console.log("=== 8. 待機の出来事は2体目の相手からも読む ===")
{
    const s = game("i1343-8", true)
    s.phase = "attack"
    const x01 = put(s, "p1", X01, 4)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    // 1体目はすでに場を離れて待機が無い、2体目だけ破壊待機（出来事つき）
    s.players.p2.field.spirits = s.players.p2.field.spirits.filter((x) => x.instanceId !== opp1.instanceId)
    opp2.waiting = { kind: "destroy", event: "i1343-event" }
    placeBurst(s, "p2", BURST_DISCARD) // ライフ減少でバースト確認が立ち、待ちの出来事が写る
    s.players.p1.hand = [VANILLA]
    const collect: CollectedTrigger[] = []
    collectBattleOpponentLeftTriggers(s, x01.instanceId, "BS34-X01-e4", [opp1.instanceId, opp2.instanceId], collect)
    assert(collect.length === 1, "離脱誘発が1件集まる")
    assert(collect[0]!.frame.kind === "action" && collect[0]!.frame.waitingEvent === "i1343-event", "フレームの待機の出来事が2体目から読めた")
    collect[0]!.run()
    assert(s.pendingChoice?.waitingEvent === "i1343-event", "実行時の待機の出来事も2体目から読めた")
}

console.log("すべてのチェックに合格しました 🎉（part1475）")
