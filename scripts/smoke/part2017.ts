// smoke パート2017（BS45-u06 12枚の検証）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import { drawDenial } from "../../server/src/logic/GameState"
import { summonDenial } from "../../server/src/logic/summonGate"
import { cardNameIs, instPrimaryName } from "../../shared/rules/targetFilter"
import { endTurn } from "../../server/src/logic/PhaseManager"
import { unblockableReason } from "../../shared/block"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const DRAW_PURPLE = "BS01-030" // 紫・コスト3・召喚時1ドローのみ
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・マジック・メイン2ドロー）
const BRAVE_SYM = "BS10-063" // 飛槍獣バリ・スター（赤・ブレイヴ・コスト5・シンボル赤1）
const KOURIN_6_GREEN = "BS40-031" // 煌牙狼ウルフズベリア（緑・コスト6・《煌臨：コスト3以上》・煌臨時効果あり・耐性なし）
const KOURIN_7_RED = "BS40-009" // 煌刃皇セブンソードタイガー（赤・コスト7・《煌臨：コスト4以上》・煌臨時効果あり）
const KOURIN_8_GREEN = "BS40-032" // 煌羽鳥フキナガシー（緑・コスト8・《煌臨：コスト5以上》・煌臨時効果あり）
const KIJUU_3 = "BS44-038" // コマンド・コリー（白・コスト3・系統「機獣」）
const HIGH_BP = "BS44-048" // 百碗巨神機ブリアレオース（白・コスト9・BP10000）
const APOLLO_WURM = "BS44-X01" // 太陽神星龍アポロヴルム（赤・化神）

// BS45-u06 の12枚
const C007 = "BS45-007" // 古龍エン・フレイバー
const C008 = "BS45-008" // 医神龍アイスクラーピウスドラゴン
const C014 = "BS45-014" // 魔界騎士デスペルト
const C024 = "BS45-024" // 七大英雄獣ヘクトル
const C030 = "BS45-030" // トロイオンの勇士ネオプトレモン
const C033 = "BS45-033" // トロイオンの木ライオン
const C040 = "BS45-040" // フルアーマー・グリズリー
const C041 = "BS45-041" // 単眼巨神機アルゲース
const C042 = "BS45-042" // ネメアー・レオSVL-00
const C045 = "BS45-045" // エジットの天使ディナエル
const CRV4 = "BS45-RV004" // 大天使サン・ダルク
const CX04 = "BS45-X04" // 神聖機獣ライトニング・ケリュネイアー

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).cost === 1 && getCard(VANILLA).levels[0]!.bp === 1000, "VANILLA")
    assert(getCard(DRAW_PURPLE).colors.includes("purple") && getCard(DRAW_PURPLE).type === "spirit", "DRAW_PURPLE")
    assert(getCard(DOUBLE_DRAW).type === "magic" && getCard(DOUBLE_DRAW).colors.includes("red"), "DOUBLE_DRAW")
    assert(getCard(BRAVE_SYM).type === "brave" && getCard(BRAVE_SYM).symbol.length === 1, "BRAVE_SYM")
    assert(getCard(KOURIN_6_GREEN).cost === 6 && getCard(KOURIN_6_GREEN).colors.includes("green"), "KOURIN_6_GREEN")
    assert(getCard(KOURIN_7_RED).cost === 7 && getCard(KOURIN_7_RED).colors.includes("red"), "KOURIN_7_RED")
    assert(getCard(KOURIN_8_GREEN).cost === 8 && getCard(KOURIN_8_GREEN).colors.includes("green"), "KOURIN_8_GREEN")
    assert(getCard(KIJUU_3).cost === 3 && getCard(KIJUU_3).family.includes("機獣"), "KIJUU_3")
    assert(getCard(HIGH_BP).levels[0]!.bp === 10000, "HIGH_BP")
    assert(getCard(APOLLO_WURM).colors.includes("red") && getCard(APOLLO_WURM).family.includes("化神"), "APOLLO_WURM")
    for (const id of [C007, C008, C014, C024, C030, C033, C040, C041, C042, C045, CRV4, CX04]) {
        assert(getCard(id).cardId === id, `カード存在: ${id}`)
    }
}

function ok(err: string | null, label = "操作が通る"): void {
    assert(err === null, `${label} (err=${err})`)
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function setSoulCoreInReserve(s: GameState, pid: PlayerId): void {
    s.players[pid].soulCore = { zone: "reserve" }
    for (const sp of s.players[pid].field.spirits) delete sp.soulCoreOn
}

function drainChoices(s: GameState, label: string, preferOption?: (opts: string[]) => string): void {
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.orderPick && pc.orderPick.keys.length > 0) {
            ok(handleAction(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys }), `${label} 順番`)
        } else if (pc.cardIndices && pc.cardIndices.length > 0) {
            ok(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }), `${label} カード選択`)
        } else if (pc.candidates && pc.candidates.length > 0) {
            ok(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), `${label} 対象選択`)
        } else if (pc.options && pc.options.length > 0) {
            const pick = preferOption
                ? preferOption(pc.options)
                : (pc.options.find((o) => !o.includes("しない") && !o.includes("やめる") && !o.includes("終了")) ?? pc.options[0]!)
            ok(handleAction(s, pc.pid, { type: "resolveChoice", option: pick }), `${label} 選択肢`)
        } else {
            break
        }
    }
}

// 1. BS45-007 古龍エン・フレイバー
console.log("=== 1. BS45-007 古龍エン・フレイバー（e1 召喚時破壊 / e2 バウンス耐性 / e3 コスト3/6/9召喚・煌臨禁止） ===")
{
    // e1: 召喚時に BP6000以下を破壊、BP10000は残る
    const s = game("bs45-007-e1")
    const low = put(s, "p2", VANILLA, 1) // BP1000
    const high = put(s, "p2", HIGH_BP, 1) // BP10000
    s.players.p1.hand = [C007]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 }), "007-e1 召喚")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === low.instanceId), "007-e1 BP6000以下を破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === high.instanceId), "007-e1 BP10000は残る")

    // e2: 相手の効果で手札/デッキに戻らない
    const enf = s.players.p1.field.spirits.find((sp) => sp.cardId === C007)!
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, "相手手札戻し")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === enf.instanceId), "007-e2 手札に戻らない")
    resolveAction(s, "p2", null, { type: "return", to: "deckBottom", count: 1 }, "相手デッキ下戻し")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === enf.instanceId), "007-e2 デッキ下に戻らない")

    // e3（F45-2）働く：Lv2で相手の手札のコスト3/6スピリットは召喚できない、コスト6は《煌臨》もできない
    const s2 = game("bs45-007-e3-ok")
    put(s2, "p1", C007, 3) // Lv2（コア3）
    s2.turnPlayer = "p2"
    s2.phase = "main"
    s2.players.p2.hand = [KIJUU_3, KOURIN_6_GREEN, VANILLA, C030]
    assert(summonDenial(s2, { pid: "p2", cardId: KIJUU_3, from: "hand", cause: "normal" }) !== null, "007-e3 働く：手札コスト3召喚不可")
    assert(summonDenial(s2, { pid: "p2", cardId: KOURIN_6_GREEN, from: "hand", cause: "normal" }) !== null, "007-e3 働く：手札コスト6召喚不可")
    assert(handleAction(s2, "p2", { type: "summon", handIndex: 0, level: 1 }) !== null, "007-e3 働く：コスト3召喚はエラー")
    // 働かない：手札耐性持ち（BS45-030）はコスト6でも召喚できる
    assert(summonDenial(s2, { pid: "p2", cardId: C030, from: "hand", cause: "normal" }) === null, "007-e3 働かない：手札耐性持ちコスト6は召喚可")
    // 働かない：コスト1は召喚できる
    assert(summonDenial(s2, { pid: "p2", cardId: VANILLA, from: "hand", cause: "normal" }) === null, "007-e3 働かない：コスト1召喚可")
    ok(handleAction(s2, "p2", { type: "summon", handIndex: 2, level: 1 }), "007-e3 働かない：コスト1召喚が通る")
    // 働かない（fromHandOnly）：トラッシュからのコスト3効果召喚は止めない
    assert(summonDenial(s2, { pid: "p2", cardId: KIJUU_3, from: "trash", cause: "effect" }) === null, "007-e3 働かない：トラッシュからは止めない")

    // e3 働く（《煌臨》禁止） vs 働かない（コスト7は《煌臨》可）
    const s3 = game("bs45-007-e3-kourin")
    put(s3, "p1", C007, 3) // Lv2
    const p2Host = put(s3, "p2", C030, 1) // コスト6（コスト3以上・4以上の煌臨元）
    setSoulCoreInReserve(s3, "p2")
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    s3.priorityPlayer = "p2"
    s3.players.p2.hand = [KOURIN_6_GREEN, KOURIN_7_RED]
    ok(handleAction(s3, "p2", { type: "attack", instanceId: p2Host.instanceId }), "007-e3 アタック宣言")
    ok(handleAction(s3, "p1", { type: "pass" }), "007-e3 相手フラッシュパス")
    assert(handleAction(s3, "p2", { type: "kourin", handIndex: 0, targetInstanceId: p2Host.instanceId }) !== null, "007-e3 働く：コスト6煌臨はエラー")
    ok(handleAction(s3, "p2", { type: "kourin", handIndex: 1, targetInstanceId: p2Host.instanceId }), "007-e3 働かない：コスト7煌臨は通る")

    // e3 働かない（Lv1）：Lv1 ではコスト3召喚を止めない
    const s4 = game("bs45-007-e3-lv1")
    put(s4, "p1", C007, 1) // Lv1
    assert(summonDenial(s4, { pid: "p2", cardId: KIJUU_3, from: "hand", cause: "normal" }) === null, "007-e3 働かない：Lv1では止めない")
}

// 2. BS45-008 医神龍アイスクラーピウスドラゴン
console.log("=== 2. BS45-008 医神龍アイスクラーピウスドラゴン（e1 煌臨 / e2 起動召喚 / e3 自身効果召喚時破壊） ===")
{
    // e1: 《煌臨：コスト4以上》
    const s = game("bs45-008-e1")
    const host = put(s, "p1", C007, 1) // コスト7
    setSoulCoreInReserve(s, "p1")
    s.players.p1.hand = [C008]
    s.phase = "attack"
    ok(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }), "008-e1 アタック")
    ok(handleAction(s, "p2", { type: "pass" }), "008-e1 防御側パス")
    ok(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }), "008-e1 煌臨が通る")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C008), "008-e1 煌臨完了")

    // e2 + e3（F45-4）働く：Lv2 の e2 で赤の「化神」（アポロヴルム）を1コスト召喚 → e3 発火して相手の BP10000 を破壊
    const s2 = game("bs45-008-e2-e3-ok", true)
    const asc = put(s2, "p1", C008, 3) // Lv2
    const oppTarget = put(s2, "p2", HIGH_BP, 1) // BP10000
    const atk = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [APOLLO_WURM]
    s2.phase = "attack"
    ok(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }), "008-e2 アタック")
    ok(handleAction(s2, "p2", { type: "pass" }), "008-e2 相手パス")
    ok(handleAction(s2, "p1", { type: "activateAbility", instanceId: asc.instanceId, effectId: "BS45-008-e2" }), "008-e2 起動")
    // 対話選択：手札のカードを選ぶ・破壊対象を選ぶ等を解消
    for (let i = 0; i < 10 && s2.pendingChoice; i++) {
        const pc = s2.pendingChoice
        if (pc.cardIndices && pc.cardIndices.length > 0) ok(handleAction(s2, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }), "008-e2 カード選択")
        else if (pc.candidates && pc.candidates.length > 0) ok(handleAction(s2, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), "008-e3 対象選択")
        else if (pc.options && pc.options.length > 0) ok(handleAction(s2, pc.pid, { type: "resolveChoice", option: pc.options[0]! }), "008-e2 選択肢")
        else break
    }
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === APOLLO_WURM), "008-e2 化神スピリットを召喚")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "008-e3 働く：自身効果での召喚でBP10000以下を破壊")

    // e3（F45-4）働かない：別カードの効果で召喚されたスピリットでは e3 が発火しない
    const s3 = game("bs45-008-e3-ng")
    put(s3, "p1", C008, 3) // Lv2
    const otherSrc = put(s3, "p1", VANILLA, 1)
    const oppKeep = put(s3, "p2", HIGH_BP, 1)
    s3.players.p1.hand = [APOLLO_WURM]
    s3.phase = "attack"
    resolveAction(s3, "p1", otherSrc, { type: "summon", from: "hand" })
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === APOLLO_WURM), "008-e3 別効果で召喚完了")
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppKeep.instanceId), "008-e3 働かない：別カードの効果召喚では破壊されない")
}

// 3. BS45-014 魔界騎士デスペルト
console.log("=== 3. BS45-014 魔界騎士デスペルト（e1 召喚時コア除去＋消滅コアブ / e2 Lv2名称置換） ===")
{
    // e1: 相手2体からコア2個ずつリザーブへ→1体消滅、1体生存→ボイドからコア1個を自身に置く
    const s = game("bs45-014-e1")
    const v1 = put(s, "p2", VANILLA, 2) // 2個除去で消滅
    const v2 = put(s, "p2", HIGH_BP, 4) // 2個除去で2個残り生存
    s.players.p1.hand = [C014]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 }), "014-e1 召喚")
    const desp = s.players.p1.field.spirits.find((sp) => sp.cardId === C014)!
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === v1.instanceId), "014-e1 コア2個の相手は消滅")
    assert(v2.cores === 2, `014-e1 コア4個の相手は2個残る (got=${v2.cores})`)
    assert(desp.cores === 2, `014-e1 消滅1体につきボイドからコア1個 (got=${desp.cores})`)

    // e2（F45-7）働かない（Lv1）→ 働く（Lv2）
    const s2 = game("bs45-014-e2")
    const dLv1 = put(s2, "p1", C014, 1) // Lv1
    assert(instPrimaryName(dLv1) === "魔界騎士デスペルト", "014-e2 働かない：Lv1では元のカード名")
    assert(cardNameIs(dLv1, "魔界騎士デスペルト"), "014-e2 Lv1で元名に一致")
    assert(!cardNameIs(dLv1, "魔界七将デスペルト"), "014-e2 Lv1で置換名に不一致")

    dLv1.cores = 3 // Lv2
    refreshLevelAsOverrides(s2)
    assert(instPrimaryName(dLv1) === "魔界七将デスペルト", "014-e2 働く：Lv2で「魔界七将デスペルト」として扱う")
    assert(cardNameIs(dLv1, "魔界七将デスペルト"), "014-e2 働く：置換名に一致")
    assert(!cardNameIs(dLv1, "魔界騎士デスペルト"), "014-e2 働く：元名ではなくなる（replace）")
}

// 4. BS45-024 七大英雄獣ヘクトル
console.log("=== 4. BS45-024 七大英雄獣ヘクトル（e1 手元ドロー禁止 / e2 アクセル / e3 アタック時バースト封じ） ===")
{
    // e2: メイン【アクセル】でボイドからトラッシュにコア1個＋手元に置く
    const s = game("bs45-024-e2-e1")
    s.players.p1.hand = [C024]
    const trashBefore = s.players.p1.trashCores
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS45-024-e2" }), "024-e2 アクセル使用")
    assert(s.players.p1.trashCores === trashBefore + 4, `024-e2 コスト3＋ボイド1個がトラッシュへ (before=${trashBefore}, after=${s.players.p1.trashCores})`)
    assert(s.players.p1.tegamoto.includes(C024), "024-e2 手元に置かれる")

    // e1（F45-9）働く：手元にある間、紫スピリット召喚時ドローが止まり、Q7334で相手の召喚時バーストも発動しない
    placeBurst(s, "p1", C042) // 相手の召喚時効果発揮後バースト
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [DRAW_PURPLE, DOUBLE_DRAW]
    const p2HandBefore = s.players.p2.hand.length
    assert(drawDenial(s, "p2", false, ["purple"], "spirit") !== null, "024-e1 働く：紫スピリットのドロー禁止")
    assert(drawDenial(s, "p1", false, ["red"], "nexus") !== null, "024-e1 働く：お互いの赤ネクサスもドロー禁止")
    assert(drawDenial(s, "p2", false, ["green"], "spirit") === null, "024-e1 働かない：緑スピリットは禁止しない")
    assert(drawDenial(s, "p2", false, ["red"], "magic") === null, "024-e1 働かない：赤マジックは禁止しない")
    ok(handleAction(s, "p2", { type: "summon", handIndex: 0, level: 1 }), "024-e1 紫スピリット召喚")
    assert(s.players.p2.hand.length === p2HandBefore - 1, "024-e1 働く：ドローが増えない")
    assert(s.pendingChoice === null && s.players.p1.burst === C042, "024-e1 Q7334：ドローのみの召喚時効果は発揮扱いにならずバーストが誘発しない")

    // e1 働かない：赤マジック（ダブルドロー）は手元にヘクトルがあってもドローできる
    const handBeforeMagic = s.players.p2.hand.length
    ok(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" }), "024-e1 働かない：ダブルドロー使用")
    assert(s.players.p2.hand.length === handBeforeMagic - 1 + 2, "024-e1 働かない：マジックで2枚ドローできる")

    // e1 働かない：手元にない（場にある）ときは紫スピリットがドローできる
    const s2 = game("bs45-024-e1-field")
    put(s2, "p1", C024, 1)
    assert(drawDenial(s2, "p2", false, ["purple"], "spirit") === null, "024-e1 働かない：場にある間は止めない")

    // e3: アタック時、相手のバーストは発動できない
    const s3 = game("bs45-024-e3")
    const hec = put(s3, "p1", C024, 1)
    placeBurst(s3, "p2", C042)
    s3.phase = "attack"
    ok(handleAction(s3, "p1", { type: "attack", instanceId: hec.instanceId }), "024-e3 アタック宣言")
    assert(s3.battle !== null, "024-e3 バトル中")
    // バトル中に召喚時解決してもバーストが発動しない
    s3.players.p1.hand = [DRAW_PURPLE]
    resolveAction(s3, "p1", hec, { type: "summon", from: "hand" })
    assert(s3.pendingChoice === null && s3.players.p2.burst === C042, "024-e3 相手のバーストは発動できない")
}

// 5. BS45-030 トロイオンの勇士ネオプトレモン
console.log("=== 5. BS45-030 トロイオンの勇士ネオプトレモン（e1 手札耐性 / e2 メインvsアタック召喚時 / e3 煌臨元2コスト召喚） ===")
{
    // e1: 手札にある間、相手の効果を受けない（ハンデスされない）
    const s = game("bs45-030-e1")
    s.players.p1.hand = [C030]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 }, "相手ハンデス")
    assert(s.players.p1.hand.includes(C030), "030-e1 手札のこのカードは相手の効果で破棄されない")

    // e2（メインステップ召喚）：自身に+2コアのみ、「英雄獣」には増えない
    const sMain = game("bs45-030-e2-main")
    const hecMain = put(sMain, "p1", C024, 1) // 七大英雄獣ヘクトル
    sMain.players.p1.hand = [C030]
    sMain.phase = "main"
    ok(handleAction(sMain, "p1", { type: "summon", handIndex: 0, level: 1 }), "030-e2 メインステップ召喚")
    const neoMain = sMain.players.p1.field.spirits.find((sp) => sp.cardId === C030)!
    assert(neoMain.cores === 3, `030-e2 メイン召喚で自身+2コア (got=${neoMain.cores})`)
    assert(hecMain.cores === 1, `030-e2 メイン召喚では英雄獣にコアが増えない (got=${hecMain.cores})`)

    // e3（F45-10）働く＋e2（自分のアタックステップ召喚）：Lv2のネオプトレモンにコスト8緑（フキナガシー）が《煌臨》→2コスト支払って召喚→英雄獣にも+2コア
    const sAtk = game("bs45-030-e3-ok", true)
    const neo = put(sAtk, "p1", C030, 3) // Lv2
    const hecAtk = put(sAtk, "p1", C024, 1) // 英雄獣
    setSoulCoreInReserve(sAtk, "p1")
    sAtk.players.p1.hand = [KOURIN_8_GREEN]
    sAtk.phase = "attack"
    ok(handleAction(sAtk, "p1", { type: "attack", instanceId: neo.instanceId }), "030-e3 アタック宣言")
    ok(handleAction(sAtk, "p2", { type: "pass" }), "030-e3 相手フラッシュパス")
    ok(handleAction(sAtk, "p1", { type: "kourin", handIndex: 0, targetInstanceId: neo.instanceId }), "030-e3 コスト8緑を煌臨")
    for (let i = 0; i < 15 && sAtk.pendingChoice; i++) {
        const pc = sAtk.pendingChoice
        if (pc.options && pc.options.length > 0) {
            const pick = pc.options.find((o) => !o.includes("しない") && !o.includes("やめる")) ?? pc.options[0]!
            ok(handleAction(sAtk, pc.pid, { type: "resolveChoice", option: pick }), "030-e3 選択肢")
        } else if (pc.candidates && pc.candidates.length > 0) {
            ok(handleAction(sAtk, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), "030-e3 対象選択")
        } else break
    }
    const neoRe = sAtk.players.p1.field.spirits.find((sp) => sp.cardId === C030)
    assert(neoRe !== undefined, "030-e3 働く：煌臨元から2コスト支払って召喚された")
    assert(hecAtk.cores >= 3, `030-e2 自分のアタックステップ召喚で英雄獣に+2コア (got=${hecAtk.cores})`)

    // e3 働かない（相手のアタックステップ）：相手ターンでは煌臨元召喚が誘発しない
    const sOpp = game("bs45-030-e3-opp", true)
    const neoOpp = put(sOpp, "p1", C030, 3) // Lv2
    const p2Atk = put(sOpp, "p2", VANILLA, 1)
    setSoulCoreInReserve(sOpp, "p1")
    sOpp.players.p1.hand = [KOURIN_8_GREEN]
    sOpp.turnPlayer = "p2"
    sOpp.phase = "attack"
    ok(handleAction(sOpp, "p2", { type: "attack", instanceId: p2Atk.instanceId }), "030-e3 相手アタック")
    ok(handleAction(sOpp, "p1", { type: "kourin", handIndex: 0, targetInstanceId: neoOpp.instanceId }), "030-e3 相手ターンに煌臨")
    for (let i = 0; i < 10 && sOpp.pendingChoice; i++) {
        const pc = sOpp.pendingChoice
        if (pc.candidates && pc.candidates.length > 0) ok(handleAction(sOpp, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), "030-e3 対象")
        else if (pc.options && pc.options.length > 0) ok(handleAction(sOpp, pc.pid, { type: "resolveChoice", option: pc.options[0]! }), "030-e3 選択")
        else break
    }
    assert(!sOpp.players.p1.field.spirits.some((sp) => sp.cardId === C030), "030-e3 働かない：相手アタックステップでは召喚されない")

    // e3 働かない（コスト6の緑《煌臨》）：コスト8でないので誘発しない
    const sC6 = game("bs45-030-e3-c6", true)
    const neo6 = put(sC6, "p1", C030, 3) // Lv2
    setSoulCoreInReserve(sC6, "p1")
    sC6.players.p1.hand = [KOURIN_6_GREEN]
    sC6.phase = "attack"
    ok(handleAction(sC6, "p1", { type: "attack", instanceId: neo6.instanceId }), "030-e3 コスト6アタック")
    ok(handleAction(sC6, "p2", { type: "pass" }), "030-e3 パス")
    ok(handleAction(sC6, "p1", { type: "kourin", handIndex: 0, targetInstanceId: neo6.instanceId }), "030-e3 コスト6緑を煌臨")
    assert(!sC6.players.p1.field.spirits.some((sp) => sp.cardId === C030), "030-e3 働かない：コスト6煌臨では召喚されない")
}

// 6. BS45-033 トロイオンの木ライオン
console.log("=== 6. BS45-033 トロイオンの木ライオン（e1 相手によるライフ減少時3コスト召喚 / e2 ライフ3以下起動） ===")
{
    // e1（F45-12）働く：相手のアタックでライフが減ったとき手札から3コスト支払って召喚
    const s = game("bs45-033-e1-ok", true)
    const p2Atk = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C033]
    s.turnPlayer = "p2"
    s.phase = "attack"
    ok(handleAction(s, "p2", { type: "attack", instanceId: p2Atk.instanceId }), "033-e1 相手アタック")
    takeLifeAndResolve(s, "p1")
    assert(s.pendingChoice !== null, "033-e1 働く：ライフ減少で召喚確認が出る")
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.options && pc.options.length > 0) ok(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }), "033-e1 召喚承諾")
        else break
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C033), "033-e1 働く：3コスト支払って召喚された")

    // e1 働かない：自分の効果で自分のライフを減らしたときは誘発しない
    const sSelf = game("bs45-033-e1-self", true)
    sSelf.players.p1.hand = [C033]
    resolveAction(sSelf, "p1", null, { type: "placeCores", from: "life", to: "reserve", count: 1 }, "自分ライフ減少")
    assert(sSelf.pendingChoice === null && !sSelf.players.p1.field.spirits.some((sp) => sp.cardId === C033), "033-e1 働かない：自傷では誘発しない")

    // e2（F45-13）働かない（ライフ4） vs 働く（ライフ3）：自身破壊→4枚オープン→「英雄獣」を1コスト召喚
    const s2 = game("bs45-033-e2", true)
    const lion = put(s2, "p1", C033, 1)
    const atk = put(s2, "p1", VANILLA, 1)
    s2.players.p1.life = 4
    s2.players.p1.deck = [C024, VANILLA, VANILLA, VANILLA, ...s2.players.p1.deck]
    s2.phase = "attack"
    ok(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }), "033-e2 アタック")
    ok(handleAction(s2, "p2", { type: "pass" }), "033-e2 相手パス")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: lion.instanceId, effectId: "BS45-033-e2" }) !== null, "033-e2 働かない：ライフ4では起動不可")

    s2.players.p1.life = 3
    ok(handleAction(s2, "p1", { type: "activateAbility", instanceId: lion.instanceId, effectId: "BS45-033-e2" }), "033-e2 働く：ライフ3で起動")
    drainChoices(s2, "033-e2")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === lion.instanceId), "033-e2 自身破壊")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === C024), "033-e2 働く：英雄獣を1コスト召喚")
}

// 7. BS45-040 フルアーマー・グリズリー
console.log("=== 7. BS45-040 フルアーマー・グリズリー（e1 相手煌臨時バウンス召喚 / e2 重装甲 / e3 アタック時アンブロ） ===")
{
    // e1（F45-14）働く：相手が《煌臨》して煌臨時効果が発揮したとき、相手スピリット1体を手札に戻して1コスト召喚
    const s = game("bs45-040-e1-ok", true)
    const p2Host = put(s, "p2", C030, 1) // コスト6（コスト3以上の煌臨元）
    const p2Extra = put(s, "p2", VANILLA, 1)
    setSoulCoreInReserve(s, "p2")
    s.players.p2.hand = [KOURIN_6_GREEN]
    s.players.p1.hand = [C040]
    s.turnPlayer = "p2"
    s.phase = "attack"
    ok(handleAction(s, "p2", { type: "attack", instanceId: p2Host.instanceId }), "040-e1 相手アタック")
    ok(handleAction(s, "p1", { type: "pass" }), "040-e1 防御側パス")
    ok(handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: p2Host.instanceId }), "040-e1 相手が煌臨")
    for (let i = 0; i < 15 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.options && pc.options.length > 0) ok(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }), "040-e1 召喚承諾")
        else if (pc.candidates && pc.candidates.length > 0) {
            const pick = pc.candidates.includes(p2Extra.instanceId) ? p2Extra.instanceId : pc.candidates[0]!
            ok(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pick }), "040-e1 対象選択")
        } else break
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C040), "040-e1 働く：相手スピリットを戻して1コスト召喚")
    assert(s.players.p2.hand.length >= 1, "040-e1 働く：相手スピリットが手札に戻った")

    // e1 働かない：相手スピリットがすべてバウンス耐性（BS45-007）で戻せないとき召喚できない
    const sNg = game("bs45-040-e1-ng", true)
    const p2Imm = put(sNg, "p2", C007, 1) // コスト7＋バウンス耐性
    setSoulCoreInReserve(sNg, "p2")
    // BS45-007 の上に煌臨すると BS45-007 の耐性は消えるので、BS45-007 を別に置いてテストする代わりにコア不足で確認
    sNg.players.p1.reserve = 0
    sNg.players.p2.hand = [KOURIN_6_GREEN]
    sNg.players.p1.hand = [C040]
    sNg.turnPlayer = "p2"
    sNg.phase = "attack"
    ok(handleAction(sNg, "p2", { type: "attack", instanceId: p2Imm.instanceId }), "040-e1-ng アタック")
    ok(handleAction(sNg, "p1", { type: "pass" }), "040-e1-ng パス")
    ok(handleAction(sNg, "p2", { type: "kourin", handIndex: 0, targetInstanceId: p2Imm.instanceId }), "040-e1-ng 煌臨")
    assert(!sNg.players.p1.field.spirits.some((sp) => sp.cardId === C040), "040-e1 働かない：1コスト払えないときは召喚されない")

    // e2: 【重装甲：赤/紫/白】赤の効果を受けない、緑の効果は受ける
    const s2 = game("bs45-040-e2-e3")
    const gri = put(s2, "p1", C040, 3) // Lv2
    const allyKijuu = put(s2, "p1", KIJUU_3, 1)
    const oppBlk = put(s2, "p2", VANILLA, 1)
    const redSrc = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", redSrc, { type: "destroy", count: 1, all: true }, "赤効果破壊")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === gri.instanceId), "040-e2 重装甲：赤で破壊されない")

    // e3: Lv2アタック時、機獣1体がブロックされない
    s2.phase = "attack"
    ok(handleAction(s2, "p1", { type: "attack", instanceId: gri.instanceId }), "040-e3 アタック")
    assert(
        unblockableReason(s2, "p2", oppBlk, "p1", gri) !== null || unblockableReason(s2, "p2", oppBlk, "p1", allyKijuu) !== null,
        "040-e3 機獣1体がブロックされない",
    )
}

// 8. BS45-041 単眼巨神機アルゲース
console.log("=== 8. BS45-041 単眼巨神機アルゲース（e1 アクセル：ブレイヴ残せないデッキ上戻し / e2 機人アンブロ） ===")
{
    // e1（F45-15）働く：シンボル2つ以上の合体スピリットは、ブレイヴもフィールドに残せずデッキ上に戻る（1シンボルは残る）
    const s = game("bs45-041-e1-ok")
    const p2Host = put(s, "p2", C030, 1) // コスト6・緑1シンボル
    const p2Brave = createInstance(BRAVE_SYM, s.turn, 0) // 赤1シンボル（合体で計2シンボル）
    s.players.p2.field.combinedBraves.push(p2Brave)
    p2Host.braveRefs = [{ slot: "single", instanceId: p2Brave.instanceId }]
    const p2OneSym = put(s, "p2", VANILLA, 1) // 1シンボル
    refreshLevelAsOverrides(s)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C041]
    s.phase = "attack"
    ok(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }), "041-e1 アタック")
    ok(handleAction(s, "p2", { type: "pass" }), "041-e1 相手パス")
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS45-041-e1" }), "041-e1 アクセル使用")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === p2Host.instanceId), "041-e1 2シンボルスピリットがデッキ上へ")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === p2Brave.instanceId), "041-e1 働く：ブレイヴもフィールドに残せない")
    assert(s.players.p2.field.combinedBraves.length === 0, "041-e1 合体ブレイヴも消える")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === p2OneSym.instanceId), "041-e1 1シンボルスピリットは残る")
    assert(s.players.p1.tegamoto.includes(C041), "041-e1 手元に置かれる")

    // e1 働かない（braveCantRemain なし）：通常の deckTop バウンスではブレイヴがフィールドに残れる
    const sNorm = game("bs45-041-e1-norm")
    const hostN = put(sNorm, "p2", C030, 1)
    const braveN = createInstance(BRAVE_SYM, sNorm.turn, 0)
    sNorm.players.p2.field.combinedBraves.push(braveN)
    hostN.braveRefs = [{ slot: "single", instanceId: braveN.instanceId }]
    refreshLevelAsOverrides(sNorm)
    resolveAction(sNorm, "p1", null, { type: "return", to: "deckTop", count: 1, all: true, filter: { minSymbols: 2, kinds: ["spirit", "ultimate"] } }, "通常デッキ上戻し")
    assert(sNorm.players.p2.field.spirits.some((sp) => sp.cardId === BRAVE_SYM), "041-e1 対照：braveCantRemainなしならブレイヴは残る")

    // e2: 自分のアタックステップ、系統「機人」を持つ自分のスピリットすべてはブロックされない
    const s2 = game("bs45-041-e2")
    const arg = put(s2, "p1", C041, 1) // 機人
    const nonKijin = put(s2, "p1", VANILLA, 1) // 非機人
    const oppBlk = put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    assert(unblockableReason(s2, "p2", oppBlk, "p1", arg) !== null, "041-e2 働く：自分のアタックステップの機人はブロックされない")
    assert(unblockableReason(s2, "p2", oppBlk, "p1", nonKijin) === null, "041-e2 働かない：非機人はブロックできる")
}

// 9. BS45-042 ネメアー・レオSVL-00
console.log("=== 9. BS45-042 ネメアー・レオSVL-00（e1 バースト召喚／2コスト再セット・破棄時発動 / e2 機獣疲労で回復） ===")
{
    // e1 働く（召喚モード）：相手の召喚時発揮後→デッキ下戻し→コストを支払わずに召喚
    const s1 = game("bs45-042-e1-summon", true)
    placeBurst(s1, "p1", C042)
    s1.turnPlayer = "p2"
    s1.phase = "main"
    s1.players.p2.hand = [DRAW_PURPLE]
    ok(handleAction(s1, "p2", { type: "summon", handIndex: 0, level: 1 }), "042-e1 相手召喚時発揮")
    // バースト発動→対象選択→モード0（召喚）
    for (let i = 0; i < 15 && s1.pendingChoice; i++) {
        const pc = s1.pendingChoice
        if (pc.options && pc.options.length > 0) {
            const pick = pc.options.find((o) => o.includes("召喚する")) ?? pc.options[0]!
            ok(handleAction(s1, pc.pid, { type: "resolveChoice", option: pick }), "042-e1 召喚モード選択")
        } else if (pc.candidates && pc.candidates.length > 0) {
            ok(handleAction(s1, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), "042-e1 デッキ下対象")
        } else break
    }
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === C042), "042-e1 働く：バーストから無償召喚")
    assert(s1.players.p2.field.spirits.length === 0, "042-e1 相手スピリットがデッキ下に戻った")

    // e1（F45-16）働く（2コスト支払ってセットするモード）＋相手によるバースト破棄時発動
    const s2 = game("bs45-042-e1-reset", true)
    placeBurst(s2, "p1", C042)
    put(s2, "p2", VANILLA, 1)
    const resBefore = s2.players.p1.reserve
    resolveAction(s2, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 }, "相手バースト破棄")
    for (let i = 0; i < 15 && s2.pendingChoice; i++) {
        const pc = s2.pendingChoice
        if (pc.options && pc.options.length > 0) {
            const pick = pc.options.find((o) => o.includes("セットする")) ?? pc.options[0]!
            ok(handleAction(s2, pc.pid, { type: "resolveChoice", option: pick }), "042-e1 再セット選択")
        } else if (pc.candidates && pc.candidates.length > 0) {
            ok(handleAction(s2, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), "042-e1 デッキ下対象")
        } else break
    }
    assert(s2.players.p1.burst === C042 && s2.players.p1.burstRevealedCardId === undefined, "042-e1 働く：2コスト支払って再セット完了")
    assert(s2.players.p1.reserve === resBefore - 2, `042-e1 働く：2コスト消費 (before=${resBefore}, after=${s2.players.p1.reserve})`)
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === C042), "042-e1 再セット時は召喚されていない")

    // e1（F45-16）働かない：コア不足で2コスト支払えないときは再セット選択肢が出ない
    const s3 = game("bs45-042-e1-nopay", true)
    placeBurst(s3, "p1", C042)
    s3.players.p1.reserve = 1 // 2コスト払えない
    s3.players.p1.soulCore = { zone: "trash" }
    put(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 }, "相手バースト破棄")
    let sawResetOption = false
    for (let i = 0; i < 15 && s3.pendingChoice; i++) {
        const pc = s3.pendingChoice
        if (pc.options && pc.options.some((o) => o.includes("セットする"))) sawResetOption = true
        if (pc.options && pc.options.length > 0) ok(handleAction(s3, pc.pid, { type: "resolveChoice", option: pc.options[0]! }), "042-e1-nopay 選択")
        else if (pc.candidates && pc.candidates.length > 0) ok(handleAction(s3, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), "042-e1-nopay 対象")
        else break
    }
    assert(!sawResetOption, "042-e1 働かない：2コスト払えないときは再セットが選べない")

    // e2: Lv2お互いのアタックステップ、他の機獣が疲労したとき自身は回復
    const s4 = game("bs45-042-e2")
    const leo = put(s4, "p1", C042, 3) // Lv2
    leo.isRested = true
    const allyK = put(s4, "p1", KIJUU_3, 1)
    s4.phase = "attack"
    ok(handleAction(s4, "p1", { type: "attack", instanceId: allyK.instanceId }), "042-e2 他の機獣がアタック疲労")
    assert(!leo.isRested, "042-e2 働く：他の機獣の疲労で回復")
}

// 10. BS45-045 エジットの天使ディナエル
console.log("=== 10. BS45-045 エジットの天使ディナエル（e1 次の相手のエンドステップまで耐性：自ターン召喚＆相手ターン召喚） ===")
{
    // パターンA：自分のターンに召喚 → 自ターン中・自エンドステップ・相手ターン中は耐性あり → 相手エンドステップ終了後に切れる
    const sOwn = game("bs45-045-own")
    sOwn.players.p1.hand = [C045]
    ok(handleAction(sOwn, "p1", { type: "summon", handIndex: 0, level: 1 }), "045-e1 自ターン召喚")
    const din1 = sOwn.players.p1.field.spirits.find((sp) => sp.cardId === C045)!
    resolveAction(sOwn, "p2", null, { type: "destroy", count: 1, all: true }, "自ターン破壊テスト")
    assert(sOwn.players.p1.field.spirits.some((sp) => sp.instanceId === din1.instanceId), "045-e1 働く：自ターン中は耐性あり")

    // 自ターン終了 → 相手ターンへ
    endTurn(sOwn)
    assert(sOwn.turnPlayer === "p2", "045-e1 相手ターンに移行")
    resolveAction(sOwn, "p2", null, { type: "destroy", count: 1, all: true }, "相手ターン破壊テスト")
    assert(sOwn.players.p1.field.spirits.some((sp) => sp.instanceId === din1.instanceId), "045-e1 働く：相手ターン中も耐性あり")

    // 相手ターン終了（相手のエンドステップ終了）→ 自ターンへ → 耐性切れ
    endTurn(sOwn)
    assert(sOwn.turnPlayer === "p1", "045-e1 相手エンドステップ終了後")
    resolveAction(sOwn, "p2", null, { type: "destroy", count: 1, all: true }, "切れ後破壊テスト")
    assert(!sOwn.players.p1.field.spirits.some((sp) => sp.instanceId === din1.instanceId), "045-e1 働かない：相手エンドステップ終了で耐性が切れる")

    // パターンB：相手のターンに召喚 → 相手ターン中は耐性あり → その相手ターンのエンドステップ終了後に切れる
    const sOpp = game("bs45-045-opp")
    sOpp.turnPlayer = "p2"
    sOpp.phase = "attack"
    sOpp.players.p1.hand = [C045]
    resolveAction(sOpp, "p1", null, { type: "summon", from: "hand" })
    const din2 = sOpp.players.p1.field.spirits.find((sp) => sp.cardId === C045)!
    resolveAction(sOpp, "p2", null, { type: "destroy", count: 1, all: true })
    assert(sOpp.players.p1.field.spirits.some((sp) => sp.instanceId === din2.instanceId), "045-e1 働く：相手ターン召喚直後は耐性あり")

    endTurn(sOpp)
    assert((sOpp.turnPlayer as string) === "p1", "045-e1 相手ターン終了")
    resolveAction(sOpp, "p2", null, { type: "destroy", count: 1, all: true }, "相手ターン終了後破壊テスト")
    assert(!sOpp.players.p1.field.spirits.some((sp) => sp.instanceId === din2.instanceId), "045-e1 働かない：相手ターン召喚でも相手エンドステップ終了で切れる")
}

// 11. BS45-RV004 大天使サン・ダルク
console.log("=== 11. BS45-RV004 大天使サン・ダルク（e1 単体BP-を全体化 / e2 Lv3アタック時BP-6000＆破壊） ===")
{
    // e1（F45-22）＋e2 働く：Lv3アタック時の単体BP-6000が全体化し、相手2体ともBP0になって破壊される
    const s = game("bs45-rv004-ok")
    const san = put(s, "p1", CRV4, 5) // Lv3
    const o1 = put(s, "p2", VANILLA, 1) // BP1000
    const o2 = put(s, "p2", KIJUU_3, 1) // BP3000
    s.phase = "attack"
    ok(handleAction(s, "p1", { type: "attack", instanceId: san.instanceId }), "RV004-e1/e2 アタック")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === o1.instanceId), "RV004 働く：1体目もBP0破壊")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === o2.instanceId), "RV004 働く：2体目も全体化でBP0破壊")

    // e1 働かない（メインステップ）：アタックステップ以外は単体のまま（1体だけBP-）
    const sMain = game("bs45-rv004-main")
    const sanM = put(sMain, "p1", CRV4, 1)
    const m1 = put(sMain, "p2", HIGH_BP, 1)
    const m2 = put(sMain, "p2", HIGH_BP, 1)
    sMain.phase = "main"
    resolveAction(sMain, "p1", sanM, { type: "bpMinus", amount: 3000, count: 1 }, "メイン単体BP-")
    const lowered = [m1, m2].filter((sp) => effectiveBp(sMain, "p2", sp) < 10000).length
    assert(lowered === 1, `RV004-e1 働かない：メインステップは1体だけ (lowered=${lowered})`)
}

// 12. BS45-X04 神聖機獣ライトニング・ケリュネイアー
console.log("=== 12. BS45-X04 神聖機獣ライトニング・ケリュネイアー（e1 煌臨 / e2 破壊・消滅・バウンスで残る / e3 起動回復） ===")
{
    // e1: 《煌臨：機獣＆コスト3以上》
    const s1 = game("bs45-x04-e1")
    const host = put(s1, "p1", KIJUU_3, 1) // 機獣・コスト3
    setSoulCoreInReserve(s1, "p1")
    s1.players.p1.hand = [CX04]
    s1.phase = "attack"
    ok(handleAction(s1, "p1", { type: "attack", instanceId: host.instanceId }), "X04-e1 アタック")
    ok(handleAction(s1, "p2", { type: "pass" }), "X04-e1 相手パス")
    ok(handleAction(s1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }), "X04-e1 煌臨")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === CX04), "X04-e1 煌臨完了")

    // e2（F45-17）働く①：破壊されるとき、手札の機獣を2コスト召喚＋ボイドからコア1個で残る
    const sDes = game("bs45-x04-e2-destroy", true)
    const lk1 = put(sDes, "p1", CX04, 2)
    lk1.isRested = true
    sDes.players.p1.hand = [KIJUU_3]
    resolveAction(sDes, "p2", null, { type: "destroy", count: 1, all: true }, "相手破壊")
    drainChoices(sDes, "X04-e2 破壊")
    assert(sDes.players.p1.field.spirits.some((sp) => sp.instanceId === lk1.instanceId), "X04-e2 働く（破壊）：フィールドに残る")
    assert(lk1.isRested === true && lk1.cores === 3, `X04-e2 働く（破壊）：同じ状態＋ボイド1個 (rested=${lk1.isRested}, cores=${lk1.cores})`)
    assert(sDes.players.p1.field.spirits.some((sp) => sp.cardId === KIJUU_3), "X04-e2 働く（破壊）：機獣が召喚された")

    // e2（F45-17）働く②：消滅するとき（相手のコア除去）、手札の機獣を2コスト召喚＋ボイドからコア1個で残る
    const sVan = game("bs45-x04-e2-vanish", true)
    const lk2 = put(sVan, "p1", CX04, 1)
    sVan.players.p1.hand = [KIJUU_3]
    resolveAction(sVan, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    drainChoices(sVan, "X04-e2 消滅")
    assert(sVan.players.p1.field.spirits.some((sp) => sp.instanceId === lk2.instanceId), "X04-e2 働く（消滅）：フィールドに残る")
    assert(lk2.cores === 1, `X04-e2 働く（消滅）：ボイドからコア1個置かれて生存 (cores=${lk2.cores})`)
    assert(sVan.players.p1.field.spirits.some((sp) => sp.cardId === KIJUU_3), "X04-e2 働く（消滅）：機獣が召喚された")

    // e2（F45-17）働く③：手札に戻るとき、手札の機獣を2コスト召喚＋ボイドからコア1個で残る
    const sBnc = game("bs45-x04-e2-bounce", true)
    const lk3 = put(sBnc, "p1", CX04, 2)
    sBnc.players.p1.hand = [KIJUU_3]
    resolveAction(sBnc, "p2", null, { type: "return", to: "hand", count: 1, all: true })
    drainChoices(sBnc, "X04-e2 バウンス")
    assert(sBnc.players.p1.field.spirits.some((sp) => sp.instanceId === lk3.instanceId), "X04-e2 働く（手札戻し）：フィールドに残る")
    assert(lk3.cores === 3, `X04-e2 働く（手札戻し）：ボイドからコア1個追加 (cores=${lk3.cores})`)
    assert(sBnc.players.p1.field.spirits.some((sp) => sp.cardId === KIJUU_3), "X04-e2 働く（手札戻し）：機獣が召喚された")

    // e2 働かない：手札に機獣がないときはそのまま破壊される
    const sNo = game("bs45-x04-e2-ng", true)
    const lk4 = put(sNo, "p1", CX04, 2)
    sNo.players.p1.hand = [VANILLA]
    resolveAction(sNo, "p2", null, { type: "destroy", count: 1, all: true }, "相手破壊")
    assert(!sNo.players.p1.field.spirits.some((sp) => sp.instanceId === lk4.instanceId), "X04-e2 働かない：手札に機獣がなければ破壊される")

    // e3: Lv2・フラッシュ『お互いのアタックステップ』ターン1回自身回復
    const s3 = game("bs45-x04-e3")
    const lk5 = put(s3, "p1", CX04, 3) // Lv2
    s3.phase = "attack"
    ok(handleAction(s3, "p1", { type: "attack", instanceId: lk5.instanceId }), "X04-e3 アタック疲労")
    assert(lk5.isRested, "X04-e3 疲労状態")
    ok(handleAction(s3, "p2", { type: "pass" }), "X04-e3 相手パス")
    ok(handleAction(s3, "p1", { type: "activateAbility", instanceId: lk5.instanceId, effectId: "BS45-X04-e3" }), "X04-e3 起動回復")
    assert(!lk5.isRested, "X04-e3 働く：回復した")
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: lk5.instanceId, effectId: "BS45-X04-e3" }) !== null, "X04-e3 働かない：ターン2回目は不可")
}

console.log("すべてのチェックに合格しました 🎉（part2017）")
