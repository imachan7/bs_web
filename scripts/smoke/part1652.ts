// smoke パート1652（BS35 u06：BS35-041【六天連鎖】・BS35-044 onMilledFromDeck thenAction+thenSummonThisSpiritFree・BS35-080 extraStepAfterAttackStep ネクサス＋ownDeckMilled lastMilledHasSpirit 無償召喚）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { millDeck } from "../../server/src/logic/zones/mill"

const ZEKS5 = "BS35-041" // 天魔王ゴッド・ゼクス -伍ノ型-（白・スピリット・コスト5）
const CHEETAH = "BS35-044" // 辛機走兵キングチーター（白・スピリット・コスト8）
const WALL = "BS35-080" // 城壁都市ウォールシープス（白・ネクサス・コスト4）
const SHEEP = "BS35-X04" // 未の十二神皇グロリアス・シープ（白・神皇）
const ZEKS_BASE = "SD32-X02" // 天魔王ゴッド・ゼクス
const ORYX = "BS28-029" // リーディング・オリックス（白・アタックステップ終了後ドロー）
const RED_SP = "BS01-002" // ロクケラトプス（赤・スピリット・バニラ）
const PURPLE_DRAW = "BS01-030" // グリプ・ハンズ（紫・スピリット・召喚時1ドロー）
const GREEN_SP = "BS01-055" // エメアント（緑・スピリット）
const YELLOW_SP = "BS02-075" // 天使長プリンシパール（黄・スピリット）
const MAGIC = "BS01-118" // コールオブロスト（赤・マジック）
const ULT = "SD19-008" // アルティメット（究極シンボル）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ZEKS5).name === "天魔王ゴッド・ゼクス -伍ノ型-" && getCard(ZEKS5).type === "spirit", "ZEKS5")
    assert(getCard(CHEETAH).name === "辛機走兵キングチーター" && getCard(CHEETAH).type === "spirit", "CHEETAH")
    assert(getCard(WALL).name === "城壁都市ウォールシープス" && getCard(WALL).type === "nexus", "WALL")
    assert(getCard(SHEEP).name === "未の十二神皇グロリアス・シープ", "SHEEP")
    assert(getCard(ZEKS_BASE).name.includes("ゴッド・ゼクス"), "ZEKS_BASE")
    assert(getCard(PURPLE_DRAW).type === "spirit" && getCard(PURPLE_DRAW).colors.includes("purple"), "PURPLE_DRAW")
    assert(getCard(ULT).type === "ultimate", "ULT")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => RED_SP)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED_SP)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    while (s.isFlashTiming && s.battle && !s.pendingChoice) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) throw new Error(`pass失敗: ${err}`)
    }
}

console.log("=== 1. BS35-041【六天連鎖：条件《シンボル5色》】動く：5色以上で回復＋自身以外のゴッド・ゼクスがブロックされない ===")
{
    const s = game("bs35-041-ok")
    const z5 = putSpirit(s, "p1", ZEKS5, 2) // Lv2・白/緑/黄（1シンボル）
    const allyZeks = putSpirit(s, "p1", ZEKS_BASE, 1) // 天魔王ゴッド・ゼクス（1シンボル）
    putSpirit(s, "p1", RED_SP, 1) // 赤
    putSpirit(s, "p1", PURPLE_DRAW, 1) // 紫
    putSpirit(s, "p1", GREEN_SP, 1) // 緑
    putSpirit(s, "p1", YELLOW_SP, 1) // 黄（計5色以上）
    const oppSp = putSpirit(s, "p2", RED_SP, 1)

    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: z5.instanceId }) === null, "伍ノ型がアタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける→バトル終了")

    assert(!z5.isRested, "バトル終了時に伍ノ型は回復する")
    // 自身以外のゴッド・ゼクスでアタック → 相手はブロックできない
    assert(handleAction(s, "p1", { type: "attack", instanceId: allyZeks.instanceId }) === null, "他のゴッド・ゼクスがアタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: oppSp.instanceId }) !== null, "自身以外のゴッド・ゼクスはブロックされない")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    // 伍ノ型自身で再アタック → 自身は対象外なのでブロックできる
    assert(handleAction(s, "p1", { type: "attack", instanceId: z5.instanceId }) === null, "伍ノ型が再アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: oppSp.instanceId }) === null, "伍ノ型自身はブロックされない対象外なのでブロックできる")
}

console.log("=== 2. BS35-041【六天連鎖】動かない：4色以下＋究極シンボルは5色に数えない ===")
{
    const s = game("bs35-041-ng")
    const z5 = putSpirit(s, "p1", ZEKS5, 2) // Lv2・白/緑/黄（1シンボルなので1色分のみ）
    const allyZeks = putSpirit(s, "p1", ZEKS_BASE, 1) // 1シンボル（1色分）
    putSpirit(s, "p1", RED_SP, 1) // 赤
    putSpirit(s, "p1", PURPLE_DRAW, 1) // 紫（計4シンボル＝最大4色）
    const ult = createInstance(ULT, s.turn, 3)
    s.players.p1.field.ultimates.push(ult) // 究極シンボルは数えない（Q5808）
    refreshLevelAsOverrides(s)
    const oppSp = putSpirit(s, "p2", RED_SP, 1)

    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: z5.instanceId }) === null, "伍ノ型がアタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける→バトル終了")

    assert(!z5.isRested, "回復自体は4色以下でも発揮する")
    assert(handleAction(s, "p1", { type: "attack", instanceId: allyZeks.instanceId }) === null, "他のゴッド・ゼクスがアタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: oppSp.instanceId }) === null, "4色以下（究極除外）ではブロックされない効果は発揮しない")
}

console.log("=== 3. BS35-044 辛機走兵キングチーター（F13：グロリアス・シープで破棄→戻す＋無償召喚、非対話） ===")
{
    const s = game("bs35-044-auto")
    s.phase = "attack"
    s.turnPlayer = "p2"
    putSpirit(s, "p1", SHEEP, 1)
    s.players.p1.deck = [RED_SP, CHEETAH, RED_SP, RED_SP, RED_SP, RED_SP, RED_SP]
    const foe = putSpirit(s, "p2", RED_SP, 1)
    const p2HandBefore = s.players.p2.hand.length

    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.life === 5, "グロリアス・シープでライフ保護")
    assert(!s.players.p2.field.spirits.includes(foe), "相手スピリット1体が手札に戻る")
    assert(s.players.p2.hand.length === p2HandBefore + 1, "相手の手札が1枚増える")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CHEETAH), "キングチーターが無償召喚される")
    assert(!s.players.p1.trashCards.includes(CHEETAH), "召喚されたキングチーターはトラッシュに残らない")
}

console.log("=== 4. BS35-044（対話あり：戻すを選んでから続けて無償召喚する） ===")
{
    const s = game("bs35-044-int-yes", true)
    s.phase = "attack"
    s.turnPlayer = "p2"
    putSpirit(s, "p1", SHEEP, 1)
    s.players.p1.deck = [RED_SP, CHEETAH, RED_SP, RED_SP, RED_SP, RED_SP, RED_SP]
    const foe = putSpirit(s, "p2", RED_SP, 1)

    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 }, undefined, ["red"], "spirit")
    const guardOpt = s.pendingChoice?.options?.find((o) => o.includes("未の十二神皇グロリアス・シープ"))
    assert(guardOpt !== undefined, "グロリアス・シープの確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: guardOpt! }) === null, "デッキ6枚破棄でライフを守る")

    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option" && s.pendingChoice.options?.includes("戻す") === true, "相手スピリットを手札に戻す確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "戻す" }) === null, "戻すを選ぶ")

    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option", "続けて無償召喚の確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "召喚するを選ぶ")
    while (s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "置くコア数を選ぶ")
    }
    assert(!s.players.p2.field.spirits.includes(foe), "相手スピリットが手札に戻る")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CHEETAH), "対話経由でキングチーターが無償召喚される")
}

console.log("=== 5. BS35-044（対話あり・Q5813：戻すを断っても続けて無償召喚できる） ===")
{
    const s = game("bs35-044-int-decline", true)
    s.phase = "attack"
    s.turnPlayer = "p2"
    putSpirit(s, "p1", SHEEP, 1)
    s.players.p1.deck = [RED_SP, CHEETAH, RED_SP, RED_SP, RED_SP, RED_SP, RED_SP]
    const foe = putSpirit(s, "p2", RED_SP, 1)

    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 }, undefined, ["red"], "spirit")
    const guardOpt = s.pendingChoice!.options!.find((o) => o.includes("未の十二神皇グロリアス・シープ"))!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: guardOpt }) === null, "デッキ6枚破棄")

    assert(s.pendingChoice?.options?.includes("戻す") === true, "戻す確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "戻すを断る")
    assert(s.players.p2.field.spirits.includes(foe), "相手スピリットは場に残る")

    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option", "戻さなくても続けて無償召喚の確認が出る（Q5813）")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "召喚するを選ぶ")
    while (s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "置くコア数を選ぶ")
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CHEETAH), "戻さなくてもキングチーターを無償召喚できる")
}

console.log("=== 6. BS35-044 動かない：別カード・相手の破棄効果では発揮しない ===")
{
    const s = game("bs35-044-ng")
    const other = putSpirit(s, "p1", RED_SP, 1)
    const foe = putSpirit(s, "p2", RED_SP, 1)
    s.players.p1.deck = [CHEETAH, RED_SP]
    resolveAction(s, "p1", other, { type: "discard", from: "deck", side: "own", count: 1 }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === CHEETAH), "自分の別カードによる破棄では召喚されない")
    assert(s.players.p2.field.spirits.includes(foe), "相手スピリットも戻らない")

    s.players.p1.deck = [CHEETAH, RED_SP]
    millDeck(s, "p1", 1, "p2", { sourceType: "spirit", sourceCardId: SHEEP })
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === CHEETAH), "相手の破棄効果では召喚されない")
}

console.log("=== 7. BS35-080 城壁都市ウォールシープス Lv1-2（ネクサスの extraStepAfterAttackStep 動く＋動かない＋重複1回） ===")
{
    // 動く：白の「神皇」がいるとき、アタックステップ終了後にドローステップを行う
    const s = game("bs35-080-step-ok")
    putNexus(s, "p1", WALL, 0)
    putSpirit(s, "p1", SHEEP, 1) // 白・神皇
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "アタックステップ終了")
    assert(s.players.p1.hand.length === handBefore + 1, "追加ドローステップで1枚ドローする")
}
{
    // 動く（重複制限 Q22737・Q22738）：ウォールシープス2枚＋リーディング・オリックスでも追加ドローは1回のみ
    const s = game("bs35-080-step-once")
    putNexus(s, "p1", WALL, 0)
    putNexus(s, "p1", WALL, 0)
    putSpirit(s, "p1", ORYX, 2)
    putSpirit(s, "p1", SHEEP, 1)
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "アタックステップ終了")
    assert(s.players.p1.hand.length === handBefore + 1, "複数あってもドローステップは1回しか行われない")
}
{
    // 動かない：白の「神皇」/「十冠」がいないときは追加ドローしない
    const s = game("bs35-080-step-ng")
    putNexus(s, "p1", WALL, 0)
    putSpirit(s, "p1", RED_SP, 1)
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "アタックステップ終了")
    assert(s.players.p1.hand.length === handBefore, "条件を満たさないため追加ドローしない")
}

console.log("=== 8. BS35-080 Lv2（F14：相手ターンにデッキ破棄→破棄されたスピリット1枚を無償召喚＋召喚時発揮・対話あり） ===")
{
    const s = game("bs35-080-lv2-ok", true)
    s.turnPlayer = "p2"
    s.phase = "main"
    putNexus(s, "p1", WALL, 1) // Lv2
    s.players.p1.trashCards = [RED_SP] // 以前からトラッシュにあるスピリット（対象外）
    s.players.p1.deck = [PURPLE_DRAW, MAGIC, RED_SP, RED_SP] // 先頭2枚：スピリット(召喚時1ドロー)＋マジック
    const handBefore = s.players.p1.hand.length

    millDeck(s, "p1", 2, "p2", { sourceType: "spirit" })
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option", "ウォールシープスLv2の発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "発動するを選ぶ")
    while (s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "置くコア数を選ぶ")
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE_DRAW), "破棄されたスピリットがコストを支払わず召喚される")
    assert(s.players.p1.trashCards.includes(RED_SP), "以前からトラッシュにあったスピリットは召喚されない")
    assert(s.players.p1.hand.length === handBefore + 1, "召喚されたスピリットの召喚時効果（1ドロー）が発揮される（Q22739）")
}

console.log("=== 9. BS35-080 Lv2 動かない：マジックのみ破棄・自分ターン・オープン破棄（Q22740） ===")
{
    // マジックのみ破棄→確認すら出ない（以前からトラッシュにスピリットがあっても）
    const s = game("bs35-080-lv2-magic", true)
    s.turnPlayer = "p2"
    s.phase = "main"
    putNexus(s, "p1", WALL, 1)
    s.players.p1.trashCards = [RED_SP]
    s.players.p1.deck = [MAGIC, MAGIC]
    millDeck(s, "p1", 1, "p2", { sourceType: "spirit" })
    assert(s.pendingChoice === null, "マジックのみ破棄ではウォールシープスLv2は誘発しない")
    assert(s.players.p1.field.spirits.length === 0, "トラッシュのスピリットは召喚されない")
}
{
    // 自分のターンでは発揮しない
    const s = game("bs35-080-lv2-ownturn")
    s.turnPlayer = "p1"
    s.phase = "main"
    putNexus(s, "p1", WALL, 1)
    s.players.p1.deck = [PURPLE_DRAW, RED_SP]
    millDeck(s, "p1", 1, "p2", { sourceType: "spirit" })
    assert(s.players.p1.field.spirits.length === 0, "自分のターンでは発揮しない")
}
{
    // デッキからオープンして破棄したスピリットカードは召喚できない（Q22740）
    const s = game("bs35-080-lv2-open")
    s.turnPlayer = "p2"
    s.phase = "main"
    putNexus(s, "p1", WALL, 1)
    s.players.p1.deck = [PURPLE_DRAW, RED_SP]
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [
            { type: "revealOpen", count: 1 },
            { type: "moveCards", from: "revealed", dest: "trash", count: "all" },
        ],
    })
    assert(s.players.p1.field.spirits.length === 0, "オープンしてから破棄したスピリットカードは召喚できない（Q22740）")
}

console.log("すべてのチェックに合格しました 🎉（part1652）")
