// smoke パート1865（BS40 u11b: BS40-005 / BS40-022 / BS40-043 / BS40-062。F23・F20・F28・F13）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { handImmuneFor } from "../../shared/rules/handImmunity"
import { bravesOf } from "../../shared/rules"
import { attachBrave as combineBrave } from "../../server/src/logic/brave"

const CAT = "BS40-005" // アサシンベアキャット（赤・スピリット・コスト3）
const DEARKAIN = "BS40-022" // 黒剣鬼デアルカイン（紫・スピリット・コスト7）
const DONNER = "BS40-043" // 雷神機ドンナー（白・スピリット・コスト9）
const SHEPHERD = "BS40-062" // 蒼翼犬ツインヘッドシェパード（青・スピリット・コスト5）

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・コスト3）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const FORT = "BS14-082" // 五角形の砦（白・ネクサス・コスト3・handImmuneForPid）
const HOGEKI = "BS37-X01" // 砲撃持ち赤スピリット（【封印】【砲撃】）
const GREEDOG = "BS39-X06" // 戌の十二神皇グリードッグ（青・スピリット・コスト7）
const NO_BURST = "BS27-054" // 召喚時に相手のバースト発動禁止（noBurstActivation）
const MAOUJO = "BSC05-017" // 古の魔王城（紫・ネクサス・targetRedirect）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CAT).name === "アサシンベアキャット" && getCard(CAT).type === "spirit", "BS40-005確認")
    assert(getCard(DEARKAIN).name === "黒剣鬼デアルカイン" && getCard(DEARKAIN).type === "spirit", "BS40-022確認")
    assert(getCard(DONNER).name === "雷神機ドンナー" && getCard(DONNER).type === "spirit", "BS40-043確認")
    assert(getCard(SHEPHERD).name === "蒼翼犬ツインヘッドシェパード" && getCard(SHEPHERD).type === "spirit", "BS40-062確認")
    assert(getCard(GREEDOG).name === "戌の十二神皇グリードッグ", "BS39-X06確認")
    assert(getCard(FORT).name === "五角形の砦" && getCard(FORT).type === "nexus", "BS14-082確認")
    assert(getCard(MAOUJO).name === "古の魔王城" && getCard(MAOUJO).type === "nexus", "BSC05-017確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, cardId: string): ReturnType<typeof createInstance> {
    const b = createInstance(cardId, s.turn, 0)
    combineBrave(s, pid, host, b)
    refreshLevelAsOverrides(s)
    return b
}

// ============================================================
// 1. BS40-005 アサシンベアキャット（F23 + e2 破壊時）
// ============================================================
console.log("=== 1. BS40-005 F23: 【砲撃】でオープンされたとき相手の合体ブレイヴ破壊 ===")
{
    // 1-1. 成立（合体スピリット／合体アルティメット双方のブレイヴが対象・対話で選択）
    const s = game("cat-hogeki-interactive", true)
    const shooter = putSpirit(s, "p1", HOGEKI, 1)
    s.players.p1.soulCore = { zone: "life" } // 【封印時】成立
    s.players.p1.deck.unshift(CAT, VANILLA) // 上2枚に BS40-005 を仕込む

    const oppSp = putSpirit(s, "p2", VANILLA, 2)
    attachBrave(s, "p2", oppSp, BRAVE)
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 3)
    attachBrave(s, "p2", oppUlt, BRAVE)

    const lifeBefore = s.players.p2.life
    // 【砲撃】エントリだけを発火
    fireTrigger(s, "p1", shooter, "onAttack", "attacker", undefined, undefined, undefined, undefined, ["BS37-X01-e2"])
    // 任意確認（「オープンできる」）が立つので「はい」を選ぶ
    if (s.pendingChoice?.kind === "option") {
        const opt = s.pendingChoice.options?.[0]
        if (opt !== undefined) handleAction(s, "p1", { type: "resolveChoice", option: opt })
    }
    // 相手の合体ブレイヴが2つあるので選択待ちが立つ
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "F23: 相手の合体ブレイヴ2つで選択待ち")
    // アルティメットに合体しているブレイヴを選んで破壊する
    assert(s.pendingChoice!.candidates.includes(oppUlt.instanceId), "F23: 合体アルティメットのブレイヴも候補に入る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppUlt.instanceId })
    assert(s.pendingChoice === null, `F23: 選択後に待ちが残らない (${s.pendingChoice?.prompt ?? ""})`)
    assert(s.players.p2.life === lifeBefore - 1, "F23: 【砲撃】のライフ減少も同時に解決")
    assert(bravesOf(s.players.p2, oppUlt).length === 0, "F23: 選んだ合体アルティメットのブレイヴが破壊された")
    assert(bravesOf(s.players.p2, oppSp).length === 1, "F23: 選ばなかった合体スピリットのブレイヴは残る")
    assert(s.players.p1.hand.includes(CAT), "F23: オープンしたBS40-005は手札に加わる")
}
{
    // 1-2. 非成立（効果名に「砲撃」を含まないオープンでは発揮しない）
    const s = game("cat-non-hogeki", false)
    s.players.p1.deck.unshift(CAT, VANILLA)
    const oppSp = putSpirit(s, "p2", VANILLA, 2)
    attachBrave(s, "p2", oppSp, BRAVE)
    resolveAction(s, "p1", null, {
        type: "sequence",
        keepScope: true,
        actions: [
            { type: "revealOpen", count: 2, keyword: "friend" },
            { type: "moveCards", from: "revealed", count: "all", dest: "hand" },
        ],
    })
    assert(bravesOf(s.players.p2, oppSp).length === 1, "F23非成立: 【フレンド】でのオープンではブレイヴ破壊しない")
}
{
    // 1-3. BS40-005-e2: 破壊時（BP10000以下の相手スピリット/アルティメット1体破壊）
    const s = game("cat-destroy", false)
    const cat = putSpirit(s, "p1", CAT, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1) // BP1000 <= 10000
    destroySpirit(s, "p1", cat.instanceId)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "BS40-005-e2: 破壊時でBP10000以下を破壊")
}

// ============================================================
// 2. BS40-022 黒剣鬼デアルカイン（F20 + e2 疲労耐性 + e3 アタック時回復）
// ============================================================
console.log("=== 2. BS40-022 F20: 相手のバースト発動禁止を受けない ===")
{
    // 2-1. 成立（相手が noBurstActivation を掛けていても、セット中の BS40-022 は発動して破壊＋無償召喚）
    const s = game("dearkain-ignore-opp-ban", false)
    s.turnPlayer = "p1"
    const banner = putUltimate(s, "p1", NO_BURST, 3)
    fireSummonTrigger(s, "p1", banner) // p1がp2に「このターン、バーストを発動できない」を付与
    const restedEnemy = putSpirit(s, "p1", VANILLA, 1)
    restedEnemy.isRested = true
    placeBurst(s, "p2", DEARKAIN)

    resolveAction(s, "p1", banner, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["green"], "ultimate")
    assert(s.players.p2.burst === null, "F20: 相手のバースト発動禁止下でもBS40-022が発動")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === DEARKAIN), "F20: 効果発揮後にコストを支払わず召喚")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === restedEnemy.instanceId), "F20: 疲労状態の相手スピリットを破壊")
}
{
    // 2-2. 比較（通常のバーストは同じ相手の禁止下で発動できない）
    const s = game("normal-burst-blocked", false)
    s.turnPlayer = "p1"
    const banner = putUltimate(s, "p1", NO_BURST, 3)
    fireSummonTrigger(s, "p1", banner)
    placeBurst(s, "p2", "BS38-031") // 通常のライフ減少後バースト

    resolveAction(s, "p1", banner, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["green"], "ultimate")
    assert(s.players.p2.burst === "BS38-031", "F20比較: 通常バーストは相手の禁止下で発動できない")
}
{
    // 2-3. 非成立（自分自身が掛けた「お互いバーストを発動できない」効果は受ける）
    const s = game("dearkain-own-ban", false)
    s.turnPlayer = "p2"
    resolveAction(s, "p2", null, {
        type: "timedEffect",
        duration: "turn",
        side: "both",
        content: [{ type: "playerRule", rule: { type: "noBurstActivation" } }],
    })
    placeBurst(s, "p2", DEARKAIN)
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p2.burst === DEARKAIN, "F20非成立: 自分の効果による発動禁止は受ける")
}
{
    // 2-4. BS40-022-e2（相手の効果で疲労しない）& e3（Lv2・3 アタック時に疲労相手を破壊して回復）
    const s = game("dearkain-e2-e3", false)
    const d = putSpirit(s, "p1", DEARKAIN, 3) // Lv2
    resolveAction(s, "p2", null, { type: "exhaust", count: 1 }, undefined, ["green"], "spirit")
    assert(d.isRested === false, "BS40-022-e2: 相手の効果で疲労しない")

    const restedEnemy = putSpirit(s, "p2", VANILLA, 1)
    restedEnemy.isRested = true
    d.isRested = true // アタックで疲労した状態
    fireTrigger(s, "p1", d, "onAttack", "attacker")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === restedEnemy.instanceId), "BS40-022-e3: 疲労状態の相手を破壊")
    assert(!(d.isRested as boolean), "BS40-022-e3: 破壊することで自身を回復")
}

// ============================================================
// 3. BS40-043 雷神機ドンナー（e1 煌臨 + e2 F28 + e3 超重装甲：赤 + e4/e5 ターン1回復）
// ============================================================
console.log("=== 3. BS40-043 F28: 相手スピリット/アルティメット/ネクサス1つずつを好きな順番でデッキ上 ===")
{
    // 3-1. 成立（対話：各2体から1つずつ選択→orderPickで順番指定→deck[0..2]がその順）
    const s = game("donner-eachkinds-interactive", true)
    s.turnPlayer = "p1"
    s.phase = "attack"
    // 煌臨元（武装＆コスト6以上）として BS40-043 を場に置き、手札からもう1枚の BS40-043 を煌臨
    const base = putSpirit(s, "p1", DONNER, 2)
    s.players.p1.hand.push(DONNER)
    s.players.p1.soulCore = { zone: "reserve" }

    const oppSp1 = putSpirit(s, "p2", VANILLA, 1)
    const oppSp2 = putSpirit(s, "p2", CAT, 1)
    const oppUlt1 = putUltimate(s, "p2", ULTIMATE, 3)
    const oppUlt2 = putUltimate(s, "p2", NO_BURST, 3)
    const oppNex1 = putNexus(s, "p2", FORT, 1)
    const oppNex2 = putNexus(s, "p2", "BS01-097", 1)

    // バトルを作ってフラッシュで煌臨する（防御側p2がフラッシュをパスしてから攻撃側p1が煌臨）
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const handIdx = s.players.p1.hand.indexOf(DONNER)
    handleAction(s, "p1", { type: "kourin", handIndex: handIdx, targetInstanceId: base.instanceId })

    // 1回目：スピリット選択（oppSp2 = CAT を選ぶ）
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.includes(oppSp2.instanceId), "F28: スピリット選択待ち")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppSp2.instanceId })
    // 2回目：アルティメット選択（oppUlt1 = ULTIMATE を選ぶ）
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.includes(oppUlt1.instanceId), "F28: アルティメット選択待ち")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppUlt1.instanceId })
    // 3回目：ネクサス選択（oppNex1 = FORT を選ぶ）
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.includes(oppNex1.instanceId), "F28: ネクサス選択待ち")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppNex1.instanceId })
    // 4回目：orderPick（選んだ順＝上から [oppNex1, oppUlt1, oppSp2] に指定）
    assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "F28: 順番選択（orderPick）待ち")
    handleAction(s, "p1", { type: "resolveChoice", order: [oppNex1.instanceId, oppUlt1.instanceId, oppSp2.instanceId] })
    assert(s.pendingChoice === null, "F28: 順番選択後に待ちが残らない")

    assert(s.players.p2.deck[0] === FORT, "F28: デッキ1番上が選んだネクサス")
    assert(s.players.p2.deck[1] === ULTIMATE, "F28: デッキ2番目が選んだアルティメット")
    assert(s.players.p2.deck[2] === CAT, "F28: デッキ3番目が選んだスピリット")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === oppSp1.instanceId, "F28: 選ばれなかったスピリットは残る")
    assert(s.players.p2.field.ultimates.length === 1 && s.players.p2.field.ultimates[0]!.instanceId === oppUlt2.instanceId, "F28: 選ばれなかったアルティメットは残る")
    assert(s.players.p2.field.nexuses.length === 1 && s.players.p2.field.nexuses[0]!.instanceId === oppNex2.instanceId, "F28: 選ばれなかったネクサスは残る")
}
{
    // 3-2. 部分成立（アルティメットがいない盤面でもスピリットとネクサスだけ戻せる）
    const s = game("donner-eachkinds-partial", false)
    const d = putSpirit(s, "p1", DONNER, 1)
    const oppSp = putSpirit(s, "p2", CAT, 1)
    const oppNex = putNexus(s, "p2", FORT, 1)
    fireTrigger(s, "p1", d, "onKourin")
    assert(s.players.p2.field.spirits.length === 0, "F28部分成立: スピリットを戻した")
    assert(s.players.p2.field.nexuses.length === 0, "F28部分成立: ネクサスを戻した")
    const top2 = s.players.p2.deck.slice(0, 2)
    assert(top2.includes(oppSp.cardId) && top2.includes(oppNex.cardId), "F28部分成立: 2枚がデッキ上に戻った")
}
{
    // 3-3. BS40-043-e3（【超重装甲：赤】）& e4/e5（アタック/ブロック時ターン1回共有回復）
    const s = game("donner-e3-e4-e5", false)
    const d = putSpirit(s, "p1", DONNER, 2) // Lv2
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === d.instanceId), "BS40-043-e3: 【超重装甲：赤】で相手の赤効果を受けない")

    d.isRested = true
    fireTrigger(s, "p1", d, "onAttack", "attacker")
    assert(!(d.isRested as boolean), "BS40-043-e4: アタック時に1回目回復")

    d.isRested = true
    fireTrigger(s, "p1", d, "onBlock", "blocker")
    assert(d.isRested === true, "BS40-043-e5: 同一ターン中のブロック時は共有ターン1で回復しない")

    // 別ターンでブロック時のみ発火すれば回復する
    s.turn += 1
    fireTrigger(s, "p1", d, "onBlock", "blocker")
    assert(!(d.isRested as boolean), "BS40-043-e5: 新ターンならブロック時に回復")
}
{
    // 3-4. F28 + 古の魔王城（BSC05-017）：対象が出そろった時点で付け替え割り込み→付け替え先1体のみがデッキの上へ（ネクサスも外れる・Q962）
    const s = game("donner-f28-maoujo-redirect", true)
    const d = putSpirit(s, "p1", DONNER, 1)
    const oppSp1 = putSpirit(s, "p2", VANILLA, 1)
    const oppSp2 = putSpirit(s, "p2", CAT, 1)
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 3)
    const maoujo = putNexus(s, "p2", MAOUJO, 1)

    fireTrigger(s, "p1", d, "onKourin")
    // まずスピリット2体から1体選択（oppSp1 を選ぶ。アルティメット・ネクサスは各1つなので自動）
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.candidates.includes(oppSp1.instanceId), "F28魔王城: スピリット選択待ち")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppSp1.instanceId })
    // 順番選びより前に、p2（相手）へ古の魔王城の付け替え確認が立つ
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.orderPick === undefined, "F28魔王城: 順番選び前に相手へ付け替え確認")
    assert(s.pendingChoice!.candidates.includes(oppSp2.instanceId), "F28魔王城: 選ばれていないスピリットも付け替え先候補に入る")
    handleAction(s, "p2", { type: "resolveChoice", instanceId: oppSp2.instanceId })
    assert(s.pendingChoice === null, "F28魔王城: 付け替え後に待ちが残らない")
    assert(s.players.p2.deck[0] === CAT, "F28魔王城: 付け替え先（oppSp2）だけがデッキの一番上に戻った")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp1.instanceId), "F28魔王城: 元のスピリット（oppSp1）は場に残る")
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "F28魔王城: アルティメットも外れて場に残る")
    assert(s.players.p2.field.nexuses.some((x) => x.instanceId === maoujo.instanceId), "F28魔王城: ネクサス（古の魔王城）も外れて場に残る")
}
{
    // 3-5. F28 + 初回呼び出し時の ctx.targetInstanceId に無関係な個体が入っていても、それが戻らない
    const s = game("donner-f28-ignore-event-target", false)
    const d = putSpirit(s, "p1", DONNER, 1)
    const unrelated = putSpirit(s, "p1", VANILLA, 1)
    const oppSp = putSpirit(s, "p2", CAT, 1)
    const oppNex = putNexus(s, "p2", FORT, 1)
    resolveAction(
        s,
        "p1",
        d,
        { type: "return", to: "deckTop", eachKinds: ["spirit", "ultimate", "nexus"] },
        unrelated.instanceId,
        ["white"],
        "spirit",
    )
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === unrelated.instanceId), "F28誤読防止: 初回targetInstanceIdの無関係な個体は戻らない")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "F28誤読防止: 相手スピリットは正常に戻る")
    assert(!s.players.p2.field.nexuses.some((x) => x.instanceId === oppNex.instanceId), "F28誤読防止: 相手ネクサスは正常に戻る")
}

// ============================================================
// 4. BS40-062 蒼翼犬ツインヘッドシェパード（e1 アタック時破壊 + e2 F13 手札耐性無効）
// ============================================================
console.log("=== 4. BS40-062 F13: 相手の「手札は効果を受けない」効果すべてを無効 ===")
{
    // 4-1. BS40-062-e1: アタック時破壊（コスト4以下＋自分の異合/剣獣1体につき+1）
    const s = game("shepherd-e1", false)
    const sh = putSpirit(s, "p1", SHEPHERD, 1) // 自身も異合・剣獣なので +1 => コスト5以下まで破壊可
    const ally = putSpirit(s, "p1", GREEDOG, 1) // 異合なのでさらに +1 => コスト6以下まで破壊可
    assert(ally.cardId === GREEDOG, "味方グリードッグ配置")
    const enemyCost6 = putSpirit(s, "p2", "BS01-019", 1) // コスト6以下か確認
    const enemyCost9 = putSpirit(s, "p2", DONNER, 1) // コスト9（対象外）
    fireTrigger(s, "p1", sh, "onAttack", "attacker")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === enemyCost6.instanceId), "BS40-062-e1: 異合/剣獣の数ぶん上限が伸びてコスト6以下を破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === enemyCost9.instanceId), "BS40-062-e1: 上限を超えるコスト9は破壊されない")
}
{
    // 4-2. F13 成立（【封印時】Lv2・3 + 自分の戌の十二神皇グリードッグがバトル中 → 相手の五角形の砦の手札耐性を無効化）
    const s = game("shepherd-f13-active", false)
    s.turnPlayer = "p1"
    s.phase = "attack"
    putSpirit(s, "p1", SHEPHERD, 2) // Lv2
    const dog = putSpirit(s, "p1", GREEDOG, 1)
    s.players.p1.soulCore = { zone: "life" } // 【封印時】

    putNexus(s, "p2", FORT, 1) // 五角形の砦（手札は相手の効果を受けない）
    s.players.p2.hand = [VANILLA, CAT]

    // バトル前：まだグリードッグがバトルしていないので相手手札は効果を受けない
    assert(handImmuneFor(s, "p2", "spirit") === true, "F13非成立（バトル前）: 五角形の砦で相手手札は耐性あり")

    // グリードッグでアタック（バトル開始）
    handleAction(s, "p1", { type: "attack", instanceId: dog.instanceId })
    assert(handImmuneFor(s, "p2", "spirit") === false, "F13成立: グリードッグがバトル中は相手の手札耐性を無効化")

    // 実際に相手の手札を破棄できることも確認
    resolveAction(s, "p1", dog, { type: "moveCards", from: "hand", side: "opponent", count: 1, dest: "trash" }, undefined, ["blue"], "spirit")
    assert(s.players.p2.hand.length === 1, "F13成立: 相手手札を効果で破棄できた")

    // 条件を1つ外す1: 【封印時】でない（ソウルコアがリザーブ）
    s.players.p1.soulCore = { zone: "reserve" }
    assert(handImmuneFor(s, "p2", "spirit") === true, "F13非成立（非封印時）: ソウルコアがライフに無ければ無効化しない")

    // 条件を1つ外す2: Lv1
    s.players.p1.soulCore = { zone: "life" }
    s.players.p1.field.spirits[0]!.cores = 1
    refreshLevelAsOverrides(s)
    assert(handImmuneFor(s, "p2", "spirit") === true, "F13非成立（Lv1）: Lv1では無効化しない")
}

console.log("すべてのチェックに合格しました 🎉（part1865）")
