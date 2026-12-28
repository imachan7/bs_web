// smoke パート2165（SD50 u03：F5054-1【アイカツオンステージ】【ムーンオンザステージ】と SD50 の8枚。Q17088・Q17090〜Q17092）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { markOnceUsed } from "../../server/src/logic/oncePerTurn"
import type { CardData } from "../../server/src/type"
import { setCardLookup } from "../../shared/cardDb"
import { spiritHasKeywordOrLabel } from "../../shared/rules/keywordState"

setCardLookup(getCard)

const AOI = "SD50-001" // ［スターライト学園制服］霧矢あおい
const OTOME = "SD50-003" // ［スターライト学園制服］有栖川おとめ
const SAKURA = "SD50-005" // ［スターライト学園制服］北大路さくら
const KAEDE = "SD50-007" // ［スターライト学園制服］一ノ瀬かえで
const RAN = "SD50-009" // ［スターライト学園制服］紫吹 蘭
const ICHIGO = "SD50-011" // ［スターライト学園制服］星宮いちご
const YURIKA = "SD50-012" // ［スターライト学園制服］藤堂ユリカ
const MIZUKI = "SD50-014" // ［スターライト学園制服］神崎美月

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const BRAVE_STD = "BS24-080" // アーマードハーレー（紫・ブレイヴ・コスト4）

// SD50 の「衣装」カードはまだ data/cards に未投入のため、テスト専用の仮カードを登録する（part1553 の形）
const TEST_AOI_COSTUME = "TEST-2165-AOI-C1"
const TEST_AOI_COSTUME_HI = "TEST-2165-AOI-C2"
const TEST_AOI_PLAIN = "TEST-2165-AOI-PLAIN"
const TEST_OTOME_COSTUME = "TEST-2165-OTOME-C1"
const TEST_SAKURA_COSTUME = "TEST-2165-SAKURA-C1"
const TEST_KAEDE_COSTUME = "TEST-2165-KAEDE-C1"
const TEST_RAN_COSTUME = "TEST-2165-RAN-C1"
const TEST_ICHIGO_COSTUME = "TEST-2165-ICHIGO-C1"
const TEST_YURIKA_COSTUME = "TEST-2165-YURIKA-C1"
const TEST_MIZUKI_COSTUME = "TEST-2165-MIZUKI-C1"
const TEST_MIZUKI_KOURIN = "TEST-2165-MIZUKI-KR"
const TEST_NO_SUMMON = "TEST-2165-NO-SUMMON"
const TEST_ONLY_SEIREI = "TEST-2165-ONLY-SEIREI"
const TEST_ONLY_SEIFUKU = "TEST-2165-ONLY-SEIFUKU"
const TEST_BP_2000 = "TEST-2165-BP2000"
const TEST_BP_5000 = "TEST-2165-BP5000"
const TEST_BP_7000 = "TEST-2165-BP7000"
const TEST_BP_8000 = "TEST-2165-BP8000"
const TEST_DESTROY_SPIRIT = "TEST-2165-DESTROY-SP"
const TEST_DESTROY_MAGIC = "TEST-2165-DESTROY-MG"
const TEST_BRAVE = "TEST-2165-BRAVE"

function registerTestCards(): void {
    const common = { rarity: "C", limited: false, flash: false, effect: "", reduction: [] as CardData["reduction"] }
    const putCard = (card: CardData): void => {
        CARD_DB.set(card.cardId, card)
    }
    const makeCostume = (cardId: string, name: string, cost = 5, withSummonDraw = false): void => {
        putCard({
            ...common,
            cardId,
            name,
            type: "spirit",
            colors: ["yellow"],
            cost,
            reduction: ["yellow"],
            family: ["星麗", "詩姫", "衣装"],
            symbol: ["yellow"],
            levels: [
                { level: 1, cores: 1, bp: 5000 },
                { level: 2, cores: 3, bp: 8000 },
            ],
            effects: withSummonDraw
                ? [
                      {
                          id: `${cardId}-e1`,
                          kind: "triggered",
                          trigger: "onSummon",
                          levels: [1, 2],
                          optional: false,
                          action: { type: "draw", count: 1 },
                      },
                  ]
                : [],
        })
    }
    makeCostume(TEST_AOI_COSTUME, "［テスト衣装］霧矢あおい", 5, true)
    makeCostume(TEST_AOI_COSTUME_HI, "［テスト高コスト衣装］霧矢あおい", 8, false)
    putCard({
        ...common,
        cardId: TEST_AOI_PLAIN,
        name: "［私服］霧矢あおい",
        type: "spirit",
        colors: ["yellow"],
        cost: 4,
        family: ["星麗", "詩姫", "私服"],
        symbol: ["yellow"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [],
    })
    makeCostume(TEST_OTOME_COSTUME, "［テスト衣装］有栖川おとめ", 5)
    makeCostume(TEST_SAKURA_COSTUME, "［テスト衣装］北大路さくら", 5)
    makeCostume(TEST_KAEDE_COSTUME, "［テスト衣装］一ノ瀬かえで", 5)
    makeCostume(TEST_RAN_COSTUME, "［テスト衣装］紫吹 蘭", 5)
    makeCostume(TEST_ICHIGO_COSTUME, "［テスト衣装］星宮いちご", 5)
    makeCostume(TEST_YURIKA_COSTUME, "［テスト衣装］藤堂ユリカ", 5)
    makeCostume(TEST_MIZUKI_COSTUME, "［テスト衣装］神崎美月", 7)
    putCard({
        ...common,
        cardId: TEST_MIZUKI_KOURIN,
        name: "［テスト煌臨］神崎美月",
        type: "spirit",
        colors: ["yellow"],
        cost: 8,
        reduction: ["yellow"],
        family: ["星麗", "詩姫"],
        symbol: ["yellow"],
        levels: [
            { level: 1, cores: 1, bp: 7000 },
            { level: 2, cores: 3, bp: 10000 },
        ],
        effects: [
            {
                id: `${TEST_MIZUKI_KOURIN}-kourin`,
                kind: "kourin",
                from: ["hand"],
                kourinKind: "normal",
                levels: null,
                soul: "trash",
                onto: "spirit",
                filter: { color: "yellow", cost: { min: 5 } },
                window: { phase: "any", turn: "own", timing: "flash" },
            },
        ],
    })
    putCard({
        ...common,
        cardId: TEST_NO_SUMMON,
        name: "テスト効果召喚封じ",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        family: ["機人"],
        symbol: ["white"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [
            {
                id: `${TEST_NO_SUMMON}-e1`,
                kind: "globalConstraint",
                levels: [1],
                constraint: { type: "noSummonByEffect" },
            },
        ],
    })
    putCard({
        ...common,
        cardId: TEST_ONLY_SEIREI,
        name: "テスト星麗のみ",
        type: "spirit",
        colors: ["yellow"],
        cost: 6,
        family: ["星麗"],
        symbol: ["yellow"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        effects: [],
    })
    putCard({
        ...common,
        cardId: TEST_ONLY_SEIFUKU,
        name: "テスト制服のみ",
        type: "spirit",
        colors: ["yellow"],
        cost: 6,
        family: ["制服"],
        symbol: ["yellow"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        effects: [],
    })
    const makeVanillaBp = (cardId: string, name: string, bp: number): void => {
        putCard({
            ...common,
            cardId,
            name,
            type: "spirit",
            colors: ["red"],
            cost: 3,
            family: ["星竜"],
            symbol: ["red"],
            levels: [{ level: 1, cores: 1, bp }],
            effects: [],
        })
    }
    makeVanillaBp(TEST_BP_2000, "テストBP2000", 2000)
    makeVanillaBp(TEST_BP_5000, "テストBP5000", 5000)
    makeVanillaBp(TEST_BP_7000, "テストBP7000", 7000)
    makeVanillaBp(TEST_BP_8000, "テストBP8000", 8000)
    putCard({
        ...common,
        cardId: TEST_DESTROY_SPIRIT,
        name: "テスト破壊スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        family: ["星竜"],
        symbol: ["red"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [
            {
                id: `${TEST_DESTROY_SPIRIT}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "destroy", count: 1, filter: { maxBp: 5000 } },
            },
        ],
    })
    putCard({
        ...common,
        cardId: TEST_DESTROY_MAGIC,
        name: "テスト破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 1,
        reduction: [],
        family: [],
        symbol: [],
        levels: [],
        flash: false,
        effects: [
            {
                id: `${TEST_DESTROY_MAGIC}-e1`,
                kind: "magic",
                timing: "main",
                action: { type: "destroy", count: 1, filter: { maxBp: 5000 } },
            },
        ],
    })
    putCard({
        ...common,
        cardId: TEST_BRAVE,
        name: "テスト合体ブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["yellow"],
        cost: 3,
        reduction: [],
        family: ["星麗"],
        symbol: ["yellow"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
        braveCondition: { minCost: 1 },
        effects: [],
    })
}
registerTestCards()

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(AOI).name === "［スターライト学園制服］霧矢あおい" && getCard(AOI).cost === 3, "SD50-001 は霧矢あおい")
    assert(getCard(OTOME).name === "［スターライト学園制服］有栖川おとめ", "SD50-003 は有栖川おとめ")
    assert(getCard(SAKURA).name === "［スターライト学園制服］北大路さくら", "SD50-005 は北大路さくら")
    assert(getCard(KAEDE).name === "［スターライト学園制服］一ノ瀬かえで", "SD50-007 は一ノ瀬かえで")
    assert(getCard(RAN).name === "［スターライト学園制服］紫吹 蘭", "SD50-009 は紫吹 蘭")
    assert(getCard(ICHIGO).name === "［スターライト学園制服］星宮いちご", "SD50-011 は星宮いちご")
    assert(getCard(YURIKA).name === "［スターライト学園制服］藤堂ユリカ", "SD50-012 は藤堂ユリカ")
    assert(getCard(MIZUKI).name === "［スターライト学園制服］神崎美月" && getCard(MIZUKI).cost === 6, "SD50-014 は神崎美月")
    assert(getCard(BRAVE_STD).type === "brave", "BRAVE_STD はブレイヴ")
}

function game(seed: string, phase: "main" | "attack" = "attack", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = phase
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
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function markAoiE1Used(s: GameState, aoi: ReturnType<typeof createInstance>): void {
    markOnceUsed(s, "p1", aoi, { id: "SD50-001-e1" }, "triggeredUsedTurn")
}

function chooseOpt(s: GameState, pid: PlayerId, index: number): string | null {
    const opt = s.pendingChoice?.options?.[index]
    return act(s, pid, { type: "resolveChoice", ...(opt !== undefined ? { option: opt } : {}) })
}

function pickAttackEffect(s: GameState, pid: PlayerId, hint: string): void {
    if (s.pendingChoice?.kind !== "option" || !s.pendingChoice.options) return
    const idx = s.pendingChoice.options.findIndex((o) => o.includes(hint))
    if (idx >= 0) assert(chooseOpt(s, pid, idx) === null, `アタック時効果の順番選択（${hint}）`)
}

function finishEmptyBattle(s: GameState): void {
    for (let guard = 0; guard < 10 && s.battle !== null; guard++) {
        if (s.pendingChoice) break
        if (act(s, "p2", { type: "pass" }) === null) continue
        if (act(s, "p1", { type: "pass" }) === null) continue
        if (act(s, "p2", { type: "takeLife" }) === null) continue
        break
    }
}

console.log("=== 1. キーワード保持判定（【オンステージ】と別枠） ===")
{
    const s = game("kw1")
    const aoiLv1 = put(s, "p1", AOI, 1)
    assert(!spiritHasKeywordOrLabel(s, "p1", aoiLv1, "aikatsuOnstage"), "SD50-001 は Lv1 では【アイカツオンステージ】を持たない")
    aoiLv1.cores = 2
    refreshLevelAsOverrides(s)
    assert(spiritHasKeywordOrLabel(s, "p1", aoiLv1, "aikatsuOnstage"), "SD50-001 は Lv2 で【アイカツオンステージ】を持つ")
    assert(!spiritHasKeywordOrLabel(s, "p1", aoiLv1, "onstage"), "【アイカツオンステージ】は【オンステージ】として数えない")

    const mizuki = put(s, "p1", MIZUKI, 3)
    assert(!spiritHasKeywordOrLabel(s, "p1", mizuki, "moonOnTheStage"), "SD50-014 は Lv2 では【ムーンオンザステージ】を持たない")
    mizuki.cores = 4
    refreshLevelAsOverrides(s)
    assert(spiritHasKeywordOrLabel(s, "p1", mizuki, "moonOnTheStage"), "SD50-014 は Lv3 で【ムーンオンザステージ】を持つ")
    assert(!spiritHasKeywordOrLabel(s, "p1", mizuki, "onstage"), "【ムーンオンザステージ】は【オンステージ】として数えない")
    assert(!spiritHasKeywordOrLabel(s, "p1", mizuki, "aikatsuOnstage"), "【ムーンオンザステージ】は【アイカツオンステージ】とも別枠")
}

console.log("=== 2. 【アイカツオンステージ】基本（対話・召喚時発揮 Q17091・アタック非継承 Q17092） ===")
{
    const s = game("aos-basic", "attack", true)
    const aoi = put(s, "p1", AOI, 2) // Lv2
    s.players.p1.hand = [TEST_AOI_COSTUME]
    markAoiE1Used(s, aoi)
    const p2LifeBefore = s.players.p2.life
    const deckBefore = s.players.p1.deck.length

    assert(act(s, "p1", { type: "attack", instanceId: aoi.instanceId }) === null, "霧矢あおいがアタック")
    // 2つのアタック時効果の順選択が出たらアイカツオンステージ側を選ぶ
    if (s.pendingChoice?.kind === "option") {
        const aosIdx = s.pendingChoice.options!.findIndex((o) => o.includes("アイカツオンステージ") || o.includes("衣装"))
        assert(chooseOpt(s, "p1", aosIdx >= 0 ? aosIdx : 1) === null, `アイカツオンステージを先に解決（prompt=${s.pendingChoice.prompt}）`)
    }
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", `手元に置くカードの選択待ちになる（actual=${s.pendingChoice?.kind}:${s.pendingChoice?.prompt}）`)
    assert(s.pendingChoice!.optional === true, "「置ける」なので断れる")
    assert(act(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "手札の衣装を手元に置く")
    // 召喚時の置くコア数選択が出たら 1 コアを選ぶ
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("コア")) {
        assert(chooseOpt(s, "p1", 0) === null, "置くコア数を選ぶ")
    }

    assert(s.pendingChoice === null, "入れ替え召喚と召喚時効果まで完了する")
    assert(s.players.p1.hand.includes(AOI), "霧矢あおいは手札に戻っている")
    assert(s.players.p1.tegamoto.length === 0, "手元に置いた衣装は召喚されて手元から消えている")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_AOI_COSTUME), "衣装がフィールドに召喚されている")
    assert(s.players.p1.deck.length === deckBefore - 1, "召喚時効果（1ドロー）が発揮している（Q17091）")

    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === TEST_AOI_COSTUME)!
    assert(s.battle !== null && s.battle.attackerInstanceId !== summoned.instanceId, "召喚したスピリットはアタックを引き継がない（Q17092）")
    finishEmptyBattle(s)
    assert(s.battle === null, "アタックしているスピリットがいないままバトルが終了する（Q17092）")
    assert(s.players.p2.life === p2LifeBefore, "アタックスピリット不在のバトルでは相手ライフが減らない")
}

console.log("=== 3. 【アイカツオンステージ】断る／手札に該当なし ===")
{
    // 3a: 対話で断る
    const s = game("aos-decline", "attack", true)
    const aoi = put(s, "p1", AOI, 2)
    s.players.p1.hand = [TEST_AOI_COSTUME]
    markAoiE1Used(s, aoi)
    assert(act(s, "p1", { type: "attack", instanceId: aoi.instanceId }) === null, "アタック")
    if (s.pendingChoice?.kind === "option") {
        const aosIdx = s.pendingChoice.options!.findIndex((o) => o.includes("アイカツオンステージ") || o.includes("衣装"))
        assert(chooseOpt(s, "p1", aosIdx >= 0 ? aosIdx : 1) === null, "効果順選択")
    }
    assert(s.pendingChoice?.kind === "card", "選択待ち")
    assert(act(s, "p1", { type: "resolveChoice" }) === null, "手元に置くのを断る")
    assert(s.pendingChoice === null, "解決終了")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === aoi.instanceId), "断ったので場に残る")
    assert(s.players.p1.hand.includes(TEST_AOI_COSTUME), "衣装は手札のまま")
    assert(s.players.p1.tegamoto.length === 0, "手元にも置かれない")

    // 3b: 条件に合わないカードしか手札にない（別名の衣装・系統違いの同名）
    const s2 = game("aos-nomatch", "attack", true)
    const kaede2 = put(s2, "p1", KAEDE, 3) // Lv2（アタック時効果はアイカツオンステージのみ）
    s2.players.p1.hand = [TEST_OTOME_COSTUME, TEST_AOI_PLAIN]
    assert(act(s2, "p1", { type: "attack", instanceId: kaede2.instanceId }) === null, "該当なしのままアタック")
    assert(s2.pendingChoice === null, "候補が0枚なら選択待ちにならない")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === kaede2.instanceId), "場に残る")
}

console.log("=== 4. 【アイカツオンステージ】手元に別の衣装や同名があっても、今置いた1枚だけを召喚する ===")
{
    const s = game("aos-only-placed", "attack", false)
    const aoi = put(s, "p1", AOI, 2)
    markAoiE1Used(s, aoi)
    // 手元に高コストの別衣装＋同名カードを先に置いておく
    s.players.p1.tegamoto = [TEST_AOI_COSTUME_HI, TEST_AOI_COSTUME]
    s.players.p1.hand = [TEST_AOI_COSTUME]

    assert(act(s, "p1", { type: "attack", instanceId: aoi.instanceId }) === null, "アタック")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_AOI_COSTUME), "今置いた衣装が召喚された")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_AOI_COSTUME_HI), "前から手元にあった高コスト衣装は召喚されない")
    assert(
        s.players.p1.tegamoto.length === 2 &&
            s.players.p1.tegamoto[0] === TEST_AOI_COSTUME_HI &&
            s.players.p1.tegamoto[1] === TEST_AOI_COSTUME,
        "前から手元にあった2枚はそのまま手元に残る",
    )
}

console.log("=== 5. 【アイカツオンステージ】戻る待機状態の自分のコアを全部使って消滅しても手札に戻る（Q17090） ===")
{
    const s = game("aos-q17090", "attack", false)
    s.players.p1.reserve = 0
    s.players.p1.trashCores = 1
    s.players.p1.soulCore = { zone: "trash" }
    const aoi = put(s, "p1", AOI, 2) // 場に唯一のコア源（2個）
    markAoiE1Used(s, aoi)
    s.players.p1.hand = [TEST_AOI_COSTUME]

    assert(act(s, "p1", { type: "attack", instanceId: aoi.instanceId }) === null, "リザーブ0でアタック")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_AOI_COSTUME), "自分のコアを使って衣装を召喚できた")
    assert(s.players.p1.hand.includes(AOI), "コアを全部使って消滅してもトラッシュではなく手札に戻る（Q17090）")
    assert(!s.players.p1.trashCards.includes(AOI), "トラッシュには行かない")
}

console.log("=== 6. 【アイカツオンステージ】合体中スピリットはブレイヴを残すか選ぶ ===")
{
    const s = game("aos-brave", "main", true)
    const aoi = put(s, "p1", AOI, 2)
    const brave = put(s, "p1", TEST_BRAVE, 1)
    assert(act(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: aoi.instanceId }) === null, "ブレイヴを霧矢あおいに合体")
    s.phase = "attack"
    markAoiE1Used(s, aoi)
    s.players.p1.hand = [TEST_AOI_COSTUME]

    assert(act(s, "p1", { type: "attack", instanceId: aoi.instanceId }) === null, "合体中の霧矢あおいがアタック")
    if (s.pendingChoice?.kind === "option") {
        const aosIdx = s.pendingChoice.options!.findIndex((o) => o.includes("アイカツオンステージ") || o.includes("衣装"))
        assert(chooseOpt(s, "p1", aosIdx >= 0 ? aosIdx : 1) === null, "効果順選択")
    }
    assert(s.pendingChoice?.kind === "card", "手元に置くカード選択")
    assert(act(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "衣装を手元に置く")
    // コア数選択が先に出た場合は答える
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("コア")) {
        assert(chooseOpt(s, "p1", 0) === null, "置くコア数を選ぶ")
    }
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "ブレイヴをフィールドに残すか聞く")
    const leaveIdx = s.pendingChoice!.options!.findIndex((o) => o.includes("残す"))
    assert(leaveIdx >= 0, "「残す」の選択肢がある")
    assert(chooseOpt(s, "p1", leaveIdx) === null, "ブレイヴを残すを選ぶ")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("コア")) {
        assert(chooseOpt(s, "p1", 0) === null, "残すブレイヴまたは召喚スピリットのコア数を選ぶ")
    }

    assert(s.pendingChoice === null, "解決完了")
    assert(s.players.p1.hand.includes(AOI), "霧矢あおいは手札に戻った")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_BRAVE), "ブレイヴがスピリット状態で場に残った")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_AOI_COSTUME), "衣装が召喚された")
}

console.log("=== 7. 【アイカツオンステージ】相手の効果召喚封じがあるとき、手元に置いたまま止まらず終わる ===")
{
    const s = game("aos-blocked", "attack", false)
    const aoi = put(s, "p1", AOI, 2)
    markAoiE1Used(s, aoi)
    put(s, "p2", TEST_NO_SUMMON, 1)
    s.players.p1.hand = [TEST_AOI_COSTUME]

    assert(act(s, "p1", { type: "attack", instanceId: aoi.instanceId }) === null, "効果召喚封じ下でアタック")
    assert(s.pendingChoice === null, "詰まらずに解決が終わる")
    assert(s.players.p1.hand.includes(AOI), "霧矢あおいは手札に戻っている")
    assert(s.players.p1.tegamoto.includes(TEST_AOI_COSTUME), "召喚できない衣装は手元に残る")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_AOI_COSTUME), "場には出ていない")
}

console.log("=== 8. 【ムーンオンザステージ】（SD50-014 神崎美月 Lv3）4パターン＋辞退 ===")
{
    // 8a: 両方可能 → モード0（《煌臨》。ソウルコアはトラッシュへ Q17088）
    const s1 = game("mots-kourin", "attack", true)
    const m1 = put(s1, "p1", MIZUKI, 4) // Lv3
    s1.players.p1.hand = [TEST_MIZUKI_KOURIN, TEST_MIZUKI_COSTUME]
    assert(act(s1, "p1", { type: "attack", instanceId: m1.instanceId }) === null, "神崎美月 Lv3 アタック")
    assert(s1.pendingChoice?.kind === "option", "任意発動の確認が出る")
    assert(chooseOpt(s1, "p1", 0) === null, "発揮する")
    assert(s1.pendingChoice?.kind === "option" && s1.pendingChoice.options!.length === 2, "両方できるときは2択が出る")
    assert(chooseOpt(s1, "p1", 0) === null, "①《煌臨》を選ぶ")
    if (s1.pendingChoice?.kind === "card") assert(act(s1, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "煌臨カード選択")
    assert(s1.pendingChoice === null, "《煌臨》解決完了")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === TEST_MIZUKI_KOURIN && sp.kourinOrigins?.includes(MIZUKI)), "神崎美月の上に《煌臨》した")
    assert(s1.players.p1.soulCore?.zone === "trash", "ソウルコアは通常どおりトラッシュへ送られる（Q17088）")

    // 8b: 両方可能 → モード1（入れ替え召喚）
    const s2 = game("mots-swap", "attack", true)
    const m2 = put(s2, "p1", MIZUKI, 4)
    s2.players.p1.hand = [TEST_MIZUKI_KOURIN, TEST_MIZUKI_COSTUME]
    assert(act(s2, "p1", { type: "attack", instanceId: m2.instanceId }) === null, "神崎美月 Lv3 アタック")
    assert(chooseOpt(s2, "p1", 0) === null, "発揮する")
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.options!.length === 2, "2択が出る")
    assert(chooseOpt(s2, "p1", 1) === null, "②入れ替え召喚を選ぶ")
    if (s2.pendingChoice?.kind === "card") assert(act(s2, "p1", { type: "resolveChoice", cardIndex: 1 }) === null, "衣装カード選択")
    if (s2.pendingChoice?.kind === "option" && s2.pendingChoice.prompt.includes("コア")) assert(chooseOpt(s2, "p1", 0) === null, "置くコア数")
    assert(s2.pendingChoice === null, "入れ替え召喚完了")
    assert(s2.players.p1.hand.includes(MIZUKI), "神崎美月が手札に戻った")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === TEST_MIZUKI_COSTUME), "衣装の神崎美月が召喚された")

    // 8c: ①《煌臨》のみ可能（衣装なし）→ モード選択を挟まず①だけ進む
    const s3 = game("mots-only-kourin", "attack", true)
    const m3 = put(s3, "p1", MIZUKI, 4)
    s3.players.p1.hand = [TEST_MIZUKI_KOURIN]
    assert(act(s3, "p1", { type: "attack", instanceId: m3.instanceId }) === null, "アタック")
    assert(s3.pendingChoice?.kind === "option", "任意発動の確認が出る")
    assert(chooseOpt(s3, "p1", 0) === null, "発揮する")
    assert(s3.pendingChoice === null, "片方しかできないときは2択を出さず①がそのまま完了する")
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === TEST_MIZUKI_KOURIN), "①《煌臨》が完了した")

    // 8d: ②入れ替え召喚のみ可能（ソウルコアがトラッシュで煌臨不可、手札に両方あっても②だけ）
    const s4 = game("mots-only-swap", "attack", true)
    const m4 = put(s4, "p1", MIZUKI, 4)
    s4.players.p1.trashCores = 1
    s4.players.p1.soulCore = { zone: "trash" }
    s4.players.p1.hand = [TEST_MIZUKI_KOURIN, TEST_MIZUKI_COSTUME]
    assert(act(s4, "p1", { type: "attack", instanceId: m4.instanceId }) === null, "アタック")
    assert(s4.pendingChoice?.kind === "option", "任意発動の確認が出る")
    assert(chooseOpt(s4, "p1", 0) === null, "発揮する")
    if (s4.pendingChoice?.kind === "option" && s4.pendingChoice.prompt.includes("コア")) assert(chooseOpt(s4, "p1", 0) === null, "置くコア数")
    assert(s4.pendingChoice === null, "②のみ可能なので2択を出さず入れ替え召喚が完了する")
    assert(s4.players.p1.field.spirits.some((sp) => sp.cardId === TEST_MIZUKI_COSTUME), "②入れ替え召喚が完了した")

    // 8e: どちらも不可（条件に合わないカードだけ）→ 発揮しない（確認も出ない）
    const s5 = game("mots-neither", "attack", true)
    const m5 = put(s5, "p1", MIZUKI, 4)
    s5.players.p1.hand = [TEST_AOI_COSTUME]
    assert(act(s5, "p1", { type: "attack", instanceId: m5.instanceId }) === null, "どちらも不可でアタック")
    assert(s5.pendingChoice === null, "どちらもできなければ確認すら出ずに発揮しない")
    assert(s5.players.p1.field.spirits.some((sp) => sp.instanceId === m5.instanceId), "神崎美月はそのまま場にいる")

    // 8f: 任意を断る
    const s6 = game("mots-decline", "attack", true)
    const m6 = put(s6, "p1", MIZUKI, 4)
    s6.players.p1.hand = [TEST_MIZUKI_KOURIN, TEST_MIZUKI_COSTUME]
    assert(act(s6, "p1", { type: "attack", instanceId: m6.instanceId }) === null, "アタック")
    assert(chooseOpt(s6, "p1", 1) === null, "発揮しないを選ぶ")
    assert(s6.pendingChoice === null, "解決終了")
    assert(s6.players.p1.field.spirits.some((sp) => sp.instanceId === m6.instanceId), "断ったのでそのまま場にいる")
}

console.log("=== 9. SD50-001 霧矢あおい：召喚/アタック時（ターン1回共有・任意辞退・対象なし） ===")
{
    const s = game("aoi-e1", "main", false)
    s.players.p1.hand = [AOI]
    s.players.p1.deck = [VANILLA, OTOME, VANILLA, VANILLA] // デッキ上2枚＝[VANILLA, OTOME]（OTOME は星麗）
    assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "霧矢あおいを召喚")
    assert(s.players.p1.hand.includes(OTOME), "オープンした中の星麗カードを手札に加えた")
    // 同じターンにアタックしてもターン1回共有で使えない
    s.phase = "attack"
    const aoi = s.players.p1.field.spirits[0]!
    s.players.p1.deck = [SAKURA, KAEDE, VANILLA, VANILLA]
    const handBefore = s.players.p1.hand.length
    assert(act(s, "p1", { type: "attack", instanceId: aoi.instanceId }) === null, "同ターンにアタック")
    assert(s.players.p1.hand.length === handBefore, "ターン1回共有のためアタック時は2回目が出ない")

    // 召喚時に断れば、同ターンのアタック時に使える
    const s2 = game("aoi-e1-dec", "main", true)
    s2.players.p1.hand = [AOI]
    s2.players.p1.deck = [OTOME, VANILLA, VANILLA, VANILLA]
    assert(act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "召喚")
    assert(s2.pendingChoice?.kind === "option", "召喚時の任意確認")
    assert(chooseOpt(s2, "p1", 1) === null, "召喚時は断る")
    assert(!s2.players.p1.hand.includes(OTOME), "断ったので手札に加わらない")
    s2.phase = "attack"
    s2.interactiveTargets = false
    assert(act(s2, "p1", { type: "attack", instanceId: s2.players.p1.field.spirits[0]!.instanceId }) === null, "アタック時に使う")
    assert(s2.players.p1.hand.includes(OTOME), "召喚時に断ったのでアタック時に使えた")

    // 星麗が1枚もないときは両方デッキに戻る
    const s3 = game("aoi-e1-none", "main", false)
    s3.players.p1.hand = [AOI]
    s3.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    assert(act(s3, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "星麗なしで召喚")
    assert(s3.players.p1.hand.length === 0 && s3.players.p1.deck.length === 3, "星麗がなければ手札は増えずデッキに戻る")
}

console.log("=== 10. SD50-003 有栖川おとめ：Lv1アイカツオンステージ＋Lv2星麗&制服無償召喚 ===")
{
    const s1 = game("otome-e1", "attack", false)
    const otome1 = put(s1, "p1", OTOME, 1) // Lv1
    s1.players.p1.hand = [TEST_OTOME_COSTUME]
    assert(act(s1, "p1", { type: "attack", instanceId: otome1.instanceId }) === null, "Lv1アタック")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === TEST_OTOME_COSTUME), "Lv1でも【アイカツオンステージ】で入れ替え召喚")

    const s2 = game("otome-e2-nomatch", "attack", false)
    const otome2 = put(s2, "p1", OTOME, 3) // Lv2
    s2.players.p1.hand = [TEST_ONLY_SEIREI, TEST_ONLY_SEIFUKU]
    assert(act(s2, "p1", { type: "attack", instanceId: otome2.instanceId }) === null, "片方しか持たない手札でアタック")
    assert(s2.players.p1.field.spirits.length === 1, "星麗のみ・制服のみのスピリットは召喚されない")

    const s3 = game("otome-e2-ok", "attack", false)
    const otome3 = put(s3, "p1", OTOME, 3) // Lv2
    s3.players.p1.hand = [SAKURA] // 星麗・詩姫・制服
    assert(act(s3, "p1", { type: "attack", instanceId: otome3.instanceId }) === null, "両方持つ手札でアタック")
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === SAKURA), "星麗＋制服のスピリットが無償召喚された")

    // 任意辞退
    const s4 = game("otome-e2-dec", "attack", true)
    const otome4 = put(s4, "p1", OTOME, 3)
    s4.players.p1.hand = [SAKURA]
    assert(act(s4, "p1", { type: "attack", instanceId: otome4.instanceId }) === null, "対話アタック")
    if (s4.pendingChoice?.kind === "option" && s4.pendingChoice.prompt.includes("解決する効果")) {
        assert(chooseOpt(s4, "p1", 1) === null, "Lv2アタック時効果を選ぶ")
    }
    assert(s4.pendingChoice?.kind === "option", "任意確認")
    assert(chooseOpt(s4, "p1", 1) === null, "断る")
    assert(s4.players.p1.field.spirits.length === 1 && s4.players.p1.hand.includes(SAKURA), "断ったので召喚されない")
}

console.log("=== 11. SD50-005 北大路さくら：相手スピリット効果耐性（マジックは受ける）＋アイカツオンステージ ===")
{
    const s = game("sakura-e1", "main", false)
    const sakura = put(s, "p2", SAKURA, 1) // 相手側の場（BP1000）
    s.players.p1.hand = [TEST_DESTROY_SPIRIT, TEST_DESTROY_MAGIC]
    assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "相手スピリット効果で破壊を試みる")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === sakura.instanceId), "相手のスピリット効果は受けない")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "相手のマジック効果で破壊する")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === sakura.instanceId), "相手のマジック効果は受けて破壊される")

    const s2 = game("sakura-e2", "attack", false)
    const sk2 = put(s2, "p1", SAKURA, 2)
    s2.players.p1.hand = [TEST_SAKURA_COSTUME]
    assert(act(s2, "p1", { type: "attack", instanceId: sk2.instanceId }) === null, "Lv2アタック")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === TEST_SAKURA_COSTUME), "北大路さくらも【アイカツオンステージ】が動く")
}

console.log("=== 12. SD50-007 一ノ瀬かえで：召喚時1ドロー＋アイカツオンステージ ===")
{
    const s = game("kaede", "main", false)
    s.players.p1.hand = [KAEDE]
    const deckBefore = s.players.p1.deck.length
    assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "一ノ瀬かえでをLv2召喚")
    assert(s.players.p1.deck.length === deckBefore - 1 && s.players.p1.hand.length === 1, "召喚時1ドロー")

    s.phase = "attack"
    s.players.p1.hand = [TEST_KAEDE_COSTUME]
    assert(act(s, "p1", { type: "attack", instanceId: s.players.p1.field.spirits[0]!.instanceId }) === null, "Lv2アタック")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_KAEDE_COSTUME), "一ノ瀬かえでの【アイカツオンステージ】が動く")
}

console.log("=== 13. SD50-009 紫吹 蘭：召喚/アタック時 BP-3000・0破壊＋アイカツオンステージ ===")
{
    const s = game("ran", "main", true)
    const e2k = put(s, "p2", TEST_BP_2000, 1)
    const e5k = put(s, "p2", TEST_BP_5000, 1)
    s.players.p1.hand = [RAN]
    assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "紫吹 蘭をLv2召喚")
    assert(s.pendingChoice?.kind === "target", "召喚時の対象選択")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: e5k.instanceId }) === null, "BP5000 を選ぶ")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === e5k.instanceId), "BP5000-3000=2000 なので破壊されない")

    s.phase = "attack"
    const ran = s.players.p1.field.spirits[0]!
    s.players.p1.hand = [TEST_RAN_COSTUME]
    assert(act(s, "p1", { type: "attack", instanceId: ran.instanceId }) === null, "紫吹 蘭がアタック")
    for (let g = 0; g < 8 && s.pendingChoice !== null; g++) {
        if (s.pendingChoice.kind === "option") {
            assert(chooseOpt(s, "p1", 0) === null, "選択肢を選ぶ")
        } else if (s.pendingChoice.kind === "target") {
            assert(act(s, "p1", { type: "resolveChoice", instanceId: e2k.instanceId }) === null, "BP2000 を選ぶ")
        } else if (s.pendingChoice.kind === "card") {
            assert(act(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "衣装を手元に置く")
        }
    }
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === e2k.instanceId), "BP2000-3000=0 になって破壊された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_RAN_COSTUME), "紫吹 蘭の【アイカツオンステージ】が動く")
}

console.log("=== 14. SD50-011 星宮いちご：アタック時ターン1回コア1トラッシュ→回復＋アイカツオンステージ ===")
{
    const s = game("ichigo-e1", "attack", true)
    const ichigo = put(s, "p1", ICHIGO, 2) // Lv1（コア2）
    const trashBefore = s.players.p1.trashCores
    assert(act(s, "p1", { type: "attack", instanceId: ichigo.instanceId }) === null, "1回目アタック")
    assert(s.pendingChoice?.kind === "option", "pay 確認が出る")
    assert(chooseOpt(s, "p1", 0) === null, "1コアをトラッシュに置いて回復する")
    assert(s.players.p1.trashCores === trashBefore + 1 && !ichigo.isRested, "コア1個がトラッシュへ移動し、回復した")
    finishEmptyBattle(s)

    // 2回目アタック：ターン1回のため再発動しない
    ichigo.cores = 2
    assert(act(s, "p1", { type: "attack", instanceId: ichigo.instanceId }) === null, "2回目アタック")
    assert(s.pendingChoice === null, "ターン1回なので2回目は確認も出ない")
    assert(ichigo.isRested, "2回目は回復しない")

    // 1回目に断れば2回目に使える
    const s2 = game("ichigo-e1-dec", "attack", true)
    const ichigo2 = put(s2, "p1", ICHIGO, 2)
    assert(act(s2, "p1", { type: "attack", instanceId: ichigo2.instanceId }) === null, "1回目アタック")
    assert(chooseOpt(s2, "p1", 1) === null, "1回目は断る")
    assert(ichigo2.isRested, "断ったので回復しない")
    finishEmptyBattle(s2)
    ichigo2.isRested = false
    assert(act(s2, "p1", { type: "attack", instanceId: ichigo2.instanceId }) === null, "2回目アタック")
    assert(s2.pendingChoice?.kind === "option", "1回目に断ったので2回目に確認が出る")
    assert(chooseOpt(s2, "p1", 0) === null, "2回目に支払って回復")
    assert(!ichigo2.isRested, "2回目に回復した")

    // Lv2 アイカツオンステージ（e1 で1コア払っても Lv2=3コア を維持するよう4コア載せておく）
    const s3 = game("ichigo-e2", "attack", false)
    const ichigo3 = put(s3, "p1", ICHIGO, 4)
    s3.players.p1.hand = [TEST_ICHIGO_COSTUME]
    assert(act(s3, "p1", { type: "attack", instanceId: ichigo3.instanceId }) === null, "Lv2アタック")
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === TEST_ICHIGO_COSTUME), "星宮いちごの【アイカツオンステージ】が動く")
}

console.log("=== 15. SD50-012 藤堂ユリカ：Lv1アイカツオンステージ＋Lv2アタック/ブロック時コアシュート ===")
{
    const s1 = game("yurika-e1", "attack", false)
    const y1 = put(s1, "p1", YURIKA, 1)
    s1.players.p1.hand = [TEST_YURIKA_COSTUME]
    assert(act(s1, "p1", { type: "attack", instanceId: y1.instanceId }) === null, "Lv1アタック")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === TEST_YURIKA_COSTUME), "藤堂ユリカ Lv1【アイカツオンステージ】が動く")

    const s2 = game("yurika-e2a", "attack", false)
    const y2 = put(s2, "p1", YURIKA, 3) // Lv2
    const oppSp = put(s2, "p2", TEST_BP_5000, 2)
    const oppResBefore = s2.players.p2.reserve
    assert(act(s2, "p1", { type: "attack", instanceId: y2.instanceId }) === null, "Lv2アタック")
    assert(oppSp.cores === 1 && s2.players.p2.reserve === oppResBefore + 1, "アタック時に相手スピリットのコア1個をリザーブへ")

    const s3 = game("yurika-e2b", "attack", false)
    const attacker = put(s3, "p1", TEST_BP_5000, 2)
    const y3 = put(s3, "p2", YURIKA, 3) // Lv2（防御側）
    const p1ResBefore = s3.players.p1.reserve
    assert(act(s3, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "p1 アタック")
    assert(act(s3, "p2", { type: "pass" }) === null, "フラッシュパス p2")
    assert(act(s3, "p1", { type: "pass" }) === null, "フラッシュパス p1")
    assert(act(s3, "p2", { type: "block", instanceId: y3.instanceId }) === null, "藤堂ユリカ Lv2 がブロック")
    assert(attacker.cores === 1 && s3.players.p1.reserve === p1ResBefore + 1, "ブロック時に相手スピリットのコア1個をリザーブへ")
}

console.log("=== 16. SD50-014 神崎美月：召喚時 BP7000以下破壊（BP8000は破壊しない） ===")
{
    const s = game("mizuki-e1", "main", false)
    const e7k = put(s, "p2", TEST_BP_7000, 1)
    const e8k = put(s, "p2", TEST_BP_8000, 1)
    s.players.p1.hand = [MIZUKI]
    assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "神崎美月を召喚")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === e7k.instanceId), "BP7000 は破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === e8k.instanceId), "BP8000 は破壊されない")
}

console.log("すべてのチェックに合格しました 🎉（part2165）")
