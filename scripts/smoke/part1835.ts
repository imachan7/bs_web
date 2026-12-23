// smoke パート1835（BSC29P u03：N1 trashReturnOnBattleWon・F3 grantedOptionalSummonCost と10枚の全エントリ）
import { act, assert, placeBurst, refreshLevelAsOverrides, createGame, createInstance, declareBlock, endTurn, getCard, handleAction, runTurnStart, summary } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { burstActivationForbidden } from "../../shared/rules/constraints"
import { effectiveCost } from "../../shared/cost"
import { instColors } from "../../shared/rules"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const DECK = { "BS37-020": 40 }
const RED = "BS01-009" // ヴォルク・バブーン（赤・Lv1 BP4000）
const GREEN = "BS05-024" // 用心棒アントマン（緑・Lv1 BP5000・バニラ）
const WEAK = "BS01-001" // ゴラドン（赤・Lv1 BP1000・バニラ）
const SOKU = "BS03-X09" // 蛮騎士ハーキュリー（緑・コスト7・【神速】）

console.log("=== 前提: カードの機械確認 ===")
{
    const names: Record<string, string> = {
        "BSC29-016": "ビビッとビクトリー!!", "BSC29-021": "卯咲ウサギの試練", "BSC29-023": "ズバッとビシッと大勝利!!",
        "BSC29-010": "", "BSC29-011": "", "BSC29-022": "", "SJ16-02": "", "SJ16-09": "翠の神馬エグゼシード・グリーン", "SJ16-10": "", "P16-21": "",
        [RED]: "ヴォルク・バブーン", [GREEN]: "用心棒アントマン", [WEAK]: "ゴラドン", [SOKU]: "蛮騎士ハーキュリー",
    }
    for (const [id, name] of Object.entries(names)) assert(getCard(id) !== undefined && (name === "" || getCard(id).name === name), `${id} の名前`)
    assert(getCard(RED).colors[0] === "red" && getCard(GREEN).colors[0] === "green" && getCard(SOKU).cost === 7, "色とコスト")
}

function game(): GameState {
    const s = createGame("room", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    runTurnStart(s)
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// p1 のアタッカーが p2 のブロッカーに勝つ（ブロッカーだけ破壊される）バトルを最後まで進める
function battle(s: GameState, atkId: string, blkId: string) {
    const atk = put(s, "p1", atkId)
    const blk = put(s, "p2", blkId)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(act(s, "p2", { type: "pass" }) === null && act(s, "p1", { type: "pass" }) === null, "フラッシュ①を閉じる")
    assert(declareBlock(s, "p2", blk.instanceId) === null, "ブロック")
    assert(act(s, "p2", { type: "pass" }) === null && act(s, "p1", { type: "pass" }) === null, "バトル解決")
    return { atk, blk }
}

console.log("=== 1. N1: 赤のスピリットが勝つと、トラッシュの同名3枚（赤）がすべて戻る。緑は戻らない ===")
{
    const s = game()
    s.players.p1.trashCards = ["BSC29-016", "BSC29-016", "BSC29-016", "BSC29-023"]
    const { blk } = battle(s, RED, WEAK)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blk.instanceId), "ブロッカーが破壊された")
    assert(s.players.p1.hand.filter((c) => c === "BSC29-016").length === 3, `赤のマジック3枚が手札に戻る（実際 ${s.players.p1.hand.join(",")}）`)
    assert(s.players.p1.trashCards.join(",") === "BSC29-023", "緑のマジックはトラッシュに残る")
}

console.log("=== 2. N1: 緑のスピリットが勝つと緑が戻り、赤は戻らない ===")
{
    const s = game()
    s.players.p1.trashCards = ["BSC29-016", "BSC29-023"]
    battle(s, GREEN, WEAK)
    assert(s.players.p1.hand.join(",") === "BSC29-023", `緑のマジックだけ戻る（実際 ${s.players.p1.hand.join(",")}）`)
    assert(s.players.p1.trashCards.join(",") === "BSC29-016", "赤のマジックはトラッシュに残る")
}

console.log("=== 3. N1: 相打ち・ライフで受けたときは戻らない。相手側のトラッシュも戻らない ===")
{
    const s = game()
    s.players.p1.trashCards = ["BSC29-016"]
    s.players.p2.trashCards = ["BSC29-016"]
    battle(s, WEAK, WEAK)
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes("BSC29-016"), "相打ちでは戻らない")
    const t = game()
    t.players.p1.trashCards = ["BSC29-016"]
    const atk = put(t, "p1", RED)
    act(t, "p1", { type: "nextPhase" })
    act(t, "p1", { type: "attack", instanceId: atk.instanceId })
    act(t, "p2", { type: "pass" })
    act(t, "p1", { type: "pass" })
    act(t, "p2", { type: "takeLife" })
    assert(t.players.p1.hand.length === 0 && t.players.p1.trashCards.length === 1, "ライフで受けたときは戻らない")
    const u = game()
    u.players.p2.trashCards = ["BSC29-016"]
    battle(u, RED, WEAK)
    assert(u.players.p2.hand.length === 0, "勝った側でない持ち主のトラッシュは戻らない")
}

console.log("=== 4. BSC29-016-e2・023-e2：相手のターンのフラッシュで破壊・手札戻し ===")
{
    const s = game()
    endTurn(s)
    const a = put(s, "p2", RED)
    put(s, "p2", WEAK)
    put(s, "p2", WEAK)
    s.players.p1.hand = ["BSC29-016", "BSC29-023"]
    assert(act(s, "p2", { type: "nextPhase" }) === null, "相手アタックステップ")
    assert(act(s, "p2", { type: "attack", instanceId: a.instanceId }) === null, "相手アタック")
    const before = s.players.p2.field.spirits.length
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 1, timing: "flash" }) === null, "BSC29-023 を使う")
    assert(s.players.p2.hand.includes(RED) && s.players.p2.field.spirits.length === before - 1, "疲労したアタッカーが手札に戻る")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BSC29-016 を使う")
    assert(s.players.p2.field.spirits.length === 0, "BP4000以下の2体が破壊された")
}

console.log("=== 5. F3: BSC29-021 でフラッシュの神速召喚のコストを4にできる（選ぶ・使わない・名前に神速が無いカードには効かない・メインでは使えない） ===")
{
    const s = game()
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) !== null || s.players.p1.hand.length === 0, "（前置）")
    endTurn(s)
    const a = put(s, "p2", RED)
    s.players.p1.hand = ["BSC29-021", SOKU, RED]
    s.players.p1.reserve = 8
    assert(act(s, "p2", { type: "nextPhase" }) === null, "相手アタックステップ")
    assert(act(s, "p2", { type: "attack", instanceId: a.instanceId }) === null, "相手アタック")
    const has4 = () => handUsageOptions(s, "p1", s.players.p1.hand.indexOf(SOKU)).some((o) => o.kind === "summon" && o.action.type === "summon" && o.action.useOptionalCost === 4)
    assert(!has4(), "使う前はコスト4の選択肢が無い")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BSC29-021 を使う")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    const opts = handUsageOptions(s, "p1", s.players.p1.hand.indexOf(SOKU))
    const normal = opts.find((o) => o.kind === "summon" && o.mode.kind === "soku" && o.action.type === "summon" && o.action.useOptionalCost === undefined)
    const opt4 = opts.find((o) => o.kind === "summon" && o.mode.kind === "soku" && o.action.type === "summon" && o.action.useOptionalCost === 4)
    assert(normal !== undefined && normal.cost === 7 && normal.usable === false, "本来のコスト7の神速召喚も残り、リザーブ不足なら使えない")
    assert(opt4 !== undefined && opt4.cost === 4 && opt4.usable === true, "コスト4の神速召喚は使える")
    assert(handUsageOptions(s, "p1", s.players.p1.hand.indexOf(RED)).every((o) => !(o.kind === "summon" && o.action.type === "summon" && o.action.useOptionalCost === 4)), "効果名に神速を含まないカードには付かない")
    const idx = s.players.p1.hand.indexOf(SOKU)
    assert(handleAction(s, "p1", { type: "summon", handIndex: idx, mode: { kind: "soku" }, useOptionalCost: 4, paySources: [] }) === null, "コスト4で神速召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === SOKU), "召喚された")
    assert(s.players.p1.reserve === 0, `マジック3＋コスト4＋Lv1のコア1＝8個を払う（残り ${s.players.p1.reserve}）`)
}

console.log("=== 5b. F3: 《神速封印》での召喚にもコスト4を選べる（Q26205） ===")
{
    const FUUIN_SOKU = "SD35-X01" // 卯の十二神皇ミストラル・ビット（コスト5・《神速封印》）
    const s = game()
    endTurn(s)
    const a = put(s, "p2", RED)
    s.players.p1.hand = ["BSC29-021", FUUIN_SOKU]
    s.players.p1.reserve = 8
    act(s, "p2", { type: "nextPhase" })
    act(s, "p2", { type: "attack", instanceId: a.instanceId })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BSC29-021 を使う")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    const idx = s.players.p1.hand.indexOf(FUUIN_SOKU)
    const opt = handUsageOptions(s, "p1", idx).find((o) => o.kind === "summon" && o.mode.kind === "flashSummon" && o.action.type === "summon" && o.action.useOptionalCost === 4)
    assert(opt !== undefined && opt.cost === 4 && opt.usable === true, `《神速封印》でコスト4の選択肢が出る（${opt?.label}）`)
    const err = opt === undefined ? "選択肢なし" : handleAction(s, "p1", { ...opt.action, paySources: [] } as never)
    assert(err === null && s.players.p1.field.spirits.some((x) => x.cardId === FUUIN_SOKU), `コスト4で召喚できる（${String(err)}）`)
    assert(s.players.p1.reserve === 0, `マジック3＋コスト4＋コア1＝8個を払う（残り ${s.players.p1.reserve}）`)
}

console.log("=== 6. F3: メインステップでは BSC29-021 を使えない。使わなければコスト4は選べない ===")
{
    const s = game()
    s.players.p1.hand = ["BSC29-021", SOKU]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "メインステップでは使えない")
    assert(handUsageOptions(s, "p1", 1).every((o) => !(o.kind === "summon" && o.action.type === "summon" && o.action.useOptionalCost === 4)), "コスト4は出ない")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 1, useOptionalCost: 4 }) !== null, "指定しても拒否される")
}

function nexus(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}
const coresOf = (s: GameState, pid: PlayerId) => s.players[pid].field.spirits.reduce((n, x) => n + x.cores, 0)
function attackWith(s: GameState, inst: ReturnType<typeof createInstance>) {
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: inst.instanceId }) === null, "アタック")
}

console.log("=== 7. BSC29-010：ゲイル・フェニックス召喚でコア3個（e1）・バトル中は相手がバーストを発動できない（Lv2・e2） ===")
{
    const s = game()
    nexus(s, "p1", "BSC29-010", 0)
    s.players.p1.hand = ["BS35-X03", WEAK]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 1 }) === null, "別のスピリットを召喚")
    const c1 = coresOf(s, "p1")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ゲイル・フェニックスを召喚")
    assert(coresOf(s, "p1") === c1 + 1 + 3, `召喚で置く1個＋3個（${c1} → ${coresOf(s, "p1")}）`)
    const t = game()
    nexus(t, "p1", "BSC29-010", 0)
    t.players.p1.hand = [WEAK]
    handleAction(t, "p1", { type: "summon", handIndex: 0 })
    assert(coresOf(t, "p1") === 1, "ゲイル・フェニックス以外では置かれない")
    const u = game()
    nexus(u, "p1", "BSC29-010", 1)
    put(u, "p1", "BS35-X03")
    const other = put(u, "p1", WEAK)
    assert(!burstActivationForbidden(u, "p2", "ownLifeDamaged"), "アタック前は発動できる")
    attackWith(u, other)
    assert(!burstActivationForbidden(u, "p2", "ownLifeDamaged"), "別のスピリットのバトル中は発動できる")
    const v = game()
    nexus(v, "p1", "BSC29-010", 1)
    const gp2 = put(v, "p1", "BS35-X03")
    attackWith(v, gp2)
    assert(burstActivationForbidden(v, "p2", "ownLifeDamaged"), "ゲイル・フェニックスのバトル中は相手がバーストを発動できない")
}

console.log("=== 8. BSC29-011：緑が勝つとコア1個（Lv2・e2）・ドローのかわりに相手のバーストを手札に戻す（e1） ===")
{
    const s = game()
    nexus(s, "p1", "BSC29-011", 2)
    const before = () => coresOf(s, "p1")
    const b0 = (() => { put(s, "p1", GREEN); return before() })()
    s.players.p1.field.spirits.pop()
    s.players.p1.field.spirits.length = 0
    battle(s, GREEN, WEAK)
    assert(coresOf(s, "p1") === b0 + 1, `緑の勝利でコア1個（${b0} → ${coresOf(s, "p1")}）`)
    const t = game()
    nexus(t, "p1", "BSC29-011", 2)
    battle(t, RED, WEAK)
    assert(coresOf(t, "p1") === 1, "赤の勝利では置かれない")
    const u = game()
    endTurn(u)
    nexus(u, "p1", "BSC29-011", 0)
    placeBurst(u, "p2", "BS01-086")
    const hand0 = u.players.p1.hand.length
    endTurn(u)
    assert(u.players.p2.burst === null || u.players.p2.burst === undefined, `相手のバーストが手札に戻る（${JSON.stringify(u.players.p2.burst)}）`)
    assert(u.players.p2.hand.includes("BS01-086"), "相手の手札に戻った")
    assert(u.players.p1.hand.length === hand0, "通常のドローはしない")
    // 相手のバーストが無ければ発揮できず、ドローだけを失うこともない
    const v = game()
    endTurn(v)
    nexus(v, "p1", "BSC29-011", 0)
    const handV = v.players.p1.hand.length
    endTurn(v)
    assert(v.players.p1.hand.length === handV + 1, `相手のバーストが無ければ、ふつうに1枚引く（${handV} → ${v.players.p1.hand.length}）`)
}

console.log("=== 9. BSC29-022：疲労させ、ビャク・ガロウがいれば疲労状態の相手すべてを手札に戻す ===")
{
    for (const withBiaku of [true, false]) {
        const s = game()
        endTurn(s)
        const a = put(s, "p2", WEAK)
        put(s, "p2", WEAK)
        if (withBiaku) put(s, "p1", "BS07-X26")
        s.players.p1.hand = ["BSC29-022"]
        assert(act(s, "p2", { type: "nextPhase" }) === null, "相手アタックステップ")
        assert(act(s, "p2", { type: "attack", instanceId: a.instanceId }) === null, "相手アタック")
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BSC29-022 を使う")
        assert(s.players.p2.field.spirits.length === (withBiaku ? 0 : 2), `ビャク・ガロウ${withBiaku ? "あり：疲労状態の2体が戻る" : "なし：疲労させるだけ"}（残り ${s.players.p2.field.spirits.length}）`)
    }
}

console.log("=== 10. SJ16-02：召喚時コア2個・封印・バトル終了時に回復・Lv2のバースト封じ ===")
{
    const s = game()
    s.players.p1.hand = ["SJ16-02"]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚")
    assert(coresOf(s, "p1") === 1 + 2, "召喚時にコア2個")
    const t = game()
    const me = put(t, "p1", "SJ16-02", 4)
    moveSoulCore(t.players.p1, { zone: "instance", instanceId: me.instanceId })
    attackWith(t, me)
    assert(t.players.p1.soulCore?.zone === "life", `アタック時にソウルコアをライフに置く（${JSON.stringify(t.players.p1.soulCore)}）`)
    assert(burstActivationForbidden(t, "p2", "ownLifeDamaged"), "Lv2のアタック中は相手がバーストを発動できない")
    act(t, "p2", { type: "pass" })
    act(t, "p1", { type: "pass" })
    act(t, "p2", { type: "takeLife" })
    assert(me.isRested === false, "封印時、バトル終了時に回復する")
    const u = game()
    const me2 = put(u, "p1", "SJ16-02", 4)
    moveSoulCore(u.players.p1, { zone: "reserve" })
    attackWith(u, me2)
    act(u, "p2", { type: "pass" })
    act(u, "p1", { type: "pass" })
    act(u, "p2", { type: "takeLife" })
    assert(me2.isRested === true, "封印していなければ回復しない")
}

console.log("=== 11. SJ16-09：封印時は神皇のアタック中バースト封じ・Lv2で勝つと回復 ===")
{
    const s = game()
    const me = put(s, "p1", "SJ16-09", 3)
    moveSoulCore(s.players.p1, { zone: "life" })
    attackWith(s, me)
    assert(burstActivationForbidden(s, "p2", "ownLifeDamaged"), "封印時はバーストを発動できない")
    const t = game()
    const me2 = put(t, "p1", "SJ16-09", 3)
    moveSoulCore(t.players.p1, { zone: "reserve" })
    attackWith(t, me2)
    assert(!burstActivationForbidden(t, "p2", "ownLifeDamaged"), "封印していなければ発動できる")
    const u = game()
    const w = put(u, "p1", "SJ16-09", 3)
    const blk = put(u, "p2", WEAK)
    attackWith(u, w)
    act(u, "p2", { type: "pass" })
    act(u, "p1", { type: "pass" })
    declareBlock(u, "p2", blk.instanceId)
    act(u, "p2", { type: "pass" })
    act(u, "p1", { type: "pass" })
    assert(w.isRested === false, "BPを比べ相手のスピリットだけを破壊すると回復する")
    const v = game()
    const me3 = put(v, "p1", "SJ16-09", 3)
    moveSoulCore(v.players.p1, { zone: "instance", instanceId: me3.instanceId })
    attackWith(v, me3)
    assert(v.players.p1.soulCore?.zone === "life", "封印：ソウルコアをライフに置く")
}

console.log("=== 12. SJ16-10：赤としても扱う・エグゼシード・グリーンのコスト-1 ===")
{
    const s = game()
    put(s, "p1", GREEN)
    put(s, "p1", GREEN)
    const base = effectiveCost(s, "p1", getCard("SJ16-09"), false)
    s.players.p1.field.spirits.length = 0
    const me = put(s, "p1", "SJ16-10", 1)
    s.players.p1.field.spirits.length = 0
    s.players.p1.field.spirits.push(me)
    put(s, "p1", GREEN)
    assert(instColors(me).includes("red") && instColors(me).includes("green"), "緑と赤の両方として扱う")
    assert(effectiveCost(s, "p1", getCard("SJ16-09"), false) === base - 1, `コスト-1（${base} → ${effectiveCost(s, "p1", getCard("SJ16-09"), false)}）`)
}

console.log("=== 13. P16-21：ソウルドライブで相手のコアを2個ずつトラッシュ・次のリフレッシュで戻せない／Lv4でコア1個まで ===")
{
    const s = game()
    s.players.p1.life = 3
    const ult = createInstance("P16-21", s.turn, 2)
    s.players.p1.field.ultimates.push(ult)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: ult.instanceId })
    const a = put(s, "p2", WEAK, 4)
    const b = put(s, "p2", WEAK, 3)
    const trash0 = s.players.p2.trashCores
    attackWith(s, ult)
    assert(s.players.p1.soulCore?.zone !== "instance", `ソウルコアが除外された（${JSON.stringify(s.players.p1.soulCore)}）`)
    assert(a.cores === 2 && b.cores === 1 && s.players.p2.trashCores === trash0 + 4, `相手のスピリットのコアが2個ずつトラッシュへ（${a.cores}・${b.cores}・トラッシュ ${trash0} → ${s.players.p2.trashCores}）`)
    assert(s.timedEffects.some((r) => r.content.some((c) => c.type === "trashCoreReturnCap")), "次のリフレッシュで戻せなくなる記録が立つ")
    const t = game()
    const ult2 = createInstance("P16-21", t.turn, 3)
    t.players.p1.field.ultimates.push(ult2)
    const c = put(t, "p2", WEAK, 4)
    attackWith(t, ult2)
    assert(c.cores === 1, `Lv4：コアが1個になるまでトラッシュに置く（実際 ${c.cores}）`)
}

summary()
console.log("すべてのチェックに合格しました 🎉（part1835）")
