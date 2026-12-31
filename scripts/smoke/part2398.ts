// smoke パート2398（BS5253-u15：BS53-010・BS53-012・BS53-020。F5253-25〜27。Q8306〜Q8311・Q8324・Q29697）
import { assert, createGame, createInstance, getCard, handleAction, putOnField, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData, CardInstance } from "../../server/src/type"
import { CARD_DB, viewFor } from "../../server/src/logic/GameState"
import { validateActivateSetBurst } from "../../server/src/logic/flashBurstAction"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { flashSetBurstDenial } from "../../shared/rules/flashBurst"
import { recordTimed } from "../../server/src/logic/state/continuous"

const GREEN_FLASH = "BS53-010" // グリーンフラッシュドラゴン（赤・コスト8・星竜）
const CAMELOT_ROOK = "BS53-012" // キャメロット・ルーク（紫・コスト3・起幻/魔影）
const REVANGIL = "BS53-020" // 冥府騎士レヴァンジル（紫・コスト5・天渡/無魔）
const APOLLO = "BS06-010" // 戦斧のアポロディノス（赤・カード名に「アポロ」を含む）
const STAR_DRAGON = "BS06-009" // 雲刃竜ソードラグーン（赤・系統：「星竜」）
const GW_PLAIN = "BS44-X07" // 創界神アポローン（系統：「起幻」を持たない創界神ネクサス）
const GW_KIGEN = "TEST-GW-KIGEN" // 系統：「起幻」を持つ創界神ネクサス（検証用コピー）
const ARMOR_PURPLE = "BS12-027" // 近衛機クリザンテMk-VIII（Lv1【重装甲：紫】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const VANISH_DRAW = "TEST-VANISH-DRAW" // 自分のスピリット消滅時にドローする検証用ネクサス（Q8307 用）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GREEN_FLASH).name === "グリーンフラッシュドラゴン" && getCard(GREEN_FLASH).cost === 8, "BS53-010")
    assert(getCard(CAMELOT_ROOK).name === "キャメロット・ルーク" && getCard(CAMELOT_ROOK).cost === 3, "BS53-012")
    assert(getCard(REVANGIL).name === "冥府騎士レヴァンジル" && getCard(REVANGIL).cost === 5, "BS53-020")
    assert(getCard(APOLLO).name === "戦斧のアポロディノス", "BS06-010")
    assert(getCard(STAR_DRAGON).name === "雲刃竜ソードラグーン" && getCard(STAR_DRAGON).family.includes("星竜"), "BS06-009")
    assert(getCard(GW_PLAIN).name === "創界神アポローン" && !getCard(GW_PLAIN).family.includes("起幻"), "BS44-X07")
    assert(getCard(ARMOR_PURPLE).name === "近衛機クリザンテMk-VIII", "BS12-027")
    assert(getCard(VANILLA).name === "ロクケラトプス", "BS01-002")
}

CARD_DB.set(GW_KIGEN, {
    ...getCard(GW_PLAIN),
    cardId: GW_KIGEN,
    name: "起幻の創界神テスト",
    family: ["起幻", "創界神", "オリン"],
} as CardData)

CARD_DB.set(VANISH_DRAW, {
    ...getCard(VANILLA),
    cardId: VANISH_DRAW,
    name: "消滅時ドロー検証用",
    effects: [
        {
            id: "TEST-VANISH-DRAW-e1",
            kind: "fieldEvent",
            event: "anySpiritVanished",
            subjectSide: "own",
            levels: [1, 2],
            action: { type: "draw", count: 1 },
        },
    ],
} as CardData)

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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

function enterAttackFlash(s: GameState, attackerPid: PlayerId, priorityPid: PlayerId): CardInstance {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const atk = putOnField(s, attackerPid, VANILLA, 2)
    assert(handleAction(s, attackerPid, { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言が成立する")
    assert(s.isFlashTiming, "アタック宣言後はフラッシュタイミング")
    if (s.priorityPlayer !== priorityPid) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュパスで優先権を渡す")
    }
    assert(s.priorityPlayer === priorityPid, "優先権が指定側にある")
    return atk
}

function answerChoice(s: GameState, pid: PlayerId, choice: { option: string } | { instanceId: string }): void {
    assert(s.pendingChoice !== null && s.pendingChoice !== undefined, `選択待ちがある (${JSON.stringify(choice)})`)
    const extra = "option" in choice && /^コア\d+個（Lv\d+）$/.test(choice.option) ? { placeSoulCoreFromReserve: false } : {}
    const err = handleAction(s, pid, { type: "resolveChoice", ...choice, ...extra })
    assert(err === null, `選択に答えられる (${JSON.stringify(choice)}: ${String(err)})`)
}

try {
    console.log("=== 1-1. BS53-010（F5253-25・Q8306）：自分のアタックステップのフラッシュで発動 ===")
    {
        const s = game("u15-010-own-flash")
        s.players.p1.burst = GREEN_FLASH
        s.players.p1.burstSet = true
        s.players.p1.trashCards = [STAR_DRAGON]
        const apollo = putOnField(s, "p1", APOLLO, 3)
        enterAttackFlash(s, "p1", "p1")

        assert(validateActivateSetBurst(s, "p1") === null, "1-1: サーバー検証で発動できる")
        assert(flashSetBurstDenial(s, "p1") === null, "1-1: 共有判定（画面）で発動できる")
        assert(enumerateLegalMoves(s, "p1").some((m) => m.action.type === "activateSetBurst"), "1-1: CPU 合法手にも発動が出る")
        const oppView = viewFor(s, { kind: "player", pid: "p2" })
        assert(oppView.players.p1.burst === null && oppView.players.p1.burstSet, "1-1: 相手視点ではセット中バーストの中身が伏せられている")

        const trashCoresBefore = s.players.p1.trashCores
        assert(handleAction(s, "p1", { type: "activateSetBurst" }) === null, "1-1: フラッシュ発動できる")
        assert(apollo.cores === 1, `1-1: アポロからコア2個をトラッシュに置いた (残=${apollo.cores})`)
        assert(s.players.p1.trashCores === trashCoresBefore + 2, "1-1: トラッシュのコアが2個増えた")
        assert(s.players.p1.hand.includes(STAR_DRAGON), "1-1: トラッシュの星竜を手札に戻した")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GREEN_FLASH), "1-1: BS53-010 が無償召喚された")
        assert(s.players.p1.burst === null && !s.players.p1.burstSet, "1-1: バーストは発動済みで空")
        assert(s.priorityPlayer === "p2", "1-1: 優先権は相手へ移った")
    }

    console.log("=== 1-2. BS53-010（対話あり）：コア2個以上のアポロから選び、中断・再開して発動 ===")
    {
        const s = game("u15-010-interactive")
        s.interactiveTargets = true
        s.players.p1.burst = GREEN_FLASH
        s.players.p1.burstSet = true
        s.players.p1.trashCards = [STAR_DRAGON]
        const apolloLow = putOnField(s, "p1", APOLLO, 1)
        const apolloA = putOnField(s, "p1", APOLLO, 3)
        const apolloB = putOnField(s, "p1", APOLLO, 2)
        enterAttackFlash(s, "p1", "p1")

        assert(handleAction(s, "p1", { type: "activateSetBurst" }) === null, "1-2: 発動宣言が成立する")
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "1-2: アポロ選択待ちで中断する")
        assert(!s.pendingChoice!.candidates!.includes(apolloLow.instanceId), "1-2: コア1個のアポロは候補に入らない")
        assert(s.pendingChoice!.candidates!.includes(apolloA.instanceId) && s.pendingChoice!.candidates!.includes(apolloB.instanceId), "1-2: コア2個以上のアポロ2体が候補")
        answerChoice(s, "p1", { instanceId: apolloA.instanceId })
        // 召喚時の置くコア数選択まで答え切る
        let guard = 0
        while (s.pendingChoice && guard++ < 10) {
            const pc = s.pendingChoice
            if (pc.kind === "option") answerChoice(s, "p1", { option: pc.options![0]! })
            else answerChoice(s, "p1", { instanceId: pc.candidates![0]! })
        }
        assert(!s.pendingChoice, "1-2: 選択待ちが残らない")
        assert(apolloA.cores === 1 && apolloB.cores === 2 && apolloLow.cores === 1, "1-2: 選んだアポロAだけコア2個減る")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GREEN_FLASH), "1-2: 再開後に BS53-010 が召喚された")
    }

    console.log("=== 1-3. BS53-010（Q8307）：場で発揮している効果（消滅誘発）をすべて解決した後にバースト効果を発揮 ===")
    {
        const s = game("u15-010-q8307-order")
        s.players.p1.burst = GREEN_FLASH
        s.players.p1.burstSet = true
        s.players.p1.trashCards = [STAR_DRAGON]
        putOnField(s, "p1", VANISH_DRAW, 1)
        const apollo = putOnField(s, "p1", APOLLO, 2)
        enterAttackFlash(s, "p1", "p1")
        const logStart = s.log.length

        assert(handleAction(s, "p1", { type: "activateSetBurst" }) === null, "1-3: 発動できる")
        assert(!s.players.p1.field.spirits.includes(apollo), "1-3: コア2個のアポロは消滅した")
        assert(s.players.p1.hand.includes(STAR_DRAGON), "1-3: バースト効果で星竜を手札に戻した")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GREEN_FLASH), "1-3: BS53-010 を召喚した")
        const addedLogs = s.log.slice(logStart)
        const vanishDrawIdx = addedLogs.findIndex((line) => line.includes("ドロー"))
        const burstSummonIdx = addedLogs.findIndex((line) => line.includes("グリーンフラッシュドラゴン") && line.includes("召喚"))
        assert(s.players.p1.hand.length === 2, `1-3: 消滅時ドロー1枚＋星竜回収1枚で手札2枚 (実=${s.players.p1.hand.length})`)
        assert(vanishDrawIdx !== -1 && burstSummonIdx !== -1 && vanishDrawIdx < burstSummonIdx, `1-3: 消滅時誘発(${vanishDrawIdx})がバースト効果解決(${burstSummonIdx})より先\n${addedLogs.join("\n")}`)
    }

    console.log("=== 1-4. BS53-010（動かない）：相手アタックステップ・メイン・コア不足・非アポロ ===")
    {
        // 相手のアタックステップでは発動不可
        const s1 = game("u15-010-opp-attack")
        s1.players.p1.burst = GREEN_FLASH
        s1.players.p1.burstSet = true
        putOnField(s1, "p1", APOLLO, 3)
        enterAttackFlash(s1, "p2", "p1")
        assert(validateActivateSetBurst(s1, "p1") !== null, "1-4: 相手アタックステップではサーバー検証で不可")
        assert(flashSetBurstDenial(s1, "p1") !== null, "1-4: 相手アタックステップでは共有判定で不可")
        assert(!enumerateLegalMoves(s1, "p1").some((m) => m.action.type === "activateSetBurst"), "1-4: 相手アタックステップでは CPU 合法手に出ない")

        // 自分のメインステップでは発動不可
        const s2 = game("u15-010-main")
        s2.players.p1.burst = GREEN_FLASH
        s2.players.p1.burstSet = true
        putOnField(s2, "p1", APOLLO, 3)
        s2.turnPlayer = "p1"
        s2.phase = "main"
        assert(validateActivateSetBurst(s2, "p1") !== null, "1-4: メインステップでは不可")
        assert(flashSetBurstDenial(s2, "p1") !== null, "1-4: メインステップでは共有判定も不可")

        // アポロ2体に1個ずつしか無い（合計2個でも1体に2個無い）→ 払えない
        const s3 = game("u15-010-short-cores")
        s3.players.p1.burst = GREEN_FLASH
        s3.players.p1.burstSet = true
        putOnField(s3, "p1", APOLLO, 1)
        putOnField(s3, "p1", APOLLO, 1)
        enterAttackFlash(s3, "p1", "p1")
        assert(validateActivateSetBurst(s3, "p1") !== null, "1-4: アポロにコア2個無ければ不可")
        assert(flashSetBurstDenial(s3, "p1") !== null, "1-4: 共有判定も不可")
        assert(!enumerateLegalMoves(s3, "p1").some((m) => m.action.type === "activateSetBurst"), "1-4: CPU 合法手にも出ない")

        // アポロを含まないスピリットにコア3個 → 払えない
        const s4 = game("u15-010-no-apollo")
        s4.players.p1.burst = GREEN_FLASH
        s4.players.p1.burstSet = true
        putOnField(s4, "p1", STAR_DRAGON, 3)
        enterAttackFlash(s4, "p1", "p1")
        assert(validateActivateSetBurst(s4, "p1") !== null, "1-4: 非アポロでは不可")
    }

    console.log("=== 2-1. BS53-012（012-1・Q8308〜Q8310）：相手デッキ破棄で5枚目に出たら残り破棄停止、召喚せずとも保護 ===")
    {
        // 12枚破棄の5枚目に BS53-012 → 無償召喚＋残り7枚は破棄されない
        const s = game("u15-012-mill-stop")
        s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, CAMELOT_ROOK, ...Array.from({ length: 15 }, () => VANILLA)]
        resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 12 }, undefined, ["blue"], "magic")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CAMELOT_ROOK), "2-1: BS53-012 が無償召喚された")
        assert(s.players.p1.deck.length === 15, `2-1: 5枚目で止まり残り15枚がデッキに残る (実=${s.players.p1.deck.length})`)

        // 召喚を断っても（Q8310）このターンのデッキ破棄は止まる
        const s2 = game("u15-012-mill-decline")
        s2.interactiveTargets = true
        s2.players.p1.deck = [CAMELOT_ROOK, ...Array.from({ length: 10 }, () => VANILLA)]
        resolveAction(s2, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 5 }, undefined, ["blue"], "magic")
        assert(s2.pendingChoice !== null, "2-1: 召喚するか確認が出る")
        const declineLabel = s2.pendingChoice!.options!.find((o) => o.includes("しない") || o.includes("いいえ")) ?? s2.pendingChoice!.options![1]!
        answerChoice(s2, "p1", { option: declineLabel })
        assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === CAMELOT_ROOK), "2-1: 召喚を断った")
        assert(s2.players.p1.deck.length === 10, `2-1: 召喚しなくても残りの破棄が止まる (実=${s2.players.p1.deck.length})`)

        // トラッシュ凍結中（BS35-084 巨顔石の森・Q8309）でも、トラッシュに置かれる前に発揮してデッキ保護＆召喚できる
        const sFrozen = game("u15-012-q8309-frozen")
        putOnField(sFrozen, "p2", "BS35-084", 1) // 巨顔石の森（Lv1：お互いのトラッシュのカードは効果を受けず効果を使えない）
        sFrozen.players.p1.deck = [CAMELOT_ROOK, ...Array.from({ length: 10 }, () => VANILLA)]
        resolveAction(sFrozen, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 5 }, undefined, ["blue"], "magic")
        assert(sFrozen.players.p1.field.spirits.some((sp) => sp.cardId === CAMELOT_ROOK), "2-1(Q8309): トラッシュ凍結下でも無償召喚できる")
        assert(sFrozen.players.p1.deck.length === 10, `2-1(Q8309): トラッシュ凍結下でも残りの破棄が止まる (実=${sFrozen.players.p1.deck.length})`)

        // 自分の効果のデッキ破棄では召喚も保護も起きない
        const s3 = game("u15-012-own-mill")
        s3.players.p1.deck = [CAMELOT_ROOK, ...Array.from({ length: 10 }, () => VANILLA)]
        resolveAction(s3, "p1", null, { type: "discard", from: "deck", side: "own", count: 5 }, undefined, ["purple"], "magic")
        assert(!s3.players.p1.field.spirits.some((sp) => sp.cardId === CAMELOT_ROOK), "2-1: 自分の破棄では召喚されない")
        assert(s3.players.p1.deck.length === 6, `2-1: 自分の破棄では保護されず5枚全部破棄 (実=${s3.players.p1.deck.length})`)
    }

    console.log("=== 2-2. BS53-012（012-2・F5253-26・Q8311・Q29697）：破壊耐性＆ボイドコア増加禁止 ===")
    {
        const s = game("u15-012-core-ban")
        const rook = putOnField(s, "p1", CAMELOT_ROOK, 1) // Lv1
        const oppSpirit = putOnField(s, "p2", VANILLA, 1)
        const oppArmor = putOnField(s, "p2", ARMOR_PURPLE, 1) // 【重装甲：紫】
        const oppGwPlain = putOnField(s, "p2", GW_PLAIN, 0) // 「起幻」なし創界神
        const oppGwKigen = putOnField(s, "p2", GW_KIGEN, 0) // 「起幻」あり創界神
        const ownGwPlain = putOnField(s, "p1", GW_PLAIN, 0)

        // 相手の効果で破壊されない（BS53-012-e2a）
        resolveAction(s, "p2", oppSpirit, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, rook.instanceId, ["red"], "spirit")
        assert(s.players.p1.field.spirits.includes(rook), "2-2: 相手の効果で破壊されない")

        // 動く：相手はボイドからリザーブにコアを増やせない
        const resBefore = s.players.p2.reserve
        resolveAction(s, "p2", oppSpirit, { type: "placeCores", from: "void", to: "reserve", count: 2 }, undefined, ["green"], "spirit")
        assert(s.players.p2.reserve === resBefore, "2-2: 相手はボイドからリザーブに増やせない")

        // 動く：相手はボイドからスピリットにコアを増やせない
        const spCoresBefore = oppSpirit.cores
        resolveAction(s, "p2", oppSpirit, { type: "placeCores", from: "void", to: "spirit", target: "self", count: 2 }, undefined, ["green"], "spirit")
        assert(oppSpirit.cores === spCoresBefore, "2-2: 相手はボイドからスピリットに増やせない")

        // 動く（Q8311）：【重装甲：紫】を持つ相手スピリットの効果でもボイドからリザーブ／スピリットに増やせない
        resolveAction(s, "p2", oppArmor, { type: "placeCores", from: "void", to: "reserve", count: 1 }, undefined, ["white"], "spirit")
        assert(s.players.p2.reserve === resBefore, "2-2(Q8311): 【重装甲：紫】持ちの効果でもリザーブに増やせない")
        const armorCoresBefore = oppArmor.cores
        resolveAction(s, "p2", oppArmor, { type: "placeCores", from: "void", to: "spirit", target: "self", count: 1 }, undefined, ["white"], "spirit")
        assert(oppArmor.cores === armorCoresBefore, "2-2(Q8311): 【重装甲：紫】持ちの効果でもスピリットに増やせない")

        // 動く（Q29697）：「起幻」を持たない創界神ネクサスへの効果でのコア+1・《神託》が止まる
        resolveAction(s, "p2", oppGwPlain, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 1, share: "each" }, undefined, ["red"], "nexus")
        assert(oppGwPlain.cores === 0, `2-2(Q29697): 起幻なし創界神にはボイドから増やせない (実=${oppGwPlain.cores})`)
        assert(oppGwKigen.cores === 1, `2-2: 起幻あり創界神にはボイドから増やせる (実=${oppGwKigen.cores})`)

        // 《神託》（星竜スピリット召喚）でも起幻なし創界神は増えず、起幻あり創界神は増える
        s.players.p2.hand = [STAR_DRAGON]
        s.turnPlayer = "p2"
        s.phase = "main"
        assert(handleAction(s, "p2", { type: "summon", handIndex: 0, cores: 1 }) === null, "2-2: 相手が星竜を召喚")
        assert(oppGwPlain.cores === 0, `2-2(Q29697): 《神託》でも起幻なし創界神は増えない (実=${oppGwPlain.cores})`)
        assert(oppGwKigen.cores === 2, `2-2: 《神託》で起幻あり創界神は増える (実=${oppGwKigen.cores})`)

        // 動かない：相手はボイドからライフ・トラッシュには増やせる
        const lifeBefore = s.players.p2.life
        resolveAction(s, "p2", oppSpirit, { type: "placeCores", from: "void", to: "life", count: 1 }, undefined, ["yellow"], "spirit")
        assert(s.players.p2.life === lifeBefore + 1, "2-2: ライフへはボイドから増やせる")
        const trashBefore = s.players.p2.trashCores
        resolveAction(s, "p2", oppSpirit, { type: "placeCores", from: "void", to: "trash", count: 1 }, undefined, ["purple"], "spirit")
        assert(s.players.p2.trashCores === trashBefore + 1, "2-2: トラッシュへはボイドから増やせる")

        // 動かない：BS53-012 の持ち主自身はボイドからリザーブ・スピリット・起幻なし創界神に増やせる
        const ownResBefore = s.players.p1.reserve
        resolveAction(s, "p1", rook, { type: "placeCores", from: "void", to: "reserve", count: 1 }, undefined, ["purple"], "spirit")
        assert(s.players.p1.reserve === ownResBefore + 1, "2-2: 自分の効果で自分のリザーブには増やせる")
        resolveAction(s, "p1", ownGwPlain, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 1, share: "each" }, undefined, ["red"], "nexus")
        assert(ownGwPlain.cores === 1, "2-2: 自分の効果で自分の起幻なし創界神には増やせる")
    }

    console.log("=== 3-1. BS53-020（020-1・F5253-27）：相手スピリット1体のコアをこのスピリットと同じ数になるようにリザーブへ ===")
    {
        const s = game("u15-020-same-cores")
        s.interactiveTargets = true
        s.turnPlayer = "p1"
        s.phase = "attack"
        const rev = putOnField(s, "p1", REVANGIL, 2) // コア2個
        const oppHigh = putOnField(s, "p2", VANILLA, 5) // コア5個 → 2個になる
        const oppOther = putOnField(s, "p2", VANILLA, 4) // 選ばない方
        const oppResBefore = s.players.p2.reserve

        assert(handleAction(s, "p1", { type: "attack", instanceId: rev.instanceId }) === null, "3-1: アタック宣言")
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "3-1: 相手スピリット選択待ち")
        answerChoice(s, "p1", { instanceId: oppHigh.instanceId })
        assert(oppHigh.cores === 2, `3-1: 選んだ相手スピリットのコアが2個になった (実=${oppHigh.cores})`)
        assert(oppOther.cores === 4, "3-1: 選んでいない相手スピリットは変わらない")
        assert(s.players.p2.reserve === oppResBefore + 3, "3-1: 差分3個が相手のリザーブへ置かれた")
    }

    console.log("=== 3-2. BS53-020（Q8324）：このスピリットがコア0個なら相手1体のコアを0個にして消滅させる ===")
    {
        const s = game("u15-020-q8324-zero")
        s.turnPlayer = "p1"
        s.phase = "attack"
        const rev = putOnField(s, "p1", REVANGIL, 1)
        const oppTarget = putOnField(s, "p2", VANILLA, 3)
        rev.cores = 0 // 創界神ディオニュソスの【神域】等でコア0個のままLv1で場にいる状態を模擬
        recordTimed(s, {
            content: [{ type: "level", set: 1, requireLevelExists: true }],
            target: { kind: "instance", instanceId: rev.instanceId },
            until: "turn",
            ownerPid: "p1",
        })
        refreshLevelAsOverrides(s)
        const oppResBefore = s.players.p2.reserve

        assert(handleAction(s, "p1", { type: "attack", instanceId: rev.instanceId }) === null, "3-2: コア0個でアタック宣言")
        assert(!s.players.p2.field.spirits.includes(oppTarget), "3-2(Q8324): 相手スピリットはコア0個になり消滅した")
        assert(s.players.p2.reserve === oppResBefore + 3, "3-2(Q8324): 相手スピリットのコア3個すべてリザーブへ")
    }

    console.log("=== 3-3. BS53-020（動かない・020-1）：相手のコアがこのスピリット以下なら何も起きない ===")
    {
        const s = game("u15-020-less-cores")
        s.turnPlayer = "p1"
        s.phase = "attack"
        const rev = putOnField(s, "p1", REVANGIL, 3) // コア3個
        const oppLow = putOnField(s, "p2", VANILLA, 1) // コア1個（少ない）
        const oppResBefore = s.players.p2.reserve

        assert(handleAction(s, "p1", { type: "attack", instanceId: rev.instanceId }) === null, "3-3: アタック宣言")
        assert(oppLow.cores === 1, `3-3: 相手のコアは増えも減りもしない (実=${oppLow.cores})`)
        assert(s.players.p2.reserve === oppResBefore, "3-3: リザーブも変わらない")
    }

    console.log("=== 3-4. BS53-020（020-2）：相手効果で破壊されたら相手手札2枚ランダム破棄／BP比べでは起きない ===")
    {
        // 動く：相手の効果で破壊
        const s = game("u15-020-destroyed-by-opp-effect")
        const rev = putOnField(s, "p1", REVANGIL, 1)
        const oppSp = putOnField(s, "p2", VANILLA, 1)
        s.players.p2.hand = [VANILLA, STAR_DRAGON, APOLLO]
        resolveAction(s, "p2", oppSp, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, rev.instanceId, ["red"], "spirit")
        assert(!s.players.p1.field.spirits.includes(rev), "3-4: 相手の効果で破壊された")
        assert(s.players.p2.hand.length === 1, `3-4: 相手の手札が2枚破棄されて1枚残る (実=${s.players.p2.hand.length})`)
        assert(s.players.p2.trashCards.length === 2, "3-4: 破棄された2枚が相手トラッシュへ")

        // 動かない：バトルのBP比べで破壊
        const s2 = game("u15-020-destroyed-by-battle")
        s2.turnPlayer = "p1"
        s2.phase = "attack"
        const rev2 = putOnField(s2, "p1", REVANGIL, 1) // Lv1 BP4000
        const bigBlocker = putOnField(s2, "p2", GREEN_FLASH, 1) // Lv1 BP8000
        s2.players.p2.hand = [VANILLA, STAR_DRAGON, APOLLO]
        assert(handleAction(s2, "p1", { type: "attack", instanceId: rev2.instanceId }) === null, "3-4: アタック宣言")
        assert(handleAction(s2, "p2", { type: "pass" }) === null, "3-4: p2 フラッシュパス")
        assert(handleAction(s2, "p1", { type: "pass" }) === null, "3-4: p1 フラッシュパス")
        assert(handleAction(s2, "p2", { type: "block", instanceId: bigBlocker.instanceId }) === null, "3-4: BP8000でブロック")
        assert(handleAction(s2, "p2", { type: "pass" }) === null, "3-4: ブロック後 p2 パス")
        assert(handleAction(s2, "p1", { type: "pass" }) === null, "3-4: ブロック後 p1 パス → BP比べ")
        assert(!s2.players.p1.field.spirits.includes(rev2), "3-4: BP比べで破壊された")
        assert(s2.players.p2.hand.length === 3, `3-4: BP比べでは相手の手札は破棄されない (実=${s2.players.p2.hand.length})`)
    }

    console.log("=== ボイドからコアを増やす行き先の総当たり：BS53-012（リザーブ/スピリットだけ止める）と BS10-056（フィールド/リザーブを止める） ===")
    const ultimateId = [...CARD_DB.values()].find((c) => c.type === "ultimate")!.cardId
    const nexusId = [...CARD_DB.values()].find((c) => c.type === "nexus" && c.nexusKind !== "grandwalker" && c.effects.length === 0)?.cardId ?? "BS01-100"
    const places = [
        { label: "スピリット", action: { to: "spirit" } },
        { label: "アルティメット", action: { to: "spirit", filter: { kinds: ["ultimate"] } } },
        { label: "ネクサス", action: { to: "nexus" } },
        { label: "リザーブ", action: { to: "reserve" } },
        { label: "ライフ", action: { to: "life" } },
        { label: "トラッシュ", action: { to: "trash" } },
    ] as const
    const stopped: Record<string, string[]> = { "BS53-012": ["スピリット", "リザーブ"], "BS10-056": ["スピリット", "アルティメット", "ネクサス", "リザーブ"] }
    for (const [guard, list] of Object.entries(stopped)) {
        for (const p of places) {
            const s = createGame(`p2398-dest-${guard}-${p.label}`, { p1: "a", p2: "b" }, { p1: "green", p2: "green" })
            runTurnStart(s)
            s.phase = "main"
            s.players.p2.field.spirits.push(createInstance(guard, 1, 5))
            const sp = createInstance("BS01-002", 1, 1)
            s.players.p1.field.spirits.push(sp)
            const ult = createInstance(ultimateId, 1, 3)
            if (p.label === "アルティメット") s.players.p1.field.ultimates.push(ult)
            const nx = createInstance(nexusId, 1, 0)
            s.players.p1.field.nexuses.push(nx)
            refreshLevelAsOverrides(s)
            const count = (): number => ({ スピリット: sp.cores, アルティメット: ult.cores, ネクサス: nx.cores, リザーブ: s.players.p1.reserve, ライフ: s.players.p1.life, トラッシュ: s.players.p1.trashCores })[p.label]
            const before = count()
            resolveAction(s, "p1", null, { type: "placeCores", from: "void", target: "one", count: 1, ...p.action } as never)
            const blocked = list.includes(p.label)
            assert(count() - before === (blocked ? 0 : 1), `${guard}：ボイドから${p.label}へは${blocked ? "置けない" : "置ける"}`)
        }
    }

    console.log("すべてのチェックに合格しました 🎉（part2398）")
} finally {
    CARD_DB.delete(GW_KIGEN)
    CARD_DB.delete(VANISH_DRAW)
}
