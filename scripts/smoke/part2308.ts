// smoke パート2308（BS51-027 バロン・ド・レスタック将軍：セット中バーストのフラッシュ発動 flashActivate／
// placeCores orTrash。#2552・G51-4／G51-5・Q8063／Q1165）
// 創界神ディオニュソス（BS51-X09）はまだ未実装なので、名前だけ差し替えた偽の創界神ネクサスで代用する
import { act, assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardInstance } from "../../server/src/type"
import { CARD_DB, viewFor } from "../../server/src/logic/GameState"
import { validateActivateSetBurst } from "../../server/src/logic/flashBurstAction"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { flashSetBurstDenial } from "../../shared/rules/flashBurst"

const BARON = "BS51-027" // 冥府貴族バロン・ド・レスタック将軍（紫・コスト6）
const DIONYSUS = "TEST-DIONYSUS" // 創界神ディオニュソス（偽。BS51-X09 未実装のため）
const GW_BASE = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BURST_BAN = "BSC20-009" // 甲蛾忍トビカゲ（Lv2・自分のアタックステップ・[ソウルコア]で相手はバーストを発動できない）

console.log("=== 前提: カードの機械確認 ===")
{
    const baron = getCard(BARON)
    assert(baron.name === "冥府貴族バロン・ド・レスタック将軍" && baron.cost === 6, "BS51-027")
    const burst = baron.effects.find((e) => e.kind === "burst")
    assert(burst?.kind === "burst" && burst.event === "ownLifeDamaged" && burst.flashActivate?.turn === "opponent", "BS51-027 はライフ減少後バースト＋相手アタックステップのフラッシュ発動")
    assert(getCard(GW_BASE).name === "創界神アポローン", "BS44-X07")
    assert(getCard(VANILLA).name === "ロクケラトプス", "BS01-002")
    const ban = getCard(BURST_BAN)
    assert(ban.name === "甲蛾忍トビカゲ" && ban.levels.some((l) => l.level === 2 && l.cores === 3), "BSC20-009")
}
CARD_DB.set(DIONYSUS, { ...getCard(GW_BASE), name: "創界神ディオニュソス", effects: [], cardId: DIONYSUS } as never)

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = true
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

function putDionysus(s: GameState, cores: number): CardInstance {
    const inst = createInstance(DIONYSUS, s.turn, cores)
    s.players.p1.field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 相手（p2）のアタック宣言でフラッシュに入り、優先権を p1 へ渡す。p1 はバロンをセット中
function enterOpponentAttackFlash(s: GameState, attackerCores = 2): CardInstance {
    s.players.p1.burst = BARON
    s.players.p1.burstSet = true
    s.turnPlayer = "p2"
    s.phase = "attack"
    const atk = putSpirit(s, "p2", VANILLA, attackerCores)
    assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言が成立する")
    assert(s.isFlashTiming, "アタック宣言後はフラッシュタイミング")
    if (s.priorityPlayer !== "p1") {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュパスで優先権を渡す")
    }
    assert(s.priorityPlayer === "p1", "優先権が防御側にある")
    return atk
}

// 選択待ちに答える。option はラベル、target は instanceId
function answer(s: GameState, pid: PlayerId, choice: { option: string } | { instanceId: string }): void {
    assert(s.pendingChoice !== null && s.pendingChoice !== undefined, `選択待ちがある (${JSON.stringify(choice)})`)
    // 召喚の置くコア選択は画面の支払いシートが placeSoulCoreFromReserve:false を明示して送る形に合わせる
    const extra = "option" in choice && /^コア\d+個（Lv\d+）$/.test(choice.option) ? { placeSoulCoreFromReserve: false } : {}
    const err = handleAction(s, pid, { type: "resolveChoice", ...choice, ...extra })
    // 配信（両視点の view 生成）でも落ちないこと。相手視点にセット中バーストの中身が漏れないことも見る
    viewFor(s, { kind: "player", pid: "p1" })
    viewFor(s, { kind: "player", pid: "p2" })
    assert(err === null, `選択に答えられる (${JSON.stringify(choice)}: ${String(err)})`)
}

// 残りの選択待ちを、答える順（target の instanceId 列・option ラベル列）で答え切る。
// 列の先頭が候補に無ければ候補の先頭で答え、列は消費しない（召喚のコア数選択など）
function drainChoices(s: GameState, pid: PlayerId, targets: string[], options: string[]): void {
    const targetQueue = [...targets]
    const optionQueue = [...options]
    let guard = 0
    while (s.pendingChoice && guard++ < 30) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const planned = optionQueue[0] !== undefined && (pc.options ?? []).includes(optionQueue[0]) ? optionQueue.shift() : undefined
            const label = planned ?? pc.options?.[0]
            assert(label !== undefined, `選択肢がある (${pc.prompt})`)
            answer(s, pid, { option: label! })
        } else {
            const planned = targetQueue[0] !== undefined && (pc.candidates ?? []).includes(targetQueue[0]) ? targetQueue.shift() : undefined
            const id = planned ?? pc.candidates?.[0]
            assert(id !== undefined, `対象候補がある (${pc.prompt})`)
            answer(s, pid, { instanceId: id! })
        }
    }
    assert(!s.pendingChoice, "選択待ちが残らない")
}

try {
    console.log("=== 1. 正常系：ライフ減少なしで発動、コア3個ボイド、消滅2体でスピリット/トラッシュ振り分け、最後に召喚 ===")
    {
        const s = game("baron-flash")
        const dio = putDionysus(s, 3)
        const own = putSpirit(s, "p1", VANILLA, 1)
        const own2 = putSpirit(s, "p1", VANILLA, 1)
        const a = putSpirit(s, "p2", VANILLA, 1)
        const b = putSpirit(s, "p2", VANILLA, 1)
        const atk = enterOpponentAttackFlash(s, 2)
        const lifeBefore = s.players.p1.life
        const trashBefore = s.players.p1.trashCores
        assert(validateActivateSetBurst(s, "p1") === null, "1: サーバー検証で発動できる")
        assert(flashSetBurstDenial(s, "p1") === null, "1: 共有判定でも発動できる（画面ボタンと同じ判定）")
        assert(enumerateLegalMoves(s, "p1").some((m) => m.action.type === "activateSetBurst"), "1: AI 合法手にも発動が出る")
        const opponentView = viewFor(s, { kind: "player", pid: "p2" })
        assert(opponentView.players.p1.burst === null && opponentView.players.p1.burstSet, "1: 相手視点ではセット中バーストの中身が伏せられている")
        assert(!JSON.stringify(opponentView).includes(BARON), "1: 相手視点の配信にカードIDが入らない")
        assert(handleAction(s, "p1", { type: "activateSetBurst" }) === null, "1: フラッシュで発動できる")
        // コア除去の振り分け：a・b を消滅させ、3個目はアタッカーから。
        // 置き先にスピリットを選んだあとは対象選択で中断し、残り1個の置き先選択へ戻ることも見る
        drainChoices(s, "p1", [a.instanceId, b.instanceId, own2.instanceId], ["自分のスピリットに置く", "自分のトラッシュに置く"])
        assert(s.players.p1.life === lifeBefore, "1: ライフは減っていない")
        assert(dio.cores === 0, `1: ディオニュソスのコア3個がボイドへ (残=${dio.cores})`)
        assert(!s.players.p2.field.spirits.includes(a) && !s.players.p2.field.spirits.includes(b), "1: 相手スピリット2体が消滅した")
        assert(atk.cores === 1, `1: アタッカーのコアは1個残る (実=${atk.cores})`)
        assert(own.cores === 1 && own2.cores === 2, `1: 消滅1体ぶんは選んだ自分のスピリットへ (実=${own.cores}/${own2.cores})`)
        assert(s.players.p1.trashCores === trashBefore + 1, `1: 消滅もう1体ぶんは自分のトラッシュへ (実=${s.players.p1.trashCores})`)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BARON), "1: 最後にバロンが召喚された")
        assert(s.players.p1.burst === null && !s.players.p1.burstSet, "1: セット中バーストは無くなった")
        assert(s.priorityPlayer === "p2", "1: 優先権は相手へ移った")
    }

    console.log("=== 2. 同名の創界神2体でコアを分担できる（Q1165） ===")
    {
        const s = game("baron-flash-spread")
        const dio1 = putDionysus(s, 2)
        const dio2 = putDionysus(s, 2)
        const atk = enterOpponentAttackFlash(s, 4)
        assert(handleAction(s, "p1", { type: "activateSetBurst" }) === null, "2: 合計3個あれば発動できる")
        drainChoices(s, "p1", [dio1.instanceId, dio2.instanceId, atk.instanceId], ["自分のトラッシュに置く"])
        assert(dio1.cores + dio2.cores === 1, `2: 2体から合計3個をボイドへ (残=${dio1.cores}+${dio2.cores})`)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BARON), "2: バロンが召喚された")
    }

    console.log("=== 3. コア2個では発動できない ===")
    {
        const s = game("baron-flash-short")
        const dio = putDionysus(s, 2)
        enterOpponentAttackFlash(s)
        assert(validateActivateSetBurst(s, "p1") !== null, "3: 検証で弾かれる")
        assert(handleAction(s, "p1", { type: "activateSetBurst" }) !== null, "3: 発動できない")
        assert(dio.cores === 2, "3: コアは減らない")
        assert(s.players.p1.burst === BARON, "3: バーストはセット中のまま")
    }

    console.log("=== 4. 自分のアタックステップでは発動できない ===")
    {
        const s = game("baron-flash-own-turn")
        const dio = putDionysus(s, 3)
        s.players.p1.burst = BARON
        s.players.p1.burstSet = true
        s.turnPlayer = "p1"
        s.phase = "attack"
        const atk = putSpirit(s, "p1", VANILLA, 2)
        assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "4: 自分のアタック宣言")
        if (s.priorityPlayer !== "p1") handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(s.priorityPlayer === "p1", "4: 優先権は自分にある")
        assert(handleAction(s, "p1", { type: "activateSetBurst" }) !== null, "4: 自分のアタックステップでは発動できない")
        assert(dio.cores === 3, "4: コアは減らない")
    }

    console.log("=== 5. 「バーストを発動できない」間は無視できず、コアも支払わせない ===")
    {
        const s = game("baron-flash-blocked")
        const dio = putDionysus(s, 3)
        const ban = putSpirit(s, "p2", BURST_BAN, 3) // Lv2
        ban.soulCoreOn = true
        s.players.p2.soulCore = { zone: "instance", instanceId: ban.instanceId }
        refreshLevelAsOverrides(s)
        enterOpponentAttackFlash(s)
        const denial = validateActivateSetBurst(s, "p1")
        assert(denial !== null && denial.includes("発動できない"), `5: 発動できない判定 (${String(denial)})`)
        assert(handleAction(s, "p1", { type: "activateSetBurst" }) !== null, "5: 発動できない")
        assert(dio.cores === 3, "5: コアは減らない（支払わせない）")
        assert(s.players.p1.burst === BARON, "5: バーストはセット中のまま")
    }

    console.log("=== 6. 消滅がなければコアを置かない ===")
    {
        const s = game("baron-flash-no-vanish")
        putDionysus(s, 3)
        const own = putSpirit(s, "p1", VANILLA, 1)
        const other = putSpirit(s, "p2", VANILLA, 3)
        const atk = enterOpponentAttackFlash(s, 3)
        const trashBefore = s.players.p1.trashCores
        assert(handleAction(s, "p1", { type: "activateSetBurst" }) === null, "6: 発動できる")
        drainChoices(s, "p1", [other.instanceId, atk.instanceId, other.instanceId], ["自分のスピリットに置く", "自分のトラッシュに置く"])
        assert(own.cores === 1, `6: 自分のスピリットにコアは置かれない (実=${own.cores})`)
        assert(s.players.p1.trashCores === trashBefore, "6: トラッシュにも置かれない")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BARON), "6: バロンは召喚される")
    }

    console.log("=== 7. 自分のスピリットがいなければトラッシュへ置く（聞かれない） ===")
    {
        const s = game("baron-flash-no-own-spirit")
        putDionysus(s, 3)
        const a = putSpirit(s, "p2", VANILLA, 1)
        const atk = enterOpponentAttackFlash(s, 3)
        const trashBefore = s.players.p1.trashCores
        assert(handleAction(s, "p1", { type: "activateSetBurst" }) === null, "7: 発動できる")
        // 置き先の選択肢が出たら drainChoices が先頭（スピリット）を選んでしまうので、出ていないことを先に見る
        drainChoices(s, "p1", [a.instanceId, atk.instanceId], [])
        assert(s.players.p1.trashCores === trashBefore + 1, `7: 消滅1体ぶんがトラッシュへ (実=${s.players.p1.trashCores})`)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BARON), "7: バロンは召喚される")
    }

    console.log("=== 8. 通常のライフ減少後バーストも従来通り（フラッシュ発動コストは払わない） ===")
    {
        const s = game("baron-normal-burst")
        const dio = putDionysus(s, 3)
        const a = putSpirit(s, "p2", VANILLA, 1)
        s.players.p1.burst = BARON
        s.players.p1.burstSet = true
        s.turnPlayer = "p2"
        s.phase = "attack"
        const atk = putSpirit(s, "p2", VANILLA, 3)
        act(s, "p2", { type: "attack", instanceId: atk.instanceId })
        let guard = 0
        while (s.battle && s.isFlashTiming && guard++ < 5) act(s, s.priorityPlayer, { type: "pass" })
        act(s, "p1", { type: "takeLife" })
        assert(s.pendingChoice?.burstActivate?.cardId === BARON, "8: ライフ減少後にバースト発動の確認が出る")
        answer(s, "p1", { option: s.pendingChoice!.options?.[0] ?? "発動する" })
        drainChoices(s, "p1", [a.instanceId, atk.instanceId], ["自分のトラッシュに置く"])
        assert(dio.cores === 3, `8: ディオニュソスのコアは減らない (実=${dio.cores})`)
        assert(!s.players.p2.field.spirits.includes(a), "8: 相手スピリットが消滅した")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BARON), "8: バロンが召喚された")
    }
    console.log("=== 9. 相手メインステップ・優先権が相手にある間は発動できない ===")
    {
        const s = game("baron-flash-not-flash")
        const dio = putDionysus(s, 3)
        s.players.p1.burst = BARON
        s.players.p1.burstSet = true
        s.turnPlayer = "p2"
        s.phase = "main"
        s.priorityPlayer = "p1"
        assert(handleAction(s, "p1", { type: "activateSetBurst" }) !== null, "9: 相手メインステップでは発動できない")
        enterOpponentAttackFlash(s)
        s.priorityPlayer = "p2"
        assert(handleAction(s, "p1", { type: "activateSetBurst" }) !== null, "9: 優先権が相手にある間は発動できない")
        assert(dio.cores === 3, "9: コアは減らない")
        assert(s.players.p1.burst === BARON, "9: バーストはセット中のまま")
    }
} finally {
    CARD_DB.delete(DIONYSUS)
}

console.log("すべてのチェックに合格しました 🎉（part2308）")
