// smoke パート2013（SDBSC47 u03 の12枚：SD47-004・005・X02・BSC32-001・032・033・038・BSC33-002・004・010・012・014。docs/design/SDBSC47_PLAN_basic.md）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const HOST4 = "BS32-050" // ブル庵和尚（青・コスト4・BP8000・効果なし）
const SYM2 = "BS33-059" // マッコウセラス（青・コスト9・シンボル2つ・効果なし）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス）
const GREEN_BRAVE = "SJ16-03" // 鳥獣魔神（緑ブレイヴ・異魔神）
const KENJIN_BRAVE = "BS29-055" // 星騎槍ガクルックス（赤ブレイヴ・剣刃）
const KENJIN_BRAVE2 = "BS29-X07" // 火星神剣マーズブリンガー（赤ブレイヴ・剣刃・シンボル1つ）
const NOVA = "BS09-X35" // 超神星龍ジークヴルム・ノヴァ（赤・コスト8）
const ZEX = "BS35-041" // 天魔王ゴッド・ゼクス -伍ノ型-（白・コスト5）
const ULT = "BS29-046" // アルティメット・ハシビロウ（緑アルティメット・爪鳥）
const FRIEND = "BSC28-002" // ［学園制服］グリーフィア・ダルク（シャイニーハーツ・フレンド）

// プロデューサーリリ／CoZ12だけのスピリットは未実装のため、名前・チームだけ同じテスト用カードで確かめる
const T_LILY = "TEST-SD47U03-LILY"
CARD_DB.set(T_LILY, { ...getCard(VANILLA), cardId: T_LILY, name: "プロデューサーリリ", effects: [] } as never)
const T_COZ = "TEST-SD47U03-COZ"
CARD_DB.set(T_COZ, { ...getCard("BSC33-010"), cardId: T_COZ, name: "テストCoZ12", team: ["CoZ12"], effects: [] } as never)

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string, number][] = [
        ["SD47-004", "ヤツギョリュウ", 2], ["SD47-005", "天空勇士フェニックジャク", 4],
        ["SD47-X02", "天空戦艦ピラミッドウィング", 2], ["BSC32-001", "焔皇虎神ブレイズ・タイガー", 4],
        ["BSC32-032", "人形の心と命", 2], ["BSC32-033", "ソードブレイヴアタック", 1],
        ["BSC32-038", "ターンエンドだ虫けら。ターンエンドしろ", 3],
        ["BSC33-002", "［冬の装い］ラビィ・ダーリン", 1], ["BSC33-004", "［冬の装い］バンリ・ソラ", 3],
        ["BSC33-010", "［学園制服］オージェリア・ディーン", 2],
        ["BSC33-012", "［学園制服］ヴァレリー・ヴァース", 2],
        ["BSC33-014", "［金牛歌姫］ドラゴモニカ・タウラス", 3],
    ]
    for (const [id, name, n] of names) {
        assert(getCard(id).name === name, `${id} は ${name}`)
        assert(getCard(id).effects.length === n, `${id} のエントリ数=${n}`)
    }
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effects.length === 0, "VANILLA")
    assert(getCard(HOST4).cost === 4 && getCard(HOST4).effects.length === 0, "HOST4")
    assert(getCard(SYM2).symbol.length === 2 && getCard(SYM2).effects.length === 0, "SYM2")
    assert(getCard(GREEN_BRAVE).family.includes("異魔神") && getCard(GREEN_BRAVE).colors.includes("green"), "GREEN_BRAVE")
    assert(getCard(KENJIN_BRAVE).family.includes("剣刃") && getCard(KENJIN_BRAVE2).family.includes("剣刃"), "剣刃ブレイヴ")
    assert(getCard(NOVA).name === "超神星龍ジークヴルム・ノヴァ", "NOVA")
    assert(getCard(ZEX).name.includes("ゴッド・ゼクス"), "ZEX")
    assert(getCard(ULT).type === "ultimate" && getCard(ULT).family.includes("爪鳥"), "ULT")
    assert(getCard(FRIEND).team?.includes("シャイニーハーツ") === true, "FRIEND")
    assert(getCard("SD47-005").family.includes("界渡") && getCard("SD47-004").family.includes("爪鳥"), "界渡・爪鳥")
    assert(getCard("BSC33-002").team?.includes("シャイニーハーツ") === true, "002はシャイニーハーツ")
    assert(getCard("BSC33-014").team?.includes("アブソリューツ") === true && getCard("BSC33-014").team?.includes("CoZ12") === true, "014は両チーム")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.life = 5
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, pid: PlayerId, host: CardInstance, braveId: string): CardInstance {
    const brave = createInstance(braveId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses].some((i) => i.cardId === cardId)
}

// 選択待ちを答え続ける。option は pick の希望順（部分一致）で選ぶ
function answerAll(s: GameState, prefer: string[] = ["発動する"]): void {
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = prefer.map((p) => pc.options?.find((o) => o.includes(p))).find((o) => o !== undefined)
            if (opt === undefined && prefer.some((p) => p.includes("発動しない"))) {
                act(s, pc.pid, { type: "resolveChoice" })
            } else {
                act(s, pc.pid, { type: "resolveChoice", option: opt ?? pc.options?.[0]! })
            }
        } else if (pc.kind === "card" && pc.orderPick) {
            act(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
        } else if (pc.kind === "card") {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        } else {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
    }
}

function answerTarget(s: GameState, instanceId: string, prefer: string[] = ["発動する"]): void {
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind !== "option" && pc.kind !== "card" && pc.candidates.includes(instanceId)) {
            act(s, pc.pid, { type: "resolveChoice", instanceId })
        } else {
            answerAll(s, prefer)
            return
        }
    }
}

// option の選択だけを順番に指定して答える（バースト発動→任意効果を断る、など）
function answerSeq(s: GameState, prefs: string[]): void {
    const queue = [...prefs]
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const pref = queue.shift() ?? "発動する"
            const opt = pc.options?.find((o) => o.includes(pref))
            if (opt === undefined && pref.includes("発動しない")) act(s, pc.pid, { type: "resolveChoice" })
            else act(s, pc.pid, { type: "resolveChoice", option: opt ?? pc.options?.[0]! })
        } else if (pc.kind === "card" && pc.orderPick) {
            act(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
        } else if (pc.kind === "card") {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        } else {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
    }
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 8 && s.isFlashTiming && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

// アタック宣言→防御側パスで、攻撃側のフラッシュタイミングに入る
function enterBattleFlash(s: GameState, pid: PlayerId, attacker: CardInstance): void {
    s.turnPlayer = pid
    s.priorityPlayer = pid
    s.phase = "main"
    handleAction(s, pid, { type: "nextPhase" })
    handleAction(s, pid, { type: "attack", instanceId: attacker.instanceId })
    answerAll(s)
    handleAction(s, pid === "p1" ? "p2" : "p1", { type: "pass" })
}

function attack(s: GameState, pid: PlayerId, inst: CardInstance): void {
    s.phase = "attack"
    s.turnPlayer = pid
    s.priorityPlayer = pid
    handleAction(s, pid, { type: "attack", instanceId: inst.instanceId })
    answerAll(s)
}

console.log("=== 1. SD47-004：メイン【アクセル】4枚オープンし緑スピリット＋緑ブレイヴを手札へ／【封印中】召喚時コア2個 ===")
{
    const s = game("004a", true)
    s.players.p1.deck = ["SD47-005", GREEN_BRAVE, VANILLA, VANILLA, ...Array.from({ length: 36 }, () => VANILLA)]
    s.players.p1.hand = ["SD47-004"]
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD47-004-e1" })
    answerAll(s)
    assert(err === null, `004-e1: メイン【アクセル】が使える（err=${err}）`)
    assert(s.players.p1.hand.includes("SD47-005") && s.players.p1.hand.includes(GREEN_BRAVE),
        "004-e1: 系統：「界渡」の緑スピリットと系統：「異魔神」の緑ブレイヴを手札に加える")
    assert(s.players.p1.tegamoto.includes("SD47-004"), "004-e1: 発揮後はオープンして手元に置く")
    assert(s.players.p1.deck.length === 38, `004-e1: 残りはデッキの下へ（${s.players.p1.deck.length}）`)
    assert(s.players.p1.reserve === 17, `004-e1: コスト3（緑シンボル無しで軽減なし）を支払う（${s.players.p1.reserve}）`)
}
{
    // オープンを断った場面：手札に加えず、手元には置く
    const s = game("004b", true)
    s.players.p1.deck = ["SD47-005", GREEN_BRAVE, VANILLA, VANILLA, ...Array.from({ length: 36 }, () => VANILLA)]
    s.players.p1.hand = ["SD47-004"]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD47-004-e1" })
    answerAll(s, ["発動しない"])
    assert(s.players.p1.hand.length === 0 && s.players.p1.deck.length === 40, "004-e1: オープンできる＝断れば開かない")
    assert(s.players.p1.tegamoto.includes("SD47-004"), "004-e1: 断っても手元に置く")
}
{
    // フラッシュタイミングでは使えない（メイン【アクセル】）
    const s = game("004c")
    s.players.p1.hand = ["SD47-004"]
    s.phase = "attack"
    s.isFlashTiming = true
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD47-004-e1" })
    assert(s.players.p1.hand.includes("SD47-004"), "004-e1: アタックステップでは使えない")
}
{
    const s = game("004d")
    s.players.p1.soulCore = { zone: "life" }
    s.players.p1.hand = ["SD47-004"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "SD47-004")!
    assert(me.cores === 1 + 2, `004-e2: 【封印中】召喚時にボイドからコア2個（${me.cores}）`)
}
{
    const s = game("004e")
    s.players.p1.hand = ["SD47-004"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "SD47-004")!
    assert(me.cores === 1, `004-e2: 封印中でなければ置かない（${me.cores}）`)
}

console.log("=== 2. SD47-005：バースト 相手召喚時発揮後 重疲労2体→無償召喚／効果召喚時 疲労をデッキの下へ／Lv2アタック・ブロック時ターン1回回復 ===")
{
    const s = game("005a", true)
    put(s, "p1", VANILLA, 2)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", HOST4, 1)
    placeBurst(s, "p1", "SD47-005")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = ["BSC33-012"] // 召喚時効果を持つ
    act(s, "p2", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(onField(s, "p1", "SD47-005"), "005-e1: 相手の『召喚時』発揮後にバーストし、コストを支払わずに召喚する")
    const p2spirits = s.players.p2.field.spirits
    assert(p2spirits.length === 2 && p2spirits.some((i) => i.cardId === "BSC33-012"),
        "005-e1/e2: 重疲労させた2体のうち1体が効果召喚時の効果でデッキの下へ戻る")
    const heavy = p2spirits.find((i) => i.cardId !== "BSC33-012")!
    assert(heavy.heavyRested === true && heavy.isRested, "005-e1: 残った1体は重疲労状態")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === opp1.cardId
        || s.players.p2.deck[s.players.p2.deck.length - 1] === opp2.cardId, "005-e2: 戻したカードはデッキの下")
}
{
    // 通常の召喚では e2 は出ない
    const s = game("005b")
    const opp = put(s, "p2", VANILLA, 1)
    opp.isRested = true
    s.players.p1.hand = ["SD47-005"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p2.field.spirits.includes(opp), "005-e2: 効果で召喚していないときは戻さない")
}
{
    // Lv2アタック時回復→同じターンのブロック時はターン1回で回復しない
    const s = game("005c")
    const me = put(s, "p1", "SD47-005", 3) // Lv2
    attack(s, "p1", me)
    assert(!me.isRested, "005-e3: Lv2アタック時に回復する")
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    answerAll(s)
    const atk = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    passFlash(s)
    declareBlock(s, "p1", me.instanceId)
    answerAll(s)
    passFlash(s)
    assert(me.isRested, "005-e4: 同じターンのブロック時には回復しない（ターンに1回）")
}
{
    // ブロック時が先なら回復する
    const s = game("005d")
    const me = put(s, "p1", "SD47-005", 3) // Lv2
    const atk = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    passFlash(s)
    declareBlock(s, "p1", me.instanceId)
    answerAll(s)
    assert(!me.isRested, "005-e4: Lv2ブロック時に回復する")
    passFlash(s)
}
{
    const s = game("005e")
    const me = put(s, "p1", "SD47-005", 1) // Lv1
    attack(s, "p1", me)
    assert(me.isRested, "005-e3: Lv1では回復しない")
}

console.log("=== 3. SD47-X02：バースト 相手による消滅/破壊後 爪鳥を好きなだけ無償召喚→自身も無償召喚／Lv2アタック時 疲労をデッキの上へ ===")
{
    const s = game("x02a")
    const mine = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", HOST4, 1)
    placeBurst(s, "p1", "SD47-X02")
    s.players.p1.deck = ["SD47-004", VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    s.phase = "attack"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId })
    answerAll(s)
    passFlash(s)
    declareBlock(s, "p1", mine.instanceId)
    answerAll(s)
    passFlash(s)
    assert(onField(s, "p1", "SD47-004"), "X02-e1: オープンした系統：「爪鳥」をコストを支払わずに召喚する")
    assert(onField(s, "p1", "SD47-X02"), "X02-e1: 発揮後にこのカードをコストを支払わずに召喚する")
    assert(s.players.p1.trashCards.includes(VANILLA), "X02-e1: 残ったカードは破棄する")
}
{
    // オープンを断っても自身は召喚する
    const s = game("x02b", true)
    const mine = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", HOST4, 1)
    placeBurst(s, "p1", "SD47-X02")
    s.players.p1.deck = ["SD47-004", VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    s.phase = "attack"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId })
    answerAll(s)
    passFlash(s)
    declareBlock(s, "p1", mine.instanceId)
    answerAll(s)
    passFlash(s)
    answerSeq(s, ["発動する", "発動しない"])
    assert(onField(s, "p1", "SD47-X02") && !onField(s, "p1", "SD47-004"),
        "X02-e1: オープンできる＝断れば開かず、自身だけ召喚する")
    assert(s.players.p1.deck.length === 40, "X02-e1: 断ればデッキは減らない")
}
{
    // 自分の効果で破壊されたときは発動しない
    const s = game("x02c")
    put(s, "p1", VANILLA, 1)
    placeBurst(s, "p1", "SD47-X02")
    resolveAction(s, "p1", null, { type: "destroy", side: "own", count: 1 })
    answerAll(s)
    assert(s.players.p1.burst === "SD47-X02", "X02-e1: 自分の効果による破壊では発動しない")
}
{
    // セット中を相手によって破棄されたときは条件無視で発動できる
    const s = game("x02d")
    placeBurst(s, "p1", "SD47-X02")
    s.players.p1.deck = ["SD47-004", VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    answerAll(s)
    assert(onField(s, "p1", "SD47-X02") && onField(s, "p1", "SD47-004"),
        "X02-e1: 相手によって破棄されたときバースト条件を無視して発動できる")
}
{
    const s = game("x02e", true)
    const me = put(s, "p1", "SD47-X02", 3) // Lv2
    const opp = put(s, "p2", VANILLA, 1)
    opp.isRested = true
    attack(s, "p1", me)
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.deck[0] === VANILLA,
        "X02-e2: Lv2アタック時に疲労状態の相手スピリットをデッキの上に戻せる")
    passFlash(s)
}
{
    const s = game("x02f")
    const me = put(s, "p1", "SD47-X02", 1) // Lv1
    const opp = put(s, "p2", VANILLA, 1)
    opp.isRested = true
    attack(s, "p1", me)
    assert(s.players.p2.field.spirits.includes(opp), "X02-e2: Lv1では戻さない")
}

console.log("=== 4. BSC32-001：自分の赤の効果でオープン/トラッシュ→手札へ／フラッシュ【アクセル】ブレイヴかシンボル2つ以上を破壊／合体中Lv2・3アタック時 破壊＋ドロー ===")
{
    const s = game("b001a", true)
    const red = put(s, "p1", VANILLA, 1) // 赤
    s.players.p1.deck = ["BSC32-001", ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s, "p1", red, { type: "revealOpen", count: 1 })
    answerAll(s)
    assert(s.players.p1.hand.includes("BSC32-001"), "001-e1: 自分の赤の効果でオープンされたら手札に加えられる")
}
{
    const s = game("b001b", true)
    const blue = put(s, "p1", HOST4, 1) // 青
    s.players.p1.deck = ["BSC32-001", ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s, "p1", blue, { type: "revealOpen", count: 1 })
    answerAll(s)
    assert(!s.players.p1.hand.includes("BSC32-001"), "001-e1: 赤でない効果でオープンされたら加えられない")
}
{
    const s = game("b001c", true)
    const red = put(s, "p1", VANILLA, 1)
    s.players.p1.deck = ["BSC32-001", ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s, "p1", red, { type: "discard", from: "deck", side: "own", count: 1 })
    answerAll(s)
    assert(s.players.p1.hand.includes("BSC32-001") && !s.players.p1.trashCards.includes("BSC32-001"),
        "001-e2: 自分の赤の効果でトラッシュに置かれたら手札に加えられる")
}
{
    const s = game("b001d", true)
    const blue = put(s, "p1", HOST4, 1)
    s.players.p1.deck = ["BSC32-001", ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s, "p1", blue, { type: "discard", from: "deck", side: "own", count: 1 })
    answerAll(s)
    assert(s.players.p1.trashCards.includes("BSC32-001"), "001-e2: 赤でない効果ではトラッシュに置かれる")
}
{
    // アクセル モード1：スピリット状態のブレイヴも破壊できる
    const s = game("b001e", true)
    const attacker = put(s, "p1", HOST4, 1) // 青シンボル（赤・神の軽減なし）
    const braveState = put(s, "p2", KENJIN_BRAVE, 1)
    put(s, "p2", SYM2, 1)
    s.players.p1.hand = ["BSC32-001"]
    enterBattleFlash(s, "p1", attacker)
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BSC32-001-e3" })
    answerAll(s, ["ブレイヴ1つを破壊する"])
    assert(err === null, `001-e3: フラッシュ【アクセル】が使える（err=${err}）`)
    assert(!s.players.p2.field.spirits.includes(braveState), "001-e3: 相手のブレイヴ1つ（スピリット状態）を破壊する")
    assert(onField(s, "p2", SYM2), "001-e3: モード1ではシンボル2つのスピリットは残る")
    assert(s.players.p1.tegamoto.includes("BSC32-001"), "001-e3: 発揮後はオープンして手元に置く")
    assert(s.players.p1.reserve === 16, `001-e3: コスト4（赤・神シンボル無し）を支払う（${s.players.p1.reserve}）`)
}
{
    // アクセル モード2：シンボル2つ以上を破壊。赤シンボルで1軽減
    const s = game("b001f", true)
    const attacker = put(s, "p1", VANILLA, 1) // 赤シンボル
    put(s, "p2", KENJIN_BRAVE, 1)
    const sym2 = put(s, "p2", SYM2, 1)
    s.players.p1.hand = ["BSC32-001"]
    enterBattleFlash(s, "p1", attacker)
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BSC32-001-e3" })
    answerAll(s, ["シンボル2つ以上"])
    assert(!s.players.p2.field.spirits.includes(sym2), "001-e3: シンボル2つ以上の相手スピリット1体を破壊する")
    assert(onField(s, "p2", KENJIN_BRAVE), "001-e3: モード2ではブレイヴは残る")
    assert(s.players.p1.reserve === 17, `001-e3: 赤1で軽減し3支払う（${s.players.p1.reserve}）`)
}
{
    const s = game("b001g")
    const me = put(s, "p1", "BSC32-001", 2) // Lv2
    combine(s, "p1", me, "BS32-059") // 効果なしブレイヴ
    const opp = put(s, "p2", VANILLA, 1)
    attack(s, "p1", me)
    assert(!s.players.p2.field.spirits.includes(opp), "001-e4: 合体中Lv2アタック時にBP7000以下1体を破壊する")
    assert(s.players.p1.hand.length === 1, "001-e4: 同時に1枚ドローする")
}
{
    const s = game("b001h")
    const me = put(s, "p1", "BSC32-001", 2) // Lv2・合体していない
    const opp = put(s, "p2", VANILLA, 1)
    attack(s, "p1", me)
    assert(s.players.p2.field.spirits.includes(opp) && s.players.p1.hand.length === 0,
        "001-e4: 合体中でなければ発揮しない")
}

console.log("=== 5. BSC32-032：バースト 相手による破壊後 1枚オープンしジークヴルム・ノヴァを転召させず無償召喚／フラッシュ BP12000以下破壊＋同名回復 ===")
{
    const s = game("b032a", true)
    const mine = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", HOST4, 1)
    placeBurst(s, "p1", "BSC32-032")
    s.players.p1.deck = [NOVA, ...Array.from({ length: 39 }, () => VANILLA)]
    s.phase = "attack"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId })
    answerAll(s)
    passFlash(s)
    declareBlock(s, "p1", mine.instanceId)
    answerAll(s)
    passFlash(s)
    answerSeq(s, ["発動する", "コア1個", "発動しない"])
    assert(onField(s, "p1", NOVA), "032-e1: オープンしたカード名：「超神星龍ジークヴルム・ノヴァ」をコストを支払わず召喚できる")
    assert(!s.players.p1.hand.includes(NOVA), "032-e1: 召喚したカードは手札に加えない")
}
{
    const s = game("b032b", true)
    const mine = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", HOST4, 1)
    placeBurst(s, "p1", "BSC32-032")
    s.phase = "attack"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId })
    answerAll(s)
    passFlash(s)
    declareBlock(s, "p1", mine.instanceId)
    answerAll(s)
    passFlash(s)
    answerSeq(s, ["発動する", "発動しない"])
    assert(s.players.p1.hand.includes(VANILLA), "032-e1: 該当でない残ったカードは手札に加える")
    assert(onField(s, "p2", HOST4), "032-e1: その後コストを支払うフラッシュは断れば発揮しない")
}
{
    const s = game("b032c", true)
    const nova = put(s, "p1", NOVA, 1)
    nova.isRested = true
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BSC32-032"]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    answerTarget(s, opp.instanceId)
    assert(!s.players.p2.field.spirits.includes(opp), "032-e2: BP12000以下の相手スピリット1体を破壊する")
    assert(!nova.isRested, "032-e2: さらに自分のカード名：「超神星龍ジークヴルム・ノヴァ」1体を回復させる")
}
{
    const s = game("b032d", true)
    const nova = put(s, "p1", NOVA, 1)
    nova.isRested = true
    const oppUlt = put(s, "p2", ULT, 1)
    s.players.p1.hand = ["BSC32-032"]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    answerAll(s)
    assert(s.players.p2.field.ultimates.includes(oppUlt), "032-e2: アルティメットは破壊できない")
    assert(!nova.isRested, "032-e2: 破壊できなくても回復は発揮する")
}

console.log("=== 6. BSC32-033：フラッシュ 合体ブレイヴを好きなだけ分離→剣刃スピリット状態ブレイヴすべて回復＋このターン『アタック時ブロックされない』 ===")
{
    const s = game("b033a", true)
    const host = put(s, "p1", HOST4, 1)
    combine(s, "p1", host, KENJIN_BRAVE)
    const braveState = put(s, "p1", KENJIN_BRAVE2, 1)
    braveState.isRested = true
    const otherBrave = put(s, "p1", GREEN_BRAVE, 1)
    otherBrave.isRested = true
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BSC32-033"]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    answerAll(s)
    assert(s.players.p1.field.combinedBraves.length === 0, "033-e1: 合体しているブレイヴを分離する")
    assert(!braveState.isRested, "033-e1: 系統：「剣刃」のスピリット状態ブレイヴすべてを回復する")
    assert(otherBrave.isRested, "033-e1: 系統：「剣刃」でないブレイヴは回復しない")
    // 与えられた『アタック時』効果でブロックされない
    s.isFlashTiming = false
    attack(s, "p1", braveState)
    passFlash(s)
    const err = declareBlock(s, "p2", blocker.instanceId)
    assert(err !== null, `033-e1: このターンの間『アタック時』ブロックされない（err=${err}）`)
    handleAction(s, "p2", { type: "takeLife" })
    answerAll(s)
    assert(s.players.p2.life === 4, "033-e1: ブロックされずライフを減らす")
}

console.log("=== 7. BSC32-038：トラッシュでは一切の効果を受けない／Sバースト ライフ減少後 ゴッド・ゼクスを軽減すべて満たして召喚／フラッシュ アタックステップ終了 ===")
{
    const s = game("b038a")
    s.players.p1.trashCards = ["BSC32-038"]
    resolveAction(s, "p1", null, {
        type: "moveCards", from: "trash", dest: "hand", count: 1,
        pick: { nameIncludes: "ターンエンド" },
    })
    answerAll(s)
    assert(s.players.p1.trashCards.includes("BSC32-038") && s.players.p1.hand.length === 0,
        "038-e1: トラッシュにあるこのカードは一切の効果を受けない")
}
{
    const s = game("b038b", true)
    const atk = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", "BSC32-038")
    s.players.p1.hand = [ZEX]
    s.phase = "attack"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    passFlash(s)
    handleAction(s, "p1", { type: "takeLife" })
    answerAll(s, ["フラッシュ効果を発揮しない", "発動する"])
    assert(s.players.p1.life === 4, "038-e2: 自分のライフ減少後にSバースト発動")
    assert(onField(s, "p1", ZEX), "038-e2: 手札の「ゴッド・ゼクス」を軽減シンボルすべてを満たして召喚できる")
}
{
    const s = game("b038c", true)
    const atk = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", "BSC32-038")
    s.players.p1.trashCards = [ZEX]
    s.phase = "attack"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    passFlash(s)
    handleAction(s, "p1", { type: "takeLife" })
    answerAll(s, ["フラッシュ効果を発揮しない", "発動する"])
    assert(onField(s, "p1", ZEX), "038-e2: トラッシュの「ゴッド・ゼクス」も召喚できる")
}
{
    const s = game("b038d", true)
    const atk = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BSC32-038"]
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    handleAction(s, "p2", { type: "nextPhase" })
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    answerAll(s)
    passFlash(s)
    handleAction(s, "p1", { type: "takeLife" })
    answerAll(s)
    passFlash(s)
    assert((s.phase as string) !== "attack", `038-e3: ただちにアタックステップを終了する（phase=${s.phase}）`)
}

console.log("=== 8. BSC33-002：召喚時 3枚オープンしプロデューサーリリかシャイニーハーツを手札へ・プロデューサーリリならコア+1 ===")
{
    const s = game("b002a", true)
    s.players.p1.deck = [T_LILY, VANILLA, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p1.hand = ["BSC33-002"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "BSC33-002")!
    assert(s.players.p1.hand.includes(T_LILY), "002-e1: カード名：「プロデューサーリリ」を手札に加える")
    assert(me.cores === 1 + 1, `002-e1: プロデューサーリリを加えたときボイドからコア1個（${me.cores}）`)
    assert(s.players.p1.deck.length === 39 && s.players.p1.deck[0] === VANILLA,
        "002-e1: 残ったカードはデッキの上に戻す")
}
{
    const s = game("b002b", true)
    s.players.p1.deck = ["BSC33-004", VANILLA, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p1.hand = ["BSC33-002"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "BSC33-002")!
    assert(s.players.p1.hand.includes("BSC33-004"), "002-e1: 【シャイニーハーツ】を持つカードを手札に加える")
    assert(me.cores === 1, "002-e1: プロデューサーリリでなければコアは置かない")
}
{
    const s = game("b002c", true)
    s.players.p1.hand = ["BSC33-002"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s, ["発動しない"])
    assert(s.players.p1.hand.length === 0 && s.players.p1.deck.length === 40,
        "002-e1: オープンできる＝断れば開かない")
}

console.log("=== 9. BSC33-004：同じチームのフレンドでオープン→Sバーストただちに発動 相手2体手札へ→無償召喚／Lv3 冬の装いのバトル終了時ライフのコアをリザーブへ ===")
{
    const s = game("b004a", true)
    const friend = put(s, "p1", FRIEND, 3)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", HOST4, 1)
    s.players.p1.deck = ["BSC33-004", ...Array.from({ length: 39 }, () => VANILLA)]
    attack(s, "p1", friend)
    assert(onField(s, "p1", "BSC33-004"), "004-e1/e2: 同じチームの【フレンド】でオープンされたらSバーストをただちに発動し無償召喚する")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.length === 2,
        "004-e2: 相手のスピリット2体を手札に戻す")
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    answerAll(s)
}
{
    const s = game("b004b", true)
    const atk = put(s, "p2", VANILLA, 1)
    put(s, "p2", HOST4, 1)
    placeBurst(s, "p1", "BSC33-004")
    s.phase = "attack"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    passFlash(s)
    handleAction(s, "p1", { type: "takeLife" })
    answerAll(s)
    assert(onField(s, "p1", "BSC33-004"), "004-e2: 自分のライフ減少後のSバーストで無償召喚する")
    assert(s.players.p2.hand.includes(HOST4), "004-e2: 相手のスピリットを手札に戻す")
}
{
    const s = game("b004c")
    put(s, "p1", "BSC33-004", 4) // Lv3
    const ally = put(s, "p1", "BSC33-002", 3) // 冬の装い・Lv3 BP4000（生き残る）
    const blocker = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve
    attack(s, "p1", ally)
    passFlash(s)
    declareBlock(s, "p2", blocker.instanceId)
    answerAll(s)
    passFlash(s)
    assert(s.players.p2.life === lifeBefore - 1 && s.players.p2.reserve === reserveBefore + 2, // ブロッカーのコア1個＋ライフのコア1個
        `004-e3: Lv3 冬の装いのバトル終了時に相手ライフのコア1個をリザーブへ（life=${s.players.p2.life}）`)
}
{
    const s = game("b004d")
    put(s, "p1", "BSC33-004", 4) // Lv3
    const ally = put(s, "p1", HOST4, 1) // 冬の装いでない・生き残る
    const blocker = put(s, "p2", VANILLA, 1)
    attack(s, "p1", ally)
    passFlash(s)
    declareBlock(s, "p2", blocker.instanceId)
    answerAll(s)
    passFlash(s)
    assert(s.players.p2.life === 5, "004-e3: 冬の装いでないスピリットのバトル終了時には発揮しない")
}
{
    const s = game("b004e")
    put(s, "p1", "BSC33-004", 2) // Lv2
    const ally = put(s, "p1", "BSC33-002", 3)
    const blocker = put(s, "p2", VANILLA, 1)
    attack(s, "p1", ally)
    passFlash(s)
    declareBlock(s, "p2", blocker.instanceId)
    answerAll(s)
    passFlash(s)
    assert(s.players.p2.life === 5, "004-e3: Lv2では発揮しない")
}

console.log("=== 10. BSC33-010：オンステージ 手札/手元の衣装オージェリアを無償召喚＋ドロー／Lv2・3 ネクサス1つにつき詩姫すべてBP+3000 ===")
{
    const s = game("b010a", true)
    const me = put(s, "p1", "BSC33-010", 1)
    s.players.p1.hand = ["BSC33-010"]
    s.phase = "attack"
    const err = act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC33-010-e1" })
    answerAll(s)
    assert(err === null, `010-e1: 【オンステージ】が使える（err=${err}）`)
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === "BSC33-010",
        "010-e1: アタックするかわりにデッキの下に戻す")
    assert(onField(s, "p1", "BSC33-010"), "010-e1: 手札の系統：「衣装」の「オージェリア・ディーン」を無償召喚する")
    assert(s.players.p1.hand.length === 1, "010-e1: 同時に1枚ドローする")
}
{
    const s = game("b010b", true)
    const me = put(s, "p1", "BSC33-010", 1)
    s.players.p1.tegamoto = ["BSC33-010"]
    s.phase = "attack"
    act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC33-010-e1" })
    answerAll(s)
    assert(onField(s, "p1", "BSC33-010") && s.players.p1.tegamoto.length === 0,
        "010-e1: 手元の衣装オージェリアも召喚できる")
}
{
    const s = game("b010c")
    const me = put(s, "p1", "BSC33-010", 2) // Lv2
    const ally = put(s, "p1", "BSC33-002", 1) // 詩姫・BP2000
    const other = put(s, "p1", VANILLA, 1)
    put(s, "p1", NEXUS, 1)
    put(s, "p1", NEXUS, 1)
    assert(effectiveBp(s, "p1", ally) === 2000 + 6000, "010-e2: Lv2 ネクサス2つで詩姫すべてBP+6000")
    assert(effectiveBp(s, "p1", other) === 1000, "010-e2: 詩姫でない味方には付かない")
    me.cores = 1
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", ally) === 2000, "010-e2: Lv1では付かない")
}

console.log("=== 11. BSC33-012：召喚時 BP20000以下の相手スピリットのコア1個をトラッシュへ／Lv2・3オンステージ ===")
{
    const s = game("b012a")
    const opp = put(s, "p2", HOST4, 3)
    s.players.p1.hand = ["BSC33-012"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(opp.cores === 2, `012-e1: 召喚時に相手スピリットのコア1個を相手のトラッシュに置く（${opp.cores}）`)
}
{
    const s = game("b012b")
    const oppUlt = put(s, "p2", ULT, 3)
    s.players.p1.hand = ["BSC33-012"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(oppUlt.cores === 3, "012-e1: アルティメットのコアには当たらない")
}
{
    const s = game("b012c", true)
    const me = put(s, "p1", "BSC33-012", 2) // Lv2
    const opp = put(s, "p2", HOST4, 3)
    s.players.p1.hand = ["BSC33-012"]
    s.phase = "attack"
    const err = act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC33-012-e2" })
    answerAll(s)
    assert(err === null, `012-e2: Lv2【オンステージ】が使える（err=${err}）`)
    assert(onField(s, "p1", "BSC33-012"), "012-e2: 手札の衣装ヴァレリーを無償召喚する")
    assert(s.players.p1.hand.length === 1, "012-e2: 同時に1枚ドローする")
    assert(opp.cores === 2, "012-e1: オンステージで召喚した個体の召喚時も発揮する")
}
{
    const s = game("b012d")
    const me = put(s, "p1", "BSC33-012", 1) // Lv1
    s.players.p1.hand = ["BSC33-012"]
    s.phase = "attack"
    const err = act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC33-012-e2" })
    assert(err !== null, "012-e2: Lv1ではオンステージできない")
}

console.log("=== 12. BSC33-014：アブソリューツ/CoZ12がブロックされたときライフのコアをリザーブへ／Lv2・3 アタックでライフを減らしたときチーム2体につき1個 ===")
{
    const s = game("b014a")
    put(s, "p1", "BSC33-014", 1)
    const ally = put(s, "p1", "BSC33-010", 1) // アブソリューツ
    const blocker = put(s, "p2", HOST4, 1)
    attack(s, "p1", ally)
    passFlash(s)
    declareBlock(s, "p2", blocker.instanceId)
    answerAll(s)
    assert(s.players.p2.life === 4 && s.players.p2.reserve === 21,
        `014-e1: 【アブソリューツ】がブロックされたとき相手ライフのコア1個をリザーブへ（life=${s.players.p2.life}）`)
    passFlash(s)
}
{
    const s = game("b014b")
    put(s, "p1", "BSC33-014", 1)
    const ally = put(s, "p1", T_COZ, 1) // CoZ12だけ
    const blocker = put(s, "p2", HOST4, 1)
    attack(s, "p1", ally)
    passFlash(s)
    declareBlock(s, "p2", blocker.instanceId)
    answerAll(s)
    assert(s.players.p2.life === 4, "014-e2: 【CoZ12】だけのスピリットがブロックされたときも1個だけ置く")
    passFlash(s)
}
{
    const s = game("b014c")
    const me = put(s, "p1", "BSC33-014", 1) // 両チーム持ち自身
    const blocker = put(s, "p2", HOST4, 1)
    attack(s, "p1", me)
    passFlash(s)
    declareBlock(s, "p2", blocker.instanceId)
    answerAll(s)
    assert(s.players.p2.life === 4, "014-e1/e2: 両チーム持ちがブロックされても二重に置かない")
    passFlash(s)
}
{
    const s = game("b014d")
    put(s, "p1", "BSC33-014", 1)
    const ally = put(s, "p1", VANILLA, 1) // チーム無し
    const blocker = put(s, "p2", HOST4, 1)
    attack(s, "p1", ally)
    passFlash(s)
    declareBlock(s, "p2", blocker.instanceId)
    answerAll(s)
    assert(s.players.p2.life === 5, "014-e1/e2: チームを持たないスピリットでは発揮しない")
    passFlash(s)
}
{
    const s = game("b014e")
    const me = put(s, "p1", "BSC33-014", 3) // Lv2
    put(s, "p1", "BSC33-010", 1) // アブソリューツ
    put(s, "p1", T_COZ, 1) // CoZ12
    put(s, "p1", "BSC33-012", 1) // アブソリューツ（合計4体）
    attack(s, "p1", me)
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    answerAll(s)
    assert(s.players.p2.life === 5 - 1 - 2 && s.players.p2.reserve === 20 + 1 + 2,
        `014-e3: アタックでライフを減らしたときチーム4体で2個リザーブへ（life=${s.players.p2.life}）`)
}
{
    const s = game("b014f")
    const me = put(s, "p1", "BSC33-014", 3) // Lv2
    put(s, "p1", "BSC33-010", 1) // 合計2体
    attack(s, "p1", me)
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    answerAll(s)
    assert(s.players.p2.life === 5 - 1 - 1, "014-e3: チーム2体で1個リザーブへ")
}
{
    const s = game("b014g")
    const me = put(s, "p1", "BSC33-014", 1) // Lv1
    put(s, "p1", "BSC33-010", 1)
    attack(s, "p1", me)
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    answerAll(s)
    assert(s.players.p2.life === 4, "014-e3: Lv1では発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part2013）")
