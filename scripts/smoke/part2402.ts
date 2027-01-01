// smoke パート2402（BS5253 u08＋u14 の1枚：BS52-030・066・068・070・072・073・075・X09）
// 部品 F5253-8（お互いの創界神ネクサスすべてのシンボル0）・F5253-23（発生源で絞ったデッキ破棄の保護）・
// F5253-24（【転神】だけ貫通する創界神破壊とドローとの同時指定。Q29696・Q25706）。期待値は効果文から書いた。
import {
    assert,
    createGame,
    fireSummonTrigger,
    getCard,
    handleAction,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { resolveFunsai } from "../../server/src/logic/keywords/funsai"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { cardHasFamily } from "../../shared/rules/keywordState"

const METAL = "BS52-030" // メタルラージ（白スピリット・コスト3）
const RED_FIELD = "BS52-066" // レッドフィールド（赤マジック・コスト4）
const VIOLET_FIELD = "BS52-068" // ヴァイオレットフィールド（紫マジック・コスト4）
const VIRIDIAN_FIELD = "BS52-070" // ビリジアンフィールド（緑マジック・コスト3）
const WHITE_FIELD = "BS52-072" // ホワイトフィールド（白マジック・コスト4）
const YELLOW_FIELD = "BS52-073" // イエローフィールド（黄マジック・コスト3）
const BLUE_FIELD = "BS52-075" // ブルーフィールド（青マジック・コスト3）
const GOD_BREAK = "BS52-X09" // ゴッドブレイク（6色マジック・コスト3・フラッシュ）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・起幻でない）
const GW_RED = "BS44-X07" // 創界神アポローン（赤の創界神・起幻でない）
const GW_BLUE = "BS45-X09" // 創界神セト（青の創界神・起幻でない）
const GW_AMATERASU = "BS51-X08" // 創界神アマテラス（アマハラの創界神）
const AMAHARA_GRANT = "BS52-004" // アマハラのネクサス由来の個体に系統「起幻」を与える
const NORMAL_NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス・シンボル1）
const PURPLE_SPIRIT = "BSC22-027" // ウィル・オーブ（紫スピリット）
const WHITE_NEXUS = "BS03-108" // 鋼に覆われた高空（白ネクサス）
const WHITE_KIGEN_6 = "BS52-035" // 氷女王ヴェルン・フロスト（白・起幻・コスト6）
const ULTIMATE = "BS30-043" // 骸骨剣聖エグゾスカル（紫アルティメット・起幻でない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(METAL).name === "メタルラージ" && getCard(METAL).type === "spirit", "METAL")
    assert(getCard(RED_FIELD).name === "レッドフィールド" && getCard(RED_FIELD).type === "magic", "RED_FIELD")
    assert(getCard(VIOLET_FIELD).name === "ヴァイオレットフィールド", "VIOLET_FIELD")
    assert(getCard(VIRIDIAN_FIELD).name === "ビリジアンフィールド", "VIRIDIAN_FIELD")
    assert(getCard(WHITE_FIELD).name === "ホワイトフィールド", "WHITE_FIELD")
    assert(getCard(YELLOW_FIELD).name === "イエローフィールド", "YELLOW_FIELD")
    assert(getCard(BLUE_FIELD).name === "ブルーフィールド" && getCard(BLUE_FIELD).family.includes("起幻"), "BLUE_FIELDは印刷で起幻")
    assert(getCard(GOD_BREAK).name === "ゴッドブレイク" && getCard(GOD_BREAK).flash === true, "GOD_BREAK")
    assert(getCard(GW_RED).nexusKind === "grandwalker" && !getCard(GW_RED).family.includes("起幻"), "GW_REDは起幻でない創界神")
    assert(getCard(GW_BLUE).nexusKind === "grandwalker" && !getCard(GW_BLUE).family.includes("起幻"), "GW_BLUEは起幻でない創界神")
    assert(getCard(GW_AMATERASU).family.includes("アマハラ"), "GW_AMATERASUはアマハラ")
    assert(getCard(PURPLE_SPIRIT).type === "spirit" && getCard(PURPLE_SPIRIT).colors[0] === "purple", "PURPLE_SPIRIT")
    assert(getCard(WHITE_NEXUS).type === "nexus" && getCard(WHITE_NEXUS).colors[0] === "white", "WHITE_NEXUS")
    assert(getCard(WHITE_KIGEN_6).cost === 6 && getCard(WHITE_KIGEN_6).family.includes("起幻"), "WHITE_KIGEN_6はコスト6")
    assert(getCard(ULTIMATE).type === "ultimate" && !getCard(ULTIMATE).family.includes("起幻"), "ULTIMATEは起幻でない")
    for (const id of [RED_FIELD, VIOLET_FIELD, VIRIDIAN_FIELD, WHITE_FIELD, YELLOW_FIELD]) {
        assert(cardHasFamily(createGame("fam", { p1: "a", p2: "b" }, { p1: "red", p2: "blue" }), "p1", getCard(id), "起幻"), `${id}は系統「起幻」を持つ`)
    }
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

console.log("=== 1. BS52-030 召喚時コア+1／Lv2でお互いの創界神シンボル0（通常ネクサスは変わらない） ===")
{
    const s = game("030")
    const ownGw = putOnField(s, "p1", GW_RED, 3)
    const oppGw = putOnField(s, "p2", GW_BLUE, 3)
    const nexus = putOnField(s, "p2", NORMAL_NEXUS, 1)
    const metal = putOnField(s, "p1", METAL, 1)
    assert(instanceSymbolCount(ownGw) > 0 && instanceSymbolCount(oppGw) > 0, "Lv1では創界神のシンボルは通常どおり")
    fireSummonTrigger(s, "p1", metal)
    assert(metal.cores === 2, "召喚時にボイドからコア1個が置かれた")
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(ownGw) === 0, "Lv2：自分の創界神ネクサスのシンボルも0")
    assert(instanceSymbolCount(oppGw) === 0, "Lv2：相手の創界神ネクサスのシンボルも0")
    assert(instanceSymbolCount(nexus) === 1, "通常ネクサスのシンボルは変わらない")
}

console.log("=== 2. BS52-066 メイン2ドロー→フィールド配置／両陣営の創界神シンボル0、離れたら戻る ===")
{
    const s = game("066")
    const ownGw = putOnField(s, "p1", GW_RED, 3)
    const oppGw = putOnField(s, "p2", GW_BLUE, 3)
    s.players.p1.hand = [RED_FIELD]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand.length === 2, "2枚ドローした")
    assert(s.players.p1.field.magics.some((m) => m.cardId === RED_FIELD), "フィールドに置かれた")
    assert(instanceSymbolCount(ownGw) === 0 && instanceSymbolCount(oppGw) === 0, "お互いの創界神ネクサスすべてのシンボルが0")
    s.players.p1.field.magics = s.players.p1.field.magics.filter((m) => m.cardId !== RED_FIELD)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(ownGw) > 0 && instanceSymbolCount(oppGw) > 0, "フィールドを離れたらシンボルが戻る")
}

console.log("=== 3. BS52-068 紫スピリット破棄で3ドロー／破棄できる紫スピリットが無ければ使えない ===")
{
    const s = game("068")
    const gw068 = putOnField(s, "p2", GW_RED, 3)
    s.players.p1.hand = [VIOLET_FIELD, PURPLE_SPIRIT]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.trashCards.includes(PURPLE_SPIRIT), "手札の紫スピリットを破棄した")
    assert(s.players.p1.hand.length === 3, "3枚ドローした")
    assert(s.players.p1.field.magics.some((m) => m.cardId === VIOLET_FIELD), "フィールドに置かれた")
    assert(instanceSymbolCount(gw068) === 0, "相手の創界神ネクサスのシンボルが0")

    const s2 = game("068-none")
    s2.players.p1.hand = [VIOLET_FIELD, VANILLA]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s2.players.p1.hand.includes(VIOLET_FIELD), "紫スピリットが無ければメイン効果を発揮できない")
    assert(!s2.players.p1.field.magics.some((m) => m.cardId === VIOLET_FIELD), "フィールドに置かれない")
}

console.log("=== 4. BS52-070 ボイドからトラッシュにコア1個→フィールド配置 ===")
{
    const s = game("070")
    const gw070 = putOnField(s, "p1", GW_RED, 3)
    const trashBefore = s.players.p1.trashCores
    s.players.p1.hand = [VIRIDIAN_FIELD]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.trashCores === trashBefore + 4, "使用コスト3個＋効果でトラッシュにコア1個が置かれた")
    assert(s.players.p1.field.magics.some((m) => m.cardId === VIRIDIAN_FIELD), "フィールドに置かれた")
    assert(instanceSymbolCount(gw070) === 0, "自分の創界神ネクサスのシンボルが0")
}

console.log("=== 5. BS52-072 オープン3枚から白ネクサスを配置／コスト6の白起幻スピリットは召喚できない ===")
{
    const s = game("072")
    const gw072 = putOnField(s, "p2", GW_BLUE, 3)
    s.players.p1.deck = [WHITE_NEXUS, VANILLA, VANILLA, ...s.players.p1.deck]
    s.players.p1.hand = [WHITE_FIELD]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === WHITE_NEXUS), "白のネクサスカードを配置した")
    assert(s.players.p1.field.magics.some((m) => m.cardId === WHITE_FIELD), "フィールドに置かれた")
    assert(s.players.p1.deck.length === 42, "残り2枚はデッキの上か下に戻った")
    assert(instanceSymbolCount(gw072) === 0, "相手の創界神ネクサスのシンボルが0")

    const s2 = game("072-cost6")
    s2.players.p1.deck = [WHITE_KIGEN_6, VANILLA, VANILLA, ...s2.players.p1.deck]
    s2.players.p1.hand = [WHITE_FIELD]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === WHITE_KIGEN_6), "コスト6の白起幻スピリットは召喚できない")
    assert(s2.players.p1.deck.includes(WHITE_KIGEN_6), "召喚されなかったカードはデッキに戻った")
}

console.log("=== 6. BS52-073 オープン2枚から1枚手札・残り破棄→フィールド配置 ===")
{
    const s = game("073")
    const gw073 = putOnField(s, "p1", GW_BLUE, 3)
    s.players.p1.hand = [YELLOW_FIELD]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand.length === 1, "1枚を手札に加えた")
    assert(s.players.p1.trashCards.length === 1, "残った1枚を破棄した")
    assert(s.players.p1.field.magics.some((m) => m.cardId === YELLOW_FIELD), "フィールドに置かれた")
    assert(instanceSymbolCount(gw073) === 0, "自分の創界神ネクサスのシンボルが0")
}

console.log("=== 7. BS52-075 2ドロー後1枚破棄→フィールド配置／両陣営の創界神シンボル0 ===")
{
    const s = game("075")
    const ownGw = putOnField(s, "p1", GW_RED, 3)
    const oppGw = putOnField(s, "p2", GW_BLUE, 3)
    s.players.p1.hand = [BLUE_FIELD]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand.length === 1, "2枚引いて1枚破棄した")
    assert(s.players.p1.trashCards.length === 1, "破棄した1枚がトラッシュにある")
    assert(s.players.p1.field.magics.some((m) => m.cardId === BLUE_FIELD), "フィールドに置かれた")
    assert(instanceSymbolCount(ownGw) === 0 && instanceSymbolCount(oppGw) === 0, "お互いの創界神ネクサスすべてのシンボルが0に固定される")
}

console.log("=== 8. BS52-X09 フィールド中：起幻でないスピリット/アルティメットの効果でお互いのデッキは破棄されない ===")
{
    const s = game("x09-mill")
    putOnField(s, "p1", GOD_BREAK, 0)
    const spirit = putOnField(s, "p1", VANILLA, 1)
    const oppDeckBefore = s.players.p2.deck.length
    const ownDeckBefore = s.players.p1.deck.length
    resolveAction(s, "p1", spirit, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, ["red"], "spirit")
    assert(s.players.p2.deck.length === oppDeckBefore, "起幻でないスピリットの効果で相手のデッキは破棄されない")
    resolveAction(s, "p1", spirit, { type: "discard", from: "deck", side: "own", count: 2 }, undefined, ["red"], "spirit")
    assert(s.players.p1.deck.length === ownDeckBefore, "自分のデッキも破棄されない")

    const ultimate = putOnField(s, "p2", ULTIMATE, 1)
    resolveAction(s, "p2", ultimate, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, ["purple"], "ultimate")
    assert(s.players.p1.deck.length === ownDeckBefore, "起幻でないアルティメットの効果でも破棄されない")

    // マジックの効果では破棄される
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, ["red"], "magic")
    assert(s.players.p2.deck.length === oppDeckBefore - 2, "マジックの効果では破棄される")

    // 系統「起幻」を持つスピリットの効果では破棄される
    const kigen = putOnField(s, "p1", METAL, 1)
    const before2 = s.players.p2.deck.length
    resolveAction(s, "p1", kigen, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, ["white"], "spirit")
    assert(s.players.p2.deck.length === before2 - 2, "起幻スピリットの効果では破棄される")
}

console.log("=== 9. BS52-X09 フラッシュ：1ドロー＋起幻でない相手創界神を【転神】中でも破壊→フィールド配置 ===")
{
    const s = game("x09-flash")
    const oppGw = putOnField(s, "p2", GW_RED, 3)
    oppGw.tenshin = { bp: 10000, until: "turn" }
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [GOD_BREAK]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.hand.length === 1, "1枚ドローした")
    assert(!s.players.p2.field.grandwalkers.some((g) => g.instanceId === oppGw.instanceId), "【転神】中でも破壊できた")
    assert(s.players.p1.field.magics.some((m) => m.cardId === GOD_BREAK), "その後フィールドに置かれた")
}

console.log("=== 10. BS52-X09 起幻の創界神は対象にできず、効果を受けない創界神は破壊できない（Q25706） ===")
{
    const s = game("x09-kigen-gw")
    putOnField(s, "p2", AMAHARA_GRANT, 1)
    const kigenGw = putOnField(s, "p2", GW_AMATERASU, 3)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [GOD_BREAK]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.hand.length === 1, "ドローはする")
    assert(s.players.p2.field.grandwalkers.some((g) => g.instanceId === kigenGw.instanceId), "起幻の創界神は破壊されない")

    const s2 = game("x09-immune-gw")
    const immuneGw = putOnField(s2, "p2", GW_RED, 3)
    resolveAction(s2, "p2", immuneGw, { type: "timedEffect", duration: "turn", target: "self", content: [{ type: "immune", against: ["magic"] }] })
    refreshLevelAsOverrides(s2)
    s2.players.p1.hand = [GOD_BREAK]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p2.field.grandwalkers.some((g) => g.instanceId === immuneGw.instanceId), "効果を受けない創界神は破壊できない")
}

console.log("=== 11. BS52-X09 同時指定：候補2つのときドロー前に指定する（Q29696） ===")
{
    const s = game("x09-simultaneous", true)
    const gw1 = putOnField(s, "p2", GW_RED, 3)
    const gw2 = putOnField(s, "p2", GW_BLUE, 3)
    s.players.p1.hand = [GOD_BREAK]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.pendingChoice?.kind === "target", "破壊する創界神の指定待ちになる")
    assert(s.players.p1.hand.length === 0, "指定の時点ではまだドローしていない")
    assert(s.pendingChoice?.candidates.includes(gw1.instanceId) === true && s.pendingChoice?.candidates.includes(gw2.instanceId) === true, "候補は起幻でない相手の創界神2つ")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: gw2.instanceId })
    assert(s.players.p1.hand.length === 1, "指定後に1枚ドローした")
    assert(!s.players.p2.field.grandwalkers.some((g) => g.instanceId === gw2.instanceId), "指定した創界神が破壊された")
    assert(s.players.p2.field.grandwalkers.some((g) => g.instanceId === gw1.instanceId), "指定しなかった創界神は残る")
    assert(s.players.p1.field.magics.some((m) => m.cardId === GOD_BREAK), "その後フィールドに置かれた")
}

console.log("=== 12. BS52-X09 フィールド中：止まっている破棄では割り込み（BS43-RV003）を聞かない／マジックでは聞く ===")
{
    const MILL_INTERRUPT = "BS43-RV003" // 天槍の勇者アーク（手札から破棄/無償召喚でお互いのデッキ破棄を防ぐ）
    assert(getCard(MILL_INTERRUPT).effects.some((e) => e.kind === "spiritBeforeOpponentMill"), "MILL_INTERRUPTは割り込み持ち")

    // 起幻でないスピリットの破棄はすでに止まっているので、対話ありでも聞かない
    const s = game("x09-interrupt-spirit", true)
    putOnField(s, "p1", GOD_BREAK, 0)
    const spirit = putOnField(s, "p1", VANILLA, 1)
    s.players.p2.hand = [MILL_INTERRUPT]
    const deckBefore = s.players.p2.deck.length
    resolveAction(s, "p1", spirit, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, ["red"], "spirit")
    assert(s.pendingChoice === null, "止まっている破棄では割り込みを聞かない")
    assert(s.players.p2.hand.includes(MILL_INTERRUPT), "手札の割り込みカードは残る")
    assert(s.players.p2.deck.length === deckBefore, "デッキは破棄されない")

    // 非対話（CPU）でも手札を捨てない
    const cpu = game("x09-interrupt-cpu")
    putOnField(cpu, "p1", GOD_BREAK, 0)
    const cpuSpirit = putOnField(cpu, "p1", VANILLA, 1)
    cpu.players.p2.hand = [MILL_INTERRUPT]
    resolveAction(cpu, "p1", cpuSpirit, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, ["red"], "spirit")
    assert(cpu.pendingChoice === null, "非対話でも選択待ちにならない")
    assert(cpu.players.p2.hand.includes(MILL_INTERRUPT), "CPUは手札を捨てない")
    assert(!cpu.players.p2.trashCards.includes(MILL_INTERRUPT), "割り込みカードはトラッシュに行かない")

    // マジックの破棄は止まっていないので今までどおり聞く
    const m = game("x09-interrupt-magic", true)
    putOnField(m, "p1", GOD_BREAK, 0)
    m.players.p2.hand = [MILL_INTERRUPT]
    resolveAction(m, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, ["red"], "magic")
    assert(m.pendingChoice !== null && m.pendingChoice.pid === "p2", "マジックの破棄では割り込みを聞く")
    assert(m.pendingChoice?.action.type === "millInterruptUse", "割り込みの確認である")

    // 【粉砕】入口（continuation に発生源の欄が無く selfInstanceId だけ）でも聞かない
    const f = game("x09-interrupt-funsai", true)
    putOnField(f, "p1", GOD_BREAK, 0)
    const funsaiSpirit = putOnField(f, "p1", "BS04-063", 3) // 二刀流のアムブローズ（【粉砕】・起幻でない）
    assert(!getCard("BS04-063").family.includes("起幻"), "粉砕スピリットは起幻でない")
    f.players.p2.hand = [MILL_INTERRUPT]
    const fDeckBefore = f.players.p2.deck.length
    resolveFunsai(f, "p1", funsaiSpirit)
    assert(f.pendingChoice === null, "【粉砕】でも止まっている破棄では聞かない")
    assert(f.players.p2.hand.includes(MILL_INTERRUPT), "【粉砕】でも手札は残る")
    assert(f.players.p2.deck.length === fDeckBefore, "【粉砕】の破棄は止まる")
}

console.log("すべてのチェックに合格しました 🎉（part2402）")
