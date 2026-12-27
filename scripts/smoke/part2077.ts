// smoke パート2077（BSC32・BSC33 の部品待ち14枚：BSC32-006/009/010/011/017/020/025/029/040、BSC33-013/035/038/039/040）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { endTurn, toAttackPhase } from "../../server/src/logic/PhaseManager"
import { activatableAbilities } from "../../shared/rules/activation"
import { coreZoneChoiceId } from "../../shared/rules/activation"
import { effectiveBp } from "../../shared/rules/bp"
import { canBlock } from "../../shared/block"

const C006 = "BSC32-006" // 七代目最可愛将 八咫烏孫市
const C009 = "BSC32-009" // 蒼海の神域
const C010 = "BSC32-010" // カリスマ☆オールスターズ
const C011 = "BSC32-011" // ブリンガー
const C017 = "BSC32-017" // J
const C020 = "BSC32-020" // 硯 秀斗
const C025 = "BSC32-025" // 日下 チヒロ
const C029 = "BSC32-029" // キョーカ
const C040 = "BSC32-040" // 俺たちのキセキ
const C313 = "BSC33-013" // ［雷轟姫］ヴァレリー・ヴァース
const C335 = "BSC33-035" // ［学園制服］ケリュネ・ライトニング
const C338 = "BSC33-038" // ［学園制服］リュキア・オース
const C339 = "BSC33-039" // ［龍星姫］リュキア・オース
const C340 = "BSC33-040" // ［学園制服］サンディ・Z・レオノーラ

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const BRAVE_SUMMON = "BS10-061" // 剣鎧竜バスター・ドラゴン（ブレイヴ・コスト3・召喚時BP+2000）
const GW_POSEIDON = "BS47-X09" // 創界神ポセイドン（青1色・創界神・神託）
const GW_TOSHIIE = "BSC32-012" // 炎 利家（赤1色・創界神/ウル）
const GW_KIKI = "BSC32-028" // キキ・ベーレシア（黄1色・創界神/ウル）
const GW_KENZO = "BSC32-014"
const GW_GORDY = "BSC32-015"
const GW_KANETSUGU = "BSC32-016"
const GW_MEI = "BSC32-018"
const GW_SUIREN = "BSC32-021"
const BUSO_SP = "BS47-043" // 聖刻兵サージェント・メシュア（白・武装・スピリット）
const BUSO_ULT = "BS47-X04" // 聖刻神機ジェフティック＝トト（白・武装・アルティメット）
const KOURIN_Y6 = "BSC33-047" // ［学園の熾天使］アラフィエル（黄・コスト6・《煌臨：黄＆コスト4以上》・煌臨時バウンス）
const JUTO_SP = "BS44-058" // 砂海の獣人ドルカスガゼル（青・獣頭）
const BURST_LIFE = "BS47-XX01" // 六楯神龍ヒヨク（ライフ減少後バースト）
const BURST_MAGIC = "BS47-RV001" // 天翔龍神覇（バースト）
const ARTEMIC = "BS44-092" // アルテミックシールド（フラッシュでアタックステップ終了）

// 未実装カードや純粋な境界検証用のテストカード
const T_PRODUCER = "ZTEST2077-PRODUCER"
const T_PRODUCER_2 = "ZTEST2077-PRODUCER2"
const T_KERYNE_GOD = "ZTEST2077-KERYNE-GOD"
const T_GOD_KOURIN = "ZTEST2077-GOD-KOURIN"
const T_BLUE_OPEN = "ZTEST2077-BLUE-OPEN"
const T_KIJIN = "ZTEST2077-KIJIN"
const T_KYOSHU = "ZTEST2077-KYOSHU"
const T_RED_ARMOR = "ZTEST2077-RED-ARMOR"
const T_YELLOW_COST6 = "ZTEST2077-YELLOW-C6"
const T_SP_SUMMON_DRAW = "ZTEST2077-SP-DRAW"
const T_GS_COST6 = "ZTEST2077-GS-C6"
const T_DESTROY_OWN_ALL = "ZTEST2077-DESTROY-OWN-ALL"
const T_DESTROY_OPP_ALL = "ZTEST2077-DESTROY-OPP-ALL"
const T_OPP_SPIRIT_DESTROY = "ZTEST2077-OPP-SP-DESTROY"
const T_OPP_NEXUS_BOUNCE = "ZTEST2077-OPP-NX-BOUNCE"
const T_MAGIC_DESTROY = "ZTEST2077-MAGIC-DESTROY"

CARD_DB.set(T_PRODUCER, {
    ...getCard(GW_KIKI),
    cardId: T_PRODUCER,
    name: "プロデューサーリリ",
    colors: ["yellow"],
    family: ["創界神", "詩姫"],
    effects: [],
} as never)
CARD_DB.set(T_PRODUCER_2, {
    ...getCard(GW_KIKI),
    cardId: T_PRODUCER_2,
    name: "プロデューサーアレックス",
    colors: ["yellow"],
    family: ["創界神", "詩姫"],
    effects: [],
} as never)
CARD_DB.set(T_KERYNE_GOD, {
    ...getCard(VANILLA),
    cardId: T_KERYNE_GOD,
    name: "［神衣装］ケリュネ・ライトニング",
    colors: ["yellow"],
    cost: 6,
    family: ["詩姫", "神衣装"],
    team: ["グランシエスタ"],
    effects: [],
} as never)
CARD_DB.set(T_GOD_KOURIN, {
    ...getCard(KOURIN_Y6),
    cardId: T_GOD_KOURIN,
    name: "テスト神煌臨黄",
    colors: ["yellow"],
    cost: 6,
    effects: [
        {
            id: "ZTEST2077-GK-e1",
            kind: "kourin",
            from: ["hand"],
            kourinKind: { type: "god", coreTo: "anySpirit" },
            levels: null,
            soul: "trash",
            onto: "spirit",
            filter: { color: "yellow", cost: { min: 4 } },
            window: { phase: "attack", turn: "both", timing: "flash" },
        },
    ],
} as never)
CARD_DB.set(T_BLUE_OPEN, {
    ...getCard(ARTEMIC),
    cardId: T_BLUE_OPEN,
    name: "テスト青オープン",
    colors: ["blue"],
    cost: 1,
    reduction: [],
    effects: [
        {
            id: "ZTEST2077-BO-e1",
            kind: "magic",
            timing: "main",
            action: {
                type: "sequence",
                actions: [
                    { type: "revealOpen", count: 3, from: "ownDeck" },
                    { type: "moveCards", from: "revealed", dest: "trash", count: "all" },
                ],
            },
        },
    ],
} as never)
CARD_DB.set(T_KIJIN, {
    ...getCard(VANILLA),
    cardId: T_KIJIN,
    name: "テスト機人",
    colors: ["white"],
    cost: 4,
    family: ["機人"],
    effects: [],
} as never)
CARD_DB.set(T_KYOSHU, {
    ...getCard(VANILLA),
    cardId: T_KYOSHU,
    name: "テスト強襲",
    colors: ["blue"],
    cost: 4,
    family: ["闘神"],
    effects: [
        {
            id: "ZTEST2077-KY-e1",
            kind: "keyword",
            keyword: "kyoshu",
            levels: [1, 2, 3],
            value: 1,
        },
    ],
} as never)
CARD_DB.set(T_RED_ARMOR, {
    ...getCard(VANILLA),
    cardId: T_RED_ARMOR,
    name: "テスト装甲赤",
    colors: ["red"],
    cost: 3,
    effects: [
        {
            id: "ZTEST2077-RA-e1",
            kind: "keyword",
            keyword: "armor",
            levels: [1, 2, 3],
            colors: ["red", "purple", "green", "white", "yellow", "blue"],
        },
    ],
} as never)
CARD_DB.set(T_YELLOW_COST6, {
    ...getCard(VANILLA),
    cardId: T_YELLOW_COST6,
    name: "テスト黄コスト6",
    colors: ["yellow"],
    cost: 6,
    effects: [],
} as never)
CARD_DB.set(T_SP_SUMMON_DRAW, {
    ...getCard(VANILLA),
    cardId: T_SP_SUMMON_DRAW,
    name: "テスト召喚時ドロー",
    colors: ["red"],
    cost: 2,
    effects: [
        {
            id: "ZTEST2077-SD-e1",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1, 2, 3],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
} as never)
CARD_DB.set(T_GS_COST6, {
    ...getCard(VANILLA),
    cardId: T_GS_COST6,
    name: "テストGSコスト6",
    colors: ["yellow"],
    cost: 6,
    family: ["詩姫"],
    team: ["グランシエスタ"],
    effects: [],
} as never)
CARD_DB.set(T_DESTROY_OWN_ALL, {
    ...getCard(ARTEMIC),
    cardId: T_DESTROY_OWN_ALL,
    name: "テスト自陣全破壊",
    colors: ["red"],
    cost: 1,
    reduction: [],
    effects: [
        {
            id: "ZTEST2077-DOA-e1",
            kind: "magic",
            timing: "main",
            action: { type: "destroy", side: "own", all: true, filter: { kinds: ["spirit", "ultimate"] } },
        },
    ],
} as never)
CARD_DB.set(T_DESTROY_OPP_ALL, {
    ...getCard(ARTEMIC),
    cardId: T_DESTROY_OPP_ALL,
    name: "テスト相手全破壊",
    colors: ["red"],
    cost: 1,
    reduction: [],
    effects: [
        {
            id: "ZTEST2077-DPA-e1",
            kind: "magic",
            timing: "main",
            action: { type: "destroy", side: "opponent", all: true, filter: { kinds: ["spirit", "ultimate"] } },
        },
    ],
} as never)
CARD_DB.set(T_OPP_SPIRIT_DESTROY, {
    ...getCard(VANILLA),
    cardId: T_OPP_SPIRIT_DESTROY,
    name: "テスト相手スピリット破壊",
    colors: ["red"],
    cost: 2,
    effects: [
        {
            id: "ZTEST2077-OSD-e1",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1, 2, 3],
            optional: false,
            action: { type: "destroy", side: "opponent", count: 1 },
        },
    ],
} as never)
CARD_DB.set(T_OPP_NEXUS_BOUNCE, {
    ...getCard(GW_KIKI),
    cardId: T_OPP_NEXUS_BOUNCE,
    name: "テスト相手ネクサスバウンス",
    nexusKind: undefined,
    colors: ["white"],
    cost: 2,
    family: [],
    oracle: undefined,
    effects: [
        {
            id: "ZTEST2077-ONB-e1",
            kind: "triggered",
            trigger: "onDeploy",
            levels: [1, 2],
            optional: false,
            action: { type: "return", side: "opponent", to: "hand", count: 1 },
        },
    ],
} as never)
CARD_DB.set(T_MAGIC_DESTROY, {
    ...getCard(ARTEMIC),
    cardId: T_MAGIC_DESTROY,
    name: "テストマジック破壊",
    colors: ["red"],
    cost: 1,
    reduction: [],
    effects: [
        {
            id: "ZTEST2077-MD-e1",
            kind: "magic",
            timing: "main",
            action: { type: "destroy", side: "opponent", count: 1 },
        },
    ],
} as never)

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const c = getCard(cardId)
    if (c.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (c.type === "nexus" && c.nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else if (c.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passTo(s: GameState, pid: PlayerId): void {
    if (s.priorityPlayer !== pid) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `passTo(${pid}) 失敗: ${err}`)
    }
}

console.log("=== 前提: BSC3233-u03 の14枚の機械確認 ===")
{
    assert(getCard(C006).name === "七代目最可愛将 八咫烏孫市" && getCard(C006).cost === 9, "BSC32-006")
    assert(getCard(C009).name === "蒼海の神域" && getCard(C009).cost === 6, "BSC32-009")
    assert(getCard(C010).name === "カリスマ☆オールスターズ" && getCard(C010).cost === 10, "BSC32-010")
    assert(getCard(C011).name === "ブリンガー" && getCard(C011).nexusKind === "grandwalker", "BSC32-011")
    assert(getCard(C017).name === "J" && getCard(C017).nexusKind === "grandwalker", "BSC32-017")
    assert(getCard(C020).name === "硯 秀斗" && getCard(C020).nexusKind === "grandwalker", "BSC32-020")
    assert(getCard(C025).name === "日下 チヒロ" && getCard(C025).nexusKind === "grandwalker", "BSC32-025")
    assert(getCard(C029).name === "キョーカ" && getCard(C029).nexusKind === "grandwalker", "BSC32-029")
    assert(getCard(C040).name === "俺たちのキセキ" && getCard(C040).cost === 10, "BSC32-040")
    assert(getCard(C313).name === "［雷轟姫］ヴァレリー・ヴァース" && getCard(C313).cost === 8, "BSC33-013")
    assert(getCard(C335).name === "［学園制服］ケリュネ・ライトニング" && getCard(C335).cost === 3, "BSC33-035")
    assert(getCard(C338).name === "［学園制服］リュキア・オース" && getCard(C338).cost === 4, "BSC33-038")
    assert(getCard(C339).name === "［龍星姫］リュキア・オース" && getCard(C339).cost === 6, "BSC33-039")
    assert(getCard(C340).name === "［学園制服］サンディ・Z・レオノーラ" && getCard(C340).cost === 5, "BSC33-040")
}

console.log("=== 1. BSC32-006 七代目最可愛将 八咫烏孫市 ===")
{
    // (a) e1: コスト6以上の黄スピリット召喚時に手札から1コスト召喚（対話で見送りと実行の両方）
    const s = game("c006-hand", true)
    s.players.p1.hand = [T_YELLOW_COST6, C006]
    s.players.p1.reserve = 10
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `黄コスト6召喚失敗: ${err}`)
    assert(s.pendingChoice !== null, "006-e1: 手札から1コスト召喚の確認が出る")
    const optYes = s.pendingChoice!.options!.find((o) => o.includes("召喚"))!
    assert(optYes !== undefined, `006-e1: 召喚選択肢: ${JSON.stringify(s.pendingChoice!.options)}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: optYes }) === null, "006-e1: 召喚する")
    if (s.pendingChoice !== null) {
        const payOpt = s.pendingChoice.options?.[0]
        assert(handleAction(s, "p1", { type: "resolveChoice", ...(payOpt !== undefined ? { option: payOpt } : {}), paySources: [] }) === null, "006-e1: 支払い確定")
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C006), "006-e1: 手札から召喚された")
    // コスト6(軽減なし)+孫市1コスト = 7個トラッシュへ
    assert(s.players.p1.trashCores === 7, `006-e1: 6+1=7コスト支払い: ${s.players.p1.trashCores}`)
}
{
    // (b) e1 + e2: 手元から＆《煌臨》時にも1コスト召喚できる（C-1）
    const s = game("c006-tegamoto-kourin", true)
    const base = put(s, "p1", T_YELLOW_COST6, 2)
    s.players.p1.tegamoto = [C006]
    s.players.p1.hand = [KOURIN_Y6]
    s.players.p1.reserve = 5
    toAttackPhase(s)
    // テスト用にメイン終了→アタック開始→フラッシュで煌臨
    const atk = handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    assert(atk === null, `アタック失敗: ${atk}`)
    passTo(s, "p1")
    const kr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(kr === null, `煌臨失敗: ${kr}`)
    assert(s.pendingChoice !== null, "006-e2: 煌臨時に手元の孫市の召喚確認が出る")
    // 見送り経路
    const optNo = s.pendingChoice!.options![1]!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: optNo }) === null, "006-e2: 見送り")
    assert(s.players.p1.tegamoto.includes(C006), "006-e2: 見送りなら手元に残る")

    // 今度は実行経路（手元から召喚）
    const s2 = game("c006-tegamoto-yes")
    const base2 = put(s2, "p1", T_YELLOW_COST6, 2)
    s2.players.p1.tegamoto = [C006]
    s2.players.p1.hand = [KOURIN_Y6]
    s2.players.p1.reserve = 5
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: base2.instanceId }) === null, "アタック2")
    passTo(s2, "p1")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base2.instanceId }) === null, "煌臨2")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === C006), "006-e2: 手元から孫市が召喚された")
    assert(s2.players.p1.tegamoto.length === 0, "006-e2: 手元から消費された")
}
{
    // (c) e3: 【界放：2】1個だけ置いたときは追加ライフ貫通なし（Q12236）、2個置いたときは回復+追加ライフ1点（C-7）
    const s1 = game("c006-kaiho-1core")
    const mago1 = put(s1, "p1", C006, 2) // Lv2 (2コア)
    put(s1, "p1", GW_KIKI, 1) // 創界神に1個だけ
    s1.players.p2.life = 5
    toAttackPhase(s1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: mago1.instanceId }) === null, "アタック")
    assert(!mago1.isRested, "006-e3: 1個でも回復はする")
    assert(mago1.cores === 3, `006-e3: 1個置かれてコア3: ${mago1.cores}`)
    passTo(s1, "p2")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "フラッシュ終了")
    assert(handleAction(s1, "p1", { type: "pass" }) === null, "フラッシュ終了2")
    assert(handleAction(s1, "p2", { type: "takeLife" }) === null, "ライフ受け")
    assert(s1.players.p2.life === 4, `006-e3 Q12236: 1個だけでは追加1点なし（5→4）: ${s1.players.p2.life}`)

    const s2 = game("c006-kaiho-2cores")
    const mago2 = put(s2, "p1", C006, 2) // Lv2
    put(s2, "p1", GW_KIKI, 2) // 創界神に2個
    s2.players.p2.life = 5
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: mago2.instanceId }) === null, "アタック2")
    assert(!mago2.isRested, "006-e3: 2個置いて回復")
    assert(mago2.cores === 4, `006-e3: 2個置かれてコア4: ${mago2.cores}`)
    passTo(s2, "p2")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "フラッシュ終了")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "フラッシュ終了2")
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "ライフ受け")
    assert(s2.players.p2.life === 3, `006-e3 Q12236: 2個置いたので通常1+追加1=2点（5→3）: ${s2.players.p2.life}`)
}
{
    // (d) e4: Lv3【界放：4】相手の効果を受けず、相手はアタックステップを終了できない（C-7）
    const s = game("c006-kaiho4")
    const mago = put(s, "p1", C006, 4) // Lv3 (4コア)
    put(s, "p1", GW_KIKI, 6) // 界放2(2個) + 界放4(4個) = 6個
    s.players.p2.hand = [ARTEMIC, T_MAGIC_DESTROY]
    s.players.p2.reserve = 10
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: mago.instanceId }) === null, "Lv3アタック")
    // 界放2+界放4でコア6個移動→耐性＋相手のアタックステップ終了禁止
    assert(mago.cores === 10, `006-e4: コア6個移動(4+2+4=10): ${mago.cores}`)
    passTo(s, "p2")
    // 相手がアルテミックシールドを使ってもアタックステップが終了しない
    const castArt = handleAction(s, "p2", { type: "castMagic", handIndex: 0 })
    assert(castArt === null, `アルテミックシールド使用: ${castArt}`)
    assert(s.phase === "attack", `006-e4: 相手は効果でアタックステップを終了できない: ${s.phase}`)
}

console.log("=== 2. BSC32-009 蒼海の神域 ===")
{
    // (a) e1: 自分の青の効果でオープン→2コスト配置を選べる／見送ると強制手札（Q28146・C-2）
    const s1 = game("c009-open-deploy", true)
    s1.players.p1.deck = [C009, VANILLA, VANILLA, ...s1.players.p1.deck]
    s1.players.p1.hand = [T_BLUE_OPEN]
    s1.players.p1.reserve = 5
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0 }) === null, "青オープン使用")
    assert(s1.pendingChoice !== null, "009-e1: 2コスト配置するか手札に加えるか確認")
    const deployOpt = s1.pendingChoice!.options!.find((o) => o.includes("配置"))
    assert(deployOpt !== undefined, "009-e1: 配置の選択肢がある")
    assert(handleAction(s1, "p1", { type: "resolveChoice", option: deployOpt! }) === null, "009-e1: 2コスト配置")
    if (s1.pendingChoice !== null) {
        const payOpt = s1.pendingChoice.options?.[0]
        assert(handleAction(s1, "p1", { type: "resolveChoice", ...(payOpt !== undefined ? { option: payOpt } : {}), paySources: [] }) === null, "009-e1: 配置支払い確定")
    }
    assert(s1.players.p1.field.nexuses.some((n) => n.cardId === C009), "009-e1: 配置された")
    assert(s1.players.p1.trashCores === 3, `009-e1: マジック1+固定2=3コスト支払い: ${s1.players.p1.trashCores}`)

    // 見送り（または2コスト払えない）→強制手札（Q28146）
    const s2 = game("c009-open-hand", true)
    s2.players.p1.deck = [C009, VANILLA, VANILLA, ...s2.players.p1.deck]
    s2.players.p1.hand = [T_BLUE_OPEN]
    s2.players.p1.reserve = 2 // マジック1コスト支払うと残り1→配置の2コストは払えない
    const openErr2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0 })
    assert(openErr2 === null, `青オープン使用(コア不足): ${openErr2}`)
    assert(s2.pendingChoice === null, "009-e1 Q28146: 2コスト払えないので自動手札")
    assert(s2.players.p1.hand.includes(C009), "009-e1 Q28146: 手札に加わった")
}
{
    // (b) e2: 自分の青の効果（神託含む）でデッキからトラッシュに置かれたとき→2コスト配置／見送ると強制手札（C-3）
    const s = game("c009-milled-deploy", true)
    s.players.p1.deck = [C009, VANILLA, VANILLA, ...s.players.p1.deck]
    s.players.p1.hand = [GW_POSEIDON]
    s.players.p1.reserve = 6
    const depErr = handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(depErr === null, `ポセイドン配置→神託: ${depErr}`)
    if (s.pendingChoice !== null && s.pendingChoice.options?.includes("置く")) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "置く" }) === null, "ポセイドン神託する")
    }
    assert(s.pendingChoice !== null, "009-e2: 神託で落ちた蒼海の神域の選択が出る")
    const handOpt = s.pendingChoice!.options!.find((o) => o.includes("手札"))
    assert(handOpt !== undefined, `009-e2: 手札の選択肢がある: ${JSON.stringify(s.pendingChoice!.options)}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: handOpt! }) === null, "009-e2: 手札を選ぶ")
    assert(s.players.p1.hand.includes(C009), "009-e2: 手札に加わった")
    assert(!s.players.p1.trashCards.includes(C009), "009-e2: トラッシュから移動した")
}
{
    // (c) e3: 配置時に自分の創界神があればボイドから1コアを自身か青1色創界神へ（無ければ不発）
    const s1 = game("c009-e3-with-gw")
    const gw = put(s1, "p1", GW_POSEIDON, 2)
    s1.players.p1.hand = [C009]
    s1.players.p1.reserve = 10
    assert(handleAction(s1, "p1", { type: "setNexus", handIndex: 0 }) === null, "蒼海の神域配置")
    const nx = s1.players.p1.field.nexuses.find((n) => n.cardId === C009)!
    assert(nx.cores + gw.cores === 3, `009-e3: 自身かポセイドンに+1コア（計3）: ${nx.cores}+${gw.cores}`)

    const s2 = game("c009-e3-no-gw")
    s2.players.p1.hand = [C009]
    s2.players.p1.reserve = 10
    const nx2Err = handleAction(s2, "p1", { type: "setNexus", handIndex: 0 })
    assert(nx2Err === null, `創界神なしで配置: ${nx2Err}`)
    const nx2 = s2.players.p1.field.nexuses.find((n) => n.cardId === C009)!
    assert(nx2.cores === 0, `009-e3: 創界神が無ければコア増加なし: ${nx2.cores}`)
}
{
    // (d) e4 + e5: Lv2でスピリット/ブレイヴ召喚時を封殺、青1色創界神コア5個以上でスピリット煌臨時も封殺（4個では封殺しない・C-4）
    const s = game("c009-e4-e5")
    put(s, "p1", C009, 2) // Lv2 (2コア)
    const gw = put(s, "p1", GW_POSEIDON, 4) // 4個では煌臨時封殺はまだ
    // スピリット召喚時封殺
    s.players.p1.hand = [T_SP_SUMMON_DRAW, BRAVE_SUMMON]
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚時ドロー持ち召喚")
    assert(s.players.p1.hand.length === handBefore - 1, "009-e4: スピリット召喚時ドローが発揮されない")
    // ブレイヴ召喚時封殺
    const sp = s.players.p1.field.spirits[0]!
    const bpBefore = effectiveBp(s, "p1", sp)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ブレイヴ召喚")
    assert(effectiveBp(s, "p1", sp) === bpBefore, "009-e4: ブレイヴ召喚時BP+2000が発揮されない")

    // 煌臨時：創界神コア4個→発揮する
    const oppSp1 = put(s, "p2", VANILLA, 1)
    const yBase1 = put(s, "p1", T_YELLOW_COST6, 2)
    s.players.p1.hand = [KOURIN_Y6]
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: yBase1.instanceId }) === null, "アタック")
    passTo(s, "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: yBase1.instanceId }) === null, "煌臨(コア4)")
    assert(!s.players.p2.field.spirits.includes(oppSp1), "009-e5: コア4個なら煌臨時バウンスが発揮される")

    // 創界神コア5個→煌臨時も封殺（C-4）
    gw.cores = 5
    const oppSp2 = put(s, "p2", VANILLA, 1)
    const yBase2 = put(s, "p1", T_YELLOW_COST6, 2)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [KOURIN_Y6]
    passTo(s, "p1")
    const kr5 = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: yBase2.instanceId })
    assert(kr5 === null, `煌臨(コア5): ${kr5}`)
    assert(s.players.p2.field.spirits.includes(oppSp2), "009-e5: 青1色創界神コア5個以上でスピリット煌臨時が発揮されない")
}

console.log("=== 3. BSC32-010 カリスマ☆オールスターズ ===")
{
    // (a) e1: 自分のアタックステップのみ＆コスト支払い必須（メインステップでは使用不可・F47-35）
    const s = game("c010-restrict")
    s.players.p1.hand = [C010]
    s.players.p1.reserve = 12
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, "010-e1: メインステップ弾き")

    // (b) e2: 自分のアタックステップで色宣言→無色扱い（装甲突破）→両陣営の宣言色のスピリット/アルティメット/ネクサス破壊（ブレイヴ残せない）
    toAttackPhase(s)
    const ownRed = put(s, "p1", VANILLA, 1)
    const oppArmor = put(s, "p2", T_RED_ARMOR, 1)
    const oppWhite = put(s, "p2", T_KIJIN, 1)
    const ownAtk = put(s, "p1", T_KIJIN, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: ownAtk.instanceId }) === null, "アタック")
    passTo(s, "p1")
    s.interactiveTargets = true
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "010-e2: 使用開始")
    assert(s.pendingChoice !== null, "010-e2: 色宣言の選択が出る")
    const redOpt = s.pendingChoice!.options!.find((o) => o.includes("赤"))!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: redOpt }) === null, "010-e2: 赤を宣言")
    assert(!s.players.p1.field.spirits.includes(ownRed), "010-e2: 自分の赤スピリットも破壊")
    assert(!s.players.p2.field.spirits.includes(oppArmor), "010-e2: 無色扱いで【装甲】を突破して破壊")
    assert(s.players.p2.field.spirits.includes(oppWhite), "010-e2: 宣言外の白は残る")
}

console.log("=== 4. BSC32-011 ブリンガー ===")
{
    // (a) e1: 【神技：4】お互いのアタックステップのフラッシュで手札/手元のブレイヴを1コスト召喚・召喚時効果は発揮されない（ターン1）
    const s = game("c011-skill")
    const gw = put(s, "p1", C011, 8)
    const sp = put(s, "p1", VANILLA, 1)
    s.players.p1.tegamoto = [BRAVE_SUMMON]
    s.players.p1.reserve = 5
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック")
    passTo(s, "p1")
    const bpBefore = effectiveBp(s, "p1", sp)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-011-e1" })
    assert(err === null, `011-e1 発動失敗: ${err}`)
    assert(gw.cores === 5, `011-e1: 4コア支払い+ブレイヴ召喚神託1=5: ${gw.cores}`)
    assert(s.players.p1.tegamoto.length === 0, "011-e1: 手元のブレイヴが召喚された")
    assert(s.players.p1.trashCores === 1, `011-e1: 1コスト支払い: ${s.players.p1.trashCores}`)
    assert(effectiveBp(s, "p1", sp) === bpBefore, "011-e1: 召喚時BP+2000は発揮されない")
    // ターンに1回なので2回目は使えない
    s.players.p1.hand = [BRAVE_SUMMON]
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-011-e1" }) !== null, "011-e1: ターン1制限")
}
{
    // (b) e2: 【神域】Lv2 自分のアタックステップ開始時に自身のコアを他の自分の赤1色ウル創界神へ好きなだけ移動（自身は対象外・C-5）
    const s = game("c011-domain", true)
    const gw = put(s, "p1", C011, 5) // Lv2
    const otherRedUru = put(s, "p1", GW_TOSHIIE, 1)
    const kiki = put(s, "p1", GW_KIKI, 1) // 黄1色は対象外
    toAttackPhase(s)
    // optional:true + upTo:true → まず使うか確認→次に移動する個数を選ぶ（候補は炎利家1つだけなので自動で炎利家へ、自身・キキは対象外）
    assert(s.pendingChoice !== null, "011-e2: 選択が出る")
    if (s.pendingChoice!.options?.includes("置く") || s.pendingChoice!.options?.includes("使う")) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "011-e2: 発動する")
    }
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "2" }) === null, `011-e2: 2個移動: ${JSON.stringify(s.pendingChoice?.options)}`)
    assert(gw.cores === 3 && otherRedUru.cores === 3 && kiki.cores === 1, `011-e2: コア移動 5→3, 炎利家1→3, キキ1のまま: ${gw.cores}, ${otherRedUru.cores}, ${kiki.cores}`)

    // 他の赤1色ウル創界神がいない場合（自身のみ＋黄1色キキ）は不発（excludeSelf）
    const sNo = game("c011-domain-no-other")
    const gwNo = put(sNo, "p1", C011, 5)
    const kikiNo = put(sNo, "p1", GW_KIKI, 1)
    toAttackPhase(sNo)
    assert(gwNo.cores === 5 && kikiNo.cores === 1, "011-e2: 自身のみでは移動しない(excludeSelf)")
}

console.log("=== 5. BSC32-017 J ===")
{
    // (a) e1: 【神技：3】自分のアタックステップのフラッシュで武装スピリットをブロック不可に（ターン1）
    const s = game("c017-skill")
    const gw = put(s, "p1", C017, 3)
    const buso = put(s, "p1", BUSO_SP, 1)
    const oppBlk = put(s, "p2", VANILLA, 1)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: buso.instanceId }) === null, "武装アタック")
    passTo(s, "p1")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-017-e1" }) === null, "017-e1 発動")
    assert(gw.cores === 0, "017-e1: 3コア支払い")
    assert(canBlock(s, "p2", oppBlk, "p1", buso) !== null, "017-e1: ブロック不可になった")
}
{
    // (b) e2: 【神域】Lv2 効果で同時破壊された武装スピリット/アルティメットを1コスト1回だけで全て疲労状態で残す（Q23657・自効果破壊でも可・バトル破壊は不可）
    const s = game("c017-domain-group", true)
    put(s, "p1", C017, 5) // Lv2
    const b1 = put(s, "p1", BUSO_SP, 1)
    const b2 = put(s, "p1", BUSO_ULT, 1)
    s.players.p1.reserve = 3
    s.players.p1.hand = [T_DESTROY_OWN_ALL]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "自効果で同時破壊")
    // 残すかどうかの確認→残す（リザーブから1コスト1回だけ）
    assert(s.pendingChoice !== null && s.pendingChoice.revivePickMany?.phase === "confirm", "017-e2: まとめて残す確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "残す" }) === null, "017-e2: 残す")
    // リザーブしか払えるコアが無いので（b1/b2はコア1で維持コア割れ）自動で1コスト支払い
    assert(s.players.p1.field.spirits.includes(b1) && b1.isRested, "017-e2: スピリットが疲労状態で残った")
    assert(s.players.p1.field.ultimates.includes(b2) && b2.isRested, "017-e2: アルティメットも疲労状態で残った")
    assert(s.players.p1.trashCores === 2, `017-e2 Q23657: マジック1+復活1回分1=計2コスト: ${s.players.p1.trashCores}`)

    // バトル破壊には反応しない（when.byEffect）
    const s2 = game("c017-battle-no")
    put(s2, "p1", C017, 5)
    const b3 = put(s2, "p1", BUSO_SP, 1)
    const oppBig = put(s2, "p2", C339, 4) // コア4個（メシュアの3個以下バウンスを避ける）＆高BP
    s2.players.p1.reserve = 5
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: b3.instanceId }) === null, "アタック")
    passTo(s2, "p2")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "pass")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "pass2")
    assert(handleAction(s2, "p2", { type: "block", instanceId: oppBig.instanceId }) === null, "ブロック")
    passTo(s2, "p2")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "pass3")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "pass4")
    assert(!s2.players.p1.field.spirits.includes(b3), "017-e2: バトル破壊では残せない")
}

console.log("=== 6. BSC32-020 硯 秀斗 ===")
{
    // (a) oracle: ターンに1回（配置神託自体はターン1を消費しない・Q23660）
    const s = game("c020-oracle")
    s.players.p1.hand = [C020, T_KYOSHU, T_KYOSHU]
    s.players.p1.reserve = 15
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "硯秀斗配置")
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === C020)!
    const afterDeploy = gw.cores
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "闘神1体目召喚→神託")
    assert(gw.cores === afterDeploy + 1, `020-oracle Q23660: 配置後の1体目で+1: ${gw.cores}`)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "闘神2体目召喚→ターン1制限で乗らない")
    assert(gw.cores === afterDeploy + 1, `020-oracle: 同ターン2体目は乗らない: ${gw.cores}`)
}
{
    // (b) e1 + e2: 【神域】強襲で創界神も疲労できる（C-6）＋【神技：4】疲労時のみ4コア+自身回復で相手デッキ5枚破棄（回復状態では使えない）
    const s = game("c020-kyoshu-and-skill")
    const gw = put(s, "p1", C020, 4) // Lv2 (4コア)・回復状態
    const ky = put(s, "p1", "BS32-051", 1) // ガンダーラ・ハイドラ（【強襲：2】）
    toAttackPhase(s)
    // 回復状態の硯秀斗は【神技：4】を使えない
    assert(
        !activatableAbilities(s, "p1", gw).some((a) => a.effectId === "BSC32-020-e2"),
        "020-e2: 回復状態では回復コストを払えず使えない",
    )
    assert(
        handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-020-e2" }) !== null,
        "020-e2: 回復状態で直接実行しても弾かれる",
    )
    // 強襲アタックで硯秀斗を疲労させる（C-6）
    assert(handleAction(s, "p1", { type: "attack", instanceId: ky.instanceId }) === null, "強襲アタック")
    assert(gw.isRested, "020-e1: 強襲で創界神ネクサス（硯秀斗）を疲労できた")
    assert(!ky.isRested, "020-e1: 強襲でアタッカーが回復した")
    // 疲労したので【神技：4】が使える！
    passTo(s, "p1")
    const deckBefore = s.players.p2.deck.length
    assert(
        activatableAbilities(s, "p1", gw).some((a) => a.effectId === "BSC32-020-e2"),
        "020-e2: 疲労状態なら起動可能",
    )
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-020-e2" }) === null, "020-e2 発動")
    assert(gw.cores === 0 && !gw.isRested, `020-e2: 4コア支払い＆自身回復: cores=${gw.cores}, rested=${gw.isRested}`)
    assert(s.players.p2.deck.length === deckBefore - 5, `020-e2: 相手デッキ5枚破棄: ${deckBefore}→${s.players.p2.deck.length}`)
}
{
    // (c) e2（対話）：5枚までから2枚を選んで破棄
    const s = game("c020-upTo-pick2", true)
    const gw = put(s, "p1", C020, 4)
    gw.isRested = true
    const atk = put(s, "p1", VANILLA, 1)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    passTo(s, "p1")
    const deckBefore = s.players.p2.deck.length
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-020-e2" }) === null, "020-e2(対話) 発動")
    assert(
        s.pendingChoice !== null && s.pendingChoice.kind === "option" && JSON.stringify(s.pendingChoice.options) === JSON.stringify(["1枚", "2枚", "3枚", "4枚", "5枚"]),
        `020-e2(対話): 1〜5枚の選択肢が出る: ${JSON.stringify(s.pendingChoice?.options)}`,
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "2枚" }) === null, "020-e2(対話): 2枚を選ぶ")
    assert(s.players.p2.deck.length === deckBefore - 2, `020-e2(対話): 選んだ2枚だけ破棄: ${deckBefore}→${s.players.p2.deck.length}`)
}
{
    // (d) e2（対話）：相手デッキが3枚のとき選択肢が3枚までになる
    const s = game("c020-upTo-deck3", true)
    const gw = put(s, "p1", C020, 4)
    gw.isRested = true
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.deck = s.players.p2.deck.slice(0, 3)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    passTo(s, "p1")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-020-e2" }) === null, "020-e2(残3枚) 発動")
    assert(
        s.pendingChoice !== null && s.pendingChoice.kind === "option" && JSON.stringify(s.pendingChoice.options) === JSON.stringify(["1枚", "2枚", "3枚"]),
        `020-e2(残3枚): 選択肢が3枚までになる: ${JSON.stringify(s.pendingChoice?.options)}`,
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "3枚" }) === null, "020-e2(残3枚): 3枚を選ぶ")
    assert(s.players.p2.deck.length === 0, `020-e2(残3枚): 3枚すべて破棄: ${s.players.p2.deck.length}`)
}

console.log("=== 7. BSC32-025 日下 チヒロ ===")
{
    // (a) e1: 【神技：1】相手アタックステップ開始時に1コア支払いで相手1体に最初のアタック強要（firstAttack・C-9）
    const s = game("c025-skill", true)
    const gw = put(s, "p1", C025, 2)
    const oppMust = put(s, "p2", VANILLA, 1)
    const oppOther = put(s, "p2", T_KIJIN, 1)
    endTurn(s) // p2ターンへ
    s.phase = "main"
    toAttackPhase(s) // 相手アタックステップ開始→p1の025-e1が発火
    if (s.pendingChoice !== null && s.pendingChoice.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "025-e1: 発動する")
    }
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "025-e1: 対象を選ぶ")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppMust.instanceId }) === null, "025-e1: oppMustを指定")
    assert(gw.cores === 1, `025-e1: 1コア支払い: ${gw.cores}`)
    // oppMust が選ばれたので oppOther は最初のアタックができない
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppOther.instanceId }) !== null, "025-e1: 指定外は最初のアタックができない")
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppMust.instanceId }) === null, "最初のアタック")
    passTo(s, "p1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "pass")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "pass2")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "takeLife")
    // 最初のアタックが終わったので oppOther もアタック可能に（firstAttack 解除）
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppOther.instanceId }) === null, "025-e1: 最初のアタック終了後は制限解除")
}
{
    // (b) e2: 【神域】Lv2 自分のバースト発動後にデッキ上3枚オープン→バースト1枚セット（ターン1セット上限無視 Q23668）＋機人1コスト召喚＋残トラッシュ（C-10）
    const s = game("c025-domain")
    put(s, "p1", C025, 4) // Lv2
    placeBurst(s, "p1", BURST_LIFE)
    s.players.p1.deck = [BURST_MAGIC, T_KIJIN, VANILLA, ...s.players.p1.deck]
    s.players.p1.reserve = 5
    endTurn(s)
    const oppAtk = put(s, "p2", VANILLA, 1)
    toAttackPhase(s)
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    passTo(s, "p1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "pass")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "pass2")
    s.players.p1.burstSetThisTurn = true // 同ターン既にセット済み（Q23668 で効果セットは通る）
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフ減少→バースト発動")
    // ask: true の setBurstFromHand が reveal から選択を求める
    assert(
        s.pendingChoice !== null && s.pendingChoice.kind === "card" && s.pendingChoice.cardZone === "reveal",
        `025-e2: オープンからバースト選択が出る: ${JSON.stringify(s.pendingChoice?.kind)}/${s.pendingChoice?.cardZone}`,
    )
    assert(
        handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! }) === null,
        "025-e2: バーストをセット",
    )
    assert(s.players.p1.burst === BURST_MAGIC, "025-e2 Q23668: オープンしたバーストをセットできた")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === T_KIJIN), "025-e2: オープンした機人を1コスト召喚")
    assert(s.players.p1.trashCards.includes(VANILLA), "025-e2: 残りはトラッシュへ")
}

console.log("=== 8. BSC32-029 キョーカ ===")
{
    // (a) e1: 【神技：1】1ドロー1破棄（ターン1）
    const s = game("c029-skill")
    const gw = put(s, "p1", C029, 2)
    const juto = put(s, "p1", JUTO_SP, 1)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: juto.instanceId }) === null, "アタック")
    passTo(s, "p1")
    const trashBefore = s.players.p1.trashCards.length
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC32-029-e1" }) === null, "029-e1 発動")
    assert(gw.cores === 1, "029-e1: 1コア支払い")
    assert(s.players.p1.trashCards.length === trashBefore + 1, "029-e1: 1ドローして1枚破棄")
}
{
    // (b) e2: 【神域】Lv2 獣頭アタック時、相手のトラッシュのスピリット枚数+1以下のコストの相手スピリット破壊（マジックは数えない・C-12）
    const s = game("c029-domain")
    put(s, "p1", C029, 5) // Lv2
    const juto = put(s, "p1", JUTO_SP, 1)
    // 相手トラッシュ：スピリット2枚＋マジック3枚 → 上限は 1+2=3（マジックは数えない）
    s.players.p2.trashCards = [VANILLA, VANILLA, ARTEMIC, ARTEMIC, ARTEMIC]
    const oppC3 = put(s, "p2", C335, 1) // コスト3（破壊対象）
    const oppC4 = put(s, "p2", T_KIJIN, 1) // コスト4（対象外）
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: juto.instanceId }) === null, "獣頭アタック")
    assert(!s.players.p2.field.spirits.includes(oppC3), "029-e2: コスト3（1+2以下）は破壊される")
    assert(s.players.p2.field.spirits.includes(oppC4), "029-e2: コスト4はマジックを数えないので破壊されない")
}

console.log("=== 9. BSC32-040 俺たちのキセキ ===")
{
    // (a) e1: 自分のアタックステップのみ（F47-35）
    const s = game("c040-test")
    s.players.p1.hand = [C040]
    s.players.p1.reserve = 12
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, "040-e1: メインステップ不可")

    // (b) e2: 同名重複やLv1は数えず、Lv2の別名ウル創界神が10種以上で相手ライフ10点（Q26211・C-13）
    const urus = [C011, GW_TOSHIIE, GW_KENZO, GW_GORDY, GW_KANETSUGU, C017, GW_MEI, C020, GW_SUIREN, C025]
    // 9種Lv2 + 重複1枚Lv2 + 10種目Lv1 → 条件未達（9種扱い）
    for (const id of urus.slice(0, 9)) put(s, "p1", id, 6)
    put(s, "p1", C011, 6) // 同名重複
    const tenth = put(s, "p1", urus[9]!, 0) // Lv1
    const atk = put(s, "p1", VANILLA, 1)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    passTo(s, "p1")
    s.players.p2.life = 10
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "040-e2: 9種で使用")
    assert(s.players.p2.life === 10, `040-e2 Q26211: 同名重複・Lv1は数えず不発（10のまま）: ${s.players.p2.life}`)

    // 10種目をLv2に上げて再使用→相手ライフ10点リザーブへ
    tenth.cores = 6
    s.players.p1.hand = [C040]
    s.players.p1.reserve = 12
    passTo(s, "p1")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "040-e2: 10種Lv2で使用")
    assert(s.players.p2.life === 0, `040-e2: 10種Lv2でライフ10点減少: ${s.players.p2.life}`)
}

console.log("=== 10. BSC33-013 ［雷轟姫］ヴァレリー・ヴァース ===")
{
    // (a) e1: 召喚時バウンス＋コア2個トラッシュ（ソウルコア含む3コア以上なら持ち主が選択・C-11）
    const s = game("c313-bounce", true)
    const oppSp = put(s, "p2", VANILLA, 3)
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSp.instanceId }
    s.players.p2.reserve = 0
    s.players.p2.trashCores = 0
    s.players.p1.hand = [C313]
    s.players.p1.reserve = 10
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "313召喚")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "313-e1: 持ち主p2にソウルコアをトラッシュに含めるか選択が出る")
    const yesSoul = s.pendingChoice!.options![0]!
    assert(handleAction(s, "p2", { type: "resolveChoice", option: yesSoul }) === null, "313-e1: ソウルコアを含める")
    assert(s.players.p2.hand.includes(VANILLA), "313-e1: 手札に戻った")
    assert(s.players.p2.trashCores === 2 && s.players.p2.reserve === 1, `313-e1: 2個トラッシュ+1個リザーブ: trash=${s.players.p2.trashCores}, res=${s.players.p2.reserve}`)
    const scAfter = s.players.p2.soulCore as { zone: string }
    assert(scAfter.zone === "trash", `313-e1: ソウルコアがトラッシュへ: ${scAfter.zone}`)
}
{
    // (b) e2: Lv2-3 アタック時 プロデューサー創界神2コアボイド→次の相手リフレッシュで2個残る（本人が場を離れても有効 Q12260、その次は通常 Q12259・C-14）
    const s = game("c313-refresh-lock")
    const val = put(s, "p1", C313, 3) // Lv2 (3コア)
    const prod = put(s, "p1", T_PRODUCER, 3)
    s.players.p2.trashCores = 5
    s.players.p2.reserve = 0
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: val.instanceId }) === null, "313アタック")
    assert(prod.cores === 1, `313-e2: プロデューサーから2コアボイド: ${prod.cores}`)
    // 本人が場を離れても効果が残る（Q12260）
    s.players.p1.field.spirits = []
    endTurn(s) // p2ターン開始（リフレッシュステップ実行）
    assert(s.players.p2.trashCores === 2, `313-e2 Q12260: 次の相手リフレッシュで2個トラッシュに残る: ${s.players.p2.trashCores}`)
    // 次のp2リフレッシュでは通常どおり全回収（Q12259）
    s.players.p2.trashCores = 4
    endTurn(s) // p1
    endTurn(s) // p2
    assert(s.players.p2.trashCores === 0, `313-e2 Q12259: その次のリフレッシュは通常通り全回収: ${s.players.p2.trashCores}`)
}

console.log("=== 11. BSC33-035 ［学園制服］ケリュネ・ライトニング ===")
{
    // (a) e1: 召喚時自身疲労→次の自分スタートステップまでコスト5以下グランシエスタに相手効果耐性（コスト6は対象外）
    const s = game("c335-immune")
    const gsLow = put(s, "p1", C338, 1) // コスト3 グランシエスタ
    const gsHigh = put(s, "p1", T_GS_COST6, 1) // コスト6 グランシエスタ
    s.players.p1.hand = [C335]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "335召喚")
    const ker = s.players.p1.field.spirits.find((sp) => sp.cardId === C335)!
    assert(ker.isRested, "335-e1: 自身疲労コスト支払い")
    endTurn(s) // p2ターンへ
    s.players.p2.hand = [T_DESTROY_OPP_ALL]
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手全体破壊")
    assert(s.players.p1.field.spirits.includes(gsLow), "335-e1: コスト5以下グランシエスタは耐性で残る")
    assert(!s.players.p1.field.spirits.includes(gsHigh), "335-e1: コスト6グランシエスタは対象外で破壊")
    // 次の自分のスタートステップで切れる
    endTurn(s) // p1スタートステップ
    endTurn(s) // p2ターン
    s.players.p2.hand = [T_DESTROY_OPP_ALL]
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手全体破壊2")
    assert(!s.players.p1.field.spirits.includes(gsLow), "335-e1: 次の自分スタートステップ後は耐性切れ")
}
{
    // (b) e2: 【グランステージ】アタック時自身手札戻し→手札の神衣装ケリュネ・ライトニングを1コスト召喚（アタッカー不在でバトル継続 Q12278）
    const s = game("c335-grandstage")
    const ker = put(s, "p1", C335, 2)
    s.players.p1.hand = [T_KERYNE_GOD]
    s.players.p1.reserve = 5
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: ker.instanceId }) === null, "335アタック")
    assert(s.players.p1.hand.includes(C335), "335-e2: 自身が手札に戻った")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === T_KERYNE_GOD), "335-e2: 神衣装ケリュネを1コスト召喚")
    assert(s.players.p1.trashCores === 1, `335-e2: 1コスト支払い: ${s.players.p1.trashCores}`)
}

console.log("=== 12. BSC33-038 ［学園制服］リュキア・オース ===")
{
    // (a) e1: 召喚時ボイドからコア1個をコア3個以下の創界神へ（4個以上は対象外）
    const s = game("c338-e1")
    const gw3 = put(s, "p1", T_PRODUCER, 3)
    const gw4 = put(s, "p1", T_PRODUCER_2, 4)
    s.players.p1.hand = [C338]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "338召喚")
    assert(gw3.cores === 4 && gw4.cores === 4, `338-e1: 3個以下の創界神のみ+1: gw3=${gw3.cores}, gw4=${gw4.cores}`)
    // (b) e2: 【グランステージ】アタック時自身手札戻し→手札の神衣装リュキア・オース（BSC33-039）を1コスト召喚
    const ryu = s.players.p1.field.spirits.find((sp) => sp.cardId === C338)!
    s.players.p1.hand = [C339]
    s.players.p1.reserve = 5
    s.players.p1.trashCores = 0
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: ryu.instanceId }) === null, "338アタック")
    assert(s.players.p1.hand.includes(C338), "338-e2: 自身が手札に戻った")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C339), "338-e2: 龍星姫リュキア・オースを1コスト召喚")
    assert(s.players.p1.trashCores === 1, `338-e2: 1コスト支払い: ${s.players.p1.trashCores}`)
}

console.log("=== 13. BSC33-039 ［龍星姫］リュキア・オース ===")
{
    // (a) e1: 【祈願歌】召喚時すべてのプロデューサー創界神に+2コア（ゲーム中同名1回 Q12282）
    const s = game("c339-kiganka")
    const p1Gw = put(s, "p1", T_PRODUCER, 1)
    const p2Gw = put(s, "p1", T_PRODUCER_2, 1)
    s.players.p1.hand = [C339, C339]
    s.players.p1.reserve = 20
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "339 1体目召喚")
    assert(p1Gw.cores === 3 && p2Gw.cores === 3, `339-e1: プロデューサーすべてに+2: ${p1Gw.cores}, ${p2Gw.cores}`)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "339 2体目召喚")
    assert(p1Gw.cores === 3 && p2Gw.cores === 3, `339-e1 Q12282: ゲーム中同名1回なので2体目は増えない: ${p1Gw.cores}, ${p2Gw.cores}`)

    // (b) e2: Lv2-3 アタック時 BP-10000＆BP0破壊
    const ryu = s.players.p1.field.spirits[0]!
    ryu.cores = 3 // Lv2
    const oppSp = put(s, "p2", VANILLA, 1) // BP1000
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: ryu.instanceId }) === null, "339アタック")
    assert(!s.players.p2.field.spirits.includes(oppSp), "339-e2: BP-10000でBP0になり破壊された")
}

console.log("=== 14. BSC33-040 ［学園制服］サンディ・Z・レオノーラ ===")
{
    // (a) e1: プロデューサー創界神がある間、相手スピリット/ネクサス効果耐性（マジックは受ける）
    const s = game("c340-immune")
    const sandy = put(s, "p1", C340, 1)
    put(s, "p1", T_PRODUCER, 1)
    endTurn(s)
    s.players.p2.hand = [T_OPP_SPIRIT_DESTROY, T_OPP_NEXUS_BOUNCE, T_MAGIC_DESTROY]
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手スピリット破壊")
    assert(s.players.p1.field.spirits.includes(sandy), "340-e1: 相手スピリット効果を受けない")
    assert(handleAction(s, "p2", { type: "setNexus", handIndex: 0 }) === null, "相手ネクサスバウンス")
    assert(s.players.p1.field.spirits.includes(sandy), "340-e1: 相手ネクサス効果を受けない")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手マジック破壊")
    assert(!s.players.p1.field.spirits.includes(sandy), "340-e1: 相手マジック効果は受ける")
}
{
    // (b) e2: Lv2-3 《神煌臨》するとき2ドロー（コア移動前にLv判定 Q12283・通常《煌臨》では引かない・C-15）
    // Lv1（1コア）に創界神からコアを置いて神煌臨→Lv判定はコア移動前なので引かない（Q12283）
    const s1 = game("c340-lv1-no-draw")
    const sandy1 = put(s1, "p1", C340, 1) // Lv1 (Lv2は3コア)
    put(s1, "p1", T_PRODUCER, 2)
    s1.players.p1.hand = [T_GOD_KOURIN]
    toAttackPhase(s1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: sandy1.instanceId }) === null, "アタック")
    passTo(s1, "p1")
    const handBefore1 = s1.players.p1.hand.length
    assert(handleAction(s1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sandy1.instanceId }) === null, "Lv1神煌臨")
    assert(s1.players.p1.hand.length === handBefore1 - 1, `340-e2 Q12283: Lv1ではドローしない: ${s1.players.p1.hand.length}`)

    // Lv2（3コア）に通常《煌臨》→引かない
    const s2 = game("c340-normal-kourin-no-draw")
    const sandy2 = put(s2, "p1", C340, 3) // Lv2
    s2.players.p1.hand = [KOURIN_Y6]
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sandy2.instanceId }) === null, "アタック")
    passTo(s2, "p1")
    const handBefore2 = s2.players.p1.hand.length
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sandy2.instanceId }) === null, "Lv2通常煌臨")
    assert(s2.players.p1.hand.length === handBefore2 - 1, `340-e2: 通常煌臨ではドローしない: ${s2.players.p1.hand.length}`)

    // Lv2（3コア）に《神煌臨》→2ドロー！
    const s3 = game("c340-god-kourin-draw")
    const sandy3 = put(s3, "p1", C340, 3) // Lv2
    put(s3, "p1", T_PRODUCER, 2)
    s3.players.p1.hand = [T_GOD_KOURIN]
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: sandy3.instanceId }) === null, "アタック")
    passTo(s3, "p1")
    const handBefore3 = s3.players.p1.hand.length
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sandy3.instanceId }) === null, "Lv2神煌臨")
    assert(s3.players.p1.hand.length === handBefore3 - 1 + 2, `340-e2: Lv2神煌臨で2ドロー: ${s3.players.p1.hand.length}`)
}

console.log("✅ part2077 完了")
