// smoke パート1996（神煌臨編 第4段-1：創界神コア操作・絞り込み・数え上げ・【界放】・BS44-u01追加8枚。docs/design/GRANDWALKER_PARTS.md §2）
import { assert, createGame, createInstance, currentLevel, destroySpirit, enableSoulCore, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart, viewFor } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"
import { matchingGrandwalkers, nexusKindRules } from "../../shared/rules/grandwalker"
import { canPayResolveShared } from "../../shared/rules/payResolve"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countEffectCounter } from "../../server/src/logic/EffectModules"
import { decideAiAction } from "../../server/src/ai/index"

const APOLLON = "BS44-X07" // 赤・オリン・Lv2=5
const OSIRIS = "BS44-X08" // 紫・エジット・Lv2=4
const ARTEMIS = "BS44-X09" // 白・オリン・Lv2=5
const LOLO = "BS44-XX02" // 6色・Lv2=3
const CHILD = "BS44-CP02" // 6色・Lv2=1
const MON = "SD10-006" // 星竜・コスト3・赤・バニラ
const DINO = "BS01-002" // コスト1・赤・バニラ
const SNAKE = "BS01-034" // バイ・パイソン（妖蛇・コスト3・紫）
const NEXUS = "BS04-086" // 通常のネクサス（古代闘技場）

const MENES = "BS44-024" // 死蠍王メネスコルピオ
const DOLDR = "BS44-046" // 獣王機ドルドレオン
const PENTAN = "BS44-054" // ペンタン皇帝 ～オリン放浪中～
const GAZELLE = "BS44-058" // 砂海の獣人ドルカスガゼル
const PYRAMID = "BS44-063" // ピラミッド・ゴレム
const SATA = "BS44-068" // 大地の蛇サ・タ
const APOLLOV = "BS44-X01" // 太陽神星龍アポロヴルム
const ELK = "BS44-X04" // 月天神獣ファナテック・エルク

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
// 1. GrandwalkerPick 絞り込み・数え上げ
// =========================================================================
console.log("=== 1. GrandwalkerPick 絞り込み・数え上げ ===")
{
    const s = game("gw-pick")
    const ap = put(s, "p1", APOLLON, 5) // 赤1色・オリン・Lv2
    const os = put(s, "p1", OSIRIS, 2) // 紫1色・エジット・Lv1
    const lo = put(s, "p1", LOLO, 3) // 6色・Lv2
    const ch = put(s, "p1", CHILD, 1) // 6色・Lv2
    const waitGw = put(s, "p1", ARTEMIS, 4)
    waitGw.waiting = { kind: "destroy", event: "test" }
    const oppGw = put(s, "p2", ARTEMIS, 3)

    // waiting は除外される
    const ownAll = matchingGrandwalkers(s, "p1", { side: "own" })
    assert(ownAll.length === 4 && !ownAll.some((g) => g.inst.instanceId === waitGw.instanceId), "waiting 除外・自分4枚")

    // side: opponent / any
    const oppAll = matchingGrandwalkers(s, "p1", { side: "opponent" })
    assert(oppAll.length === 1 && oppAll[0]!.inst.instanceId === oppGw.instanceId, "side:opponent")
    const anyAll = matchingGrandwalkers(s, "p1", { side: "any" })
    assert(anyAll.length === 5, "side:any は両方")

    // color（多色も一致） vs onlyColor（単色のみ一致）
    const redAny = matchingGrandwalkers(s, "p1", { side: "own", color: "red" })
    assert(redAny.length === 3 && !redAny.some((g) => g.inst.instanceId === os.instanceId), "color:red は赤と6色")
    const redOnly = matchingGrandwalkers(s, "p1", { side: "own", onlyColor: ["red"] })
    assert(redOnly.length === 1 && redOnly[0]!.inst.instanceId === ap.instanceId, "onlyColor:[red] はアポローンのみ")
    const redOrPurpleOnly = matchingGrandwalkers(s, "p1", { side: "own", onlyColor: ["red", "purple"] })
    assert(redOrPurpleOnly.length === 2, "onlyColor:[red,purple] はアポローンとオシリス")

    // family / name / nameIncludes
    assert(matchingGrandwalkers(s, "p1", { side: "own", family: "エジット" }).length === 1, "family:エジット")
    assert(matchingGrandwalkers(s, "p1", { side: "own", name: "創界神オシリス" }).length === 1, "name 完全一致")
    assert(matchingGrandwalkers(s, "p1", { side: "own", nameIncludes: "ロロ" }).length === 2, "nameIncludes:ロロ")

    // minCores / maxCores / level
    assert(matchingGrandwalkers(s, "p1", { side: "own", minCores: 3 }).length === 2, "minCores:3 はアポローン(5)とロロ(3)")
    assert(matchingGrandwalkers(s, "p1", { side: "own", maxCores: 2 }).length === 2, "maxCores:2 はオシリス(2)と幼きロロ(1)")
    assert(matchingGrandwalkers(s, "p1", { side: "own", level: 2 }).length === 3, "level:2 はアポローン・ロロ・幼きロロ")
    assert(matchingGrandwalkers(s, "p1", { side: "own", level: 1 }).length === 1 && matchingGrandwalkers(s, "p1", { side: "own", level: 1 })[0]!.inst.instanceId === os.instanceId, "level:1 はオシリスのみ")

    // EffectCounter { grandwalkers }
    assert(countEffectCounter(s, "p1", "p2", null, { grandwalkers: { side: "own", onlyColor: ["red"] } }) === 1, "countEffectCounter grandwalkers")
    assert(lo.cores === 3 && ch.cores === 1, "数え上げでコアが変わらない")
}

// =========================================================================
// 2. takeGrandwalkerCores（one / spread / 不足 / ソウルコア / all / each / upTo / 各行き先）
// =========================================================================
console.log("=== 2. takeGrandwalkerCores 基本・例外・各行き先 ===")
{
    // spread: 2つの創界神から合わせて3個取る
    const s = game("gw-take-spread")
    const g1 = put(s, "p1", APOLLON, 2)
    const g2 = put(s, "p1", OSIRIS, 1)
    const sp = put(s, "p1", MON, 1)
    resolveAction(s, "p1", sp, {
        type: "pay",
        cost: { type: "takeGrandwalkerCores", pick: { side: "own" }, to: "void", count: 3, share: "spread" },
        then: { type: "draw", count: 1 },
    }, undefined)
    assert(g1.cores === 0 && g2.cores === 0 && s.players.p1.hand.length === 1, "spread で2つから計3個取ってドロー")
}
{
    // 不足時はコアも減らず then も起きない
    const s = game("gw-take-short")
    const g1 = put(s, "p1", APOLLON, 1)
    const g2 = put(s, "p1", OSIRIS, 1)
    const sp = put(s, "p1", MON, 1)
    assert(!canPayResolveShared(s, "p1", sp, { type: "takeGrandwalkerCores", pick: { side: "own" }, to: "void", count: 3, share: "spread" }, undefined, "spirit"), "合計2個で3個必要は払えない")
    resolveAction(s, "p1", sp, {
        type: "pay",
        cost: { type: "takeGrandwalkerCores", pick: { side: "own" }, to: "void", count: 3, share: "spread" },
        then: { type: "draw", count: 1 },
    }, undefined)
    assert(g1.cores === 1 && g2.cores === 1 && s.players.p1.hand.length === 0, "不足時はコアも減らずドローもしない")
}
{
    // Q22727: [ソウルコア]はボイドに置けない（to:"void" から除外）
    const s = game("gw-take-soul")
    enableSoulCore(s)
    const g1 = put(s, "p1", APOLLON, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: g1.instanceId }
    const sp = put(s, "p1", MON, 1)
    assert(!canPayResolveShared(s, "p1", sp, { type: "takeGrandwalkerCores", pick: { side: "own" }, to: "void", count: 1, share: "one" }, undefined, "spirit"), "ソウルコアのみの創界神からボイドには置けない")
    resolveAction(s, "p1", sp, {
        type: "pay",
        cost: { type: "takeGrandwalkerCores", pick: { side: "own" }, to: "void", count: 1, share: "one" },
        then: { type: "draw", count: 1 },
    }, undefined)
    assert(g1.cores === 1 && s.players.p1.hand.length === 0, "ソウルコアのみではボイドへ払えず不発")

    // 通常コア1＋ソウルコア1なら1個だけボイドへ置け、ソウルコアは残る
    g1.cores = 2
    resolveAction(s, "p1", sp, {
        type: "takeGrandwalkerCores", pick: { side: "own" }, to: "void", count: 1, share: "one",
    }, undefined)
    assert(g1.cores === 1 && s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === g1.instanceId, "通常コア1個だけボイドに置きソウルコアが残る")
}
{
    // count:"all"・share:"each"・to:"ownerReserve" / "ownTrash" / "self" / "ownSpirit"
    const s = game("gw-take-dests")
    const oppG1 = put(s, "p2", APOLLON, 2)
    const oppG2 = put(s, "p2", OSIRIS, 3)
    const sp = put(s, "p1", MON, 1)
    const oppResBefore = s.players.p2.reserve
    resolveAction(s, "p1", sp, {
        type: "takeGrandwalkerCores", pick: { side: "opponent" }, to: "ownerReserve", count: 1, share: "each",
    }, undefined)
    assert(oppG1.cores === 1 && oppG2.cores === 2 && s.players.p2.reserve === oppResBefore + 2, "each で相手の創界神それぞれから1個ずつ相手リザーブへ")

    resolveAction(s, "p1", sp, {
        type: "takeGrandwalkerCores", pick: { side: "opponent" }, to: "ownTrash", count: "all", share: "each",
    }, undefined)
    assert(oppG1.cores === 0 && oppG2.cores === 0 && s.players.p1.trashCores === 3, "count:all + each で全コア移動")

    const ownG = put(s, "p1", APOLLON, 4)
    const ally = put(s, "p1", DINO, 1)
    resolveAction(s, "p1", sp, {
        type: "takeGrandwalkerCores", pick: { side: "own" }, to: "self", count: 2, share: "one",
    }, undefined)
    assert(ownG.cores === 2 && sp.cores === 3, "to:self で発生源スピリットに置かれる")

    resolveAction(s, "p1", sp, {
        type: "takeGrandwalkerCores", pick: { side: "own" }, to: "ownSpirit", count: 2, share: "one",
    }, undefined)
    assert(ownG.cores === 0 && sp.cores + ally.cores === 6, "to:ownSpirit で自分のスピリットに置かれる")
}
{
    // upTo + lastGrandwalkerCores（「1個につき」）
    const s = game("gw-take-upto")
    const g1 = put(s, "p1", APOLLON, 3)
    const sp = put(s, "p1", MON, 1)
    resolveAction(s, "p1", sp, {
        type: "sequence",
        actions: [
            { type: "takeGrandwalkerCores", pick: { side: "own" }, to: "void", count: 5, share: "one", upTo: true },
            { type: "draw", count: 1, countCounter: "lastGrandwalkerCores" },
        ],
    }, undefined)
    assert(g1.cores === 0 && s.players.p1.hand.length === 3, "upTo で最大3個取り lastGrandwalkerCores=3 で3枚ドロー")
}

// =========================================================================
// 3. placeGrandwalkerCores（各取り元・coreLimit・ボイド増加誘発なし・pay不成立）
// =========================================================================
console.log("=== 3. placeGrandwalkerCores 各取り元・coreLimit・誘発 ===")
{
    const childCard = CARD_DB.get(CHILD)!
    const origLimit = childCard.coreLimit
    childCard.coreLimit = 3
    try {
        const s = game("gw-place-froms")
        const ch = put(s, "p1", CHILD, 2) // coreLimit: 3
        const sp = put(s, "p1", MON, 3)

        // coreLimit 3 に対して2個置こうとしても1個しか増えない（上限3）
        resolveAction(s, "p1", sp, {
            type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 2, share: "one",
        }, undefined)
        assert(ch.cores === 3, "coreLimit:3 の創界神は上限3で止まる")

        // 上限いっぱいの創界神しか無いときは pay 不成立
        assert(!canPayResolveShared(s, "p1", sp, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 1, share: "one" }, undefined, "spirit"), "上限いっぱいなら placeGrandwalkerCores は払えない")
        resolveAction(s, "p1", sp, {
            type: "pay",
            cost: { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 1, share: "one" },
            then: { type: "draw", count: 1 },
        }, undefined)
        assert(s.players.p1.hand.length === 0, "上限いっぱいの pay は不発")

        // ownTrash / ownLife / self からの移動
        const ap = put(s, "p1", APOLLON, 0)
        s.players.p1.trashCores = 2
        resolveAction(s, "p1", sp, {
            type: "placeGrandwalkerCores", pick: { side: "own", name: "創界神アポローン" }, from: "ownTrash", count: 2, share: "one",
        }, undefined)
        assert(ap.cores === 2 && s.players.p1.trashCores === 0, "from:ownTrash")

        const lifeBefore = s.players.p1.life
        resolveAction(s, "p1", sp, {
            type: "placeGrandwalkerCores", pick: { side: "own", name: "創界神アポローン" }, from: "ownLife", count: 1, share: "one",
        }, undefined)
        assert(ap.cores === 3 && s.players.p1.life === lifeBefore - 1, "from:ownLife")

        resolveAction(s, "p1", sp, {
            type: "placeGrandwalkerCores", pick: { side: "own", name: "創界神アポローン" }, from: "self", count: 2, share: "one",
        }, undefined)
        assert(ap.cores === 5 && sp.cores === 1, "from:self")

        // payResolve の必要数判定：トラッシュ1個では count:2 を払えない、each 2体×2個は4個必要、上限残り1個なら1個で払える
        const os = put(s, "p1", OSIRIS, 0)
        s.players.p1.trashCores = 1
        assert(!canPayResolveShared(s, "p1", sp, { type: "placeGrandwalkerCores", pick: { side: "own", name: "創界神アポローン" }, from: "ownTrash", count: 2, share: "spread" }, undefined, "spirit"), "トラッシュ1個で2個必要は払えない")
        s.players.p1.trashCores = 3
        assert(!canPayResolveShared(s, "p1", sp, { type: "placeGrandwalkerCores", pick: { side: "own", family: "エジット" }, from: "ownTrash", count: 4, share: "each" }, undefined, "spirit"), "each で必要数不足は払えない")
        ch.cores = 2 // coreLimit:3 に対して空き1個
        s.players.p1.trashCores = 1
        assert(canPayResolveShared(s, "p1", sp, { type: "placeGrandwalkerCores", pick: { side: "own", name: "幼き創界神ロロ" }, from: "ownTrash", count: 2, share: "spread" }, undefined, "spirit"), "coreLimit で残り1個しか置けないときは1個あれば払える")
        assert(os.cores === 0, "判定だけではコアが動かない")
    } finally {
        if (origLimit === undefined) delete childCard.coreLimit
        else childCard.coreLimit = origLimit
    }
}
{
    // 「このネクサスの効果以外でコアを置けない」個体（coreIntakeSelfOnly）でも、自身の効果の to:"self" は置ける
    const s = game("gw-core-intake-refused")
    const ap = put(s, "p1", APOLLON, 3)
    const refused = put(s, "p1", "BS23-072", 1) // coreIntakeSelfOnly を持つカード
    assert(canPayResolveShared(s, "p1", refused, { type: "takeGrandwalkerCores", pick: { side: "own", color: "red" }, to: "self", count: 1, share: "spread" }, undefined, "nexus"), "自身の効果でだけコアを置ける個体の to:self は払える")
    resolveAction(s, "p1", refused, {
        type: "pay",
        cost: { type: "takeGrandwalkerCores", pick: { side: "own", color: "red" }, to: "self", count: 1, share: "spread" },
        then: { type: "draw", count: 1 },
    }, undefined)
    assert(ap.cores === 2 && refused.cores === 2 && s.players.p1.hand.length === 1, "自身の効果でだけコアを置ける個体は、自身の効果で創界神ネクサスのコアを置ける")
}

// =========================================================================
// 4. 対話選択・中断再開・辞退（interactiveTargets = true）
// =========================================================================
console.log("=== 4. 対話選択・中断再開・辞退 ===")
{
    const s = game("gw-interactive-spread", true)
    const g1 = put(s, "p1", APOLLON, 2)
    const g2 = put(s, "p1", LOLO, 2)
    const sp = put(s, "p1", MON, 1)
    resolveAction(s, "p1", sp, {
        type: "takeGrandwalkerCores", pick: { side: "own", color: "red" }, to: "self", count: 3, share: "spread",
    }, undefined)
    assert(s.pendingChoice !== null && s.pendingChoice.coreSpread !== undefined, "2つの創界神からspreadで coreSpread 選択待ち")
    ok(s, "p1", { type: "resolveChoice", instanceId: g1.instanceId })
    ok(s, "p1", { type: "resolveChoice", instanceId: g1.instanceId })
    // 残り1個は候補が g2 のみなので自動解決される
    assert(s.pendingChoice === null && g1.cores === 0 && g2.cores === 1 && sp.cores === 4, "spread で2個+1個=3個が self に移る")
}
{
    // upTo 対話で「2個」を選び、さらに2つの創界神から選ぶ（self 引き継ぎ確認）
    const s = game("gw-interactive-upto", true)
    const g1 = put(s, "p1", APOLLON, 3)
    const g2 = put(s, "p1", OSIRIS, 3)
    const sp = put(s, "p1", MON, 1)
    resolveAction(s, "p1", sp, {
        type: "sequence",
        actions: [
            { type: "takeGrandwalkerCores", pick: { side: "own" }, to: "self", count: 3, share: "one", upTo: true },
            { type: "draw", count: 1, countCounter: "lastGrandwalkerCores" },
        ],
    }, undefined)
    assert(s.pendingChoice !== null && s.pendingChoice.options?.includes("2") === true, "個数ステッパー選択待ち")
    ok(s, "p1", { type: "resolveChoice", option: "2" })
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.includes(g1.instanceId) && s.pendingChoice.candidates.includes(g2.instanceId), "取り元の創界神選択待ち")
    ok(s, "p1", { type: "resolveChoice", instanceId: g2.instanceId })
    assert(s.pendingChoice === null && g1.cores === 3 && g2.cores === 1 && sp.cores === 3 && s.players.p1.hand.length === 2, "2個をオシリスからselfに移し2枚ドロー")
}
{
    // placeGrandwalkerCores の置き先選択
    const s = game("gw-interactive-place", true)
    const g1 = put(s, "p1", OSIRIS, 1)
    const g2 = put(s, "p1", OSIRIS, 1)
    const sp = put(s, "p1", MON, 1)
    resolveAction(s, "p1", sp, {
        type: "placeGrandwalkerCores", pick: { side: "own", family: "エジット" }, from: "void", count: 1, share: "one",
    }, undefined)
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.length === 2, "置き先の創界神2つが候補")
    ok(s, "p1", { type: "resolveChoice", instanceId: g2.instanceId })
    assert(s.pendingChoice === null && g1.cores === 1 && g2.cores === 2, "選んだ2枚目に+1")
}
{
    // ライフから2個を別々の創界神に置く：選択待ちを挟んでも、減ったライフは2つとして1回の誘発に渡る（BS41-077 で数える）
    const s = game("gw-life-spread", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const g1 = put(s, "p1", OSIRIS, 1)
    const g2 = put(s, "p1", OSIRIS, 1)
    put(s, "p1", "BS41-077", 0)
    assert(getCard("BS41-077").name === "緑に飲まれた寺院", "BS41-077 は緑に飲まれた寺院")
    const sp = put(s, "p1", MON, 1)
    resolveAction(s, "p1", sp, {
        type: "placeGrandwalkerCores", pick: { side: "own", family: "エジット" }, from: "ownLife", count: 2, share: "spread",
    }, undefined)
    ok(s, "p1", { type: "resolveChoice", instanceId: g1.instanceId })
    ok(s, "p1", { type: "resolveChoice", instanceId: g2.instanceId })
    assert(s.players.p1.life === 3 && g1.cores === 2 && g2.cores === 2, "ライフ2つを1個ずつ置く")
    assert(s.players.p1.hand.length === 2, `減ったライフ2つぶんドローする（${s.players.p1.hand.length}枚）`)
}

// =========================================================================
// 5. 追加8枚のカード動作検証（全節）
// =========================================================================
console.log("=== 5. 追加8枚のカード動作検証 ===")

// BS44-024 死蠍王メネスコルピオ
{
    const s = game("card-024")
    const os = put(s, "p1", OSIRIS, 2)
    const oppRested = put(s, "p2", DINO, 1)
    oppRested.isRested = true
    const oppFresh = put(s, "p2", DINO, 1)
    s.players.p1.trashCards = [SNAKE]
    s.players.p1.hand = [MENES]
    // e1: 召喚時 妖蛇回収→疲労相手破壊
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
    assert(s.players.p1.hand.includes(SNAKE), "BS44-024 e1: 妖蛇を手札に戻す")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === oppFresh.instanceId, "BS44-024 e1: 疲労状態の相手スピリット1体破壊")

    // e3: Lv2メイン起動 ターンに1回 創界神オシリス1→ボイドで相手1体疲労（召喚時にオシリスの《神託》で2→3になった後に1消費→2）
    const menes = s.players.p1.field.spirits[0]!
    ok(s, "p1", { type: "activateAbility", instanceId: menes.instanceId, effectId: "BS44-024-e3" })
    assert(os.cores === 2 && oppFresh.isRested, "BS44-024 e3: オシリスから1個ボイドで相手疲労")
    // 2回目はターンに1回で通らない
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: menes.instanceId, effectId: "BS44-024-e3" }) !== null, "BS44-024 e3: 同ターン2回目は不可")

    // e2: アタック時 妖蛇回収→疲労相手破壊
    s.players.p1.trashCards = [SNAKE]
    s.phase = "attack"
    ok(s, "p1", { type: "attack", instanceId: menes.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "BS44-024 e2: アタック時にも回収→疲労破壊")
}

// BS44-046 獣王機ドルドレオン
{
    const s = game("card-046")
    const art = put(s, "p1", ARTEMIS, 2)
    const dol = put(s, "p1", DOLDR, 2) // Lv2
    const oppSp = put(s, "p2", DINO, 1)
    s.phase = "attack"

    // e2: ライフ4ではブロック可、ライフ3以下ではブロック不可
    s.players.p1.life = 4
    assert(canBlock(s, "p2", oppSp, "p1", dol) === null, "BS44-046 e2: ライフ4ならブロック可")
    s.players.p1.life = 3
    assert(canBlock(s, "p2", oppSp, "p1", dol) !== null, "BS44-046 e2: ライフ3以下ならブロックされない")

    // e3: Lv2アタック時 白の創界神1→ボイドで回復
    ok(s, "p1", { type: "attack", instanceId: dol.instanceId })
    assert(art.cores === 1 && !dol.isRested, "BS44-046 e3: 白の創界神1個ボイドで自身回復")
}

// BS44-054 ペンタン皇帝 ～オリン放浪中～
{
    const s = game("card-054")
    const oppGw = put(s, "p2", APOLLON, 2)
    s.players.p1.hand = [PENTAN]
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(oppGw.cores === 1 && s.players.p1.hand.length === 1, "BS44-054 e1: 相手の創界神1個ボイドで1ドロー")
}

// BS44-058 砂海の獣人ドルカスガゼル
{
    const s = game("card-058")
    const gw = put(s, "p1", APOLLON, 1)
    const gaz = put(s, "p1", GAZELLE, 1)
    // 相手による破壊時 → 創界神しか無ければ創界神に+1
    destroySpirit(s, "p1", gaz.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(gw.cores === 2, "BS44-058 e1: 相手破壊時に創界神へコア+1")

    // 通常ネクサスしか無ければ通常ネクサスに+1
    const s2 = game("card-058-nex")
    const nex = put(s2, "p1", NEXUS, 1)
    const gaz2 = put(s2, "p1", GAZELLE, 1)
    destroySpirit(s2, "p1", gaz2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(nex.cores === 2, "BS44-058 e1: 通常ネクサスへコア+1")

    // 自分の効果による破壊では発揮しない
    const s3 = game("card-058-own")
    const gw3 = put(s3, "p1", APOLLON, 1)
    const gaz3 = put(s3, "p1", GAZELLE, 1)
    destroySpirit(s3, "p1", gaz3.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(gw3.cores === 1, "BS44-058 e1: 自分の破壊では発揮しない")
}

// BS44-063 ピラミッド・ゴレム
{
    const s = game("card-063")
    const gw = put(s, "p1", OSIRIS, 3)
    const pyr = put(s, "p1", PYRAMID, 1)
    s.phase = "attack"
    // 1回目アタック: ボイド+1、創界神1→ボイドで回復
    ok(s, "p1", { type: "attack", instanceId: pyr.instanceId })
    assert(pyr.cores === 2 && gw.cores === 2 && !pyr.isRested, "BS44-063 e1: 1回目アタックで+1コア＆回復")
    // バトルを終わらせて2回目アタック: ボイド+1は起きるが回復はターンに1回で起きない
    ok(s, "p2", { type: "pass" })
    ok(s, "p1", { type: "pass" })
    ok(s, "p2", { type: "takeLife" })
    ok(s, "p1", { type: "attack", instanceId: pyr.instanceId })
    assert(pyr.cores === 3 && gw.cores === 2 && pyr.isRested, "BS44-063 e1: 2回目アタックは+1コアのみで回復しない")

    // 確認で断った後、同じターンの次のアタックでは使える（ターンに1回を消費しない）
    const s2 = game("card-063-decline", true)
    const gw2 = put(s2, "p1", OSIRIS, 3)
    const pyr2 = put(s2, "p1", PYRAMID, 1)
    s2.phase = "attack"
    ok(s2, "p1", { type: "attack", instanceId: pyr2.instanceId })
    assert(pyr2.cores === 2 && s2.pendingChoice !== null, "BS44-063 e1: 1回目アタックで支払い確認が出る")
    ok(s2, "p1", { type: "resolveChoice" })
    assert(gw2.cores === 3 && pyr2.isRested, "BS44-063 e1: 断ればコアも減らず回復しない")
    ok(s2, "p2", { type: "pass" })
    ok(s2, "p1", { type: "pass" })
    ok(s2, "p2", { type: "takeLife" })
    pyr2.isRested = false
    ok(s2, "p1", { type: "attack", instanceId: pyr2.instanceId })
    assert(pyr2.cores === 3 && s2.pendingChoice !== null, "BS44-063 e1: 断った後の同じターン2回目アタックでも支払い確認が出る")
    ok(s2, "p1", { type: "resolveChoice", option: "発動する" })
    assert(gw2.cores === 2 && !pyr2.isRested, "BS44-063 e1: 2回目で支払えば回復する")
}

// BS44-068 大地の蛇サ・タ
{
    const s = game("card-068")
    const os = put(s, "p1", OSIRIS, 1) // エジット
    const ap = put(s, "p1", APOLLON, 1) // オリン（対象外）
    const host = put(s, "p1", PYRAMID, 1) // コスト4（合体条件を満たす）
    const oppSp = put(s, "p2", DINO, 3)
    s.players.p1.hand = [SATA]
    // e1: 召喚時 エジット創界神に+1（合体して召喚）
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 0, braveTargetInstanceId: host.instanceId })
    assert(os.cores === 2 && ap.cores === 1, "BS44-068 e1: エジットの創界神にだけ+1")

    // e2: 合体中アタック時、創界神ありならコア2個リザーブへ
    s.phase = "attack"
    ok(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(oppSp.cores === 1, "BS44-068 e2: 創界神ありで2個リザーブへ")

    // 創界神なしなら1個リザーブへ
    const s2 = game("card-068-nogw")
    const host2 = put(s2, "p1", PYRAMID, 1)
    const oppSp2 = put(s2, "p2", DINO, 3)
    s2.players.p1.hand = [SATA]
    ok(s2, "p1", { type: "summon", handIndex: 0, cores: 0, braveTargetInstanceId: host2.instanceId })
    s2.phase = "attack"
    ok(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    assert(oppSp2.cores === 2, "BS44-068 e2: 創界神なしで1個リザーブへ")
}

// BS44-X01 太陽神星龍アポロヴルム
{
    const s = game("card-X01")
    const ap = put(s, "p1", APOLLON, 3)
    const star = put(s, "p1", MON, 1)
    star.isRested = true
    const apo = put(s, "p1", APOLLOV, 3) // Lv2
    const oppLow = put(s, "p2", DINO, 1) // BP1000
    const oppHigh = put(s, "p2", DOLDR, 2) // BP10000
    s.phase = "attack"
    ok(s, "p1", { type: "attack", instanceId: apo.instanceId })
    // e2: 最高BP（DOLDR）破壊、e3: 【界放：2】赤創界神2→self で星竜回復
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === oppLow.instanceId, "BS44-X01 e2: 最もBPの高い相手を破壊")
    assert(ap.cores === 1 && apo.cores === 5 && (!apo.isRested || !star.isRested), "BS44-X01 e3: 赤創界神2個を自身に置き星竜1体回復")
    assert(oppHigh.cardId === DOLDR, "破壊対象確認")

    // トラッシュの[ソウルコア]以外2個からも払える（ソウルコアのみでは払えない）
    const s2 = game("card-X01-trash")
    enableSoulCore(s2)
    s2.players.p1.trashCores = 2
    s2.players.p1.soulCore = { zone: "trash" } // 通常コア1 + ソウルコア1 → 払えない
    const apo2 = put(s2, "p1", APOLLOV, 3)
    s2.phase = "attack"
    ok(s2, "p1", { type: "attack", instanceId: apo2.instanceId })
    assert(apo2.cores === 3 && apo2.isRested, "BS44-X01 e3: トラッシュ通常コア1+ソウルコア1では払えず不発")

    const s3 = game("card-X01-trash-ok")
    enableSoulCore(s3)
    s3.players.p1.trashCores = 3
    s3.players.p1.soulCore = { zone: "trash" } // 通常コア2 + ソウルコア1 → 払える
    const apo3 = put(s3, "p1", APOLLOV, 3)
    s3.phase = "attack"
    ok(s3, "p1", { type: "attack", instanceId: apo3.instanceId })
    assert(apo3.cores === 5 && !apo3.isRested && s3.players.p1.trashCores === 1, "BS44-X01 e3: トラッシュのソウルコア以外2個で回復")
}

// BS44-X01 e1: フラッシュ《煌臨：星竜＆コスト3以上》『自分のターン』
{
    const scene = (seed: string, turnPid: PlayerId, hostId: string): { s: GameState; host: CardInstance } => {
        const s = game(seed)
        s.turnPlayer = turnPid
        const atk = put(s, turnPid, DINO, 1)
        const host = put(s, "p1", hostId, 1)
        enableSoulCore(s, { zone: "reserve" })
        ok(s, turnPid, { type: "nextPhase" })
        ok(s, turnPid, { type: "attack", instanceId: atk.instanceId })
        if (turnPid === "p1") ok(s, "p2", { type: "pass" })
        s.players.p1.hand = [APOLLOV]
        return { s, host }
    }
    const kourin = (v: { s: GameState; host: CardInstance }): string | null => handleAction(v.s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: v.host.instanceId })
    const own = scene("x01-kourin-own", "p1", MON)
    assert(kourin(own) === null && own.host.cardId === APOLLOV && own.s.players.p1.soulCore?.zone === "trash", "BS44-X01 e1: 星竜＆コスト3に煌臨し、[ソウルコア]はトラッシュへ")
    const opp = scene("x01-kourin-opp", "p2", MON)
    assert(kourin(opp) !== null && opp.host.cardId === MON, "BS44-X01 e1: 相手のターンには煌臨できない")
    const low = scene("x01-kourin-low", "p1", DINO)
    assert(kourin(low) !== null && low.host.cardId === DINO, "BS44-X01 e1: 星竜でないコスト1には煌臨できない")
}

// BS44-X04 月天神獣ファナテック・エルク（＋Q7756 【界放】でLvアップ）
{
    // 白創界神あり・対話で【界放：1】を選ぶ → Lv1(1コア)→Lv2(2コア) に上がり、デッキ上に戻す
    const s = game("card-X04-kaihou", true)
    const art = put(s, "p1", ARTEMIS, 2)
    const opp1 = put(s, "p2", MON, 1)
    s.players.p1.hand = [ELK]
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    for (let i = 0; i < 8 && s.pendingChoice !== null; i++) {
        const ch = s.pendingChoice
        if (ch.options) {
            const pickOpt =
                ch.options.find((o) => o.includes("かわりにデッキの上")) ??
                ch.options.find((o) => o.includes("ファナテック")) ??
                ch.options.find((o) => o.includes("置かない")) ??
                ch.options[0]!
            ok(s, "p1", { type: "resolveChoice", option: pickOpt })
        } else if (ch.candidates.includes(opp1.instanceId)) {
            ok(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
        } else if (ch.candidates.length > 0) {
            ok(s, "p1", { type: "resolveChoice", instanceId: ch.candidates[0]! })
        } else {
            break
        }
    }
    const elk = s.players.p1.field.spirits[0]!
    // アルテミスは《神託》で+1されるか否かに関わらず、【界放：1】で elk が Lv2 になり MON がデッキ上へ戻る
    assert(elk.cores === 2 && currentLevel(elk).level === 2, `Q7756: 【界放：1】で置いたコアによりLv1→Lv2に上昇 (elk.cores=${elk.cores}, art.cores=${art.cores})`)
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.deck[0] === MON, `BS44-X04 e1: デッキの上に戻った (spirits=${s.players.p2.field.spirits.length}, top=${s.players.p2.deck[0]})`)

    // 白創界神なし → デッキの下に戻す
    const s2 = game("card-X04-bottom")
    put(s2, "p2", MON, 1)
    s2.players.p1.hand = [ELK]
    ok(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.deck[s2.players.p2.deck.length - 1] === MON, `BS44-X04 e1: 白創界神なしでデッキの下に戻す (spirits=${s2.players.p2.field.spirits.length}, bottom=${s2.players.p2.deck[s2.players.p2.deck.length - 1]})`)

    // e3: Lv2アタック時 相手スピリット1体をデッキの上か下に戻す
    const s3 = game("card-X04-atk")
    const elk3 = put(s3, "p1", ELK, 2)
    put(s3, "p2", MON, 1)
    s3.phase = "attack"
    ok(s3, "p1", { type: "attack", instanceId: elk3.instanceId })
    assert(s3.players.p2.field.spirits.length === 0, "BS44-X04 e3: アタック時に相手スピリット1体をデッキに戻す")
}

// =========================================================================
// 6. AI が創界神コア選択待ちで止まらず解決できること
// =========================================================================
console.log("=== 6. AI 創界神コア選択 ===")
{
    const s = game("gw-ai", true)
    const g1 = put(s, "p1", APOLLON, 2)
    const g2 = put(s, "p1", LOLO, 2)
    const sp = put(s, "p1", MON, 1)
    resolveAction(s, "p1", sp, {
        type: "takeGrandwalkerCores", pick: { side: "own", color: "red" }, to: "self", count: 3, share: "spread",
    }, undefined)
    assert(s.pendingChoice !== null, "AIテスト: 選択待ち発生")
    let guard = 0
    while (s.pendingChoice !== null && guard++ < 10) {
        const move = decideAiAction(s, "p1")
        assert(move !== null, "decideAiAction が解決手を返せる")
        if (move !== null) ok(s, "p1", move.action)
    }
    assert(s.pendingChoice === null && g1.cores + g2.cores === 1 && sp.cores === 4, "AI が創界神2つから3個取り切って解決完了")
}

console.log("✅ part1996: 全テスト通過")
