// smoke パート2201（BS48 u06：神話ブレイヴ2枚 BS48-077・BS48-X07 と WS-7・WS-12。docs/design/WAVE1_SAGA_PLAN.md・WAVE1_SAGA_PARTS.md・BS48_QA.md Q20677）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { CARD_DB } from "../../server/src/logic/GameState"
import { grandwalkerSkills } from "../../shared/rules"
import { burstActivationForbidden } from "../../shared/rules/constraints"
import { braveHostKindMatches } from "../../shared/rules/keywordState"
import { instBaseCost } from "../../shared/rules/level"

const HORUS_EDGE = "BS48-077" // 天空双剣ホル＝エッジ（緑・神話ブレイヴ・コスト5）
const GRAND_DEVA = "BS48-X07" // 神話宝剣グラン・デーヴァ（6色・神話ブレイヴ・コスト4）
const HORUS_GW = "BS47-X07" // 創界神ホルス（Lv1-2【神技：4】・Lv2はコア6個）
const APOLLON_GW = "BS44-X07" // 創界神アポローン（Lv1-2【神技：4】）
const BRAHMA_GW = "SD48-X03" // 創界神ブラフマー（【転神：2】）
const TSUMEDORI = "BS47-030" // 天空勇士ブイ・ターン（緑・コスト4・爪鳥・Lv1 BP4000）
const ULT_4 = "BS47-082" // エジットの天使マイベル（アルティメット・コスト4）
const SPIRIT_6 = "BS47-019" // 剣帝ドール†アンシャンテ†（スピリット・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・フラッシュ：BP4000以下破壊）
const LIFE_BURST = "BS15-076" // ライフ減少後バースト（2ドロー）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HORUS_EDGE).name === "天空双剣ホル＝エッジ" && getCard(HORUS_EDGE).braveKind === "saga", "HORUS_EDGEは天空双剣ホル＝エッジ")
    assert(getCard(GRAND_DEVA).name === "神話宝剣グラン・デーヴァ" && getCard(GRAND_DEVA).braveKind === "saga", "GRAND_DEVAは神話宝剣グラン・デーヴァ")
    assert(getCard(HORUS_GW).name === "創界神ホルス" && getCard(HORUS_GW).nexusKind === "grandwalker", "HORUS_GWは創界神ホルス")
    assert(getCard(APOLLON_GW).name === "創界神アポローン" && getCard(APOLLON_GW).nexusKind === "grandwalker", "APOLLON_GWは創界神アポローン")
    assert(getCard(BRAHMA_GW).name === "創界神ブラフマー" && getCard(BRAHMA_GW).nexusKind === "grandwalker", "BRAHMA_GWは創界神ブラフマー")
    assert(getCard(TSUMEDORI).family.includes("爪鳥") && getCard(TSUMEDORI).type === "spirit", "TSUMEDORIは爪鳥スピリット")
    assert(getCard(ULT_4).type === "ultimate" && getCard(ULT_4).cost === 4, "ULT_4はコスト4アルティメット")
    assert(getCard(SPIRIT_6).type === "spirit" && getCard(SPIRIT_6).cost === 6, "SPIRIT_6はコスト6スピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && !getCard(VANILLA).family.includes("爪鳥"), "VANILLAは非爪鳥")
    assert(getCard(FLAME_DANCE).name === "フレイムダンス" && getCard(FLAME_DANCE).type === "magic", "FLAME_DANCEはフレイムダンス")
    assert(getCard(LIFE_BURST).effects.some((e) => e.kind === "burst" && e.event === "ownLifeDamaged"), "LIFE_BURSTはライフ減少後バースト")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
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

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 4) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombinedBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const br = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.spirits.push(br)
    attachBrave(s, pid, host, br)
    refreshLevelAsOverrides(s)
    return br
}

console.log("=== 1. BS48-077-e1: 合体中コスト0（動く／動かない） ===")
{
    const s = game("077-e1")
    const solo = putSpirit(s, "p1", HORUS_EDGE, 1)
    assert(instBaseCost(solo) === 5, "単独スピリット状態ではコスト5のまま")
    const ult = putUltimate(s, "p1", ULT_4, 1)
    putCombinedBrave(s, "p1", ult, HORUS_EDGE)
    assert(instBaseCost(ult) === 4, "アルティメット合体中はブレイヴのコストが0になり合計コスト4のまま")
    const horus = putGw(s, "p1", HORUS_GW, 4)
    putCombinedBrave(s, "p1", horus, HORUS_EDGE)
    assert(instBaseCost(horus) === 2, "創界神ホルス合体中もブレイヴのコストが0になり合計コスト2のまま")
}

console.log("=== 2. BS48-077-e2: アルティメット合体中アタック時のバースト封じ（動く／転神中創界神では動かない Q1189） ===")
{
    // 動く：コスト4アルティメット合体でアタック中は相手バースト発動不可
    const s = game("077-e2-ok")
    const ult = putUltimate(s, "p1", ULT_4, 1)
    putCombinedBrave(s, "p1", ult, HORUS_EDGE)
    placeBurst(s, "p2", LIFE_BURST)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "アルティメットでアタック宣言")
    assert(burstActivationForbidden(s, "p2", "ownLifeDamaged"), "合体アルティメットのアタック中は相手バーストが封じられる")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃側フラッシュパス")
    const p2HandBefore = s.players.p2.hand.length
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.burst !== null && s.players.p2.hand.length === p2HandBefore, "バーストが封じられているためライフ減少後バーストは発動しない")
}
{
    // 動かない：【転神】中の創界神ホルスはアルティメットではない（Q1189）ので相手バーストを止めない
    const s = game("077-e2-tenshin")
    const horus = putGw(s, "p1", HORUS_GW, 4)
    putCombinedBrave(s, "p1", horus, HORUS_EDGE)
    horus.tenshin = { bp: 5000, until: "turn" }
    placeBurst(s, "p2", LIFE_BURST)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: horus.instanceId }) === null, "転神中ホルスでアタック宣言")
    assert(!burstActivationForbidden(s, "p2", "ownLifeDamaged"), "転神中創界神はアルティメットではないため相手バーストを止めない")
}

console.log("=== 3. BS48-077-e3 + WS-7: 爪鳥が相手効果で破壊→ホルスのLv1・Lv2【神技】をコア消費なしで発揮（対話承諾／断る） ===")
{
    // 動く（対話あり・承諾）：コア4個（Lv1）のホルスで、爪鳥が相手効果で破壊されたらコアを減らさず【神技：4】を発揮
    const s = game("077-e3-ok", true)
    const horus = putGw(s, "p1", HORUS_GW, 4)
    putCombinedBrave(s, "p1", horus, HORUS_EDGE)
    const bird = putSpirit(s, "p1", TSUMEDORI, 1)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.deck = [TSUMEDORI, VANILLA, VANILLA, ...s.players.p1.deck]
    s.players.p2.hand = [FLAME_DANCE]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック開始")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がフレイムダンスを使用")
    // 破壊対象（爪鳥）を選ぶ
    if (s.pendingChoice) {
        assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: bird.instanceId }) === null, "相手が爪鳥を破壊対象に選択")
    }
    // BS48-077-e3 の任意確認が出る
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.optional === true, "useGrandwalkerSkill の任意確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動するを選択")
    // ホルスの【神技：4】でデッキ上3枚オープン→爪鳥の召喚選択（あるいは自動）
    if (s.pendingChoice && s.pendingChoice.pid === "p1") {
        assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "オープンした爪鳥の召喚をスキップしてデッキ下へ")
    }
    assert(horus.cores === 4, "コアをボイドに置いたものとして発揮したためホルスのコアは4個のまま減らない")
    assert(s.log.some((l) => l.includes("ボイドに置いたものとして発揮した")), "ホルスの【神技】が発揮したログがある")
}
{
    // 動く（対話あり・断る）：同じ場面で断れば発揮しない
    const s = game("077-e3-decline", true)
    const horus = putGw(s, "p1", HORUS_GW, 4)
    putCombinedBrave(s, "p1", horus, HORUS_EDGE)
    const bird = putSpirit(s, "p1", TSUMEDORI, 1)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [FLAME_DANCE]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック開始")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がフレイムダンスを使用")
    if (s.pendingChoice) {
        assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: bird.instanceId }) === null, "相手が爪鳥を選択")
    }
    assert(s.pendingChoice !== null && s.pendingChoice.optional === true, "任意確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "発動を断る")
    assert(!s.log.some((l) => l.includes("ボイドに置いたものとして発揮した")), "断ったので【神技】は発揮しない")
    assert(horus.cores === 4, "ホルスのコアは変わらない")
}

console.log("=== 4. BS48-077-e3 + WS-7: 動かない場面（コア3個以下／非爪鳥／バトル破壊／自効果破壊／相手アタックステップ／Lv3限定除外／ターン1回済み） ===")
{
    // コア3個以下では発火しない
    const s = game("077-e3-cores3")
    const horus = putGw(s, "p1", HORUS_GW, 3)
    putCombinedBrave(s, "p1", horus, HORUS_EDGE)
    const bird = putSpirit(s, "p1", TSUMEDORI, 1)
    s.phase = "attack"
    destroySpirit(s, "p1", bird.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s.log.some((l) => l.includes("ボイドに置いたものとして発揮した")), "ホルスがコア3個以下では発火しない")
}
{
    // 非爪鳥が相手効果で破壊されても発火しない
    const s = game("077-e3-non-tsumedori")
    const horus = putGw(s, "p1", HORUS_GW, 4)
    putCombinedBrave(s, "p1", horus, HORUS_EDGE)
    const other = putSpirit(s, "p1", VANILLA, 1)
    s.phase = "attack"
    destroySpirit(s, "p1", other.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s.log.some((l) => l.includes("ボイドに置いたものとして発揮した")), "非爪鳥の破壊では発火しない")
}
{
    // バトル破壊では発火しない
    const s = game("077-e3-battle")
    const horus = putGw(s, "p1", HORUS_GW, 4)
    putCombinedBrave(s, "p1", horus, HORUS_EDGE)
    const bird = putSpirit(s, "p1", TSUMEDORI, 1)
    s.phase = "attack"
    destroySpirit(s, "p1", bird.instanceId, "destroy")
    assert(!s.log.some((l) => l.includes("ボイドに置いたものとして発揮した")), "バトル破壊では発火しない")
}
{
    // 自分の効果での破壊では発火しない
    const s = game("077-e3-own-effect")
    const horus = putGw(s, "p1", HORUS_GW, 4)
    putCombinedBrave(s, "p1", horus, HORUS_EDGE)
    const bird = putSpirit(s, "p1", TSUMEDORI, 1)
    s.phase = "attack"
    destroySpirit(s, "p1", bird.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!s.log.some((l) => l.includes("ボイドに置いたものとして発揮した")), "自分の効果での破壊では発火しない")
}
{
    // 相手のアタックステップでは発火しない
    const s = game("077-e3-opp-turn")
    const horus = putGw(s, "p1", HORUS_GW, 4)
    putCombinedBrave(s, "p1", horus, HORUS_EDGE)
    const bird = putSpirit(s, "p1", TSUMEDORI, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    destroySpirit(s, "p1", bird.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s.log.some((l) => l.includes("ボイドに置いたものとして発揮した")), "相手のアタックステップでは発火しない")
}
{
    // WS-7 部品単体：levels:[1,2] で Lv3 限定の【神技】が除外され、またターンに1回使用済みの【神技】は再発揮できない（Q7304）
    const TEST_GW_LV3 = "TEST-WS7-GW-LV3"
    const base = getCard(HORUS_GW)
    if (base.nexusKind !== "grandwalker") throw new Error("HORUS_GW is not grandwalker")
    CARD_DB.set(TEST_GW_LV3, {
        ...base,
        cardId: TEST_GW_LV3,
        name: "テスト創界神Lv3",
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 2, bp: 0 },
            { level: 3, cores: 4, bp: 0 },
        ],
        effects: [
            {
                id: `${TEST_GW_LV3}-e1`,
                kind: "activated",
                ability: "skill",
                timing: "flash",
                levels: [3],
                action: { type: "pay", cost: { type: "grandwalkerCores", count: 5 }, then: { type: "draw", count: 1 } },
            },
            {
                id: `${TEST_GW_LV3}-e2`,
                kind: "activated",
                ability: "skill",
                timing: "flash",
                levels: [1, 2],
                oncePerTurn: true,
                action: { type: "pay", cost: { type: "grandwalkerCores", count: 9 }, then: { type: "draw", count: 2 } },
            },
        ] as unknown as typeof base.effects,
    })
    try {
        const s = game("ws7-levels-once")
        // コア2個（Lv2）だが【神技：9】には本来コアが足りない。treatedAsPaid なら足りなくても発揮できる
        const gw = putGw(s, "p1", TEST_GW_LV3, 2)
        const hand0 = s.players.p1.hand.length
        resolveAction(s, "p1", gw, { type: "useGrandwalkerSkill", target: "self", paidBy: "treatedAsPaid", treatedCount: null, levels: [1, 2], optional: true })
        assert(s.players.p1.hand.length === hand0 + 2 && gw.cores === 2, "Lv1・Lv2【神技：9】がコア不足でもボイド置きなしで発揮して2ドロー")
        // 2回目：e2 はターン1回使用済みなので再発揮できない（Q7304）
        resolveAction(s, "p1", gw, { type: "useGrandwalkerSkill", target: "self", paidBy: "treatedAsPaid", treatedCount: null, levels: [1, 2], optional: true })
        assert(s.players.p1.hand.length === hand0 + 2, "ターン1回済みの【神技】は再発揮できない")
        // コア4個（Lv3）の個体：Lv3限定の e1 は levels:[1,2] で除外され、Lv1・Lv2 の e2 も現在Lv3と一致しないため発揮しない（Q7301/Q7302）
        const gwLv3 = putGw(s, "p1", TEST_GW_LV3, 4)
        const hand1 = s.players.p1.hand.length
        resolveAction(s, "p1", gwLv3, { type: "useGrandwalkerSkill", target: "self", paidBy: "treatedAsPaid", treatedCount: null, levels: [1, 2], optional: true })
        assert(s.players.p1.hand.length === hand1, "Lv3限定の【神技】は levels:[1,2] で除外され発揮しない")
    } finally {
        CARD_DB.delete(TEST_GW_LV3)
    }
}

console.log("=== 5. BS48-X07-e1: 【スピリット合体中】【界放：2】（通常スピリット＋別々の創界神1個ずつ／転神中創界神 Q20677／不足で不発） ===")
{
    // 動く1：通常スピリット（コスト6）合体でアタック、創界神2つから1個ずつ計2個置いて相手1体をバウンス
    const s = game("x07-e1-spread")
    const sp = putSpirit(s, "p1", SPIRIT_6, 1)
    putCombinedBrave(s, "p1", sp, GRAND_DEVA)
    const gw1 = putGw(s, "p1", APOLLON_GW, 1)
    const gw2 = putGw(s, "p1", BRAHMA_GW, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "合体スピリットでアタック宣言")
    assert(gw1.cores === 0 && gw2.cores === 0 && sp.cores === 3, "別々の創界神2つから1個ずつ計2個がこのスピリットに置かれた")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId) && s.players.p2.hand.includes(VANILLA), "相手のスピリット1体が手札に戻った")
}
{
    // 動く2（Q20677）：【転神】中の創界神ネクサスと合体してアタック→【界放：2】でほかの創界神からコア2個を自身に置いて相手1体バウンス
    const s = game("x07-e1-tenshin-q20677")
    const brahma = putGw(s, "p1", BRAHMA_GW, 4)
    const br = putCombinedBrave(s, "p1", brahma, GRAND_DEVA)
    assert(!braveHostKindMatches(s, "p1", br, { hostKinds: ["spirit"] }), "非転神の創界神合体中は hostKinds:['spirit'] に当たらない")
    const otherGw = putGw(s, "p1", APOLLON_GW, 2)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "main"
    // アタックステップ開始時にブラフマーの【転神：2】が発動（非対話で自動承認）
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップに入って【転神：2】を発動")
    assert(brahma.tenshin !== undefined, "ブラフマーが【転神】状態になった")
    assert(braveHostKindMatches(s, "p1", br, { hostKinds: ["spirit"] }), "【転神】中の創界神合体は hostKinds:['spirit'] に当たる（Q1179・Q20677）")
    // 【転神】中のブラフマーでアタック！対話ありにして otherGw から2個を選ぶ
    s.interactiveTargets = true
    const brahmaCoresBefore = brahma.cores
    assert(handleAction(s, "p1", { type: "attack", instanceId: brahma.instanceId }) === null, "転神中ブラフマーでアタック宣言")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "【界放：2】の確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "【界放：2】を発動する")
    // spread で otherGw から2個取る
    for (let i = 0; i < 2; i++) {
        if (s.pendingChoice && s.pendingChoice.kind === "target" && s.pendingChoice.candidates.includes(otherGw.instanceId)) {
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: otherGw.instanceId }) === null, `ほかの創界神から${i + 1}個目を選択`)
        }
    }
    assert(otherGw.cores === 0 && brahma.cores === brahmaCoresBefore + 2, "ほかの創界神からコア2個が転神中ブラフマーに置かれた（Q20677）")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId) && s.players.p2.hand.includes(VANILLA), "相手のスピリット1体が手札に戻った")
}
{
    // 動かない：創界神コア合計1個以下では【界放：2】が発揮できない
    const s = game("x07-e1-short")
    const sp = putSpirit(s, "p1", SPIRIT_6, 1)
    putCombinedBrave(s, "p1", sp, GRAND_DEVA)
    const gw1 = putGw(s, "p1", APOLLON_GW, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック宣言")
    assert(gw1.cores === 1 && sp.cores === 1 && s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "創界神コア1個では【界放：2】は発揮せず相手も戻らない")
}

console.log("=== 6. BS48-X07-e2 + WS-12: 【神技】/【転神】のボイド置きコア3個までトラッシュ振り替え（動く／使わないで未消費／転神／ソウルコア／動かない） ===")
{
    // 動く1（対話あり・【神技：4】で3個トラッシュ＋1個ボイド→同ターン2回目は全4個ボイド）
    const TEST_GW_SKILL4 = "TEST-WS12-GW-SKILL4"
    const base = getCard(APOLLON_GW)
    if (base.nexusKind !== "grandwalker") throw new Error("APOLLON_GW is not grandwalker")
    CARD_DB.set(TEST_GW_SKILL4, {
        ...base,
        cardId: TEST_GW_SKILL4,
        name: "テスト創界神神技4",
        effects: [
            {
                id: `${TEST_GW_SKILL4}-e1`,
                kind: "activated",
                ability: "skill",
                timing: "flash",
                phaseTurn: { phase: "attack", turn: "both" },
                levels: [1, 2],
                action: { type: "pay", cost: { type: "grandwalkerCores", count: 4 }, then: { type: "draw", count: 1 } },
            },
        ] as unknown as typeof base.effects,
    })
    try {
        const s = game("x07-e2-skill4", true)
        const gw = putGw(s, "p1", TEST_GW_SKILL4, 8)
        putCombinedBrave(s, "p1", gw, GRAND_DEVA)
        const attacker = putSpirit(s, "p1", VANILLA, 1)
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック開始")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
        const trash0 = s.players.p1.trashCores
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: `${TEST_GW_SKILL4}-e1` }) === null, "【神技：4】を起動")
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.options?.length === 4, "0〜3個の4択が出る")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "3個をトラッシュ、1個をボイドに置く" }) === null, "3個トラッシュ・1個ボイドを選択")
        assert(gw.cores === 4 && s.players.p1.trashCores === trash0 + 3, "4個払って3個がトラッシュ・1個がボイドへ置かれた")
        // 同ターン2回目：ターンに1回消費済みなので振り替え選択は出ず、4個すべてボイドへ
        assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: `${TEST_GW_SKILL4}-e1` }) === null, "同ターン2回目の【神技：4】を起動")
        assert(s.pendingChoice === null, "2回目は振り替え選択肢が出ない")
        assert(gw.cores === 0 && s.players.p1.trashCores === trash0 + 3, "2回目は全4個がボイドへ置かれトラッシュは増えない")

        // 動く2（使わないと選んだらターン1回は消費されない）
        const s2 = game("x07-e2-skip-keeps-once", true)
        const gw2 = putGw(s2, "p1", TEST_GW_SKILL4, 8)
        putCombinedBrave(s2, "p1", gw2, GRAND_DEVA)
        const attacker2 = putSpirit(s2, "p1", VANILLA, 1)
        s2.phase = "attack"
        assert(handleAction(s2, "p1", { type: "attack", instanceId: attacker2.instanceId }) === null, "アタック開始")
        assert(handleAction(s2, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
        const trash2 = s2.players.p1.trashCores
        assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: `${TEST_GW_SKILL4}-e1` }) === null, "1回目【神技：4】起動")
        assert(handleAction(s2, "p1", { type: "resolveChoice", option: "使わない（すべてボイドに置く）" }) === null, "使わないを選択")
        assert(gw2.cores === 4 && s2.players.p1.trashCores === trash2, "使わないを選んだので全4個がボイドへ")
        // 同ターン2回目：未消費なのでまだ振り替えられる
        assert(handleAction(s2, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
        assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: `${TEST_GW_SKILL4}-e1` }) === null, "2回目【神技：4】起動")
        assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "option" && s2.pendingChoice.options?.length === 4, "使わなかったため2回目でまだ0〜3個の選択が出る")
        assert(handleAction(s2, "p1", { type: "resolveChoice", option: "2個をトラッシュ、2個をボイドに置く" }) === null, "2個トラッシュを選択")
        assert(gw2.cores === 0 && s2.players.p1.trashCores === trash2 + 2, "2回目で2個がトラッシュへ置かれた")
    } finally {
        CARD_DB.delete(TEST_GW_SKILL4)
    }
}
{
    // 動く3（【転神：2】でも使える）
    const s = game("x07-e2-tenshin", true)
    const brahma = putGw(s, "p1", BRAHMA_GW, 3)
    putCombinedBrave(s, "p1", brahma, GRAND_DEVA)
    s.phase = "main"
    const trash0 = s.players.p1.trashCores
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップに入って【転神：2】が誘発")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "【転神：2】の支払い確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "【転神：2】を発動する")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.options?.length === 3, "0〜2個の3択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "2個をトラッシュに置く" }) === null, "2個トラッシュを選択")
    assert(brahma.cores === 1 && s.players.p1.trashCores === trash0 + 2 && brahma.tenshin !== undefined, "【転神：2】の2個をトラッシュに置いて【転神】成立")
}
{
    // 動く4（[ソウルコア]込みの支払い判定：通常コア3＋ソウルコア1で創界神ホルスの【神技：4】が画面もサーバーも払える）
    const s = game("x07-e2-soulcore", true)
    const horus = putGw(s, "p1", HORUS_GW, 4)
    s.players.p1.soulCore = { zone: "instance", instanceId: horus.instanceId }
    putCombinedBrave(s, "p1", horus, GRAND_DEVA)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, ...s.players.p1.deck]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック開始")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
    const uiSkills = grandwalkerSkills(s, "p1", horus)
    const skill4 = uiSkills.find((x) => x.effectId === "BS47-X07-e2")
    assert(skill4 !== undefined && skill4.missing === 0, "画面の grandwalkerSkills でもソウルコア込みで missing:0 として押せる")
    const trash0 = s.players.p1.trashCores
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: horus.instanceId, effectId: "BS47-X07-e2" }) === null, "ソウルコア込みで【神技：4】を起動")
    // 通常コアは3個しかないので、0個（使わない）は選べず 1〜3 個の3択になる
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.options?.length === 3, "最低1個トラッシュ必須のため1〜3個の3択になる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "1個をトラッシュ、3個をボイドに置く" }) === null, "1個トラッシュ・3個ボイドを選択")
    assert(horus.cores === 0 && s.players.p1.trashCores === trash0 + 1 && (s.players.p1.soulCore as { zone: string } | undefined)?.zone === "trash", "通常コア3個がボイド、ソウルコア1個がトラッシュへ移動した")
}
{
    // 動かない1：合体先コア2個以下では使えない（コア2個のブラフマーで【転神：2】を起動しても全額ボイド）
    const s = game("x07-e2-cores2", true)
    const brahma = putGw(s, "p1", BRAHMA_GW, 2)
    putCombinedBrave(s, "p1", brahma, GRAND_DEVA)
    s.phase = "main"
    const trash0 = s.players.p1.trashCores
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップに入って【転神：2】が誘発")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "【転神：2】を発動する")
    assert(s.pendingChoice === null, "コア2個以下なので振り替え選択は出ない")
    assert(brahma.cores === 0 && s.players.p1.trashCores === trash0 && brahma.tenshin !== undefined, "2個ともボイドへ置かれトラッシュは増えない")
}
{
    // 動かない2：メインステップでは使えない（メインステップの【神技】では振り替えられず、ソウルコア込み判定にもならない）
    const TEST_GW_MAIN = "TEST-WS12-GW-MAIN"
    const base = getCard(APOLLON_GW)
    if (base.nexusKind !== "grandwalker") throw new Error("APOLLON_GW is not grandwalker")
    CARD_DB.set(TEST_GW_MAIN, {
        ...base,
        cardId: TEST_GW_MAIN,
        name: "テストメイン創界神",
        effects: [
            {
                id: `${TEST_GW_MAIN}-e1`,
                kind: "activated",
                ability: "skill",
                timing: "main",
                levels: [1, 2],
                action: { type: "pay", cost: { type: "grandwalkerCores", count: 3 }, then: { type: "draw", count: 1 } },
            },
        ] as unknown as typeof base.effects,
    })
    try {
        const s = game("x07-e2-main", true)
        const gw = putGw(s, "p1", TEST_GW_MAIN, 3)
        putCombinedBrave(s, "p1", gw, GRAND_DEVA)
        s.phase = "main"
        const trash0 = s.players.p1.trashCores
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: `${TEST_GW_MAIN}-e1` }) === null, "メインステップで【神技：3】起動")
        assert(s.pendingChoice === null, "メインステップでは振り替え選択が出ない")
        assert(gw.cores === 0 && s.players.p1.trashCores === trash0, "メインステップでは全3個がボイドへ置かれる")
    } finally {
        CARD_DB.delete(TEST_GW_MAIN)
    }
}

console.log("すべてのチェックに合格しました 🎉（part2201）")
