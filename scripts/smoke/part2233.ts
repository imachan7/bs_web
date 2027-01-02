// smoke パート2233（CB10・CB12 u01：CB10-003/005/006/007/008/010/012/013/014/015/017/018/020/022/026）
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { instanceSymbolMarks } from "../../shared/rules/symbols"

setCardLookup(getCard)

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

const C003 = "CB10-003" // 仮面ライダーカブト ライダーフォーム ［3］（赤・コスト3・仮面）
const C005 = "CB10-005" // 仮面ライダー龍騎（赤・コスト3・仮面/戦騎）
const C006 = "CB10-006" // 仮面ライダーナックル クルミアームズ（赤・コスト4・仮面）
const C007 = "CB10-007" // 仮面ライダーバロン マンゴーアームズ（赤・コスト4・仮面）
const C008 = "CB10-008" // 仮面ライダー龍騎 ［2］（赤・コスト6・仮面/戦騎）
const C010 = "CB10-010" // 仮面ライダーバロン リンゴアームズ（赤・コスト7・仮面）
const C012 = "CB10-012" // 仮面ライダージオウ オーマフォーム（赤・コスト10・仮面）
const C013 = "CB10-013" // ユルセン（紫・コスト1・魔影・シンボル無し）
const C014 = "CB10-014" // 仮面ライダーザモナス（紫・コスト3・仮面）
const C015 = "CB10-015" // 仮面ライダーナイト（紫・コスト3・仮面/戦騎）
const C017 = "CB10-017" // カプリコーン・ゾディアーツ（紫・コスト3・光導/冥主）
const C018 = "CB10-018" // オルタナティブ（紫・コスト4・仮面/戦騎）
const C020 = "CB10-020" // 仮面ライダーゴースト ニュートン魂（紫・コスト4・仮面/魔影）
const C022 = "CB10-022" // 仮面ライダーゾンジス（紫・コスト4・仮面）
const C026 = "CB10-026" // 仮面ライダースペクター ツタンカーメン魂（紫・コスト5・仮面/魔影）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PURPLE_SP = "BS01-029" // リブ・リーパー（紫・コスト1・無魔）
const YELLOW_SP = "BS02-050" // コリスタル（黄・コスト0・漂精）
const NEXUS = "BS01-101" // 古龍の縄張り（赤・ネクサス）
const BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（赤・ブレイヴ・合体条件コスト3以上）
const VENT_MAGIC = "SD37-012" // アドベントドロー（赤・マジック・「ベント」含む）
const ZIO_SP = "CB06-X05" // 仮面ライダージオウ（6色・コスト6・仮面）
const GHOST_ORE = "SD42-CP01" // 仮面ライダーゴースト オレ魂（赤・コスト3・仮面/魔影）

// テスト用補助カード（未実装の同名参照先・アルティメット・高BP・破壊時効果持ち）
const T_KABUTO_HF = "TEST-CB10U01-KABUTO-HF"
const T_RYUKI_SV = "TEST-CB10U01-RYUKI-SV"
const T_KNIGHT_SV = "TEST-CB10U01-KNIGHT-SV"
const T_BARLCKX = "TEST-CB10U01-BARLCKX"
const T_ULT = "TEST-CB10U01-ULT"
const T_BP9K = "TEST-CB10U01-BP9K"
const T_ONDESTROY = "TEST-CB10U01-ONDESTROY"
const T_YEL_C2 = "TEST-CB10U01-YEL-C2"

registerCard({
    cardId: T_YEL_C2,
    name: "テスト黄軽減確認",
    type: "spirit",
    colors: ["yellow"],
    cost: 2,
    reduction: ["yellow"],
    family: ["漂精"],
    levels: [{ level: 1, cores: 1, bp: 1000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_KABUTO_HF,
    name: "仮面ライダーカブト ハイパーフォーム",
    type: "spirit",
    colors: ["red"],
    cost: 8,
    reduction: ["red"],
    family: ["仮面"],
    levels: [{ level: 1, cores: 1, bp: 8000 }],
    symbol: ["red"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${T_KABUTO_HF}-e1`,
            kind: "kourin",
            from: ["hand"],
            kourinKind: "normal",
            levels: null,
            soul: "trash",
            onto: "spirit",
            filter: { nameContains: "仮面ライダーカブト", cost: { min: 6 } },
            window: { phase: "any", turn: "own", timing: "flash" },
        },
    ],
})

registerCard({
    cardId: T_RYUKI_SV,
    name: "仮面ライダー龍騎サバイブ",
    type: "spirit",
    colors: ["red"],
    cost: 8,
    reduction: ["red"],
    family: ["仮面", "戦騎"],
    levels: [{ level: 1, cores: 1, bp: 8000 }],
    symbol: ["red"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_KNIGHT_SV,
    name: "仮面ライダーナイトサバイブ",
    type: "spirit",
    colors: ["purple"],
    cost: 8,
    reduction: ["purple"],
    family: ["仮面", "戦騎"],
    levels: [{ level: 1, cores: 1, bp: 8000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${T_KNIGHT_SV}-e1`,
            kind: "kourin",
            from: ["hand"],
            kourinKind: "normal",
            levels: null,
            soul: "trash",
            onto: "spirit",
            filter: { cost: { min: 5 } },
            window: { phase: "attack", turn: "both", timing: "flash" },
        },
    ],
})

registerCard({
    cardId: T_BARLCKX,
    name: "仮面ライダーバールクス",
    type: "spirit",
    colors: ["purple"],
    cost: 6,
    reduction: ["purple"],
    family: ["仮面"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_ULT,
    name: "テストアルティメット",
    type: "ultimate",
    colors: ["red"],
    cost: 6,
    reduction: ["red"],
    family: ["新生"],
    levels: [{ level: 3, cores: 1, bp: 10000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_BP9K,
    name: "テスト高BPスピリット",
    type: "spirit",
    colors: ["red"],
    cost: 6,
    reduction: ["red"],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 9000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_ONDESTROY,
    name: "テスト破壊時ドロー",
    type: "spirit",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 500 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${T_ONDESTROY}-e1`,
            kind: "triggered",
            trigger: "onDestroy",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 2 },
        },
    ],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C003).deckName === "仮面ライダーカブト ライダーフォーム ［3］", "CB10-003")
    assert(getCard(C005).name === "仮面ライダー龍騎", "CB10-005")
    assert(getCard(C006).name === "仮面ライダーナックル クルミアームズ", "CB10-006")
    assert(getCard(C007).name === "仮面ライダーバロン マンゴーアームズ", "CB10-007")
    assert(getCard(C008).deckName === "仮面ライダー龍騎 ［2］", "CB10-008")
    assert(getCard(C010).name === "仮面ライダーバロン リンゴアームズ", "CB10-010")
    assert(getCard(C012).name === "仮面ライダージオウ オーマフォーム", "CB10-012")
    assert(getCard(C013).name === "ユルセン" && getCard(C013).symbol.length === 0, "CB10-013")
    assert(getCard(C014).name === "仮面ライダーザモナス", "CB10-014")
    assert(getCard(C015).name === "仮面ライダーナイト", "CB10-015")
    assert(getCard(C017).name === "カプリコーン・ゾディアーツ", "CB10-017")
    assert(getCard(C018).name === "オルタナティブ", "CB10-018")
    assert(getCard(C020).name === "仮面ライダーゴースト ニュートン魂", "CB10-020")
    assert(getCard(C022).name === "仮面ライダーゾンジス", "CB10-022")
    assert(getCard(C026).name === "仮面ライダースペクター ツタンカーメン魂", "CB10-026")
    assert(getCard(VENT_MAGIC).type === "magic" && getCard(VENT_MAGIC).name.includes("ベント"), "VENT_MAGIC")
    assert(getCard(ZIO_SP).name.includes("ジオウ"), "ZIO_SP")
    assert(getCard(GHOST_ORE).name.includes("ゴースト") && getCard(GHOST_ORE).cost <= 6, "GHOST_ORE")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function resolveInteractive(s: GameState, pid: PlayerId, pickMode: (opts: string[]) => string): void {
    for (let guard = 0; guard < 15 && s.pendingChoice; guard++) {
        const ch = s.pendingChoice
        if (ch.kind === "option" && ch.options) {
            const picked = pickMode(ch.options)
            assert(handleAction(s, pid, { type: "resolveChoice", option: picked }) === null, `選択肢: ${picked}`)
        } else if (ch.kind === "target" && ch.candidates.length > 0) {
            assert(handleAction(s, pid, { type: "resolveChoice", instanceId: ch.candidates[0]! }) === null, "対象選択")
        } else if (ch.kind === "card") {
            assert(handleAction(s, pid, { type: "resolveChoice", cardIndex: 0 }) === null, "カード選択")
        } else {
            break
        }
    }
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. CB10-003 仮面ライダーカブト ライダーフォーム ［3］ ===")
{
    // e1: 召喚時5枚オープン→「カブト」1枚を手札、残りをデッキの下へ
    const s = game("cb10-003-e1")
    s.players.p1.deck = [VANILLA, VANILLA, C003, VANILLA, VANILLA, PURPLE_SP]
    s.players.p1.hand = [C003]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "003 召喚")
    assert(s.players.p1.hand.includes(C003), "003-e1 カブトを手札に加えた")
    assert(s.players.p1.deck.length === 5 && s.players.p1.deck[0] === PURPLE_SP, "003-e1 残り4枚をデッキ下へ戻した")

    // e1 合わない場面: 5枚に「カブト」なし→加えない
    const sNo = game("cb10-003-e1-no")
    sNo.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    sNo.players.p1.hand = [C003]
    assert(handleAction(sNo, "p1", { type: "summon", handIndex: 0 }) === null, "003 召喚(該当なし)")
    assert(sNo.players.p1.hand.length === 0, "003-e1 該当なしなら手札に加えない")

    // e2: Lv2 自分のターンに「仮面ライダーカブト ハイパーフォーム」を《煌臨》するときコスト6扱い
    const s2 = game("cb10-003-e2")
    const kabuto = put(s2, "p1", C003, 4) // Lv2(4コア)
    s2.players.p1.hand = [T_KABUTO_HF]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "003-e2 アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: kabuto.instanceId }) === null, "003-e2 アタック宣言")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "003-e2 相手フラッシュパス")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: kabuto.instanceId }) === null, "003-e2 Lv2でコスト6扱いとして煌臨成立")
    assert(kabuto.cardId === T_KABUTO_HF, "003-e2 煌臨で重なった")

    // e2 合わない場面: Lv1(1コア)ではコスト3のままで煌臨不可
    const s2No = game("cb10-003-e2-lv1")
    const kabutoLv1 = put(s2No, "p1", C003, 1)
    s2No.players.p1.hand = [T_KABUTO_HF]
    assert(handleAction(s2No, "p1", { type: "nextPhase" }) === null, "003-e2 Lv1アタックステップへ")
    assert(handleAction(s2No, "p1", { type: "attack", instanceId: kabutoLv1.instanceId }) === null, "003-e2 Lv1アタック宣言")
    assert(handleAction(s2No, "p2", { type: "pass" }) === null, "003-e2 Lv1相手パス")
    assert(handleAction(s2No, "p1", { type: "kourin", handIndex: 0, targetInstanceId: kabutoLv1.instanceId }) !== null, "003-e2 Lv1ではコスト6にならず煌臨不可")
}

console.log("=== 2. CB10-005 仮面ライダー龍騎 ===")
{
    // e1: 召喚時3枚オープン→「仮面」＋「戦騎」スピリット1枚と「ベント」マジック1枚を手札、残りを破棄
    const s = game("cb10-005-e1")
    s.players.p1.deck = [C005, VENT_MAGIC, C006, VANILLA] // C006は仮面のみ（戦騎なし）なので破棄される
    s.players.p1.hand = [C005]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "005 召喚")
    assert(s.players.p1.hand.includes(C005) && s.players.p1.hand.includes(VENT_MAGIC), "005-e1 仮面+戦騎とベントを手札に加えた")
    assert(s.players.p1.trashCards.includes(C006), "005-e1 仮面のみのC006は破棄")

    // e2: Lv2「仮面」と「戦騎」を持つ自分スピリットは相手効果で手札/デッキに戻らない
    const s2 = game("cb10-005-e2")
    const ryuki = put(s2, "p1", C005, 2) // Lv2
    const kamenOnly = put(s2, "p1", C006, 1) // 仮面のみ
    const opp = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "return", to: "hand", all: true })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === ryuki.instanceId), "005-e2 仮面+戦騎はバウンスされない")
    assert(s2.players.p1.field.spirits.every((sp) => sp.instanceId !== kamenOnly.instanceId), "005-e2 仮面のみはバウンスされる")
    resolveAction(s2, "p2", opp, { type: "return", to: "deckBottom", all: true })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === ryuki.instanceId), "005-e2 デッキ下にも戻らない")
}

console.log("=== 3. CB10-006 仮面ライダーナックル クルミアームズ ===")
{
    // e1a/e1b: シンボルと軽減シンボルは黄としても扱う
    const s = game("cb10-006-e1")
    const yel = put(s, "p1", YELLOW_SP, 1)
    s.players.p1.hand = [C006]
    assert(effectiveCost(s, "p1", getCard(C006)) === 3, "006-e1a 黄シンボル1つで軽減される(4→3)")
    const oppNex = putNexus(s, "p2", NEXUS, 0)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "006 召喚")
    // 黄スピリットを外し、C006単体で黄軽減を満たすことを確認
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== yel.instanceId)
    assert(effectiveCost(s, "p1", getCard(T_YEL_C2)) === 1, "006-e1b 場のシンボルが黄としても扱われる")
    // e2: 召喚時 相手のネクサス1つ破壊
    assert(s.players.p2.field.nexuses.every((n) => n.instanceId !== oppNex.instanceId), "006-e2 相手のネクサスを破壊")

    // e3: Lv2「アームズ」を含む自分スピリットは手札/デッキに戻らない
    const s3 = game("cb10-006-e3")
    const kLv2 = put(s3, "p1", C006, 2) // Lv2
    const other = put(s3, "p1", VANILLA, 1)
    const opp = put(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp, { type: "return", to: "hand", all: true })
    assert(s3.players.p1.field.spirits.some((sp) => sp.instanceId === kLv2.instanceId), "006-e3 アームズは手札に戻らない")
    assert(s3.players.p1.field.spirits.every((sp) => sp.instanceId !== other.instanceId), "006-e3 非アームズは戻る")
}

console.log("=== 4. CB10-007 仮面ライダーバロン マンゴーアームズ ===")
{
    // e1a/e1b + e2: 召喚時トラッシュから同名以外の「アームズ」/「バロン」スピリット1枚を手札へ
    const s = game("cb10-007-e12")
    const yel = put(s, "p1", YELLOW_SP, 1)
    s.players.p1.trashCards = [C007, C006, VANILLA] // C007は同名で除外、C006はアームズで一致
    s.players.p1.hand = [C007]
    assert(effectiveCost(s, "p1", getCard(C007)) === 3, "007-e1a 黄シンボルで軽減(4→3)")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "007 召喚")
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== yel.instanceId)
    assert(effectiveCost(s, "p1", getCard(T_YEL_C2)) === 1, "007-e1b 場のシンボルが黄としても扱われる")
    assert(s.players.p1.hand.includes(C006) && !s.players.p1.hand.includes(C007), "007-e2 同名以外のC006のみ回収")

    // e2 合わない場面: トラッシュに同名のみ→戻らない
    const sNo = game("cb10-007-e2-no")
    sNo.players.p1.trashCards = [C007]
    sNo.players.p1.hand = [C007]
    assert(handleAction(sNo, "p1", { type: "summon", handIndex: 0 }) === null, "007 召喚(同名のみ)")
    assert(sNo.players.p1.hand.length === 0, "007-e2 同名は回収されない")

    // e3: Lv2 指定アタック（アルティメットも対象可）
    const s3 = game("cb10-007-e3")
    const bLv2 = put(s3, "p1", C007, 3) // Lv2(3コア)
    const oppUlt = put(s3, "p2", T_ULT, 1)
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "007-e3 アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: bLv2.instanceId, targetSpiritInstanceId: oppUlt.instanceId }) === null, "007-e3 アルティメットへ指定アタック成立")
}

console.log("=== 5. CB10-008 仮面ライダー龍騎 ［2］ ===")
{
    // e1: バースト（相手による自分のスピリット破壊後）→最もBP低い相手破壊(効果発揮させない)→召喚
    const s = game("cb10-008-e1")
    placeBurst(s, "p1", C008)
    const mySp = put(s, "p1", VANILLA, 1)
    const oppLow = put(s, "p2", T_ONDESTROY, 1) // BP500・破壊時2ドロー
    const oppHigh = put(s, "p2", T_BP9K, 1) // BP9000
    const oppHandBefore = s.players.p2.hand.length
    resolveAction(s, "p2", oppHigh, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.every((sp) => sp.instanceId !== mySp.instanceId), "008-e1 自分スピリット破壊")
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== oppLow.instanceId), "008-e1 最もBP低い相手を破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppHigh.instanceId), "008-e1 BP高い相手は残る")
    assert(s.players.p2.hand.length === oppHandBefore, "008-e1 破壊したスピリットの破壊時効果は発揮されない")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C008), "008-e1 バースト発揮後に無償召喚")

    // e2: Lv2アタック時 BP8000以下破壊→破壊できなかったとき相手スピリットがいれば龍騎サバイブと回復状態で入れ替え
    const s2 = game("cb10-008-e2-swap")
    const ryuki2 = put(s2, "p1", C008, 3) // Lv2(3コア)
    put(s2, "p2", T_BP9K, 1) // BP9000（破壊できない）
    s2.players.p1.hand = [T_RYUKI_SV]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "008-e2 アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: ryuki2.instanceId }) === null, "008-e2 アタック宣言")
    assert(ryuki2.cardId === T_RYUKI_SV && !ryuki2.isRested, "008-e2 破壊できず相手あり→龍騎サバイブと回復状態で入れ替え")

    // e2 破壊できたときは入れ替えない
    const s2Hit = game("cb10-008-e2-hit")
    const r2Hit = put(s2Hit, "p1", C008, 3)
    put(s2Hit, "p2", VANILLA, 1) // BP1000（破壊できる）
    s2Hit.players.p1.hand = [T_RYUKI_SV]
    assert(handleAction(s2Hit, "p1", { type: "nextPhase" }) === null, "008-e2 破壊ありアタックステップへ")
    assert(handleAction(s2Hit, "p1", { type: "attack", instanceId: r2Hit.instanceId }) === null, "008-e2 破壊ありアタック")
    assert(r2Hit.cardId === C008, "008-e2 破壊できたので入れ替えない")
}

console.log("=== 6. CB10-010 仮面ライダーバロン リンゴアームズ ===")
{
    // e1 + e2a/e2b + e3b + e4: 「バロン」（コスト4）への煌臨成立・煌臨時破壊＆ドロー・バトル終了時ライフ1＆ターン1回回復
    const s = game("cb10-010-kourin")
    const yel = put(s, "p1", YELLOW_SP, 1)
    s.players.p1.hand = [C010]
    assert(effectiveCost(s, "p1", getCard(C010)) === 6, "010-e2a 黄シンボルで軽減(7→6)")
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== yel.instanceId)
    const baron4 = put(s, "p1", C007, 3) // コスト4・バロン（Q13839で対象）
    const knuckle4 = put(s, "p1", C006, 1) // コスト4・仮面のみ（非対象）
    const oppUlt = put(s, "p2", T_ULT, 1) // BP10000<=15000
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "010 アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: baron4.instanceId }) === null, "010 ベースでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "010 相手フラッシュパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: knuckle4.instanceId }) !== null, "010-e1 コスト4の非バロン仮面には煌臨不可")
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baron4.instanceId }) === null, "010-e1 コスト4バロンに煌臨成立")
    assert(baron4.cardId === C010, "010-e1 煌臨完了")
    assert(effectiveCost(s, "p1", getCard(T_YEL_C2)) === 1, "010-e2b 黄シンボル扱い")
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== oppUlt.instanceId), "010-e3b 煌臨時で相手アルティメット破壊")
    assert(s.players.p1.hand.length === handBefore, "010-e3b 煌臨時で1ドロー(手札-1+1)")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "010 煌臨後相手パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "010 フラッシュ終了")
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "010 1回目ライフ受け")
    assert(s.players.p2.life === lifeBefore - 2, "010-e4 アタック1点＋バトル終了時ライフ1点")
    assert(!baron4.isRested, "010-e4 1回目バトル終了時に回復")
    // 2回目のアタック: ライフ1は発揮し、回復はターン1回なのでしない
    assert(handleAction(s, "p1", { type: "attack", instanceId: baron4.instanceId }) === null, "010 2回目アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "010 2回目相手パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "010 2回目自分パス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "010 2回目ライフ受け")
    assert(s.players.p2.life === lifeBefore - 4, "010-e4 2回目もバトル終了時ライフ1点発揮")
    assert(baron4.isRested, "010-e4 2回目は回復しない（ターンに1回）")

    // e3a: 召喚時も破壊＆ドロー
    const sSum = game("cb10-010-summon")
    const oppSp = put(sSum, "p2", VANILLA, 1)
    sSum.players.p1.hand = [C010]
    assert(handleAction(sSum, "p1", { type: "summon", handIndex: 0 }) === null, "010 通常召喚")
    assert(sSum.players.p2.field.spirits.every((sp) => sp.instanceId !== oppSp.instanceId), "010-e3a 召喚時破壊")
    assert(sSum.players.p1.hand.length === 1, "010-e3a 召喚時1ドロー")
}

console.log("=== 7. CB10-012 仮面ライダージオウ オーマフォーム ===")
{
    // e1: チェンジ→コスト8以上の仮面スピリット無償召喚→ジオウと回復状態で入れ替え
    const s = game("cb10-012-e1")
    const zio = put(s, "p1", ZIO_SP, 3) // ジオウ（入れ替え先）
    zio.isRested = true
    s.players.p1.hand = [C012]
    s.players.p1.trashCards = [T_KABUTO_HF, C003] // T_KABUTO_HFはコスト8仮面（対象）、C003はコスト3（非対象）
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "012 アタックステップへ")
    const attacker = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "012 アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "012 相手パス")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-012-e1" }) === null, "012-e1 チェンジ使用")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === T_KABUTO_HF), "012-e1 トラッシュからコスト8仮面を無償召喚")
    assert(zio.cardId === C012 && !zio.isRested, "012-e1 ジオウと回復状態で入れ替え")

    // e2: Lv2 コスト8以上の仮面すべてに赤シンボル+1（コスト7以下は増えない）
    const s2 = game("cb10-012-e2")
    const ohma = put(s2, "p1", C012, 3) // Lv2(3コア)・コスト10
    const cost8 = put(s2, "p1", T_KABUTO_HF, 1) // コスト8・仮面
    const cost3 = put(s2, "p1", C003, 1) // コスト3・仮面
    assert(instanceSymbolMarks(ohma).length === 2, "012-e2 自身(コスト10仮面)に赤シンボル+1")
    assert(instanceSymbolMarks(cost8).length === 2, "012-e2 コスト8仮面に赤シンボル+1")
    assert(instanceSymbolMarks(cost3).length === 1, "012-e2 コスト3仮面は増えない")
}

console.log("=== 8. CB10-013 ユルセン ===")
{
    // e1a/b/c/d/e: アタック/ブロック/合体不可・相手効果耐性・Lv1コスト0（コア0でも消滅しない）
    const s = game("cb10-013-e1")
    const yurusen = put(s, "p1", C013, 1)
    const opp = put(s, "p2", VANILLA, 1)
    // e1d: 相手の効果を受けない
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === yurusen.instanceId), "013-e1d 相手効果を受けない")
    // e1e: Lv1コスト0→コア0でも消滅しない
    yurusen.cores = 0
    refreshLevelAsOverrides(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === yurusen.instanceId), "013-e1e コア0でも消滅しない")
    // e1c: 合体できない
    s.players.p1.hand = [BRAVE]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: yurusen.instanceId }) !== null, "013-e1c 合体不可")
    // e1a: アタックできない
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "013 アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: yurusen.instanceId }) !== null, "013-e1a アタック不可")
    // e2: 自分のエンドステップに3枚オープン→「仮面」と「魔影」のスピリット1枚手札、残り破棄（ターン1回同名）
    const yurusen2 = put(s, "p1", C013, 1) // 2体目も置く
    s.players.p1.deck = [C020, C014, VANILLA, C026, VANILLA, VANILLA] // C020は仮面+魔影、C014は仮面のみ
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "013 エンドステップへ")
    assert(s.players.p1.hand.includes(C020), "013-e2 仮面+魔影スピリットを手札に加えた")
    assert(s.players.p1.trashCards.includes(C014), "013-e2 仮面のみは破棄")
    assert(!s.players.p1.hand.includes(C026), "013-e2 同名2体目はターン1回で発火しない")
    assert(yurusen2.cardId === C013, "013-e2 2体目存在")

    // e1b: ブロックできない
    const sBlk = game("cb10-013-block")
    const yBlk = put(sBlk, "p2", C013, 1)
    const atk = put(sBlk, "p1", VANILLA, 1)
    assert(handleAction(sBlk, "p1", { type: "nextPhase" }) === null, "013-e1b アタックステップへ")
    assert(handleAction(sBlk, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "013-e1b アタック")
    assert(handleAction(sBlk, "p2", { type: "pass" }) === null, "013-e1b 相手パス")
    assert(handleAction(sBlk, "p1", { type: "pass" }) === null, "013-e1b 自分パス")
    assert(declareBlock(sBlk, "p2", yBlk.instanceId) !== null, "013-e1b ブロック不可")
}

console.log("=== 9. CB10-014 仮面ライダーザモナス ===")
{
    // e1: 召喚時ゾンジス/バールクス1枚ずつ回収→戻した枚数ぶん相手スピリットのコアをリザーブへ（ターン1回同名）
    const s = game("cb10-014-e1")
    s.players.p1.trashCards = [C022, T_BARLCKX, VANILLA]
    const oppSp = put(s, "p2", VANILLA, 3)
    s.players.p1.hand = [C014, C014]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "014 1体目召喚")
    assert(s.players.p1.hand.includes(C022) && s.players.p1.hand.includes(T_BARLCKX), "014-e1 ゾンジスとバールクスを回収")
    assert(oppSp.cores === 1, "014-e1 戻した2枚ぶんコア2個をリザーブへ")
    // 同ターン2体目召喚はターン1回で発火しない
    s.players.p1.trashCards = [C022]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "014 2体目召喚")
    assert(s.players.p1.trashCards.includes(C022) && oppSp.cores === 1, "014-e1 同ターン2回目は不発")

    // e2a/e2b: Lv2 自身とゾンジス/バールクスは相手の効果で破壊されない
    const s2 = game("cb10-014-e2")
    const zamonas = put(s2, "p1", C014, 3) // Lv2
    const zonjis = put(s2, "p1", C022, 1)
    const other = put(s2, "p1", VANILLA, 1)
    const opp = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "destroy", all: true })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === zamonas.instanceId), "014-e2a 自身は破壊されない")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === zonjis.instanceId), "014-e2b ゾンジスは破壊されない")
    assert(s2.players.p1.field.spirits.every((sp) => sp.instanceId !== other.instanceId), "014-e2b 無関係スピリットは破壊される")
}

console.log("=== 10. CB10-015 仮面ライダーナイト ===")
{
    // e1a/e1b + e2: 赤シンボル/軽減扱い・召喚時1ドロー（他に仮面+戦騎がいれば2ドロー）
    const s = game("cb10-015-e12")
    const red = put(s, "p1", VANILLA, 1) // 赤シンボル1
    s.players.p1.hand = [C015]
    assert(effectiveCost(s, "p1", getCard(C015)) === 2, "015-e1a 赤シンボルで軽減(3→2)")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "015 単体召喚")
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== red.instanceId)
    assert(effectiveCost(s, "p1", getCard(C003)) === 2, "015-e1b 赤シンボル扱い")
    assert(s.players.p1.hand.length === 1, "015-e2 他に仮面+戦騎がいないので1ドロー")

    // e2 条件成立: 他に仮面+戦騎がいる→2ドロー
    const s2 = game("cb10-015-e2-yes")
    put(s2, "p1", C005, 1) // 仮面+戦騎
    s2.players.p1.hand = [C015]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "015 仲間あり召喚")
    assert(s2.players.p1.hand.length === 2, "015-e2 他に仮面+戦騎がいるので2ドロー")

    // e3: Lv3 お互いのアタックステップに「仮面ライダーナイトサバイブ」を《煌臨》するときコスト5扱い
    const s3 = game("cb10-015-e3")
    const kLv3 = put(s3, "p1", C015, 4) // Lv3(4コア)
    s3.players.p1.hand = [T_KNIGHT_SV]
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "015-e3 アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: kLv3.instanceId }) === null, "015-e3 アタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "015-e3 相手パス")
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: kLv3.instanceId }) === null, "015-e3 Lv3コスト5扱いで煌臨成立")
    assert(kLv3.cardId === T_KNIGHT_SV, "015-e3 煌臨完了")
}

console.log("=== 11. CB10-017 カプリコーン・ゾディアーツ ===")
{
    // e1: シンボルを神としても扱う / e2: 自分メインステップで「ゾディアーツ」召喚時に紫シンボル+1
    const s = game("cb10-017-e12")
    put(s, "p1", C017, 1)
    // C017はコスト3・軽減[紫, 神]。盤面のC017は紫(+1追加で計2)と神を持つので2軽減でコスト1
    assert(effectiveCost(s, "p1", getCard(C017)) === 1, "017-e1/e2 ゾディアーツ召喚時に紫+1＆神扱いで2軽減(3→1)")
    // 非ゾディアーツ（C018: コスト4・軽減[紫, 紫]）は1軽減のみ(4→3)
    assert(effectiveCost(s, "p1", getCard(C018)) === 3, "017-e2 非ゾディアーツは追加シンボルなし(4→3)")
}

console.log("=== 12. CB10-018 オルタナティブ ===")
{
    // e1a/e1b + e2(アタック時相手コア1) + e3(Lv2ブロックした相手スピリットのコア3)
    const s = game("cb10-018-all")
    const red = put(s, "p1", VANILLA, 1) // 赤シンボル1
    s.players.p1.hand = [C018]
    assert(effectiveCost(s, "p1", getCard(C018)) === 3, "018-e1a 赤シンボルで軽減(4→3)")
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== red.instanceId)
    const alt = put(s, "p1", C018, 3) // Lv2(3コア)
    assert(effectiveCost(s, "p1", getCard(C003)) === 2, "018-e1b 赤シンボル扱い")
    const blocker = put(s, "p2", T_BP9K, 5)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "018 アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: alt.instanceId }) === null, "018 アタック宣言")
    assert(blocker.cores === 4, "018-e2 アタック時に相手コア1個をリザーブへ(5→4)")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "018 相手パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "018 自分パス")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "018 相手がブロック")
    assert(blocker.cores === 1, "018-e3 ブロックした相手スピリットのコア3個をリザーブへ(4→1)")
}

console.log("=== 13. CB10-020 仮面ライダーゴースト ニュートン魂 ===")
{
    // e1a: アタック時入れ替え（ゴースト・コスト6以下）
    const sAtk = game("cb10-020-e1a")
    const newton = put(sAtk, "p1", C020, 1) // Lv1
    sAtk.players.p1.hand = [GHOST_ORE]
    assert(handleAction(sAtk, "p1", { type: "nextPhase" }) === null, "020-e1a アタックステップへ")
    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: newton.instanceId }) === null, "020-e1a アタック宣言")
    assert(newton.cardId === GHOST_ORE, "020-e1a アタック時にゴーストと入れ替え")

    // e1b: ブロック時入れ替え
    const sBlk = game("cb10-020-e1b")
    const nBlk = put(sBlk, "p2", C020, 1)
    sBlk.players.p2.trashCards = [GHOST_ORE]
    const p1Atk = put(sBlk, "p1", VANILLA, 1)
    assert(handleAction(sBlk, "p1", { type: "nextPhase" }) === null, "020-e1b アタックステップへ")
    assert(handleAction(sBlk, "p1", { type: "attack", instanceId: p1Atk.instanceId }) === null, "020-e1b アタック")
    assert(handleAction(sBlk, "p2", { type: "pass" }) === null, "020-e1b 相手パス")
    assert(handleAction(sBlk, "p1", { type: "pass" }) === null, "020-e1b 自分パス")
    assert(declareBlock(sBlk, "p2", nBlk.instanceId) === null, "020-e1b ブロック")
    assert(nBlk.cardId === GHOST_ORE, "020-e1b ブロック時にトラッシュのゴーストと入れ替え")

    // e2: Lv2アタック時（対話でモード0とモード1をそれぞれ確認：Q13858）
    const sM0 = game("cb10-020-e2-m0", true)
    const nM0 = put(sM0, "p1", C020, 3) // Lv2
    sM0.players.p1.trashCards = [C026] // 仮面+魔影
    const oppM0 = put(sM0, "p2", T_BP9K, 3)
    assert(handleAction(sM0, "p1", { type: "nextPhase" }) === null, "020-e2 m0アタックステップへ")
    assert(handleAction(sM0, "p1", { type: "attack", instanceId: nM0.instanceId }) === null, "020-e2 m0アタック")
    resolveInteractive(sM0, "p1", (opts) => {
        const hit = opts.find((o) => o.includes("手札") && !o.includes("破棄"))
        if (hit) return hit
        const skip = opts.find((o) => o.includes("しない") || o.includes("見送"))
        return skip ?? opts[0]!
    })
    assert(sM0.players.p1.hand.includes(C026), "020-e2 モード0で仮面+魔影回収")
    assert(oppM0.cores === 3, "020-e2 モード0ではコア除去しない（Q13858）")

    const sM1 = game("cb10-020-e2-m1", true)
    const nM1 = put(sM1, "p1", C020, 3)
    sM1.players.p1.hand = [PURPLE_SP]
    const oppM1 = put(sM1, "p2", T_BP9K, 3)
    assert(handleAction(sM1, "p1", { type: "nextPhase" }) === null, "020-e2 m1アタックステップへ")
    assert(handleAction(sM1, "p1", { type: "attack", instanceId: nM1.instanceId }) === null, "020-e2 m1アタック")
    resolveInteractive(sM1, "p1", (opts) => {
        const hit = opts.find((o) => o.includes("破棄"))
        if (hit) return hit
        const skip = opts.find((o) => o.includes("しない") || o.includes("見送"))
        return skip ?? opts[0]!
    })
    assert(sM1.players.p1.trashCards.includes(PURPLE_SP), "020-e2 モード1で紫カード破棄")
    assert(oppM1.cores === 1, "020-e2 モード1で相手スピリットのコア2個をリザーブへ(3→1)")
}

console.log("=== 14. CB10-022 仮面ライダーゾンジス ===")
{
    // e1: 召喚時 紫の仮面1枚破棄で2ドロー（ターン1回同名）
    const s = game("cb10-022-e1")
    s.players.p1.hand = [C022, C014, C022, C014]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "022 1体目召喚")
    assert(s.players.p1.trashCards.includes(C014), "022-e1 紫の仮面を破棄")
    assert(s.players.p1.hand.length === 4, "022-e1 2ドロー(4-1召喚-1破棄+2=4)")
    // 同ターン2体目は不発
    const handBefore2 = s.players.p1.hand.length
    const idx2 = s.players.p1.hand.indexOf(C022)
    assert(handleAction(s, "p1", { type: "summon", handIndex: idx2 }) === null, "022 2体目召喚")
    assert(s.players.p1.hand.length === handBefore2 - 1, "022-e1 同ターン2回目は不発")

    // e1 合わない場面: 手札に赤の仮面と紫の非仮面のみ→破棄もドローもしない
    const sNo = game("cb10-022-e1-no")
    sNo.players.p1.hand = [C022, C003, PURPLE_SP]
    assert(handleAction(sNo, "p1", { type: "summon", handIndex: 0 }) === null, "022 条件不一致召喚")
    assert(sNo.players.p1.trashCards.length === 0 && sNo.players.p1.hand.length === 2, "022-e1 紫の仮面がなければ破棄もドローもしない")

    // e2a/e2b: Lv2 自身とザモナス/バールクスは相手の効果で疲労しない
    const s2 = game("cb10-022-e2")
    const zon = put(s2, "p1", C022, 3) // Lv2
    const zam = put(s2, "p1", C014, 1)
    const other = put(s2, "p1", VANILLA, 1)
    const opp = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "exhaust", all: true })
    assert(!zon.isRested, "022-e2a 自身は疲労しない")
    assert(!zam.isRested, "022-e2b ザモナスは疲労しない")
    assert(other.isRested, "022-e2b 無関係スピリットは疲労する")
}

console.log("=== 15. CB10-026 仮面ライダースペクター ツタンカーメン魂 ===")
{
    // e1: チェンジ→自分1体破壊で相手が相手1体破壊→仮面コスト6以下と回復状態で入れ替え
    const s = game("cb10-026-e1")
    const sacrifice = put(s, "p1", T_BP9K, 1) // コスト6なので自動選択でこちらが破壊される
    const swapTarget = put(s, "p1", C014, 2) // 仮面・コスト3
    swapTarget.isRested = true
    const oppSp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C026]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "026 アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sacrifice.instanceId }) === null, "026 アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "026 相手パス")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-026-e1" }) === null, "026-e1 チェンジ使用")
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== oppSp.instanceId), "026-e1 相手スピリット破壊")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C026 && !sp.isRested), "026-e1 仮面コスト6以下と回復状態で入れ替え")

    // e1 合わない場面（Q13869）: 相手スピリット不在なら自分スピリットも破壊されずトラッシュへ
    const sNo = game("cb10-026-e1-noopp")
    const myOnly = put(sNo, "p1", C014, 1)
    sNo.players.p1.hand = [C026]
    assert(handleAction(sNo, "p1", { type: "nextPhase" }) === null, "026 相手なしアタックステップへ")
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: myOnly.instanceId }) === null, "026 相手なしアタック")
    assert(handleAction(sNo, "p2", { type: "pass" }) === null, "026 相手なし相手パス")
    assert(handleAction(sNo, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-026-e1" }) === null, "026-e1 相手なしチェンジ")
    assert(sNo.players.p1.field.spirits.some((sp) => sp.instanceId === myOnly.instanceId), "026-e1 Q13869 相手不在なら自分も破壊されない")
    assert(sNo.players.p1.trashCards.includes(C026), "026-e1 Q13869 トラッシュへ置かれる")

    // e2: Lv2アタック時 コア2個以下の相手スピリットからブロックされない（コア3個ならブロック可）
    const s2 = game("cb10-026-e2")
    const spec = put(s2, "p1", C026, 3) // Lv2
    const opp2 = put(s2, "p2", VANILLA, 2)
    const opp3 = put(s2, "p2", T_BP9K, 3)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "026-e2 アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: spec.instanceId }) === null, "026-e2 アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "026-e2 相手パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "026-e2 自分パス")
    assert(declareBlock(s2, "p2", opp2.instanceId) !== null, "026-e2 コア2個以下はブロック不可")
    assert(declareBlock(s2, "p2", opp3.instanceId) === null, "026-e2 コア3個はブロック可")
}

console.log("すべてのチェックに合格しました 🎉（part2233）")
