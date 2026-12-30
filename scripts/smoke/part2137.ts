// smoke パート2137（F48-3・F48-8・F48-13 バーストの発動の仕方3つ＋BS48-030・046・064 全エントリ。Q7709・Q7723・Q7733〜Q7735）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules"
import { setBurstDenial } from "../../shared/rules/setBurst"
import { tegamotoUsageOptions } from "../../shared/rules/handUsage"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

const MARY = "BS48-030" // 女王ドール†ブラッディ・メアリー†（紫・スピリット・コスト6・バースト：相手スピリット/アルティメット召喚時発揮後＋相手効果ライフ減少の代わり）
const EVAN = "BS48-046" // 鋼鉄機士エヴァンゲロス（白・スピリット・コスト8・手元からバーストセット可・バースト：自分ライフ減少後・Lv2/3アタック/ブロック時手元破棄回復）
const CHARY = "BS48-064" // 神海賊船カリュブデス号 -女神顕現-（青・スピリット・コスト10・青1色バースト発動後に手札から無視発動・バースト：相手効果で相手手札増加後・Lv3アタック時6破棄＋シンボル0固定）
const DOLL = "BS48-018" // 侍女ドール†ソノラ†（紫・スピリット・コスト3・名称「ドール」を含む）
const ON_SUMMON_SP = "BS48-021" // エイリゴン（紫・スピリット・召喚時1ドロー）
const BLUE_BURST = "BS48-RV006" // 古の獣王ギルガメシュ（青単色・スピリット・バースト：自分ライフ減少後→自身召喚）
const MULTI_BURST = "BS43-071" // 選ばれし探索者アレックス（6色多色・青を含む・バースト：自分ライフ減少後）
const OWN_BURST_NEXUS = "BS46-CP01" // ネクサス（fieldEvent ownBurstActivated でボイドから自身へコア+1）
const BLD = "BS21-052" // 十剣聖ブールド・サイノス（アタックステップで異合1体破壊して相手バースト発動無効）
const YASHI = "BS21-053" // 星喰いのヤシガニド（系統：異合）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MARY).name === "女王ドール†ブラッディ・メアリー†" && getCard(MARY).cost === 6, "MARYはBS48-030")
    assert(getCard(EVAN).name === "鋼鉄機士エヴァンゲロス" && getCard(EVAN).cost === 8, "EVANはBS48-046")
    assert(getCard(CHARY).name === "神海賊船カリュブデス号 -女神顕現-" && getCard(CHARY).cost === 10, "CHARYはBS48-064")
    assert(getCard(DOLL).name.includes("ドール") && getCard(DOLL).type === "spirit", "DOLLは名称ドールを含むスピリット")
    assert(getCard(BLUE_BURST).colors.length === 1 && getCard(BLUE_BURST).colors[0] === "blue", "BLUE_BURSTは青1色")
    assert(getCard(MULTI_BURST).colors.length > 1 && getCard(MULTI_BURST).colors.includes("blue"), "MULTI_BURSTは青を含む多色")
    assert(getCard(BLD).name === "十剣聖ブールド・サイノス" && getCard(YASHI).family.includes("異合"), "BLD/YASHI確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[getCard(cardId).nexusKind === "grandwalker" ? "grandwalkers" : "nexuses"].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function chooseOpt(s: GameState, pid: PlayerId, option: string, msg: string): void {
    assert(handleAction(s, pid, { type: "resolveChoice", option }) === null, msg)
}

function drainInteractive(s: GameState): void {
    let guard = 0
    while (s.pendingChoice !== null && guard++ < 15) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }) === null, `後続選択(${pc.prompt})`)
        } else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }) === null, `後続カード選択(${pc.prompt})`)
        } else if (pc.kind === "target" && pc.candidates.length > 0) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, `後続対象選択(${pc.prompt})`)
        } else {
            assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, `後続スキップ(${pc.prompt})`)
        }
    }
}

// =============================================================================
// 1. F48-3 ＋ BS48-030（女王ドール†ブラッディ・メアリー†）
// =============================================================================

console.log("=== 1a. F48-3（非対話）：相手の効果で自分のライフが減るとき、減らすかわりにバーストを無視発動＋ドールを2コストで召喚 ===")
{
    const s = game("f48-3-auto")
    placeBurst(s, "p1", MARY)
    s.players.p1.hand.push(DOLL)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p1.life

    // 相手の効果で p1 のライフを1減らす
    resolveAction(s, "p2", opp, { type: "lifeCrush", dest: "reserve", count: 1 })

    assert(s.players.p1.life === lifeBefore, "ライフは減らない（かわりに発動）")
    assert(s.players.p1.burst === null && !s.players.p1.burstSet, "バーストが発動して空になった")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === MARY), "BS48-030 がコストを支払わず召喚された")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === DOLL), "手札の『ドール』スピリットが2コスト支払って召喚された")
    assert(s.players.p1.hand.length === 0, "手札のドールが消費された")
}

console.log("=== 1b. F48-3（対話・承諾と辞退）：対話で発動を選べる／断れば通常通りライフが減る ===")
{
    // 承諾ルート
    const s1 = game("f48-3-int-yes", true)
    placeBurst(s1, "p1", MARY)
    s1.players.p1.trashCards.push(DOLL)
    const opp1 = putSpirit(s1, "p2", VANILLA, 1)
    resolveAction(s1, "p2", opp1, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s1.pendingChoice !== null && s1.pendingChoice.pid === "p1", "p1 にライフ減少の代わり確認が出る")
    const acceptOpt = (s1.pendingChoice!.options ?? []).find((o) => o.includes("バースト") || o.includes("メアリー"))
    assert(acceptOpt !== undefined, "バースト発動の選択肢がある")
    chooseOpt(s1, "p1", acceptOpt!, "かわりに発動を選ぶ")
    // BS48-030 召喚後、トラッシュのドールを2コストで召喚する選択が出る → 承諾
    assert(s1.pendingChoice !== null && s1.pendingChoice.pid === "p1", "ドール召喚の選択が出る")
    drainInteractive(s1)
    assert(s1.players.p1.life === 5, "対話承諾：ライフは減らない")
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === MARY), "対話承諾：BS48-030 召喚")
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === DOLL), "対話承諾：トラッシュのドール召喚")

    // 辞退ルート
    const s2 = game("f48-3-int-no", true)
    placeBurst(s2, "p1", MARY)
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p1", "p1 に確認が出る")
    const opts2 = s2.pendingChoice!.options ?? []
    chooseOpt(s2, "p1", opts2[opts2.length - 1]!, "使わないを選ぶ")
    assert(s2.players.p1.life === 4, "辞退したらライフが1減る")
    assert(s2.players.p1.burst === MARY && s2.players.p1.burstSet, "辞退したらバーストはセットされたまま")
}

console.log("=== 1c. BS48-030：ドール以外のスピリットしか無いときは追加召喚しない ===")
{
    const s = game("f48-3-no-doll")
    placeBurst(s, "p1", MARY)
    s.players.p1.hand.push(VANILLA)
    s.players.p1.trashCards.push(VANILLA)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === MARY), "BS48-030 は召喚される")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === VANILLA), "ドールでないスピリットは召喚されない")
    assert(s.players.p1.hand.includes(VANILLA), "手札のバニラはそのまま")
}

console.log("=== 1d. F48-3 非発火：相手のアタックによるライフ減少／自分の効果によるライフ減少では働かない ===")
{
    // 相手のアタック
    const sAtk = game("f48-3-no-attack")
    sAtk.turnPlayer = "p2"
    sAtk.phase = "attack"
    placeBurst(sAtk, "p1", MARY)
    const opp = putSpirit(sAtk, "p2", VANILLA, 1)
    assert(handleAction(sAtk, "p2", { type: "attack", instanceId: opp.instanceId }) === null, "p2 アタック")
    takeLifeAndResolve(sAtk, "p1")
    assert(sAtk.players.p1.life === 4, "相手のアタックでは普通にライフが減る")
    assert(sAtk.players.p1.burst === MARY && sAtk.players.p1.burstSet, "相手のアタックでは F48-3 は働かない")

    // 自分の効果で自分のライフを減らす
    const sOwn = game("f48-3-no-own-effect")
    placeBurst(sOwn, "p1", MARY)
    const own = putSpirit(sOwn, "p1", VANILLA, 1)
    resolveAction(sOwn, "p1", own, { type: "placeCores", from: "life", to: "reserve", count: 1 })
    assert(sOwn.players.p1.life === 4, "自分の効果では普通にライフが減る")
    assert(sOwn.players.p1.burst === MARY && sOwn.players.p1.burstSet, "自分の効果では F48-3 は働かない")
}

console.log("=== 1e. BS48-030-e1 通常バースト条件：相手のスピリット召喚時効果発揮後 ===")
{
    const s = game("bs48-030-normal")
    s.turnPlayer = "p2"
    s.phase = "main"
    placeBurst(s, "p1", MARY)
    s.players.p2.hand.push(ON_SUMMON_SP)
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "p2 が召喚時効果持ちスピリットを召喚")
    assert(s.players.p1.burst === null && s.players.p1.field.spirits.some((x) => x.cardId === MARY), "通常のバースト条件でも発動して召喚される")
}

// =============================================================================
// 2. F48-8 ＋ BS48-046（鋼鉄機士エヴァンゲロス）
// =============================================================================

console.log("=== 2a. F48-8：手元（表向き）の BS48-046 をバーストとしてセットできる（共有判定・UI候補・AI・エンジン） ===")
{
    const s = game("f48-8-ok")
    s.players.p1.tegamoto.push(EVAN)
    assert(setBurstDenial(s, "p1", 0, true) === null, "共有判定 setBurstDenial が許可する")
    const uiOpts = tegamotoUsageOptions(s, "p1", 0)
    assert(uiOpts.some((o) => o.kind === "setBurst" && o.label === "バーストをセット"), "UI の手元操作一覧に「バーストをセット」が出る")
    const aiMoves = enumerateLegalMoves(s, "p1")
    assert(aiMoves.some((m) => m.action.type === "setBurst" && m.action.handIndex === 0 && m.action.fromTegamoto === true), "AI の合法手に fromTegamoto: true の setBurst が出る")
    assert(handleAction(s, "p1", { type: "setBurst", handIndex: 0, fromTegamoto: true }) === null, "手元からバーストをセット成功")
    assert(s.players.p1.tegamoto.length === 0 && s.players.p1.burst === EVAN && s.players.p1.burstSet && s.players.p1.burstSetThisTurn, "手元からバーストエリアへ移った")

    // 上書きセットもできる（別ターンで既にバーストがセットされている場合）
    const s2 = game("f48-8-overwrite")
    placeBurst(s2, "p1", VANILLA)
    s2.players.p1.tegamoto.push(EVAN)
    assert(setBurstDenial(s2, "p1", 0, true) === null, "上書きでも許可される")
    assert(handleAction(s2, "p1", { type: "setBurst", handIndex: 0, fromTegamoto: true }) === null, "上書きセット成功")
    assert(s2.players.p1.burst === EVAN && s2.players.p1.trashCards.includes(VANILLA), "元のバーストはトラッシュへ行き EVAN がセットされた")
}

console.log("=== 2b. F48-8 非発火：能力の無いカード／ターン1回制限／アタックステップではセット不可 ===")
{
    // 能力の無いバーストカードは手元からセットできない
    const s1 = game("f48-8-no-ability")
    s1.players.p1.tegamoto.push(MARY)
    assert(setBurstDenial(s1, "p1", 0, true) !== null, "canSetFromTegamoto の無いカードは共有判定で拒否")
    assert(!tegamotoUsageOptions(s1, "p1", 0).some((o) => o.kind === "setBurst"), "UI 候補にも出ない")
    assert(!enumerateLegalMoves(s1, "p1").some((m) => m.action.type === "setBurst" && m.action.fromTegamoto === true), "AI 合法手にも出ない")
    assert(handleAction(s1, "p1", { type: "setBurst", handIndex: 0, fromTegamoto: true }) !== null, "エンジンでも拒否される")

    // 同じターンに2回目はセットできない
    const s2 = game("f48-8-once-per-turn")
    s2.players.p1.tegamoto.push(EVAN)
    s2.players.p1.burstSetThisTurn = true
    assert(setBurstDenial(s2, "p1", 0, true) !== null, "既にこのターンセット済みなら拒否")
    assert(handleAction(s2, "p1", { type: "setBurst", handIndex: 0, fromTegamoto: true }) !== null, "エンジンも拒否")

    // アタックステップではセットできない
    const s3 = game("f48-8-attack-phase")
    s3.phase = "attack"
    s3.players.p1.tegamoto.push(EVAN)
    assert(setBurstDenial(s3, "p1", 0, true) !== null, "アタックステップでは拒否")
}

console.log("=== 2c. BS48-046-e1 バースト：自分のライフ減少後に相手のスピリット/アルティメット1体をデッキの下へ戻し、自身を召喚 ===")
{
    const s = game("bs48-046-e1")
    s.turnPlayer = "p2"
    s.phase = "attack"
    placeBurst(s, "p1", EVAN)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    const deckBefore = s.players.p2.deck.length
    assert(handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId }) === null, "p2 アタック")
    takeLifeAndResolve(s, "p1")
    assert(s.players.p2.field.spirits.length === 0, "相手のスピリットがデッキの下へ戻った")
    assert(s.players.p2.deck.length === deckBefore + 1 && s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "デッキの一番下にある")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === EVAN), "その後 BS48-046 がコストを支払わず召喚された")
}

console.log("=== 2d. BS48-046-e2（Lv2 アタック時）・e3（Lv2 ブロック時）：手元1枚破棄で自身回復／辞退／Lv1不発／手元空で不発 ===")
{
    // e2 アタック時（Lv2: 3コア）承諾
    const s1 = game("bs48-046-e2-yes")
    s1.phase = "attack"
    const ev1 = putSpirit(s1, "p1", EVAN, 3)
    s1.players.p1.tegamoto.push(VANILLA)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: ev1.instanceId }) === null, "BS48-046 アタック")
    assert(!ev1.isRested && s1.players.p1.tegamoto.length === 0 && s1.players.p1.trashCards.includes(VANILLA), "手元1枚破棄して回復した")

    // e2 対話で辞退
    const s2 = game("bs48-046-e2-no", true)
    s2.phase = "attack"
    const ev2 = putSpirit(s2, "p1", EVAN, 3)
    s2.players.p1.tegamoto.push(VANILLA)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: ev2.instanceId }) === null, "BS48-046 アタック（対話）")
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p1" && s2.pendingChoice.optional, "任意効果の確認が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "辞退する")
    assert(ev2.isRested && s2.players.p1.tegamoto.length === 1, "辞退したので疲労のまま・手元も残る")

    // e2 Lv1（1コア）は不発
    const s3 = game("bs48-046-e2-lv1")
    s3.phase = "attack"
    const ev3 = putSpirit(s3, "p1", EVAN, 1)
    s3.players.p1.tegamoto.push(VANILLA)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: ev3.instanceId }) === null, "Lv1 でアタック")
    assert(ev3.isRested && s3.players.p1.tegamoto.length === 1, "Lv1 では不発")

    // e3 ブロック時（Lv2: 3コア）承諾
    const s4 = game("bs48-046-e3-yes")
    s4.turnPlayer = "p2"
    s4.phase = "attack"
    const atk = putSpirit(s4, "p2", VANILLA, 1)
    const ev4 = putSpirit(s4, "p1", EVAN, 3)
    s4.players.p1.tegamoto.push(VANILLA)
    assert(handleAction(s4, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手アタック")
    declareBlock(s4, "p1", ev4.instanceId)
    assert(!ev4.isRested && s4.players.p1.tegamoto.length === 0 && s4.players.p1.trashCards.includes(VANILLA), "ブロック時：手元1枚破棄して回復した")
}

// =============================================================================
// 3. F48-13 ＋ BS48-064（神海賊船カリュブデス号 -女神顕現-）
// =============================================================================

console.log("=== 3a. F48-13（対話で宣言順を検証）：青1色バースト解決後、『自分のバースト発動後』より前に手札から宣言し、その後に解決 ===")
{
    const s = game("f48-13-order", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    placeBurst(s, "p1", BLUE_BURST)
    s.players.p1.hand.push(CHARY)
    const nex = putNexus(s, "p1", OWN_BURST_NEXUS, 1)
    s.players.p2.hand.push(VANILLA, VANILLA, VANILLA, VANILLA, VANILLA) // 相手手札5枚
    const opp = putSpirit(s, "p2", VANILLA, 1)

    assert(handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId }) === null, "p2 アタック")
    assert(takeLifeAndResolve(s, "p1") === null, "p1 ライフで受ける")
    // まず BLUE_BURST の発動確認 → 召喚時のコア数選択を済ませる
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "BLUE_BURST の発動確認が出る")
    chooseOpt(s, "p1", s.pendingChoice!.options![0]!, "BLUE_BURST を発動する")
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("置くコアの数"), "BLUE_BURST のコア数選択が出る")
    chooseOpt(s, "p1", s.pendingChoice!.options![0]!, "BLUE_BURST にコアを置く")

    // BLUE_BURST の召喚時効果と、陽昇ハジメの《神託》（召喚されたのが対象）は同時なので、ターンプレイヤーが順番を決める
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.prompt.includes("どれから解決"), "召喚時効果と《神託》の解決順をターンプレイヤーに聞く")
    chooseOpt(s, "p2", s.pendingChoice!.options!.find((o) => o.includes("神託"))!, "《神託》から解決する")

    // BLUE_BURST が召喚された後、OWN_BURST_NEXUS の ownBurstActivated より前に BS48-064 の宣言確認が出る！
    assert(s.players.p1.field.spirits.some((x) => x.cardId === BLUE_BURST), "先に青1色バーストが解決済み")
    assert(nex.cores === 2, "この時点ではまだ『自分のバースト発動後』のコア増加が解決していない")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.prompt.includes("カリュブデス号"), "手札の BS48-064 の発動確認が出る")
    assert(s.pendingChoice!.options![0]!.includes("発動"), "発動する選択肢がある")
    chooseOpt(s, "p1", s.pendingChoice!.options![0]!, "BS48-064 を手札から宣言する")

    // 残りの選択があれば処理（ownBurstActivated は自動、BS48-064 が待機バーストから解決）
    drainInteractive(s)
    assert(nex.cores >= 3, "その後『自分のバースト発動後』も解決した")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === CHARY), "BS48-064 がバースト解決で召喚された")
    assert(s.players.p1.hand.length === 0, "手札の BS48-064 が場へ出た")
    assert(s.players.p2.hand.length === 2 && s.players.p2.trashCards.length >= 5, "相手の手札5枚をすべて破棄して2枚ドローさせた")
}

console.log("=== 3b. F48-13（対話辞退・相手手札4枚以下） ===")
{
    // 対話辞退
    const s1 = game("f48-13-decline", true)
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    placeBurst(s1, "p1", BLUE_BURST)
    s1.players.p1.hand.push(CHARY)
    const nex1 = putNexus(s1, "p1", OWN_BURST_NEXUS, 1)
    const opp1 = putSpirit(s1, "p2", VANILLA, 1)
    assert(handleAction(s1, "p2", { type: "attack", instanceId: opp1.instanceId }) === null, "p2 アタック")
    assert(takeLifeAndResolve(s1, "p1") === null, "p1 ライフ受け")
    chooseOpt(s1, "p1", s1.pendingChoice!.options![0]!, "BLUE_BURST 発動")
    chooseOpt(s1, "p1", s1.pendingChoice!.options![0]!, "BLUE_BURST コア数選択")
    chooseOpt(s1, "p2", s1.pendingChoice!.options!.find((o) => o.includes("神託"))!, "《神託》から解決する")
    assert(s1.pendingChoice !== null && s1.pendingChoice.pid === "p1" && s1.pendingChoice.prompt.includes("カリュブデス号"), "BS48-064 の確認が出る")
    assert(handleAction(s1, "p1", { type: "resolveChoice" }) === null, "BS48-064 辞退")
    assert(s1.players.p1.hand.includes(CHARY) && !s1.players.p1.field.spirits.some((x) => x.cardId === CHARY), "辞退したので手札に残る")
    assert(nex1.cores === 3, "辞退しても元のバーストの『自分のバースト発動後』は解決する")

    // 非対話・相手手札4枚以下では全破棄＆2ドローが走らない
    const s2 = game("f48-13-hand4", false)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    placeBurst(s2, "p1", BLUE_BURST)
    s2.players.p1.hand.push(CHARY)
    s2.players.p2.hand.push(VANILLA, VANILLA, VANILLA, VANILLA) // 4枚
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p2", { type: "attack", instanceId: opp2.instanceId }) === null, "p2 アタック")
    takeLifeAndResolve(s2, "p1")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === CHARY), "BS48-064 は召喚される")
    assert(s2.players.p2.hand.length === 4 && s2.players.p2.trashCards.length === 0, "相手手札4枚以下では破棄もドローもしない")
}

console.log("=== 3c. F48-13 非発火：多色（青を含む6色）／青以外／元のバースト発動が無効（Q7734・Q7735） ===")
{
    // 多色バースト（BS43-071：6色）
    const sMulti = game("f48-13-multi", false)
    sMulti.turnPlayer = "p2"
    sMulti.phase = "attack"
    placeBurst(sMulti, "p1", MULTI_BURST)
    sMulti.players.p1.hand.push(CHARY)
    const oppM = putSpirit(sMulti, "p2", VANILLA, 1)
    assert(handleAction(sMulti, "p2", { type: "attack", instanceId: oppM.instanceId }) === null, "p2 アタック")
    takeLifeAndResolve(sMulti, "p1")
    assert(sMulti.players.p1.field.spirits.some((x) => x.cardId === MULTI_BURST), "アレックス自身は発動した")
    assert(sMulti.players.p1.hand.includes(CHARY) && !sMulti.players.p1.field.spirits.some((x) => x.cardId === CHARY), "多色バースト後には宣言できない（Q7734）")

    // 青以外の単色バースト（BS48-046：白）
    const sWhite = game("f48-13-white", false)
    sWhite.turnPlayer = "p2"
    sWhite.phase = "attack"
    placeBurst(sWhite, "p1", EVAN)
    sWhite.players.p1.hand.push(CHARY)
    const oppW = putSpirit(sWhite, "p2", VANILLA, 1)
    assert(handleAction(sWhite, "p2", { type: "attack", instanceId: oppW.instanceId }) === null, "p2 アタック")
    takeLifeAndResolve(sWhite, "p1")
    assert(sWhite.players.p1.field.spirits.some((x) => x.cardId === EVAN), "白バーストは発動した")
    assert(sWhite.players.p1.hand.includes(CHARY) && !sWhite.players.p1.field.spirits.some((x) => x.cardId === CHARY), "白バースト後には宣言できない")

    // 元の青1色バーストの発動が無効にされた（BS21-052＋異合。Q7735）
    const sNeg = game("f48-13-negated", false)
    sNeg.turnPlayer = "p2"
    sNeg.phase = "attack"
    placeBurst(sNeg, "p1", BLUE_BURST)
    sNeg.players.p1.hand.push(CHARY)
    const bld = putSpirit(sNeg, "p2", BLD, 1)
    putSpirit(sNeg, "p2", YASHI, 1) // 異合（破壊コスト）
    assert(handleAction(sNeg, "p2", { type: "attack", instanceId: bld.instanceId }) === null, "p2 アタック")
    takeLifeAndResolve(sNeg, "p1")
    assert(!sNeg.players.p1.field.spirits.some((x) => x.cardId === BLUE_BURST) && sNeg.players.p1.trashCards.includes(BLUE_BURST), "元の青1色バーストは無効にされて破棄された")
    assert(sNeg.players.p1.hand.includes(CHARY) && !sNeg.players.p1.field.spirits.some((x) => x.cardId === CHARY), "元のバーストが発動できなかったので手札の BS48-064 は宣言できない（Q7735）")
}

console.log("=== 3d. BS48-064-e1 通常バースト条件：相手の効果によって相手の手札が増えた後 ===")
{
    const s = game("bs48-064-normal")
    placeBurst(s, "p1", CHARY)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "draw", count: 1 })
    assert(s.players.p1.burst === null && s.players.p1.field.spirits.some((x) => x.cardId === CHARY), "通常バースト条件でも発動して召喚される")
}

console.log("=== 3e. BS48-064-e2（Lv3 アタック時）：相手デッキ6枚破棄＋自身のシンボル0固定（Lv2は不発） ===")
{
    // Lv3（6コア）
    const s1 = game("bs48-064-e2-lv3")
    s1.phase = "attack"
    const ch1 = putSpirit(s1, "p1", CHARY, 6)
    const oppDeckBefore = s1.players.p2.deck.length
    assert(handleAction(s1, "p1", { type: "attack", instanceId: ch1.instanceId }) === null, "Lv3 でアタック")
    assert(s1.players.p2.deck.length === oppDeckBefore - 6 && s1.players.p2.trashCards.length === 6, "相手のデッキを上から6枚破棄した")
    assert(instanceSymbolCount(ch1) === 0, "このスピリットのシンボルが0に固定されている")
    takeLifeAndResolve(s1, "p2")
    assert(s1.players.p2.life === 5, "シンボル0なので相手ライフは減らない")

    // Lv2（3コア）は不発
    const s2 = game("bs48-064-e2-lv2")
    s2.phase = "attack"
    const ch2 = putSpirit(s2, "p1", CHARY, 3)
    const oppDeck2 = s2.players.p2.deck.length
    assert(handleAction(s2, "p1", { type: "attack", instanceId: ch2.instanceId }) === null, "Lv2 でアタック")
    assert(s2.players.p2.deck.length === oppDeck2, "Lv2 ではデッキ破棄しない")
    assert(instanceSymbolCount(ch2) === getCard(CHARY).symbol.length && instanceSymbolCount(ch2) > 0, "Lv2 ではシンボル0固定にならない")
}

summary()
