// smoke パート2474（CB13 u02 16枚 ＋ 部品 C13A-5・C13A-9・C13A-13・C13A-14 ＋ 武力介入 summonedBy）
// 設計: docs/design/TENSEI_PLAN_CB13A.md / docs/design/TENSEI_PARTS_CB13A.md / docs/design/CB13_QA.md
import {
    act,
    assert,
    createGame,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    runTurnStart,
    type GameState,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { effectiveCost } from "../../shared/cost"
import { bravesOf, instColors } from "../../shared/rules/level"
import { braveCombinableWithHost } from "../../shared/summon"

// 対象 16 枚
const C017 = "CB13-017" // フルアーマー・ユニコーンガンダム［ユニコーンモード］
const C018 = "CB13-018" // シナンジュ［ロケット・バズーカ装備］
const C019 = "CB13-019" // ユニコーンガンダム2号機 バンシィ・ノルン［デストロイモード］
const C020 = "CB13-020" // ジン（白・コスト1・MS/ザフト）
const C021 = "CB13-021" // グーン（白・コスト2・MS/ザフト/水中）
const C022 = "CB13-022" // バクゥ（白・コスト2・MS/ザフト）
const C023 = "CB13-023" // M1アストレイ（白・コスト3・MS/オーブ）
const C024 = "CB13-024" // シグー（白・コスト3・MS/ザフト）
const C025 = "CB13-025" // ゾノ（白・コスト3・MS/ザフト/水中）
const C026 = "CB13-026" // メビウスゼロ（白・コスト3・MA/連合）
const C032 = "CB13-032" // ラゴゥ（白・コスト5・MS/ザフト）
const C033 = "CB13-033" // ストライクルージュ（白・コスト5・MS/オーブ）
const C034 = "CB13-034" // ゲイツ［クルーゼ専用機］（白・コスト6・MS/ザフト）
const C040 = "CB13-040" // AEUイナクト［デモカラー］（青・コスト2・MS）
const C041 = "CB13-041" // ガンダムキュリオス［飛行形態］（青・コスト3・MS/CB）
const C042 = "CB13-042" // サーシェス専用AEUイナクトカスタム［モラリア開発実験型］（青・コスト3・MS）

// 実在補助カード
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000）
const RED_NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス）
const SILENT_WALL = "BS01-144" // サイレントウォール（アタックステップ終了）
const LARK_DRIVE = "BS01-148" // ラークドライブ（バトル終了）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・コスト4・BP4000以下破壊）
const DREAM_RIBBON = "BS01-146" // ドリームリボン（白・コスト3・バウンス）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（非起幻・創界神ネクサス）

// テスト専用カード（未収録カード・条件検証用）
const T_DOUBLE_SYM = "TEST-2474-DOUBLE-SYM"
const T_GW_KIGEN = "TEST-2474-GW-KIGEN"
const T_BRAVE_C4 = "TEST-2474-BRAVE-C4"
const T_ALI_BRAVE = "TEST-2474-ALI-BRAVE"
const T_OTHER_BRAVE = "TEST-2474-OTHER-BRAVE"
const T_WHITE_PILOT_BRAVE = "TEST-2474-WHITE-PILOT-BRAVE"
const T_REBIRTH_ORB_A = "TEST-2474-REBIRTH-ORB-A"
const T_REBIRTH_ORB_B = "TEST-2474-REBIRTH-ORB-B"
const T_DRAW2_MAGIC = "TEST-2474-DRAW2-MAGIC"
const T_REFRESH_MAGIC = "TEST-2474-REFRESH-MAGIC"
const T_DESTROY_C6_MAGIC = "TEST-2474-DESTROY-C6-MAGIC"
const T_DESTROY_C7_MAGIC = "TEST-2474-DESTROY-C7-MAGIC"
const T_BIG_SPIRIT_C6 = "TEST-2474-BIG-C6"
const T_BIG_SPIRIT_C5 = "TEST-2474-BIG-C5"
const T_ARMOR_BLUE_C7 = "TEST-2474-ARMOR-BLUE-C7"

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

function makeSpirit(
    cardId: string,
    name: string,
    colors: CardData["colors"],
    cost: number,
    family: string[],
    bp1: number,
    symbol: CardData["symbol"] = [colors[0] ?? "red"],
    effects: CardData["effects"] = [],
): CardData {
    return {
        cardId,
        name,
        type: "spirit",
        colors,
        cost,
        reduction: [],
        family,
        levels: [
            { level: 1, cores: 1, bp: bp1 },
            { level: 2, cores: 3, bp: bp1 + 3000 },
        ],
        symbol,
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    }
}

registerCard(makeSpirit(T_DOUBLE_SYM, "ダブルシンボル試験機", ["red"], 6, ["MS"], 5000, ["red", "red"]))
registerCard(makeSpirit(T_BIG_SPIRIT_C6, "コスト6高BP試験機", ["white"], 6, ["MS"], 12000))
registerCard(makeSpirit(T_BIG_SPIRIT_C5, "コスト5高BP試験機", ["white"], 5, ["MS"], 12000))
registerCard(
    makeSpirit(T_ARMOR_BLUE_C7, "青超装甲コスト7", ["white"], 7, ["MS"], 8000, ["white"], [
        { id: `${T_ARMOR_BLUE_C7}-e1`, kind: "keyword", keyword: "superArmor", colors: ["blue"], levels: [1, 2] },
    ]),
)
registerCard({
    cardId: T_GW_KIGEN,
    name: "起幻創界神試験",
    type: "nexus",
    nexusKind: "grandwalker",
    coreLimit: null,
    oracle: { targets: [{ cardType: "spirit", color: "red" }], limit: null },
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: ["起幻", "創界神"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["red"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [],
})
registerCard({
    cardId: T_BRAVE_C4,
    name: "試験ブレイヴC4",
    type: "brave",
    braveKind: "normal",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["星竜"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: { minCost: 4 },
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
registerCard({
    cardId: T_ALI_BRAVE,
    name: "アリー・アル・サーシェス",
    type: "brave",
    braveKind: "pilot",
    colors: ["blue"],
    cost: 5,
    reduction: ["blue", "blue", "blue"],
    family: ["パイロット"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: { minCost: 6 },
    symbol: ["blue"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [],
})
registerCard({
    cardId: T_OTHER_BRAVE,
    name: "別パイロット試験",
    type: "brave",
    braveKind: "pilot",
    colors: ["blue"],
    cost: 5,
    reduction: ["blue", "blue", "blue"],
    family: ["パイロット"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: { minCost: 6 },
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
registerCard({
    cardId: T_WHITE_PILOT_BRAVE,
    name: "白パイロット試験",
    type: "brave",
    braveKind: "pilot",
    colors: ["white"],
    cost: 4,
    reduction: [],
    family: ["パイロット"],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
    braveCondition: { minCost: 4 },
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
registerCard({
    cardId: T_REBIRTH_ORB_A,
    name: "転醒オーブ表",
    type: "spirit",
    face: "front",
    backFace: T_REBIRTH_ORB_B,
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: ["MS", "オーブ"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["white"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    rebirth: [
        {
            name: "転醒",
            levels: [1],
            countMax: 5,
            when: [{ on: "selfAttacks", condition: null }],
            cores: { type: "none" },
            pay: null,
        },
    ],
    effects: [],
})
registerCard({
    cardId: T_REBIRTH_ORB_B,
    name: "転醒オーブ裏",
    type: "spirit",
    face: "back",
    frontFace: T_REBIRTH_ORB_A,
    countOnFlip: 1,
    colors: ["white"],
    cost: 5,
    reduction: [],
    family: ["MS", "オーブ"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    symbol: ["white"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [],
})
registerCard({
    cardId: T_DRAW2_MAGIC,
    name: "2ドローマジック試験",
    type: "magic",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [{ id: `${T_DRAW2_MAGIC}-e1`, kind: "magic", timing: "main", action: { type: "draw", count: 2 } }],
})
registerCard({
    cardId: T_REFRESH_MAGIC,
    name: "回復マジック試験",
    type: "magic",
    colors: ["white"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [{ id: `${T_REFRESH_MAGIC}-e1`, kind: "magic", timing: "flash", action: { type: "refresh", all: true } }],
})
registerCard({
    cardId: T_DESTROY_C6_MAGIC,
    name: "コスト6破壊マジック試験",
    type: "magic",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [{ id: `${T_DESTROY_C6_MAGIC}-e1`, kind: "magic", timing: "flash", action: { type: "destroy", count: 1, filter: { kinds: ["spirit"] } } }],
})
registerCard({
    cardId: T_DESTROY_C7_MAGIC,
    name: "コスト7破壊マジック試験",
    type: "magic",
    colors: ["red"],
    cost: 7,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [{ id: `${T_DESTROY_C7_MAGIC}-e1`, kind: "magic", timing: "flash", action: { type: "destroy", count: 1, filter: { kinds: ["spirit"] } } }],
})

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C017).name === "フルアーマー・ユニコーンガンダム［ユニコーンモード］", "C017確認")
    assert(getCard(C018).name === "シナンジュ［ロケット・バズーカ装備］", "C018確認")
    assert(getCard(C019).name === "ユニコーンガンダム2号機 バンシィ・ノルン［デストロイモード］", "C019確認")
    assert(getCard(C020).name === "ジン" && getCard(C020).cost === 1, "C020確認")
    assert(getCard(C021).name === "グーン" && getCard(C021).cost === 2, "C021確認")
    assert(getCard(C022).name === "バクゥ" && getCard(C022).cost === 2, "C022確認")
    assert(getCard(C023).name === "M1アストレイ" && getCard(C023).cost === 3, "C023確認")
    assert(getCard(C024).name === "シグー" && getCard(C024).cost === 3, "C024確認")
    assert(getCard(C025).name === "ゾノ" && getCard(C025).cost === 3, "C025確認")
    assert(getCard(C026).name === "メビウスゼロ" && getCard(C026).cost === 3, "C026確認")
    assert(getCard(C032).name === "ラゴゥ" && getCard(C032).cost === 5, "C032確認")
    assert(getCard(C033).name === "ストライクルージュ" && getCard(C033).cost === 5, "C033確認")
    assert(getCard(C034).name === "ゲイツ［クルーゼ専用機］" && getCard(C034).cost === 6, "C034確認")
    assert(getCard(C040).name === "AEUイナクト［デモカラー］" && getCard(C040).cost === 2, "C040確認")
    assert(getCard(C041).name === "ガンダムキュリオス［飛行形態］" && getCard(C041).cost === 3, "C041確認")
    assert(getCard(C042).name === "サーシェス専用AEUイナクトカスタム［モラリア開発実験型］" && getCard(C042).cost === 3, "C042確認")
    assert(getCard(LARK_DRIVE).name === "ラークドライブ", "ラークドライブ確認")
    assert(getCard(SILENT_WALL).name === "サイレントウォール", "サイレントウォール確認")
    assert(getCard(GW_APOLLO).name === "創界神アポローン", "創界神アポローン確認")
}

console.log("=== 1. CB13-017 フルアーマー・ユニコーンガンダム［ユニコーンモード］ ===")
{
    // 1節：バースト（相手による自分のスピリット破壊後）→ BP合計10000まで破壊後、無償召喚（Q14120）
    const s = game("c017-burst")
    placeBurst(s, "p2", C017)
    putOnField(s, "p2", VANILLA, 1) // 破壊される自分スピリット
    putOnField(s, "p1", VANILLA, 1) // BP2000
    putOnField(s, "p1", C020, 1) // BP1000
    putOnField(s, "p1", T_BIG_SPIRIT_C6, 1) // BP12000（合計10000超なので残る）
    s.players.p1.hand = [FLAME_DANCE]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === C017), "CB13-017: バースト発揮後に無償召喚")
    assert(s.players.p1.field.spirits.length === 1 && s.players.p1.field.spirits[0]?.cardId === T_BIG_SPIRIT_C6, "CB13-017: BP合計10000以下を破壊しBP12000は残る")
}
{
    // 2節：Lv2 フラッシュ【NT-D】（シンボル2以上ありで手札のデストロイモードと回復状態で入れ替え＋相手ネクサス1つ破壊。Q14121）
    const s = game("c017-ntd-ok")
    const uni = putOnField(s, "p1", C017, 3) // Lv2
    uni.isRested = true
    putOnField(s, "p2", T_DOUBLE_SYM, 1) // シンボル2つ以上
    putOnField(s, "p2", RED_NEXUS, 1)
    s.players.p1.hand = [C019] // カード名に「デストロイモード」を含む
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: uni.instanceId, effectId: "CB13-017-e2" })
    assert(err === null, `CB13-017 NT-D失敗: ${err ?? ""}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C019 && !sp.isRested), "CB13-017: デストロイモードと回復状態で入れ替え")
    assert(s.players.p1.hand.includes(C017), "CB13-017: 自身は手札へ")
    assert(s.players.p2.field.nexuses.length === 0, "CB13-017: 入れ替え時に相手ネクサス1つ破壊")
}
{
    // 2節動かない：シンボル2以上のスピリットがいなければ【NT-D】不可
    const s = game("c017-ntd-ng")
    const uni = putOnField(s, "p1", C017, 3) // Lv2
    putOnField(s, "p2", VANILLA, 1) // シンボル1のみ
    s.players.p1.hand = [C019]
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: uni.instanceId, effectId: "CB13-017-e2" })
    assert(err !== null, "CB13-017: シンボル2以上がいなければ【NT-D】不可")
}

console.log("=== 2. CB13-018 シナンジュ［ロケット・バズーカ装備］ ===")
{
    // 1節：召喚時（起幻を持たない創界神破壊／起幻持ち創界神は破壊できない）
    const s = game("c018-summon")
    putOnField(s, "p2", GW_APOLLO, 0)
    putOnField(s, "p2", T_GW_KIGEN, 0)
    s.players.p1.hand = [C018]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(!s.players.p2.field.grandwalkers.some((n) => n.cardId === GW_APOLLO), "CB13-018: 非起幻創界神を破壊")
    assert(s.players.p2.field.grandwalkers.some((n) => n.cardId === T_GW_KIGEN), "CB13-018: 起幻持ち創界神は破壊できない")
}
{
    // 2節＆3節：アタック時（相手ネクサス破壊＋1ドロー、Lv2でバトルしている相手を破壊したときシンボル数だけライフ貫通。Q14122相打ちも可）
    const s = game("c018-attack")
    const sinanju = putOnField(s, "p1", C018, 3) // Lv2 BP8000 シンボル1
    putOnField(s, "p2", RED_NEXUS, 1)
    const opp = putOnField(s, "p2", VANILLA, 1) // BP2000
    const handBefore = s.players.p1.hand.length
    const lifeBefore = s.players.p2.life
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: sinanju.instanceId })
    assert(s.players.p2.field.nexuses.length === 0, "CB13-018: アタック時に相手ネクサス1つ破壊")
    assert(s.players.p1.hand.length === handBefore + 1, "CB13-018: アタック時に1ドロー")
    closeFlash(s)
    act(s, "p2", { type: "block", instanceId: opp.instanceId })
    closeFlash(s)
    assert(s.players.p2.life === lifeBefore - 1, `CB13-018: バトル相手破壊でシンボル1つ分ライフ減 (${lifeBefore} -> ${s.players.p2.life})`)
}
{
    // 3節動かない：Lv1ではライフ貫通しない
    const s = game("c018-lv1-ng")
    const sinanju = putOnField(s, "p1", C018, 1) // Lv1 BP5000
    const opp = putOnField(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: sinanju.instanceId })
    closeFlash(s)
    act(s, "p2", { type: "block", instanceId: opp.instanceId })
    closeFlash(s)
    assert(s.players.p2.life === lifeBefore, "CB13-018: Lv1では3節は発揮しない")
}

console.log("=== 3. CB13-019 ユニコーンガンダム2号機 バンシィ・ノルン［デストロイモード］ ===")
{
    // 1節（無色化 Q14125）・2節（ブレイヴ破壊→コア3個以下破壊）・3節（Lv2: 3コアリザーブ→消滅でライフ1減）
    const s = game("c019-attack")
    const banshee = putOnField(s, "p1", C019, 3) // Lv2
    const oppHost = putOnField(s, "p2", T_BIG_SPIRIT_C6, 2) // 合体後コア3（ブレイヴ破壊後、コア3以下で破壊される）
    const oppBrave = putOnField(s, "p2", T_BRAVE_C4, 1)
    attachBrave(s, "p2", oppHost, oppBrave)
    putOnField(s, "p2", T_BIG_SPIRIT_C5, 3) // コア3（3節で3コア外れて消滅→ライフ1減）
    const lifeBefore = s.players.p2.life
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: banshee.instanceId })
    assert(instColors(banshee).length === 0, "CB13-019: アタック中は無色として扱う（Q14125）")
    assert(s.players.p2.field.spirits.length === 0, "CB13-019: ブレイヴ破壊→コア3以下破壊＆3コア除去で消滅")
    assert(s.players.p2.life === lifeBefore - 1, `CB13-019: 3節消滅で相手ライフ-1 (${lifeBefore} -> ${s.players.p2.life})`)
}
{
    // 3節動かない：コア4個で消滅しなければライフは減らない
    const s = game("c019-no-vanish")
    const banshee = putOnField(s, "p1", C019, 3) // Lv2
    putOnField(s, "p2", T_BIG_SPIRIT_C6, 4) // コア4（2節対象外・3節でコア1残るため消滅しない）
    const lifeBefore = s.players.p2.life
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: banshee.instanceId })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.cores === 1, "CB13-019: コア4→1で消滅しない")
    assert(s.players.p2.life === lifeBefore, "CB13-019: 消滅しなければライフは減らない")
}

console.log("=== 4. CB13-020 ジン / CB13-021 グーン / CB13-022 バクゥ ===")
{
    // CB13-020：相手の効果で離れるとき手元へ（Q14126）
    const s = game("c020-leave")
    putOnField(s, "p2", C020, 1)
    s.players.p1.hand = [DREAM_RIBBON]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.tegamoto.includes(C020), "CB13-020: 相手効果バウンスで手元に置ける（Q14126）")
}
{
    // CB13-020動かない：バトル破壊では手元に置けない
    const s = game("c020-battle-ng")
    const attacker = putOnField(s, "p1", T_BIG_SPIRIT_C6, 1)
    const zinn = putOnField(s, "p2", C020, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    closeFlash(s)
    act(s, "p2", { type: "block", instanceId: zinn.instanceId })
    closeFlash(s)
    assert(!s.players.p2.tegamoto.includes(C020) && s.players.p2.trashCards.includes(C020), "CB13-020: バトル破壊では手元に置けずトラッシュへ")
}
{
    // CB13-021 1節（相手効果離脱→手元 Q14127）＆ 2節（Lv2アタック時 水中2体以上で相手ネクサスデッキ下）
    const s = game("c021-both")
    const goohn = putOnField(s, "p1", C021, 3) // Lv2 水中1
    putOnField(s, "p1", C025, 1) // 水中2
    putOnField(s, "p2", RED_NEXUS, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: goohn.instanceId })
    assert(s.players.p2.field.nexuses.length === 0 && s.players.p2.deck[s.players.p2.deck.length - 1] === RED_NEXUS, "CB13-021: 水中2体以上で相手ネクサスをデッキ下へ")
    // 1節：相手効果で破壊→手元へ
    s.players.p2.hand = [FLAME_DANCE]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.tegamoto.includes(C021), "CB13-021: 相手効果で離れるとき手元へ（Q14127）")
}
{
    // CB13-021 2節動かない：水中1体のみ
    const s = game("c021-ng")
    const goohn = putOnField(s, "p1", C021, 3) // 水中1のみ
    putOnField(s, "p2", RED_NEXUS, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: goohn.instanceId })
    assert(s.players.p2.field.nexuses.length === 1, "CB13-021: 水中1体のみではネクサスを戻せない")
}
{
    // CB13-022 2節アタック時：このバトルの間、相手スピリットは効果で回復できない（バトル終了後は回復できる）
    const s = game("c022-attack")
    const bacue = putOnField(s, "p1", C022, 2) // Lv2
    const opp = putOnField(s, "p2", T_BIG_SPIRIT_C6, 1)
    opp.isRested = true
    s.players.p2.hand = [T_REFRESH_MAGIC]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: bacue.instanceId })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(opp.isRested, "CB13-022: アタック時のバトル中は相手スピリットが効果で回復できない")
    // バトル終了後は回復できる
    closeFlash(s)
    act(s, "p2", { type: "takeLife" })
    s.players.p2.hand = [T_REFRESH_MAGIC]
    const attacker2 = putOnField(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "attack", instanceId: attacker2.instanceId })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!opp.isRested, "CB13-022: バトル終了後は効果で回復できる")
}
{
    // CB13-022 2節ブロック時（CB13-022-e2b）＆ 1節（相手効果離脱→手元 Q14128）
    const s = game("c022-block")
    const atk = putOnField(s, "p1", T_BIG_SPIRIT_C6, 1)
    const bacue = putOnField(s, "p2", C022, 2) // Lv2
    s.players.p1.hand = [T_REFRESH_MAGIC, DREAM_RIBBON]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    closeFlash(s)
    act(s, "p2", { type: "block", instanceId: bacue.instanceId })
    act(s, "p2", { type: "pass" })
    // ブロック後のフラッシュで相手（p1）が回復マジック→回復できない
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(atk.isRested, "CB13-022: ブロック時のバトル中も相手スピリットは効果で回復できない")
    // 1節：相手効果バウンスで手元へ
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.tegamoto.includes(C022), "CB13-022: 相手効果で離れるとき手元へ（Q14128）")
}

console.log("=== 5. CB13-023 M1アストレイ（C13A-5: 召喚と転醒で個体ごとターン1回共有） ===")
{
    // Q14130/Q14131：自身の召喚時は発揮しない
    const s = game("c023-self-ng")
    s.players.p1.hand = [C023]
    act(s, "p1", { type: "summon", handIndex: 0 })
    const m1 = s.players.p1.field.spirits.find((sp) => sp.cardId === C023)
    assert(m1 !== undefined && m1.cores === 1, "CB13-023: 自身の召喚時はコアが増えない（Q14130/Q14131）")
}
{
    // C13A-5：2体いれば各1回発揮（Q14129）。同ターンに召喚で使った後、転醒しても2回目は増えない
    const s = game("c023-c13a5-share")
    const m1a = putOnField(s, "p1", C023, 1)
    const m1b = putOnField(s, "p1", C023, 1)
    const rebirthSp = putOnField(s, "p1", T_REBIRTH_ORB_A, 1)
    s.players.p1.hand = [C033] // オーブ
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(m1a.cores === 2 && m1b.cores === 2, `CB13-023: 2体いれば各1回+1コア（Q14129: ${m1a.cores}, ${m1b.cores}）`)
    // 同ターンにオーブスピリットが転醒 → すでに召喚で枠を使っているため増えない（C13A-5）
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: rebirthSp.instanceId })
    assert(rebirthSp.cardId === T_REBIRTH_ORB_B, "CB13-023テスト前提: 転醒成功")
    assert(m1a.cores === 2 && m1b.cores === 2, `CB13-023: 召喚で使った後に転醒しても2回目は増えない（C13A-5: ${m1a.cores}, ${m1b.cores}）`)
}
{
    // C13A-5（対話モードで召喚の任意を断ったら枠を消費せず、同ターンの転醒で+1コアできる）
    const s = game("c023-c13a5-flip-and-decline", true)
    const m1 = putOnField(s, "p1", C023, 1)
    const rebirthSp = putOnField(s, "p1", T_REBIRTH_ORB_A, 1)
    s.players.p1.hand = [C026] // 連合
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.pendingChoice !== null, "CB13-023: 任意確認の PendingChoice が出る")
    act(s, "p1", { type: "resolveChoice" }) // 省略＝スキップ（断る）
    assert(m1.cores === 1, "CB13-023: 断ったらコアは増えない")
    // 枠を消費していないので、同ターンの転醒で増やせる！
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: rebirthSp.instanceId })
    for (let i = 0; i < 6 && s.pendingChoice !== null; i++) {
        const ch = s.pendingChoice
        if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            act(s, ch.pid, { type: "resolveChoice", option: ch.options[0]! })
        } else if (ch.kind === "target" && ch.candidates && ch.candidates.length > 0) {
            act(s, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0]! })
        } else {
            break
        }
    }
    assert(s.pendingChoice === null, "CB13-023: 選択がすべて完了する")
    assert(rebirthSp.cardId === T_REBIRTH_ORB_B, "CB13-023: 転醒完了")
    assert(m1.cores === 2, `CB13-023: 召喚で断った後なら転醒で+1コアできる（C13A-5: ${m1.cores}）`)
    // すでに転醒で枠を使った後、同ターンに別のオーブを召喚しても不要な任意確認が出ない（C13A-5: fieldEventTriggers 事前フィルタ）
    s.players.p1.hand = [C026]
    s.battle = null
    s.isFlashTiming = false
    s.phase = "main"
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.pendingChoice === null, "CB13-023: 転醒で枠を使った後の召喚では不要な任意確認が出ない（C13A-5）")
}
{
    // 2節：相手ターンに相手効果で相手手札が増えたら1ドロー
    const s = game("c023-e2")
    putOnField(s, "p2", C023, 1) // p1のターン＝p2にとって「相手のターン」
    const p2HandBefore = s.players.p2.hand.length
    s.players.p1.hand = [T_DRAW2_MAGIC]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p2.hand.length === p2HandBefore + 1, "CB13-023: 相手ターンに相手効果ドローで自分が1ドロー")
}

console.log("=== 6. CB13-024 シグー / CB13-025 ゾノ ===")
{
    // CB13-024 1節（召喚時・アタック時：2枚オープン→コスト2以下ザフト1体無償召喚、残り破棄）
    const s = game("c024-e1")
    s.players.p1.hand = [C024]
    s.players.p1.deck.unshift(C020, C024) // 上から C020(コスト1ザフト), C024(コスト3ザフト)
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C020), "CB13-024: 召喚時2枚オープンでコスト2以下ザフトを無償召喚")
    assert(s.players.p1.trashCards.includes(C024), "CB13-024: コスト3ザフトは召喚できず破棄")
    // アタック時（CB13-024-e1b）＋ 2節（Lv2アタック時 コスト5以下とのBP比べ破壊で疲労残存）
    const c024Inst = s.players.p1.field.spirits.find((sp) => sp.cardId === C024)
    assert(c024Inst !== undefined, "CB13-024: 場にいる")
    if (c024Inst) {
        c024Inst.cores = 2 // Lv2 BP4000
        s.players.p1.deck.unshift(C021, VANILLA) // 上から C021(コスト2ザフト), VANILLA
        const opp5 = putOnField(s, "p2", T_BIG_SPIRIT_C5, 1) // コスト5 BP12000
        act(s, "p1", { type: "nextPhase" })
        act(s, "p1", { type: "attack", instanceId: c024Inst.instanceId })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C021), "CB13-024: アタック時2枚オープンでコスト2以下ザフト召喚")
        closeFlash(s)
        act(s, "p2", { type: "block", instanceId: opp5.instanceId })
        closeFlash(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === c024Inst.instanceId && sp.isRested), "CB13-024: コスト5以下とのBP負けで疲労状態で残る")
    }
}
{
    // CB13-024 2節動かない：コスト6以上とのBP負けは残れない
    const s = game("c024-e2-ng")
    const c024Inst = putOnField(s, "p1", C024, 2) // Lv2 BP4000
    const opp6 = putOnField(s, "p2", T_BIG_SPIRIT_C6, 1) // コスト6 BP12000
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: c024Inst.instanceId })
    closeFlash(s)
    act(s, "p2", { type: "block", instanceId: opp6.instanceId })
    closeFlash(s)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === c024Inst.instanceId), "CB13-024: コスト6以上とのBP負けでは残れない")
}
{
    // CB13-025 1節（召喚時・アタック時）＆ 2節（Lv2 相手破壊時 水中2体以上で疲労残存）
    const s = game("c025-all")
    s.players.p1.hand = [C025]
    s.players.p1.deck.unshift(C021, VANILLA) // C021(水中・ザフト・コスト2)を召喚→水中2体になる
    act(s, "p1", { type: "summon", handIndex: 0 })
    const zono = s.players.p1.field.spirits.find((sp) => sp.cardId === C025)
    assert(zono !== undefined && s.players.p1.field.spirits.some((sp) => sp.cardId === C021), "CB13-025: 召喚時2枚オープンでC021召喚")
    if (zono) {
        zono.cores = 3 // Lv2
        // アタック時（CB13-025-e1b）
        s.players.p1.deck.unshift(C020, VANILLA)
        act(s, "p1", { type: "nextPhase" })
        act(s, "p1", { type: "attack", instanceId: zono.instanceId })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C020), "CB13-025: アタック時2枚オープンでC020召喚")
        // 相手効果で破壊→水中2体以上いるので疲労状態で残る
        s.players.p2.hand = [T_DESTROY_C7_MAGIC]
        act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === zono.instanceId && sp.isRested), "CB13-025: 水中2体以上で相手破壊時に疲労残存")
    }
}

console.log("=== 7. CB13-026 メビウスゼロ ===")
{
    // 1節：バースト（相手効果手札増加後：増えた枚数分相手手札破棄→無償召喚 Q14132）
    const s = game("c026-burst")
    placeBurst(s, "p2", C026)
    s.players.p1.hand = [T_DRAW2_MAGIC, VANILLA, VANILLA] // 使用後2ドローで手札4枚→2枚破棄で2枚
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === C026), "CB13-026: バースト発揮後に無償召喚")
    assert(s.players.p1.hand.length === 2, `CB13-026: 増えた2枚ぶん相手手札を2枚破棄 (残${s.players.p1.hand.length})`)
}
{
    // 2節：Lv2 自分アタックステップ フラッシュ 1コスト支払いでブレイヴのコストを無視してコスト3以下をデッキ下（Q14134）
    const s = game("c026-flash")
    const mobius = putOnField(s, "p1", C026, 2) // Lv2（コア2）
    const oppHost = putOnField(s, "p2", C024, 1) // コスト3
    const oppBrave = putOnField(s, "p2", T_BRAVE_C4, 1) // コスト4（合体合計7だが無視してコスト3扱い）
    attachBrave(s, "p2", oppHost, oppBrave)
    const oppCost5 = putOnField(s, "p2", C032, 1) // コスト5（対象外）
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: mobius.instanceId })
    act(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: mobius.instanceId, effectId: "CB13-026-e2" })
    assert(err === null, `CB13-026 フラッシュ失敗: ${err ?? ""}`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppHost.instanceId), "CB13-026: ブレイヴのコストを無視してコスト3合体スピリットをデッキ下へ")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppCost5.instanceId), "CB13-026: 元コスト5は対象外")
    // ターンに1回なので2回目は不可
    act(s, "p2", { type: "pass" })
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: mobius.instanceId, effectId: "CB13-026-e2" })
    assert(err2 !== null, "CB13-026: ターン1回のため2回目は不可")
}

console.log("=== 8. CB13-032 ラゴゥ（C13A-9: 相手の効果でバトル／アタックステップ終了を禁止） ===")
{
    // 1節（召喚時・アタック時 ターン1回共有：3枚オープン→コスト3以上ザフト1枚手元＋MSバクゥ無償召喚＋残りデッキ下）
    const s = game("c032-e1")
    s.players.p1.hand = [C032]
    s.players.p1.deck.unshift(C024, C022, VANILLA) // 上から C024(コスト3ザフト→手元), C022(MSバクゥ→召喚), VANILLA(デッキ下)
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.tegamoto.includes(C024), "CB13-032: コスト3以上ザフトを手元へ")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C022), "CB13-032: MSバクゥを無償召喚")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === VANILLA, "CB13-032: 残りをデッキ下へ")
    // 1節（アタック時 CB13-032-e1b を別個体のラゴゥで発火。Q14164）
    const lagowe2 = putOnField(s, "p1", C032, 3) // Lv2
    s.players.p1.deck.unshift(C034, C022, VANILLA)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: lagowe2.instanceId })
    assert(s.players.p1.tegamoto.includes(C034), "CB13-032: 別個体のアタック時で1節が発揮（Q14164）")
}
{
    // 2節（C13A-9）：Lv2 ラゴゥがいる状態で白MSがアタック中 → 相手のラークドライブ（バトル終了）もサイレントウォール（アタックステップ終了）も効かない（Q14165）
    const s = game("c032-c13a9-block")
    const lagowe = putOnField(s, "p1", C032, 3) // Lv2
    const attacker = putOnField(s, "p1", C020, 1) // 白MS
    s.players.p2.hand = [LARK_DRIVE, SILENT_WALL]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    // 相手がラークドライブ（endBattle）を使う → バトルは終了しない！
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.battle !== null, "CB13-032(C13A-9): 白MSアタック中は相手効果でバトルを終了できない")
    // 相手がサイレントウォール（endAttackStep）を使う → アタックステップ終了が禁止される（Q14165）
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    closeFlash(s)
    act(s, "p2", { type: "takeLife" })
    assert(s.phase === "attack", `CB13-032(C13A-9): Lv2ラゴゥがいればサイレントウォールでもアタックステップ終了しない（phase=${s.phase}）`)
    assert(lagowe.cores >= 3, "前提維持")
}
{
    // 2節動かない：赤スピリット（非白MS）がアタック中なら、ラークドライブでバトルが終了する
    const s = game("c032-c13a9-non-white-ms")
    putOnField(s, "p1", C032, 3) // Lv2
    const redAtk = putOnField(s, "p1", VANILLA, 1) // 赤・地竜
    s.players.p2.hand = [LARK_DRIVE]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: redAtk.instanceId })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.battle === null, "CB13-032(C13A-9): 白MS以外のアタック中なら相手効果でバトル終了できる")
}

console.log("=== 9. CB13-033 ストライクルージュ ===")
{
    // 1節（相手アタックステップ フラッシュ2コスト召喚）・2節（他のオーブ/パイロット白スピリット/ブレイヴがいればバトル終了時アタックステップ終了）・3節（Lv2 PS装甲:コスト6以下 Q14166）
    const s = game("c033-all")
    const p1Atk = putOnField(s, "p1", T_BIG_SPIRIT_C6, 1)
    putOnField(s, "p2", C023, 1) // 他の白・オーブ
    s.players.p2.hand = [C033]
    s.players.p1.hand = [T_DESTROY_C6_MAGIC]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: p1Atk.instanceId })
    // p2が相手アタックステップのフラッシュで2コスト召喚（Lv2で着地させるためコア2乗せる）
    const resBefore = s.players.p2.reserve
    act(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "CB13-033-e1" }, level: 2 })
    const rouge = s.players.p2.field.spirits.find((sp) => sp.cardId === C033)
    assert(rouge !== undefined, "CB13-033: 相手アタックステップにフラッシュ2コスト召喚")
    assert(resBefore - s.players.p2.reserve === 5, `CB13-033: 召喚コスト2＋Lv2維持コア3＝合計5消費 (消費=${resBefore - s.players.p2.reserve})`)
    // PS装甲：コスト6以下の相手マジックは受けない（Q14166）
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === rouge!.instanceId), "CB13-033: PS装甲でコスト6以下マジックを受けない（Q14166）")
    // バトル終了時にアタックステップ終了（次ターンへ進む）
    closeFlash(s)
    act(s, "p2", { type: "takeLife" })
    assert(s.turnPlayer === "p2", `CB13-033: 召喚時効果でバトル終了時にアタックステップ終了 (turnPlayer=${s.turnPlayer}, phase=${s.phase})`)
}
{
    // 3節動かない：コスト7のマジックは受ける
    const s = game("c033-ps-c7")
    const rouge = putOnField(s, "p2", C033, 2) // Lv2
    s.players.p1.hand = [T_DESTROY_C7_MAGIC]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === rouge.instanceId), "CB13-033: コスト7マジックはPS装甲を貫通して破壊")
}

console.log("=== 10. CB13-034 ゲイツ［クルーゼ専用機］ ===")
{
    // 1節（召喚時：手元の白ザフト/パイロットを無償召喚）・2節（Lv2アタック/ブロック時 ターン1回回復 Q14167）・3節（Lv3アタック時 相手バースト1つ破棄）
    const s = game("c034-all")
    s.players.p1.tegamoto = [T_WHITE_PILOT_BRAVE]
    s.players.p1.hand = [C034]
    placeBurst(s, "p2", C017)
    act(s, "p1", { type: "summon", handIndex: 0, level: 3 }) // Lv3（コア5）
    const guAiz = s.players.p1.field.spirits.find((sp) => sp.cardId === C034)
    assert(guAiz !== undefined, "CB13-034: 召喚成功")
    if (guAiz) {
        const hasBrave = bravesOf(s.players.p1, guAiz).length > 0 || s.players.p1.field.spirits.some((sp) => sp.cardId === T_WHITE_PILOT_BRAVE)
        assert(s.players.p1.tegamoto.length === 0 && hasBrave, "CB13-034: 召喚時に手元の白パイロットブレイヴを無償召喚")
        act(s, "p1", { type: "nextPhase" })
        act(s, "p1", { type: "attack", instanceId: guAiz.instanceId })
        assert(!guAiz.isRested, "CB13-034: Lv2以上アタック時に回復（CB13-034-e2a）")
        assert(s.players.p2.burst === null, "CB13-034: Lv3アタック時に相手バースト破棄（CB13-034-e3）")
        closeFlash(s)
        act(s, "p2", { type: "takeLife" })
        // 同ターン2回目のアタックでは回復しない（ターン1回）
        act(s, "p1", { type: "attack", instanceId: guAiz.instanceId })
        assert(guAiz.isRested, "CB13-034: ターン1回のため2回目アタックでは回復しない")
    }
}
{
    // 2節ブロック時（CB13-034-e2b）
    const s = game("c034-block")
    const atk = putOnField(s, "p1", VANILLA, 1)
    const guAiz = putOnField(s, "p2", C034, 3) // Lv2
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    closeFlash(s)
    act(s, "p2", { type: "block", instanceId: guAiz.instanceId })
    assert(!guAiz.isRested, "CB13-034: Lv2以上ブロック時に回復（CB13-034-e2b）")
}

console.log("=== 11. CB13-040 AEUイナクト［デモカラー］ ===")
{
    // 1節（相手によって離れるとき3ドロー2破棄 Q14186 バトル破壊も可）・2節（アタック時：最高コスト指定アタック、疲労可・超装甲青は除外 Q14187/Q14188/Q14189）
    const s = game("c040-all")
    const enact = putOnField(s, "p1", C040, 1) // BP2000
    const armorC7 = putOnField(s, "p2", T_ARMOR_BLUE_C7, 1) // コスト7だが【超装甲：青】で指定対象外（Q14189）
    const targetC5 = putOnField(s, "p2", T_BIG_SPIRIT_C5, 1) // コスト5 疲労状態（Q14188）
    targetC5.isRested = true
    const lowC1 = putOnField(s, "p2", VANILLA, 1) // コスト1
    const handBefore = s.players.p1.hand.length
    act(s, "p1", { type: "nextPhase" })
    // Q14187: 対象がいれば通常アタック不可（必ず指定アタック）
    assert(handleAction(s, "p1", { type: "attack", instanceId: enact.instanceId }) !== null, "CB13-040: 対象がいるのに通常アタックは不可（Q14187）")
    // Q14189: 【超装甲：青】持ちは指定不可
    assert(handleAction(s, "p1", { type: "attack", instanceId: enact.instanceId, targetSpiritInstanceId: armorC7.instanceId }) !== null, "CB13-040: 【超装甲：青】コスト7は指定不可（Q14189）")
    // 最高コストでないコスト1は指定不可
    assert(handleAction(s, "p1", { type: "attack", instanceId: enact.instanceId, targetSpiritInstanceId: lowC1.instanceId }) !== null, "CB13-040: 最高コストでないコスト1は指定不可")
    // Q14188/Q14189: 青超装甲コスト7を除いた最高コスト（疲労中コスト5）を指定アタック
    act(s, "p1", { type: "attack", instanceId: enact.instanceId, targetSpiritInstanceId: targetC5.instanceId })
    assert(s.battle?.blockerInstanceId === targetC5.instanceId, "CB13-040: 青超装甲コスト7を除いた最高コスト（疲労中コスト5）を指定アタック（Q14187/Q14188/Q14189）")
    closeFlash(s)
    // バトルで破壊され、3ドロー2破棄で手札+1（Q14186）
    assert(s.players.p1.hand.length === handBefore + 1, `CB13-040: バトル破壊で3ドロー2破棄 (手札 ${handBefore} -> ${s.players.p1.hand.length})`)
}

console.log("=== 12. CB13-041 ガンダムキュリオス［飛行形態］（武力介入 summonedBy 修正） ===")
{
    // 1節（相手アタックステップ フラッシュ【武力介入：コスト4(3)】Q14190）＆ 2節（召喚時コスト3以下破壊＋武力介入召喚なら追加でコスト5以下破壊）
    const s = game("c041-buryoku")
    const p1Atk = putOnField(s, "p1", T_BIG_SPIRIT_C6, 1) // コスト6（残る）
    putOnField(s, "p1", C024, 1) // コスト3（1体目で破壊）
    putOnField(s, "p1", T_BIG_SPIRIT_C5, 1) // コスト5（武力介入の追加効果で破壊）
    s.players.p2.hand = [C041]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: p1Atk.instanceId })
    act(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "CB13-041-e1" } })
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === C041), "CB13-041: 【武力介入】で召喚")
    assert(s.players.p1.field.spirits.length === 1 && s.players.p1.field.spirits[0]?.cardId === T_BIG_SPIRIT_C6, "CB13-041: 武力介入召喚ならコスト3以下＋コスト5以下の両方を破壊")
}
{
    // 2節動かない：通常召喚ではコスト5以下は破壊されずコスト3以下のみ破壊
    const s = game("c041-normal-summon")
    putOnField(s, "p2", C024, 1) // コスト3
    putOnField(s, "p2", T_BIG_SPIRIT_C5, 1) // コスト5
    s.players.p1.hand = [C041]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.cardId === T_BIG_SPIRIT_C5, "CB13-041: 通常召喚ではコスト5以下は破壊されない")
}

console.log("=== 13. CB13-042 サーシェス専用AEUイナクトカスタム（C13A-13・C13A-14） ===")
{
    // 1節（C13A-13：アリー・アル・サーシェスの合体条件を無視して合体できる／別ブレイヴは不可）
    // 2節（C13A-14：自分メインステップに手札のアリー・アル・サーシェスを召喚するとき軽減すべてを満たす／別ブレイヴやアタックステップは不可）
    // 3節（Lv2アタック時：コスト3以下の相手スピリット1体破壊）
    const s = game("c042-all")
    const custom = putOnField(s, "p1", C042, 3) // Lv2 コスト3 青シンボル1
    const aliCard = getCard(T_ALI_BRAVE) // コスト5 軽減青3 合体条件コスト6以上
    const otherCard = getCard(T_OTHER_BRAVE) // コスト5 軽減青3 合体条件コスト6以上
    // C13A-13: 合体条件（コスト6以上）を無視して合体できるのはアリー・アル・サーシェスだけ
    assert(braveCombinableWithHost(s, "p1", custom, T_ALI_BRAVE), "CB13-042(C13A-13): アリー・アル・サーシェスの合体条件を無視できる")
    assert(!braveCombinableWithHost(s, "p1", custom, T_OTHER_BRAVE), "CB13-042(C13A-13): 別名のブレイヴは合体条件を無視できない")
    // C13A-14: 自分メインステップで手札から召喚時、青シンボル1つしかないのに3軽減すべて満たされコスト2になる
    assert(effectiveCost(s, "p1", aliCard, true) === 2, `CB13-042(C13A-14): メインステップで手札のアリーは全軽減でコスト2 (実際=${effectiveCost(s, "p1", aliCard, true)})`)
    assert(effectiveCost(s, "p1", otherCard, true) === 4, `CB13-042(C13A-14): 別名ブレイヴは通常軽減でコスト4 (実際=${effectiveCost(s, "p1", otherCard, true)})`)
    // 実際に手札からコスト2で召喚して合体できる
    s.players.p1.hand = [T_ALI_BRAVE]
    const resBefore = s.players.p1.reserve
    act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: custom.instanceId })
    assert(resBefore - s.players.p1.reserve === 2, `CB13-042(C13A-14): 実召喚コスト2で召喚＋合体 (消費=${resBefore - s.players.p1.reserve})`)
    assert(bravesOf(s.players.p1, custom).some((b) => b.cardId === T_ALI_BRAVE), "CB13-042(C13A-13): アリー・アル・サーシェスと合体完了")
    // アタックステップでは C13A-14 は効かない
    putOnField(s, "p2", C024, 1) // コスト3（3節で破壊）
    putOnField(s, "p2", T_BIG_SPIRIT_C5, 1) // コスト5（残る）
    act(s, "p1", { type: "nextPhase" })
    assert(effectiveCost(s, "p1", aliCard, true) === 3, `CB13-042(C13A-14): アタックステップでは全軽減しない（青2シンボルでコスト3, 実際=${effectiveCost(s, "p1", aliCard, true)}）`)
    // 3節：Lv2アタック時 コスト3以下破壊
    act(s, "p1", { type: "attack", instanceId: custom.instanceId })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.cardId === T_BIG_SPIRIT_C5, "CB13-042: Lv2アタック時にコスト3以下を破壊")
}

console.log("すべてのチェックに合格しました 🎉（part2474）")
