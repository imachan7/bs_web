// smoke パート2321（【音速】の再支払いで置くコアをフィールドから出せる。#2538・Q1026・Q1028）
// 番号は依頼の part2292 が main で使用済みのため 2321 に変更した
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const RABBIT = "BS51-031" // 音獣エイトーンラビット（緑・コスト3・軽減緑・【音速】）
const CROWN = "BS39-023" // 辛騎士クラウン・クレイン（緑・コスト5・召喚前疲労で軽減）
const DANTALION = "BS18-014" // 冥司書ダンタリアン（紫・コスト4・デッキ破棄で疲労を防ぐ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ALTAR = "SD02-013" // 転召の祭壇（相手のコスト3以下【転召】なし召喚に+1余分コスト）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RABBIT).name === "音獣エイトーンラビット" && getCard(RABBIT).cost === 3, "BS51-031")
    assert(getCard(CROWN).name === "辛騎士クラウン・クレイン" && getCard(CROWN).cost === 5, "BS39-023")
    assert(getCard(DANTALION).name === "冥司書ダンタリアン" && getCard(DANTALION).cost === 4, "BS18-014")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002")
    assert(getCard(ALTAR).name === "転召の祭壇", "SD02-013")
}

// 【音速】＋召喚前疲労の実カードの組み合わせはまだ無い（クラウン・クレインの対象は効果名に「神速」を
// 含むカード）。再支払いの経路を通すため、対象の語だけ一時的に「音速」に替える
const crownPrelude = getCard(CROWN).effects.find((e) => e.id === "BS39-023-e1") as unknown as { pick: { keywordNameContains: string } }
const originalPick = crownPrelude.pick.keywordNameContains
crownPrelude.pick.keywordNameContains = "音速"

function game(seed: string, interactive: boolean): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.soulCore = { zone: "removed" }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// クラウン・クレイン（緑シンボル1）で軽減を見込んで【音速】召喚を宣言し、
// 相手がダンタリアンで疲労を防ぐところまで進める。防がれると召喚コストは2（3−緑1）に戻る
function declareAndPrevent(s: GameState, fieldPay: number, surcharge = false) {
    const crown = putSpirit(s, "p1", CROWN, 1)
    const field = putSpirit(s, "p1", VANILLA, 5)
    const dantalion = putSpirit(s, "p2", DANTALION, 1)
    const attacker = putSpirit(s, "p2", VANILLA, 1)
    if (surcharge) {
        const altar = createInstance(ALTAR, s.turn, 1)
        s.players.p2.field.nexuses.push(altar)
        refreshLevelAsOverrides(s)
    }
    s.players.p1.hand = [RABBIT]
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言が通る")
    if (s.priorityPlayer !== "p1") assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "優先権を p1 へ")
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "BS51-031-e2" },
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown.instanceId, instanceIds: [dantalion.instanceId] }],
        paySources: [{ instanceId: field.instanceId, count: fieldPay }],
    })
    assert(err === null, `【音速】召喚の宣言が通る（${err ?? ""}）`)
    if (s.interactiveTargets) {
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.options?.includes("支払う") === true, "疲労を防ぐ確認が p2 に出る")
        assert(handleAction(s, "p2", { type: "resolveChoice", option: "支払う" }) === null, "p2 が支払って疲労を防ぐ")
        assert(dantalion.isRested === false, "ダンタリアンは疲労していない")
    }
    return { crown, field, dantalion, attacker }
}

function finishSummonTrigger(s: GameState, targetId: string): void {
    for (let i = 0; i < 4 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: targetId }) === null, "召喚時効果の対象を選ぶ")
        } else if (pc.options !== undefined && pc.options.length > 0) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }) === null, "選択に答える")
        } else {
            break
        }
    }
}

try {
    console.log("=== 1. リザーブが召喚コストちょうど・フィールドに余り：置くコアをフィールドから出して召喚できる（Q1026） ===")
    {
        const s = game("onsoku-repay-field-place", true)
        s.players.p1.reserve = 2 // 召喚コスト2ちょうど。置くコア1はフィールドから
        const { field, dantalion } = declareAndPrevent(s, 1)
        assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.effectCostPay?.need === 2, "軽減0のコスト2で支払い選び直しが出る")
        assert(s.pendingChoice?.effectCostPay?.fieldCapByOption?.[0] === 1, "フィールド上限は置くコア1まで")
        assert(s.pendingChoice?.effectCostPay?.reserveOnly === undefined, "リザーブ限定にはならない")
        const err = handleAction(s, "p1", {
            type: "resolveChoice",
            option: s.pendingChoice!.options![0]!,
            paySources: [{ instanceId: field.instanceId, count: 1 }],
        })
        assert(err === null, `置くコアをフィールドから払って再支払いできる（${err ?? ""}）`)
        const rabbit = s.players.p1.field.spirits.find((sp) => sp.cardId === RABBIT)
        assert(rabbit !== undefined && rabbit.cores === 1, "エイトーンラビットがコア1個で召喚された")
        assert(field.cores === 4 && s.players.p1.reserve === 0, `フィールド-1・リザーブは召喚コスト2で0（場=${field.cores} 予=${s.players.p1.reserve}）`)
        finishSummonTrigger(s, dantalion.instanceId)
        assert(s.pendingChoice === null, "召喚時効果まで完了する")
    }

    console.log("=== 2. リザーブが召喚コストに足りない：フィールドのコアでは召喚コストを払えず召喚できない ===")
    {
        const s = game("onsoku-repay-field-short", true)
        s.players.p1.reserve = 1 // 召喚コスト2に1足りない。フィールドには5個ある
        const { field } = declareAndPrevent(s, 1)
        assert(s.pendingChoice === null, "払えないので支払い選び直しは出ない")
        assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === RABBIT) && s.players.p1.hand.includes(RABBIT), "召喚されず手札に残る")
        assert(s.players.p1.reserve === 1 && field.cores === 5, "自分のコアは変わらない")
        assert(s.log.some((l) => l.includes("召喚できなかった")), "召喚できなかったことがログに残る")
    }

    console.log("=== 3. 余分コストがある場合：置くコア＋余分コストまでフィールドから払える（Q1028） ===")
    {
        const s = game("onsoku-repay-surcharge", true)
        s.players.p1.reserve = 2 // 召喚コスト分2。余分1＋置くコア1はフィールドから
        const { field, dantalion } = declareAndPrevent(s, 2, true)
        assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.effectCostPay?.need === 3, "余分込みコスト3で支払い選び直しが出る")
        assert(s.pendingChoice?.effectCostPay?.fieldCapByOption?.[0] === 2, "フィールド上限は置くコア1＋余分1＝2")
        const err = handleAction(s, "p1", {
            type: "resolveChoice",
            option: s.pendingChoice!.options![0]!,
            paySources: [{ instanceId: field.instanceId, count: 2 }],
        })
        assert(err === null, `余分コストと置くコアをフィールドから払える（${err ?? ""}）`)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RABBIT && sp.cores === 1), "召喚された")
        assert(field.cores === 3 && s.players.p1.reserve === 0, `フィールド-2・リザーブ0（場=${field.cores} 予=${s.players.p1.reserve}）`)
        finishSummonTrigger(s, dantalion.instanceId)
    }

    console.log("=== 4. 上限を超えるフィールド支払いは拒否され、正しい支払いでは通る ===")
    {
        const s = game("onsoku-repay-over-cap", true)
        s.players.p1.reserve = 2
        const { field, dantalion } = declareAndPrevent(s, 1)
        const option = s.pendingChoice!.options![0]!
        const errOver = handleAction(s, "p1", {
            type: "resolveChoice",
            option,
            paySources: [{ instanceId: field.instanceId, count: 2 }],
        })
        assert(errOver !== null, "置くコア1を超えるフィールド2個の指定は拒否")
        assert(s.pendingChoice?.pid === "p1" && field.cores === 5, "拒否されても支払い待ちは残り盤面は動かない")
        const err = handleAction(s, "p1", {
            type: "resolveChoice",
            option,
            paySources: [{ instanceId: field.instanceId, count: 1 }],
        })
        assert(err === null, `上限内の支払いでは通る（${err ?? ""}）`)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RABBIT), "召喚された")
        finishSummonTrigger(s, dantalion.instanceId)
    }

    console.log("=== 5. 非対話でも同じ：自動の再支払いで置くコアをフィールドから出す ===")
    {
        const s = game("onsoku-repay-auto", false)
        s.players.p1.reserve = 2
        const { field } = declareAndPrevent(s, 1)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RABBIT && sp.cores === 1), "非対話でも召喚される")
        assert(field.cores === 4 && s.players.p1.reserve === 0, `フィールド-1・リザーブ0（場=${field.cores} 予=${s.players.p1.reserve}）`)
    }
} finally {
    crownPrelude.pick.keywordNameContains = originalPick
}

console.log("すべてのチェックに合格しました 🎉（part2321）")
