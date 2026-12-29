// smoke パート2214（BS49-X07 銀河星剣グランシャリオ・BS49-X09 創界神クリシュナ。Q20696〜Q20701・Q23014）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { countSymbols, isTenshin } from "../../shared/rules"
import { braveCombineCandidates } from "../../shared/summon"
import { unpayableReasonShared } from "../../shared/rules/payResolve"
import { unpayableReason } from "../../server/src/logic/actions/pay"

setCardLookup(getCard)

const X07 = "BS49-X07" // 銀河星剣グランシャリオ（赤白・コスト4・神話/神装/光導）
const X09 = "BS49-X09" // 創界神クリシュナ（白・コスト2・創界神/インディーダ）

const GW_LILIA = "BS48-XX02" // 創界神リリア（光導・創界神ネクサス）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（非光導・創界神ネクサス）
const KODO_C7 = "BS49-10thX01" // 金牛龍神ドラゴニック・タウラスX（光導・コスト7・スピリット）
const NON_KODO_C5 = "BS02-022" // 魔界侯爵コキュートス（非光導・コスト5・スピリット）
const KORYU_C6 = "BS49-X04" // 神撃甲龍ジャガンナート（甲竜・コスト6・スピリット）
const KORYU_C3 = "BS49-040" // ゴッドシーカー コル・ハープル（甲竜・コスト3・スピリット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const NORMAL_BRAVE = "BS10-061" // 通常ブレイヴ（ベース用）
const NORMAL_BURST = "SD06-007" // 英雄龍ロード・ドラゴン（通常バースト）
const IMMUNE_BURST = "BS43-071" // 選ばれし探索者アレックス（効果を受けないバースト・Q20699）
const WHITE_CARD = "BS49-040" // 白軽減確認用

const T_KODO_C4 = "TEST-P2214-KODO-C4" // 光導・コスト4・BP4000（Q20701）
const T_BRAVE_C3 = "TEST-P2214-BRAVE-C3" // コスト3・通常ブレイヴ（Q20701）
const T_GW_KODO_TENSHIN = "TEST-P2214-GW-KODO-TENSHIN" // 光導・【転神】持ち創界神（Q20700）
const T_KORYU_C2 = "TEST-P2214-KORYU-C2" // 甲竜・コスト2・スピリット（X09神託対象外）

const TEST_IDS = [T_KODO_C4, T_BRAVE_C3, T_GW_KODO_TENSHIN, T_KORYU_C2]

function registerTestCards(): void {
    const baseVanilla = getCard(VANILLA)
    CARD_DB.set(T_KODO_C4, {
        ...baseVanilla,
        cardId: T_KODO_C4,
        name: "テスト光導コスト4",
        colors: ["red"],
        cost: 4,
        family: ["光導"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        effects: [],
    })
    const baseBrave = getCard(NORMAL_BRAVE)
    CARD_DB.set(T_BRAVE_C3, {
        ...baseBrave,
        cardId: T_BRAVE_C3,
        name: "テストコスト3ブレイヴ",
        colors: ["red"],
        cost: 3,
        family: ["神装"],
        braveKind: "normal",
        braveCondition: { minCost: 0 },
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        symbol: ["red"],
        effects: [],
    } as CardData)
    const baseLilia = getCard(GW_LILIA)
    CARD_DB.set(T_GW_KODO_TENSHIN, {
        ...baseLilia,
        cardId: T_GW_KODO_TENSHIN,
        name: "テスト光導転神創界神",
        family: ["創界神", "光導"],
        effects: [
            {
                id: "TEST-P2214-GW-TENSHIN-e1",
                kind: "activated",
                keyword: "tenshin",
                timing: "flash",
                phaseTurn: { phase: "attack", turn: "own" },
                levels: [1, 2],
                action: {
                    type: "pay",
                    cost: { type: "grandwalkerCores", count: 1 },
                    then: { type: "tenshin", bp: 3000, until: "battle" },
                },
            },
        ],
    })
    CARD_DB.set(T_KORYU_C2, {
        ...baseVanilla,
        cardId: T_KORYU_C2,
        name: "テスト甲竜コスト2",
        colors: ["white"],
        cost: 2,
        family: ["甲竜"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        effects: [],
    })
}

function cleanupTestCards(): void {
    for (const id of TEST_IDS) CARD_DB.delete(id)
}

function makeState(phase: "main" | "attack", active: PlayerId): GameState {
    const s = createGame("p2214-" + phase + "-" + active, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = active
    s.priorityPlayer = active
    s.phase = phase
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const b = createInstance(braveCardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

function resolveAllChoices(s: GameState, accept = true): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        const pc = s.pendingChoice
        const pid = pc.pid
        if (!accept && pc.optional) {
            assert(handleAction(s, pid, { type: "resolveChoice" }) === null, "resolveChoice skip")
            continue
        }
        if (pc.kind === "option") {
            const opt = pc.options?.[0]
            assert(handleAction(s, pid, opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" }) === null, "resolveChoice option")
        } else if (pc.kind === "target") {
            const cand = pc.candidates[0]
            assert(handleAction(s, pid, cand !== undefined ? { type: "resolveChoice", instanceId: cand } : { type: "resolveChoice" }) === null, "resolveChoice target")
        } else if (pc.kind === "card") {
            const idx = pc.cardIndices?.[0] ?? 0
            assert(handleAction(s, pid, { type: "resolveChoice", cardIndex: idx }) === null, "resolveChoice card")
        } else {
            assert(handleAction(s, pid, { type: "resolveChoice" }) === null, "resolveChoice fallback")
        }
    }
}

registerTestCards()
try {
    console.log("=== 前提: カードの機械確認 ===")
    {
        const x07 = getCard(X07)
        assert(x07.name === "銀河星剣グランシャリオ", "BS49-X07 名前")
        assert(x07.effects.map((e) => e.id).join(",") === "BS49-X07-e1,BS49-X07-e2a,BS49-X07-e2b", "BS49-X07 効果ID")

        const x09 = getCard(X09)
        assert(x09.name === "創界神クリシュナ", "BS49-X09 名前")
        assert(x09.oracle !== undefined && x09.oracle.targets.length === 2, "BS49-X09 oracle 2系統")
        assert(x09.effects.map((e) => e.id).join(",") === "BS49-X09-e1,BS49-X09-e2,BS49-X09-e3", "BS49-X09 効果ID")
    }

    console.log("=== 1. BS49-X07 合体条件 ===")
    {
        const s = makeState("main", "p1")
        const spC4 = putSpirit(s, "p1", T_KODO_C4, 1)
        const spC1 = putSpirit(s, "p1", VANILLA, 1)
        const gwKodo = putGw(s, "p1", GW_LILIA, 0)
        const gwOther = putGw(s, "p1", GW_APOLLO, 0)
        const cands = braveCombineCandidates(s, "p1", X07)
        assert(cands.includes(spC4.instanceId), "X07: コスト4以上スピリットに合体可")
        assert(!cands.includes(spC1.instanceId), "X07: コスト3以下スピリットには合体不可")
        assert(cands.includes(gwKodo.instanceId), "X07: 光導の創界神に合体可")
        assert(!cands.includes(gwOther.instanceId), "X07: 非光導の創界神には合体不可")
    }

    console.log("=== 2. BS49-X07-e1 【スピリット合体中】【界放：1】（スピリット合体・Q20699） ===")
    {
        // 働く：相手の通常バーストあり＋自分の創界神にコアあり
        const s = makeState("attack", "p1")
        const host = putSpirit(s, "p1", KODO_C7, 1)
        combineBrave(s, "p1", host, X07)
        const gw = putGw(s, "p1", GW_LILIA, 2)
        placeBurst(s, "p2", NORMAL_BURST)
        assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "X07-e1: アタック宣言")
        resolveAllChoices(s, true)
        assert(gw.cores === 1, `X07-e1: 創界神からコア1個移動（実値=${gw.cores}）`)
        assert(host.cores === 2, `X07-e1: 合体スピリットにコア1個追加（実値=${host.cores}）`)
        assert(s.players.p2.burst === null, "X07-e1: 相手のバーストが破棄された")
        assert(s.players.p2.trashCards.includes(NORMAL_BURST), "X07-e1: 破棄したバーストがトラッシュにある")
    }
    {
        // 動かない1（Q20699）：相手バーストが無いときはコアを置くこともできない
        const s = makeState("attack", "p1")
        const host = putSpirit(s, "p1", KODO_C7, 1)
        combineBrave(s, "p1", host, X07)
        const gw = putGw(s, "p1", GW_LILIA, 2)
        assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "X07-e1(バースト無): アタック宣言")
        resolveAllChoices(s, true)
        assert(gw.cores === 2, `X07-e1(Q20699): バースト無しならコアを置けない（gw.cores=${gw.cores}）`)
        assert(host.cores === 1, `X07-e1(Q20699): 合体スピリットのコアも増えない（host.cores=${host.cores}）`)
    }
    {
        // 動かない2（Q20699）：相手バーストが効果を受けない（BS43-071 アレックス）ときはコアを置くこともできない
        const s = makeState("attack", "p1")
        const host = putSpirit(s, "p1", KODO_C7, 1)
        combineBrave(s, "p1", host, X07)
        const gw = putGw(s, "p1", GW_LILIA, 2)
        placeBurst(s, "p2", IMMUNE_BURST)
        const discardAct = { type: "discard" as const, from: "burst" as const, side: "opponent" as const, count: 1 }
        const x07Data = getCard(X07)
        assert(unpayableReason(s, "p1", host, discardAct, x07Data.colors, x07Data.type) !== null, "Q20699: server unpayableReason はアレックスに対して不可")
        assert(unpayableReasonShared(s, "p1", host, discardAct, x07Data.colors, x07Data.type) !== null, "Q20699: shared unpayableReasonShared も完全盤面では不可")
        // クライアント側（相手バーストの中身を隠した盤面）では burstSet のみを見て選択可能とする
        const masked = {
            ...s,
            you: "p1" as const,
            players: {
                ...s.players,
                p2: { ...s.players.p2, burst: undefined as unknown as string | null, burstSet: true },
            },
        }
        assert(unpayableReasonShared(masked, "p1", host, discardAct, x07Data.colors, x07Data.type) === null, "Q20699: 相手バースト秘匿状態の shared は選択可能（中身を渡さない）")
        assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "X07-e1(アレックス): アタック宣言")
        resolveAllChoices(s, true)
        assert(gw.cores === 2, `X07-e1(Q20699): 耐性バースト時はコアを置けない（gw.cores=${gw.cores}）`)
        assert(host.cores === 1, `X07-e1(Q20699): 合体スピリットのコアも増えない（host.cores=${host.cores}）`)
        assert(s.players.p2.burst === IMMUNE_BURST, "X07-e1(Q20699): アレックスは破棄されない")
    }

    console.log("=== 3. BS49-X07-e1 【転神】中の創界神合体（Q20700） ===")
    {
        // 働く（Q20700）：【転神】中の創界神がX07合体でアタック→「他の」創界神からコア1個置いて相手バースト破棄
        const s = makeState("attack", "p1")
        const hostGw = putGw(s, "p1", T_GW_KODO_TENSHIN, 3)
        combineBrave(s, "p1", hostGw, X07)
        const otherGw = putGw(s, "p1", GW_APOLLO, 2)
        placeBurst(s, "p2", NORMAL_BURST)
        // 先にダミーアタックでフラッシュを開かず、直接アタックステップのフラッシュで転神させるため、1回バトル用の補助スピリットは不要。
        // まず別スピリットでフラッシュを開かずに転神状態を検証するため、1回別スピリットでアタック→フラッシュで転神→バトル終了ではなく、
        // 転神はそのバトルの間なので、相手アタックではない自分のアタック前に転神できるタイミング：
        // 自分のアタックステップ開始前ではなく、ここでは直接 tenshin を付与した実状態（【転神】中の創界神）でアタックを検証する
        hostGw.tenshin = { bp: 3000, until: "battle" }
        refreshLevelAsOverrides(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: hostGw.instanceId }) === null, "X07-e1(Q20700): 転神中の創界神でアタック宣言")
        resolveAllChoices(s, true)
        assert(otherGw.cores === 1, `X07-e1(Q20700): 他の創界神からコア1個移動（otherGw.cores=${otherGw.cores}）`)
        assert(hostGw.cores === 4, `X07-e1(Q20700): 転神中の創界神にコア1個追加（hostGw.cores=${hostGw.cores}）`)
        assert(s.players.p2.burst === null, "X07-e1(Q20700): 相手バーストを破棄した")
    }
    {
        // 動かない（Q20700 excludeSelf）：他の創界神が無く、自分自身のコアしかないときは置けない
        const s = makeState("attack", "p1")
        const hostGw = putGw(s, "p1", T_GW_KODO_TENSHIN, 3)
        combineBrave(s, "p1", hostGw, X07)
        placeBurst(s, "p2", NORMAL_BURST)
        hostGw.tenshin = { bp: 3000, until: "battle" }
        refreshLevelAsOverrides(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: hostGw.instanceId }) === null, "X07-e1(Q20700 自分のみ): アタック宣言")
        resolveAllChoices(s, true)
        assert(hostGw.cores === 3, `X07-e1(Q20700): 自分自身からはコアを置けない（hostGw.cores=${hostGw.cores}）`)
        assert(s.players.p2.burst === NORMAL_BURST, "X07-e1(Q20700): 相手バーストは残る")
    }

    console.log("=== 4. BS49-X07-e2a & e2b 【ネクサス合体中】【神域】（Q20701・重複不可・コア数・相手ターン） ===")
    {
        // 働く：光導創界神（コア4個）に合体＋自分のアタックステップ
        const s = makeState("attack", "p1")
        const gw = putGw(s, "p1", GW_LILIA, 4)
        combineBrave(s, "p1", gw, X07)
        const kodo5 = putSpirit(s, "p1", KODO_C7, 1) // 本来のコスト7・光導（Lv1 BP7000）
        const kodo4 = putSpirit(s, "p1", T_KODO_C4, 1) // 本来のコスト4・光導（Lv1 BP4000）
        combineBrave(s, "p1", kodo4, T_BRAVE_C3) // コスト3ブレイヴ合体で合計コスト7（Q20701：本来のコスト4なので対象外）
        const nonKodo5 = putSpirit(s, "p1", NON_KODO_C5, 1) // 非光導・コスト5
        refreshLevelAsOverrides(s)

        const baseBpKodo5 = getCard(KODO_C7).levels[0]!.bp
        assert(effectiveBp(s, "p1", kodo5) === baseBpKodo5 + 5000, `X07-e2a: コスト5以上光導はBP+5000（実値=${effectiveBp(s, "p1", kodo5)}）`)
        assert((kodo5.symbolsAddedContinuous ?? []).filter((c) => c === "red").length === 1, "X07-e2b: コスト5以上光導に赤シンボル+1")

        // Q20701: コスト4光導＋コスト3ブレイヴ（合計コスト7）は対象外
        assert(effectiveBp(s, "p1", kodo4) === 4000 + 3000, `X07-e2a(Q20701): 本来のコスト4+ブレイヴ3はBP+5000されない（実値=${effectiveBp(s, "p1", kodo4)}）`)
        assert((kodo4.symbolsAddedContinuous ?? []).length === 0, "X07-e2b(Q20701): 本来のコスト4+ブレイヴ3には赤シンボル追加されない")

        // 非光導コスト5は対象外
        const baseBpNonKodo = getCard(NON_KODO_C5).levels[0]!.bp
        assert(effectiveBp(s, "p1", nonKodo5) === baseBpNonKodo, "X07-e2a: 非光導はBP+5000されない")
        assert((nonKodo5.symbolsAddedContinuous ?? []).length === 0, "X07-e2b: 非光導には赤シンボル追加されない")

        // 重複不可：2枚目のX07を別の光導創界神（コア4個）に合体させても+5000/+1のまま
        const gw2 = putGw(s, "p1", GW_LILIA, 4)
        combineBrave(s, "p1", gw2, X07)
        assert(effectiveBp(s, "p1", kodo5) === baseBpKodo5 + 5000, "X07-e2a: 2枚あってもBP+5000は重複しない")
        assert((kodo5.symbolsAddedContinuous ?? []).filter((c) => c === "red").length === 1, "X07-e2b: 2枚あっても赤シンボル+1は重複しない")
    }
    {
        // 動かない：合体先の創界神がコア3個（別の創界神にコア5個あっても不可）
        const s = makeState("attack", "p1")
        const gw = putGw(s, "p1", GW_LILIA, 3)
        combineBrave(s, "p1", gw, X07)
        putGw(s, "p1", GW_APOLLO, 5)
        const kodo5 = putSpirit(s, "p1", KODO_C7, 1)
        refreshLevelAsOverrides(s)
        const baseBpKodo5 = getCard(KODO_C7).levels[0]!.bp
        assert(effectiveBp(s, "p1", kodo5) === baseBpKodo5, "X07-e2a: 合体先コア3個では効かない")
        assert((kodo5.symbolsAddedContinuous ?? []).length === 0, "X07-e2b: 合体先コア3個では効かない")
    }
    {
        // 動かない：相手のアタックステップ
        const s = makeState("attack", "p2")
        const gw = putGw(s, "p1", GW_LILIA, 4)
        combineBrave(s, "p1", gw, X07)
        const kodo5 = putSpirit(s, "p1", KODO_C7, 1)
        refreshLevelAsOverrides(s)
        const baseBpKodo5 = getCard(KODO_C7).levels[0]!.bp
        assert(effectiveBp(s, "p1", kodo5) === baseBpKodo5, "X07-e2a: 相手アタックステップでは効かない")
        assert((kodo5.symbolsAddedContinuous ?? []).length === 0, "X07-e2b: 相手アタックステップでは効かない")
    }
    {
        // 動かない：スピリット合体中（コア4個以上あってもネクサス合体中限定）
        const s = makeState("attack", "p1")
        const host = putSpirit(s, "p1", KODO_C7, 5)
        combineBrave(s, "p1", host, X07)
        const kodo5 = putSpirit(s, "p1", KODO_C7, 1)
        refreshLevelAsOverrides(s)
        const baseBpKodo5 = getCard(KODO_C7).levels[0]!.bp
        assert(effectiveBp(s, "p1", kodo5) === baseBpKodo5, "X07-e2a: スピリット合体中では効かない")
        assert((kodo5.symbolsAddedContinuous ?? []).length === 0, "X07-e2b: スピリット合体中では効かない")
    }

    console.log("=== 5. BS49-X09 《神託》・e1（白シンボル扱い） ===")
    {
        // e1 働く：Lv1/Lv2 で白シンボルとして扱う
        const s = makeState("main", "p1")
        const gw = putGw(s, "p1", X09, 0)
        assert(countSymbols(s.players.p1, ["white"], true, false, getCard(WHITE_CARD)) === 1, "X09-e1: Lv1で白軽減シンボル1")
        assert(countSymbols(s.players.p1, ["red"], true, false, getCard(VANILLA)) === 0, "X09-e1: 赤軽減シンボルにはならない")
        gw.cores = 3
        refreshLevelAsOverrides(s)
        assert(countSymbols(s.players.p1, ["white"], true, false, getCard(WHITE_CARD)) === 1, "X09-e1: Lv2でも白軽減シンボル1")
    }
    {
        // 《神託》：甲竜コスト3以上スピリット＆白神装ブレイヴで乗る／甲竜コスト2では乗らない
        const s = makeState("main", "p1")
        const gw = putGw(s, "p1", X09, 0)
        s.players.p1.hand = [KORYU_C3, X07, T_KORYU_C2]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "X09神託: 甲竜コスト3召喚")
        resolveAllChoices(s, true)
        assert(gw.cores === 1, `X09神託: 甲竜コスト3召喚でコア+1（実値=${gw.cores}）`)

        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "X09神託: 白・神装ブレイヴ召喚")
        resolveAllChoices(s, true)
        assert(gw.cores === 2, `X09神託: 白・神装ブレイヴ召喚でコア+1（実値=${gw.cores}）`)

        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "X09神託: 甲竜コスト2召喚")
        resolveAllChoices(s, true)
        assert(gw.cores === 2, `X09神託: 甲竜コスト2ではコアが増えない（実値=${gw.cores}）`)
    }

    console.log("=== 6. BS49-X09-e2 【転神：2】（相手アタックステップ・ブロック・バトル終了後復帰） ===")
    {
        // 働く：相手アタックステップのフラッシュで転神→ブロック宣言→バトル終了で元に戻る
        const s = makeState("attack", "p2")
        const gw = putGw(s, "p1", X09, 2)
        const foe = putSpirit(s, "p2", VANILLA, 1) // BP1000
        assert(handleAction(s, "p2", { type: "attack", instanceId: foe.instanceId }) === null, "X09-e2: 相手アタック宣言")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS49-X09-e2" }) === null, "X09-e2: 【転神：2】発揮成功")
        assert(gw.cores === 0, "X09-e2: コア2個をボイドに置いた")
        assert(isTenshin(gw), "X09-e2: 転神状態になった")
        assert(effectiveBp(s, "p1", gw) === 3000, `X09-e2: BP3000（実値=${effectiveBp(s, "p1", gw)}）`)
        // フラッシュ①を両方パスしてブロックステップへ
        assert(handleAction(s, "p2", { type: "pass" }) === null, "X09-e2: 相手パス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "X09-e2: 自分パス")
        // 転神中のクリシュナでブロックできる
        assert(handleAction(s, "p1", { type: "block", instanceId: gw.instanceId }) === null, "X09-e2: 転神中のクリシュナでブロック宣言できる")
        assert(gw.isRested === true, "X09-e2: ブロックで疲労した")
        // フラッシュ②を両方パスしてバトル解決→バトル終了
        assert(handleAction(s, "p1", { type: "pass" }) === null, "X09-e2: ブロック後自分パス")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "X09-e2: ブロック後相手パス")
        assert(s.battle === null, "X09-e2: バトルが終了した")
        assert(!isTenshin(gw), "X09-e2: バトル終了後に転神が解けて元に戻った")
        assert(s.players.p2.field.spirits.length === 0, "X09-e2: BP3000でBP1000を返り討ちにした")
    }
    {
        // 動かない：自分のアタックステップ／コア1個
        const sOwn = makeState("attack", "p1")
        const gwOwn = putGw(sOwn, "p1", X09, 3)
        const atk = putSpirit(sOwn, "p1", VANILLA, 1)
        assert(handleAction(sOwn, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "X09-e2(自ターン): アタック")
        assert(handleAction(sOwn, "p2", { type: "pass" }) === null, "X09-e2(自ターン): 相手パス")
        assert(handleAction(sOwn, "p1", { type: "activateAbility", instanceId: gwOwn.instanceId, effectId: "BS49-X09-e2" }) !== null, "X09-e2: 自分のアタックステップでは使えない")

        const sLow = makeState("attack", "p2")
        const gwLow = putGw(sLow, "p1", X09, 1)
        const foe = putSpirit(sLow, "p2", VANILLA, 1)
        assert(handleAction(sLow, "p2", { type: "attack", instanceId: foe.instanceId }) === null, "X09-e2(コア1): 相手アタック")
        assert(handleAction(sLow, "p1", { type: "activateAbility", instanceId: gwLow.instanceId, effectId: "BS49-X09-e2" }) !== null, "X09-e2: コア1個では使えない")
    }

    console.log("=== 7. BS49-X09-e3 【神技：3】（このネクサス／転神中／甲竜スピリット回復・不可条件） ===")
    {
        // 働く1：疲労したこのネクサス自身を回復
        const s = makeState("attack", "p1")
        const gw = putGw(s, "p1", X09, 3, true) // Lv2・疲労
        const atk = putSpirit(s, "p1", VANILLA, 1)
        assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "X09-e3(自身): アタック")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "X09-e3(自身): 相手パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS49-X09-e3" }) === null, "X09-e3: 疲労した自身を回復できる")
        resolveAllChoices(s, true)
        assert(gw.cores === 0, "X09-e3: コア3個をボイドに置いた")
        assert(gw.isRested === false, "X09-e3: このネクサスが回復した")
    }
    {
        // 働く2：【転神】してブロックで疲労したこのネクサスを回復
        const s = makeState("attack", "p2")
        const gw = putGw(s, "p1", X09, 5) // 転神2 + 神技3 = 5個（転神後もLv2のコア3個残る）
        const foe = putSpirit(s, "p2", VANILLA, 1)
        assert(handleAction(s, "p2", { type: "attack", instanceId: foe.instanceId }) === null, "X09-e3(転神中): 相手アタック")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS49-X09-e2" }) === null, "X09-e3(転神中): 転神発揮")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "X09-e3(転神中): 相手パス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "X09-e3(転神中): 自分パス")
        assert(handleAction(s, "p1", { type: "block", instanceId: gw.instanceId }) === null, "X09-e3(転神中): 転神ブロック")
        assert(isTenshin(gw) && gw.isRested === true, "X09-e3(転神中): 転神＆疲労状態")
        // フラッシュ②で【神技：3】を使い転神中の自身を回復
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS49-X09-e3" }) === null, "X09-e3: 転神中の自身も回復できる")
        resolveAllChoices(s, true)
        assert(gw.cores === 0, "X09-e3(転神中): コア3個消費")
        assert(gw.isRested === false, "X09-e3(転神中): 転神中のクリシュナが回復した")
    }
    {
        // 働く3：系統「甲竜」の自分のスピリット1体を回復
        const s = makeState("attack", "p1")
        const gw = putGw(s, "p1", X09, 3, false) // 未疲労
        const koryu = putSpirit(s, "p1", KORYU_C6, 1, true) // 甲竜・疲労
        const atk = putSpirit(s, "p1", VANILLA, 1)
        assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "X09-e3(甲竜): アタック")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "X09-e3(甲竜): 相手パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS49-X09-e3" }) === null, "X09-e3: 甲竜スピリット回復発揮")
        resolveAllChoices(s, true)
        assert(gw.cores === 0, "X09-e3(甲竜): コア3個消費")
        assert(koryu.isRested === false, "X09-e3(甲竜): 甲竜スピリットが回復した")
    }
    {
        // 動かない1：このネクサスも甲竜スピリットも疲労していない（非甲竜スピリットだけ疲労）
        const s = makeState("attack", "p1")
        const gw = putGw(s, "p1", X09, 3, false)
        putSpirit(s, "p1", KORYU_C6, 1, false) // 未疲労の甲竜
        const atk = putSpirit(s, "p1", VANILLA, 1) // アタックで疲労する非甲竜
        assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "X09-e3(対象無): アタック")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "X09-e3(対象無): 相手パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS49-X09-e3" }) !== null, "X09-e3: どちらも疲労していなければ使えない")
    }
    {
        // 動かない2：Lv1（コア2個）では使えない
        const s = makeState("attack", "p1")
        const gw = putGw(s, "p1", X09, 2, true)
        const atk = putSpirit(s, "p1", VANILLA, 1)
        assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "X09-e3(Lv1): アタック")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "X09-e3(Lv1): 相手パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS49-X09-e3" }) !== null, "X09-e3: Lv1では使えない")
    }

    console.log("part2214 OK")
} finally {
    cleanupTestCards()
}
