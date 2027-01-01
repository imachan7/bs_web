// smoke パート2445（転醒編 BS54 u04：BS54-037・038・039・040・042・045・048・049・053・054）
import {
    act,
    assert,
    createGame,
    enableSoulCore,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    summary,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { addCount } from "../../server/src/logic/count"
import { effectiveBp } from "../../shared/rules/bp"
import { currentLevel } from "../../shared/rules/level"
import { instanceSymbolColors, instanceSymbolCount } from "../../shared/rules/symbols"
import type { CardData, Color } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const YELLOW_WORLD = "BS53-TX04" // 黄の世界（黄・起幻・転醒ネクサス）
const DEMETER_TEMPLE = "BS52-064" // デメテールの魔導神殿（黄・起幻・通常ネクサス）
const LUCIFELD = "BS53-X02" // 冥醒王ルシフェルド（紫・起幻/醒皇/冥主）
const LAKSHMI = "BS53-X09" // 創界神ラクシュミー（青・創界神ネクサス）
const VIHAAN = "BS53-056" // ゴッドシーカー WBS専属実況者ヴィハーン（青・WBS）

const C037 = "BS54-037" // 恐竜機プテラソニック
const C038 = "BS54-038" // エグザード・ギア
const C039 = "BS54-039" // 氷騎士グラフィーラ
const C040 = "BS54-040" // 氷空の要塞亀オーサ
const C042 = "BS54-042" // マカロンロン
const C045 = "BS54-045" // コブラン
const C048 = "BS54-048" // 古の魔女エルフィーリア
const C049 = "BS54-049" // センティコア
const C053 = "BS54-053" // 異海人ダイグソク
const C054 = "BS54-054" // WBS青のカリスマ アニク

// テスト用補助カード登録
function regCard(card: Partial<CardData> & { cardId: string; name: string; type: CardData["type"]; colors: Color[] }): string {
    const base = {
        cardId: card.cardId,
        name: card.name,
        type: card.type,
        colors: card.colors,
        cost: card.cost ?? 3,
        reduction: card.reduction ?? [],
        family: card.family ?? [],
        levels:
            card.levels ??
            (card.type === "ultimate"
                ? [{ level: 3, cores: 1, bp: 12000 }]
                : card.type === "nexus"
                    ? [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 2, bp: 0 }]
                    : [{ level: 1, cores: 1, bp: 4000 }, { level: 2, cores: 3, bp: 8000 }]),
        symbol: card.symbol ?? [card.colors[0]],
        flash: card.flash ?? false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: card.effects ?? [],
        ...(card.braveCondition !== undefined ? { braveCondition: card.braveCondition } : {}),
    } as CardData
    CARD_DB.set(card.cardId, base)
    return card.cardId
}

const T_BP5000 = regCard({
    cardId: "TEST-P2445-BP5K", name: "テストBP5000", type: "spirit", colors: ["red"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
})
const T_BP10000 = regCard({
    cardId: "TEST-P2445-BP10K", name: "テストBP10000", type: "spirit", colors: ["red"],
    levels: [{ level: 1, cores: 1, bp: 10000 }],
})
const T_BP15000 = regCard({
    cardId: "TEST-P2445-BP15K", name: "テストBP15000", type: "spirit", colors: ["red"],
    levels: [{ level: 1, cores: 1, bp: 15000 }],
})
const T_BP20000 = regCard({
    cardId: "TEST-P2445-BP20K", name: "テストBP20000", type: "spirit", colors: ["red"],
    levels: [{ level: 1, cores: 1, bp: 20000 }],
})
const T_ULT_BP10000 = regCard({
    cardId: "TEST-P2445-ULT10K", name: "テストアルティメット10K", type: "ultimate", colors: ["green"], cost: 6,
    levels: [{ level: 3, cores: 1, bp: 10000 }],
})
const T_ULT_ONSUMMON = regCard({
    cardId: "TEST-P2445-ULTSUM", name: "テスト召喚時U", type: "ultimate", colors: ["red"], cost: 6,
    levels: [{ level: 3, cores: 1, bp: 12000 }],
    effects: [{ id: "TEST-P2445-ULTSUM-e1", kind: "triggered", trigger: "onSummon", levels: [3], action: { type: "draw", count: 1 } }] as CardData["effects"],
})
const T_SP_ONSUMMON_LEAVE = regCard({
    cardId: "TEST-P2445-SPLEAVE", name: "テスト召喚時離脱時S", type: "spirit", colors: ["red"], cost: 2,
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    effects: [
        { id: "TEST-P2445-SPLEAVE-e1", kind: "triggered", trigger: "onSummon", levels: [1], action: { type: "draw", count: 1 } },
        { id: "TEST-P2445-SPLEAVE-e2", kind: "triggered", trigger: "onLeave", levels: [1], action: { type: "draw", count: 2 } },
    ] as CardData["effects"],
})
const T_SP_IMMUNE_WHITE = regCard({
    cardId: "TEST-P2445-IMMW", name: "テスト重装甲白", type: "spirit", colors: ["white"], cost: 3,
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    effects: [
        { id: "TEST-P2445-IMMW-e1", kind: "keyword", keyword: "heavyArmor", colors: ["white"], levels: [1] },
        { id: "TEST-P2445-IMMW-e2", kind: "triggered", trigger: "onSummon", levels: [1], action: { type: "draw", count: 1 } },
    ] as CardData["effects"],
})
const T_SP_CANT_RETURN = regCard({
    cardId: "TEST-P2445-NORET", name: "テストデッキ戻らない召喚時S", type: "spirit", colors: ["red"], cost: 2,
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    effects: [
        { id: "TEST-P2445-NORET-e1", kind: "triggered", trigger: "onSummon", levels: [1], action: { type: "timedEffect", target: "self", duration: "turn", content: [{ type: "effectUnbounceable", by: "opponent", to: ["hand", "deck"] }] } },
    ] as CardData["effects"],
})
const T_NEXUS_ONDEPLOY = regCard({
    cardId: "TEST-P2445-NEXDEP", name: "テスト配置時ネクサス", type: "nexus", colors: ["red"], cost: 2,
    effects: [
        { id: "TEST-P2445-NEXDEP-e1", kind: "triggered", trigger: "onDeploy", levels: [1, 2], action: { type: "draw", count: 1 } },
    ] as CardData["effects"],
})
const T_NEXUS_ATK_DRAW = regCard({
    cardId: "TEST-P2445-NEXATK", name: "テストアタックステップ開始ドローN", type: "nexus", colors: ["blue"], cost: 2,
    effects: [
        { id: "TEST-P2445-NEXATK-e1", kind: "step", step: "attack", turn: "own", levels: [1, 2], action: { type: "draw", count: 1 } },
    ] as CardData["effects"],
})
const T_YELLOW_COST2 = regCard({
    cardId: "TEST-P2445-YC2", name: "テスト黄コスト2", type: "spirit", colors: ["yellow"], cost: 2, family: ["起幻", "菓族"],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
})
const T_YELLOW_COST3 = regCard({
    cardId: "TEST-P2445-YC3", name: "テスト黄コスト3", type: "spirit", colors: ["yellow"], cost: 3, family: ["起幻", "菓族"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
})
const T_YELLOW_MULTI = regCard({
    cardId: "TEST-P2445-YM", name: "テスト黄赤多色起幻", type: "spirit", colors: ["yellow", "red"], cost: 2, family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
})
const T_YELLOW_NOKIGEN = regCard({
    cardId: "TEST-P2445-YNK", name: "テスト黄非起幻", type: "spirit", colors: ["yellow"], cost: 2, family: ["想獣"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
})
const T_NEXUS_YELLOW_NOKIGEN = regCard({
    cardId: "TEST-P2445-NYNK", name: "テスト黄非起幻ネクサス", type: "nexus", colors: ["yellow"], cost: 2, family: [],
})
const T_NEXUS_RED_KIGEN = regCard({
    cardId: "TEST-P2445-NRK", name: "テスト赤起幻ネクサス", type: "nexus", colors: ["red"], cost: 2, family: ["起幻"],
})
const T_BRAVE_HYOKI = regCard({
    cardId: "TEST-P2445-BHYO", name: "テスト氷姫ブレイヴ", type: "brave", colors: ["white"], cost: 4, family: ["氷姫"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveCondition: { minCost: 4 },
})
const T_WBS_SP = regCard({
    cardId: "TEST-P2445-WBS", name: "WBSテスト選手", type: "spirit", colors: ["blue"], cost: 3, family: ["闘神"],
    levels: [{ level: 1, cores: 1, bp: 3000 }, { level: 2, cores: 3, bp: 6000 }, { level: 3, cores: 5, bp: 10000 }],
})

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    s.turn = 2
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 10
        p.life = 5
        p.hand = []
        p.tegamoto = []
        p.trashCards = []
        p.excludedCards = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.count = 0
        p.burst = null
        p.burstSetThisTurn = false
    }
    return s
}

function advanceToAttack(s: GameState, pid: PlayerId): void {
    s.turnPlayer = pid
    s.priorityPlayer = pid
    s.phase = "main"
    act(s, pid, { type: "nextPhase" })
}

function finishFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.battle; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) break
    }
}

function endBattle(s: GameState): void {
    for (let i = 0; i < 10 && s.battle; i++) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) === null) continue
        const def: PlayerId = s.turnPlayer === "p1" ? "p2" : "p1"
        if (handleAction(s, def, { type: "takeLife" }) === null) continue
        break
    }
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: CardInstance): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

console.log("=== 0. BS54 u04 カード基本登録確認 ===")
{
    assert(getCard(C037).name === "恐竜機プテラソニック" && getCard(C037).cost === 6, "BS54-037 確認")
    assert(getCard(C038).name === "エグザード・ギア" && getCard(C038).cost === 7, "BS54-038 確認")
    assert(getCard(C039).name === "氷騎士グラフィーラ" && getCard(C039).cost === 7, "BS54-039 確認")
    assert(getCard(C040).name === "氷空の要塞亀オーサ" && getCard(C040).cost === 8, "BS54-040 確認")
    assert(getCard(C042).name === "マカロンロン" && getCard(C042).cost === 1, "BS54-042 確認")
    assert(getCard(C045).name === "コブラン" && getCard(C045).cost === 3, "BS54-045 確認")
    assert(getCard(C048).name === "古の魔女エルフィーリア" && getCard(C048).cost === 6, "BS54-048 確認")
    assert(getCard(C049).name === "センティコア" && getCard(C049).cost === 7, "BS54-049 確認")
    assert(getCard(C053).name === "異海人ダイグソク" && getCard(C053).cost === 3, "BS54-053 確認")
    assert(getCard(C054).name === "WBS青のカリスマ アニク" && getCard(C054).cost === 4, "BS54-054 確認")
}

console.log("=== 1. BS54-037 恐竜機プテラソニック（e1重装甲・e2対U耐性・e3白2＆C3回復） ===")
{
    // 1-a. e1（Q8512）：赤・紫・白の相手効果を受けない／緑の相手スピリット効果は受ける
    const s = game("p2445-037-arm")
    const ptera = putOnField(s, "p1", C037, 1) // Lv1
    const opp = putOnField(s, "p2", T_BP5000, 1)
    for (const col of ["red", "purple", "white"] as Color[]) {
        resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, [col], "spirit")
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === ptera.instanceId), `1-a(Q8512): 重装甲で相手の${col}スピリット効果を受けない`)
    }
    // 1-b. e2：全色の相手アルティメットの効果を受けない
    const oppUlt = putOnField(s, "p2", T_ULT_BP10000, 1) // 緑アルティメット
    resolveAction(s, "p2", oppUlt, { type: "destroy", count: 1 }, undefined, ["green"], "ultimate")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === ptera.instanceId), "1-b: 緑でも相手アルティメットの効果は受けない")
    // 緑スピリットの効果は受ける
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, ["green"], "spirit")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === ptera.instanceId), "1-b: 相手の緑スピリット効果は受ける")

    // 1-c. e3（動く）：Lv2・カウント3以上でアタック時、白シンボル2つ（2点）＆ターン1回回復、2回目は回復しない
    const s2 = game("p2445-037-e3")
    const ptera2 = putOnField(s2, "p1", C037, 2) // Lv2
    addCount(s2, "p1", 3)
    advanceToAttack(s2, "p1")
    assert(act(s2, "p1", { type: "attack", instanceId: ptera2.instanceId }) === null, "1-c: 初回アタック")
    assert(!ptera2.isRested, "1-c: Lv2・カウント3以上の初回アタック時に回復する")
    assert(instanceSymbolCount(ptera2) === 2 && instanceSymbolColors(ptera2).every((c) => c === "white"), "1-c: Lv2アタック中は白シンボル2つ")
    endBattle(s2)
    assert(s2.players.p2.life === 3, `1-c: 白シンボル2つで2点ダメージ (life=${s2.players.p2.life})`)
    // 同ターン2回目アタック：回復しないが白シンボル2つにはなる
    assert(act(s2, "p1", { type: "attack", instanceId: ptera2.instanceId }) === null, "1-c: 2回目アタック")
    assert(ptera2.isRested, "1-c: 同ターン2回目アタックでは回復しない")
    assert(instanceSymbolCount(ptera2) === 2, "1-c: 2回目アタック中も白シンボル2つ")
    endBattle(s2)
    assert(s2.players.p2.life === 1, `1-c: 2回目も2点ダメージ (life=${s2.players.p2.life})`)

    // 1-d. e3（動かない）：カウント2以下では回復せず枠も消費しない／Lv1では1シンボルのまま
    const s3 = game("p2445-037-c2")
    const ptera3 = putOnField(s3, "p1", C037, 2) // Lv2
    addCount(s3, "p1", 2)
    advanceToAttack(s3, "p1")
    assert(act(s3, "p1", { type: "attack", instanceId: ptera3.instanceId }) === null, "1-d: カウント2アタック")
    assert(ptera3.isRested, "1-d: カウント2以下では回復しない")
    assert(instanceSymbolCount(ptera3) === 2, "1-d: カウント2以下でも白シンボル2つにはなる")
    endBattle(s3)
    // 回復させてカウント3にしてから再アタック → 枠未消費なので回復する
    ptera3.isRested = false
    addCount(s3, "p1", 1)
    assert(act(s3, "p1", { type: "attack", instanceId: ptera3.instanceId }) === null, "1-d: カウント3後アタック")
    assert(!ptera3.isRested, "1-d: カウント2以下で消費していないためカウント3後のアタックで回復する")

    const s4 = game("p2445-037-lv1")
    const ptera4 = putOnField(s4, "p1", C037, 1) // Lv1
    addCount(s4, "p1", 3)
    advanceToAttack(s4, "p1")
    assert(act(s4, "p1", { type: "attack", instanceId: ptera4.instanceId }) === null, "1-d: Lv1アタック")
    endBattle(s4)
    assert(ptera4.isRested && s4.players.p2.life === 4, "1-d: Lv1ではシンボル1つのまま・回復もしない")
}

console.log("=== 2. BS54-038 エグザード・ギア（e1バースト Q8513〜Q8516・e2a/e2b回復＆コア+1） ===")
{
    // 2-a. e1（動く・Q8513/Q8514）：相手スピリット召喚時発揮後、離脱時効果持ちを無効化してデッキ下＋無償召喚
    const s = game("p2445-038-e1")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p1.burst = C038
    s.players.p2.hand = [T_SP_ONSUMMON_LEAVE]
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "2-a: 相手スピリット召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C038), "2-a(Q8513): バーストでエグザード・ギアが無償召喚された")
    assert(!s.players.p2.field.spirits.some((x) => x.cardId === T_SP_ONSUMMON_LEAVE), "2-a: 相手スピリットがデッキ下に戻った")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === T_SP_ONSUMMON_LEAVE, "2-a: デッキの一番下にある")
    // 召喚時の1ドローは通ったが、離脱時2ドローは無効化されている
    assert(s.players.p2.hand.length === 1, `2-a(Q8514): 効果無効化により離脱時2ドローは発揮しない (hand=${s.players.p2.hand.length})`)

    // 2-b. e1（動く）：相手アルティメット召喚時発揮後でも発動
    const sU = game("p2445-038-e1u")
    sU.turnPlayer = "p2"
    sU.priorityPlayer = "p2"
    sU.players.p1.burst = C038
    sU.players.p2.hand = [T_ULT_ONSUMMON]
    assert(act(sU, "p2", { type: "summon", handIndex: 0 }) === null, "2-b: 相手アルティメット召喚")
    assert(sU.players.p1.field.spirits.some((x) => x.cardId === C038), "2-b: 相手アルティメット召喚時でも発動し無償召喚")
    assert(!sU.players.p2.field.ultimates.some((x) => x.cardId === T_ULT_ONSUMMON), "2-b: 相手アルティメットもデッキ下に戻った")

    // 2-c. e1（動かない・Q8515）：白耐性持ちは効果無効化もデッキ下戻しもできない（自身は無償召喚される）
    const sImm = game("p2445-038-q8515")
    sImm.turnPlayer = "p2"
    sImm.priorityPlayer = "p2"
    sImm.players.p1.burst = C038
    sImm.players.p2.hand = [T_SP_IMMUNE_WHITE]
    assert(act(sImm, "p2", { type: "summon", handIndex: 0 }) === null, "2-c: 重装甲白スピリット召喚")
    assert(sImm.players.p2.field.spirits.some((x) => x.cardId === T_SP_IMMUNE_WHITE), "2-c(Q8515): 重装甲白を持つ相手は無効化もデッキ戻しもされない")
    assert(sImm.players.p1.field.spirits.some((x) => x.cardId === C038), "2-c: 戻せなくてもエグザード・ギア自身は無償召喚される")

    // 2-d. e1（動かない・Q8516）：既に発揮済みの「このターンの間デッキに戻らない」持続効果が効いている相手は戻せない
    const sNoRet = game("p2445-038-q8516")
    sNoRet.turnPlayer = "p2"
    sNoRet.priorityPlayer = "p2"
    sNoRet.players.p1.burst = C038
    sNoRet.players.p2.hand = [T_SP_CANT_RETURN]
    assert(act(sNoRet, "p2", { type: "summon", handIndex: 0 }) === null, "2-d: デッキ戻らない持続効果付きスピリット召喚")
    assert(sNoRet.players.p2.field.spirits.some((x) => x.cardId === T_SP_CANT_RETURN), "2-d(Q8516): 既に発揮済みのデッキ戻らない持続効果は無効化できず戻らない")
    assert(sNoRet.players.p1.field.spirits.some((x) => x.cardId === C038), "2-d: 自身は無償召喚される")

    // 2-e. e2a（動く・アタック時）＋ターン1回制限
    const sAtk = game("p2445-038-e2a")
    const gear = putOnField(sAtk, "p1", C038, 2) // Lv2
    addCount(sAtk, "p1", 1)
    advanceToAttack(sAtk, "p1")
    assert(act(sAtk, "p1", { type: "attack", instanceId: gear.instanceId }) === null, "2-e: Lv2アタック")
    assert(!gear.isRested, "2-e: Lv2アタック時に回復する")
    assert(gear.cores === 3, `2-e: カウント1以上でボイドからコア+1 (cores=${gear.cores})`)
    endBattle(sAtk)
    // 同ターン2回目アタックでは不発
    assert(act(sAtk, "p1", { type: "attack", instanceId: gear.instanceId }) === null, "2-e: 同ターン2回目アタック")
    assert(gear.isRested && gear.cores === 3, "2-e: 同ターン2回目は回復もコア+1も不発")

    // 2-f. e2b（動く・ブロック時）＋カウント0ではコア+1なし／Lv1では不発
    const sBlk = game("p2445-038-e2b")
    const gearB = putOnField(sBlk, "p2", C038, 2) // Lv2
    addCount(sBlk, "p2", 1)
    const atkP1 = putOnField(sBlk, "p1", T_BP5000, 1)
    advanceToAttack(sBlk, "p1")
    assert(act(sBlk, "p1", { type: "attack", instanceId: atkP1.instanceId }) === null, "2-f: p1アタック")
    finishFlash(sBlk)
    assert(act(sBlk, "p2", { type: "block", instanceId: gearB.instanceId }) === null, "2-f: p2 Lv2ブロック")
    assert(!gearB.isRested && gearB.cores === 3, `2-f: Lv2ブロック時に回復＋カウント1以上でコア+1 (rested=${gearB.isRested}, cores=${gearB.cores})`)

    const sC0 = game("p2445-038-c0")
    const gearC0 = putOnField(sC0, "p1", C038, 2) // Lv2, カウント0
    advanceToAttack(sC0, "p1")
    assert(act(sC0, "p1", { type: "attack", instanceId: gearC0.instanceId }) === null, "2-f: カウント0アタック")
    assert(!gearC0.isRested && gearC0.cores === 2, "2-f: カウント0では回復はするがボイドからコアは増えない")

    const sLv1 = game("p2445-038-lv1")
    const gearLv1 = putOnField(sLv1, "p1", C038, 1) // Lv1
    addCount(sLv1, "p1", 1)
    advanceToAttack(sLv1, "p1")
    assert(act(sLv1, "p1", { type: "attack", instanceId: gearLv1.instanceId }) === null, "2-f: Lv1アタック")
    assert(gearLv1.isRested && gearLv1.cores === 1, "2-f: Lv1では回復もコア+1も不発")
}

console.log("=== 3. BS54-039 氷騎士グラフィーラ（e1重装甲・e2a/e2bコア移動回復・e3デッキ下） ===")
{
    // 3-a. e1（Q8517）：紫・黄・青の相手効果を受けない／赤・アルティメットの効果は受ける
    const s = game("p2445-039-e1")
    const gra = putOnField(s, "p1", C039, 1)
    const opp = putOnField(s, "p2", T_BP5000, 1)
    for (const col of ["purple", "yellow", "blue"] as Color[]) {
        resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, [col], "spirit")
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === gra.instanceId), `3-a(Q8517): 重装甲で相手の${col}効果を受けない`)
    }
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === gra.instanceId), "3-a: 相手の赤効果は受ける")

    // 3-b. e2a（動く）＋e3（動く）：Lv2アタック時に相手Uデッキ下＆他醒皇へコア1個移して回復（回数制限なし）
    const s2 = game("p2445-039-e23")
    const gra2 = putOnField(s2, "p1", C039, 3) // Lv2(コア2必要→3個)
    const ally = putOnField(s2, "p1", LUCIFELD, 1) // 醒皇
    const oppUlt = putOnField(s2, "p2", T_ULT_BP10000, 1)
    advanceToAttack(s2, "p1")
    assert(act(s2, "p1", { type: "attack", instanceId: gra2.instanceId }) === null, "3-b: Lv2アタック")
    assert(!s2.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "3-b: Lv2アタック時に相手アルティメット1体をデッキ下へ")
    assert(!gra2.isRested && gra2.cores === 2 && ally.cores === 2, `3-b: コア1個を醒皇へ移して回復 (gra=${gra2.cores}, ally=${ally.cores})`)
    endBattle(s2)
    // 同ターン2回目アタックも回復できる（回数制限なし）
    assert(act(s2, "p1", { type: "attack", instanceId: gra2.instanceId }) === null, "3-b: 2回目アタック")
    assert(!gra2.isRested && gra2.cores === 1 && ally.cores === 3, "3-b: 回数制限なく2回目もコアを移して回復")
    endBattle(s2)

    // コア1個から移すと消滅して回復しない（対話で払うを選択して確認）
    const sVan = game("p2445-039-vanish", true)
    const graV = putOnField(sVan, "p1", C039, 1) // コア1個（Lv1）
    const allyV = putOnField(sVan, "p1", LUCIFELD, 1)
    advanceToAttack(sVan, "p1")
    assert(act(sVan, "p1", { type: "attack", instanceId: graV.instanceId }) === null, "3-b: コア1個アタック")
    if (sVan.pendingChoice?.kind === "option") {
        handleAction(sVan, "p1", { type: "resolveChoice", option: sVan.pendingChoice.options![0]! })
    }
    assert(!sVan.players.p1.field.spirits.some((x) => x.instanceId === graV.instanceId) && allyV.cores === 2, "3-b: コア1個から移すと消滅して回復しない")

    // 3-c. e2b（ブロック時）：ブロック時にもコア移動で回復、e3はブロック時不発
    const sBlk = game("p2445-039-e2b")
    const graB = putOnField(sBlk, "p2", C039, 3) // Lv2
    const allyB = putOnField(sBlk, "p2", LUCIFELD, 1)
    const oppAtk = putOnField(sBlk, "p1", T_BP5000, 1)
    const oppOther = putOnField(sBlk, "p1", T_BP10000, 1)
    advanceToAttack(sBlk, "p1")
    assert(act(sBlk, "p1", { type: "attack", instanceId: oppAtk.instanceId }) === null, "3-c: p1アタック")
    finishFlash(sBlk)
    assert(act(sBlk, "p2", { type: "block", instanceId: graB.instanceId }) === null, "3-c: p2ブロック")
    assert(!graB.isRested && allyB.cores === 2, "3-c: ブロック時にコア1個を移して回復")
    assert(sBlk.players.p1.field.spirits.some((x) => x.instanceId === oppOther.instanceId), "3-c: e3デッキ下戻しはブロック時不発")

    // 3-d. e2動かない（他対象なし）＆e3動かない（Lv1）
    const sNo = game("p2445-039-no")
    const graN = putOnField(sNo, "p1", C039, 1) // Lv1、他に氷姫/醒皇なし
    const oppN = putOnField(sNo, "p2", T_BP5000, 1)
    advanceToAttack(sNo, "p1")
    assert(act(sNo, "p1", { type: "attack", instanceId: graN.instanceId }) === null, "3-d: Lv1単独アタック")
    assert(graN.isRested, "3-d: 他に氷姫/醒皇がいなければ回復しない")
    assert(sNo.players.p2.field.spirits.some((x) => x.instanceId === oppN.instanceId), "3-d: Lv1アタック時ではe3デッキ下戻しは不発")
}

console.log("=== 4. BS54-040 氷空の要塞亀オーサ（e1a/e1b 3枚オープン無償召喚・e2重装甲Lv2） ===")
{
    // 4-a. e1a（召喚時・動く）：3枚オープンし氷姫スピリット1体無償召喚・残り2枚破棄
    const s = game("p2445-040-e1a")
    s.players.p1.hand = [C040]
    s.players.p1.deck = [VANILLA, C039, T_BRAVE_HYOKI, ...Array.from({ length: 20 }, () => VANILLA)]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "4-a: オーサ召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C039), "4-a: 召喚時3枚オープンから氷姫スピリットを無償召喚")
    assert(s.players.p1.trashCards.includes(VANILLA) && s.players.p1.trashCards.includes(T_BRAVE_HYOKI), "4-a: 残り2枚（ブレイヴ含む）は破棄される")

    // 4-b. e1b（アタック時・動く）：3枚オープンから醒皇スピリットを無償召喚
    const s2 = game("p2445-040-e1b")
    const osa = putOnField(s2, "p1", C040, 2) // Lv2
    s2.players.p1.deck = [LUCIFELD, VANILLA, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    advanceToAttack(s2, "p1")
    assert(act(s2, "p1", { type: "attack", instanceId: osa.instanceId }) === null, "4-b: オーサアタック")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === LUCIFELD), "4-b: アタック時3枚オープンから醒皇スピリットを無償召喚")
    assert(s2.players.p1.trashCards.length === 2, "4-b: 残り2枚は破棄")

    // 4-c. e1（対話：オープン辞退／召喚辞退）
    const sDecl = game("p2445-040-decl", true)
    const osaD = putOnField(sDecl, "p1", C040, 1)
    sDecl.players.p1.deck = [C039, VANILLA, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    const deckBefore = sDecl.players.p1.deck.length
    advanceToAttack(sDecl, "p1")
    assert(act(sDecl, "p1", { type: "attack", instanceId: osaD.instanceId }) === null, "4-c: 対話アタック")
    assert(sDecl.pendingChoice !== null, "4-c: 任意のオープン確認が出る")
    assert(handleAction(sDecl, "p1", { type: "resolveChoice" }) === null, "4-c: オープンを断る")
    assert(sDecl.players.p1.deck.length === deckBefore, "4-c: オープンを断ればデッキは減らない")

    const sNoSum = game("p2445-040-nosum", true)
    const osaN = putOnField(sNoSum, "p1", C040, 1)
    sNoSum.players.p1.deck = [C039, VANILLA, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    advanceToAttack(sNoSum, "p1")
    assert(act(sNoSum, "p1", { type: "attack", instanceId: osaN.instanceId }) === null, "4-c: 召喚辞退アタック")
    assert(sNoSum.pendingChoice?.kind === "option", "4-c: オープン確認")
    assert(handleAction(sNoSum, "p1", { type: "resolveChoice", option: sNoSum.pendingChoice!.options![0]! }) === null, "4-c: オープンする")
    assert(sNoSum.pendingChoice !== null, "4-c: オープン後の召喚選択が出る")
    assert(handleAction(sNoSum, "p1", { type: "resolveChoice" }) === null, "4-c: 召喚を断る")
    assert(!sNoSum.players.p1.field.spirits.some((x) => x.cardId === C039) && sNoSum.players.p1.trashCards.length === 3, "4-c: 召喚を断れば3枚すべて破棄")

    // 4-d. e2（Q8518）：Lv2で赤/紫/白/青耐性／Lv1や緑・黄・アルティメット効果は受ける
    const sArm = game("p2445-040-arm")
    const osa2 = putOnField(sArm, "p1", C040, 2) // Lv2
    const opp = putOnField(sArm, "p2", T_BP5000, 1)
    for (const col of ["red", "purple", "white", "blue"] as Color[]) {
        resolveAction(sArm, "p2", opp, { type: "destroy", count: 1 }, undefined, [col], "spirit")
        assert(sArm.players.p1.field.spirits.some((x) => x.instanceId === osa2.instanceId), `4-d(Q8518): Lv2で相手の${col}効果を受けない`)
    }
    resolveAction(sArm, "p2", opp, { type: "destroy", count: 1 }, undefined, ["green"], "spirit")
    assert(!sArm.players.p1.field.spirits.some((x) => x.instanceId === osa2.instanceId), "4-d: Lv2でも緑効果は受ける")
    const osa1 = putOnField(sArm, "p1", C040, 1) // Lv1
    resolveAction(sArm, "p2", opp, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(!sArm.players.p1.field.spirits.some((x) => x.instanceId === osa1.instanceId), "4-d: Lv1では赤効果を受ける")
}

console.log("=== 5. BS54-042 マカロンロン（e1a/e1b手札5以下耐性＆シンボル0・e2同名ターン1固定1コスト召喚 Q8521） ===")
{
    // 5-a. e1a/e1b（動く／動かない）：手札5枚以下で全マカロンロンが耐性＋シンボル0、6枚以上で解除
    const s = game("p2445-042-e1")
    const m1 = putOnField(s, "p1", C042, 1)
    const m2 = putOnField(s, "p1", C042, 2)
    const other = putOnField(s, "p1", T_YELLOW_COST2, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 5枚
    assert(instanceSymbolCount(m1) === 0 && instanceSymbolCount(m2) === 0, "5-a: 手札5枚以下で場の全マカロンロンがシンボル0")
    assert(instanceSymbolCount(other) === 1, "5-a: 他名スピリットのシンボルは0にならない")
    const opp = putOnField(s, "p2", T_BP5000, 1)
    resolveAction(s, "p2", opp, { type: "destroy", all: true }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === m1.instanceId) && s.players.p1.field.spirits.some((x) => x.instanceId === m2.instanceId), "5-a: 手札5枚以下で全マカロンロンが相手効果を受けない")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === other.instanceId), "5-a: 他名スピリットは相手効果で破壊される")
    // 手札6枚で解除（ドローアクションで6枚目を引き常時効果を再計算）
    resolveAction(s, "p1", m1, { type: "draw", count: 1 }, undefined, ["yellow"], "spirit")
    assert(instanceSymbolCount(m1) === 1 && instanceSymbolCount(m2) === 1, "5-a: 手札6枚以上でシンボル1に戻る")
    resolveAction(s, "p2", opp, { type: "destroy", all: true }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.length === 0, "5-a: 手札6枚以上で耐性が切れ相手効果で破壊される")

    // 5-b. e2（動く＆Q8521）：Lv2アタックステップ開始時、コスト2以下黄Sを固定1コスト召喚・2体いても同名ターン1回
    const s2 = game("p2445-042-e2")
    putOnField(s2, "p1", C042, 2) // Lv2（1体目）
    putOnField(s2, "p1", C042, 2) // Lv2（2体目）
    s2.players.p1.hand = [T_YELLOW_COST2, T_YELLOW_COST2, T_YELLOW_COST3, VANILLA]
    s2.players.p1.reserve = 10
    advanceToAttack(s2, "p1")
    const summonedY2 = s2.players.p1.field.spirits.filter((x) => x.cardId === T_YELLOW_COST2)
    assert(summonedY2.length === 1, `5-b(Q8521): 場に2体いて���同名ターン1回のため1体だけ召喚 (count=${summonedY2.length})`)
    // 固定1コスト支払い＋維持コア1個＝計2コア減少
    assert(s2.players.p1.reserve === 8, `5-b: 固定1コスト＋維持1コアでリザーブ2減少 (reserve=${s2.players.p1.reserve})`)

    // 5-c. e2（動かない）：コスト3以上や黄以外・Lv1では召喚不可
    const s3 = game("p2445-042-no")
    putOnField(s3, "p1", C042, 2) // Lv2
    s3.players.p1.hand = [T_YELLOW_COST3, VANILLA]
    advanceToAttack(s3, "p1")
    assert(s3.players.p1.field.spirits.length === 1, "5-c: コスト3以上や黄以外のスピリットは召喚できない")
}

console.log("=== 6. BS54-045 コブラン（e1相手による破壊時トラッシュ起幻黄ネクサス回収） ===")
{
    // 6-a. 動く：相手の効果破壊で起幻・黄ネクサスを回収（非起幻や赤起幻は対象外）
    const s = game("p2445-045-opp")
    putOnField(s, "p1", C045, 1)
    s.players.p1.trashCards = [T_NEXUS_YELLOW_NOKIGEN, T_NEXUS_RED_KIGEN, DEMETER_TEMPLE]
    const opp = putOnField(s, "p2", T_BP5000, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.hand.includes(DEMETER_TEMPLE), "6-a: 相手の効果破壊で起幻・黄ネクサスを回収")
    assert(s.players.p1.trashCards.includes(T_NEXUS_YELLOW_NOKIGEN) && s.players.p1.trashCards.includes(T_NEXUS_RED_KIGEN), "6-a: 非起幻・黄以外のネクサスは回収されない")

    // 6-b. 動く：バトル破壊でも回収（転醒ネクサス YELLOW_WORLD も回収可）
    const sBat = game("p2445-045-bat")
    const cobB = putOnField(sBat, "p1", C045, 1) // BP1000
    sBat.players.p1.trashCards = [YELLOW_WORLD]
    const oppBig = putOnField(sBat, "p2", T_BP5000, 1)
    advanceToAttack(sBat, "p1")
    assert(act(sBat, "p1", { type: "attack", instanceId: cobB.instanceId }) === null, "6-b: コブランアタック")
    finishFlash(sBat)
    assert(act(sBat, "p2", { type: "block", instanceId: oppBig.instanceId }) === null, "6-b: 相手ブロック")
    finishFlash(sBat)
    assert(sBat.players.p1.hand.includes(YELLOW_WORLD), "6-b: バトル破壊でも起幻・黄ネクサスを回収")

    // 6-c. 動かない：自分の効果による破壊では不発
    const sOwn = game("p2445-045-own")
    const cobO = putOnField(sOwn, "p1", C045, 1)
    sOwn.players.p1.trashCards = [DEMETER_TEMPLE]
    resolveAction(sOwn, "p1", cobO, { type: "destroy", side: "own", count: 1 }, undefined, ["yellow"], "spirit")
    assert(!sOwn.players.p1.hand.includes(DEMETER_TEMPLE), "6-c: 自分の効果による破壊では不発")
}

console.log("=== 7. BS54-048 古の魔女エルフィーリア（e1下2ドロー・e2コア下限1・e3アタック開始BP-10000×C Q8526/Q8527） ===")
{
    // 7-a. e1（動く／対話辞退）：召喚時にデッキ下から2枚ドロー
    const s = game("p2445-048-e1")
    s.players.p1.hand = [C048]
    s.players.p1.deck = [...Array.from({ length: 20 }, () => VANILLA), T_YELLOW_COST2, T_YELLOW_COST3]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "7-a: エルフィーリア召喚")
    assert(s.players.p1.hand.includes(T_YELLOW_COST3) && s.players.p1.hand.includes(T_YELLOW_COST2), "7-a: 召喚時にデッキ下から2枚ドロー")

    const sNo = game("p2445-048-e1no", true)
    sNo.players.p1.hand = [C048]
    const deckLen = sNo.players.p1.deck.length
    assert(act(sNo, "p1", { type: "summon", handIndex: 0 }) === null, "7-a: 対話召喚")
    assert(handleAction(sNo, "p1", { type: "resolveChoice" }) === null, "7-a: ドローを断る")
    assert(sNo.players.p1.deck.length === deckLen, "7-a: 任意を断ればドローしない")

    // 7-b. e2（動く／動かない）：起幻・黄1色自スピリットのコアは相手効果で1個より少なくならない
    const s2 = game("p2445-048-e2")
    const elf = putOnField(s2, "p1", C048, 2) // 起幻・黄1色
    const multi = putOnField(s2, "p1", T_YELLOW_MULTI, 2) // 起幻・黄赤多色
    const noKig = putOnField(s2, "p1", T_YELLOW_NOKIGEN, 2) // 非起幻・黄1色
    const opp = putOnField(s2, "p2", T_BP5000, 1)
    resolveAction(s2, "p2", opp, { type: "removeCores", from: ["spirit"], to: "reserve", target: "all", count: 2 }, undefined, ["purple"], "spirit")
    assert(elf.cores === 1, `7-b: 相手コア除去でも起幻・黄1色スピリットはコア1個残る (cores=${elf.cores})`)
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === multi.instanceId), "7-b: 黄多色スピリットは守られず消滅")
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === noKig.instanceId), "7-b: 非起幻スピリットは守られず消滅")

    // 7-c. e3（動く・Q8527）：Lv3・カウント2で同じ相手1体（BP20000）を2回選んで同時にBP-20000→破壊
    const s3 = game("p2445-048-e3", true)
    putOnField(s3, "p1", C048, 3) // Lv3
    addCount(s3, "p1", 2)
    const opp20 = putOnField(s3, "p2", T_BP20000, 1)
    const oppUlt = putOnField(s3, "p2", T_ULT_BP10000, 1)
    advanceToAttack(s3, "p1")
    assert(s3.pendingChoice !== null, "7-c(Q8527): カウント2で1回目の対象選択")
    assert(handleAction(s3, "p1", { type: "resolveChoice", instanceId: opp20.instanceId }) === null, "7-c: 1回目選択")
    assert(s3.pendingChoice !== null, "7-c(Q8527): 2回目の対象選択でも同じ1体を選べる")
    assert(handleAction(s3, "p1", { type: "resolveChoice", instanceId: opp20.instanceId }) === null, "7-c: 2回目選択")
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === opp20.instanceId), "7-c(Q8527): 同対象2回で同時にBP-20000し破壊")
    assert(s3.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "7-c: 選んでいない相手アルティメットは無傷")

    // 7-d. e3（動かない・Q8526）：カウント0やLv2以下では発揮しない
    const sC0 = game("p2445-048-c0")
    putOnField(sC0, "p1", C048, 3) // Lv3、カウント0
    const opp5 = putOnField(sC0, "p2", T_BP5000, 1)
    advanceToAttack(sC0, "p1")
    assert(sC0.players.p2.field.spirits.some((x) => x.instanceId === opp5.instanceId) && effectiveBp(sC0, "p2", opp5) === 5000, "7-d(Q8526): カウント0では発揮しない")

    const sLv2 = game("p2445-048-lv2")
    putOnField(sLv2, "p1", C048, 2) // Lv2、カウント2
    addCount(sLv2, "p1", 2)
    const opp5b = putOnField(sLv2, "p2", T_BP5000, 1)
    advanceToAttack(sLv2, "p1")
    assert(sLv2.players.p2.field.spirits.some((x) => x.instanceId === opp5b.instanceId) && effectiveBp(sLv2, "p2", opp5b) === 5000, "7-d: Lv2では発揮しない")
}

console.log("=== 8. BS54-049 センティコア（e1バースト Q8528・e2a/e2b BP-5000＋カウント分追加 Q8529） ===")
{
    // 8-a. e1（動く・Q8528）：相手のネクサス配置時効果発揮後に相手ネクサスをデッキ下＋無償召喚
    const s = game("p2445-049-e1n")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p1.burst = C049
    s.players.p2.hand = [T_NEXUS_ONDEPLOY]
    assert(act(s, "p2", { type: "setNexus", handIndex: 0 }) === null, "8-a: 相手ネクサス配置")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C049), "8-a(Q8528): 相手ネクサス配置時効果後にバースト発動し無償召喚")
    assert(s.players.p2.field.nexuses.length === 0 && s.players.p2.deck[s.players.p2.deck.length - 1] === T_NEXUS_ONDEPLOY, "8-a: 相手ネクサスをデッキ下に戻した")

    // 8-b. e1（動かない）：相手アルティメット召喚時効果では発動しない／創界神ネクサスは戻せない
    const sU = game("p2445-049-e1u")
    sU.turnPlayer = "p2"
    sU.priorityPlayer = "p2"
    sU.players.p1.burst = C049
    sU.players.p2.hand = [T_ULT_ONSUMMON]
    assert(act(sU, "p2", { type: "summon", handIndex: 0 }) === null, "8-b: 相手アルティメット召喚")
    assert(sU.players.p1.burst !== null && !sU.players.p1.field.spirits.some((x) => x.cardId === C049), "8-b: 相手アルティメット召喚時効果では発動しない")

    const sGw = game("p2445-049-e1gw")
    sGw.turnPlayer = "p2"
    sGw.priorityPlayer = "p2"
    sGw.players.p1.burst = C049
    const gw = putOnField(sGw, "p2", LAKSHMI, 1)
    sGw.players.p2.hand = [T_SP_ONSUMMON_LEAVE]
    assert(act(sGw, "p2", { type: "summon", handIndex: 0 }) === null, "8-b: 相手スピリット召喚")
    assert(sGw.players.p2.field.grandwalkers.some((x) => x.instanceId === gw.instanceId), "8-b: 創界神ネクサスは戻されない")

    // 8-c. e2a（動く・Q8529・対話）：カウント3のとき「追加（計4回）」か「1回」の2択のみ（2回・3回は選べない）
    const sAdd = game("p2445-049-q8529-add", true)
    const cent = putOnField(sAdd, "p1", C049, 2) // Lv2
    addCount(sAdd, "p1", 3)
    const opp20 = putOnField(sAdd, "p2", T_BP20000, 1)
    advanceToAttack(sAdd, "p1")
    assert(act(sAdd, "p1", { type: "attack", instanceId: cent.instanceId }) === null, "8-c: カウント3アタック")
    assert(sAdd.pendingChoice?.kind === "option" && sAdd.pendingChoice.options?.length === 2, "8-c(Q8529): カウント3で1回か追加(4回)の2択のみ提示")
    assert(handleAction(sAdd, "p1", { type: "resolveChoice", option: "自分のカウントと同じ数だけ追加で発揮する" }) === null, "8-c: 追加を選択")
    for (let i = 0; i < 4 && sAdd.pendingChoice; i++) {
        handleAction(sAdd, "p1", { type: "resolveChoice", instanceId: opp20.instanceId })
    }
    assert(!sAdd.players.p2.field.spirits.some((x) => x.instanceId === opp20.instanceId), "8-c(Q8529): 追加選択で計4回(BP-20000)適用しBP20000を破壊")

    const sOne = game("p2445-049-q8529-one", true)
    const centO = putOnField(sOne, "p1", C049, 2) // Lv2
    addCount(sOne, "p1", 3)
    const opp15 = putOnField(sOne, "p2", T_BP15000, 1)
    advanceToAttack(sOne, "p1")
    assert(act(sOne, "p1", { type: "attack", instanceId: centO.instanceId }) === null, "8-c: カウント3アタック(1回)")
    assert(handleAction(sOne, "p1", { type: "resolveChoice", option: "1回だけ発揮する" }) === null, "8-c: 1回だけ選択")
    if (sOne.pendingChoice) handleAction(sOne, "p1", { type: "resolveChoice", instanceId: opp15.instanceId })
    assert(effectiveBp(sOne, "p2", opp15) === 10000, `8-c(Q8529): 1回だけ選ぶとBP-5000のみ (bp=${effectiveBp(sOne, "p2", opp15)})`)

    // 8-d. e2b（ブロック時）＋カウント0（選択肢なしで1回）＋Lv1不発
    const sBlk = game("p2445-049-e2b")
    const centB = putOnField(sBlk, "p2", C049, 2) // Lv2, カウント0
    const oppAtk = putOnField(sBlk, "p1", T_BP5000, 1)
    advanceToAttack(sBlk, "p1")
    assert(act(sBlk, "p1", { type: "attack", instanceId: oppAtk.instanceId }) === null, "8-d: p1アタック")
    finishFlash(sBlk)
    assert(act(sBlk, "p2", { type: "block", instanceId: centB.instanceId }) === null, "8-d: p2ブロック")
    assert(!sBlk.players.p1.field.spirits.some((x) => x.instanceId === oppAtk.instanceId), "8-d: Lv2ブロック時カウント0でBP-5000しBP5000を破壊")

    const sLv1 = game("p2445-049-lv1")
    const cent1 = putOnField(sLv1, "p1", C049, 1) // Lv1
    const opp5 = putOnField(sLv1, "p2", T_BP5000, 1)
    advanceToAttack(sLv1, "p1")
    assert(act(sLv1, "p1", { type: "attack", instanceId: cent1.instanceId }) === null, "8-d: Lv1アタック")
    assert(sLv1.players.p2.field.spirits.some((x) => x.instanceId === opp5.instanceId), "8-d: Lv1ではe2不発")
}

console.log("=== 9. BS54-053 異海人ダイグソク（e1aアタック不可・e1b全耐性・e2ソウルコア無ネクサス無効・e3 Lv2アタック時） ===")
{
    // 9-a. e1a/e1b（Lv1）：アタック不可・相手効果全耐性
    const s = game("p2445-053-e1")
    const dai = putOnField(s, "p1", C053, 1) // Lv1
    const opp = putOnField(s, "p2", T_BP5000, 1)
    const oppUlt = putOnField(s, "p2", T_ULT_BP10000, 1)
    advanceToAttack(s, "p1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: dai.instanceId }) !== null, "9-a: Lv1の間はアタック宣言できない")
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    resolveAction(s, "p2", oppUlt, { type: "destroy", count: 1 }, undefined, ["green"], "ultimate")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === dai.instanceId), "9-a: Lv1の間は相手スピリット/アルティメットの効果を受けない")

    // 9-b. e2（Lv1）：ソウルコアなしの自分・相手通常ネクサス効果は無効／ソウルコアありネクサスは有効
    const sNex = game("p2445-053-e2")
    enableSoulCore(sNex, { zone: "reserve" })
    putOnField(sNex, "p1", C053, 1) // Lv1
    const nNoSoul = putOnField(sNex, "p1", T_NEXUS_ATK_DRAW, 1)
    const nWithSoul = putOnField(sNex, "p1", T_NEXUS_ATK_DRAW, 1)
    putSoulCoreOn(sNex, "p1", nWithSoul)
    const handBefore = sNex.players.p1.hand.length
    advanceToAttack(sNex, "p1")
    // nNoSoul は無効、nWithSoul だけ発揮して1ドロー
    assert(sNex.players.p1.hand.length === handBefore + 1, `9-b: ソウルコアありネクサスのみ発揮し1ドロー (diff=${sNex.players.p1.hand.length - handBefore})`)
    assert(nNoSoul.cores === 1, "9-b: ソウルコアなしネクサスは場にあるまま効果のみ無効")

    // 9-c. Lv2でe1/e2解除＆e3（アタック時BP+10000・青シンボル2つ）
    const sLv2 = game("p2445-053-e3")
    const dai2 = putOnField(sLv2, "p1", C053, 6) // Lv2（コア6必要）
    putOnField(sLv2, "p1", T_NEXUS_ATK_DRAW, 0) // ソウルコアなし
    const hBefore = sLv2.players.p1.hand.length
    advanceToAttack(sLv2, "p1")
    assert(sLv2.players.p1.hand.length === hBefore + 1, "9-c: Lv2ではネクサス効果無効が解除される")
    assert(act(sLv2, "p1", { type: "attack", instanceId: dai2.instanceId }) === null, "9-c: Lv2アタック")
    assert(effectiveBp(sLv2, "p1", dai2) === 19000, `9-c: Lv2アタック中はBP19000 (bp=${effectiveBp(sLv2, "p1", dai2)})`)
    assert(instanceSymbolCount(dai2) === 2 && instanceSymbolColors(dai2).every((c) => c === "blue"), "9-c: Lv2アタック中は青シンボル2つ")
    endBattle(sLv2)
    assert(sLv2.players.p2.life === 3, "9-c: 青シンボル2つで2点ダメージ")
    // Lv2では相手効果を受ける
    const opp2 = putOnField(sLv2, "p2", T_BP5000, 1)
    resolveAction(sLv2, "p2", opp2, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(!sLv2.players.p1.field.spirits.some((x) => x.instanceId === dai2.instanceId), "9-c: Lv2では相手効果を受ける")
}

console.log("=== 10. BS54-054 WBS青のカリスマ アニク（e1手元置き Q8532・e2a/e2b 1ドロー1破棄・e3a/e3b Lv+1＆BP比べ破壊されない） ===")
{
    // 10-a. e1（動く・Q8532）＋e2a（召喚時1ドロー1破棄）：アニク召喚時で手札の別アニクを破棄→手元置き
    const s = game("p2445-054-e1a")
    s.players.p1.hand = [C054, C054]
    s.players.p1.deck = [C054, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "10-a: アニク召喚")
    assert(s.players.p1.tegamoto.includes(C054) && !s.players.p1.trashCards.includes(C054), "10-a(Q8532): WBSスピリット（アニク召喚時）の破棄で別アニクが手元に置かれた")

    // 10-a2. Q8532：アタックステップ中にアニクのアタック時で別アニクを手元置きしてもヴィハーン(BS53-056)の破棄時誘発が発揮する
    const sQ = game("p2445-054-q8532")
    const anikQ = putOnField(sQ, "p1", C054, 1)
    const vihaan = putOnField(sQ, "p1", VIHAAN, 2) // Lv2：自アタックステップでWBS手札破棄時にコア+1
    sQ.players.p1.hand = [C054]
    sQ.players.p1.deck = [C054, ...Array.from({ length: 20 }, () => VANILLA)]
    advanceToAttack(sQ, "p1")
    assert(act(sQ, "p1", { type: "attack", instanceId: anikQ.instanceId }) === null, "10-a2: アタック時で別アニクを破棄")
    assert(sQ.players.p1.tegamoto.includes(C054) && !sQ.players.p1.trashCards.includes(C054), "10-a2(Q8532): アタック時破棄でも別アニクが手元に置かれた")
    assert(vihaan.cores === 3, `10-a2(Q8532): 手元に置かれてもヴィハーン(BS53-056)の破棄時コア+1が発揮する (cores=${vihaan.cores})`)

    // 10-b. e1（動く）：創界神ラクシュミーの効果による破棄でも手元に置ける
    const sLak = game("p2445-054-lak")
    const lak = putOnField(sLak, "p1", LAKSHMI, 3)
    sLak.players.p1.hand = [C054]
    resolveAction(sLak, "p1", lak, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["blue"], "nexus")
    assert(sLak.players.p1.tegamoto.includes(C054) && !sLak.players.p1.trashCards.includes(C054), "10-b: 創界神ラクシュミーの効果で破棄されるとき手元に置ける")

    // 10-c. e1（動かない）：相手の効果・WBS以外の自分スピリット効果ではトラッシュへ
    const sOpp = game("p2445-054-opp")
    const oppW = putOnField(sOpp, "p2", T_WBS_SP, 1)
    sOpp.players.p1.hand = [C054]
    resolveAction(sOpp, "p2", oppW, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["blue"], "spirit")
    assert(!sOpp.players.p1.tegamoto.includes(C054) && sOpp.players.p1.trashCards.includes(C054), "10-c: 相手の効果ではトラッシュへ行く")

    const sNonWbs = game("p2445-054-nonwbs")
    const nonWbs = putOnField(sNonWbs, "p1", VANILLA, 1)
    sNonWbs.players.p1.hand = [C054]
    resolveAction(sNonWbs, "p1", nonWbs, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["red"], "spirit")
    assert(!sNonWbs.players.p1.tegamoto.includes(C054) && sNonWbs.players.p1.trashCards.includes(C054), "10-c: WBS以外の自分スピリット効果ではトラッシュへ行く")

    // 10-d. e2b（アタック時1ドロー1破棄）＋e3a（WBS Lv+1）＋e3b（WBS BP比べで破壊されない）
    const sAtk = game("p2445-054-e23")
    const anik = putOnField(sAtk, "p1", C054, 3) // Lv2（コア3）
    const allyWbs = putOnField(sAtk, "p1", T_WBS_SP, 1) // コア1（素Lv1→アタックステップ中Lv2）
    const oppBig = putOnField(sAtk, "p2", T_BP15000, 1) // BP15000（アニクLv2 BP8000より大きい）
    sAtk.players.p1.hand = [VANILLA]
    assert(currentLevel(allyWbs).level === 1, "10-d: メインステップ中はWBS味方が素のLv1")
    advanceToAttack(sAtk, "p1")
    assert(currentLevel(allyWbs).level === 2, `10-d: Lv2自アタックステップ中はWBS味方がLv+1でLv2 (lv=${currentLevel(allyWbs).level})`)
    assert(currentLevel(anik).level === 2, "10-d: 最高Lv2のアニク自身はLv2頭打ち")
    assert(act(sAtk, "p1", { type: "attack", instanceId: anik.instanceId }) === null, "10-d: アニクアタック")
    assert(sAtk.players.p1.trashCards.length === 1, "10-d: アタック時に1ドロー1破棄が実行された")
    finishFlash(sAtk)
    assert(act(sAtk, "p2", { type: "block", instanceId: oppBig.instanceId }) === null, "10-d: 相手BP15000でブロック")
    finishFlash(sAtk)
    assert(sAtk.players.p1.field.spirits.some((x) => x.instanceId === anik.instanceId), "10-d: BP負け(8000 vs 15000)でもBP比べで破壊されない")

    // 10-e. e3動かない：効果による破壊は受ける
    resolveAction(sAtk, "p2", oppBig, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(sAtk.players.p1.field.spirits.length === 1, "10-e: 効果による破壊は通常どおり受ける")
}

summary()
