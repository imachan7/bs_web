// smoke パート1898（BS41 u13：BS41-072 星の砂漠・BS41-073 恐龍同盟本拠地・BS41-X01 恐龍覇者ダイノブライザー）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { KEYWORD_REGISTRY } from "../../shared/keywords"
import { hasKeyword } from "../../shared/rules"

const N072 = "BS41-072" // 星の砂漠（赤ネクサス・コスト3・Lv2コア2）
const N073 = "BS41-073" // 恐龍同盟本拠地（赤ネクサス・コスト4・Lv2コア1）
const X01 = "BS41-X01" // 恐龍覇者ダイノブライザー（赤スピリット・コスト8・地竜・Lv1 BP8000 / Lv2コア3 BP16000）

const CHIRYU_1 = "BS01-002" // ロクケラトプス（赤・コスト1・地竜）
const RED_5 = "BS01-018" // リザードマン（赤・コスト5・龍人・非地竜・非星竜）
const SEIRYU_6 = "BS10-008" // 火星神龍アレス・ドラグーン（赤・コスト6・星竜）
const ON_DESTROY_HAND = "BS01-032" // Lv2(コア3) BP5000 破壊時に手札に戻る
const REVIVE_SELF = "BS02-052" // Lv3(コア3) BP3000 相手アタックステップ・相手効果破壊でフィールドに残る
const OTHER_DESTROY_NEXUS = "BS01-113" // Lv2(コア2) 相手アタックステップ・自スピリット破壊時ボイド+1
const BP8000_SP = "BS40-RV012" // 英雄巨人タイタス（青・コスト8・Lv1 BP8000）
const BRAVE_4000 = "BS10-063" // 飛槍獣バリ・スター（赤・コスト5・合体BP+4000）

console.log("=== 前提: カードとキーワードの機械確認 ===")
{
    assert(getCard(N072).name === "星の砂漠" && getCard(N072).type === "nexus", "BS41-072")
    assert(getCard(N073).name === "恐龍同盟本拠地" && getCard(N073).type === "nexus", "BS41-073")
    assert(getCard(X01).name === "恐龍覇者ダイノブライザー" && getCard(X01).type === "spirit", "BS41-X01")
    assert(KEYWORD_REGISTRY.renpa.label === "連覇" && hasKeyword(X01, "renpa"), "【連覇】キーワード")
    assert(getCard(CHIRYU_1).family.includes("地竜"), "BS01-002 は地竜")
    assert(getCard(SEIRYU_6).family.includes("星竜"), "BS10-008 は星竜")
    assert(!getCard(RED_5).family.includes("地竜") && !getCard(RED_5).family.includes("星竜"), "BS01-018 は非地竜・非星竜")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => CHIRYU_1)
    s.players.p2.deck = Array.from({ length: 30 }, () => CHIRYU_1)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, kourinOrigins?: string[]): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (kourinOrigins && kourinOrigins.length > 0) inst.kourinOrigins = [...kourinOrigins]
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const br = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(br)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: br.instanceId }]
    refreshLevelAsOverrides(s)
    return br
}

console.log("=== 1. BS41-072-e1: 自分の効果で破壊した相手スピリットの破壊時・フィールドに残るを抑止する ===")
{
    // 1a. 相手の『破壊時』（手札に戻る）を抑止する
    const s1 = game("072-e1-ondestroy")
    putNexus(s1, "p1", N072, 0) // Lv1
    const opp = putSpirit(s1, "p2", ON_DESTROY_HAND, 3) // Lv2
    resolveAction(s1, "p1", null, { type: "destroy", count: 1 }, opp.instanceId, ["red"], "magic")
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "相手スピリットは破壊された")
    assert(!s1.players.p2.hand.includes(ON_DESTROY_HAND) && s1.players.p2.trashCards.includes(ON_DESTROY_HAND), "破壊時（手札に戻る）は発揮されずトラッシュへ")

    // 1b. 相手の「フィールドに残る」（reviveOnDestroy）を抑止する
    const s2 = game("072-e1-revive")
    putNexus(s2, "p1", N072, 0) // Lv1
    const oppRev = putSpirit(s2, "p2", REVIVE_SELF, 3) // Lv3（相手アタックステップ・相手効果破壊で残る）
    handleAction(s2, "p1", { type: "nextPhase" }) // p1アタックステップ（p2視点では相手アタックステップ）
    resolveAction(s2, "p1", null, { type: "destroy", count: 1 }, oppRev.instanceId, ["red"], "magic")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppRev.instanceId), "「フィールドに残る」も抑止されて破壊される")
    assert(s2.players.p2.trashCards.includes(REVIVE_SELF), "トラッシュに置かれる")

    // 1c. バトルのBP比べ破壊では抑止されない
    const s3 = game("072-e1-battle")
    putNexus(s3, "p1", N072, 0)
    const atk = putSpirit(s3, "p1", X01, 1) // BP8000
    const blk = putSpirit(s3, "p2", ON_DESTROY_HAND, 3) // Lv2 BP5000
    handleAction(s3, "p1", { type: "nextPhase" })
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "フラッシュパス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "フラッシュパス")
    assert(handleAction(s3, "p2", { type: "block", instanceId: blk.instanceId }) === null, "ブロック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "ブロック後パス(p2)")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "ブロック後パス(p1)")
    assert(s3.players.p2.hand.includes(ON_DESTROY_HAND), "BP比べ破壊では破壊時が抑止されず手札に戻る")

    // 1d. 他のカードの「破壊されたとき」効果は抑止されない
    const s4 = game("072-e1-other-card")
    putNexus(s4, "p1", N072, 0)
    putNexus(s4, "p2", OTHER_DESTROY_NEXUS, 2) // Lv2: 相手アタックステップに自スピリット破壊でボイド+1
    const oppSp = putSpirit(s4, "p2", CHIRYU_1, 1)
    handleAction(s4, "p1", { type: "nextPhase" }) // p1アタックステップ
    const resBefore = s4.players.p2.reserve
    resolveAction(s4, "p1", null, { type: "destroy", count: 1 }, oppSp.instanceId, ["red"], "magic")
    // oppSp のコア1個がトラッシュへ、BS01-113 でボイドからリザーブへ+1
    assert(s4.players.p2.reserve === resBefore + 1, `他のカードの「破壊されたとき」は抑止されない（前:${resBefore} 後:${s4.players.p2.reserve}）`)

    // 1e. 自分の効果で自分のスピリットを破壊したときは抑止されない
    const s5 = game("072-e1-own-destroy")
    putNexus(s5, "p1", N072, 0)
    const mySp = putSpirit(s5, "p1", ON_DESTROY_HAND, 3)
    resolveAction(s5, "p1", null, { type: "destroy", side: "own", count: 1 }, mySp.instanceId, ["red"], "magic")
    assert(s5.players.p1.hand.includes(ON_DESTROY_HAND), "自分のスピリット破壊では破壊時が発揮される")
}

console.log("=== 2. BS41-072-e2: Lv2『自分のアタックステップ』星竜アタックで1枚ドロー（Lv1・非星竜は不可） ===")
{
    const s = game("072-e2-draw")
    const nex = putNexus(s, "p1", N072, 2) // Lv2
    const seiryu = putSpirit(s, "p1", SEIRYU_6, 1)
    const nonSeiryu = putSpirit(s, "p1", RED_5, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    const h0 = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: seiryu.instanceId }) === null, "星竜アタック")
    assert(s.players.p1.hand.length === h0 + 1, "Lv2＋星竜アタックで1枚ドロー")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")

    const h1 = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: nonSeiryu.instanceId }) === null, "非星竜アタック")
    assert(s.players.p1.hand.length === h1, "非星竜のアタックではドローしない")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")

    // Lv1 に落とすと星竜でもドローしない
    nex.cores = 0
    refreshLevelAsOverrides(s)
    const seiryu2 = putSpirit(s, "p1", SEIRYU_6, 1)
    const h2 = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: seiryu2.instanceId }) === null, "Lv1で星竜アタック")
    assert(s.players.p1.hand.length === h2, "Lv1では星竜アタックでもドローしない")
}

console.log("=== 3. BS41-073-e1: 疲労状態の自分の地竜は相手スピリット/ブレイヴ効果を受けない（マジック・回復・非地竜は受ける） ===")
{
    const s = game("073-e1-immune")
    putNexus(s, "p1", N073, 0) // Lv1
    const restedChiryu = putSpirit(s, "p1", CHIRYU_1, 1)
    restedChiryu.isRested = true
    const freshChiryu = putSpirit(s, "p1", CHIRYU_1, 1)
    const restedOther = putSpirit(s, "p1", RED_5, 1)
    restedOther.isRested = true

    // 相手スピリット効果 → 疲労地竜は受けない
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { family: "地竜", rested: true } }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === restedChiryu.instanceId), "疲労地竜は相手スピリット効果を受けない")

    // 相手ブレイヴ効果 → 疲労地竜は受けない
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { family: "地竜", rested: true } }, undefined, ["red"], "brave")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === restedChiryu.instanceId), "疲労地竜は相手ブレイヴ効果を受けない")

    // 相手マジック効果 → 疲労地竜は受ける
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { family: "地竜", rested: true } }, undefined, ["red"], "magic")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === restedChiryu.instanceId), "疲労地竜は相手マジック効果を受ける")

    // 回復状態の地竜 → 相手スピリット効果を受ける
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { family: "地竜" } }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === freshChiryu.instanceId), "回復状態の地竜は相手スピリット効果を受ける")

    // 疲労状態の非地竜 → 相手スピリット効果を受ける
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { rested: true } }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === restedOther.instanceId), "疲労状態の非地竜は相手スピリット効果を受ける")
}

console.log("=== 4. BS41-073-e2: Lv2『相手によるこのネクサスの破壊時』2枚ドローで疲労状態で残る（対話・断る・条件不足） ===")
{
    // 4a. 対話あり・残すを選ぶ → 2枚ドローして疲労状態で残る
    const s1 = game("073-e2-accept", true)
    const nex = putNexus(s1, "p1", N073, 1) // Lv2
    const h0 = s1.players.p1.hand.length
    resolveAction(s1, "p2", null, { type: "destroy", nexus: "only", count: 1 }, undefined, ["red"], "magic")
    assert(s1.pendingChoice?.reviveNexusConfirm?.instanceId === nex.instanceId, "対話ありで確認プロンプトが出る")
    assert(handleAction(s1, "p1", { type: "resolveChoice", option: "2枚ドローして残す" }) === null, "2枚ドローして残すを選ぶ")
    assert(s1.pendingChoice === null, "選択待ちが解消")
    assert(s1.players.p1.hand.length === h0 + 2, `2枚ドローした（手札:${s1.players.p1.hand.length}）`)
    assert(s1.players.p1.field.nexuses.some((x) => x.instanceId === nex.instanceId && x.isRested), "疲労状態でフィールドに残る")

    // 4b. 対話あり・断る → ドローせずトラッシュへ
    const s2 = game("073-e2-decline", true)
    const nex2 = putNexus(s2, "p1", N073, 1)
    resolveAction(s2, "p2", null, { type: "destroy", nexus: "only", count: 1 }, undefined, ["red"], "magic")
    assert(s2.pendingChoice?.reviveNexusConfirm?.instanceId === nex2.instanceId, "確認プロンプトが出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "断るを選ぶ")
    assert(s2.players.p1.hand.length === 0, "断ったのでドローしない")
    assert(!s2.players.p1.field.nexuses.some((x) => x.instanceId === nex2.instanceId) && s2.players.p1.trashCards.includes(N073), "トラッシュへ置かれる")

    // 4c. Lv1 では提示されない
    const s3 = game("073-e2-lv1", true)
    putNexus(s3, "p1", N073, 0) // Lv1
    resolveAction(s3, "p2", null, { type: "destroy", nexus: "only", count: 1 }, undefined, ["red"], "magic")
    assert(s3.pendingChoice === null && s3.players.p1.trashCards.includes(N073), "Lv1では提示されず破壊される")

    // 4d. 自分の効果破壊では提示されない
    const s4 = game("073-e2-own", true)
    putNexus(s4, "p1", N073, 1) // Lv2
    resolveAction(s4, "p1", null, { type: "destroy", nexus: "only", side: "own", count: 1 }, undefined, ["red"], "magic")
    assert(s4.pendingChoice === null && s4.players.p1.trashCards.includes(N073), "自分の効果破壊では提示されず破壊される")

    // 4e. デッキ1枚では提示されない
    const s5 = game("073-e2-deck1", true)
    putNexus(s5, "p1", N073, 1)
    s5.players.p1.deck = [CHIRYU_1]
    resolveAction(s5, "p2", null, { type: "destroy", nexus: "only", count: 1 }, undefined, ["red"], "magic")
    assert(s5.pendingChoice === null && s5.players.p1.trashCards.includes(N073), "デッキ1枚では提示されず破壊される")

    // 4f. ドロー不可効果の下では提示されない
    const s6 = game("073-e2-nodraw", true)
    putNexus(s6, "p1", N073, 1)
    resolveAction(s6, "p2", null, { type: "timedEffect", duration: "turn", side: "opponent", content: [{ type: "playerRule", rule: { type: "noDraw" } }] })
    resolveAction(s6, "p2", null, { type: "destroy", nexus: "only", count: 1 }, undefined, ["red"], "magic")
    assert(s6.pendingChoice === null && s6.players.p1.trashCards.includes(N073), "ドロー不可の下では提示されず破壊される")
}

console.log("=== 5. BS41-X01-e1/e2: 《煌臨：赤＆コスト5以上》と煌臨時（ブレイヴBP+無視・非ブレイヴBP+維持・破壊時抑止） ===")
{
    const s = game("x01-kourin-and-e2")
    const lowHost = putSpirit(s, "p1", CHIRYU_1, 1) // 赤コスト1（対象外）
    const okHost = putSpirit(s, "p1", RED_5, 2) // 赤コスト5（対象）
    const atk = putSpirit(s, "p1", CHIRYU_1, 1)

    // 相手側：1) BP8000+ブレイヴ+4000=12000（破壊される）、2) BP8000+非ブレイヴ+3000=11000（残る）、3) 破壊時持ちBP5000（破壊され破壊時抑止）
    const brHost = putSpirit(s, "p2", BP8000_SP, 1) // Lv1 BP8000
    combineBrave(s, "p2", brHost, BRAVE_4000) // +4000 → 実効BP12000
    assert(effectiveBp(s, "p2", brHost) === 12000, "ブレイヴ合体で実効BP12000")

    const buffHost = putSpirit(s, "p2", BP8000_SP, 1) // Lv1 BP8000
    resolveAction(s, "p2", null, { type: "timedEffect", duration: "turn", side: "own", count: 1, content: [{ type: "bp", amount: 3000 }] }, buffHost.instanceId)
    assert(effectiveBp(s, "p2", buffHost) === 11000, "非ブレイヴBP+で実効BP11000")

    const onDesHost = putSpirit(s, "p2", ON_DESTROY_HAND, 3) // Lv2 BP5000

    s.players.p1.hand = [X01]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: okHost.instanceId }) !== null, "メインステップでは煌臨不可")

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" }) // p1フラッシュ

    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lowHost.instanceId }) !== null, "コスト1には煌臨不可")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: okHost.instanceId })
    assert(err === null, `BS41-X01煌臨: ${err}`)
    assert(okHost.cardId === X01 && okHost.kourinOrigins?.join(",") === RED_5, "赤コスト5に煌臨した")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === brHost.instanceId), "BP8000+ブレイヴ+4000はブレイヴBP+無視で破壊される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === buffHost.instanceId), "BP8000+非ブレイヴ+3000(11000)は破壊されない")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === onDesHost.instanceId), "破壊時持ちBP5000は破壊される")
    assert(!s.players.p2.hand.includes(ON_DESTROY_HAND) && s.players.p2.trashCards.includes(ON_DESTROY_HAND), "破壊時効果は発揮されずトラッシュへ")
}

console.log("=== 6. BS41-X01-e3: 【連覇】追加ターン（破壊後も有効Q6625・同ターン2体目でも1回Q6626・追加ターン中は再追加Q6627・煌臨元2枚不可） ===")
{
    const s = game("x01-renpa")
    const x1 = putSpirit(s, "p1", X01, 3, [CHIRYU_1, CHIRYU_1, CHIRYU_1]) // Lv2・赤煌臨元3枚
    const x2 = putSpirit(s, "p1", X01, 3, [CHIRYU_1, CHIRYU_1, CHIRYU_1]) // Lv2・赤煌臨元3枚（同ターン2体目）
    const xShort = putSpirit(s, "p1", X01, 3, [CHIRYU_1, CHIRYU_1]) // 赤煌臨元2枚のみ

    handleAction(s, "p1", { type: "nextPhase" })

    // 煌臨元2枚では発動不可
    assert(handleAction(s, "p1", { type: "attack", instanceId: xShort.instanceId }) === null, "xShortアタック")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: xShort.instanceId, effectId: "BS41-X01-e3" }) !== null, "赤の煌臨元2枚では【連覇】不可")
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")

    // 1体目の【連覇】→ 解決後に破壊されても追加ターンが行われる（Q6625）
    assert(handleAction(s, "p1", { type: "attack", instanceId: x1.instanceId }) === null, "x1アタック")
    handleAction(s, "p2", { type: "pass" })
    const err1 = handleAction(s, "p1", { type: "activateAbility", instanceId: x1.instanceId, effectId: "BS41-X01-e3" })
    assert(err1 === null, `1体目【連覇】: ${err1}`)
    assert((x1.kourinOrigins?.length ?? 0) === 0, "煌臨元3枚が破棄された")
    assert((s.extraTurns ?? []).filter((t) => t.pid === "p1").length === 1, "追加ターンが1回積まれた")
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")
    destroySpirit(s, "p1", x1.instanceId, "destroy")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === x1.instanceId), "1体目が解決後に破壊された")

    // 同じターン中に2体目が【連覇】しても、追加ターンは1回のまま（Q6626）
    assert(handleAction(s, "p1", { type: "attack", instanceId: x2.instanceId }) === null, "x2アタック")
    handleAction(s, "p2", { type: "pass" })
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: x2.instanceId, effectId: "BS41-X01-e3" })
    assert(err2 === null, `2体目【連覇】: ${err2}`)
    assert((x2.kourinOrigins?.length ?? 0) === 0, "2体目の煌臨元3枚もコストとして破棄される")
    assert((s.extraTurns ?? []).filter((t) => t.pid === "p1").length === 1, `同ターン2回目では追加ターンが増えない（実際:${(s.extraTurns ?? []).filter((t) => t.pid === "p1").length}）`)
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")

    // ターン終了 → 1回目の追加ターン（p1のターン）が始まる
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "ターン終了1")
    assert(s.turnPlayer === "p1", "破壊後も追加ターンが行われる（Q6625）")
    assert((s.extraTurns ?? []).filter((t) => t.pid === "p1").length === 0, "同ターン2回目では増えなかったので残り0（Q6626）")

    // 追加ターンの中で再び【連覇】を発揮すると、さらにもう1回追加ターンが行われる（Q6627）
    x2.kourinOrigins = [CHIRYU_1, CHIRYU_1, CHIRYU_1]
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: x2.instanceId }) === null, "追加ターン中にx2アタック")
    handleAction(s, "p2", { type: "pass" })
    const err3 = handleAction(s, "p1", { type: "activateAbility", instanceId: x2.instanceId, effectId: "BS41-X01-e3" })
    assert(err3 === null, `追加ターン中の【連覇】: ${err3}`)
    assert((s.extraTurns ?? []).filter((t) => t.pid === "p1").length === 1, "追加ターン中の【連覇】でさらにもう1回追加ターンが積まれる（Q6627）")
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")

    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "追加ターン終了")
    assert(s.turnPlayer === "p1", "Q6627: 2回目の追加ターンが始まる")
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "2回目の追加ターン終了")
    assert(s.turnPlayer === "p2", "そのあとは相手のターンへ")
}

console.log("すべてのチェックに合格しました 🎉（part1898）")
