// smoke パート1997（神煌臨編 第4段-2：《神託》コア増・創界神配置誘発・【連鎖：条件《神シンボル》】・
// デッキからオープン/トラッシュに置かれたときの統一絞り込み・BS44-u01追加13枚・全35エントリ実行）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    fireStepTriggers,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"
import { zoneCardCostAs } from "../../shared/cost"
import { hasHeavyArmorAgainst } from "../../shared/rules/armor"
import { checkAuraCondition } from "../../shared/rules/bp"
import { nexusKindRules } from "../../shared/rules/grandwalker"
import { ownColorSymbolsMet } from "../../shared/rules/rensa"
import { summonDenial } from "../../shared/rules/summonGate"

const APOLLON = "BS44-X07" // 創界神アポローン（赤・オリン・Lv2=5）
const OSIRIS = "BS44-X08" // 創界神オシリス（紫・エジット・Lv2=4）
const ARTEMIS = "BS44-X09" // 創界神アルテミス（白・オリン・Lv2=5）
const LOLO = "BS44-XX02" // 創界神ロロ（6色）
const DINO = "BS01-002" // 赤バニラ コスト1
const MON = "SD10-006" // 星竜・コスト3・赤・バニラ
const SNAKE = "BS01-034" // 妖蛇・コスト3・紫
const WOLF = "BS01-053" // リーヴォルフ（剣獣・緑・コスト2）
const NEXUS = "BS04-086" // 通常ネクサス（古代闘技場）
const OLD_NEXUS_TRIG = "BS04-088" // ownNexusDeployed（nexusKind省略）
const OLD_VOID_OPP = "BS18-040" // coresGainedFromVoid（opponentEffectSourceTypes:["spirit","nexus"], alsoOracle なし）
const OLD_VOID_HAND = "BS33-020" // 龍面鬼ビランバ（freeSummonFromHand coresGainedFromVoid）
const KOURIN_SP = "BS40-008" // 《煌臨》持ちスピリット
const BIG_SP = "BS44-X01" // 太陽神星龍アポロヴルム（コスト7・化神・ダブルシンボル）

// 追加13枚
const HIHI = "BS44-006" // シャーマント・ヒヒ
const VALIVARS = "BS44-013" // 雷轟龍ヴァリヴァース
const GIAS = "BS44-035" // 角騎士ギアス・バッシャー
const HIPPO = "BS44-039" // ヒッポ・クルーザー
const ZANIGAN = "BS44-041" // ザニーガン Mk-X
const ELECTRA = "BS44-043" // セブンシスターズ エレクトラー
const GARM = "BS44-044" // ポラーナイト・ガルム
const ROAD = "BS44-077" // オリンの黄金街道
const WORLD = "BS44-082" // 辿り着いた神世界
const MAGFLAME = "BS44-086" // マグネティックフレイム
const SNAKEVIS = "BS44-088" // スネークビジョン
const ARTEMIC = "BS44-092" // アルテミックシールド
const GADPHANT = "BS44-RV004" // ダーク・ガドファント

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.trashCores = 0
        p.life = 5
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 20 }, () => DINO)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    const card = getCard(cardId)
    if (card.type === "nexus") s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function ok(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2]): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${action.type} が通る${err === null ? "" : `（${err}）`}`)
}

// =========================================================================
// 1. 《神託》コア増（coresGainedFromVoid + alsoOracle: true）
// =========================================================================
console.log("=== 1. 《神託》コア増（coresGainedFromVoid + alsoOracle: true） ===")
{
    // 配置時《神託》で BS44-039 / BS44-041 / BS44-043 が発火し、既存カード(BS18-040 / BS33-020)は発火しない
    const s = game("oracle-cores-deploy")
    const hippo = put(s, "p1", HIPPO, 1) // Lv1 BP3000
    const zani = put(s, "p1", ZANIGAN, 1) // Lv1 自分のターンならアンブロッカブル
    const elec = put(s, "p1", ELECTRA, 3) // Lv2 バウンス
    const oppSp = put(s, "p2", DINO, 1)
    const oppWatcher = put(s, "p2", OLD_VOID_OPP, 1) // 既存 coresGainedFromVoid（nexus対象・alsoOracle なし）
    s.players.p2.hand.push(OLD_VOID_HAND) // 既存 龍面鬼ビランバ
    const oppHandBefore = s.players.p2.hand.length
    assert(elec.cores === 3, "準備")

    s.players.p1.hand.push(APOLLON)
    s.players.p1.deck.unshift(MON, MON, MON)
    const baseBp = effectiveBp(s, "p1", hippo)
    ok(s, "p1", { type: "setNexus", handIndex: 0 })

    assert(s.players.p1.field.grandwalkers.length === 1 && s.players.p1.field.grandwalkers[0]!.cores > 0, "《神託》でコアが乗る")
    assert(effectiveBp(s, "p1", hippo) === baseBp + 5000, "BS44-039 が《神託》で BP+5000")
    assert(canBlock(s, "p2", oppSp, "p1", zani) !== null, "BS44-041 が《神託》でブロックされないを得る")
    assert(s.players.p2.field.spirits.length === 1, "BS44-043 が《神託》で相手スピリット1体をバウンス")
    assert(s.players.p2.hand.length === oppHandBefore + 1, "既存 BS18-040 は《神託》でドローしない（バウンス分の+1のみ）")
    assert(s.players.p2.hand.includes(OLD_VOID_HAND), "既存 BS33-020 は《神託》で手札から召喚されない")
    assert(oppWatcher.cardId === OLD_VOID_OPP, "確認")
}
{
    // 召喚時《神託》でも alsoOracle: true が発火する（BS44-044-e1 召喚時も同時に実行）
    const s = game("oracle-cores-arrival")
    put(s, "p1", ARTEMIS, 1)
    const hippo = put(s, "p1", HIPPO, 1)
    const baseBp = effectiveBp(s, "p1", hippo)
    s.players.p1.hand.push(GARM)
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.field.grandwalkers[0]!.cores === 2, "召喚時《神託》でアルテミスに+1コア")
    assert(effectiveBp(s, "p1", hippo) === baseBp + 10000, "BS44-039 が召喚時効果(+5000)と《神託》(+5000)で両方発火")
}
{
    // 増えたコアが0個のとき（配置時《神託》で対象外のみ）は発火しない
    const s = game("oracle-cores-zero")
    const hippo = put(s, "p1", HIPPO, 1)
    const baseBp = effectiveBp(s, "p1", hippo)
    s.players.p1.hand.push(ARTEMIS)
    s.players.p1.deck.unshift(MAGFLAME, MAGFLAME, MAGFLAME)
    ok(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(s.players.p1.field.grandwalkers[0]!.cores === 0, "対象外3枚で《神託》コア0")
    assert(effectiveBp(s, "p1", hippo) === baseBp, "0個増では BS44-039 は発火しない")
}
{
    // Q623: 《神託》以外の効果で創界神にコアを置いても「《神託》か効果でボイドからコアが増えたとき」は発火しない
    const s = game("oracle-q623")
    const gw = put(s, "p1", APOLLON, 1)
    const hippo = put(s, "p1", HIPPO, 1)
    const baseBp = effectiveBp(s, "p1", hippo)
    resolveAction(s, "p1", hippo, {
        type: "placeGrandwalkerCores",
        pick: { side: "own", onlyColor: ["red"] },
        from: "void",
        count: 1,
        share: "one",
    }, "テスト")
    assert(gw.cores === 2, "創界神にコア+1はされる")
    assert(effectiveBp(s, "p1", hippo) === baseBp, "Q623: 《神託》以外での創界神コア増では BS44-039 は発火しない")
}
{
    // BS44-044 ポラーナイト・ガルム：アタックステップ中の効果コア増でターン1回回復（e2, e3）
    const s = game("garm-refresh")
    const garm = put(s, "p1", GARM, 3)
    s.phase = "attack"
    ok(s, "p1", { type: "attack", instanceId: garm.instanceId })
    assert(!garm.isRested, "BS44-044 がアタックステップ中のコア増で回復")
    // ターン1回なので2回目は回復しない
    garm.isRested = true
    fireTrigger(s, "p1", garm, "onAttack")
    assert(garm.isRested, "BS44-044 の回復はターン1回")
}

// =========================================================================
// 2. 創界神ネクサス配置誘発（ownNexusDeployed + nexusKind + eventTarget）
// =========================================================================
console.log("=== 2. 創界神ネクサス配置誘発（BS44-082 / BS04-088） ===")
{
    const s = game("gw-deploy-trigger")
    const world = put(s, "p1", WORLD, 3) // Lv2: 創界神配置でその創界神に+1コア（ターン1回）
    const oldTrig = put(s, "p1", OLD_NEXUS_TRIG, 3) // Lv2: ネクサス配置でリザーブ+1
    const existingGw = put(s, "p1", OSIRIS, 1)
    assert(world.cores === 3 && oldTrig.cores === 3, "準備")

    // 通常ネクサス配置 → BS44-082 は発火せず、既存 BS04-088 は発火
    const resBefore1 = s.players.p1.reserve
    s.players.p1.hand.push(NEXUS)
    ok(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(existingGw.cores === 1, "通常ネクサス配置で BS44-082 は発火しない")
    assert(s.players.p1.reserve > resBefore1 - getCard(NEXUS).cost, "既存 BS04-088 は通常ネクサス配置でリザーブ+1")

    // 創界神配置（対象外3枚で《神託》0個にして BS44-082 分の+1を明確に見る）
    s.players.p1.deck.unshift(MAGFLAME, MAGFLAME, MAGFLAME)
    const resBefore2 = s.players.p1.reserve
    s.players.p1.hand.push(ARTEMIS)
    ok(s, "p1", { type: "setNexus", handIndex: 0 })
    const newGw = s.players.p1.field.grandwalkers.find((g) => g.cardId === ARTEMIS)!
    assert(newGw.cores === 1, "BS44-082 が新しく配置された創界神（eventTarget）に+1コア")
    assert(existingGw.cores === 1, "既存の創界神には乗らない")
    assert(s.players.p1.reserve === resBefore2 - getCard(ARTEMIS).cost + 1, "Q618/Q635: nexusKind省略の既存 BS04-088 も創界神配置で発火")

    // ターン1回なので同ターン2枚目の創界神配置では乗らない
    s.players.p1.deck.unshift(SNAKEVIS, SNAKEVIS, SNAKEVIS)
    s.players.p1.hand.push(APOLLON)
    ok(s, "p1", { type: "setNexus", handIndex: 0 })
    const gw2 = s.players.p1.field.grandwalkers.find((g) => g.cardId === APOLLON)!
    assert(gw2.cores === 0, "BS44-082 はターン1回なので2枚目の創界神には乗らない")
}

// =========================================================================
// 3. 【連鎖：条件《神シンボル》】（BS44-RV004 / ownColorSymbolsMet）
// =========================================================================
console.log("=== 3. 【連鎖：条件《神シンボル》】（BS44-RV004） ===")
{
    const s = game("rensa-god-yes")
    const gw = put(s, "p1", ARTEMIS, 1)
    const oppSp = put(s, "p2", DINO, 1)
    assert(ownColorSymbolsMet(s, "p1", gw, { keyword: "rensa" }, { color: "god", count: 1 }), "神シンボルありで ownColorSymbolsMet が true")
    s.players.p1.hand.push(GADPHANT)
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 2 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "BS44-RV004 召喚時で BP7000 以下バウンス")
    assert(gw.cores === 3, "BS44-RV004 【連鎖：条件《神シンボル》】で白創界神に+2コア（1→3）")
    const gad = s.players.p1.field.spirits.find((sp) => sp.cardId === GADPHANT)!
    assert(hasHeavyArmorAgainst(gad, ["red"], s) && hasHeavyArmorAgainst(gad, ["blue"], s), "BS44-RV004 重装甲：赤/青")
}
{
    const s = game("rensa-god-no")
    const nx = put(s, "p1", NEXUS, 1)
    const oppSp = put(s, "p2", DINO, 1)
    assert(!ownColorSymbolsMet(s, "p1", nx, { keyword: "rensa" }, { color: "god", count: 1 }), "神シンボルなしで ownColorSymbolsMet が false")
    s.players.p1.hand.push(GADPHANT)
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "バウンス自体は起きる")
}

// =========================================================================
// 4. 統一絞り込み（デッキからオープン / トラッシュに置かれたとき + 《神託》）
// =========================================================================
console.log("=== 4. 統一絞り込み（BS44-086 / 088 / 092 / 077） ===")
{
    // 4-1. 自分の各色効果でオープンされた BS44-086 / 088 / 092 → 手札に入るが +1コアは起きない（各 e1 を実行）
    const s = game("deck-source-open")
    const gwRed = put(s, "p1", APOLLON, 1)
    const gwPur = put(s, "p1", OSIRIS, 1)
    const gwWht = put(s, "p1", ARTEMIS, 1)
    const redSp = put(s, "p1", DINO, 1)
    const purSp = put(s, "p1", SNAKE, 1)
    const whtSp = put(s, "p1", HIPPO, 1)

    s.players.p1.deck.unshift(MAGFLAME)
    resolveAction(s, "p1", redSp, { type: "reveal", count: 1 }, "テスト")
    assert(s.players.p1.hand.includes(MAGFLAME) && gwRed.cores === 1, "赤効果オープンで BS44-086 が手札に入り+1コアなし")

    s.players.p1.deck.unshift(SNAKEVIS)
    resolveAction(s, "p1", purSp, { type: "reveal", count: 1 }, "テスト")
    assert(s.players.p1.hand.includes(SNAKEVIS) && gwPur.cores === 1, "紫効果オープンで BS44-088 が手札に入り+1コアなし")

    s.players.p1.deck.unshift(ARTEMIC)
    resolveAction(s, "p1", whtSp, { type: "reveal", count: 1 }, "テスト")
    assert(s.players.p1.hand.includes(ARTEMIC) && gwWht.cores === 1, "白効果オープンで BS44-092 が手札に入り+1コアなし")
}
{
    // 4-2. 自分の赤効果でトラッシュに置かれた BS44-086 → 手札に入り、赤単色創界神に+1コア（6色ロロには乗らない）
    const s = game("deck-source-mill")
    const gwRed = put(s, "p1", APOLLON, 1)
    const gwMulti = put(s, "p1", LOLO, 1)
    const redSp = put(s, "p1", DINO, 1)
    s.players.p1.deck.unshift(MAGFLAME)
    resolveAction(s, "p1", redSp, { type: "discard", from: "deck", side: "own", count: 1 }, "テスト")
    assert(s.players.p1.hand.includes(MAGFLAME) && !s.players.p1.trashCards.includes(MAGFLAME), "赤効果破棄で BS44-086 が手札に入る")
    assert(gwRed.cores === 2 && gwMulti.cores === 1, "赤単色創界神のみ +1コア、6色ロロには乗らない")
}
{
    // 4-3. 色違い・相手効果では誘発しない
    const s = game("deck-source-mismatch")
    put(s, "p1", APOLLON, 1)
    const purpleSp = put(s, "p1", SNAKE, 1)
    const oppRedSp = put(s, "p2", DINO, 1)
    s.players.p1.deck.unshift(MAGFLAME, MAGFLAME)
    resolveAction(s, "p1", purpleSp, { type: "discard", from: "deck", side: "own", count: 1 }, "テスト")
    assert(!s.players.p1.hand.includes(MAGFLAME) && s.players.p1.trashCards.includes(MAGFLAME), "紫効果では赤の BS44-086 は誘発しない")
    resolveAction(s, "p2", oppRedSp, { type: "discard", from: "deck", side: "opponent", count: 1 }, "テスト")
    assert(!s.players.p1.hand.includes(MAGFLAME), "相手の赤効果では自分の BS44-086 は誘発しない")
}
{
    // 4-4. 対話モード：《神託》配置で置かれた BS44-088（スネークビジョン）を承諾で手札へ＋紫創界神に+1コア
    const s = game("oracle-trash-hand-yes", true)
    s.players.p1.hand.push(OSIRIS)
    s.players.p1.deck.unshift(SNAKE, SNAKE, SNAKEVIS)
    ok(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(s.pendingChoice?.kind === "option", "まず《神託》の発動確認が出る")
    ok(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === OSIRIS)!
    assert(gw.cores === 2, "手札に加える確認時点で既に《神託》の2コアが乗っている")
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.includes("手札に加える") ?? false), "任意確認の option 選択が出ている")
    assert(viewFor(s, { kind: "player", pid: "p1" }).pendingChoice?.kind === "option", "viewFor にも選択が見える")
    ok(s, "p1", { type: "resolveChoice", option: "手札に加える" })
    assert(s.players.p1.hand.includes(SNAKEVIS) && !s.players.p1.trashCards.includes(SNAKEVIS), "承諾でスネークビジョンが手札へ")
    assert(gw.cores === 3, "《神託》の2コア＋手札に加えたときの+1コア＝3コア")
}
{
<<<<<<< HEAD
    // 4-5. 対話モード：辞退ケース（トラッシュに残り、+1コアも起きない。BS44-092-e2 も実行）
=======
    // 4-5. 対話モード：辞退ケース（トラッシュに残り、+1コアも起きない）
>>>>>>> origin/feat/shinkourin-cards
    const s = game("oracle-trash-hand-no", true)
    s.players.p1.hand.push(ARTEMIS)
    s.players.p1.deck.unshift(GARM, GARM, ARTEMIC)
    ok(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(s.pendingChoice?.kind === "option", "まず《神託》の発動確認が出る")
    ok(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === ARTEMIS)!
    assert(gw.cores === 2 && s.pendingChoice?.kind === "option", "アルテミックシールドでも選択が出る")
    ok(s, "p1", { type: "resolveChoice", option: "手札に加えない" })
    assert(!s.players.p1.hand.includes(ARTEMIC) && s.players.p1.trashCards.includes(ARTEMIC), "辞退でトラッシュに残る")
    assert(gw.cores === 2, "辞退時は追加の+1コアなし")
}
{
<<<<<<< HEAD
=======
    // 4-5b. BS44-092 e2：自分の白の《神託》で置かれたアルテミックシールドを手札へ加え、白1色の創界神に+1コア
    const s = game("artemic-trash-hand-yes")
    s.players.p1.hand.push(ARTEMIS)
    s.players.p1.deck.unshift(GARM, GARM, ARTEMIC)
    ok(s, "p1", { type: "setNexus", handIndex: 0 })
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === ARTEMIS)!
    assert(s.players.p1.hand.includes(ARTEMIC) && !s.players.p1.trashCards.includes(ARTEMIC), "アルテミックシールドが手札へ")
    assert(gw.cores === 3, `《神託》の2コア＋手札に加えたときの+1コア＝3コア（${gw.cores}）`)
}
{
>>>>>>> origin/feat/shinkourin-cards
    // 4-6. BS44-077 オリンの黄金街道：剣獣スピリットのオープンでのみノーコスト配置（e1）＋ノーコスト召喚封じ（e2）
    const s = game("road-open")
    const wolf = put(s, "p1", WOLF, 1)
    const dino = put(s, "p1", DINO, 1)
    s.players.p1.deck.unshift(ROAD)
    resolveAction(s, "p1", dino, { type: "reveal", count: 1 }, "テスト")
    assert(s.players.p1.field.nexuses.length === 0, "非剣獣のオープンでは BS44-077 は配置されない")

    s.players.p1.deck.unshift(ROAD)
    resolveAction(s, "p1", wolf, { type: "discard", from: "deck", side: "own", count: 1 }, "テスト")
    assert(s.players.p1.field.nexuses.length === 0, "剣獣の破棄（オープンではない）でも BS44-077 は配置されない")

    s.players.p1.deck.unshift(ROAD)
    resolveAction(s, "p1", wolf, { type: "reveal", count: 1 }, "テスト")
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === ROAD), "剣獣スピリットのオープンで BS44-077 がノーコスト配置")
    assert(
        summonDenial(s, { pid: "p1", cardId: DINO, from: "hand", cause: "effect" }) !== null &&
        summonDenial(s, { pid: "p1", cardId: DINO, from: "burst", cause: "effect", viaBurstAction: true }) === null,
        "BS44-077 e2: バースト以外の無償召喚を封じ、バーストは許可",
    )
}

// =========================================================================
// 5. 前段除外パーツ（CardPick.nexusKind / coresToTrash / keywordSpirit）
// =========================================================================
console.log("=== 5. 前段除外パーツ（BS44-006 / BS44-013 / BS44-035） ===")
{
    // 5-1. BS44-006 シャーマント・ヒヒ（CardPick.nexusKind: "grandwalker"）
    const s = game("hihi-pick")
    s.players.p1.trashCards.push(NEXUS, APOLLON)
    s.players.p1.hand.push(HIHI)
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes(APOLLON) && !s.players.p1.hand.includes(NEXUS), "BS44-006 はトラッシュから創界神のみ回収し通常ネクサスは拾わない")
}
{
    // 5-2. BS44-013 雷轟龍ヴァリヴァース（destroyRedirect: coresToTrash + Lv2-3 リフレッシュコア回収封じ）
    const s = game("valivars")
    enableSoulCore(s)
    const oppSp = put(s, "p2", DINO, 2)
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSp.instanceId }
    const oppResBefore = s.players.p2.reserve
    const oppTrashBefore = s.players.p2.trashCores
    s.players.p1.hand.push(VALIVARS)
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "BS44-013 召喚時で BP20000 以下破壊")
    assert(s.players.p2.reserve === oppResBefore, "coresToTrash で相手リザーブには増えない")
    assert(s.players.p2.trashCores === oppTrashBefore + 2 && (s.players.p2.soulCore as { zone: string } | null)?.zone === "trash", "通常コアとソウルコアが両方トラッシュへ")

    // Lv2-3 アタック時：赤創界神から2コアボイド → 相手次リフレッシュでトラッシュコア回収不可
    const gw = put(s, "p1", APOLLON, 3)
    const vali = s.players.p1.field.spirits.find((sp) => sp.cardId === VALIVARS)!
    s.phase = "attack"
    ok(s, "p1", { type: "attack", instanceId: vali.instanceId })
    assert(gw.cores === 1, "アポローンから2コアボイドへ")
    assert(s.timedEffects.some((te) => te.target.kind === "player" && te.target.pid === "p2" && te.content.some((c) => c.type === "trashCoreReturnCap" && c.max === 0)), "相手次リフレッシュでのトラッシュコア回収上限0が付与")
}
{
    // 5-3. BS44-035 角騎士ギアス・バッシャー（keywordSpirit + chooseActionMode 両モード + onBlocked）
    const s = game("gias")
    const card = getCard(GIAS)
    assert(zoneCardCostAs(s, "p1", card, "hand") === undefined, "《煌臨》スピリット不在時はコスト変更なし")
    const oppK = put(s, "p2", KOURIN_SP, 1)
    assert(zoneCardCostAs(s, "p1", card, "hand") === 5, "相手フィールドに《煌臨》スピリットでコスト5")
    assert(!checkAuraCondition(s, "p1", { keywordSpirit: { side: "own", keyword: "kourin" } }), "side:own は相手のみだと false")
    assert(checkAuraCondition(s, "p1", { keywordSpirit: { side: "opponent", keyword: "kourin" } }), "side:opponent は相手ありで true")
    s.players.p2.field.spirits = []
    put(s, "p1", KOURIN_SP, 1)
    assert(zoneCardCostAs(s, "p1", card, "hand") === 5, "自分フィールドに《煌臨》スピリットでもコスト5")
    assert(checkAuraCondition(s, "p1", { keywordSpirit: { side: "own", keyword: "kourin" } }), "side:own は自分ありで true")
    assert(oppK.cardId === KOURIN_SP, "確認")

    // mode 0: 相手創界神コア全リザーブ
    const s2 = game("gias-mode0", true)
    const oppGw = put(s2, "p2", APOLLON, 4)
    s2.players.p1.hand.push(GIAS)
    ok(s2, "p1", { type: "summon", handIndex: 0, cores: 3 })
    assert(s2.pendingChoice?.kind === "option", "chooseActionMode の option 選択が出ている")
    ok(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    assert(oppGw.cores === 0, "mode 0 で相手創界神のコアすべてをリザーブへ")

    // mode 1: 重疲労
    const s3 = game("gias-mode1", true)
    const oppTarget = put(s3, "p2", DINO, 1)
    s3.players.p1.hand.push(GIAS)
    ok(s3, "p1", { type: "summon", handIndex: 0, cores: 3 })
    ok(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![1]! })
    assert(oppTarget.heavyRested === true, "mode 1 で相手スピリットが重疲労")

    // onBlocked で Lv2 回復
    s2.interactiveTargets = false
    s2.phase = "attack"
    const gias = s2.players.p1.field.spirits.find((sp) => sp.cardId === GIAS)!
    gias.isRested = true
    fireTrigger(s2, "p1", gias, "onBlocked")
    assert(!gias.isRested, "BS44-035 Lv2 ブロックされたとき回復")
}

// =========================================================================
// 6. 追加13枚の残り条文（BS44-039/041/043/044/077/082/086/088/092）
// =========================================================================
console.log("=== 6. 追加13枚の残り条文 ===")
{
    // BS44-039 onAttack / onBlock Lv2 +1コア
    const s = game("hippo-atk-blk")
    const hippo = put(s, "p1", HIPPO, 3)
    fireTrigger(s, "p1", hippo, "onAttack")
    assert(hippo.cores === 4, "BS44-039 アタック時+1コア")
    fireTrigger(s, "p1", hippo, "onBlock")
    assert(hippo.cores === 5, "BS44-039 ブロック時+1コア")
}
{
    // BS44-041 重装甲：赤/白
    const s = game("zanigan-armor")
    const zani = put(s, "p1", ZANIGAN, 1)
    assert(hasHeavyArmorAgainst(zani, ["red"], s) && hasHeavyArmorAgainst(zani, ["white"], s), "BS44-041 重装甲：赤/白")
}
{
    // BS44-043 召喚時・アタック時バウンス
    const s = game("electra-bounce")
    const opp1 = put(s, "p2", DINO, 1)
    s.players.p1.hand.push(ELECTRA)
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "BS44-043 召喚時バウンス")
    const opp2 = put(s, "p2", MON, 1)
    const elec = s.players.p1.field.spirits.find((sp) => sp.cardId === ELECTRA)!
    fireTrigger(s, "p1", elec, "onAttack")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "BS44-043 アタック時バウンス")
}
{
    // BS44-044 Lv3 アタック時 コスト6以上をデッキトップへ戻して回復
    const s = game("garm-lv3")
    const garm = put(s, "p1", GARM, 5)
    const oppBig = put(s, "p2", BIG_SP, 1)
    garm.isRested = true
    fireTrigger(s, "p1", garm, "onAttack")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppBig.instanceId) && s.players.p2.deck[0] === BIG_SP, "BS44-044 Lv3 でコスト6以上をデッキ上へ")
    assert(!garm.isRested, "戻したので回復")
}
{
    // BS44-077 Lv2 剣獣アタック時 +1コア ＋ BS44-082 Lv1-2 界渡/化神が相手によって破壊されたら1ドロー
    const s = game("road-and-world")
    put(s, "p1", ROAD, 2)
    put(s, "p1", WORLD, 1)
    const wolf = put(s, "p1", WOLF, 1)
    const kaiwata = put(s, "p1", BIG_SP, 1)
    s.phase = "attack"
    ok(s, "p1", { type: "attack", instanceId: wolf.instanceId })
    assert(wolf.cores + kaiwata.cores === 3, "BS44-077 Lv2 剣獣アタック時 自分のスピリットに+1コア")

    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", kaiwata.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.hand.length === handBefore + 1, "BS44-082 化神が相手によって破壊されたら1ドロー")
}
{
    // BS44-086 マグネティックフレイム Flash：シンボル2つ以上破壊＋赤創界神1コアボイドで手札に戻る
    const s = game("magflame-flash")
    const gw = put(s, "p1", APOLLON, 2)
    const atk = put(s, "p1", DINO, 1)
    const oppBig = put(s, "p2", GIAS, 1) // ダブルシンボル（緑2）
    s.phase = "attack"
    s.players.p1.hand.push(MAGFLAME)
    ok(s, "p1", { type: "attack", instanceId: atk.instanceId })
    ok(s, "p2", { type: "pass" })
    ok(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppBig.instanceId), "BS44-086 でシンボル2以上の相手スピリット破壊")
    assert(gw.cores === 1, "アポローンから1コアボイドへ")
    assert(s.players.p1.hand.includes(MAGFLAME), "BS44-086 自身が手札に戻る")
}
{
    // BS44-088 スネークビジョン Flash：1個残しリザーブ＋紫創界神1コアボイドでさらに1個リザーブ（消滅）
    const s = game("snakevis-flash")
    const gw = put(s, "p1", OSIRIS, 2)
    const atk = put(s, "p1", DINO, 1)
    const oppSp = put(s, "p2", DINO, 4)
    s.phase = "attack"
    s.players.p1.hand.push(SNAKEVIS)
    ok(s, "p1", { type: "attack", instanceId: atk.instanceId })
    ok(s, "p2", { type: "pass" })
    ok(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(gw.cores === 1, "オシリスから1コアボイドへ")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "1個残し＋追加1個除去で消滅")
}
{
    // BS44-092 アルテミックシールド Flash（エンド＋場貸し）＆ アタックステップ終了時 白創界神1コアボイドでバウンス
    const s = game("artemic-flash")
    const gw = put(s, "p1", ARTEMIS, 2)
    const atk = put(s, "p1", DINO, 1)
    const oppSp = put(s, "p2", DINO, 1)
    s.phase = "attack"
    s.players.p1.hand.push(ARTEMIC)
    ok(s, "p1", { type: "attack", instanceId: atk.instanceId })
    ok(s, "p2", { type: "pass" })
    ok(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.endAttackStepAfterBattle, "BS44-092 でバトル終了後にアタックステップ終了フラグが立つ")
    fireStepTriggers(s, "attack", undefined, "end")
    assert(gw.cores === 1, "アタックステップ終了時にアルテミスから1コアボイドへ")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "相手スピリット1体をバウンス")
}
{
    // 貸し出し中の発生源は、貸す側のステップ効果をもう一度発揮しない（同じターンの2回目のアタックステップで、BP-が二重に乗らない）
    const s = game("lent-step-once")
    const doria = put(s, "p1", "BS35-X05", 1)
    assert(getCard("BS35-X05").name === "果物王ドリアルバ27世", "BS35-X05 はドリアルバ")
    fireStepTriggers(s, "attack")
    const lent = s.players.p1.turnVirtualInstances?.length ?? 0
    assert(lent === 1, `アタックステップ開始時に1つ貸す（${lent}）`)
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== doria.instanceId)
    fireStepTriggers(s, "attack")
    assert((s.players.p1.turnVirtualInstances?.length ?? 0) === 1, "本体が場を離れたあとの2回目のアタックステップでは貸さない")
}

console.log("part1997 OK")
