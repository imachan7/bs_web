// smoke パート2144（依頼#2327：超煌臨編 SD49〜51・配布カードなど今ある部品だけの35枚）
// u03（BSC35-032/033/034/A001/A002/A003/A004/A012/A017・SD49-001/002/003）、
// u04（SD49-004・SD49-X03・SD50-CP03〜CP05・SD51-002〜004・007〜009）、
// u05（P19-09/10/15・SJ19-05〜08・PB02-G05・PB05-D01〜D04）の全エントリ場面テスト。
// 期待値は各カードの効果文から書く。
import {
    act,
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    currentLevel,
    declareBlock,
    effectiveBp,
    effectiveCost,
    enableSoulCore,
    endTurn,
    getCard,
    handleAction,
    lockedFor,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasKeyword,
    takeLifeAndResolve,
    answerCoreLevel,
} from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { cardHasFamily } from "../../shared/rules/keywordState"
import { grantedColorsOf, instanceSymbolColors } from "../../shared/rules/symbols"


{
// smoke パート9903（依頼#2327 u03：BSC35-032/033/034/A001/A002/A003/A004/A012/A017・SD49-001/002/003 の全エントリ場面テスト）

const C032 = "BSC35-032" // ［学園制服］リヴィー・ラ・フォーレム（黄・コスト6・CoZ12）
const C033 = "BSC35-033" // スターフェス リストバンド（黄・ブレイヴ・コスト3・合体条件：星麗）
const C034 = "BSC35-034" // コンサートライト（黄・ブレイヴ・コスト3・合体条件：詩姫）
const A001 = "BSC35-A001" // ［ピオニーマーチングコーデ］七倉小春（黄・コスト3）
const A002 = "BSC35-A002" // ［ブルーマーチングコーデ］桜庭ローラ（黄・コスト3）
const A003 = "BSC35-A003" // ［ライムマーチングコーデ］早乙女あこ（黄・コスト3）
const A004 = "BSC35-A004" // ［ライラックマーチングコーデ］香澄真昼（黄・コスト3）
const A012 = "BSC35-A012" // ［サマーナイトムーンコーデ］神崎美月（黄・コスト6・WM）
const A017 = "BSC35-A017" // クリスマスの斧（黄・ブレイヴ・コスト4・合体条件：制服＆コスト3以上）
const S001 = "SD49-001" // 水瓶竜アクエリジャードラゴン（赤・コスト4・光導）
const S002 = "SD49-002" // 甲冑双魚ピスケ・オステウス（赤・コスト5・光導）
const S003 = "SD49-003" // 蟹甲竜キャンサードラゴン（白・コスト3・光導）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// テスト用ダミー
const D = {
    coz: "TEST-9903-COZ",
    cozBrave: "TEST-9903-COZ-BRAVE",
    rivie: "TEST-9903-RIVIE",
    rivie2: "TEST-9903-RIVIE2",
    yellow: "TEST-9903-YELLOW",
    yellowRed: "TEST-9903-YELLOWRED",
    seirei5: "TEST-9903-SEIREI5",
    seirei6: "TEST-9903-SEIREI6",
    shiki: "TEST-9903-SHIKI",
    seifuku3: "TEST-9903-SEIFUKU3",
    seifuku2: "TEST-9903-SEIFUKU2",
    march: "TEST-9903-MARCH",
    yume: "TEST-9903-YUME",
    mikuru: "TEST-9903-MIKURU",
    mikuru2: "TEST-9903-MIKURU2",
    koudo: "TEST-9903-KOUDO",
    bp5000: "TEST-9903-BP5000",
    bp6000: "TEST-9903-BP6000",
    bp10000: "TEST-9903-BP10000",
    bp11000: "TEST-9903-BP11000",
    bp4000: "TEST-9903-BP4000",
    ult10000: "TEST-9903-ULT10000",
    ult11000: "TEST-9903-ULT11000",
    braveBp: "TEST-9903-BRAVEBP",
    onDestroyDraw: "TEST-9903-ONDESTROY",
    ultOnDestroyDraw: "TEST-9903-ULT-ONDESTROY",
    godRed: "TEST-9903-GODRED",
    symBlue: "TEST-9903-SYMBLUE",
    symPurple: "TEST-9903-SYMPURPLE",
    symGreen: "TEST-9903-SYMGREEN",
    cost5: "TEST-9903-COST5",
    cost6: "TEST-9903-COST6",
    summonDraw: "TEST-9903-SUMMONDRAW",
    koudoDestroyer: "TEST-9903-KOUDO-DESTROYER",
    plainDestroyer: "TEST-9903-PLAIN-DESTROYER",
    plain: "TEST-9903-PLAIN",
} as const

function reg(id: string, name: string, over: Partial<CardData> = {}): void {
    CARD_DB.set(id, {
        cardId: id,
        name,
        type: "spirit",
        colors: ["yellow"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 2, bp: 5000 },
            { level: 3, cores: 3, bp: 7000 },
        ],
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        ...over,
    } as CardData)
}

reg(D.coz, "テストCoZスピリット", { team: ["CoZ12"] })
reg(D.cozBrave, "テストCoZブレイヴ", { type: "brave", team: ["CoZ12"], braveLevels: [{ level: 1, cores: 0, bp: 1000 }] })
reg(D.rivie, "［テスト］リヴィー・ラ・フォーレム", { family: ["詩姫"] })
reg(D.rivie2, "［テスト2］リヴィー・ラ・フォーレム", { family: ["詩姫"] })
reg(D.yellow, "テスト黄スピリット", { cost: 2 })
reg(D.yellowRed, "テスト黄赤スピリット", { colors: ["yellow", "red"], cost: 2 })
reg(D.seirei5, "テスト星麗コスト5", { family: ["星麗"], cost: 5 })
reg(D.seirei6, "テスト星麗コスト6", { family: ["星麗"], cost: 6 })
reg(D.shiki, "テスト詩姫ホスト", { family: ["詩姫"] })
reg(D.seifuku3, "テスト制服コスト3", { family: ["制服"], cost: 3 })
reg(D.seifuku2, "テスト制服コスト2", { family: ["制服"], cost: 2 })
reg(D.march, "［テストマーチングコーデ］甲", { family: ["星麗", "衣装"] })
reg(D.yume, "虹野ゆめテスト", { family: ["星麗", "衣装"] })
reg(D.mikuru, "夏樹みくるテスト", { family: ["星麗"] })
reg(D.mikuru2, "夏樹みくるテスト2", { family: ["星麗"] })
reg(D.koudo, "テスト光導スピリット", { family: ["光導"], colors: ["red"] })
reg(D.bp5000, "テストBP5000", { levels: [{ level: 1, cores: 1, bp: 5000 }] })
reg(D.bp6000, "テストBP6000", { levels: [{ level: 1, cores: 1, bp: 6000 }] })
reg(D.bp10000, "テストBP10000", { levels: [{ level: 1, cores: 1, bp: 10000 }] })
reg(D.bp11000, "テストBP11000", { levels: [{ level: 1, cores: 1, bp: 11000 }] })
reg(D.bp4000, "テストBP4000", { levels: [{ level: 1, cores: 1, bp: 4000 }] })
reg(D.ult10000, "テストアルティメットBP10000", { type: "ultimate", levels: [{ level: 3, cores: 1, bp: 10000 }] })
reg(D.ult11000, "テストアルティメットBP11000", { type: "ultimate", levels: [{ level: 3, cores: 1, bp: 11000 }] })
reg(D.braveBp, "テストBP+2000ブレイヴ", {
    type: "brave",
    levels: [{ level: 1, cores: 1, bp: 1000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
})
const onDestroyDraw = (id: string): CardData["effects"] => [
    { id: `${id}-e1`, kind: "triggered", trigger: "onDestroy", levels: null, optional: false, action: { type: "draw", count: 1 } },
]
reg(D.onDestroyDraw, "テスト破壊時ドロー", { levels: [{ level: 1, cores: 1, bp: 3000 }], effects: onDestroyDraw(D.onDestroyDraw) })
reg(D.ultOnDestroyDraw, "テストアルティメット破壊時ドロー", {
    type: "ultimate",
    levels: [{ level: 3, cores: 1, bp: 8000 }],
    effects: onDestroyDraw(D.ultOnDestroyDraw),
})
reg(D.godRed, "テスト極軽減スピリット", { colors: ["red"], cost: 4, reduction: ["god", "god"] })
reg(D.symBlue, "テスト青シンボル", { colors: ["blue"], symbol: ["blue"] })
reg(D.symPurple, "テスト紫シンボル", { colors: ["purple"], symbol: ["purple"] })
reg(D.symGreen, "テスト緑シンボル", { colors: ["green"], symbol: ["green"] })
reg(D.cost5, "テストコスト5カード", { cost: 5 })
reg(D.cost6, "テストコスト6カード", { cost: 6 })
reg(D.summonDraw, "テスト召喚時ドロー", {
    effects: [{ id: `${D.summonDraw}-e1`, kind: "triggered", trigger: "onSummon", levels: [1, 2, 3], optional: false, action: { type: "draw", count: 1 } }],
})
const destroyerFx = (id: string): CardData["effects"] => [
    {
        id: `${id}-e1`,
        kind: "triggered",
        trigger: "onSummon",
        levels: [1, 2, 3],
        optional: false,
        action: { type: "destroy", count: 1, filter: { maxBp: 5000, kinds: ["spirit"] } },
    },
]
reg(D.koudoDestroyer, "テスト光導破壊スピリット", { family: ["光導"], colors: ["red"], effects: destroyerFx(D.koudoDestroyer) })
reg(D.plainDestroyer, "テスト非光導破壊スピリット", { colors: ["red"], effects: destroyerFx(D.plainDestroyer) })
reg(D.plain, "テスト無関係スピリット", {})

console.log("=== 前提: カードの機械確認 ===")
{
    const expect: [string, string, string, number, number][] = [
        [C032, "［学園制服］リヴィー・ラ・フォーレム", "spirit", 6, 2],
        [C033, "スターフェス リストバンド", "brave", 3, 2],
        [C034, "コンサートライト", "brave", 3, 1],
        [A001, "［ピオニーマーチングコーデ］七倉小春", "spirit", 3, 2],
        [A002, "［ブルーマーチングコーデ］桜庭ローラ", "spirit", 3, 2],
        [A003, "［ライムマーチングコーデ］早乙女あこ", "spirit", 3, 2],
        [A004, "［ライラックマーチングコーデ］香澄真昼", "spirit", 3, 2],
        [A012, "［サマーナイトムーンコーデ］神崎美月", "spirit", 6, 4],
        [A017, "クリスマスの斧", "brave", 4, 1],
        [S001, "水瓶竜アクエリジャードラゴン", "spirit", 4, 3],
        [S002, "甲冑双魚ピスケ・オステウス", "spirit", 5, 3],
        [S003, "蟹甲竜キャンサードラゴン", "spirit", 3, 3],
    ]
    for (const [id, name, type, cost, fx] of expect) {
        const c = getCard(id)
        assert(c.name === name && c.type === type && c.cost === cost && c.effects.length === fx, `${id}は${name}（${type}・コスト${cost}・${fx}エントリ）`)
    }
    assert(getCard(C032).family.includes("制服") && getCard(C032).team?.includes("CoZ12") === true, "BSC35-032は制服・CoZ12")
    assert(getCard(A001).family.join() === "星麗,詩姫,衣装", "BSC35-A001は星麗/詩姫/衣装")
    assert(getCard(S001).family.includes("光導") && getCard(S002).family.includes("光導") && getCard(S003).family.includes("光導"), "SD49-001/002/003は光導")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attach(s: GameState, pid: PlayerId, host: ReturnType<typeof put>, braveCardId: string) {
    const brave = createInstance(braveCardId, s.turn, 0)
    host.braveRefs = [...(host.braveRefs ?? []), { instanceId: brave.instanceId, slot: "single" as const }]
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
    return brave
}

function summon(s: GameState, pid: PlayerId, cardId: string, level = 1) {
    s.players[pid].hand = [cardId]
    const err = handleAction(s, pid, { type: "summon", handIndex: 0, level })
    assert(err === null, `${getCard(cardId).name}を召喚できる（err=${err}）`)
    const inst = [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].filter((i) => i.cardId === cardId).at(-1)
    assert(inst !== undefined, `${getCard(cardId).name}がフィールドに出る`)
    return inst!
}

function answer(s: GameState, action: GameAction): void {
    const pc = s.pendingChoice
    assert(pc !== null, "選択待ちがある")
    const err = handleAction(s, pc!.pid, action)
    assert(err === null, `選択応答が通る（${pc!.prompt} / err=${err}）`)
}
function accept(s: GameState): void {
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option" && (pc.options?.length ?? 0) >= 1, `確認の選択肢が出る（${pc?.prompt}）`)
    answer(s, { type: "resolveChoice", option: pc!.options![0]! })
}
function decline(s: GameState): void {
    assert(s.pendingChoice !== null, "断る選択待ちがある")
    answer(s, { type: "resolveChoice" })
}
// A002-e1 の「リザーブからコア1個を置く」選択に答える（確認→対象→完了）
function payReviveCore(s: GameState, inst: { instanceId: string }): void {
    for (let i = 0; i < 5 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") accept(s)
        else if (pc.kind === "target" && pc.candidates.includes(inst.instanceId)) answer(s, { type: "resolveChoice", instanceId: inst.instanceId })
        else decline(s)
    }
    assert(s.pendingChoice === null, "残るためのコア配置の選択が解消する")
}
function attack(s: GameState, pid: PlayerId, inst: ReturnType<typeof put>): void {
    s.phase = "attack"
    s.turnPlayer = pid
    const err = handleAction(s, pid, { type: "attack", instanceId: inst.instanceId })
    assert(err === null, `${getCard(inst.cardId).name}がアタックできる（err=${err}）`)
}
function onField(s: GameState, pid: PlayerId, inst: { instanceId: string }): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.combinedBraves].some((i) => i.instanceId === inst.instanceId)
}

// ───────────────────────── BSC35-032 ─────────────────────────
console.log("=== 1. BSC35-032-e1 召喚時：6枚オープンしCoZ12スピリットすべてを手札へ、残りはデッキの下 ===")
{
    const s = game("032e1")
    s.players.p1.deck = [D.coz, VANILLA, D.cozBrave, D.coz, D.plain, VANILLA, D.cost6, ...Array.from({ length: 33 }, () => VANILLA)]
    summon(s, "p1", C032)
    assert(s.players.p1.hand.filter((c) => c === D.coz).length === 2, "CoZ12スピリット2枚すべてが手札に入る")
    assert(!s.players.p1.hand.includes(D.cozBrave), "CoZ12でもブレイヴは手札に入らない（スピリットカードのみ）")
    assert(s.players.p1.deck.length === 38 && s.players.p1.deck[0] === D.cost6, "オープンしなかった7枚目がデッキの上に残る")
    assert(s.players.p1.deck.slice(-4).sort().join() === [VANILLA, VANILLA, D.cozBrave, D.plain].sort().join(), "残った4枚はデッキの下に戻る")
}
console.log("=== 2. BSC35-032-e1 動かない：CoZ12スピリットが無い／断る／ゲームに1回（同名） ===")
{
    const s = game("032e1-none")
    s.players.p1.deck = [VANILLA, D.plain, D.cozBrave, VANILLA, D.plain, VANILLA, D.cost6, ...Array.from({ length: 33 }, () => VANILLA)]
    summon(s, "p1", C032)
    assert(s.players.p1.hand.length === 0 && s.players.p1.deck.length === 40 && s.players.p1.deck[0] === D.cost6, "合うカードが無ければ手札に加わらず6枚とも下へ")

    const s2 = game("032e1-decline", true)
    s2.players.p1.deck = [D.coz, ...Array.from({ length: 39 }, () => VANILLA)]
    summon(s2, "p1", C032)
    decline(s2)
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.deck[0] === D.coz && s2.players.p1.deck.length === 40, "オープンできるを断るとデッキはそのまま")

    const s3 = game("032e1-once")
    s3.players.p1.deck = [D.coz, ...Array.from({ length: 39 }, () => VANILLA)]
    summon(s3, "p1", C032)
    assert(s3.players.p1.hand.includes(D.coz), "1回目はCoZ12を手札に加える")
    s3.players.p1.hand = []
    s3.players.p1.deck = [D.coz, ...Array.from({ length: 39 }, () => VANILLA)]
    summon(s3, "p1", C032)
    assert(s3.players.p1.hand.length === 0 && s3.players.p1.deck[0] === D.coz, "同名2回目の召喚ではゲームに1回のためオープンしない")
}
console.log("=== 3. BSC35-032-e2 アタック時Lv2：自身を手札に戻し、制服でないリヴィーを無償召喚 ===")
{
    const s = game("032e2", true)
    const me = put(s, "p1", C032, 2)
    s.players.p1.hand = [D.rivie, D.rivie2]
    const reserveBefore = s.players.p1.reserve
    attack(s, "p1", me)
    accept(s) // 戻すことで召喚する確認
    // 手札の選択（2枚目を選ぶ）
    if (s.pendingChoice?.kind === "card") {
        const idx = s.pendingChoice.cardIndices?.find((i) => s.players.p1.hand[i] === D.rivie2)
        assert(idx !== undefined, "手札のリヴィー2枚が候補に出る")
        answer(s, { type: "resolveChoice", cardIndex: idx! })
    }
    answerCoreLevel(s, "p1")
    assert(s.pendingChoice === null, "選択がすべて解消する")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === D.rivie2), "選んだリヴィーが召喚される")
    assert(s.players.p1.hand.includes(C032) && s.players.p1.hand.includes(D.rivie), "自身は手札に戻り、選ばなかったリヴィーは手札に残る")
    assert(s.players.p1.reserve === reserveBefore + 1, "召喚コストは支払わない（戻った自身のコア2個がリザーブへ、維持コア1個を置くので差し引き+1）")
}
console.log("=== 4. BSC35-032-e2 動かない：Lv1／手札が制服リヴィーだけ／断る ===")
{
    const s = game("032e2-lv1")
    const me = put(s, "p1", C032, 1)
    s.players.p1.hand = [D.rivie]
    attack(s, "p1", me)
    assert(onField(s, "p1", me) && s.players.p1.hand.join() === D.rivie, "Lv1ではアタックしても入れ替わらない")

    const s2 = game("032e2-seifuku")
    const me2 = put(s2, "p1", C032, 2)
    s2.players.p1.hand = [C032]
    attack(s2, "p1", me2)
    assert(onField(s2, "p1", me2) && s2.players.p1.hand.join() === C032, "手札が系統：制服のリヴィーだけなら戻して召喚できない")

    const s3 = game("032e2-decline", true)
    const me3 = put(s3, "p1", C032, 2)
    s3.players.p1.hand = [D.rivie]
    attack(s3, "p1", me3)
    decline(s3)
    assert(onField(s3, "p1", me3) && s3.players.p1.hand.join() === D.rivie, "確認を断ると自身はフィールドに残る")
}

// ───────────────────────── BSC35-033 ─────────────────────────
console.log("=== 5. BSC35-033-e1 召喚時：1枚オープンし黄1色なら手札へ ===")
{
    const s = game("033e1-yellow")
    s.players.p1.deck = [D.yellow, ...Array.from({ length: 39 }, () => VANILLA)]
    summon(s, "p1", C033)
    assert(s.players.p1.hand.join() === D.yellow && s.players.p1.deck.length === 39, "黄1色のカードは手札に加わる")

    const s2 = game("033e1-red")
    s2.players.p1.deck = [VANILLA, D.cost6, ...Array.from({ length: 38 }, () => VANILLA)]
    summon(s2, "p1", C033)
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.deck[0] === D.cost6 && s2.players.p1.deck.at(-1) === VANILLA, "赤のカードは手札に加わらずデッキの下へ")

    const s3 = game("033e1-multicolor")
    s3.players.p1.deck = [D.yellowRed, D.cost6, ...Array.from({ length: 38 }, () => VANILLA)]
    summon(s3, "p1", C033)
    assert(s3.players.p1.hand.length === 0 && s3.players.p1.deck.at(-1) === D.yellowRed, "黄赤2色は黄1色ではないのでデッキの下へ")

    const s4 = game("033e1-decline", true)
    s4.players.p1.deck = [D.yellow, ...Array.from({ length: 39 }, () => VANILLA)]
    summon(s4, "p1", C033)
    decline(s4)
    assert(s4.players.p1.hand.length === 0 && s4.players.p1.deck[0] === D.yellow, "オープンできるを断るとデッキはそのまま")
}
console.log("=== 6. BSC35-033 合体条件：星麗に直接合体でき、星麗でないスピリットには合体できない ===")
{
    const s = game("033-combine")
    const host = put(s, "p1", D.seirei5, 1)
    s.players.p1.hand = [C033]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(err === null && s.players.p1.field.combinedBraves.some((b) => b.cardId === C033), `星麗スピリットに直接合体して召喚できる（err=${err}）`)

    const s2 = game("033-combine-ng")
    const host2 = put(s2, "p1", D.plain, 1)
    s2.players.p1.hand = [C033]
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host2.instanceId })
    assert(err2 !== null && s2.players.p1.field.combinedBraves.length === 0, "星麗でないスピリットには合体できない")
}
console.log("=== 7. BSC35-033-e2 合体中：コスト5以下の相手スピリットからブロックされない（コスト6は可） ===")
{
    const s = game("033e2")
    const host = put(s, "p1", D.seirei5, 1)
    attach(s, "p1", host, C033)
    const blocker5 = put(s, "p2", D.cost5, 1)
    const blocker6 = put(s, "p2", D.cost6, 1)
    attack(s, "p1", host)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const err5 = declareBlock(s, "p2", blocker5.instanceId)
    assert(err5 !== null, `コスト5の相手スピリットはブロックできない（err=${err5}）`)
    const err6 = declareBlock(s, "p2", blocker6.instanceId)
    assert(err6 === null, `コスト6の相手スピリットはブロックできる（err=${err6}）`)

    const s2 = game("033e2-uncombined")
    const host2 = put(s2, "p1", D.seirei5, 1)
    const blocker = put(s2, "p2", D.cost5, 1)
    attack(s2, "p1", host2)
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    assert(declareBlock(s2, "p2", blocker.instanceId) === null, "合体していなければコスト5でもブロックできる")
}

// ───────────────────────── BSC35-034 ─────────────────────────
console.log("=== 8. BSC35-034 合体条件：詩姫に直接合体でき、詩姫でないスピリットには合体できない ===")
{
    const s = game("034-combine")
    const host = put(s, "p1", D.shiki, 1)
    s.players.p1.hand = [C034]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(err === null && s.players.p1.field.combinedBraves.some((b) => b.cardId === C034), `詩姫スピリットに直接合体できる（err=${err}）`)

    const s2 = game("034-combine-ng")
    const host2 = put(s2, "p1", D.plain, 1)
    s2.players.p1.hand = [C034]
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host2.instanceId })
    assert(err2 !== null && s2.players.p1.field.combinedBraves.length === 0, "詩姫でないスピリットには合体できない")
}
console.log("=== 9. BSC35-034-e1 合体中フラッシュ：自身を疲労させバトル中の味方BP+5000、バトル終了時に回復できる ===")
{
    const s = game("034e1", true)
    const host = put(s, "p1", D.shiki, 1)
    const brave = attach(s, "p1", host, C034)
    const attacker = put(s, "p1", D.plain, 1)
    const bpBefore = effectiveBp(s, "p1", attacker)
    attack(s, "p1", attacker)
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BSC35-034-e1" })
    assert(err === null, `フラッシュで起動できる（err=${err}）`)
    if (s.pendingChoice) answer(s, { type: "resolveChoice", instanceId: attacker.instanceId })
    assert(host.isRested, "コストとして合体スピリットが疲労する")
    assert(effectiveBp(s, "p1", attacker) === bpBefore + 5000, "バトルしている自分のスピリットがBP+5000される")
    // ターンに1回：もう一度は起動できない
    handleAction(s, "p2", { type: "pass" })
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BSC35-034-e1" })
    assert(err2 !== null, "ターンに1回のため2回目は起動できない")
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    const lifeErr = handleAction(s, "p2", { type: "takeLife" })
    assert(lifeErr === null, `ライフで受ける（err=${lifeErr}）`)
    accept(s) // バトル終了時に回復できる
    assert(!host.isRested, "バトル終了時に回復を選ぶと回復する")
    assert(effectiveBp(s, "p1", attacker) === bpBefore, "BP+5000はそのバトルの間だけ")
}
console.log("=== 10. BSC35-034-e1 回復を断る／相手のアタックステップでも使える ===")
{
    const s = game("034e1-decline-refresh", true)
    const host = put(s, "p1", D.shiki, 1)
    const brave = attach(s, "p1", host, C034)
    const attacker = put(s, "p1", D.plain, 1)
    attack(s, "p1", attacker)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BSC35-034-e1" })
    if (s.pendingChoice) answer(s, { type: "resolveChoice", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    decline(s)
    assert(host.isRested, "回復できるを断ると疲労のまま")

    // 相手のアタックステップ：自分のブロッカーをBP+5000
    const s2 = game("034e1-opp-turn")
    const host2 = put(s2, "p1", D.shiki, 1)
    const brave2 = attach(s2, "p1", host2, C034)
    const blocker = put(s2, "p1", D.plain, 1)
    const oppAttacker = put(s2, "p2", D.bp6000, 1)
    const bpBefore = effectiveBp(s2, "p1", blocker)
    attack(s2, "p2", oppAttacker)
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "pass" })
    assert(declareBlock(s2, "p1", blocker.instanceId) === null, "ブロックできる")
    const err = handleAction(s2, "p1", { type: "activateAbility", instanceId: brave2.instanceId, effectId: "BSC35-034-e1" })
    assert(err === null, `相手のアタックステップのフラッシュでも起動できる（err=${err}）`)
    assert(host2.isRested && effectiveBp(s2, "p1", blocker) === bpBefore + 5000, "ブロッカーがBP+5000される")
}
console.log("=== 11. BSC35-034-e1 動かない：バトル外／合体スピリットが疲労済み ===")
{
    const s = game("034e1-main")
    const host = put(s, "p1", D.shiki, 1)
    const brave = attach(s, "p1", host, C034)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BSC35-034-e1" })
    assert(err !== null && !host.isRested, "メインステップ（バトル外）では起動できない")

    const s2 = game("034e1-rested")
    const host2 = put(s2, "p1", D.shiki, 1)
    const brave2 = attach(s2, "p1", host2, C034)
    host2.isRested = true
    const attacker = put(s2, "p1", D.plain, 1)
    const bpBefore = effectiveBp(s2, "p1", attacker)
    attack(s2, "p1", attacker)
    handleAction(s2, "p2", { type: "pass" })
    const err2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: brave2.instanceId, effectId: "BSC35-034-e1" })
    assert(err2 !== null && effectiveBp(s2, "p1", attacker) === bpBefore, "疲労済みでは疲労コストを払えず起動できない")
}

// ───────────────────────── BSC35-A001 ─────────────────────────
console.log("=== 12. BSC35-A001-e1 召喚時：3枚オープンし星麗かつ衣装のスピリット1枚を手札へ、残りは破棄 ===")
{
    const s = game("a001e1", true)
    s.players.p1.deck = [D.march, D.yume, A001, D.cost6, ...Array.from({ length: 36 }, () => VANILLA)]
    summon(s, "p1", A001)
    accept(s) // オープンできる
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardIndices?.length === 2, "星麗かつ衣装の2枚が手札に加える候補に出る（同名は出ない）")
    answer(s, { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![1]! })
    assert(s.players.p1.hand.join() === D.yume, "選んだ星麗かつ衣装のスピリットが手札に入る")
    assert(s.players.p1.trashCards.includes(A001) && s.players.p1.trashCards.includes(D.march), "残ったカードは破棄される")
    assert(s.players.p1.deck[0] === D.cost6, "オープンしなかった4枚目がデッキの上に残る")
}
console.log("=== 13. BSC35-A001-e1 動かない：同名・星麗のみ・衣装のみしか無い／断る ===")
{
    const s = game("a001e1-none")
    // A001自身（同名）／星麗のみ／衣装のみ
    reg("TEST-9903-SEIREI-ONLY", "テスト星麗のみ", { family: ["星麗"] })
    reg("TEST-9903-ISHOU-ONLY", "テスト衣装のみ", { family: ["衣装"] })
    s.players.p1.deck = [A001, "TEST-9903-SEIREI-ONLY", "TEST-9903-ISHOU-ONLY", D.cost6, ...Array.from({ length: 36 }, () => VANILLA)]
    summon(s, "p1", A001)
    assert(s.players.p1.hand.length === 0, "同名・系統が片方だけのカードは手札に入らない")
    assert(s.players.p1.trashCards.length === 3 && s.players.p1.deck[0] === D.cost6, "オープンした3枚はすべて破棄される")
    CARD_DB.delete("TEST-9903-SEIREI-ONLY")
    CARD_DB.delete("TEST-9903-ISHOU-ONLY")

    const s2 = game("a001e1-decline", true)
    s2.players.p1.deck = [D.march, ...Array.from({ length: 39 }, () => VANILLA)]
    summon(s2, "p1", A001)
    decline(s2)
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.deck[0] === D.march && s2.players.p1.trashCards.length === 0, "オープンできるを断ると何も起きない")
}
console.log("=== 14. BSC35-A001-e2 Lv2：マーチング／虹野ゆめの自分のスピリットのコアは相手の効果で3個より少なくならない ===")
{
    const s = game("a001e2")
    put(s, "p1", A001, 2)
    const march = put(s, "p1", D.march, 5)
    const yume = put(s, "p1", D.yume, 4)
    const src = put(s, "p2", D.plain, 1)
    const reserveBefore = s.players.p1.reserve
    resolveAction(s, "p2", src, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 3, filter: { nameContains: "テストマーチング" } })
    assert(march.cores === 3, `マーチングのコアは3個で止まる（実際${march.cores}）`)
    assert(s.players.p1.reserve === reserveBefore + 2, "取り除けた2個だけリザーブへ置かれる")
    resolveAction(s, "p2", src, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 3, filter: { nameContains: "虹野ゆめ" } })
    assert(yume.cores === 3, "虹野ゆめのコアも3個で止まる")

    // Lv1では下限が無い
    const s2 = game("a001e2-lv1")
    put(s2, "p1", A001, 1)
    const march2 = put(s2, "p1", D.march, 5)
    const src2 = put(s2, "p2", D.plain, 1)
    resolveAction(s2, "p2", src2, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 3, filter: { nameContains: "テストマーチング" } })
    assert(march2.cores === 2, "Lv1ではコアは3個より少なくなる")

    // 名前に含まないスピリット／自分の効果では下限が無い
    const s3 = game("a001e2-plain")
    put(s3, "p1", A001, 2)
    const plain = put(s3, "p1", D.plain, 5)
    const march3 = put(s3, "p1", D.march, 5)
    const src3 = put(s3, "p2", D.plain, 1)
    resolveAction(s3, "p2", src3, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 3, filter: { nameContains: "無関係" } })
    assert(plain.cores === 2, "名前にマーチング／虹野ゆめを含まないスピリットには下限が無い")
    resolveAction(s3, "p1", null, { type: "removeCores", side: "own", from: ["spirit"], to: "reserve", count: 3, filter: { nameContains: "テストマーチング" } })
    assert(march3.cores === 2, "自分の効果で取り除くときは下限が無い")
}

// ───────────────────────── BSC35-A002 ─────────────────────────
console.log("=== 15. BSC35-A002-e1 相手の効果でフィールドを離れるとき：リザーブからコア1個を置いて疲労状態で残る ===")
{
    const s = game("a002e1-destroy", true)
    const me = put(s, "p1", A002, 1)
    const src = put(s, "p2", D.plain, 1)
    const reserveBefore = s.players.p1.reserve
    resolveAction(s, "p2", src, { type: "destroy", count: 1, filter: { nameContains: "桜庭ローラ" } })
    payReviveCore(s, me)
    assert(onField(s, "p1", me) && me.isRested, "相手の破壊効果を受けても疲労状態でフィールドに残る")
    assert(me.cores === 2 && s.players.p1.reserve === reserveBefore - 1, "リザーブからコア1個がこのスピリットに置かれる")

    const s2 = game("a002e1-bounce", true)
    const me2 = put(s2, "p1", A002, 1)
    const src2 = put(s2, "p2", D.plain, 1)
    resolveAction(s2, "p2", src2, { type: "return", to: "hand", count: 1, filter: { nameContains: "桜庭ローラ" } })
    payReviveCore(s2, me2)
    assert(onField(s2, "p1", me2) && me2.isRested && !s2.players.p1.hand.includes(A002), "相手の効果で手札に戻るときも残れる")
    assert(me2.cores === 2 && s2.players.p1.reserve === 19, "手札に戻るときはリザーブからコア1個が置かれる")

    const s3 = game("a002e1-vanish", true)
    const me3 = put(s3, "p1", A002, 1)
    const src3 = put(s3, "p2", D.plain, 1)
    resolveAction(s3, "p2", src3, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 1, filter: { nameContains: "桜庭ローラ" } })
    payReviveCore(s3, me3)
    assert(onField(s3, "p1", me3) && me3.isRested && me3.cores === 1, "相手の効果でコアが無くなって消滅するときも残れる")

    const s4 = game("a002e1-deck", true)
    const me4 = put(s4, "p1", A002, 1)
    const src4 = put(s4, "p2", D.plain, 1)
    resolveAction(s4, "p2", src4, { type: "return", to: "deckBottom", count: 1, filter: { nameContains: "桜庭ローラ" } })
    payReviveCore(s4, me4)
    assert(onField(s4, "p1", me4) && me4.isRested && me4.cores === 2, "相手の効果でデッキに戻るときも残れる")
    assert(!s4.players.p1.deck.includes(A002), "デッキには戻らない")

    // 同名2体で片方だけ離れるとき、確認は離れる本人の分1回だけ（離れない方の分は出ない）
    const s5 = game("a002e1-samename", true)
    const me5 = put(s5, "p1", A002, 1)
    const other5 = put(s5, "p1", A002, 1)
    const src5 = put(s5, "p2", D.plain, 1)
    resolveAction(s5, "p2", src5, { type: "destroy", count: 1, filter: { nameContains: "桜庭ローラ" } })
    assert(s5.pendingChoice?.kind === "target", "破壊対象の選択が出る")
    answer(s5, { type: "resolveChoice", instanceId: me5.instanceId })
    assert(s5.pendingChoice?.kind === "option", "残るかの確認が出る")
    accept(s5)
    assert(s5.pendingChoice === null, "確認は1回だけで、離れない同名の分は出ない")
    assert(onField(s5, "p1", me5) && me5.isRested && me5.cores === 2, "離れる本人が疲労状態で残る")
    assert(onField(s5, "p1", other5) && !other5.isRested && other5.cores === 1, "離れない同名はそのまま")
}
console.log("=== 16. BSC35-A002-e1 動かない：断る／自分の効果／リザーブにコアが無い ===")
{
    const s = game("a002e1-decline", true)
    const me = put(s, "p1", A002, 1)
    const src = put(s, "p2", D.plain, 1)
    resolveAction(s, "p2", src, { type: "destroy", count: 1, filter: { nameContains: "桜庭ローラ" } })
    decline(s)
    assert(!onField(s, "p1", me) && s.players.p1.trashCards.includes(A002), "残ることを断ると破壊される")

    const s2 = game("a002e1-own")
    const me2 = put(s2, "p1", A002, 1)
    resolveAction(s2, "p1", null, { type: "destroy", count: 1, side: "own", filter: { nameContains: "桜庭ローラ" } })
    assert(!onField(s2, "p1", me2), "自分の効果で破壊されるときは残れない")

    const s3 = game("a002e1-nocore")
    const me3 = put(s3, "p1", A002, 1)
    s3.players.p1.reserve = 0
    const src3 = put(s3, "p2", D.plain, 1)
    resolveAction(s3, "p2", src3, { type: "destroy", count: 1, filter: { nameContains: "桜庭ローラ" } })
    assert(!onField(s3, "p1", me3), "リザーブにコアが無ければ払えず破壊される")
}
console.log("=== 17. BSC35-A002-e2 Lv2：マーチング／虹野ゆめの自分のスピリットは相手の効果で手札／デッキに戻らない ===")
{
    const s = game("a002e2")
    put(s, "p1", A002, 2)
    const march = put(s, "p1", D.march, 1)
    const yume = put(s, "p1", D.yume, 1)
    const plain = put(s, "p1", D.plain, 1)
    const src = put(s, "p2", D.plain, 1)
    resolveAction(s, "p2", src, { type: "return", to: "hand", count: 1, filter: { nameContains: "テストマーチング" } })
    assert(onField(s, "p1", march) && !s.players.p1.hand.includes(D.march), "マーチングは相手の効果で手札に戻らない")
    resolveAction(s, "p2", src, { type: "return", to: "deckBottom", count: 1, filter: { nameContains: "虹野ゆめ" } })
    assert(onField(s, "p1", yume), "虹野ゆめは相手の効果でデッキに戻らない")
    resolveAction(s, "p2", src, { type: "return", to: "hand", count: 1, filter: { nameContains: "無関係" } })
    assert(!onField(s, "p1", plain) && s.players.p1.hand.includes(D.plain), "名前に含まないスピリットは手札に戻る")

    const s2 = game("a002e2-lv1")
    put(s2, "p1", A002, 1)
    const march2 = put(s2, "p1", D.march, 1)
    const src2 = put(s2, "p2", D.plain, 1)
    resolveAction(s2, "p2", src2, { type: "return", to: "hand", count: 1, filter: { nameContains: "テストマーチング" } })
    assert(!onField(s2, "p1", march2) && s2.players.p1.hand.includes(D.march), "Lv1ではマーチングも手札に戻る")

    const s3 = game("a002e2-own")
    put(s3, "p1", A002, 2)
    const march3 = put(s3, "p1", D.march, 1)
    resolveAction(s3, "p1", null, { type: "return", to: "hand", count: 1, side: "own", filter: { nameContains: "テストマーチング" } })
    assert(!onField(s3, "p1", march3) && s3.players.p1.hand.includes(D.march), "自分の効果では手札に戻る")
}

// ───────────────────────── BSC35-A003 ─────────────────────────
console.log("=== 18. BSC35-A003-e1 召喚時：トラッシュのマーチング／虹野ゆめ（同名以外）1枚を手札に戻す ===")
{
    const s = game("a003e1", true)
    s.players.p1.trashCards = [A003, D.march, D.yume, VANILLA]
    summon(s, "p1", A003)
    assert(s.pendingChoice?.kind === "card", "トラッシュから戻すカードの選択が出る")
    const idx = s.pendingChoice!.cardIndices?.find((i) => s.players.p1.trashCards[i] === D.yume)
    assert(idx !== undefined, "マーチングと虹野ゆめが候補に出る")
    assert(!s.pendingChoice!.cardIndices?.some((i) => s.players.p1.trashCards[i] === A003), "同名カードは候補に出ない")
    answer(s, { type: "resolveChoice", cardIndex: idx! })
    assert(s.players.p1.hand.join() === D.yume, "選んだ虹野ゆめが手札に戻る")
    assert(s.players.p1.trashCards.includes(D.march) && s.players.p1.trashCards.includes(A003), "選ばなかったカードはトラッシュに残る")
}
console.log("=== 19. BSC35-A003-e1 動かない：トラッシュに同名と無関係なカードしか無い ===")
{
    const s = game("a003e1-none")
    s.players.p1.trashCards = [A003, VANILLA]
    summon(s, "p1", A003)
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.length === 2, "合うカードが無ければ手札に戻らない")
}
console.log("=== 20. BSC35-A003-e2 Lv2相手のターン：星麗の自分のスピリットすべてBP+2000 ===")
{
    const s = game("a003e2")
    const me = put(s, "p1", A003, 2)
    const seirei = put(s, "p1", D.seirei5, 1)
    const plain = put(s, "p1", D.plain, 1)
    const oppSeirei = put(s, "p2", D.seirei5, 1)
    assert(effectiveBp(s, "p1", seirei) === 3000, "自分のターンではBPは上がらない")
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(effectiveBp(s, "p1", seirei) === 5000, "相手のターンでは星麗の味方がBP+2000")
    assert(effectiveBp(s, "p1", me) === 7000, "自身（星麗）もBP+2000")
    assert(effectiveBp(s, "p1", plain) === 3000, "星麗でない味方は上がらない")
    assert(effectiveBp(s, "p2", oppSeirei) === 3000, "相手の星麗は上がらない")

    const s2 = game("a003e2-lv1")
    put(s2, "p1", A003, 1)
    const seirei2 = put(s2, "p1", D.seirei5, 1)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    assert(effectiveBp(s2, "p1", seirei2) === 3000, "Lv1では相手のターンでも上がらない")
}

// ───────────────────────── BSC35-A004 ─────────────────────────
console.log("=== 21. BSC35-A004-e1：マーチング／虹野ゆめの自分のスピリット1体につきBP+2000 ===")
{
    const s = game("a004e1")
    const me = put(s, "p1", A004, 1)
    assert(effectiveBp(s, "p1", me) === 6000, "自身1体分でBP4000+2000")
    put(s, "p1", D.march, 1)
    put(s, "p1", D.yume, 1)
    put(s, "p1", D.plain, 1)
    put(s, "p2", D.march, 1)
    assert(effectiveBp(s, "p1", me) === 10000, "自分のマーチング2体＋自身でBP+6000（無関係と相手のは数えない）")
}
console.log("=== 22. BSC35-A004-e2 Lv2メイン起動：デッキ上1枚破棄することで相手スピリットのコア1個を相手リザーブへ ===")
{
    const s = game("a004e2", true)
    const me = put(s, "p1", A004, 3)
    const oppA = put(s, "p2", D.plain, 2)
    const oppB = put(s, "p2", D.cost5, 2)
    s.players.p1.deck = [D.cost6, ...Array.from({ length: 39 }, () => VANILLA)]
    const oppReserveBefore = s.players.p2.reserve
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC35-A004-e2" })
    assert(err === null, `メインステップで起動できる（err=${err}）`)
    if (s.pendingChoice?.kind === "option") accept(s) // 破棄する確認
    if (s.pendingChoice?.kind === "target") {
        assert(s.pendingChoice.candidates.includes(oppA.instanceId) && s.pendingChoice.candidates.includes(oppB.instanceId), "相手スピリットが対象候補に出る")
        answer(s, { type: "resolveChoice", instanceId: oppB.instanceId })
    }
    assert(s.players.p1.trashCards.includes(D.cost6) && s.players.p1.deck.length === 39, "デッキの上1枚が破棄される")
    assert(oppB.cores === 1 && oppA.cores === 2, "選んだ相手スピリットのコア1個が取り除かれる")
    assert(s.players.p2.reserve === oppReserveBefore + 1, "コアは相手のリザーブに置かれる")
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC35-A004-e2" })
    assert(err2 !== null, "ターンに1回のため2回目は起動できない")
}
console.log("=== 23. BSC35-A004-e2 動かない：Lv1／相手スピリットが居ない ===")
{
    const s = game("a004e2-lv1")
    const me = put(s, "p1", A004, 1)
    put(s, "p2", D.plain, 2)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC35-A004-e2" })
    assert(err !== null && s.players.p1.deck.length === 40, "Lv1では起動できない")

    const s2 = game("a004e2-no-target")
    const me2 = put(s2, "p1", A004, 3)
    const err2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BSC35-A004-e2" })
    assert(err2 !== null && s2.players.p1.deck.length === 40 && s2.players.p1.trashCards.length === 0, "相手スピリットが居なければ破棄コストも払えない")

    const s3 = game("a004e2-deck-empty")
    const me3 = put(s3, "p1", A004, 3)
    const opp3 = put(s3, "p2", D.plain, 2)
    s3.players.p1.deck = []
    const err3 = handleAction(s3, "p1", { type: "activateAbility", instanceId: me3.instanceId, effectId: "BSC35-A004-e2" })
    assert(err3 !== null && opp3.cores === 2, "デッキが無ければ破棄コストを払えず起動できない")
}

// ───────────────────────── BSC35-A012 ─────────────────────────
console.log("=== 24. BSC35-A012-e1 バースト（相手の召喚時発揮後）：Lv1/Lv2の相手スピリットはこのターンアタックできず、無償召喚 ===")
{
    const s = game("a012e1", true)
    placeBurst(s, "p1", A012)
    const oppLv2 = put(s, "p2", D.plain, 2)
    const oppLv3 = put(s, "p2", D.seirei5, 4)
    s.turnPlayer = "p2"
    const reserveBefore = s.players.p1.reserve
    summon(s, "p2", D.summonDraw)
    assert(s.pendingChoice?.pid === "p1", "相手の召喚時効果の発揮後にバースト発動の確認が出る")
    accept(s)
    answerCoreLevel(s, "p1") // 無償召喚で置くコアの数
    const me = s.players.p1.field.spirits.find((i) => i.cardId === A012)
    assert(me !== undefined, "バースト効果発揮後にコストを支払わずに召喚される")
    assert(s.players.p1.reserve === reserveBefore - 1, "召喚コストは支払わず維持コア1個だけ置く")
    // e2も発揮され、相手スピリットすべてのコアが1個ずつ減っている
    assert(oppLv2.cores === 1 && oppLv3.cores === 3, "召喚時効果で相手スピリットのコアが1個ずつ相手リザーブへ")
    s.phase = "attack"
    const errLv = handleAction(s, "p2", { type: "attack", instanceId: oppLv2.instanceId })
    assert(errLv !== null, `Lv1になった相手スピリットはこのターンアタックできない（err=${errLv}）`)
    const errLv3 = handleAction(s, "p2", { type: "attack", instanceId: oppLv3.instanceId })
    assert(errLv3 === null, `Lv3の相手スピリットはアタックできる（err=${errLv3}）`)
}
console.log("=== 25. BSC35-A012-e1 動かない：バーストを断る／相手の召喚に召喚時効果が無い／自分の召喚時 ===")
{
    const s = game("a012e1-decline", true)
    placeBurst(s, "p1", A012)
    const opp = put(s, "p2", D.plain, 2)
    s.turnPlayer = "p2"
    summon(s, "p2", D.summonDraw)
    decline(s)
    assert(!s.players.p1.field.spirits.some((i) => i.cardId === A012), "バーストを断ると召喚されない")
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId }) === null, "断れば相手スピリットはアタックできる")

    const s2 = game("a012e1-no-summon-effect", true)
    placeBurst(s2, "p1", A012)
    s2.turnPlayer = "p2"
    summon(s2, "p2", D.plain)
    assert(s2.pendingChoice === null && !s2.players.p1.field.spirits.some((i) => i.cardId === A012), "召喚時効果が発揮されなければバーストは発動しない")

    const s3 = game("a012e1-own-summon", true)
    placeBurst(s3, "p1", A012)
    summon(s3, "p1", D.summonDraw)
    assert(s3.pendingChoice === null && !s3.players.p1.field.spirits.some((i) => i.cardId === A012), "自分の召喚時効果では発動しない")
}
console.log("=== 26. BSC35-A012-e2 召喚時：相手のスピリットすべてのコア1個ずつを相手リザーブへ ===")
{
    const s = game("a012e2")
    const oppA = put(s, "p2", D.plain, 3)
    const oppB = put(s, "p2", D.cost5, 2)
    const oppUlt = put(s, "p2", D.ult10000, 2)
    const ally = put(s, "p1", D.plain, 2)
    const oppReserveBefore = s.players.p2.reserve
    summon(s, "p1", A012)
    assert(oppA.cores === 2 && oppB.cores === 1, "相手スピリットすべてのコアが1個ずつ減る")
    assert(oppUlt.cores === 2, "相手アルティメットのコアは減らない")
    assert(ally.cores === 2, "自分のスピリットのコアは減らない")
    assert(s.players.p2.reserve === oppReserveBefore + 2, "コアは相手のリザーブに置かれる")

    const s2 = game("a012e2-none")
    summon(s2, "p1", A012)
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === A012), "相手スピリットが居なくても召喚できる")
}
console.log("=== 27. BSC35-A012-e3a Lv2アタック時：トラッシュのソウルコアを夏樹みくるに置く ===")
{
    const s = game("a012e3a", true)
    enableSoulCore(s, { zone: "trash" })
    const me = put(s, "p1", A012, 2)
    const mikuru = put(s, "p1", D.mikuru, 1)
    const mikuru2 = put(s, "p1", D.mikuru2, 1)
    const trashCoresBefore = s.players.p1.trashCores
    attack(s, "p1", me)
    if (s.pendingChoice?.kind === "target") {
        assert(s.pendingChoice.candidates.includes(mikuru.instanceId) && s.pendingChoice.candidates.includes(mikuru2.instanceId), "夏樹みくるが置き先候補に出る")
        answer(s, { type: "resolveChoice", instanceId: mikuru2.instanceId })
    }
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === mikuru2.instanceId, "ソウルコアが選んだ夏樹みくるに置かれる")
    assert(s.players.p1.trashCores === trashCoresBefore - 1, "トラッシュのコアが1個減る")
}
console.log("=== 28. BSC35-A012-e3b Lv2ブロック時：トラッシュのソウルコアを夏樹みくるに置く ===")
{
    const s = game("a012e3b")
    enableSoulCore(s, { zone: "trash" })
    const me = put(s, "p1", A012, 2)
    const mikuru = put(s, "p1", D.mikuru, 1)
    const oppAttacker = put(s, "p2", D.plain, 1)
    attack(s, "p2", oppAttacker)
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    assert(declareBlock(s, "p1", me.instanceId) === null, "ブロックできる")
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === mikuru.instanceId, "ブロック時にソウルコアが夏樹みくるに置かれる")
}
console.log("=== 29. BSC35-A012-e3 動かない：Lv1／夏樹みくるが居ない／ソウルコアがトラッシュに無い ===")
{
    const s = game("a012e3-lv1")
    enableSoulCore(s, { zone: "trash" })
    const me = put(s, "p1", A012, 1)
    put(s, "p1", D.mikuru, 1)
    attack(s, "p1", me)
    assert(s.players.p1.soulCore?.zone === "trash", "Lv1ではソウルコアは動かない")

    const s2 = game("a012e3-no-mikuru")
    enableSoulCore(s2, { zone: "trash" })
    const me2 = put(s2, "p1", A012, 2)
    put(s2, "p1", D.plain, 1)
    attack(s2, "p1", me2)
    assert(s2.players.p1.soulCore?.zone === "trash", "夏樹みくるが居なければソウルコアはトラッシュに残る")

    const s3 = game("a012e3-soul-in-reserve")
    enableSoulCore(s3, { zone: "reserve" })
    const me3 = put(s3, "p1", A012, 2)
    put(s3, "p1", D.mikuru, 1)
    attack(s3, "p1", me3)
    assert(s3.players.p1.soulCore?.zone === "reserve", "ソウルコアがリザーブにあるときは動かない")
}

// ───────────────────────── BSC35-A017 ─────────────────────────
console.log("=== 30. BSC35-A017 合体条件：制服＆コスト3以上に直接合体でき、コスト2・制服でないものには合体できない ===")
{
    const s = game("a017-combine")
    const host = put(s, "p1", D.seifuku3, 1)
    s.players.p1.hand = [A017]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(err === null && s.players.p1.field.combinedBraves.some((b) => b.cardId === A017), `制服コスト3に直接合体できる（err=${err}）`)

    const s2 = game("a017-combine-cost2")
    const host2 = put(s2, "p1", D.seifuku2, 1)
    s2.players.p1.hand = [A017]
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host2.instanceId })
    assert(err2 !== null && s2.players.p1.field.combinedBraves.length === 0, "制服でもコスト2には合体できない")

    const s3 = game("a017-combine-not-seifuku")
    const host3 = put(s3, "p1", D.plain, 1)
    s3.players.p1.hand = [A017]
    const err3 = handleAction(s3, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host3.instanceId })
    assert(err3 !== null && s3.players.p1.field.combinedBraves.length === 0, "コスト3でも制服でなければ合体できない")
}
console.log("=== 31. BSC35-A017-e1 合体中アタック時：オープンがコスト5以下ならBP+3000し、カードは手札へ ===")
{
    const s = game("a017e1-cost5")
    const host = put(s, "p1", D.seifuku3, 1)
    attach(s, "p1", host, A017)
    const bpBefore = effectiveBp(s, "p1", host)
    s.players.p1.deck = [D.cost5, ...Array.from({ length: 39 }, () => VANILLA)]
    attack(s, "p1", host)
    assert(effectiveBp(s, "p1", host) === bpBefore + 3000, "コスト5のオープンでこのスピリットがBP+3000")
    assert(s.players.p1.hand.join() === D.cost5, "オープンしたカードは手札に加える")
}
console.log("=== 32. BSC35-A017-e1 コスト6以上：トラッシュのソウルコアを星麗の自分のスピリットに置き、カードは手札へ ===")
{
    const s = game("a017e1-cost6", true)
    enableSoulCore(s, { zone: "trash" })
    const host = put(s, "p1", D.seifuku3, 1)
    attach(s, "p1", host, A017)
    const seirei = put(s, "p1", D.seirei5, 1)
    const bpBefore = effectiveBp(s, "p1", host)
    s.players.p1.deck = [D.cost6, ...Array.from({ length: 39 }, () => VANILLA)]
    attack(s, "p1", host)
    accept(s) // オープンできる
    if (s.pendingChoice?.kind === "target") answer(s, { type: "resolveChoice", instanceId: seirei.instanceId })
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === seirei.instanceId, "ソウルコアが星麗の自分のスピリットに置かれる")
    assert(effectiveBp(s, "p1", host) === bpBefore, "コスト6以上ではBP+3000されない")
    assert(s.players.p1.hand.join() === D.cost6, "オープンしたカードは手札に加える")
}
console.log("=== 33. BSC35-A017-e1 動かない：断る／コスト6以上でも星麗が居ない ===")
{
    const s = game("a017e1-decline", true)
    const host = put(s, "p1", D.seifuku3, 1)
    attach(s, "p1", host, A017)
    const bpBefore = effectiveBp(s, "p1", host)
    s.players.p1.deck = [D.cost5, ...Array.from({ length: 39 }, () => VANILLA)]
    attack(s, "p1", host)
    decline(s)
    assert(s.players.p1.deck[0] === D.cost5 && s.players.p1.hand.length === 0 && effectiveBp(s, "p1", host) === bpBefore, "オープンできるを断ると何も起きない")

    const s2 = game("a017e1-no-seirei")
    enableSoulCore(s2, { zone: "trash" })
    const host2 = put(s2, "p1", D.seifuku3, 1)
    attach(s2, "p1", host2, A017)
    s2.players.p1.deck = [D.cost6, ...Array.from({ length: 39 }, () => VANILLA)]
    attack(s2, "p1", host2)
    assert(s2.players.p1.soulCore?.zone === "trash" && s2.players.p1.hand.join() === D.cost6, "星麗が居なければソウルコアは動かず、カードだけ手札へ")
}

// ───────────────────────── SD49 共通：軽減シンボル ─────────────────────────
console.log("=== 34. SD49-001/002/003-e1 軽減シンボルは赤/紫/緑/白/黄/青としても扱う ===")
{
    const s = game("sd49-reduction")
    assert(effectiveCost(s, "p1", getCard(S001)) === 4 && effectiveCost(s, "p1", getCard(S002)) === 5 && effectiveCost(s, "p1", getCard(S003)) === 3, "シンボルが無ければ印刷コストのまま")
    put(s, "p1", D.symBlue, 1)
    put(s, "p1", D.symPurple, 1)
    assert(effectiveCost(s, "p1", getCard(S001)) === 2, "SD49-001は青・紫シンボルで軽減2")
    assert(effectiveCost(s, "p1", getCard(S003)) === 1, "SD49-003は青・紫シンボルで軽減2")
    put(s, "p1", D.symGreen, 1)
    assert(effectiveCost(s, "p1", getCard(S002)) === 2, "SD49-002は青・紫・緑シンボルで軽減3")
    assert(effectiveCost(s, "p1", getCard(D.godRed)) === 4, "この効果を持たない極軽減カードは青・紫・緑で軽減されない")

    // 実際の召喚支払いでも軽減される
    const s2 = game("sd49-reduction-summon")
    put(s2, "p1", D.symBlue, 1)
    put(s2, "p1", D.symPurple, 1)
    const reserveBefore = s2.players.p1.reserve
    summon(s2, "p1", S001)
    assert(s2.players.p1.reserve === reserveBefore - 3, "軽減後コスト2＋維持コア1で召喚できる")
}

// ───────────────────────── SD49-001 ─────────────────────────
console.log("=== 35. SD49-001-e2 【星読】アタック時：光導なら手札に加えて1枚ドロー ===")
{
    const s = game("s001e2-koudo")
    const me = put(s, "p1", S001, 1)
    s.players.p1.deck = [D.koudo, D.cost6, ...Array.from({ length: 38 }, () => VANILLA)]
    attack(s, "p1", me)
    assert(s.players.p1.hand.includes(D.koudo), "光導のカードは手札に加える")
    assert(s.players.p1.hand.includes(D.cost6) && s.players.p1.deck.length === 38, "手札に加えたのでデッキから1枚ドローする")
}
console.log("=== 36. SD49-001-e2 動かない：光導でなければデッキの下でドロー無し／断る ===")
{
    const s = game("s001e2-plain")
    const me = put(s, "p1", S001, 1)
    s.players.p1.deck = [D.plain, D.cost6, ...Array.from({ length: 38 }, () => VANILLA)]
    attack(s, "p1", me)
    assert(s.players.p1.hand.length === 0 && s.players.p1.deck[0] === D.cost6 && s.players.p1.deck.at(-1) === D.plain, "光導でなければデッキの下に戻しドローしない")

    const s2 = game("s001e2-decline", true)
    const me2 = put(s2, "p1", S001, 1)
    s2.players.p1.deck = [D.koudo, ...Array.from({ length: 39 }, () => VANILLA)]
    attack(s2, "p1", me2)
    decline(s2)
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.deck[0] === D.koudo, "オープンできるを断ると何も起きない")
}
console.log("=== 37. SD49-001-e3 自分のアタックステップ：他の自分のスピリット1体につきBP+2000 ===")
{
    const s = game("s001e3")
    const me = put(s, "p1", S001, 1)
    put(s, "p1", D.plain, 1)
    put(s, "p1", D.cost5, 1)
    put(s, "p2", D.plain, 1)
    assert(effectiveBp(s, "p1", me) === 3000, "メインステップではBPは上がらない")
    s.phase = "attack"
    assert(effectiveBp(s, "p1", me) === 7000, "自分アタックステップでは他の味方2体分BP+4000")
    s.turnPlayer = "p2"
    assert(effectiveBp(s, "p1", me) === 3000, "相手のアタックステップでは上がらない")

    const s2 = game("s001e3-alone")
    const me2 = put(s2, "p1", S001, 1)
    s2.phase = "attack"
    assert(effectiveBp(s2, "p1", me2) === 3000, "他の味方が居なければ上がらない")
}

// ───────────────────────── SD49-002 ─────────────────────────
console.log("=== 38. SD49-002-e2 召喚時：BP5000以下の相手スピリット1体とBP10000以下の相手アルティメット1体を破壊 ===")
{
    const s = game("s002e2", true)
    const sp5000 = put(s, "p2", D.bp5000, 1)
    const sp6000 = put(s, "p2", D.bp6000, 1)
    const ult10000 = put(s, "p2", D.ult10000, 1)
    const ult11000 = put(s, "p2", D.ult11000, 1)
    summon(s, "p1", S002)
    // 対象選択が2回出る（スピリット枠・アルティメット枠）
    for (let i = 0; i < 4 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        assert(pc.kind === "target", "破壊対象の選択が出る")
        assert(!pc.candidates.includes(sp6000.instanceId) && !pc.candidates.includes(ult11000.instanceId), "BP上限を超える個体は候補に出ない")
        const pick = pc.candidates.includes(sp5000.instanceId) ? sp5000.instanceId : ult10000.instanceId
        answer(s, { type: "resolveChoice", instanceId: pick })
    }
    assert(!onField(s, "p2", sp5000) && !onField(s, "p2", ult10000), "BP5000スピリットとBP10000アルティメットが破壊される")
    assert(onField(s, "p2", sp6000) && onField(s, "p2", ult11000), "BP上限を超える個体は残る")
}
console.log("=== 39. SD49-002-e2 ブレイヴのBP+を無視する／破壊した個体の効果は発揮されない ===")
{
    const s = game("s002e2-ignore-brave")
    const host = put(s, "p2", D.bp4000, 1)
    attach(s, "p2", host, D.braveBp)
    assert(effectiveBp(s, "p2", host) === 6000, "合体で実効BPは6000")
    summon(s, "p1", S002)
    assert(!onField(s, "p2", host), "ブレイヴのBP+を無視したBP4000として破壊される")

    const s2 = game("s002e2-suppress")
    put(s2, "p2", D.onDestroyDraw, 1)
    put(s2, "p2", D.ultOnDestroyDraw, 1)
    const oppHandBefore = s2.players.p2.hand.length
    summon(s2, "p1", S002)
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.field.ultimates.length === 0, "両方破壊される")
    assert(s2.players.p2.hand.length === oppHandBefore, "この効果で破壊したスピリット／アルティメットの破壊時効果は発揮されない")

    // 対照：通常の破壊では破壊時ドローが発揮される
    const s3 = game("s002e2-suppress-control")
    put(s3, "p2", D.onDestroyDraw, 1)
    resolveAction(s3, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(s3.players.p2.hand.length === 1, "通常の破壊では破壊時効果が発揮される")
}
console.log("=== 40. SD49-002-e2 動かない：上限を超える個体しか居ない ===")
{
    const s = game("s002e2-none")
    const sp = put(s, "p2", D.bp6000, 1)
    const ult = put(s, "p2", D.ult11000, 1)
    summon(s, "p1", S002)
    assert(onField(s, "p2", sp) && onField(s, "p2", ult), "BP5000超スピリットとBP10000超アルティメットは破壊されない")
}
console.log("=== 41. SD49-002-e3 Lv2：光導の自分のスピリットのBP破壊効果の上限がBP+5000 ===")
{
    const s = game("s002e3", true)
    put(s, "p1", S002, 3)
    const sp6000 = put(s, "p2", D.bp6000, 1)
    const sp10000 = put(s, "p2", D.bp10000, 1)
    const sp11000 = put(s, "p2", D.bp11000, 1)
    summon(s, "p1", D.koudoDestroyer)
    assert(s.pendingChoice?.kind === "target", "破壊対象の選択が出る")
    assert(s.pendingChoice!.candidates.includes(sp10000.instanceId), "上限5000+5000でBP10000が候補に入る")
    assert(!s.pendingChoice!.candidates.includes(sp11000.instanceId), "BP11000は候補に入らない")
    answer(s, { type: "resolveChoice", instanceId: sp10000.instanceId })
    assert(!onField(s, "p2", sp10000) && onField(s, "p2", sp11000) && onField(s, "p2", sp6000), "BP10000が破壊されBP11000は残る")
}
console.log("=== 42. SD49-002-e3 動かない：Lv1／光導でないスピリットの破壊効果 ===")
{
    const s = game("s002e3-lv1")
    put(s, "p1", S002, 1)
    const sp6000 = put(s, "p2", D.bp6000, 1)
    summon(s, "p1", D.koudoDestroyer)
    assert(onField(s, "p2", sp6000), "Lv1では上限は上がらずBP6000は破壊されない")

    const s2 = game("s002e3-plain-source")
    put(s2, "p1", S002, 3)
    const sp6000b = put(s2, "p2", D.bp6000, 1)
    summon(s2, "p1", D.plainDestroyer)
    assert(onField(s2, "p2", sp6000b), "光導でないスピリットのBP破壊効果の上限は上がらない")
}

console.log("=== 42b. SD49-002-e3 自身の召喚時破壊にも上限+5000が乗る（Lv2で召喚） ===")
{
    const s = game("s002e3-self")
    const sp10000 = put(s, "p2", D.bp10000, 1)
    const ult11000 = put(s, "p2", D.ult11000, 1)
    summon(s, "p1", S002, 2)
    assert(!onField(s, "p2", sp10000), "Lv2で召喚すると自身のスピリット破壊上限はBP10000")
    assert(!onField(s, "p2", ult11000), "アルティメット破壊上限もBP15000になる")
}

// ───────────────────────── SD49-003 ─────────────────────────
console.log("=== 43. SD49-003-e2 【星読】相手による破壊時：光導なら手札に加え、疲労状態でフィールドに残る ===")
{
    const s = game("s003e2-koudo")
    const me = put(s, "p1", S003, 1)
    const src = put(s, "p2", D.plain, 1)
    s.players.p1.deck = [D.koudo, ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s, "p2", src, { type: "destroy", count: 1, filter: { nameContains: "キャンサードラゴン" } })
    assert(s.players.p1.hand.join() === D.koudo, "光導のカードは手札に加える")
    assert(onField(s, "p1", me) && me.isRested, "手札に加えたとき疲労状態でフィールドに残る")
    assert(me.cores === 1, "コアはそのまま残る")
}
console.log("=== 44. SD49-003-e2 バトルで相手に破壊されても星読が働く ===")
{
    const s = game("s003e2-battle")
    const me = put(s, "p1", S003, 1)
    const oppAttacker = put(s, "p2", D.bp6000, 1)
    s.players.p1.deck = [D.koudo, ...Array.from({ length: 39 }, () => VANILLA)]
    attack(s, "p2", oppAttacker)
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    assert(declareBlock(s, "p1", me.instanceId) === null, "ブロックできる")
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    assert(onField(s, "p1", me) && me.isRested && s.players.p1.hand.join() === D.koudo, "バトル破壊でも光導を手札に加えて残る")
    assert(s.players.p1.life === 5, "ブロックが成立しているのでライフは減らない")
}
console.log("=== 45. SD49-003-e2 動かない：光導でなければ破壊される／断る／自分の効果による破壊 ===")
{
    const s = game("s003e2-plain")
    const me = put(s, "p1", S003, 1)
    const src = put(s, "p2", D.plain, 1)
    s.players.p1.deck = [D.plain, D.cost6, ...Array.from({ length: 38 }, () => VANILLA)]
    resolveAction(s, "p2", src, { type: "destroy", count: 1, filter: { nameContains: "キャンサードラゴン" } })
    assert(!onField(s, "p1", me) && s.players.p1.trashCards.includes(S003), "光導でなければ残らず破壊される")
    assert(s.players.p1.hand.length === 0 && s.players.p1.deck.at(-1) === D.plain, "オープンしたカードはデッキの下へ")

    const s2 = game("s003e2-decline", true)
    const me2 = put(s2, "p1", S003, 1)
    const src2 = put(s2, "p2", D.plain, 1)
    s2.players.p1.deck = [D.koudo, ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s2, "p2", src2, { type: "destroy", count: 1, filter: { nameContains: "キャンサードラゴン" } })
    decline(s2)
    assert(!onField(s2, "p1", me2) && s2.players.p1.deck[0] === D.koudo, "オープンできるを断ると破壊されデッキはそのまま")

    const s3 = game("s003e2-own")
    const me3 = put(s3, "p1", S003, 1)
    s3.players.p1.deck = [D.koudo, ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s3, "p1", null, { type: "destroy", count: 1, side: "own", filter: { nameContains: "キャンサードラゴン" } })
    assert(!onField(s3, "p1", me3) && s3.players.p1.deck[0] === D.koudo && s3.players.p1.hand.length === 0, "自分の効果による破壊では星読は働かない")
}
console.log("=== 46. SD49-003-e3：お互いのデッキはターンに4枚以上破棄されない ===")
{
    const s = game("s003e3")
    put(s, "p1", S003, 1)
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
    assert(s.players.p1.deck.length === 37 && s.players.p1.trashCards.length === 3, "自分のデッキ破棄は3枚で止まる")
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
    assert(s.players.p2.deck.length === 37 && s.players.p2.trashCards.length === 3, "相手のデッキ破棄も3枚で止まる")
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 2 })
    assert(s.players.p1.deck.length === 37, "同じターンに合計4枚以上は破棄されない")
    endTurn(s)
    const deckBeforeNextTurn = s.players.p1.deck.length
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
    assert(s.players.p1.deck.length === deckBeforeNextTurn - 3, "次のターンには再び3枚まで破棄される")

    const s2 = game("s003e3-absent")
    resolveAction(s2, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
    assert(s2.players.p1.deck.length === 35 && s2.players.p1.trashCards.length === 5, "SD49-003が居なければ5枚破棄される")
}

for (const id of Object.values(D)) CARD_DB.delete(id)
}

{
// smoke パート9904（#2327 u04：SD49-004・SD49-X03・SD50-CP03〜CP05・SD51-002〜004・007〜009 全エントリ）

const GEM = "SD49-004" // 鋼鉄双士ジェミニコス（白・コスト6・光導/機人）
const LEMURIA = "SD49-X03" // 光星神ゾディアック・レムリア（6色・コスト7・化神/光導）
const IDOL = "SD50-CP03" // アイドル活動！（黄・マジック・コスト3・星麗）
const SIGNAL = "SD50-CP04" // Signalize!（黄・マジック・コスト4・星麗付与）
const CALENDAR = "SD50-CP05" // カレンダーガール（白・マジック・コスト5・星麗付与）
const GANYMEDE = "SD51-002" // 煌星第三使徒ガニメデ（赤・コスト4・超星/星竜）
const WHITE_WURM = "SD51-003" // 白き超星使徒ホワイトヴルム（赤・コスト6・超星/星竜）
const CORDILIA = "SD51-004" // 超星使徒コーディリア（赤・コスト7・超星/星竜）
const BLACK_WURM = "SD51-007" // 黒き超星使徒ブラックヴルム（紫・コスト6・超星/星竜）
const LANIAKEA = "SD51-008" // 神星ラニアケア（赤・ネクサス・コスト3）
const NOVA_DRAW = "SD51-009" // ノヴァドロー（赤・マジック・コスト4・超星）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・赤シンボル）
const HADES = "BS01-031" // デス・ハーデス（紫・コスト3・BP4000）
const AQUILIS = "BS01-069" // 征空の翼アクィリーズ（緑・コスト5・BP4000/6000・非光導）
const PAPILLON = "BS01-079" // レインボウパピヨン（白・コスト2・白シンボル）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（ブレイヴ・コスト3）
const PURPLE_MAGIC = "BS01-123" // リターンドロー（紫・マジック・コスト2・軽減紫2）
const TOUDA = "BS14-015" // トウダー（紫・コスト3・Lv2破壊時バースト破棄で疲労相手破壊）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・BP6000）
const KOUDOU = "BS47-057" // 天星12宮 聖星使ジェミニック（黄・コスト3・光導・BP1000）
const SEIREI = "BSC35-A001" // ［ピオニーマーチングコーデ］七倉小春（黄・コスト3・星麗・BP2000）
const SEIREI2 = "BSC35-A002" // ［ブルーマーチングコーデ］桜庭ローラ（黄・コスト3・星麗・BP3000）
const VIOLE_BASE = "BSC32-022" // ヴィオレ魔ゐ（紫・創界神ネクサス）

// 「ヴィオレ魔ゐ -魔族side-」は未収録のためテスト用ダミーを登録
const VIOLE = "TEST-SD51-VIOLE-SIDE"
CARD_DB.set(VIOLE, {
    ...getCard(VIOLE_BASE),
    cardId: VIOLE,
    name: "ヴィオレ魔ゐ -魔族side-",
    effects: [],
    oracle: undefined,
} as never)
// 星竜・コスト2（煌臨対象のコスト下限確認用）
const SEIRYU_LOW = "TEST-SD51-SEIRYU-LOW"
CARD_DB.set(SEIRYU_LOW, {
    ...getCard(VANILLA),
    cardId: SEIRYU_LOW,
    name: "テスト星竜コスト2",
    cost: 2,
    family: ["星竜"],
    effects: [],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GEM).name === "鋼鉄双士ジェミニコス" && getCard(GEM).cost === 6 && getCard(GEM).family.includes("光導"), "GEM確認")
    assert(getCard(LEMURIA).name === "光星神ゾディアック・レムリア" && getCard(LEMURIA).cost === 7 && getCard(LEMURIA).family.includes("光導"), "LEMURIA確認")
    assert(getCard(IDOL).name === "アイドル活動！" && getCard(IDOL).type === "magic" && getCard(IDOL).cost === 3 && getCard(IDOL).family.includes("星麗"), "IDOL確認")
    assert(getCard(SIGNAL).name === "Signalize!" && getCard(SIGNAL).type === "magic" && getCard(SIGNAL).cost === 4, "SIGNAL確認")
    assert(getCard(CALENDAR).name === "カレンダーガール" && getCard(CALENDAR).type === "magic" && getCard(CALENDAR).cost === 5, "CALENDAR確認")
    assert(getCard(GANYMEDE).name === "煌星第三使徒ガニメデ" && getCard(GANYMEDE).cost === 4 && getCard(GANYMEDE).family.includes("星竜"), "GANYMEDE確認")
    assert(getCard(WHITE_WURM).name === "白き超星使徒ホワイトヴルム" && getCard(WHITE_WURM).cost === 6 && getCard(WHITE_WURM).family.includes("超星"), "WHITE_WURM確認")
    assert(getCard(CORDILIA).name === "超星使徒コーディリア" && getCard(CORDILIA).cost === 7 && getCard(CORDILIA).family.includes("超星"), "CORDILIA確認")
    assert(getCard(BLACK_WURM).name === "黒き超星使徒ブラックヴルム" && getCard(BLACK_WURM).cost === 6 && getCard(BLACK_WURM).family.includes("超星"), "BLACK_WURM確認")
    assert(getCard(LANIAKEA).name === "神星ラニアケア" && getCard(LANIAKEA).type === "nexus" && getCard(LANIAKEA).cost === 3, "LANIAKEA確認")
    assert(getCard(NOVA_DRAW).name === "ノヴァドロー" && getCard(NOVA_DRAW).type === "magic" && getCard(NOVA_DRAW).cost === 4, "NOVA_DRAW確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(AQUILIS).cost === 5 && !getCard(AQUILIS).family.includes("光導"), "AQUILISはコスト5・非光導")
    assert(getCard(KOUDOU).cost === 3 && getCard(KOUDOU).family.includes("光導"), "KOUDOUはコスト3・光導")
    assert(getCard(SEIREI).family.includes("星麗") && getCard(SEIREI2).family.includes("星麗"), "SEIREI/SEIREI2は星麗")
    assert(getCard(ULT).type === "ultimate" && getCard(BRAVE).type === "brave" && getCard(NEXUS).type === "nexus", "ULT/BRAVE/NEXUS種別確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "nexus") {
        if (getCard(cardId).nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
        else s.players[pid].field.nexuses.push(inst)
    } else if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombined(s: GameState, pid: PlayerId, hostId: string, cores = 2): ReturnType<typeof createInstance> {
    const host = put(s, pid, hostId, cores)
    const brave = createInstance(BRAVE, s.turn, 0)
    host.braveRefs = [{ instanceId: brave.instanceId, slot: "single" }]
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
    return host
}

type DrainOpt = {
    decline?: boolean // 任意の確認をすべて断る
    declineOnce?: boolean // 最初の任意確認だけ断る
    declinePrompt?: string // この文字列を含む確認だけ断る
    targetId?: string // 対象選択で優先する個体
    zeroCard?: string | null // ゼロカウンターで提示するカード（null=提示しない）
}

// 選択待ちを最後まで答える。既定は「使う／先頭候補」
function drain(s: GameState, opt: DrainOpt = {}): void {
    let declined = false
    for (let i = 0; i < 80 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const declineNow =
            opt.decline === true ||
            (opt.declineOnce === true && !declined) ||
            (opt.declinePrompt !== undefined && pc.prompt.includes(opt.declinePrompt))
        let action: GameAction
        if (pc.orderPick) {
            action = { type: "resolveChoice", order: pc.orderPick.keys }
        } else if (pc.zeroCounter?.stage === "present") {
            if (opt.zeroCard == null) {
                action = { type: "resolveChoice" }
            } else {
                const o = pc.options?.find((x) => x.includes(getCard(opt.zeroCard!).name))
                assert(o !== undefined, `ゼロカウンターで${getCard(opt.zeroCard).name}を提示できる`)
                action = { type: "resolveChoice", option: o! }
            }
        } else if (pc.zeroCounter?.stage === "addMore") {
            action = { type: "resolveChoice" }
        } else if (declineNow && pc.optional) {
            const no = pc.options?.find((o) => o.includes("しない") || o.includes("戻さない") || o.includes("発動しない"))
            action = no !== undefined ? { type: "resolveChoice", option: no } : { type: "resolveChoice" }
            declined = true
        } else if (pc.kind === "target") {
            const selected = pc.selectedIds ?? []
            const pick =
                (opt.targetId !== undefined && pc.candidates.includes(opt.targetId) && !selected.includes(opt.targetId)
                    ? opt.targetId
                    : undefined) ?? pc.candidates.find((id) => !selected.includes(id))
            action = pick !== undefined ? { type: "resolveChoice", instanceId: pick } : { type: "resolveChoice" }
        } else if (pc.kind === "option") {
            // 「置くコアの数」は好きなだけ置けるので最大を選ぶ
            const pick = pc.prompt.includes("トラッシュから置くコアの数") ? pc.options![pc.options!.length - 1]! : pc.options![0]!
            action = { type: "resolveChoice", option: pick }
            if (pc.effectCostPay) {
                ;(action as { paySources?: unknown }).paySources = pc.effectCostPay.suggestByOption?.[0] ?? []
            }
        } else {
            action = { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }
        }
        const err = handleAction(s, pc.pid, action)
        if (err !== null && pc.kind === "target" && pc.optional) {
            // 予算超過などで選べない候補は確定（スキップ）で閉じる
            const err2 = handleAction(s, pc.pid, { type: "resolveChoice" })
            assert(err2 === null, `対象選択を確定できる（${pc.prompt}）`)
        } else {
            assert(err === null, `選択応答が通る（${pc.prompt} / ${err ?? ""}）`)
        }
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
}

// 自分のアタック宣言まで進める（アタック時効果の選択は呼び出し側で drain）
function attack(s: GameState, pid: PlayerId, instanceId: string): void {
    if (s.phase === "main") assert(handleAction(s, pid, { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, pid, { type: "attack", instanceId }) === null, "アタック宣言")
}

// 自分のアタックフラッシュで手札から煌臨する
function kourinOwnAttack(s: GameState, hostId: string, handIndex: number, opt: DrainOpt = {}): string | null {
    attack(s, "p1", hostId)
    drain(s, opt)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    const err = handleAction(s, "p1", { type: "kourin", handIndex, targetInstanceId: hostId })
    if (err === null) drain(s, opt)
    return err
}

const onField = (s: GameState, pid: PlayerId, cardId: string): boolean =>
    s.players[pid].field.spirits.some((x) => x.cardId === cardId)

// =============================================================================
// 1. SD49-004 鋼鉄双士ジェミニコス
// =============================================================================

console.log("=== 1a. SD49-004-e3 召喚時コア+2／e2 軽減シンボルは6色としても扱う ===")
{
    const s = game("gem-summon")
    s.players.p1.hand = [GEM]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ジェミニコス召喚")
    const gem = s.players.p1.field.spirits.find((x) => x.cardId === GEM)!
    assert(gem.cores === 3, `召喚時ボイドからコア2個（維持1+2=3、実測${gem.cores}）`)

    // e2: 赤シンボル1つで軽減1、白も加われば軽減2（神軽減が各色として扱われる）
    const s2 = game("gem-reduction")
    assert(effectiveCost(s2, "p1", getCard(GEM)) === 6, "シンボルなしではコスト6")
    put(s2, "p1", VANILLA, 1) // 赤シンボル
    assert(effectiveCost(s2, "p1", getCard(GEM)) === 5, "赤シンボルで軽減1")
    put(s2, "p1", PAPILLON, 1) // 白シンボル
    assert(effectiveCost(s2, "p1", getCard(GEM)) === 4, "赤+白シンボルで軽減2")
}

console.log("=== 1b. SD49-004-e1 煌臨（コスト4以上）＋e4 煌臨時相手スピリット/アルティメット2体手札戻し ===")
{
    const s = game("gem-kourin", true)
    const host = put(s, "p1", AQUILIS, 1) // コスト5
    const oppSp = put(s, "p2", VANILLA, 1)
    const oppUlt = put(s, "p2", ULT, 1)
    s.players.p1.hand = [GEM]
    const err = kourinOwnAttack(s, host.instanceId, 0)
    assert(err === null, `コスト5への煌臨成功: ${err ?? ""}`)
    assert(host.cardId === GEM && (host.kourinOrigins ?? []).includes(AQUILIS), "ジェミニコスが重なった")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアをトラッシュに置いた")
    assert(!onField(s, "p2", VANILLA) && s.players.p2.hand.includes(VANILLA), "相手スピリットが手札に戻った")
    assert(s.players.p2.field.ultimates.length === 0 && s.players.p2.hand.includes(ULT), "相手アルティメットも手札に戻った")
    assert(oppSp.instanceId !== oppUlt.instanceId, "対象2体は別個体（前提）")

    // 条件外し: コスト3には煌臨できない
    const sNg = game("gem-kourin-low", true)
    const low = put(sNg, "p1", HADES, 1) // コスト3
    sNg.players.p1.hand = [GEM]
    assert(kourinOwnAttack(sNg, low.instanceId, 0) !== null, "コスト3には煌臨できない")
    assert(sNg.players.p1.hand.includes(GEM) && sNg.players.p1.soulCore?.zone === "reserve", "煌臨不可なら手札・ソウルコアはそのまま")
}

console.log("=== 1c. SD49-004-e5 Lv2/3 光導の合体スピリットは相手スピリット/アルティメットの効果を受けない ===")
{
    // Lv2＋合体＋光導 → 相手スピリットの破壊効果を受けない
    const s = game("gem-immune")
    const combined = putCombined(s, "p1", GEM, 2) // Lv2
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, combined.instanceId)
    assert(onField(s, "p1", GEM), "Lv2で光導合体スピリットは相手スピリット効果を受けない")

    // マジックの効果は受ける（対象はスピリット/アルティメットのみ）
    const sMagic = game("gem-immune-magic")
    const combined2 = putCombined(sMagic, "p1", GEM, 2)
    resolveAction(sMagic, "p2", null, { type: "destroy", count: 1 }, combined2.instanceId)
    assert(!onField(sMagic, "p1", GEM), "マジック効果では破壊される")

    // Lv1では耐性なし
    const sLv1 = game("gem-immune-lv1")
    const combined3 = putCombined(sLv1, "p1", GEM, 1) // Lv1
    const opp3 = put(sLv1, "p2", VANILLA, 1)
    resolveAction(sLv1, "p2", opp3, { type: "destroy", count: 1 }, combined3.instanceId)
    assert(!onField(sLv1, "p1", GEM), "Lv1では耐性が働かない")

    // 合体していない光導は対象外
    const sSolo = game("gem-immune-solo")
    put(sSolo, "p1", GEM, 2) // Lv2（耐性の発生源）
    const solo = put(sSolo, "p1", GEM, 1) // 光導・非合体（2体目）
    const opp4 = put(sSolo, "p2", VANILLA, 1)
    resolveAction(sSolo, "p2", opp4, { type: "destroy", count: 1 }, solo.instanceId)
    assert(!sSolo.players.p1.field.spirits.some((x) => x.instanceId === solo.instanceId), "非合体の光導は耐性の対象外")
}

// =============================================================================
// 2. SD49-X03 光星神ゾディアック・レムリア
// =============================================================================

console.log("=== 2a. SD49-X03-e1 煌臨（光導＆コスト5以上）＋e2a 煌臨時 光導1コスト召喚→自分のアタックステップならライフ-1 ===")
{
    const s = game("lemuria-kourin", true)
    const host = put(s, "p1", GEM, 1) // 光導・コスト6
    s.players.p1.hand = [LEMURIA, KOUDOU] // KOUDOUは光導
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve
    const err = kourinOwnAttack(s, host.instanceId, 0)
    assert(err === null, `光導コスト6への煌臨成功: ${err ?? ""}`)
    assert(host.cardId === LEMURIA, "レムリアが重なった")
    assert(onField(s, "p1", KOUDOU), "手札の光導を1コストで召喚した")
    assert(s.players.p2.life === lifeBefore - 1 && s.players.p2.reserve === reserveBefore + 1, "相手ライフのコア1個がリザーブへ")

    // 召喚を断るとライフも減らない
    const sNo = game("lemuria-kourin-decline", true)
    const hostNo = put(sNo, "p1", GEM, 1)
    sNo.players.p1.hand = [LEMURIA, KOUDOU]
    assert(kourinOwnAttack(sNo, hostNo.instanceId, 0, { decline: true }) === null, "煌臨自体は成功")
    assert(!onField(sNo, "p1", KOUDOU) && sNo.players.p1.hand.includes(KOUDOU), "断ると召喚しない")
    assert(sNo.players.p2.life === lifeBefore, "召喚しなければライフは減らない")

    // 手札に光導が無ければ召喚もライフ減少も起きない
    const sNone = game("lemuria-kourin-none", true)
    const hostNone = put(sNone, "p1", GEM, 1)
    sNone.players.p1.hand = [LEMURIA, VANILLA]
    assert(kourinOwnAttack(sNone, hostNone.instanceId, 0) === null, "煌臨成功（光導なし）")
    assert(sNone.players.p2.life === lifeBefore && sNone.players.p1.hand.includes(VANILLA), "光導が無ければ何も起きない")

    // 条件外し: 非光導コスト5／光導コスト3には煌臨できない
    const sBad1 = game("lemuria-kourin-non-koudou", true)
    const aquilis = put(sBad1, "p1", AQUILIS, 1)
    sBad1.players.p1.hand = [LEMURIA]
    assert(kourinOwnAttack(sBad1, aquilis.instanceId, 0) !== null, "非光導には煌臨できない")
    const sBad2 = game("lemuria-kourin-low", true)
    const koudouLow = put(sBad2, "p1", KOUDOU, 1)
    sBad2.players.p1.hand = [LEMURIA]
    assert(kourinOwnAttack(sBad2, koudouLow.instanceId, 0) !== null, "光導でもコスト5未満には煌臨できない")
}

console.log("=== 2b. SD49-X03-e2a 相手のアタックステップの煌臨では召喚してもライフは減らない ===")
{
    const s = game("lemuria-kourin-opp-turn", true)
    s.turnPlayer = "p2"
    const host = put(s, "p1", GEM, 1)
    const atk = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [LEMURIA, KOUDOU]
    const lifeBefore = s.players.p2.life
    attack(s, "p2", atk.instanceId)
    drain(s)
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `相手アタックステップでも煌臨できる: ${err ?? ""}`)
    drain(s)
    assert(onField(s, "p1", KOUDOU), "光導は召喚できる")
    assert(s.players.p2.life === lifeBefore, "自分のアタックステップでないのでライフは減らない")
}

console.log("=== 2c. SD49-X03-e2b アタック時召喚＋ライフ-1／e3 Lv2/3 BP10000以下破壊→回復 ===")
{
    const s = game("lemuria-attack", true)
    const lemuria = put(s, "p1", LEMURIA, 3) // Lv2
    const opp = put(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand = [KOUDOU]
    const lifeBefore = s.players.p2.life
    attack(s, "p1", lemuria.instanceId)
    drain(s, { targetId: opp.instanceId })
    assert(onField(s, "p1", KOUDOU), "アタック時に光導を召喚")
    assert(s.players.p2.life === lifeBefore - 1, "自分のアタックステップなのでライフ-1")
    assert(!onField(s, "p2", VANILLA), "BP10000以下の相手スピリットを破壊")
    assert(lemuria.isRested === false, "破壊したので回復した")

    // Lv1ではe3が働かず回復もしない（e2bは働く）
    const sLv1 = game("lemuria-attack-lv1", true)
    const lemuria1 = put(sLv1, "p1", LEMURIA, 1) // Lv1
    put(sLv1, "p2", VANILLA, 1)
    sLv1.players.p1.hand = [KOUDOU]
    attack(sLv1, "p1", lemuria1.instanceId)
    drain(sLv1)
    assert(onField(sLv1, "p1", KOUDOU), "Lv1でもアタック時召喚はできる")
    assert(onField(sLv1, "p2", VANILLA) && lemuria1.isRested === true, "Lv1では破壊・回復しない")

    // BP10000超しかいなければ破壊できず回復しない
    const sBig = game("lemuria-attack-big", true)
    const lemuriaBig = put(sBig, "p1", LEMURIA, 3) // Lv2
    put(sBig, "p2", LEMURIA, 5) // Lv3 BP15000
    attack(sBig, "p1", lemuriaBig.instanceId)
    drain(sBig)
    assert(onField(sBig, "p2", LEMURIA) && lemuriaBig.isRested === true, "BP10000超は破壊できず回復しない")
}

// =============================================================================
// 3. SD50-CP03 アイドル活動！
// =============================================================================

console.log("=== 3a. SD50-CP03-e1 メイン: 5枚オープン→星麗1枚手札・残り星麗はデッキ上・他は除外 ===")
{
    const s = game("idol-main", true)
    s.players.p1.deck = [SEIREI, IDOL, SEIREI2, VANILLA, VANILLA, ...Array.from({ length: 25 }, () => VANILLA)]
    s.players.p1.hand = [IDOL]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "メインで使用")
    drain(s)
    assert(s.players.p1.hand.includes(SEIREI), "星麗1枚を手札に加えた")
    assert(!s.players.p1.hand.includes(SEIREI2), "2枚目の星麗は手札に加えない")
    const top2 = s.players.p1.deck.slice(0, 2)
    assert(top2.includes(IDOL) && top2.includes(SEIREI2), `残った星麗（同名含む）はデッキの上に戻る（上2枚:${top2.join(",")}）`)
    assert(s.players.p1.excludedCards.filter((c) => c === VANILLA).length === 2, "星麗でない2枚はゲームから除外")
    assert(s.players.p1.trashCards.includes(IDOL), "使用したカードはトラッシュへ")

    // 「アイドル活動！」以外の星麗が無ければ手札に加えず、同名はデッキ上へ
    const sNone = game("idol-main-none", true)
    sNone.players.p1.deck = [IDOL, VANILLA, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 25 }, () => VANILLA)]
    sNone.players.p1.hand = [IDOL]
    assert(handleAction(sNone, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "メインで使用（対象なし）")
    drain(sNone)
    assert(sNone.players.p1.hand.length === 0, "同名しか星麗が無ければ手札に加えない")
    assert(sNone.players.p1.deck[0] === IDOL, "同名の星麗はデッキの上に戻る")
    assert(sNone.players.p1.excludedCards.filter((c) => c === VANILLA).length === 4, "他4枚は除外")
}

console.log("=== 3b. SD50-CP03-e2 フラッシュ: 星麗1体BP+2000 ===")
{
    const s = game("idol-flash", true)
    s.turnPlayer = "p2"
    const atk = put(s, "p2", VANILLA, 1)
    const seirei = put(s, "p1", SEIREI, 1) // BP2000
    const vanilla = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [IDOL]
    attack(s, "p2", atk.instanceId)
    drain(s)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュで使用")
    drain(s, { targetId: seirei.instanceId })
    assert(effectiveBp(s, "p1", seirei) === 4000, `星麗がBP+2000（実測${effectiveBp(s, "p1", seirei)}）`)
    assert(effectiveBp(s, "p1", vanilla) === 1000, "対象でないスピリットは変わらない")

    // 星麗がいなければ対象にできない
    const sNone = game("idol-flash-none", true)
    sNone.turnPlayer = "p2"
    const atk2 = put(sNone, "p2", VANILLA, 1)
    const vanilla2 = put(sNone, "p1", VANILLA, 1)
    sNone.players.p1.hand = [IDOL]
    attack(sNone, "p2", atk2.instanceId)
    drain(sNone)
    const err = handleAction(sNone, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (err === null) drain(sNone)
    assert(effectiveBp(sNone, "p1", vanilla2) === 1000, "星麗がいなければBPは上がらない")
}

// =============================================================================
// 4. SD50-CP04 Signalize!
// =============================================================================

console.log("=== 4a. SD50-CP04-e1 場外でも系統：星麗を持つ／e2 スタートステップに2コストでトラッシュから手札へ ===")
{
    const s = game("signal-family")
    assert(cardHasFamily(s, "p1", getCard(SIGNAL), "星麗"), "手札・トラッシュでも星麗を持つ")
    assert(!cardHasFamily(s, "p1", getCard(VANILLA), "星麗"), "バニラは星麗を持たない")

    // 自分のスタートステップ: 2コスト支払って手札へ（ターン1回まで）
    const s2 = game("signal-trash-return", true)
    const payer = put(s2, "p1", VANILLA, 3) // 支払い元（リザーブ払いはリフレッシュで戻り観測できない）
    s2.players.p1.trashCards = [SIGNAL, SIGNAL]
    s2.players.p1.reserve = 0
    runTurnStart(s2)
    drain(s2)
    assert(s2.players.p1.hand.filter((c) => c === SIGNAL).length === 1, "2コストで1枚だけ手札に戻る（ターン1回）")
    assert(s2.players.p1.trashCards.filter((c) => c === SIGNAL).length === 1, "2枚目はトラッシュに残る")
    assert(payer.cores === 1, `2コストをトラッシュに置いた（支払い元コア3→${payer.cores}）`)

    // 2コスト払えなければ戻らない
    const sPoor = game("signal-trash-poor", true)
    sPoor.players.p1.trashCards = [SIGNAL]
    sPoor.players.p1.reserve = 1
    runTurnStart(sPoor)
    drain(sPoor)
    assert(sPoor.players.p1.trashCards.includes(SIGNAL) && !sPoor.players.p1.hand.includes(SIGNAL), "2コスト払えなければ手札に戻らない")

    // 断ると戻らない・払わない
    const sNo = game("signal-trash-decline", true)
    sNo.players.p1.trashCards = [SIGNAL]
    runTurnStart(sNo)
    drain(sNo, { decline: true })
    assert(sNo.players.p1.trashCards.includes(SIGNAL) && !sNo.players.p1.hand.includes(SIGNAL), "断ると手札に戻らない")
    assert(sNo.players.p1.trashCores === 0, "断るとコストも払わない")

    // 相手のスタートステップでは戻らない
    const sOpp = game("signal-trash-opp", true)
    sOpp.turnPlayer = "p2"
    sOpp.players.p1.trashCards = [SIGNAL]
    runTurnStart(sOpp)
    drain(sOpp)
    assert(sOpp.players.p1.trashCards.includes(SIGNAL) && !sOpp.players.p1.hand.includes(SIGNAL), "相手のスタートステップでは戻らない")
}

console.log("=== 4b. SD50-CP04-e3 フラッシュ: 相手1体BP-7000、BP0になったら手札に戻せる ===")
{
    // BP0→手札に戻す
    const s = game("signal-flash-return", true)
    s.turnPlayer = "p2"
    const atk = put(s, "p2", HADES, 1) // BP4000
    s.players.p1.hand = [SIGNAL]
    attack(s, "p2", atk.instanceId)
    drain(s)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュで使用")
    drain(s, { targetId: atk.instanceId })
    assert(!onField(s, "p2", HADES) && s.players.p2.hand.includes(HADES), "BP0になった相手スピリットを手札に戻した")
    assert(!s.players.p2.trashCards.includes(HADES), "破壊ではなく手札戻し")

    // 手札に戻すのを断る
    const sNo = game("signal-flash-decline", true)
    sNo.turnPlayer = "p2"
    const atkNo = put(sNo, "p2", HADES, 1)
    sNo.players.p1.hand = [SIGNAL]
    attack(sNo, "p2", atkNo.instanceId)
    drain(sNo)
    assert(handleAction(sNo, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュで使用（断る）")
    drain(sNo, { targetId: atkNo.instanceId, decline: true })
    // BP0になっても破壊はされない（CONFIRMED_RULES §1）。断ればBP0のまま場に残る
    assert(onField(sNo, "p2", HADES) && effectiveBp(sNo, "p2", atkNo) === 0, "断るとBP0のまま場に残る")
    assert(!sNo.players.p2.hand.includes(HADES), "手札には戻らない")

    // BP7000超はBP-7000で生存し、手札戻しも起きない
    const sBig = game("signal-flash-big", true)
    sBig.turnPlayer = "p2"
    const big = put(sBig, "p2", LEMURIA, 5) // BP15000
    sBig.players.p1.hand = [SIGNAL]
    attack(sBig, "p2", big.instanceId)
    drain(sBig)
    assert(handleAction(sBig, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュで使用（大BP）")
    drain(sBig, { targetId: big.instanceId })
    assert(onField(sBig, "p2", LEMURIA) && effectiveBp(sBig, "p2", big) === 8000, `BP15000-7000=8000で生存（実測${effectiveBp(sBig, "p2", big)}）`)
}

// =============================================================================
// 5. SD50-CP05 カレンダーガール
// =============================================================================

console.log("=== 5. SD50-CP05-e1 星麗付与／e2 フラッシュ: バトル終了時にアタックステップ終了 ===")
{
    const s = game("calendar-family")
    assert(cardHasFamily(s, "p1", getCard(CALENDAR), "星麗"), "場外でも星麗を持つ")

    const s2 = game("calendar-flash", true)
    s2.turnPlayer = "p2"
    const atk = put(s2, "p2", VANILLA, 1)
    put(s2, "p2", VANILLA, 1) // 2体目（アタックステップが終われば攻撃できない）
    s2.players.p1.hand = [CALENDAR]
    attack(s2, "p2", atk.instanceId)
    drain(s2)
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュで使用")
    drain(s2)
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "パス1")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s2, "p1", { type: "takeLife" }) === null, "ライフで受ける→バトル終了")
    drain(s2)
    assert(s2.phase !== "attack", `バトル終了でアタックステップが終了（phase=${s2.phase}）`)
    assert((s2.turnPlayer as string) === "p1" && s2.phase === "main", "アタックステップ終了後は相手のターン（メイン）へ")

    // 使わなければバトル後もアタックステップが続く
    const s3 = game("calendar-none", true)
    s3.turnPlayer = "p2"
    const atk3 = put(s3, "p2", VANILLA, 1)
    attack(s3, "p2", atk3.instanceId)
    drain(s3)
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "パス1")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "パス2")
    assert(handleAction(s3, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    drain(s3)
    assert(s3.phase === "attack", "カレンダーガールなしではアタックステップが続く")

    // メインタイミングでは使えない
    const s4 = game("calendar-main-ng")
    s4.players.p1.hand = [CALENDAR]
    assert(handleAction(s4, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) !== null, "メインでは使用できない")
}

// =============================================================================
// 6. SD51-002 煌星第三使徒ガニメデ
// =============================================================================

console.log("=== 6a. SD51-002-e2a 召喚時 相手ネクサス1つ破壊（煌臨していなければ起源召喚なし） ===")
{
    const s = game("ganymede-summon", true)
    put(s, "p2", NEXUS, 0)
    put(s, "p2", NEXUS, 0)
    s.players.p1.hand = [GANYMEDE]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ガニメデ召喚")
    drain(s)
    assert(s.players.p2.field.nexuses.length === 1, "相手ネクサス1つを破壊")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === GANYMEDE).length === 1, "煌臨していないので追加召喚はない")

    const sNone = game("ganymede-summon-none", true)
    sNone.players.p1.hand = [GANYMEDE]
    assert(handleAction(sNone, "p1", { type: "summon", handIndex: 0 }) === null, "相手ネクサスなしでも召喚できる")
    drain(sNone)
    assert(onField(sNone, "p1", GANYMEDE), "場に出ている")
}

console.log("=== 6b. SD51-002-e1 煌臨（星竜＆コスト3以上）＋e2b 煌臨時 ネクサス破壊＋煌臨元を1コスト召喚 ===")
{
    const s = game("ganymede-kourin", true)
    const host = put(s, "p1", WHITE_WURM, 1) // 星竜・コスト6
    put(s, "p2", NEXUS, 0)
    s.players.p1.hand = [GANYMEDE]
    const err = kourinOwnAttack(s, host.instanceId, 0)
    assert(err === null, `星竜コスト6への煌臨成功: ${err ?? ""}`)
    assert(host.cardId === GANYMEDE, "ガニメデが重なった")
    assert(s.players.p2.field.nexuses.length === 0, "煌臨時も相手ネクサスを破壊")
    assert(onField(s, "p1", WHITE_WURM), "煌臨元を1コストで召喚した")

    // 煌臨元の召喚を断ると重なったまま
    const sNo = game("ganymede-kourin-decline", true)
    const hostNo = put(sNo, "p1", WHITE_WURM, 1)
    sNo.players.p1.hand = [GANYMEDE]
    assert(kourinOwnAttack(sNo, hostNo.instanceId, 0, { decline: true }) === null, "煌臨成功（断る）")
    assert(!onField(sNo, "p1", WHITE_WURM) && (hostNo.kourinOrigins ?? []).includes(WHITE_WURM), "断ると煌臨元は重なったまま")

    // 条件外し: 非星竜／星竜コスト2には煌臨できない
    const sBad1 = game("ganymede-kourin-non-seiryu", true)
    const hades = put(sBad1, "p1", HADES, 1)
    sBad1.players.p1.hand = [GANYMEDE]
    assert(kourinOwnAttack(sBad1, hades.instanceId, 0) !== null, "非星竜には煌臨できない")
    const sBad2 = game("ganymede-kourin-low", true)
    const low = put(sBad2, "p1", SEIRYU_LOW, 1)
    sBad2.players.p1.hand = [GANYMEDE]
    assert(kourinOwnAttack(sBad2, low.instanceId, 0) !== null, "星竜でもコスト3未満には煌臨できない")
}

console.log("=== 6c. SD51-002-e3 Lv2アタック時 1ドロー＋BP5000以下破壊 ===")
{
    const s = game("ganymede-attack", true)
    const gany = put(s, "p1", GANYMEDE, 3) // Lv2
    const opp = put(s, "p2", VANILLA, 1) // BP1000
    attack(s, "p1", gany.instanceId)
    drain(s, { targetId: opp.instanceId })
    assert(s.players.p1.hand.length === 1, "1枚ドローした")
    assert(!onField(s, "p2", VANILLA), "BP5000以下の相手スピリットを破壊")

    // Lv1では発揮しない
    const sLv1 = game("ganymede-attack-lv1", true)
    const gany1 = put(sLv1, "p1", GANYMEDE, 1) // Lv1
    put(sLv1, "p2", VANILLA, 1)
    attack(sLv1, "p1", gany1.instanceId)
    drain(sLv1)
    assert(sLv1.players.p1.hand.length === 0 && onField(sLv1, "p2", VANILLA), "Lv1ではドローも破壊もしない")

    // BP5000超しかいなければ破壊できないがドローはする
    const sBig = game("ganymede-attack-big", true)
    const ganyBig = put(sBig, "p1", GANYMEDE, 3)
    put(sBig, "p2", AQUILIS, 3) // Lv2 BP6000
    attack(sBig, "p1", ganyBig.instanceId)
    drain(sBig)
    assert(sBig.players.p1.hand.length === 1 && onField(sBig, "p2", AQUILIS), "BP5000超は破壊できずドローのみ")
}

// =============================================================================
// 7. SD51-003 白き超星使徒ホワイトヴルム
// =============================================================================

console.log("=== 7a. SD51-003-e2a 召喚時 BP7000以下破壊することで1ドロー（破壊時効果は発揮されない） ===")
{
    const s = game("white-summon", true)
    const touda = put(s, "p2", TOUDA, 3) // Lv2 BP3000・破壊時効果持ち
    placeBurst(s, "p2", TOUDA) // 破壊時効果のコスト用バースト（発揮されれば破棄される）
    const rested = put(s, "p1", VANILLA, 1)
    rested.isRested = true
    s.players.p1.hand = [WHITE_WURM]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ホワイトヴルム召喚")
    drain(s, { targetId: touda.instanceId })
    assert(!onField(s, "p2", TOUDA), "BP7000以下の相手スピリットを破壊")
    assert(s.players.p1.hand.length === 1, "破壊したので1枚ドロー")
    assert(onField(s, "p1", VANILLA), "破壊したスピリットの効果は発揮されない（疲労スピリットが残る）")
    assert(s.players.p2.burst === TOUDA, "破壊時効果のコスト用バーストも破棄されていない")

    // 断ると破壊もドローもしない
    const sNo = game("white-summon-decline", true)
    put(sNo, "p2", VANILLA, 1)
    sNo.players.p1.hand = [WHITE_WURM]
    assert(handleAction(sNo, "p1", { type: "summon", handIndex: 0 }) === null, "召喚（断る）")
    drain(sNo, { decline: true })
    assert(onField(sNo, "p2", VANILLA) && sNo.players.p1.hand.length === 0, "断ると破壊もドローもしない")

    // BP7000超しかいなければ払えずドローしない
    const sBig = game("white-summon-big", true)
    put(sBig, "p2", WHITE_WURM, 3) // Lv2 BP8000
    sBig.players.p1.hand = [WHITE_WURM]
    assert(handleAction(sBig, "p1", { type: "summon", handIndex: 0 }) === null, "召喚（対象なし）")
    drain(sBig)
    assert(onField(sBig, "p2", WHITE_WURM) && sBig.players.p1.hand.length === 0, "BP7000超しかいなければドローしない")
}

console.log("=== 7b. SD51-003-e2b アタック時も同じ ===")
{
    const s = game("white-attack", true)
    const wurm = put(s, "p1", WHITE_WURM, 1)
    const opp = put(s, "p2", VANILLA, 1)
    attack(s, "p1", wurm.instanceId)
    drain(s, { targetId: opp.instanceId })
    assert(!onField(s, "p2", VANILLA) && s.players.p1.hand.length === 1, "アタック時も破壊して1ドロー")

    const sNo = game("white-attack-decline", true)
    const wurmNo = put(sNo, "p1", WHITE_WURM, 1)
    put(sNo, "p2", VANILLA, 1)
    attack(sNo, "p1", wurmNo.instanceId)
    drain(sNo, { decline: true })
    assert(onField(sNo, "p2", VANILLA) && sNo.players.p1.hand.length === 0, "断ると破壊もドローもしない")
}

console.log("=== 7c. SD51-003-e1 トラッシュにあり自分が煌臨したとき1コストで召喚できる ===")
{
    const s = game("white-trash-kourin", true)
    const host = put(s, "p1", GANYMEDE, 1) // 星竜・コスト4
    s.players.p1.trashCards = [WHITE_WURM]
    s.players.p1.hand = [GANYMEDE] // ガニメデを煌臨させる
    const err = kourinOwnAttack(s, host.instanceId, 0)
    assert(err === null, `煌臨成功: ${err ?? ""}`)
    assert(onField(s, "p1", WHITE_WURM), "トラッシュから1コストで召喚された")
    assert(!s.players.p1.trashCards.includes(WHITE_WURM), "トラッシュから取り除かれた")

    // 断るとトラッシュに残る
    const sNo = game("white-trash-decline", true)
    const hostNo = put(sNo, "p1", GANYMEDE, 1)
    sNo.players.p1.trashCards = [WHITE_WURM]
    sNo.players.p1.hand = [GANYMEDE]
    assert(kourinOwnAttack(sNo, hostNo.instanceId, 0, { decline: true }) === null, "煌臨成功（断る）")
    assert(!onField(sNo, "p1", WHITE_WURM) && sNo.players.p1.trashCards.includes(WHITE_WURM), "断るとトラッシュに残る")

    // 煌臨でない通常召喚では召喚されない
    const sNormal = game("white-trash-normal", true)
    sNormal.players.p1.trashCards = [WHITE_WURM]
    sNormal.players.p1.hand = [VANILLA]
    assert(handleAction(sNormal, "p1", { type: "summon", handIndex: 0 }) === null, "通常召喚")
    drain(sNormal)
    assert(!onField(sNormal, "p1", WHITE_WURM) && sNormal.players.p1.trashCards.includes(WHITE_WURM), "通常召喚ではトラッシュから出てこない")
}

// =============================================================================
// 8. SD51-004 超星使徒コーディリア
// =============================================================================

console.log("=== 8a. SD51-004-e1 召喚時 トラッシュの超星コスト6以下を手札へ→BP10000以下破壊 ===")
{
    const s = game("cordilia-summon", true)
    const opp = put(s, "p2", AQUILIS, 1) // BP4000
    s.players.p1.trashCards = [WHITE_WURM, VANILLA] // WHITE_WURMは超星・コスト6
    s.players.p1.hand = [CORDILIA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "コーディリア召喚")
    drain(s, { targetId: opp.instanceId })
    assert(s.players.p1.hand.includes(WHITE_WURM), "トラッシュの超星コスト6を手札に戻した")
    assert(s.players.p1.trashCards.includes(VANILLA), "非超星はトラッシュに残る")
    assert(!onField(s, "p2", AQUILIS), "戻したのでBP10000以下を破壊")

    // 断ると戻さず破壊もしない
    const sNo = game("cordilia-summon-decline", true)
    put(sNo, "p2", AQUILIS, 1)
    sNo.players.p1.trashCards = [WHITE_WURM]
    sNo.players.p1.hand = [CORDILIA]
    assert(handleAction(sNo, "p1", { type: "summon", handIndex: 0 }) === null, "召喚（断る）")
    drain(sNo, { decline: true })
    assert(sNo.players.p1.trashCards.includes(WHITE_WURM) && onField(sNo, "p2", AQUILIS), "断ると戻さず破壊もしない")

    // 超星でもコスト7／非超星しか無ければ戻せず破壊もしない
    const sNone = game("cordilia-summon-none", true)
    put(sNone, "p2", AQUILIS, 1)
    sNone.players.p1.trashCards = [CORDILIA, VANILLA] // CORDILIAは超星・コスト7
    sNone.players.p1.hand = [CORDILIA]
    assert(handleAction(sNone, "p1", { type: "summon", handIndex: 0 }) === null, "召喚（対象なし）")
    drain(sNone)
    assert(!sNone.players.p1.hand.includes(CORDILIA) && onField(sNone, "p2", AQUILIS), "対象が無ければ戻さず破壊もしない")
}

console.log("=== 8b. SD51-004-e2 Lv2/3 アタックステップ開始時 トラッシュのコアを好きなだけ置く→4個以上で超星を煌臨 ===")
{
    const s = game("cordilia-step", true)
    const cordilia = put(s, "p1", CORDILIA, 2) // Lv2
    s.players.p1.trashCores = 5
    s.players.p1.hand = [GANYMEDE] // 超星スピリット
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップ開始")
    drain(s)
    assert(cordilia.cores >= 6, `トラッシュからコア4個以上を置いた（実測${cordilia.cores}）`)
    assert(cordilia.cardId === GANYMEDE && ((cordilia.kourinOrigins ?? []).includes(CORDILIA) || onField(s, "p1", CORDILIA)), "手札の超星が煌臨した（煌臨元はガニメデ効果で再召喚されうる）")

    // 煌臨を断ると手札に残る（コアは置かれる）
    const sNo = game("cordilia-step-decline", true)
    const cordiliaNo = put(sNo, "p1", CORDILIA, 2)
    sNo.players.p1.trashCores = 5
    sNo.players.p1.hand = [GANYMEDE]
    assert(handleAction(sNo, "p1", { type: "nextPhase" }) === null, "アタックステップ開始（断る）")
    drain(sNo, { declinePrompt: "煌臨" })
    assert(cordiliaNo.cores >= 6, `コアは4個以上置かれた（実測${cordiliaNo.cores}）`)
    assert(cordiliaNo.cardId === CORDILIA && sNo.players.p1.hand.includes(GANYMEDE), "断ると煌臨せず手札に残る")

    // トラッシュのコアが3個以下では煌臨できない
    const sFew = game("cordilia-step-few", true)
    const cordiliaFew = put(sFew, "p1", CORDILIA, 2)
    sFew.players.p1.trashCores = 3
    sFew.players.p1.hand = [GANYMEDE]
    assert(handleAction(sFew, "p1", { type: "nextPhase" }) === null, "アタックステップ開始（コア不足）")
    drain(sFew)
    assert(cordiliaFew.cardId === CORDILIA && sFew.players.p1.hand.includes(GANYMEDE), "4個以上置けなければ煌臨しない")
    assert(cordiliaFew.cores === 5, `置ける分（3個）は置かれる（実測${cordiliaFew.cores}）`)

    // Lv1では発揮しない
    const sLv1 = game("cordilia-step-lv1", true)
    const cordilia1 = put(sLv1, "p1", CORDILIA, 1) // Lv1
    sLv1.players.p1.trashCores = 5
    sLv1.players.p1.hand = [GANYMEDE]
    assert(handleAction(sLv1, "p1", { type: "nextPhase" }) === null, "アタックステップ開始（Lv1）")
    drain(sLv1)
    assert(cordilia1.cores === 1 && sLv1.players.p1.hand.includes(GANYMEDE), "Lv1ではコアも置かず煌臨もしない")
}

// =============================================================================
// 9. SD51-007 黒き超星使徒ブラックヴルム
// =============================================================================

console.log("=== 9a. SD51-007-e1 バースト: 相手による超星破壊後 コア2個トラッシュ→消滅で2ドロー→無償召喚 ===")
{
    const s = game("black-burst", true)
    placeBurst(s, "p1", BLACK_WURM)
    const victim = put(s, "p1", GANYMEDE, 1) // 超星
    const opp = put(s, "p2", VANILLA, 2) // コア2個（2個取られると消滅）
    const deckBefore = s.players.p1.deck.length
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, victim.instanceId)
    drain(s)
    assert(!onField(s, "p1", GANYMEDE), "超星が破壊された")
    assert(!onField(s, "p2", VANILLA), "相手スピリットのコア2個がトラッシュに置かれ消滅した")
    assert(s.players.p1.deck.length === deckBefore - 2, "消滅したので2枚ドロー")
    assert(onField(s, "p1", BLACK_WURM), "効果発揮後コストを支払わずに召喚された")

    // 消滅しなければドローしない（コア3個から2個取る）
    const sNoVanish = game("black-burst-no-vanish", true)
    placeBurst(sNoVanish, "p1", BLACK_WURM)
    const victim2 = put(sNoVanish, "p1", GANYMEDE, 1)
    const opp2 = put(sNoVanish, "p2", VANILLA, 3)
    const deckBefore2 = sNoVanish.players.p1.deck.length
    resolveAction(sNoVanish, "p2", opp2, { type: "destroy", count: 1 }, victim2.instanceId)
    drain(sNoVanish)
    assert(opp2.cores === 1 && onField(sNoVanish, "p2", VANILLA), "コア2個を取られても1個残れば消滅しない")
    assert(sNoVanish.players.p1.deck.length === deckBefore2, "消滅しなければドローしない")
    assert(onField(sNoVanish, "p1", BLACK_WURM), "召喚はされる")

    // 超星でないスピリットの破壊では効果が発揮しない
    const sNon = game("black-burst-non-chosei", true)
    placeBurst(sNon, "p1", BLACK_WURM)
    const victim3 = put(sNon, "p1", VANILLA, 1) // 非超星
    const opp3 = put(sNon, "p2", VANILLA, 2)
    resolveAction(sNon, "p2", opp3, { type: "destroy", count: 1 }, victim3.instanceId)
    drain(sNon)
    assert(opp3.cores === 2, "非超星の破壊ではコアを取らない")
    assert(!onField(sNon, "p1", BLACK_WURM), "非超星の破壊では召喚されない")

    // 自分の効果による超星破壊では発動しない
    const sSelf = game("black-burst-self", true)
    placeBurst(sSelf, "p1", BLACK_WURM)
    const victim4 = put(sSelf, "p1", GANYMEDE, 1)
    const own = put(sSelf, "p1", VANILLA, 1)
    resolveAction(sSelf, "p1", own, { type: "destroy", count: 1 }, victim4.instanceId)
    drain(sSelf)
    assert(!onField(sSelf, "p1", BLACK_WURM) && sSelf.players.p1.burst === BLACK_WURM, "自分の効果での破壊ではバーストが発動しない")
}

console.log("=== 9b. SD51-007-e2 Lv2/3アタック時 ターン1回 相手コア1個トラッシュに置くことで回復 ===")
{
    const s = game("black-attack", true)
    const black = put(s, "p1", BLACK_WURM, 2) // Lv2
    const opp = put(s, "p2", VANILLA, 2)
    attack(s, "p1", black.instanceId)
    drain(s, { targetId: opp.instanceId })
    assert(opp.cores === 1, "相手スピリットのコア1個をトラッシュに置いた")
    assert(black.isRested === false, "回復した")

    // 払うのを断ると回復しない
    const sNo = game("black-attack-decline", true)
    const blackNo = put(sNo, "p1", BLACK_WURM, 2)
    const oppNo = put(sNo, "p2", VANILLA, 2)
    attack(sNo, "p1", blackNo.instanceId)
    drain(sNo, { decline: true })
    assert(oppNo.cores === 2 && blackNo.isRested === true, "断るとコアも取らず回復もしない")

    // Lv1では発揮しない
    const sLv1 = game("black-attack-lv1", true)
    const black1 = put(sLv1, "p1", BLACK_WURM, 1) // Lv1
    const opp1 = put(sLv1, "p2", VANILLA, 2)
    attack(sLv1, "p1", black1.instanceId)
    drain(sLv1)
    assert(opp1.cores === 2 && black1.isRested === true, "Lv1では発揮しない")
}

// =============================================================================
// 10. SD51-008 神星ラニアケア
// =============================================================================

console.log("=== 10. SD51-008-e1 超星付与／e2 色・シンボル紫扱い／e3 Lv2自分のアタックステップ 超星コスト5以上に赤シンボル+1・Lv+1 ===")
{
    const s = game("laniakea-family")
    assert(cardHasFamily(s, "p1", getCard(LANIAKEA), "超星"), "場外でも超星を持つ")

    const s2 = game("laniakea-color")
    assert(effectiveCost(s2, "p1", getCard(PURPLE_MAGIC)) === 2, "ネクサスなしでは紫マジックはコスト2")
    const nexus = put(s2, "p1", LANIAKEA, 0) // Lv1
    assert(grantedColorsOf(nexus).includes("purple"), "色は紫としても扱う")
    assert(effectiveCost(s2, "p1", getCard(PURPLE_MAGIC)) === 1, "シンボルも紫として扱い紫軽減が効く")

    // Lv2＋自分のアタックステップ: 超星コスト5以上は赤シンボル+1・Lv+1扱い
    const s3 = game("laniakea-lv2-attack")
    put(s3, "p1", LANIAKEA, 2) // Lv2
    const wurm = put(s3, "p1", WHITE_WURM, 1) // 超星・コスト6・Lv1 BP5000
    const gany = put(s3, "p1", GANYMEDE, 1) // 超星・コスト4（対象外）
    s3.phase = "attack"
    refreshLevelAsOverrides(s3)
    assert(currentLevel(wurm).level === 2 && effectiveBp(s3, "p1", wurm) === 8000, `Lvを1つ上として扱う（Lv${currentLevel(wurm).level} BP${effectiveBp(s3, "p1", wurm)}）`)
    const wurmColors = instanceSymbolColors(wurm)
    assert(wurmColors.filter((c) => c === "red").length === 2, `赤シンボル1つ追加（${wurmColors.join(",")}）`)
    assert(currentLevel(gany).level === 1, "コスト5未満の超星は対象外")

    // メインステップでは働かない
    const s4 = game("laniakea-main")
    put(s4, "p1", LANIAKEA, 2)
    const wurm4 = put(s4, "p1", WHITE_WURM, 1)
    refreshLevelAsOverrides(s4)
    assert(currentLevel(wurm4).level === 1 && effectiveBp(s4, "p1", wurm4) === 5000, "メインステップではLv+1にならない")
    assert(instanceSymbolColors(wurm4).filter((c) => c === "red").length === 1, "メインステップではシンボルも増えない")

    // ネクサスLv1では働かない
    const s5 = game("laniakea-lv1")
    put(s5, "p1", LANIAKEA, 0) // Lv1
    const wurm5 = put(s5, "p1", WHITE_WURM, 1)
    s5.phase = "attack"
    refreshLevelAsOverrides(s5)
    assert(currentLevel(wurm5).level === 1, "ネクサスLv1ではLv+1にならない")

    // 相手のアタックステップでは働かない
    const s6 = game("laniakea-opp-attack")
    put(s6, "p1", LANIAKEA, 2)
    const wurm6 = put(s6, "p1", WHITE_WURM, 1)
    s6.phase = "attack"
    s6.turnPlayer = "p2"
    refreshLevelAsOverrides(s6)
    assert(currentLevel(wurm6).level === 1, "相手のアタックステップではLv+1にならない")
}

// =============================================================================
// 11. SD51-009 ノヴァドロー
// =============================================================================

console.log("=== 11a. SD51-009-e2 メイン: 2ドロー→ヴィオレ魔ゐのコア1個ボイドに置くことで1ドロー ===")
{
    const s = game("nova-main", true)
    const viole = put(s, "p1", VIOLE, 2)
    s.players.p1.hand = [NOVA_DRAW]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "メインで使用")
    drain(s)
    assert(s.players.p1.hand.length === 3, `2+1枚ドロー（手札${s.players.p1.hand.length}枚）`)
    assert(viole.cores === 1, "ヴィオレ魔ゐのコア1個をボイドに置いた")

    // 断ると追加ドローなし
    const sNo = game("nova-main-decline", true)
    const violeNo = put(sNo, "p1", VIOLE, 2)
    sNo.players.p1.hand = [NOVA_DRAW]
    assert(handleAction(sNo, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "メインで使用（断る）")
    drain(sNo, { decline: true })
    assert(sNo.players.p1.hand.length === 2 && violeNo.cores === 2, "断ると2ドローのみでコアも減らない")

    // ヴィオレ魔ゐがいなければ追加ドローなし
    const sNone = game("nova-main-none", true)
    sNone.players.p1.hand = [NOVA_DRAW]
    assert(handleAction(sNone, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "メインで使用（対象なし）")
    drain(sNone)
    assert(sNone.players.p1.hand.length === 2, "対象が無ければ2ドローのみ")
}

console.log("=== 11b. SD51-009-e1 ゼロカウンター: BP合計10000まで破壊→1コストで手札に戻る ===")
{
    const s = game("nova-zero", true)
    put(s, "p1", HADES, 1) // BP4000（既存）
    put(s, "p1", AQUILIS, 1) // BP4000（既存）
    s.players.p2.hand = [NOVA_DRAW]
    s.players.p1.hand = [VANILLA] // BP1000を無償召喚（合計9000まで破壊できる）
    resolveAction(s, "p1", null, { type: "summon", from: "hand" } as never)
    drain(s, { zeroCard: NOVA_DRAW })
    assert(s.players.p1.field.spirits.length === 0, "BP合計10000までの相手スピリットを破壊した")
    assert(s.players.p2.hand.includes(NOVA_DRAW), "1コスト支払って手札に戻った")
    assert(s.players.p2.trashCores >= 1, "1コストをトラッシュに置いた")

    // 1コスト支払いを断るとトラッシュへ
    const sNo = game("nova-zero-decline-pay", true)
    sNo.players.p2.hand = [NOVA_DRAW]
    sNo.players.p1.hand = [VANILLA]
    resolveAction(sNo, "p1", null, { type: "summon", from: "hand" } as never)
    drain(sNo, { zeroCard: NOVA_DRAW, declinePrompt: "手札に戻" })
    assert(sNo.players.p1.field.spirits.length === 0, "破壊自体は起きる")
    assert(!sNo.players.p2.hand.includes(NOVA_DRAW) && sNo.players.p2.trashCards.includes(NOVA_DRAW), "断るとトラッシュへ")

    // 提示しないと何も起きない
    const sSkip = game("nova-zero-skip", true)
    sSkip.players.p2.hand = [NOVA_DRAW]
    sSkip.players.p1.hand = [VANILLA]
    resolveAction(sSkip, "p1", null, { type: "summon", from: "hand" } as never)
    drain(sSkip, { zeroCard: null })
    assert(onField(sSkip, "p1", VANILLA) && sSkip.players.p2.hand.includes(NOVA_DRAW), "提示しなければ破壊も使用もしない")

    // コストを支払った通常召喚には割り込まない
    const sPaid = game("nova-zero-paid", true)
    sPaid.players.p2.hand = [NOVA_DRAW]
    sPaid.players.p1.hand = [VANILLA]
    assert(handleAction(sPaid, "p1", { type: "summon", handIndex: 0 }) === null, "通常召喚")
    assert(sPaid.pendingChoice === null, "通常召喚ではゼロカウンター提示が出ない")
    assert(onField(sPaid, "p1", VANILLA), "召喚されたスピリットは残る")
}

CARD_DB.delete(VIOLE)
CARD_DB.delete(SEIRYU_LOW)
}

{
// smoke パート9905（#2327 u05: P19-09/10/15・SJ19-05〜08・PB02-G05・PB05-D01〜D04 の場面テスト）
// 親が part2144 へ統合する前提の単独ファイル。期待値は各カードの効果文から書く。

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000/4000・バニラ）

// ── テスト用ダミー（条件の切り分け用。末尾で削除して他パートへ漏らさない） ──
const BASE = getCard(VANILLA)
type DummyPatch = Record<string, unknown>
function dummy(id: string, patch: DummyPatch): string {
    CARD_DB.set(id, {
        ...BASE,
        cardId: id,
        name: `テスト${id}`,
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        effect: "",
        effects: [],
        ...patch,
    } as never)
    return id
}
const KAMEN5 = dummy("T9905-KAMEN5", { name: "テスト仮面5", colors: ["green"], cost: 5, family: ["仮面"], symbol: ["green"] })
const KAMEN7 = dummy("T9905-KAMEN7", { name: "テスト仮面7", colors: ["green"], cost: 7, family: ["仮面"], symbol: ["green"] })
const KASHIN = dummy("T9905-KASHIN", { name: "テスト化神", colors: ["yellow"], cost: 5, family: ["化神"], symbol: ["yellow"], levels: [{ level: 1, cores: 1, bp: 5000 }] })
const SHUKUN = dummy("T9905-SHUKUN", { name: "テスト主君", colors: ["yellow"], cost: 5, family: ["主君"], symbol: ["yellow"], levels: [{ level: 1, cores: 1, bp: 5000 }] })
const RED4 = dummy("T9905-RED4", { name: "テスト赤4", cost: 4, levels: [{ level: 1, cores: 1, bp: 5000 }] })
const RED3 = dummy("T9905-RED3", { name: "テスト赤3", cost: 3 })
const BLUE5 = dummy("T9905-BLUE5", { name: "テスト青5", colors: ["blue"], cost: 5, symbol: ["blue"] })
const BP5000 = dummy("T9905-BP5000", { name: "テストBP5000", levels: [{ level: 1, cores: 1, bp: 5000 }] })
const BP6000 = dummy("T9905-BP6000", { name: "テストBP6000", levels: [{ level: 1, cores: 1, bp: 6000 }] })
const BP10000 = dummy("T9905-BP10000", { name: "テストBP10000", levels: [{ level: 1, cores: 1, bp: 10000 }] })
const BP11000 = dummy("T9905-BP11000", { name: "テストBP11000", levels: [{ level: 1, cores: 1, bp: 11000 }] })
const FONNINA = dummy("T9905-FONNINA", { name: "テストフォンニーナ", colors: ["yellow"], symbol: ["yellow"] })
const RIAS = dummy("T9905-RIAS", { name: "テストリアス・ウロヴォルン", colors: ["yellow"], symbol: ["yellow"] })
const RIORU = dummy("T9905-RIORU", { name: "テストリオル・ティーダ", colors: ["yellow"], symbol: ["yellow"] })
const NOA7 = dummy("T9905-NOA7", { name: "テストノア・フルール7", colors: ["yellow"], cost: 7, symbol: ["yellow"] })
const NOA5 = dummy("T9905-NOA5", { name: "テストノア・フルール5", colors: ["yellow"], cost: 5, symbol: ["yellow"] })
const WHITE_SYM = dummy("T9905-WSYM", { name: "テスト白シンボル", colors: ["white"], symbol: ["white"] })
const GREEN_SYM = dummy("T9905-GSYM", { name: "テスト緑シンボル", colors: ["green"], symbol: ["green"] })
const ULT = dummy("T9905-ULT", {
    name: "テストアルティメット", type: "ultimate", cost: 5,
    levels: [{ level: 3, cores: 1, bp: 8000 }, { level: 4, cores: 3, bp: 12000 }],
    symbol: ["ultimate"],
})
// 破壊されたとき1枚ドローするスピリット（「破壊した効果は発揮されない」の確認用）
const DRAW_ON_DESTROY = dummy("T9905-DOD", {
    name: "テスト破壊時ドロー",
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    effects: [{ id: "T9905-DOD-e1", kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
})
function braveDummy(color: string): string {
    return dummy(`T9905-BRAVE-${color.toUpperCase()}`, {
        name: `テスト${color}ブレイヴ`, type: "brave", colors: [color], cost: 2,
        levels: [{ level: 1, cores: 1, bp: 1000 }], symbol: [],
        braveLevels: [{ level: 1, cores: 0, bp: 1000 }],
        braveCondition: { minCost: 4 }, braveKind: "normal",
    })
}
const BRAVE_RED = braveDummy("red")
const BRAVE_WHITE = braveDummy("white")
const BRAVE_BLUE = braveDummy("blue")
const BRAVE_GREEN = braveDummy("green")
function magicDummy(id: string, color: string, timing: string): string {
    return dummy(id, {
        name: `テスト${color}破壊マジック`, type: "magic", colors: [color], cost: 1,
        levels: [], symbol: [], flash: timing === "flash",
        effects: [{ id: `${id}-e1`, kind: "magic", timing, action: { type: "destroy", count: 1, filter: { kinds: ["spirit"] } } }],
    })
}
const MAGIC_PURPLE = magicDummy("T9905-MAG-PURPLE", "purple", "main")
const MAGIC_RED = magicDummy("T9905-MAG-RED", "red", "main")
const MAGIC_WHITE_FLASH = magicDummy("T9905-MAG-WHITE-F", "white", "flash")
const MAGIC_RED_FLASH = magicDummy("T9905-MAG-RED-F", "red", "flash")
// 白の【アクセル】持ちダミー（SJ19-05 e5 の白アクセル封じ確認用）
const ACCEL_WHITE = dummy("T9905-ACCEL-WHITE", {
    name: "テスト白アクセル", colors: ["white"], symbol: ["white"], flash: true,
    effects: [{ id: "T9905-ACCEL-WHITE-e1", kind: "handActivated", timing: "flash", cost: { pay: 1, reduction: [] }, asSpiritEffect: true, action: { type: "draw", count: 1 } }],
})
// 相手の『召喚時』効果発揮後に1枚ドローするバースト（バースト抑制の確認用）
const BURST_DRAW = dummy("T9905-BURST", {
    name: "テストバースト", type: "magic", colors: ["purple"], cost: 1, levels: [], symbol: [],
    effects: [{ id: "T9905-BURST-e1", kind: "burst", event: "opponentSummonEffectResolved", action: { type: "draw", count: 1 } }],
})
// 相手の効果でスピリット/ブレイヴが召喚された後1枚ドローするバースト（SJ19-05・06の抑制確認用）
const BURST_EFFECT_SUMMONED = dummy("T9905-BURST-ES", {
    name: "テスト効果召喚後バースト", type: "magic", colors: ["purple"], cost: 1, levels: [], symbol: [],
    effects: [{ id: "T9905-BURST-ES-e1", kind: "burst", event: "opponentEffectSummoned", byOpponentEffectOnly: true, action: { type: "draw", count: 1 } }],
})
// デッキに戻らない耐性を持つBP4000スピリット（PB05-D02の数え方の確認用）
const NO_DECK_RETURN = dummy("T9905-NO-DECK-RETURN", {
    name: "テストデッキ戻り耐性", levels: [{ level: 1, cores: 1, bp: 4000 }],
    effects: [{ id: "T9905-NO-DECK-RETURN-e1", kind: "immunityGrant", levels: [1], target: "self", against: "bounce", toDeck: true }],
})
const DUMMY_IDS = [...CARD_DB.keys()].filter((id) => id.startsWith("T9905-"))

console.log("=== 前提: カードの機械確認 ===")
{
    const expect: [string, string, string, number][] = [
        ["P19-09", "仮面ライダーゼロワン ライジングホッパー ［2］", "spirit", 4],
        ["P19-10", "仮面ライダーゼロワン ライジングホッパー ［3］", "spirit", 5],
        ["P19-15", "武人の語り部クロエ", "spirit", 4],
        ["SJ19-05", "赤の光導騎士ゾディアック・アポロドラゴン", "spirit", 6],
        ["SJ19-06", "白の光導騎士ゾディアック・アポロドラゴン", "spirit", 6],
        ["SJ19-07", "青の光導騎士ゾディアック・アポロドラゴン", "spirit", 6],
        ["SJ19-08", "緑の光導騎士ゾディアック・アポロドラゴン", "spirit", 6],
        ["PB02-G05", "宇宙超怪獣キングギドラ（1968）", "spirit", 6],
        ["PB05-D01", "［チョコレート大作戦］フォンニーナ", "spirit", 4],
        ["PB05-D02", "［チョコレート大作戦］レイ・オーバ", "spirit", 4],
        ["PB05-D03", "［チョコレート大作戦］リアス・ウロヴォルン", "spirit", 5],
        ["PB05-D04", "［チョコレート大作戦］ノア・フルール", "spirit", 7],
    ]
    for (const [id, name, type, cost] of expect) {
        const c = getCard(id)
        assert(c.name === name && c.type === type && c.cost === cost, `${id}は${name}（${type}・コスト${cost}）`)
    }
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(KAMEN5).family.includes("仮面") && getCard(KAMEN5).cost === 5, "KAMEN5は仮面コスト5")
    assert(getCard(BRAVE_RED).type === "brave" && getCard(BRAVE_WHITE).type === "brave", "ブレイヴダミーはbrave")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function combine(s: GameState, pid: PlayerId, host: CardInstance, braveCardId: string): CardInstance {
    const brave = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}
function fieldIds(s: GameState, pid: PlayerId): string[] {
    return s.players[pid].field.spirits.map((i) => i.cardId)
}
function answer(s: GameState, resp: { instanceId?: string; option?: string; cardIndex?: number; order?: string[] }): string | null {
    const pc = s.pendingChoice
    if (!pc) return "pendingChoiceが無い"
    return act(s, pc.pid, { type: "resolveChoice", ...resp })
}
function chooseOption(s: GameState, substr: string): string | null {
    const pc = s.pendingChoice
    const opt = pc?.options?.find((o) => o.includes(substr))
    if (!pc || opt === undefined) return `選択肢に「${substr}」が無い（${JSON.stringify(pc?.options)}）`
    return answer(s, { option: opt })
}
function skipChoice(s: GameState): string | null {
    const err = answer(s, {})
    assert(err === null, `skipChoiceの答えが受け付けられる（${s.pendingChoice?.prompt} / err=${err}）`)
    return err
}
// フラッシュタイミングを両者パスで閉じる
function closeFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && s.battle && guard++ < 10) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

// ═══════════════ P19-09 仮面ライダーゼロワン ライジングホッパー ［2］ ═══════════════
console.log("=== P19-09 e1: 名前に「仮面ライダーゼロワン ライジングホッパー」が入っているものとして扱う ===")
{
    const s = game("p1909-e1")
    const me = put(s, "p1", "P19-09", 1)
    assert((me.namesAsContinuous ?? []).includes("仮面ライダーゼロワン ライジングホッパー"), "名前扱いが付く")
}
console.log("=== P19-09 e3: お互いのアタックステップ、仮面1体につきBP+1000 ===")
{
    const s = game("p1909-e3")
    const me = put(s, "p1", "P19-09", 1) // Lv1 BP3000・自身も仮面
    put(s, "p1", KAMEN5, 1)
    put(s, "p1", VANILLA, 1) // 仮面でない味方は数えない
    assert(effectiveBp(s, "p1", me) === 3000, "メインステップではBP+なし（3000）")
    act(s, "p1", { type: "nextPhase" })
    assert(effectiveBp(s, "p1", me) === 5000, "自分のアタックステップ：仮面2体でBP+2000（5000）")
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", me) === 5000, "相手のアタックステップでもBP+2000（お互いの）")
}
{
    const s = game("p1909-e3b")
    const me = put(s, "p1", "P19-09", 3) // Lv2 BP5000
    act(s, "p1", { type: "nextPhase" })
    assert(effectiveBp(s, "p1", me) === 6000, "Lv2・仮面は自身のみでBP+1000（6000）")
}
console.log("=== P19-09 e2: 【チェンジ：コスト3】ボイドからコア1個をトラッシュへ＋仮面コスト6以下と回復状態で入れ替え ===")
{
    const s = game("p1909-e2", true)
    const host = put(s, "p1", KAMEN5, 1)
    host.isRested = true
    s.players.p1.hand = ["P19-09"]
    const err = act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "P19-09-e2" })
    assert(err === null, "チェンジを使用できる")
    assert(s.pendingChoice !== null, "入れ替え先の選択待ちになる")
    const err2 = answer(s, { instanceId: host.instanceId })
    assert(err2 === null, "入れ替え先を選べる")
    assert(fieldIds(s, "p1").includes("P19-09"), "P19-09がフィールドに出る")
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "P19-09")!
    assert((me.isRested as boolean) === false, "回復状態で入れ替わる")
    assert(s.players.p1.hand.includes(KAMEN5), "入れ替えられた仮面は手札に戻る")
    assert(s.players.p1.reserve === 17, "コスト3を支払う（リザーブ20→17）")
    assert(s.players.p1.trashCores === 4, "支払い3個＋ボイドから1個でトラッシュのコア4個")
}
console.log("=== P19-09 e2: 入れ替えを断る／入れ替え先が無い（仮面コスト7のみ）→破棄 ===")
{
    const s = game("p1909-e2-decline", true)
    const host = put(s, "p1", KAMEN5, 1)
    s.players.p1.hand = ["P19-09"]
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "P19-09-e2" })
    assert(s.pendingChoice !== null, "入れ替えの選択待ちになる")
    skipChoice(s)
    if (s.pendingChoice) skipChoice(s)
    assert(!fieldIds(s, "p1").includes("P19-09"), "断るとフィールドに出ない")
    assert(s.players.p1.trashCards.includes("P19-09"), "断るとこのカードは破棄される")
    assert(fieldIds(s, "p1").includes(KAMEN5) && host.isRested === false, "仮面はそのまま残る")
    assert(s.players.p1.trashCores === 4, "ボイドからコア1個は置かれている（支払い3＋1）")
}
{
    const s = game("p1909-e2-nocand")
    put(s, "p1", KAMEN7, 1) // 仮面だがコスト7で対象外
    s.players.p1.hand = ["P19-09"]
    const err = act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "P19-09-e2" })
    assert(err === null, "入れ替え先が無くてもチェンジは使用できる")
    assert(s.players.p1.trashCards.includes("P19-09"), "入れ替え先が無いので破棄される")
    assert(fieldIds(s, "p1").includes(KAMEN7), "コスト7の仮面は入れ替わらない")
}

// ═══════════════ P19-10 仮面ライダーゼロワン ライジングホッパー ［3］ ═══════════════
console.log("=== P19-10 e1: 名前扱い ===")
{
    const s = game("p1910-e1")
    const me = put(s, "p1", "P19-10", 1)
    assert((me.namesAsContinuous ?? []).includes("仮面ライダーゼロワン ライジングホッパー"), "名前扱いが付く")
}
console.log("=== P19-10 e2: 【チェンジ：コスト3】デッキ上2枚オープン→仮面コスト5以下を無償召喚、残り破棄、入れ替え ===")
{
    const s = game("p1910-e2", true)
    const host = put(s, "p1", KAMEN5, 1)
    host.isRested = true
    s.players.p1.deck = [KAMEN5, VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    s.players.p1.hand = ["P19-10"]
    const err = act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "P19-10-e2" })
    assert(err === null, "チェンジを使用できる")
    // オープンした中から召喚するカードの選択
    assert(s.pendingChoice !== null, "召喚するカードの選択待ちになる")
    const pc = s.pendingChoice!
    const idx = (pc.cardIndices ?? []).find((i) => pc.cardIds?.[i] === KAMEN5) ?? pc.cardIndices?.[0]
    answer(s, { cardIndex: idx! })
    // コアを置く数の選択が出たらLv1で答える
    if (s.pendingChoice?.kind === "option") chooseOption(s, "コア")
    // 入れ替え先の選択
    if (s.pendingChoice) answer(s, { instanceId: host.instanceId })
    assert(fieldIds(s, "p1").filter((id) => id === KAMEN5).length === 1, "オープンした仮面コスト5が召喚される（元の仮面は手札へ）")
    assert(fieldIds(s, "p1").includes("P19-10"), "P19-10と入れ替わる")
    assert(s.players.p1.hand.includes(KAMEN5), "入れ替えられた仮面は手札に戻る")
    assert(s.players.p1.trashCards.includes(VANILLA), "残ったカードは破棄される")
    assert(s.players.p1.reserve === 16, "チェンジ3＋召喚したスピリットのコア1（無償召喚）でリザーブ20→16")
}
console.log("=== P19-10 e2: 合うカードが無い（バニラ＋仮面コスト7）→2枚とも破棄、入れ替えはできる ===")
{
    const s = game("p1910-e2-nomatch", true)
    const host = put(s, "p1", KAMEN5, 1)
    s.players.p1.deck = [VANILLA, KAMEN7, ...Array.from({ length: 38 }, () => VANILLA)]
    s.players.p1.hand = ["P19-10"]
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "P19-10-e2" })
    if (s.pendingChoice?.kind === "card") skipChoice(s)
    if (s.pendingChoice) answer(s, { instanceId: host.instanceId })
    assert(s.players.p1.trashCards.includes(VANILLA) && s.players.p1.trashCards.includes(KAMEN7), "オープンした2枚とも破棄される")
    assert(fieldIds(s, "p1").includes("P19-10"), "入れ替えはできる")
    assert(!fieldIds(s, "p1").includes(KAMEN7), "仮面コスト7は召喚されない")
}
console.log("=== P19-10 e2: 召喚を断る（「召喚できる」） ===")
{
    const s = game("p1910-e2-decline", true)
    const host = put(s, "p1", KAMEN5, 1)
    s.players.p1.deck = [KAMEN5, VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    s.players.p1.hand = ["P19-10"]
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "P19-10-e2" })
    assert(s.pendingChoice !== null, "召喚の選択待ちになる")
    skipChoice(s) // 召喚しない
    if (s.pendingChoice) answer(s, { instanceId: host.instanceId })
    assert(s.players.p1.trashCards.includes(KAMEN5), "断るとオープンした仮面も破棄される")
    assert(fieldIds(s, "p1").includes("P19-10"), "入れ替えはできる")
}
console.log("=== P19-10 e3: Lv2･Lv3『アタック時』相手のバーストは発動できない ===")
{
    const s = game("p1910-e3")
    const me = put(s, "p1", "P19-10", 3) // Lv2
    put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(lockedFor(s, "p2", "burst") === false, "アタック前はバースト封じなし")
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(lockedFor(s, "p2", "burst") === true, "Lv2のアタック中は相手のバースト発動不可")
}
{
    const s = game("p1910-e3-lv1")
    const me = put(s, "p1", "P19-10", 1) // Lv1
    put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(lockedFor(s, "p2", "burst") === false, "Lv1のアタックではバースト封じなし")
}

// ═══════════════ P19-15 武人の語り部クロエ ═══════════════
console.log("=== P19-15 e1+e2: マジックとしても扱う／フラッシュ：トラッシュの[ソウルコア]を化神に置き、無償召喚できる ===")
{
    const s = game("p1915-e2")
    enableSoulCore(s, { zone: "trash" })
    const kashin = put(s, "p1", KASHIN, 1)
    s.players.p1.hand = ["P19-15"]
    const reserveBefore = s.players.p1.reserve
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, "マジックとしてフラッシュで使用できる")
    assert(kashin.soulCoreOn === true, "[ソウルコア]が化神に置かれる")
    assert(fieldIds(s, "p1").includes("P19-15"), "トラッシュに置かずに召喚される")
    assert(!s.players.p1.trashCards.includes("P19-15"), "トラッシュには行かない")
    // コスト4・軽減黄2、化神の黄シンボル1つで支払い3＋召喚コア1
    assert(s.players.p1.reserve === reserveBefore - 4, "支払い3＋維持コア1でリザーブが4減る")
}
{
    // スピリットとしても召喚できる
    const s = game("p1915-summon")
    s.players.p1.hand = ["P19-15"]
    const err = act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null && fieldIds(s, "p1").includes("P19-15"), "スピリットとして召喚もできる")
}
console.log("=== P19-15 e2: 化神がいない（主君のみ）／[ソウルコア]がトラッシュに無い ===")
{
    const s = game("p1915-e2-nokashin")
    enableSoulCore(s, { zone: "trash" })
    const shukun = put(s, "p1", SHUKUN, 1)
    s.players.p1.hand = ["P19-15"]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(shukun.soulCoreOn !== true, "主君には[ソウルコア]は置かれない（化神のみ）")
    assert(s.players.p1.soulCore?.zone === "trash", "[ソウルコア]はトラッシュに残る")
    void err
}
console.log("=== P19-15 e2: ターンに1回（同名2枚目） ===")
{
    const s = game("p1915-e2-once")
    enableSoulCore(s, { zone: "trash" })
    put(s, "p1", KASHIN, 1)
    s.players.p1.hand = ["P19-15", "P19-15"]
    const err1 = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err1 === null, "1枚目は使用できる")
    const err2 = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err2 !== null, "同名2枚目は同じターンに使用できない")
}
console.log("=== P19-15 e2: 召喚を断る（「召喚できる」） ===")
{
    const s = game("p1915-e2-decline", true)
    enableSoulCore(s, { zone: "trash" })
    const kashin = put(s, "p1", KASHIN, 1)
    s.players.p1.hand = ["P19-15"]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(chooseOption(s, "トラッシュに置く") === null, "「トラッシュに置く」を選べる")
    assert(kashin.soulCoreOn === true, "[ソウルコア]は化神に置かれる")
    assert(!fieldIds(s, "p1").includes("P19-15"), "断ると召喚されない")
    assert(s.players.p1.trashCards.includes("P19-15"), "断ると使用したカードはトラッシュに置かれる")
}
console.log("=== P19-15 e3: Lv2･Lv3『自分のアタックステップ』[ソウルコア]のある化神/主君のシンボルを同じシンボル2つに ===")
{
    const s = game("p1915-e3")
    enableSoulCore(s)
    const chloe = put(s, "p1", "P19-15", 2) // Lv2
    const kashin = put(s, "p1", KASHIN, 2)
    // [ソウルコア]を化神に置いた状態にする
    s.players.p1.soulCore = { zone: "instance", instanceId: kashin.instanceId }
    kashin.soulCoreOn = true
    refreshLevelAsOverrides(s)
    assert((kashin.symbolsOverrideContinuous ?? []).length !== 2, "メインステップではシンボル2つにならない")
    act(s, "p1", { type: "nextPhase" })
    refreshLevelAsOverrides(s)
    assert(JSON.stringify(kashin.symbolsOverrideContinuous) === JSON.stringify(["yellow", "yellow"]), "自分のアタックステップで黄シンボル2つになる")
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert((kashin.symbolsOverrideContinuous ?? []).length !== 2, "相手のアタックステップではならない")
    void chloe
}
{
    const s = game("p1915-e3-lv1")
    enableSoulCore(s)
    put(s, "p1", "P19-15", 1) // Lv1
    const kashin = put(s, "p1", KASHIN, 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: kashin.instanceId }
    kashin.soulCoreOn = true
    act(s, "p1", { type: "nextPhase" })
    refreshLevelAsOverrides(s)
    assert((kashin.symbolsOverrideContinuous ?? []).length !== 2, "クロエLv1ではシンボル2つにならない")
}
{
    const s = game("p1915-e3-nosoul")
    enableSoulCore(s)
    put(s, "p1", "P19-15", 2) // Lv2
    const kashin = put(s, "p1", KASHIN, 1) // [ソウルコア]なし
    act(s, "p1", { type: "nextPhase" })
    refreshLevelAsOverrides(s)
    assert((kashin.symbolsOverrideContinuous ?? []).length !== 2, "[ソウルコア]が無い化神はシンボル2つにならない")
}

// ═══════════════ SJ19-05〜08 共通（軽減色・召喚時ブレイヴ） ═══════════════
function reductionScene(cardId: string, otherColors: string[], symA: string, symB: string): void {
    console.log(`=== ${cardId} e1: 軽減シンボルは${otherColors.join("/")}としても扱う ===`)
    const s = game(`${cardId}-e1`)
    assert(effectiveCost(s, "p1", getCard(cardId)) === 6, "シンボルなしではコスト6")
    put(s, "p1", symA, 1)
    put(s, "p1", symB, 1)
    assert(effectiveCost(s, "p1", getCard(cardId)) === 4, "他色シンボル2つで軽減2（コスト4）")
}
reductionScene("SJ19-05", ["紫", "緑", "白", "黄", "青"], WHITE_SYM, GREEN_SYM)
reductionScene("SJ19-06", ["赤", "紫", "緑", "黄", "青"], VANILLA, GREEN_SYM)
reductionScene("SJ19-07", ["赤", "紫", "緑", "白", "黄"], VANILLA, WHITE_SYM)
reductionScene("SJ19-08", ["赤", "紫", "白", "黄", "青"], VANILLA, WHITE_SYM)

function braveSummonScene(cardId: string, brave: string, wrongBrave: string, colorName: string): void {
    console.log(`=== ${cardId} e2: 召喚時、手札の${colorName}のブレイヴを無償召喚できる（合体先選択） ===`)
    {
        const s = game(`${cardId}-e2`, true)
        s.players.p1.hand = [cardId, brave]
        const err = act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(err === null, "召喚できる")
        assert(s.pendingChoice !== null, "召喚時効果の発動確認が出る")
        chooseOption(s, "発動する")
        const host = s.players.p1.field.spirits.find((i) => i.cardId === cardId)!
        assert(s.pendingChoice !== null, "ブレイヴの合体先選択が出る")
        answer(s, { instanceId: host.instanceId })
        answerCoreLevel(s, "p1") // 直接合体でも置くコアを選ぶ（#2358。先頭＝コア0個）
        assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === brave), `${colorName}のブレイヴが合体状態で召喚される`)
        assert(s.players.p1.hand.length === 0, "手札のブレイヴは場に出る")
        assert(s.players.p1.reserve === 13, "召喚コスト6＋維持コア1のみ（ブレイヴは無償）")
    }
    console.log(`=== ${cardId} e2: 発動を断る／色の合わないブレイヴしか無い ===`)
    {
        const s = game(`${cardId}-e2-decline`, true)
        s.players.p1.hand = [cardId, brave]
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.pendingChoice !== null, "発動確認が出る")
        skipChoice(s)
        assert(s.players.p1.hand.includes(brave), "断るとブレイヴは手札に残る")
        assert(s.players.p1.field.combinedBraves.length === 0, "合体しない")
    }
    {
        const s = game(`${cardId}-e2-wrong`)
        s.players.p1.hand = [cardId, wrongBrave]
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.players.p1.hand.includes(wrongBrave), "色の合わないブレイヴは召喚されない")
        assert(s.players.p1.field.combinedBraves.length === 0 && !fieldIds(s, "p1").includes(wrongBrave), "場にも出ない")
    }
}
braveSummonScene("SJ19-05", BRAVE_RED, BRAVE_WHITE, "赤")
braveSummonScene("SJ19-06", BRAVE_WHITE, BRAVE_RED, "白")
braveSummonScene("SJ19-07", BRAVE_BLUE, BRAVE_RED, "青")
braveSummonScene("SJ19-08", BRAVE_GREEN, BRAVE_RED, "緑")

console.log("=== SJ19-05/06 e2: この効果で相手のバーストは発動できない（SJ19-08は抑制なし） ===")
for (const [cardId, brave, suppressed] of [["SJ19-05", BRAVE_RED, true], ["SJ19-06", BRAVE_WHITE, true], ["SJ19-08", BRAVE_GREEN, false]] as const) {
    const s = game(`${cardId}-burst`)
    placeBurst(s, "p2", BURST_DRAW)
    s.players.p1.hand = [cardId, brave]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    if (suppressed) {
        assert(s.players.p2.burst === BURST_DRAW, `${cardId}: 相手のバーストは発動せずセットされたまま`)
        assert(s.players.p2.hand.length === 0, `${cardId}: バーストのドローも起きない`)
    } else {
        assert(s.players.p2.burst === null, `${cardId}: 抑制が無いので相手のバーストが発動する`)
        assert(s.players.p2.hand.length === 1, `${cardId}: バーストで1枚ドローする`)
    }
}

console.log("=== SJ19-05/06 e2: 「相手の効果で召喚された後」のバーストも発動できない（合体／スピリット状態） ===")
for (const [cardId, brave] of [["SJ19-05", BRAVE_RED], ["SJ19-06", BRAVE_WHITE]] as const) {
    const s = game(`${cardId}-burst-es-combine`, true)
    placeBurst(s, "p2", BURST_EFFECT_SUMMONED)
    s.players.p1.hand = [cardId, brave]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    chooseOption(s, "発動する")
    const host = s.players.p1.field.spirits.find((i) => i.cardId === cardId)!
    assert(s.pendingChoice !== null, `${cardId}: ブレイヴの合体先選択が出る`)
    answer(s, { instanceId: host.instanceId })
    answerCoreLevel(s, "p1") // 直接合体でも置くコアを選ぶ（#2358。先頭＝コア0個）
    assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === brave), `${cardId}: ブレイヴが合体状態で召喚される（前提）`)
    assert(s.pendingChoice === null, `${cardId}: バースト発動の確認が出ない`)
    assert(s.players.p2.burst === BURST_EFFECT_SUMMONED, `${cardId}: 相手の「効果で召喚された後」バーストは発動しない`)
    assert(s.players.p2.hand.length === 0, `${cardId}: バーストのドローも起きない`)
    const s2 = game(`${cardId}-burst-es-spirit`, true)
    placeBurst(s2, "p2", BURST_EFFECT_SUMMONED)
    s2.players.p1.hand = [cardId, brave]
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    chooseOption(s2, "発動する")
    assert(s2.pendingChoice !== null, `${cardId}: ブレイヴの合体先選択が出る`)
    skipChoice(s2)
    answerCoreLevel(s2, "p1")
    assert(fieldIds(s2, "p1").includes(brave), `${cardId}: ブレイヴがスピリット状態で召喚される（前提）`)
    assert(s2.pendingChoice === null, `${cardId}: バースト発動の確認が出ない`)
    assert(s2.players.p2.burst === BURST_EFFECT_SUMMONED, `${cardId}: スピリット状態でも相手のバーストは発動しない`)
    assert(s2.players.p2.hand.length === 0, `${cardId}: バーストのドローも起きない`)
}
console.log("=== SJ19-08 e2: 抑制の無い効果での召喚なら「効果で召喚された後」のバーストが発動する ===")
{
    const s = game("SJ19-08-burst-es")
    placeBurst(s, "p2", BURST_EFFECT_SUMMONED)
    s.players.p1.hand = ["SJ19-08", BRAVE_GREEN]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(fieldIds(s, "p1").includes(BRAVE_GREEN) || s.players.p1.field.combinedBraves.some((b) => b.cardId === BRAVE_GREEN), "ブレイヴが召喚される（前提）")
    assert(s.players.p2.burst === null, "別の効果での召喚なら相手のバーストが発動する")
    assert(s.players.p2.hand.length === 1, "バーストで1枚ドローする")
}

// ═══════════════ SJ19-05 固有 ═══════════════
console.log("=== SJ19-05 e3+e4: Lv2･Lv3『アタック時』BP+10000／相手スピリット・アルティメットを指定アタックできる ===")
{
    const s = game("sj1905-e34")
    const me = put(s, "p1", "SJ19-05", 3) // Lv2 BP8000
    const target = put(s, "p2", VANILLA, 1)
    assert(effectiveBp(s, "p1", me) === 8000, "メインステップではBP+なし（8000）")
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: me.instanceId, targetSpiritInstanceId: target.instanceId })
    assert(err === null, "相手スピリットを指定してアタックできる")
    assert(s.battle?.blockerInstanceId === target.instanceId, "指定したスピリットがブロック側になる")
    assert(effectiveBp(s, "p1", me) === 18000, "アタック中BP+10000（18000）")
}
{
    const s = game("sj1905-e4-ult")
    const me = put(s, "p1", "SJ19-05", 4) // Lv3
    const ult = put(s, "p2", ULT, 1)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: me.instanceId, targetSpiritInstanceId: ult.instanceId })
    assert(err === null, "相手アルティメットも指定してアタックできる")
}
{
    const s = game("sj1905-e34-lv1")
    const me = put(s, "p1", "SJ19-05", 1) // Lv1 BP5000
    const target = put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: me.instanceId, targetSpiritInstanceId: target.instanceId })
    assert(err !== null, "Lv1では指定アタックできない")
    const err2 = act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(err2 === null && effectiveBp(s, "p1", me) === 5000, "Lv1のアタックではBP+10000なし（5000）")
}
console.log("=== SJ19-05 e5: 【合体中】Lv2･Lv3、相手は白のマジック/【アクセル】を使用できない ===")
{
    const s = game("sj1905-e5")
    const me = put(s, "p1", "SJ19-05", 3) // Lv2
    combine(s, "p1", me, BRAVE_RED)
    put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [MAGIC_WHITE_FLASH, ACCEL_WHITE, MAGIC_RED_FLASH]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.isFlashTiming && s.priorityPlayer === "p2", "アタック宣言後のフラッシュで相手に優先権")
    const errWhite = act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(errWhite !== null, "合体中Lv2のアタック中、白のマジックは使用できない")
    const errAccel = act(s, "p2", { type: "useHandAbility", handIndex: 1, effectId: "T9905-ACCEL-WHITE-e1" })
    assert(errAccel !== null, "合体中Lv2のアタック中、白の【アクセル】も使用できない")
    const errRed = act(s, "p2", { type: "castMagic", handIndex: 2, timing: "flash" })
    assert(errRed === null, "赤のマジックは使用できる")
}
{
    const s = game("sj1905-e5-nocombine")
    const me = put(s, "p1", "SJ19-05", 3) // Lv2・合体なし
    put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [MAGIC_WHITE_FLASH]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    const err = act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, "合体していないと白のマジックも使用できる")
}

// ═══════════════ SJ19-06 固有 ═══════════════
console.log("=== SJ19-06 e3: 【重装甲：紫/黄/青】相手の紫マジックの効果を受けない（赤は受ける） ===")
{
    const s = game("sj1906-e3")
    const me = put(s, "p1", "SJ19-06", 1) // Lv1
    const ally = put(s, "p1", VANILLA, 1)
    assert(spiritHasKeyword(s, "p1", me, "heavyArmor"), "【重装甲】を持つ")
    s.turnPlayer = "p2"
    s.players.p2.hand = [MAGIC_PURPLE]
    const err = act(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, "紫マジック自体は使用できる")
    assert(fieldIds(s, "p1").includes("SJ19-06") && !fieldIds(s, "p1").includes(VANILLA), "紫マジックでは破壊されず、対象になる味方のみ破壊される")
    void ally
}
{
    const s = game("sj1906-e3-red")
    put(s, "p1", "SJ19-06", 1)
    s.turnPlayer = "p2"
    s.players.p2.hand = [MAGIC_RED]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(!fieldIds(s, "p1").includes("SJ19-06"), "赤マジックでは破壊される（Lv1・合体なし）")
}
console.log("=== SJ19-06 e4: 【合体中】Lv2･Lv3【重装甲：赤/白】も得る ===")
{
    const s = game("sj1906-e4")
    const me = put(s, "p1", "SJ19-06", 3) // Lv2
    combine(s, "p1", me, BRAVE_WHITE)
    s.turnPlayer = "p2"
    s.players.p2.hand = [MAGIC_RED]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(fieldIds(s, "p1").includes("SJ19-06"), "合体中Lv2では赤マジックでも破壊されない")
}
{
    const s = game("sj1906-e4-lv1")
    const me = put(s, "p1", "SJ19-06", 1) // Lv1・合体中
    combine(s, "p1", me, BRAVE_WHITE)
    s.turnPlayer = "p2"
    s.players.p2.hand = [MAGIC_RED]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(!fieldIds(s, "p1").includes("SJ19-06"), "合体中でもLv1では赤マジックで破壊される")
}

// ═══════════════ SJ19-07 固有 ═══════════════
console.log("=== SJ19-07 e2: 青ブレイヴを召喚したとき、このターン自分のスピリットすべてのLvを1つ上として扱う ===")
{
    const s = game("sj1907-e2-level")
    const other = put(s, "p1", VANILLA, 1) // Lv1
    assert(currentLevel(other).level === 1, "召喚前はLv1")
    s.players.p1.hand = ["SJ19-07", BRAVE_BLUE]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "SJ19-07")!
    assert(currentLevel(other).level === 2, "味方スピリットのLvが1つ上として扱われる")
    assert(currentLevel(me).level === 2, "自身のLvも1つ上として扱われる")
}
{
    const s = game("sj1907-e2-nolevel", true)
    const other = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = ["SJ19-07", BRAVE_BLUE]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    skipChoice(s) // ブレイヴ召喚を断る
    assert(currentLevel(other).level === 1, "ブレイヴを召喚しなければLvは上がらない")
}
console.log("=== SJ19-07 e3: Lv2『アタック時』相手スピリット/アルティメットを破壊したとき回復する ===")
{
    const s = game("sj1907-e3")
    const me = put(s, "p1", "SJ19-07", 4) // Lv2 BP12000
    const blocker = put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    declareBlock(s, "p2", blocker.instanceId)
    closeFlash(s)
    assert(!fieldIds(s, "p2").includes(VANILLA), "ブロックした相手スピリットは破壊される")
    assert((me.isRested as boolean) === false, "破壊したので回復する")
}
{
    const s = game("sj1907-e3-lv1")
    const me = put(s, "p1", "SJ19-07", 1) // Lv1 BP6000
    const blocker = put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    declareBlock(s, "p2", blocker.instanceId)
    closeFlash(s)
    assert(!fieldIds(s, "p2").includes(VANILLA), "相手スピリットは破壊される")
    assert(me.isRested === true, "Lv1では回復しない")
}
{
    const s = game("sj1907-e3-life")
    const me = put(s, "p1", "SJ19-07", 4) // Lv2
    put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    takeLifeAndResolve(s, "p2")
    assert(me.isRested === true, "ライフで受けられ破壊していないので回復しない")
}

// ═══════════════ SJ19-08 固有 ═══════════════
console.log("=== SJ19-08 e3: Lv2『アタック時』ターンに1回回復する ===")
{
    const s = game("sj1908-e3")
    const me = put(s, "p1", "SJ19-08", 3) // Lv2
    put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert((me.isRested as boolean) === false, "アタック時に回復する")
    takeLifeAndResolve(s, "p2")
    // 2回目のアタック（ターンに1回なので回復しない）
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(me.isRested === true, "同じターン2回目のアタックでは回復しない")
    takeLifeAndResolve(s, "p2")
}
{
    const s = game("sj1908-e3-lv1")
    const me = put(s, "p1", "SJ19-08", 1) // Lv1
    put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(me.isRested === true, "Lv1のアタックでは回復しない")
    takeLifeAndResolve(s, "p2")
}
console.log("=== SJ19-08 e4: 【合体中】Lv2『アタック時』疲労状態の相手スピリット/アルティメット2体をデッキの下に戻す ===")
{
    const s = game("sj1908-e4")
    const me = put(s, "p1", "SJ19-08", 3) // Lv2
    combine(s, "p1", me, BRAVE_GREEN)
    const rested1 = put(s, "p2", BP5000, 1); rested1.isRested = true
    const restedUlt = put(s, "p2", ULT, 1); restedUlt.isRested = true
    const refreshed = put(s, "p2", BP6000, 1)
    const deckBefore = s.players.p2.deck.length
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!fieldIds(s, "p2").includes(BP5000), "疲労状態の相手スピリットが戻される")
    assert(s.players.p2.field.ultimates.length === 0, "疲労状態の相手アルティメットも戻される")
    assert(fieldIds(s, "p2").includes(BP6000) && refreshed.isRested === false, "回復状態の相手スピリットは戻されない")
    assert(s.players.p2.deck.length === deckBefore + 2, "戻した2体はデッキに加わる")
    assert(s.players.p2.deck.slice(-2).sort().join() === [BP5000, ULT].sort().join(), "デッキの下に戻される")
    takeLifeAndResolve(s, "p2")
}
{
    const s = game("sj1908-e4-nocombine")
    const me = put(s, "p1", "SJ19-08", 3) // Lv2・合体なし
    const rested = put(s, "p2", BP5000, 1); rested.isRested = true
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(fieldIds(s, "p2").includes(BP5000), "合体していないと戻されない")
    takeLifeAndResolve(s, "p2")
}

// ═══════════════ PB02-G05 宇宙超怪獣キングギドラ（1968） ═══════════════
function kourinSetup(seed: string): { s: GameState; host: CardInstance } {
    const s = game(seed)
    enableSoulCore(s)
    const host = put(s, "p1", RED4, 2) // 赤・コスト4
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["PB02-G05"]
    return { s, host }
}
console.log("=== PB02-G05 e1+e2a: フラッシュ《煌臨：赤＆コスト4以上》[ソウルコア]をトラッシュに置いて重ね、BP10000以下の相手1体を破壊 ===")
{
    const { s, host } = kourinSetup("pb02g05-e1")
    const errMain = act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(errMain !== null, "メインステップでは煌臨できない（フラッシュ『お互いのアタックステップ』）")
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" }) // 優先権をp1へ
    const err = act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, "フラッシュで煌臨できる")
    assert(fieldIds(s, "p1").includes("PB02-G05"), "キングギドラが重なって場に出る")
    assert(s.players.p1.soulCore?.zone === "trash", "[ソウルコア]はトラッシュに置かれる")
    assert(!fieldIds(s, "p2").includes(VANILLA), "煌臨時：BP10000以下の相手スピリット1体を破壊する")
}
console.log("=== PB02-G05 e1: 相手のアタックステップのフラッシュでも煌臨できる ===")
{
    const s = game("pb02g05-e1-opp")
    enableSoulCore(s)
    const host = put(s, "p1", RED4, 2)
    const attacker = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["PB02-G05"]
    s.turnPlayer = "p2"
    s.phase = "attack"
    act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(s.priorityPlayer === "p1", "相手のアタック宣言後、優先権はp1")
    const err = act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null && fieldIds(s, "p1").includes("PB02-G05"), "相手のアタックステップでも煌臨できる")
}
console.log("=== PB02-G05 e1: 対象条件（赤でない／コスト4未満）では煌臨できない ===")
for (const [label, hostCard] of [["赤コスト3", RED3], ["青コスト5", BLUE5]] as const) {
    const s = game(`pb02g05-e1-${hostCard}`)
    enableSoulCore(s)
    const host = put(s, "p1", hostCard, 2)
    const other = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = ["PB02-G05"]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: other.instanceId })
    act(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err !== null, `${label}には煌臨できない`)
    takeLifeAndResolve(s, "p2")
}
console.log("=== PB02-G05 e2a: BP10000は破壊できBP11000はできない／破壊したスピリットの効果は発揮されない ===")
{
    const s = game("pb02g05-e2a-bp", true)
    enableSoulCore(s)
    const host = put(s, "p1", RED4, 2)
    const bp10000 = put(s, "p2", BP10000, 1)
    put(s, "p2", BP10000, 1)
    put(s, "p2", BP11000, 1)
    s.players.p1.hand = ["PB02-G05"]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(s.pendingChoice !== null, "破壊対象の選択待ちになる")
    assert(s.pendingChoice!.candidates.includes(bp10000.instanceId), "BP10000は候補に入る")
    assert(s.pendingChoice!.candidates.length === 2, "BP11000は候補に入らない（候補はBP10000の2体のみ）")
    answer(s, { instanceId: bp10000.instanceId })
    assert(fieldIds(s, "p2").filter((id) => id === BP10000).length === 1 && fieldIds(s, "p2").includes(BP11000), "選んだBP10000のみ破壊される")
}
{
    const s = game("pb02g05-e2a-suppress")
    enableSoulCore(s)
    const host = put(s, "p1", RED4, 2)
    put(s, "p2", DRAW_ON_DESTROY, 1)
    s.players.p1.hand = ["PB02-G05"]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(!fieldIds(s, "p2").includes(DRAW_ON_DESTROY), "相手スピリットは破壊される")
    assert(s.players.p2.hand.length === 0, "破壊したスピリットの『破壊時』効果は発揮されない（ドローなし）")
}
console.log("=== PB02-G05 e2b: 『アタック時』BP10000以下の相手アルティメット1体を破壊 ===")
{
    const s = game("pb02g05-e2b")
    const me = put(s, "p1", "PB02-G05", 1) // Lv1
    put(s, "p2", ULT, 1) // BP8000
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p2.field.ultimates.length === 0, "アタック時にBP10000以下の相手アルティメットを破壊する")
    takeLifeAndResolve(s, "p2")
}
{
    const s = game("pb02g05-e2b-big")
    const me = put(s, "p1", "PB02-G05", 1)
    put(s, "p2", BP11000, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(fieldIds(s, "p2").includes(BP11000), "BP11000の相手スピリットは破壊されない")
    takeLifeAndResolve(s, "p2")
}
console.log("=== PB02-G05 e3: Lv2･Lv3 フラッシュ『アタック時』ターンに2回、トラッシュのコア1個を置くことで回復 ===")
{
    const s = game("pb02g05-e3")
    const me = put(s, "p1", "PB02-G05", 2) // Lv2
    put(s, "p2", BP11000, 1) // アタック時破壊の対象外
    s.players.p1.trashCores = 3
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(me.isRested === true, "アタックで疲労する")
    act(s, "p2", { type: "pass" }) // 優先権をp1へ
    const err1 = act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "PB02-G05-e3" })
    assert(err1 === null, "フラッシュで起動できる（1回目）")
    assert((me.isRested as boolean) === false, "回復する")
    assert(me.cores === 3 && s.players.p1.trashCores === 2, "トラッシュのコア1個がこのスピリットに置かれる")
    me.isRested = true // 再び疲労した状態を再現
    act(s, "p2", { type: "pass" })
    const err2 = act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "PB02-G05-e3" })
    assert(err2 === null && (me.isRested as boolean) === false, "2回目も起動して回復する")
    me.isRested = true
    act(s, "p2", { type: "pass" })
    const err3 = act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "PB02-G05-e3" })
    assert(err3 !== null, "ターンに2回までで3回目は起動できない")
    takeLifeAndResolve(s, "p2")
}
console.log("=== PB02-G05 e3: Lv1／アタックしていない／トラッシュにコアが無い場合は起動できない ===")
{
    const s = game("pb02g05-e3-lv1")
    const me = put(s, "p1", "PB02-G05", 1) // Lv1
    put(s, "p2", BP11000, 1)
    s.players.p1.trashCores = 2
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    act(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "PB02-G05-e3" })
    assert(err !== null, "Lv1では起動できない")
    takeLifeAndResolve(s, "p2")
}
{
    const s = game("pb02g05-e3-notrash")
    const me = put(s, "p1", "PB02-G05", 2) // Lv2
    put(s, "p2", BP11000, 1)
    s.players.p1.trashCores = 0
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    act(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "PB02-G05-e3" })
    assert(err !== null, "トラッシュにコアが無いと起動できない（〜することで）")
    takeLifeAndResolve(s, "p2")
}

{
    const s = game("pb02g05-e3-soulonly")
    enableSoulCore(s, { zone: "trash" }) // トラッシュのコアは[ソウルコア]のみ
    const me = put(s, "p1", "PB02-G05", 2) // Lv2
    put(s, "p2", BP11000, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    act(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "PB02-G05-e3" })
    assert(err !== null, "トラッシュに[ソウルコア]以外のコアが無いと起動できない")
    takeLifeAndResolve(s, "p2")
}

// ═══════════════ PB05-D01 フォンニーナ ═══════════════
console.log("=== PB05-D01 e1: フラッシュ【アクセル：コスト4(2)】自分の「フォンニーナ」1体を回復、そうしたとき相手1体を手札に戻す、手元に置く ===")
{
    const s = game("pb05d01-e1", true)
    const fonnina = put(s, "p1", FONNINA, 1)
    fonnina.isRested = true
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["PB05-D01"]
    const err = act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB05-D01-e1" })
    assert(err === null, "アクセルを使用できる")
    assert(s.pendingChoice !== null, "回復するフォンニーナの選択待ちになる")
    answer(s, { instanceId: fonnina.instanceId })
    if (s.pendingChoice) answer(s, { instanceId: s.pendingChoice.candidates[0]! })
    assert((fonnina.isRested as boolean) === false, "フォンニーナが回復する")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(VANILLA), "相手スピリット1体が手札に戻る")
    assert(s.players.p1.tegamoto.includes("PB05-D01"), "このカードは手元に置かれる")
    assert(s.players.p1.reserve === 17, "コスト4・軽減黄2、黄シンボル1つで支払い3（リザーブ20→17）")
}
console.log("=== PB05-D01 e1: 回復を断る／フォンニーナがいない→相手は戻らない ===")
{
    const s = game("pb05d01-e1-decline", true)
    const fonnina = put(s, "p1", FONNINA, 1)
    fonnina.isRested = true
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["PB05-D01"]
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB05-D01-e1" })
    assert(s.pendingChoice !== null, "回復対象の選択待ちになる")
    skipChoice(s)
    assert(fonnina.isRested === true, "断ると回復しない")
    assert(fieldIds(s, "p2").includes(VANILLA), "回復していないので相手スピリットは戻らない")
    assert(s.players.p1.tegamoto.includes("PB05-D01"), "カードは手元に置かれる")
}
{
    const s = game("pb05d01-e1-none")
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["PB05-D01"]
    const err = act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB05-D01-e1" })
    assert(err === null, "フォンニーナがいなくてもアクセルは使用できる")
    assert(fieldIds(s, "p2").includes(VANILLA), "相手スピリットは戻らない")
    assert(s.players.p1.tegamoto.includes("PB05-D01"), "カードは手元に置かれる")
}
console.log("=== PB05-D01 e2: 『召喚時』デッキの下から1枚ドロー ===")
{
    const s = game("pb05d01-e2")
    s.players.p1.deck = [...Array.from({ length: 39 }, () => VANILLA), KAMEN5]
    s.players.p1.hand = ["PB05-D01"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes(KAMEN5), "デッキの一番下のカードをドローする")
    assert(s.players.p1.deck.length === 39, "デッキが1枚減る")
}

// ═══════════════ PB05-D02 レイ・オーバ ═══════════════
console.log("=== PB05-D02 e1: フラッシュ【アクセル：コスト5(3)】BP5000以下の相手すべてをデッキの下に戻し、戻した数だけドロー、手元に置く ===")
{
    const s = game("pb05d02-e1")
    put(s, "p1", FONNINA, 1) // 黄シンボル
    put(s, "p2", BP5000, 1)
    put(s, "p2", VANILLA, 1) // BP1000
    put(s, "p2", BP6000, 1) // 対象外
    s.players.p1.hand = ["PB05-D02"]
    const err = act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB05-D02-e1" })
    assert(err === null, "アクセルを使用できる")
    assert(fieldIds(s, "p2").join() === BP6000, "BP5000以下の相手すべてが戻され、BP6000は残る")
    assert(s.players.p2.deck.slice(-2).sort().join() === [BP5000, VANILLA].sort().join(), "デッキの下に戻される")
    assert(s.players.p1.hand.length === 2, "戻した対象2体ぶん2枚ドローする")
    assert(s.players.p1.tegamoto.includes("PB05-D02"), "このカードは手元に置かれる")
    assert(s.players.p1.reserve === 16, "コスト5・軽減黄3、黄シンボル1つで支払い4（リザーブ20→16）")
}
{
    const s = game("pb05d02-e1-none")
    put(s, "p2", BP6000, 1)
    s.players.p1.hand = ["PB05-D02"]
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB05-D02-e1" })
    assert(fieldIds(s, "p2").includes(BP6000), "BP5000以下がいなければ戻らない")
    assert(s.players.p1.hand.length === 0, "ドローもしない")
    assert(s.players.p1.tegamoto.includes("PB05-D02"), "カードは手元に置かれる")
}
console.log("=== PB05-D02 e1: デッキに戻らない耐性を持つスピリットは戻らず、ドローの数にも数えない ===")
{
    const s = game("pb05d02-e1-resist")
    put(s, "p1", FONNINA, 1)
    put(s, "p2", NO_DECK_RETURN, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["PB05-D02"]
    const err = act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB05-D02-e1" })
    assert(err === null, "アクセルを使用できる")
    assert(fieldIds(s, "p2").join() === NO_DECK_RETURN, "耐性を持つスピリットは戻らず、戻せるものだけ戻る")
    assert(s.players.p1.hand.length === 1, "実際に戻した1体ぶんだけ1枚ドローする")
    assert(s.players.p1.tegamoto.includes("PB05-D02"), "このカードは手元に置かれる")
}
console.log("=== PB05-D02 e2: 『召喚時』デッキの下から1枚ドロー ===")
{
    const s = game("pb05d02-e2")
    s.players.p1.deck = [...Array.from({ length: 39 }, () => VANILLA), KAMEN5]
    s.players.p1.hand = ["PB05-D02"]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes(KAMEN5), "デッキの一番下のカードをドローする")
}

// ═══════════════ PB05-D03 リアス・ウロヴォルン ═══════════════
console.log("=== PB05-D03 e1: メイン【アクセル：コスト3(1)】デッキ上3枚オープン→「リアス」1枚を手札、残りはデッキの下、手元に置く ===")
{
    const s = game("pb05d03-e1", true)
    s.players.p1.deck = [RIAS, VANILLA, RIORU, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p1.hand = ["PB05-D03"]
    const err = act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB05-D03-e1" })
    assert(err === null, "メインでアクセルを使用できる")
    // オープンする確認が出たら承認
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.confirm) chooseOption(s, s.pendingChoice.options![0]!)
    assert(s.pendingChoice !== null, "手札に加えるカードの選択待ちになる")
    const pc = s.pendingChoice!
    const idx = (pc.cardIndices ?? []).find((i) => pc.cardIds?.[i] === RIAS) ?? pc.cardIndices?.[0]
    answer(s, { cardIndex: idx! })
    // 残りを上か下かの選択
    if (s.pendingChoice?.kind === "option") chooseOption(s, "下")
    if (s.pendingChoice?.orderPick) answer(s, { order: [...s.pendingChoice.orderPick.keys] })
    assert(s.players.p1.hand.includes(RIAS), "「リアス・ウロヴォルン」1枚を手札に加える")
    assert(!s.players.p1.hand.includes(RIORU), "加えるのは1枚だけ")
    assert(s.players.p1.deck.slice(-2).includes(RIORU), "残ったカードはデッキの下に戻る")
    assert(s.players.p1.tegamoto.includes("PB05-D03"), "このカードは手元に置かれる")
    assert(s.players.p1.reserve === 17, "コスト3・軽減黄1、黄シンボルなしで支払い3（リザーブ20→17）")
}
console.log("=== PB05-D03 e1: オープンを断る（「オープンできる」）／合うカードが無い ===")
{
    const s = game("pb05d03-e1-decline", true)
    s.players.p1.deck = [RIAS, VANILLA, RIORU, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p1.hand = ["PB05-D03"]
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB05-D03-e1" })
    assert(s.pendingChoice !== null, "オープンするかの確認が出る")
    skipChoice(s)
    assert(!s.players.p1.hand.includes(RIAS), "断ると手札に加わらない")
    assert(s.players.p1.deck[0] === RIAS, "デッキはそのまま")
    assert(s.players.p1.tegamoto.includes("PB05-D03"), "カードは手元に置かれる")
}
{
    const s = game("pb05d03-e1-nomatch", true)
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p1.hand = ["PB05-D03"]
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB05-D03-e1" })
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.confirm) chooseOption(s, s.pendingChoice.options![0]!)
    if (s.pendingChoice?.kind === "card") skipChoice(s)
    if (s.pendingChoice?.kind === "option") chooseOption(s, "上")
    if (s.pendingChoice?.orderPick) answer(s, { order: [...s.pendingChoice.orderPick.keys] })
    assert(s.players.p1.hand.length === 0, "「リオル/リアス」が無ければ手札に加わらない")
    assert(s.players.p1.deck.length === 40, "残ったカードはデッキに戻る（枚数不変）")
    assert(s.players.p1.tegamoto.includes("PB05-D03"), "カードは手元に置かれる")
}
console.log("=== PB05-D03 e2: Lv2･Lv3『自分のアタックステップ』自分の「リアス」すべては相手スピリットからブロックされない ===")
{
    const s = game("pb05d03-e2")
    put(s, "p1", "PB05-D03", 2) // Lv2
    const rias = put(s, "p1", RIAS, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: rias.instanceId })
    const err = declareBlock(s, "p2", blocker.instanceId)
    assert(err !== null, "相手スピリットでブロックできない")
    takeLifeAndResolve(s, "p2")
}
{
    const s = game("pb05d03-e2-lv1")
    put(s, "p1", "PB05-D03", 1) // Lv1
    const rias = put(s, "p1", RIAS, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: rias.instanceId })
    const err = declareBlock(s, "p2", blocker.instanceId)
    assert(err === null, "Lv1ではブロックできる")
    closeFlash(s)
}

// ═══════════════ PB05-D04 ノア・フルール ═══════════════
console.log("=== PB05-D04 e1: メイン【アクセル：コスト3(1)】デッキ上3枚オープン→「ノア・フルール」すべてを手札、残り破棄、手元に置く ===")
{
    const s = game("pb05d04-e1", true)
    s.players.p1.deck = [NOA7, VANILLA, NOA5, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p1.hand = ["PB05-D04"]
    const err = act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB05-D04-e1" })
    assert(err === null, "メインでアクセルを使用できる")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.confirm) chooseOption(s, s.pendingChoice.options![0]!)
    if (s.pendingChoice) skipChoice(s)
    assert(s.players.p1.hand.includes(NOA7) && s.players.p1.hand.includes(NOA5), "「ノア・フルール」すべて（2枚）を手札に加える")
    assert(s.players.p1.trashCards.includes(VANILLA), "残ったカードは破棄される")
    assert(s.players.p1.tegamoto.includes("PB05-D04"), "このカードは手元に置かれる")
    assert(s.players.p1.reserve === 17, "コスト3・軽減黄1、黄シンボルなしで支払い3（リザーブ20→17）")
}
console.log("=== PB05-D04 e1: オープンを断る／ノアがいない→3枚とも破棄 ===")
{
    const s = game("pb05d04-e1-decline", true)
    s.players.p1.deck = [NOA7, VANILLA, NOA5, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p1.hand = ["PB05-D04"]
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB05-D04-e1" })
    assert(s.pendingChoice !== null, "オープンするかの確認が出る")
    skipChoice(s)
    assert(s.players.p1.hand.length === 0, "断ると手札に加わらない")
    assert(s.players.p1.deck[0] === NOA7, "デッキはそのまま")
    assert(s.players.p1.tegamoto.includes("PB05-D04"), "カードは手元に置かれる")
}
{
    const s = game("pb05d04-e1-nomatch", true)
    s.players.p1.deck = [VANILLA, RIAS, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p1.hand = ["PB05-D04"]
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB05-D04-e1" })
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.confirm) chooseOption(s, s.pendingChoice.options![0]!)
    if (s.pendingChoice) skipChoice(s)
    assert(s.players.p1.hand.length === 0, "ノアが無ければ手札に加わらない")
    assert(s.players.p1.trashCards.includes(RIAS), "オープンしたカードは破棄される")
    assert(s.players.p1.tegamoto.includes("PB05-D04"), "カードは手元に置かれる")
}
console.log("=== PB05-D04 e2: Lv3『自分のアタックステップ』コスト7以上の自分の「ノア・フルール」すべてに黄シンボル1つ追加 ===")
{
    const s = game("pb05d04-e2")
    const me = put(s, "p1", "PB05-D04", 3) // Lv3・自身もコスト7のノア
    const noa7 = put(s, "p1", NOA7, 1)
    const noa5 = put(s, "p1", NOA5, 1)
    refreshLevelAsOverrides(s)
    assert((noa7.symbolsAddedContinuous ?? []).length === 0, "メインステップでは追加されない")
    act(s, "p1", { type: "nextPhase" })
    refreshLevelAsOverrides(s)
    assert(JSON.stringify(noa7.symbolsAddedContinuous) === JSON.stringify(["yellow"]), "コスト7のノアに黄シンボル1つ追加")
    assert(JSON.stringify(me.symbolsAddedContinuous) === JSON.stringify(["yellow"]), "自身（コスト7のノア）にも追加")
    assert((noa5.symbolsAddedContinuous ?? []).length === 0, "コスト5のノアには追加されない")
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert((noa7.symbolsAddedContinuous ?? []).length === 0, "相手のアタックステップでは追加されない")
}
{
    const s = game("pb05d04-e2-lv2")
    put(s, "p1", "PB05-D04", 2) // Lv2
    const noa7 = put(s, "p1", NOA7, 1)
    act(s, "p1", { type: "nextPhase" })
    refreshLevelAsOverrides(s)
    assert((noa7.symbolsAddedContinuous ?? []).length === 0, "Lv2では追加されない")
}

for (const id of DUMMY_IDS) CARD_DB.delete(id)
}

console.log("すべてのチェックに合格しました 🎉（part2144）")
