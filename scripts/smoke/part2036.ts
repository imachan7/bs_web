// smoke パート2036（BS45-u11 の11枚＋新部品 G45-1/3/4/5/6/8/9/17/24/35）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { ALL_CARDS, CARD_DB } from "../../server/src/logic/GameState"
import { coreZoneChoiceId } from "../../shared/rules"
import { countSymbols } from "../../shared/rules/symbols"
import { summonDenial } from "../../shared/rules/summonGate"
import { kourinCheckCard } from "../../shared/rules/kourin"
import { KOURIN_MODE_AS_PRINTED } from "../../server/src/types/kourin"
import { battleLockedByConstraint } from "../../shared/rules/constraints"
import { unblockableReason } from "../../shared/block"
import { activeFlashSummonFromHand } from "../../shared/rules/keywordState"
import { attackStepEndBlockedByEffect } from "../../shared/rules/attackStepGate"

const CORVUS = "BS45-002" // コルヴスワイバーン（赤・スピリット・コスト3）
const THUNDER_EAGLE = "BS45-009" // サンダー・Z・イーグル（赤・スピリット・コスト9）
const MENELAOS = "BS45-027" // トロイオンの勇士メネラオス（緑・スピリット・コスト4・剣獣）
const MIRABILIS = "BS45-031" // 鋸騎士ミラビリス（緑・スピリット・コスト7）
const LEMUR = "BS45-035" // ポインター・キツネザル（白・スピリット・コスト3・機獣）
const NATIEL = "BS45-046" // エジットの天使ナティエル（黄・スピリット・コスト3・界渡/天霊）
const KABAMENES = "BS45-066" // 砂海賊王カバメネス（青・スピリット・コスト6・獣頭）
const BLUE_TIGER = "BS45-072" // ブルーブラッドタイガー（白・アルティメット・コスト6・機獣）
const HERMES_TEMPLE = "BS45-087" // ヘルメスの竜巻神殿（緑・ネクサス・コスト4）
const MUGEN_SHOKO = "BS45-10thX03" // 究極神皇ムゲンショコイアン・ドラゴン（6色・アルティメット・コスト7）
const SETH = "BS45-X09" // 創界神セト（青・創界神ネクサス・コスト2・エジット）

const APOLLON = "BS44-X07" // 創界神アポローン（赤1色・創界神）
const ARTEMIS = "BS44-X09" // 創界神アルテミス（白1色・創界神）
const HERMES = "BS45-X07" // 創界神ヘルメス（緑1色・創界神）
if (!CARD_DB.has(HERMES)) {
    const base = CARD_DB.get(APOLLON)!
    CARD_DB.set(HERMES, { ...base, cardId: HERMES, name: "創界神ヘルメス", colors: ["green"], symbol: ["green"], effects: [] })
}
const LOLO6 = "BS44-XX02" // 創界神ロロ（6色・創界神）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const TENREI_ULT = "BS45-073" // エジットの天使ティティエル（黄・アルティメット・コスト3・天霊）
const SAKAI_LOW = "BS45-060" // 砂海兵カンズィール（青・スピリット・コスト3・砂海）
const HERO_BEAST = "BS44-029" // 英雄獣（緑・スピリット）

// 既存カードから条件に合う補助カードを動的に引く
const ARMOR_SPIRIT = ALL_CARDS.find(
    (c) =>
        c.type === "spirit" &&
        c.effects.some(
            (e) =>
                e.kind === "keyword" &&
                (e.keyword === "armor" || e.keyword === "heavyArmor") &&
                (e.levels === null || e.levels.includes(1)) &&
                e.colors !== undefined &&
                e.colors.length > 0 &&
                e.condition === undefined &&
                e.whileCombined === undefined,
        ),
)!.cardId
const KIJU_C6_SPIRIT = ALL_CARDS.find(
    (c) => c.type === "spirit" && c.cost === 6 && c.family.includes("機獣"),
)!.cardId
const KIJU_C5_SPIRIT = ALL_CARDS.find(
    (c) => c.type === "spirit" && c.cost === 5 && c.family.includes("機獣"),
)!.cardId
const BLUE_NEXUS_C3 = ALL_CARDS.find(
    (c) => c.type === "nexus" && c.nexusKind === "normal" && c.colors.includes("blue") && c.cost >= 3,
)!.cardId
const BLUE_NEXUS_C2 = ALL_CARDS.find(
    (c) => c.type === "nexus" && c.nexusKind === "normal" && c.colors.includes("blue") && c.cost <= 2,
)!.cardId
const YELLOW_GW = ALL_CARDS.find(
    (c) => c.type === "nexus" && c.nexusKind === "grandwalker" && c.colors.length === 1 && c.colors[0] === "yellow",
)?.cardId
const HERO_BEAST_SPIRIT = ALL_CARDS.find(
    (c) => c.type === "spirit" && c.name.includes("英雄獣"),
)!.cardId
const KAIWATA_SPIRIT = ALL_CARDS.find(
    (c) => c.type === "spirit" && c.family.includes("界渡") && c.cost <= 4,
)!.cardId
const COST10_SPIRIT = ALL_CARDS.find((c) => c.type === "spirit" && c.cost >= 10)!.cardId
const COST9_SPIRIT = ALL_CARDS.find((c) => c.type === "spirit" && c.cost === 9)!.cardId
const COST3_JUTO_SPIRIT = ALL_CARDS.find(
    (c) => c.type === "spirit" && c.cost >= 3 && c.family.includes("獣頭"),
)!.cardId
const COST2_JUTO_SPIRIT = ALL_CARDS.find(
    (c) => c.type === "spirit" && c.cost <= 2 && c.family.includes("獣頭"),
)?.cardId
const JUTO_ULT = ALL_CARDS.find(
    (c) => c.type === "ultimate" && c.family.includes("獣頭"),
)!.cardId

console.log("=== 前提: BS45-u11 11枚の機械確認 ===")
{
    assert(getCard(CORVUS).name === "コルヴスワイバーン", "BS45-002")
    assert(getCard(THUNDER_EAGLE).name === "サンダー・Z・イーグル", "BS45-009")
    assert(getCard(MENELAOS).name === "トロイオンの勇士メネラオス", "BS45-027")
    assert(getCard(MIRABILIS).name === "鋸騎士ミラビリス", "BS45-031")
    assert(getCard(LEMUR).name === "ポインター・キツネザル", "BS45-035")
    assert(getCard(NATIEL).name === "エジットの天使ナティエル", "BS45-046")
    assert(getCard(KABAMENES).name === "砂海賊王カバメネス", "BS45-066")
    assert(getCard(BLUE_TIGER).name === "ブルーブラッドタイガー", "BS45-072")
    assert(getCard(HERMES_TEMPLE).name === "ヘルメスの竜巻神殿", "BS45-087")
    assert(getCard(MUGEN_SHOKO).name === "究極神皇ムゲンショコイアン・ドラゴン", "BS45-10thX03")
    assert(getCard(SETH).name === "創界神セト", "BS45-X09")
    assert(getCard(HERO_BEAST_SPIRIT).name.includes("英雄獣"), "英雄獣スピリット")
    assert(getCard(KIJU_C6_SPIRIT).cost === 6 && getCard(KIJU_C6_SPIRIT).family.includes("機獣"), "コスト6機獣スピリット")
    assert(getCard(BLUE_NEXUS_C3).cost >= 3 && getCard(BLUE_NEXUS_C3).colors.includes("blue"), "青コスト3以上通常ネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS45-002 コルヴスワイバーン（G45-1: スタートステップ回収＋赤1色創界神コア2個） ===")
{
    // 1a. 非対話：スタートステップに赤1色創界神2つから分散して2コアボイド送りし、トラッシュの2枚中1枚だけ手札へ戻る（ターン1回）
    const s = game("bs45-002-ok", false)
    const gw1 = putGw(s, "p1", APOLLON, 1)
    const gw2 = putGw(s, "p1", APOLLON, 1)
    s.players.p1.trashCards.push(CORVUS, CORVUS)
    s.players.p1.hand = []
    s.turnPlayer = "p1"
    runTurnStart(s)
    assert(s.players.p1.hand.filter((id) => id === CORVUS).length === 1, "スタートステップで同名1枚のみ手札に戻る")
    assert(s.players.p1.trashCards.filter((id) => id === CORVUS).length === 1, "2枚目はターン1回でトラッシュに残る")
    assert(gw1.cores + gw2.cores === 0, "赤1色創界神のコア計2個がボイドに置かれる")

    // 1b. 不動：6色創界神ロロ（赤1色ではない）からは払えない
    const s2 = game("bs45-002-ng", false)
    const lolo = putGw(s2, "p1", LOLO6, 5)
    s2.players.p1.trashCards.push(CORVUS)
    s2.players.p1.hand = []
    s2.turnPlayer = "p1"
    runTurnStart(s2)
    assert(s2.players.p1.hand.filter((id) => id === CORVUS).length === 0, "多色創界神では回収できない")
    assert(lolo.cores === 5, "多色創界神のコアは減らない")

    // 1c. 対話：スタートステップで確認が出て、承諾で戻る
    const s3 = game("bs45-002-int", true)
    const gw3 = putGw(s3, "p1", APOLLON, 2)
    s3.players.p1.trashCards.push(CORVUS)
    s3.players.p1.hand = []
    s3.turnPlayer = "p1"
    runTurnStart(s3)
    assert(s3.pendingChoice !== null, "対話：スタートステップで支払い確認が出る")
    const opt = s3.pendingChoice!.options?.[0]
    assert(opt !== undefined, "確認選択肢がある")
    handleAction(s3, "p1", { type: "resolveChoice", option: opt! })
    assert(s3.players.p1.hand.includes(CORVUS), "対話：承諾で手札に戻る")
    assert(gw3.cores === 0, "対話：創界神コア2個がボイドへ")

    // 1d. アタック時1ドロー
    const s4 = game("bs45-002-atk", false)
    const c = putSpirit(s4, "p1", CORVUS, 1)
    s4.phase = "attack"
    const handBefore = s4.players.p1.hand.length
    handleAction(s4, "p1", { type: "attack", instanceId: c.instanceId })
    assert(s4.players.p1.hand.length === handBefore + 1, "アタック時に1枚ドローする")
}

console.log("=== 2. BS45-009 サンダー・Z・イーグル（G45-3: 創界神コア3個で回復残留） ===")
{
    // 2a. 召喚時：自身以外の自他BP25000以下を破壊し、破壊体数ぶん手札の界渡/皇獣を1コスト召喚
    const s = game("bs45-009-summon", false)
    putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [THUNDER_EAGLE, KAIWATA_SPIRIT]
    s.players.p1.reserve = 15
    s.phase = "main"
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === THUNDER_EAGLE), "自身は破壊されない")
    assert(s.players.p2.field.spirits.length === 0, "相手BP25000以下は破壊される")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KAIWATA_SPIRIT), "破壊体数に応じて手札の界渡を1コスト召喚")

    // 2b. Lv2で相手破壊時：自分の創界神2つ（2+1=3コア）からボイド送りで回復状態残留
    const s2 = game("bs45-009-revive", false)
    const eagle = putSpirit(s2, "p1", THUNDER_EAGLE, 3) // Lv2
    eagle.isRested = true
    const gwA = putGw(s2, "p1", APOLLON, 2)
    const gwB = putGw(s2, "p1", ARTEMIS, 1)
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === eagle.instanceId), "創界神コア3個でフィールドに残る")
    assert(!eagle.isRested, "回復状態で残る")
    assert(gwA.cores === 0 && gwB.cores === 0, "創界神2つから計3コアがボイドへ")

    // 2c. 不動：創界神コア2個以下・Lv1・自壊では残れない
    const s3 = game("bs45-009-ng-cores", false)
    putSpirit(s3, "p1", THUNDER_EAGLE, 3) // Lv2
    putGw(s3, "p1", APOLLON, 2) // 2個のみ
    resolveAction(s3, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s3.players.p1.field.spirits.length === 0, "創界神コア2個以下では残れない")

    const s4 = game("bs45-009-ng-lv1", false)
    putSpirit(s4, "p1", THUNDER_EAGLE, 1) // Lv1
    putGw(s4, "p1", APOLLON, 5)
    resolveAction(s4, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s4.players.p1.field.spirits.length === 0, "Lv1では残れない")

    // 2d. 対話：創界神2つ（コア2と2）から 2+1 と 1+2 のどちらでも払える／断ると破壊される
    const s5a = game("bs45-009-int-21", true)
    const eagle5a = putSpirit(s5a, "p1", THUNDER_EAGLE, 3)
    eagle5a.isRested = true
    const gw5a1 = putGw(s5a, "p1", APOLLON, 2)
    const gw5a2 = putGw(s5a, "p1", ARTEMIS, 2)
    resolveAction(s5a, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s5a.pendingChoice !== null, "対話(2+1)：復活確認が出る")
    handleAction(s5a, "p1", { type: "resolveChoice", option: s5a.pendingChoice!.options![0]! })
    assert(s5a.pendingChoice !== null && s5a.pendingChoice.coreSpread !== undefined, "対話(2+1)：創界神コアの分配選択が出る")
    handleAction(s5a, "p1", { type: "resolveChoice", instanceId: gw5a1.instanceId })
    handleAction(s5a, "p1", { type: "resolveChoice", instanceId: gw5a1.instanceId })
    assert(s5a.pendingChoice === null, "対話(2+1)：残り1個が自動確定して解決完了")
    assert(s5a.players.p1.field.spirits.some((sp) => sp.instanceId === eagle5a.instanceId) && !eagle5a.isRested, "対話(2+1)：回復状態で残る")
    assert(gw5a1.cores === 0 && gw5a2.cores === 1, "対話(2+1)：gw1から2個・gw2から1個ボイドへ")

    const s5b = game("bs45-009-int-12", true)
    const eagle5b = putSpirit(s5b, "p1", THUNDER_EAGLE, 3)
    eagle5b.isRested = true
    const gw5b1 = putGw(s5b, "p1", APOLLON, 2)
    const gw5b2 = putGw(s5b, "p1", ARTEMIS, 2)
    resolveAction(s5b, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    handleAction(s5b, "p1", { type: "resolveChoice", option: s5b.pendingChoice!.options![0]! })
    assert(s5b.pendingChoice !== null && s5b.pendingChoice.coreSpread !== undefined, "対話(1+2)：創界神コアの分配選択が出る")
    handleAction(s5b, "p1", { type: "resolveChoice", instanceId: gw5b2.instanceId })
    handleAction(s5b, "p1", { type: "resolveChoice", instanceId: gw5b2.instanceId })
    assert(s5b.pendingChoice === null, "対話(1+2)：残り1個が自動確定して解決完了")
    assert(s5b.players.p1.field.spirits.some((sp) => sp.instanceId === eagle5b.instanceId) && !eagle5b.isRested, "対話(1+2)：回復状態で残る")
    assert(gw5b1.cores === 1 && gw5b2.cores === 0, "対話(1+2)：gw1から1個・gw2から2個ボイドへ")

    const s5c = game("bs45-009-int-decline", true)
    putSpirit(s5c, "p1", THUNDER_EAGLE, 3)
    const gw5c1 = putGw(s5c, "p1", APOLLON, 2)
    const gw5c2 = putGw(s5c, "p1", ARTEMIS, 2)
    resolveAction(s5c, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s5c.pendingChoice !== null, "対話(断る)：復活確認が出る")
    handleAction(s5c, "p1", { type: "resolveChoice", option: s5c.pendingChoice!.options![1]! })
    assert(s5c.pendingChoice === null, "対話(断る)：選択完了")
    assert(s5c.players.p1.field.spirits.length === 0 && s5c.players.p1.trashCards.includes(THUNDER_EAGLE), "対話(断る)：破壊されトラッシュへ")
    assert(gw5c1.cores === 2 && gw5c2.cores === 2, "対話(断る)：創界神コアは動かない")
}

console.log("=== 3. BS45-027 トロイオンの勇士メネラオス（G45-4: 相手装甲で剣獣アンブロ＋G45-5: 緑創界神でバウンス耐性） ===")
{
    // 3a. 相手に装甲系持ちがいる間、自アタックステップで自分の剣獣がブロックされない
    const s = game("bs45-027-armor", false)
    const mene = putSpirit(s, "p1", MENELAOS, 1)
    const oppArmor = putSpirit(s, "p2", ARMOR_SPIRIT, 3)
    const oppBlocker = putSpirit(s, "p2", VANILLA, 1)
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.battle = { attackerInstanceId: mene.instanceId, blockerInstanceId: null, directed: false }
    refreshLevelAsOverrides(s)
    assert(unblockableReason(s, "p2", oppBlocker, "p1", mene) !== null, "相手に装甲持ちがいる間、剣獣はブロックされない")
    // 相手の装甲持ちが居なくなればブロック可能
    s.players.p2.field.spirits = [oppBlocker]
    refreshLevelAsOverrides(s)
    assert(unblockableReason(s, "p2", oppBlocker, "p1", mene) === null, "相手の装甲持ちが消えればブロックできる")

    // 3b. Lv2で緑の創界神ネクサスがある間、相手効果で手札/デッキに戻らない
    const s2 = game("bs45-027-bounce", false)
    const mene2 = putSpirit(s2, "p1", MENELAOS, 2) // Lv2
    putGw(s2, "p1", HERMES, 0)
    resolveAction(s2, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === mene2.instanceId), "緑創界神ありなら手札バウンスされない")
    resolveAction(s2, "p2", null, { type: "return", to: "deckBottom", count: 1, filter: { kinds: ["spirit"] } })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === mene2.instanceId), "緑創界神ありならデッキバウンスもされない")

    // 3c. 不動：緑創界神無しではバウンスされる
    const s3 = game("bs45-027-bounce-ng", false)
    putSpirit(s3, "p1", MENELAOS, 2)
    putGw(s3, "p1", APOLLON, 0) // 赤創界神のみ
    resolveAction(s3, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    assert(s3.players.p1.field.spirits.length === 0, "緑創界神が無ければバウンスされる")
}

console.log("=== 4. BS45-031 鋸騎士ミラビリス（G45-6: 創界神ありでコスト4フラッシュ召喚） ===")
{
    // 4a. お互い創界神0ならフラッシュ召喚不可、相手の創界神だけでもコスト4で可
    const s = game("bs45-031-flash", false)
    s.players.p1.hand = [MIRABILIS]
    s.phase = "attack"
    assert(activeFlashSummonFromHand(s, "p1", MIRABILIS) === undefined, "創界神0ならフラッシュ召喚不可")
    putGw(s, "p2", APOLLON, 0) // 相手の創界神
    const flashEff = activeFlashSummonFromHand(s, "p1", MIRABILIS)
    assert(flashEff !== undefined && "costAs" in flashEff && flashEff.costAs === 4, "相手の創界神だけでもコスト4でフラッシュ召喚可")

    // 4b. Lv2アタック時：BP+5000＆ボイドからコア2個置いて回復（ターン1回）
    const s2 = game("bs45-031-atk", false)
    const mira = putSpirit(s2, "p1", MIRABILIS, 3) // Lv2 (BP10000)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: mira.instanceId })
    assert(effectiveBp(s2, "p1", mira) === 15000, "アタック時BP+5000（10000→15000）")
    assert(mira.cores === 5, "Lv2アタック時にボイドからコア2個置かれる（3→5）")
    assert(!mira.isRested, "Lv2アタック時に回復する")
    // 同ターン2回目のアタックではコア増加・回復しない（ターン1回）
    s2.battle = null
    handleAction(s2, "p1", { type: "attack", instanceId: mira.instanceId })
    assert(mira.cores === 5, "同ターン2回目はコアが増えない")
    assert(mira.isRested, "同ターン2回目は回復しない")
}

console.log("=== 5. BS45-035 ポインター・キツネザル（G45-8: 相手効果離場でコスト6機獣1コスト召喚→自身手札戻り） ===")
{
    // 5a. 相手の効果破壊時：手札のコスト6機獣を1コスト召喚し、自身は手札に戻る
    const s = game("bs45-035-destroy", false)
    putSpirit(s, "p1", LEMUR, 1)
    s.players.p1.hand = [KIJU_C6_SPIRIT]
    s.players.p1.reserve = 5
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KIJU_C6_SPIRIT), "破壊時：コスト6機獣が召喚される")
    assert(s.players.p1.hand.includes(LEMUR), "破壊時：ポインター・キツネザル自身は手札に戻る")

    // 5b. 相手の効果バウンス時（デッキ下戻し）：手札のコスト6機獣を1コスト召喚し、自身は手札に戻る
    const s2 = game("bs45-035-bounce", false)
    putSpirit(s2, "p1", LEMUR, 1)
    s2.players.p1.hand = [KIJU_C6_SPIRIT]
    s2.players.p1.reserve = 5
    resolveAction(s2, "p2", null, { type: "return", to: "deckBottom", count: 1, filter: { kinds: ["spirit"] } })
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === KIJU_C6_SPIRIT), "バウンス時：コスト6機獣が召喚される")
    assert(s2.players.p1.hand.includes(LEMUR), "バウンス時：デッキ下ではなく手札に戻る")

    // 5c. 不動：コスト5機獣（コスト6でない）では発動できない
    const s3 = game("bs45-035-ng-cost", false)
    putSpirit(s3, "p1", LEMUR, 1)
    s3.players.p1.hand = [KIJU_C5_SPIRIT]
    s3.players.p1.reserve = 5
    resolveAction(s3, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s3.players.p1.field.spirits.length === 0, "コスト5機獣は召喚できない")
    assert(s3.players.p1.trashCards.includes(LEMUR), "発動できずトラッシュへ")

    // 5d. Lv2相手アタックステップ：自分の効果でボイドからコアが増えると回復
    const s4 = game("bs45-035-refresh", false)
    const lemur4 = putSpirit(s4, "p1", LEMUR, 2) // Lv2
    lemur4.isRested = true
    s4.turnPlayer = "p2"
    s4.phase = "attack"
    resolveAction(s4, "p1", lemur4, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(!lemur4.isRested, "相手アタックステップに自効果でボイドからコア増加で回復")
}

console.log("=== 6. BS45-046 エジットの天使ナティエル（G45-9: includeSelf＋payCores:2） ===")
{
    // 6a. 自身と天霊アルティメットが相手破壊時に2コスト支払って疲労状態で残る
    const s = game("bs45-046-revive", false)
    const nat = putSpirit(s, "p1", NATIEL, 1)
    const ult = putUltimate(s, "p1", TENREI_ULT, 1)
    s.players.p1.reserve = 6
    resolveAction(s, "p2", null, { type: "destroy", all: true, filter: { kinds: ["spirit", "ultimate"] } })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === nat.instanceId) && nat.isRested, "ナティエル自身が2コスト払って疲労残留")
    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === ult.instanceId) && ult.isRested, "天霊アルティメットも2コスト払って疲労残留")
    assert(s.players.p1.reserve === 2, "計4コスト（2+2）支払われた")

    // 6b. 不動：他スピリット（天霊アルティメットでない）には与えられない＆コア不足では残れない
    const s2 = game("bs45-046-ng", false)
    putSpirit(s2, "p1", NATIEL, 1)
    const otherSp = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.reserve = 4
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"], nameContains: "ロクケラトプス" } })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === otherSp.instanceId), "他の通常スピリットには残留が付かない")

    const s3 = game("bs45-046-ng-cores", true)
    putSpirit(s3, "p1", NATIEL, 1)
    s3.players.p1.reserve = 0 // 合計1個しかない（2コスト払えない）
    resolveAction(s3, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s3.pendingChoice === null, "合計1個しか無いときは復活確認を聞かれない")
    assert(s3.players.p1.field.spirits.length === 0, "合計1個では残れず破壊される")

    // 6c. 対話：リザーブ2個で払う／リザーブ1個＋別スピリットのコア1個で払う／2体同時破壊でそれぞれ払える
    const resId = coreZoneChoiceId("reserve", "p1")
    const s3a = game("bs45-046-int-res2", true)
    const nat3a = putSpirit(s3a, "p1", NATIEL, 1)
    s3a.players.p1.reserve = 2
    resolveAction(s3a, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s3a.pendingChoice !== null, "対話(リザーブ2)：復活確認が出る")
    handleAction(s3a, "p1", { type: "resolveChoice", option: s3a.pendingChoice!.options![0]! })
    assert(s3a.pendingChoice?.coreSpread !== undefined, "対話(リザーブ2)：コア支払い選択が出る")
    handleAction(s3a, "p1", { type: "resolveChoice", instanceId: resId })
    handleAction(s3a, "p1", { type: "resolveChoice", instanceId: resId })
    assert(s3a.pendingChoice === null, "対話(リザーブ2)：支払い完了")
    assert(s3a.players.p1.field.spirits.some((sp) => sp.instanceId === nat3a.instanceId) && nat3a.isRested, "対話(リザーブ2)：疲労状態で残る")
    assert(s3a.players.p1.reserve === 0 && nat3a.cores === 1, "対話(リザーブ2)：リザーブ2個を支払った")

    const s3b = game("bs45-046-int-mix", true)
    const nat3b = putSpirit(s3b, "p1", NATIEL, 1)
    const ally3b = putSpirit(s3b, "p1", VANILLA, 2)
    s3b.players.p1.reserve = 1
    resolveAction(s3b, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"], nameContains: "ナティエル" } })
    assert(s3b.pendingChoice !== null, "対話(混合払い)：復活確認が出る")
    handleAction(s3b, "p1", { type: "resolveChoice", option: s3b.pendingChoice!.options![0]! })
    assert(s3b.pendingChoice?.coreSpread !== undefined, "対話(混合払い)：コア支払い選択が出る")
    handleAction(s3b, "p1", { type: "resolveChoice", instanceId: resId })
    handleAction(s3b, "p1", { type: "resolveChoice", instanceId: ally3b.instanceId })
    assert(s3b.pendingChoice === null, "対話(混合払い)：支払い完了")
    assert(s3b.players.p1.field.spirits.some((sp) => sp.instanceId === nat3b.instanceId) && nat3b.isRested, "対話(混合払い)：疲労状態で残る")
    assert(s3b.players.p1.reserve === 0 && ally3b.cores === 1 && nat3b.cores === 1, "対話(混合払い)：リザーブ1＋別スピリット1で支払った")

    const s3c = game("bs45-046-int-two", true)
    const nat3c = putSpirit(s3c, "p1", NATIEL, 1)
    const ult3c = putUltimate(s3c, "p1", TENREI_ULT, 1)
    s3c.players.p1.reserve = 4
    resolveAction(s3c, "p2", null, { type: "destroy", all: true, filter: { kinds: ["spirit", "ultimate"] } })
    assert(s3c.pendingChoice?.triggerOrder !== undefined, "対話(2体同時)：まず2体の解決順選択が出る")
    handleAction(s3c, s3c.pendingChoice!.pid, { type: "resolveChoice", option: s3c.pendingChoice!.options![0]! })
    assert(s3c.pendingChoice?.reviveConfirm !== undefined, "対話(2体同時)：1体目の復活確認が出る")
    handleAction(s3c, "p1", { type: "resolveChoice", option: s3c.pendingChoice!.options![0]! })
    assert(s3c.pendingChoice?.coreSpread !== undefined, "対話(2体同時)：1体目のコア支払い選択が出る")
    handleAction(s3c, "p1", { type: "resolveChoice", instanceId: resId })
    handleAction(s3c, "p1", { type: "resolveChoice", instanceId: resId })
    assert(s3c.pendingChoice?.reviveConfirm !== undefined, "対話(2体同時)：2体目の復活確認が出る")
    handleAction(s3c, "p1", { type: "resolveChoice", option: s3c.pendingChoice!.options![0]! })
    assert(s3c.pendingChoice?.coreSpread !== undefined, "対話(2体同時)：2体目のコア支払い選択が出る")
    handleAction(s3c, "p1", { type: "resolveChoice", instanceId: resId })
    handleAction(s3c, "p1", { type: "resolveChoice", instanceId: resId })
    assert(s3c.pendingChoice === null, "対話(2体同時)：2体とも支払い完了")
    assert(s3c.players.p1.field.spirits.some((sp) => sp.instanceId === nat3c.instanceId) && nat3c.isRested, "対話(2体同時)：ナティエルが疲労状態で残る")
    assert(s3c.players.p1.field.ultimates.some((u) => u.instanceId === ult3c.instanceId) && ult3c.isRested, "対話(2体同時)：天霊アルティメットも疲労状態で残る")
    assert(s3c.players.p1.reserve === 0, "対話(2体同時)：計4コスト（2+2）支払われた")

    // 6d. 召喚時：黄1色創界神へ1コア（存在する場合）
    if (YELLOW_GW) {
        const s4 = game("bs45-046-summon", false)
        const yg = putGw(s4, "p1", YELLOW_GW, 0)
        s4.players.p1.hand = [NATIEL]
        s4.phase = "main"
        handleAction(s4, "p1", { type: "summon", handIndex: 0 })
        assert(yg.cores === 1, "召喚時に黄1色創界神へボイドから1コア")
    }
}

console.log("=== 7. BS45-066 砂海賊王カバメネス（G45-17: symbolFix に ultimate 許容＋ネクサス煌臨） ===")
{
    // 7a. コア1以上の青コスト3以上通常ネクサスに《煌臨》でき、コスト2以下・コア0・創界神には不可
    const s = game("bs45-066-kourin", false)
    const okNex = putNexus(s, "p1", BLUE_NEXUS_C3, 1)
    const zeroNex = putNexus(s, "p1", BLUE_NEXUS_C3, 0)
    const lowNex = putNexus(s, "p1", BLUE_NEXUS_C2, 1)
    const gwBlue = putGw(s, "p1", SETH, 3)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [KABAMENES]
    s.phase = "attack"
    const kRes = kourinCheckCard(s, "p1", KABAMENES, { ...KOURIN_MODE_AS_PRINTED, timing: "byEffect" })
    const targets = typeof kRes === "string" ? [] : kRes.candidates.map((t) => t.instanceId)
    assert(targets.includes(okNex.instanceId), "コア1以上の青コスト3以上通常ネクサスに煌臨できる")
    assert(!targets.includes(zeroNex.instanceId), "コア0のネクサスには煌臨できない")
    assert(!targets.includes(lowNex.instanceId), "コスト2以下のネクサスには煌臨できない")
    assert(!targets.includes(gwBlue.instanceId), "創界神ネクサスには煌臨できない")

    // 7b. Lv2：コスト5以上の「砂海」（自身コスト6）のシンボルが青1＋究極1に固定、コスト3の「砂海」は対象外
    const s2 = game("bs45-066-sym", false)
    const kaba = putSpirit(s2, "p1", KABAMENES, 3) // Lv2・コスト6・砂海
    const lowSakai = putSpirit(s2, "p1", SAKAI_LOW, 1) // コスト3・砂海
    refreshLevelAsOverrides(s2)
    assert(countSymbols(s2.players.p1, ["ultimate"]) === 1, "Lv2でカバメネスに究極シンボル1つが固定される")
    assert(countSymbols(s2.players.p1, ["blue"]) === 2, "青シンボルはカバメネス1＋カンズィール1の計2つ")
    assert(Boolean(kaba.symbolsOverrideContinuous?.includes("ultimate") && kaba.symbolsOverrideContinuous?.includes("blue")), "カバメネスは青＋究極固定")
    assert(lowSakai.symbolsOverrideContinuous === undefined, "コスト4以下の砂海は固定対象外")
}

console.log("=== 8. BS45-072 ブルーブラッドタイガー（WUトリガー＋G45-5: 白1色創界神＆アタック中で相手スピリット耐性） ===")
{
    // 8a. WUトリガー2ヒットで相手スピリット2体バウンス（アルティメットは対象外）＆白シンボル+1
    const s = game("bs45-072-wu", false)
    const tiger = putUltimate(s, "p1", BLUE_TIGER, 2) // Lv4・コスト6
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    const oppUlt = putUltimate(s, "p2", TENREI_ULT, 1)
    s.players.p2.deck = [VANILLA, VANILLA, VANILLA] // コスト1 < 6 で2ヒット
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: tiger.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "WU2ヒットで相手スピリット2体を手札に戻す")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "相手アルティメットは戻らない")
    assert(countSymbols(s.players.p1, ["white"]) === 1, "ダブルヒットで白シンボル+1")

    // 8b. Lv4アタック中＋白1色創界神ありなら相手スピリットの効果を受けない（白1色創界神無しなら受ける）
    const s2 = game("bs45-072-imm", false)
    const tiger2 = putUltimate(s2, "p1", BLUE_TIGER, 2) // Lv4
    putGw(s2, "p1", ARTEMIS, 0) // 白1色創界神
    const oppSp = putSpirit(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    s2.battle = { attackerInstanceId: tiger2.instanceId, blockerInstanceId: null, directed: false }
    refreshLevelAsOverrides(s2)
    resolveAction(s2, "p2", oppSp, { type: "destroy", count: 1, filter: { kinds: ["ultimate"] } })
    assert(s2.players.p1.field.ultimates.some((u) => u.instanceId === tiger2.instanceId), "白1色創界神あり＋アタック中は相手スピリット効果を受けない")

    // 白1色創界神が無くなると相手スピリット効果を受ける
    s2.players.p1.field.grandwalkers = []
    refreshLevelAsOverrides(s2)
    resolveAction(s2, "p2", oppSp, { type: "destroy", count: 1, filter: { kinds: ["ultimate"] } })
    assert(s2.players.p1.field.ultimates.length === 0, "白1色創界神無しでは相手スピリット効果を受ける")
}

console.log("=== 9. BS45-087 ヘルメスの竜巻神殿（英雄獣アタック終了阻止＋G45-5: 創界神ヘルメスでネクサスバウンス耐性） ===")
{
    // 9a. 配置時：ボイドからコア1個をリザーブへ
    const s = game("bs45-087-deploy", false)
    s.players.p1.hand = [HERMES_TEMPLE]
    s.players.p1.reserve = 10
    s.phase = "main"
    handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
    // コスト4支払い＋配置時ボイドから1コア＝10 - 4 + 1 = 7
    assert(s.players.p1.reserve === 7, "配置時にボイドからリザーブへコア+1（10-4+1=7）")

    // 9b. Lv2：英雄獣スピリットアタック中、相手は効果でアタックステップ終了不可
    const s2 = game("bs45-087-end", false)
    putNexus(s2, "p1", HERMES_TEMPLE, 3) // Lv2
    const hero = putSpirit(s2, "p1", HERO_BEAST_SPIRIT, 1)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: hero.instanceId })
    assert(attackStepEndBlockedByEffect(s2, "p2"), "英雄獣アタック中は相手の効果によるアタックステップ終了を阻止")

    // 9c. Lv2＋創界神ヘルメスありなら相手の効果で手札/デッキに戻らない（ヘルメス無しなら戻る）
    const s3 = game("bs45-087-imm", false)
    const temple = putNexus(s3, "p1", HERMES_TEMPLE, 3) // Lv2
    putGw(s3, "p1", HERMES, 0)
    resolveAction(s3, "p2", null, { type: "return", to: "hand", count: 1, nexus: "only" })
    assert(s3.players.p1.field.nexuses.some((n) => n.instanceId === temple.instanceId), "創界神ヘルメスありなら相手効果でバウンスされない")
    s3.players.p1.field.grandwalkers = []
    refreshLevelAsOverrides(s3)
    resolveAction(s3, "p2", null, { type: "return", to: "hand", count: 1, nexus: "only" })
    assert(s3.players.p1.field.nexuses.length === 0, "創界神ヘルメス無しではバウンスされる")
}

console.log("=== 10. BS45-10thX03 究極神皇ムゲンショコイアン・ドラゴン（G45-24: 6色創界神召喚条件＋U/XUトリガー） ===")
{
    // 10a. 召喚条件：単色創界神では不可、6色創界神（ロロ）で召喚可
    const s = game("bs45-10thx03-cond", false)
    s.players.p1.hand = [MUGEN_SHOKO]
    putGw(s, "p1", APOLLON, 0)
    assert(summonDenial(s, { pid: "p1", cardId: MUGEN_SHOKO, from: "hand", cause: "normal" }) !== null, "単色創界神のみでは召喚不可")
    putGw(s, "p1", LOLO6, 0)
    assert(summonDenial(s, { pid: "p1", cardId: MUGEN_SHOKO, from: "hand", cause: "normal" }) === null, "6色創界神ありで召喚可")

    // 10b. Uトリガーヒットで手札のアルティメットを1コスト召喚＋ライフ3以下でXUトリガーヒット→究極シンボル+2＆回復
    const s2 = game("bs45-10thx03-xu", false)
    const mugen = putUltimate(s2, "p1", MUGEN_SHOKO, 1) // Lv3・コスト7
    s2.players.p1.life = 3
    s2.players.p1.hand = [TENREI_ULT]
    s2.players.p1.reserve = 5
    s2.players.p2.deck = [VANILLA, VANILLA, VANILLA] // コスト1 < 7 でU・XU両方ヒット
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: mugen.instanceId })
    assert(s2.players.p1.field.ultimates.some((u) => u.cardId === TENREI_ULT), "Uトリガーヒットで手札のアルティメットを1コスト召喚")
    assert(!mugen.isRested, "XUトリガーヒットで回復する")
    // 究極シンボル: 自身1 + XU追加2 + 召喚したTENREI_ULT 1 = 4
    assert(countSymbols(s2.players.p1, ["ultimate"]) === 4, "XUトリガーヒットで究極シンボル+2（計4）")
}

console.log("=== 11. BS45-X09 創界神セト（G45-35: alsoUltimateSymbol＋神技4＋神域） ===")
{
    // 11a. シンボルが青・究極の両方として軽減に使える
    const s = game("bs45-x09-sym", false)
    const seth = putGw(s, "p1", SETH, 0)
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["blue"]) === 1 && countSymbols(s.players.p1, ["ultimate"]) === 1, "創界神セトは青かつ究極シンボルとして数えられる")
    // 軽減確認：BS45-066（コスト6・軽減 青青極極）はセト1つで1軽減（1シンボルは青か極の1回だけ）→コスト5
    assert(effectiveCost(s, "p1", getCard(KABAMENES)) === 5, "セト1つのシンボルは青/極のどちらか1回だけ軽減（6→5）")
    // 究極軽減のみのカードでも軽減できる：BS45-046（黄/極・コスト3）にセト1つでコスト2
    assert(effectiveCost(s, "p1", getCard(NATIEL)) === 2, "セト1つで究極軽減が効く（3→2）")

    // 11b. 《神託》：コスト3以上の獣頭スピリット・獣頭アルティメットでコア+1、コスト2以下獣頭スピリットは対象外
    s.phase = "main"
    s.players.p1.hand = [COST3_JUTO_SPIRIT]
    s.players.p1.reserve = 10
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(seth.cores === 1, "コスト3以上獣頭スピリット召喚で《神託》コア+1")
    if (COST2_JUTO_SPIRIT) {
        s.players.p1.hand = [COST2_JUTO_SPIRIT]
        handleAction(s, "p1", { type: "summon", handIndex: 0 })
        assert(seth.cores === 1, "コスト2以下獣頭スピリットは《神託》対象外")
    }

    // 11c. 【神技：4】アタックステップフラッシュで4コアボイド送り→コスト9以下相手スピリット破壊（コスト10・アルティメットは不可）
    seth.cores = 5 // Lv2
    const oppC9 = putSpirit(s, "p2", COST9_SPIRIT, 1)
    const oppC10 = putSpirit(s, "p2", COST10_SPIRIT, 1)
    const oppUlt = putUltimate(s, "p2", JUTO_ULT, 1)
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    handleAction(s, "p2", { type: "nextPhase" })
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    handleAction(s, "p1", { type: "activateAbility", instanceId: seth.instanceId, effectId: "BS45-X09-e2" })
    assert(seth.cores === 1, "神技：4で4コアがボイドへ（5→1）")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppC9.instanceId), "コスト9以下相手スピリットが破壊される")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppC10.instanceId), "コスト10相手スピリットは破壊されない")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "相手アルティメットは破壊されない")

    // 11d. 【神域】Lv2自アタックステップ：獣頭アタック中は相手がマジック使用不可
    const ANY_MAGIC = ALL_CARDS.find((c) => c.type === "magic")!.cardId
    seth.cores = 5 // Lv2
    const jutoAtk = putSpirit(s, "p1", COST3_JUTO_SPIRIT, 1)
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.battle = { attackerInstanceId: jutoAtk.instanceId, blockerInstanceId: null, directed: false }
    refreshLevelAsOverrides(s)
    assert(battleLockedByConstraint(s, "p2", "magic", ANY_MAGIC, true), "Lv2＋獣頭アタック中は相手マジック使用不可")
    seth.cores = 0 // Lv1
    refreshLevelAsOverrides(s)
    assert(!battleLockedByConstraint(s, "p2", "magic", ANY_MAGIC, true), "Lv1では相手マジック使用可")
}

summary()
