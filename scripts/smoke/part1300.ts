// smoke パート1300（#885 合体条件・合体数上限を満たさなくなったブレイヴの分離は、
// 一番外側の効果を解決し終えた後・誘発の前に行う。公式回答 2026-12-08。docs/design/BRAVE.md）
import { act, assert, createGame, createInstance, getCard, placeBurst, refreshLevelAsOverrides, resolveAction, resolveMagic } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import type { GameState, PlayerId } from "./helpers"
import { separateBravesLostCondition } from "../../server/src/logic/braveConditionGate"
import { pushResumeFrames } from "../../server/src/logic/GameState"

const OROCHI = "BS19-017" // 大蛇サイドロン（コスト4・Lv2=3コア。はLv2・3のみ）
const FESKINA = "BS19-077" // フェスキーナ・アームズ（ブレイヴ・コスト3・合体条件を持つ）
const EAGLE = "BS21-055" // ゴルニック・イーグル（ブレイヴ・コスト3・合体条件コスト3以上）
const SHADOW = "BS04-014" // シャドウジャグラー（破壊時ドロー1。Lv1・Lv2）
const DAMASK = "BS19-009" // 流星の剣使いダマスクス（コスト5・系統：剣使）
const VAN = "BS01-002" // ロクケラトプス（コスト1・効果なし）
const TIGER = "BS27-032" // タンク・モービル・ティーガー（constraintGrant でモービルに合体条件無視を付与。コスト7）
const TANK90 = "BS24-034" // 90式タンクモービル（コスト4・動器/武装）
const BALI = "BS10-063" // 飛槍獣バリ・スター（ブレイヴ・合体条件コスト5以上）
const NIOU = "BS14-101" // 仁王壁（自分のスピリット破壊後バースト）
const LAND = "BS03-109" // 極光の大地（自分のスピリットのコアが相手の効果で外れたとき、ボイドからコア1個をリザーブに置く）
const APU = "BS07-047" // 海人アプカリール（相手がマジックの効果を使用したとき、ボイドからコア1個をこのスピリット上に置く）
const POISON = "BS01-129" // ポイズンシュート（フラッシュ：相手のスピリット1体のコア1個をリザーブに置く）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(OROCHI).name === "大蛇サイドロン" && getCard(OROCHI).cost === 4, "OROCHI は大蛇サイドロン（コスト4）")
    assert(JSON.stringify(getCard(FESKINA).braveCondition).includes("kyoka"), "FESKINAの合体条件は")
    assert(JSON.stringify(getCard(EAGLE).braveCondition).includes('"minCost":3'), "EAGLEの合体条件はコスト3以上")
    assert(getCard(SHADOW).name === "シャドウジャグラー", "SHADOW はシャドウジャグラー")
    assert(getCard(DAMASK).name === "流星の剣使いダマスクス" && getCard(DAMASK).family.includes("剣使"), "DAMASK は剣使")
    assert(getCard(TIGER).name === "タンク・モービル・ティーガー" && JSON.stringify(getCard(TIGER).effects).includes("ignoreBraveCondition"), "TIGER はモービルに合体条件無視を付与する")
    assert(getCard(TANK90).name === "90式タンクモービル" && getCard(TANK90).cost === 4, "TANK90 はコスト4")
    assert(JSON.stringify(getCard(BALI).braveCondition).includes('"minCost":5'), "BALI の合体条件はコスト5以上")
    assert(getCard(NIOU).name === "仁王壁", "NIOU は仁王壁")
    assert(getCard(LAND).name === "極光の大地", "LAND は極光の大地")
    assert(getCard(APU).name === "海人アプカリール", "APU は海人アプカリール")
    assert(getCard(POISON).name === "ポイズンシュート", "POISON はポイズンシュート")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 20
        p.trashCores = 0
        p.life = 5
        p.burst = null
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.trashCards = []
        p.field.spirits = []
        p.field.nexuses = []
        p.field.combinedBraves = []
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string) {
    const brave = createInstance(braveId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}
const holds = (host: ReturnType<typeof createInstance>) => (host.braveRefs ?? []).length
const timed = (s: GameState, host: { instanceId: string }, content: object[]) => {
    s.timedEffects = [...s.timedEffects, { content, target: { kind: "instance", instanceId: host.instanceId }, until: "turn", ownerPid: "p1" }] as never
    refreshLevelAsOverrides(s)
}

console.log("=== 1. 2つの手が「その後」で続く効果：1つ目の手で合体条件を失っても、2つ目の手は合体中として扱われ、効果終了後に分離の確認が出る ===")
for (const interactive of [true, false]) {
    const s = game(`seq-${interactive}`)
    s.interactiveTargets = interactive
    const host = put(s, "p1", OROCHI, 3) // Lv2 で
    const brave = combine(s, "p1", host, FESKINA)
    const hand0 = s.players.p1.hand.length
    // 2つ目の手は「合体しているブレイヴ1つにつき1枚ドロー」：合体中として扱われなければ 0 枚になる
    const seq = { type: "sequence", actions: [{ type: "removeCores", from: ["spirit"], side: "own", target: "self", to: "trash", count: 1 }, { type: "draw", count: 1, countCounter: "selfBraveCount" }] } as EffectAction
    resolveAction(s, "p1", host, seq)
    if (interactive) {
        assert(s.players.p1.hand.length === hand0 + 1, "対話：2つ目の手は合体中として扱われ、ブレイヴぶん 1 枚ドローした")
        assert(s.pendingChoice?.braveKeep?.instanceId === brave.instanceId, "対話：効果の後に、残すかを聞く")
        act(s, "p1", { type: "resolveChoice", option: "残す" })
    } else {
        assert(s.players.p1.hand.length === hand0 + 1, "非対話：2つ目の手は合体中として扱われ、ブレイヴぶん 1 枚ドローした")
    }
    assert(holds(host) === 0 && s.players.p1.field.spirits.some((x) => x.instanceId === brave.instanceId), `${interactive ? "対話" : "非対話"}：分離してスピリット状態で残る`)
}

console.log("=== 2. 合体中【強化】の条件が効果の途中で崩れても、解決中は分離せず、効果の後・誘発の前に分離する（公式回答 2 の形） ===")
for (const interactive of [true, false]) {
    const s = game(`kyoka-${interactive}`)
    s.interactiveTargets = interactive
    const host = put(s, "p1", OROCHI, 3) // Lv2 で
    const brave = combine(s, "p1", host, FESKINA)
    const jug = put(s, "p2", SHADOW, 1) // 破壊時ドロー1
    const hand0 = s.players.p2.hand.length
    const seq = { type: "sequence", actions: [{ type: "removeCores", from: ["spirit"], side: "own", target: "self", to: "trash", count: 1 }, { type: "destroy", count: 1 }] } as EffectAction
    resolveAction(s, "p1", host, seq)
    if (interactive) {
        assert(jug.waiting?.kind === "destroy", "対話：破壊まで解決してから分離の確認が出る（ジャグラーは破壊待機）")
        assert(s.players.p2.hand.length === hand0, "対話：分離の確認の前には、破壊時の誘発はまだ解決していない")
        assert(s.pendingChoice?.braveKeep?.instanceId === brave.instanceId, "対話：効果の後に、残すかを聞く")
        act(s, "p1", { type: "resolveChoice", option: "残す" })
        assert(s.players.p2.hand.length === hand0 + 1, "対話：分離の答えの後に、破壊時の誘発が解決して 1 枚ドローした")
    } else {
        assert(s.players.p2.hand.length === hand0 + 1, "非対話：破壊時の誘発が解決して 1 枚ドローした")
    }
    assert(holds(host) === 0 && s.players.p1.field.spirits.some((x) => x.instanceId === brave.instanceId), `${interactive ? "対話" : "非対話"}：分離してスピリット状態で残る`)
    assert(s.players.p2.trashCards.includes(SHADOW), `${interactive ? "対話" : "非対話"}：ジャグラーはトラッシュへ`)
}

console.log("=== 3. 効果で合体できる数が下がっても、その効果の解決中は分離せず、効果の後に分離する ===")
for (const interactive of [true, false]) {
    const s = game(`limit-${interactive}`)
    s.interactiveTargets = interactive
    const host = put(s, "p1", DAMASK, 1) // コスト5・剣使
    timed(s, host, [{ type: "combineLimitBonus", amount: 1 }]) // 上限 2
    const eagle1 = combine(s, "p1", host, EAGLE)
    const eagle2 = combine(s, "p1", host, EAGLE) // 後に合体した方
    assert(holds(host) === 2, "はじめは 2 枚とも合体している")
    const hand0 = s.players.p1.hand.length
    // 指定→上限 -1（X13-11 と同じ timedEffect 経路）→ブレイヴの数だけドロー
    const seq = { type: "sequence", actions: [{ type: "designate", filter: { family: ["剣使"] } }, { type: "timedEffect", content: [{ type: "combineLimitBonus", amount: -1 }], duration: "turn", target: "lastTargets" }, { type: "draw", count: 1, countCounter: "selfBraveCount" }] } as EffectAction
    resolveAction(s, "p1", host, seq)
    if (interactive) {
        assert(s.players.p1.hand.length === hand0 + 2, "対話：3つ目の手は 2 枚合体中として扱われ、2 枚ドローした")
        // どちらを分離するかはスピリットの持ち主が選ぶ（Q18782。先に合体した方も選べる）
        const over = s.pendingChoice?.braveOverLimitDetach
        assert(s.pendingChoice?.pid === "p1" && over?.braveInstanceIds.join() === [eagle1.instanceId, eagle2.instanceId].join(), "対話：効果の後に、どのブレイヴを分離するかを持ち主に聞く")
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
        assert(s.pendingChoice?.braveKeep?.instanceId === eagle2.instanceId, "対話：選んだブレイヴの残すかを聞く")
        act(s, "p1", { type: "resolveChoice", option: "残す" })
    } else {
        assert(s.players.p1.hand.length === hand0 + 2, "非対話：3つ目の手は 2 枚合体中として扱われ、2 枚ドローした")
    }
    assert(holds(host) === 1 && s.players.p1.field.spirits.some((x) => x.instanceId === eagle2.instanceId), `${interactive ? "対話" : "非対話"}：選んだブレイヴ（非対話は後に合体した方）だけが分離してスピリット状態で残る`)
    assert((host.braveRefs ?? []).some((r) => r.instanceId === eagle1.instanceId), `${interactive ? "対話" : "非対話"}：先に合体したブレイヴは残る`)
}

console.log("=== 4. settleDerived の中の破壊確定で継続効果が消えて合体条件が崩れたら、確定の直後・次の誘発の前に分離する（imachan7 回答 2026-12-09） ===")
for (const interactive of [true, false]) {
    const s = game(`settle-commit-${interactive}`)
    s.interactiveTargets = interactive
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    const host = put(s, "p1", TANK90, 1) // コスト4。BALI（コスト5以上）とは付与が無いと合体できない
    const brave = combine(s, "p1", host, BALI)
    put(s, "p1", TIGER, 1) // 付与元
    placeBurst(s, "p1", NIOU)
    const src = put(s, "p2", VAN, 1)
    separateBravesLostCondition(s)
    assert(holds(host) === 1, "付与がある間は分離しない")
    // p2 の効果で付与元だけを破壊する（コスト7で絞る。合体中のホストはブレイヴ込みコスト9のため外れる）
    resolveAction(s, "p2", src, { type: "destroy", count: 1, filter: { cost: { min: 7, max: 7 } } } as EffectAction)
    assert(s.players.p1.trashCards.includes(TIGER), `${interactive ? "対話" : "非対話"}：付与元はトラッシュへ（確定済み）`)
    if (interactive) {
        assert(s.pendingChoice?.braveKeep?.instanceId === brave.instanceId, "対話：確定の直後に分離の確認が出る（バースト宣言より先）")
        assert(s.pendingChoice?.burstActivate === undefined, "対話：分離の確認の前にはバースト宣言は出ない")
        act(s, "p1", { type: "resolveChoice", option: "残す" })
        assert(s.pendingChoice?.burstActivate !== undefined, "対話：分離の答えの後にバースト宣言が出る")
        act(s, "p1", { type: "resolveChoice" }) // バーストは発動しない
    } else {
        const sepIdx = s.log.findIndex((l) => l.includes("分離させられた"))
        const burstIdx = s.log.findIndex((l) => l.includes("仁王壁"))
        assert(sepIdx !== -1 && burstIdx !== -1 && sepIdx < burstIdx, "非対話：ログでも分離がバーストより先")
    }
    assert(holds(host) === 0 && s.players.p1.field.spirits.some((x) => x.instanceId === brave.instanceId), `${interactive ? "対話" : "非対話"}：分離してスピリット状態で残る`)
}

console.log("=== 5. 分離の確認が立っても、答えの後にこの効果の派生が他の続き（兄弟フレーム）より先に解決する（PR #886 レビュー指摘） ===")
for (const interactive of [true, false]) {
    const s = game(`sibling-${interactive}`)
    s.interactiveTargets = interactive
    const host = put(s, "p1", OROCHI, 3) // Lv2 で
    const brave = combine(s, "p1", host, FESKINA)
    const jug = put(s, "p2", SHADOW, 1) // 破壊時ドロー1
    const handP1 = s.players.p1.hand.length
    const handP2 = s.players.p2.hand.length
    // 兄弟の効果の続きとして p1 の draw 1 フレームを先に積む
    pushResumeFrames(s, [{ kind: "action", selfInstanceId: null, actorPid: "p1", action: { type: "draw", count: 1 }, effectId: "sibling-effect" }])
    const seq = { type: "sequence", actions: [{ type: "removeCores", from: ["spirit"], side: "own", target: "self", to: "trash", count: 1 }, { type: "destroy", count: 1 }] } as EffectAction
    resolveAction(s, "p1", host, seq)
    if (interactive) {
        assert(s.pendingChoice?.braveKeep?.instanceId === brave.instanceId, "対話：効果の後に、残すかを聞く")
        assert(s.players.p2.hand.length === handP2, "対話：分離の確認の前には、破壊時の誘発はまだ解決していない")
        assert(s.players.p1.hand.length === handP1, "対話：分離の確認の前には、兄弟のドローもまだ解決していない")
        act(s, "p1", { type: "resolveChoice", option: "残す" })
        const jugglerIdx = s.log.findIndex((l) => l.includes("ユウキは1枚ドローした"))
        const siblingIdx = s.log.findIndex((l) => l.includes("アキラは1枚ドローした"))
        assert(jugglerIdx !== -1 && siblingIdx !== -1 && jugglerIdx < siblingIdx, "対話：分離の答えの後に、ジャグラーの破壊時ドローが兄弟のドローより先に解決した")
    } else {
        assert(s.players.p2.hand.length === handP2 + 1, "非対話：破壊時の誘発が出口で解決して 1 枚ドローした")
        assert(s.players.p1.hand.length === handP1, "非対話：兄弟のフレームはまだ積まれたまま（再開は選択応答から）")
        assert(s.resumeStack.some((f) => f.kind === "action" && f.effectId === "sibling-effect"), "非対話：兄弟のフレームが再開スタックに残っている")
    }
    assert(holds(host) === 0 && s.players.p1.field.spirits.some((x) => x.instanceId === brave.instanceId), `${interactive ? "対話" : "非対話"}：分離してスピリット状態で残る`)
    assert(s.players.p2.trashCards.includes(SHADOW), `${interactive ? "対話" : "非対話"}：ジャグラーはトラッシュへ`)
}

console.log("=== 6. マジックの効果で分離の確認が立っても、答えの後にそのマジックの派生が「マジックを使用したとき」の誘発より先に解決する（PR #886 レビュー指摘） ===")
for (const interactive of [true, false]) {
    const s = game(`magic-${interactive}`)
    s.interactiveTargets = interactive
    const host = put(s, "p1", OROCHI, 3) // Lv2 で
    const brave = combine(s, "p1", host, FESKINA)
    const land = createInstance(LAND, s.turn, 0)
    s.players.p1.field.nexuses.push(land)
    const apu = put(s, "p1", APU, 1) // Lv1
    refreshLevelAsOverrides(s)
    const reserve0 = s.players.p1.reserve // 20
    // p2 がポイズンシュートを使い、ホストのコアを 1 個外す（Lv1 へ。合体条件が崩れる＋大地の誘発が溜まる）
    resolveMagic(s, "p2", POISON, "flash", host.instanceId)
    if (interactive) {
        assert(s.pendingChoice?.braveKeep?.instanceId === brave.instanceId, "対話：マジックの後に、残すかを聞く")
        assert(s.players.p1.reserve === reserve0 + 1, "対話：分離の確認の前には、大地の誘発はまだ解決していない（外れたコアぶんだけ）")
        assert(apu.cores === 1, "対話：分離の確認の前には、アプカリールの誘発はまだ解決していない")
        act(s, "p1", { type: "resolveChoice", option: "残す" })
    }
    const landIdx = s.log.findIndex((l) => l.includes("極光の大地：ボイドからコア1個を自分のリザーブに置いた"))
    const apuIdx = s.log.findIndex((l) => l.includes("海人アプカリールに置いた"))
    assert(landIdx !== -1 && apuIdx !== -1 && landIdx < apuIdx, `${interactive ? "対話" : "非対話"}：大地の誘発がアプカリールの誘発より先に解決した`)
    // 外れたコア +1、大地 +1、残す支払い -1 で、最終的には +1
    assert(s.players.p1.reserve === reserve0 + 1, `${interactive ? "対話" : "非対話"}：リザーブは外れたコア＋大地−残す支払い`)
    assert(apu.cores === 2, `${interactive ? "対話" : "非対話"}：アプカリールにコアが 1 個置かれた`)
    assert(holds(host) === 0 && s.players.p1.field.spirits.some((x) => x.instanceId === brave.instanceId), `${interactive ? "対話" : "非対話"}：分離してスピリット状態で残る`)
}

console.log("すべてのチェックに合格しました 🎉（part1300）")
