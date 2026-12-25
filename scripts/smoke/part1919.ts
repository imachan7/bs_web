// smoke パート1919（煌臨編 段3 u11：ライフの代価・合体の禁止・異魔神破壊・selfCostAs・手元破棄 7枚）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { LIFE_TOLL_OPT_PAY, LIFE_TOLL_OPT_SKIP } from "../../server/src/logic/lifeToll"
import { isCombineBanned } from "../../shared/rules/combineBan"
import { zoneCardCostAs } from "../../shared/cost"
import { instBaseCost, instColors } from "../../shared/rules/level"
import { lifeTollRequirementsForSummonEffect, lifeTollSummonDenial } from "../../shared/rules/lifeToll"
import { summonDenial } from "../../shared/rules/summonGate"
import { countSymbols } from "../../shared/rules/symbols"

const C003 = "BS42-003" // 煌星竜コンドライトドラゴン（赤・コスト3・星竜）
const C004 = "BS42-004" // 煌星竜レッドスプライト（赤・コスト3・星竜・アクセル4(3)）
const C009 = "BS42-009" // 煌星第十使徒デズデモーナ（赤・コスト5・星竜・煌臨赤＆コスト3以上）
const C035 = "BS42-035" // 百刀衆 用心棒のサビガサ（緑・コスト6・殻人）
const C080 = "BS42-080" // 夜空漂う尖塔（紫・ネクサス・コスト3）
const SAIZO = "SD40-001" // 焔三忍 邪心のサイゾー（赤・コスト2・忍風/邪神/武竜）
const NOVA = "SD41-RVX01" // 滅神星龍ダークヴルム・ノヴァ（紫・コスト7・星竜/夜族/呪鬼）

const CYCLONE = "BS03-120" // フレイムサイクロン（フラッシュ：BP5000以下のスピリット1体を破壊）
const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const VIPER = "BS01-038" // スケル・バイパー（紫・召喚時1ドロー）
const MUMA = "BS01-029" // リブ・リーパー（紫・コスト2・無魔）
const KAKUJIN = "BS01-070" // 月甲モノケイロス（緑・コスト5・殻人）
const IMAJIN1 = "BS35-067" // 武龍魔神（赤・コスト5・異魔神ブレイヴ）
const IMAJIN2 = "BS35-068" // 式鬼魔神（紫・コスト4・異魔神ブレイヴ）
const NORMAL_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・コスト3・通常ブレイヴ・合体条件バニラ）
const SHINKOU = "BS35-X03" // 酉の十二神皇ゲイル・フェニックス（緑・コスト7・神皇）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤マジック・BP4000以下1体破壊）
const POISON = "BS01-129" // ポイズンシュート（紫マジック・コア1個リザーブ）
const BURST_LIFE = "BS14-092" // 烈光閃刃（赤バースト・自分のライフ減少後）

function fresh(turn: PlayerId = "p1", phase: GameState["phase"] = "main", interactive = false): GameState {
    const s = createGame("part1919", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.turnPlayer = turn
    s.phase = phase
    s.turn = 3
    s.interactiveTargets = interactive
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.field.combinedBraves = []
    s.players.p2.field.combinedBraves = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.tegamoto = []
    s.players.p2.tegamoto = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 20 }, () => VAN)
    s.players.p2.deck = Array.from({ length: 20 }, () => VAN)
    return s
}

function putSp(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombined(s: GameState, pid: PlayerId, hostCardId: string, braveCardId: string, cores = 1) {
    const host = createInstance(hostCardId, s.turn, cores)
    const brave = createInstance(braveCardId, s.turn, 0)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    s.players[pid].field.spirits.push(host)
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
    return { host, brave }
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2]): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `action failed (${action.type}): ${err}`)
}

console.log("=== 前提: カード確認 ===")
{
    assert(getCard(C003).name === "煌星竜コンドライトドラゴン" && getCard(C003).cost === 3, "003")
    assert(getCard(C004).name === "煌星竜レッドスプライト" && getCard(C004).cost === 3, "004")
    assert(getCard(C009).name === "煌星第十使徒デズデモーナ" && getCard(C009).cost === 5, "009")
    assert(getCard(C035).name === "百刀衆 用心棒のサビガサ" && getCard(C035).cost === 6, "035")
    assert(getCard(C080).name === "夜空漂う尖塔" && getCard(C080).type === "nexus", "080")
    assert(getCard(SAIZO).name === "焔三忍 邪心のサイゾー" && getCard(SAIZO).cost === 2, "SD40-001")
    assert(getCard(NOVA).name === "滅神星龍ダークヴルム・ノヴァ" && getCard(NOVA).cost === 7, "SD41-RVX01")
    assert(getCard(IMAJIN1).family.includes("異魔神") && getCard(IMAJIN2).family.includes("異魔神"), "異魔神ブレイヴ")
    assert(getCard(SHINKOU).family.includes("神皇"), "神皇")
    assert(getCard(MUMA).family.includes("無魔") && getCard(KAKUJIN).family.includes("殻人"), "無魔・殻人")
}

console.log("=== 1. BS42-003：ソウルコア耐性・召喚時/配置時 lifeToll 1（noBurst: true） ===")
{
    // 1a. ソウルコアが置かれている間は相手の効果で破壊されずコアも取り除かれない
    const s = fresh("p1", "attack")
    const cond = putSp(s, "p2", C003, 2)
    s.players.p2.soulCore = { zone: "instance", instanceId: cond.instanceId }
    cond.soulCoreOn = true
    refreshLevelAsOverrides(s)
    const atk = putSp(s, "p1", VAN, 1)
    s.players.p1.hand.push(FLAME_DANCE, POISON)
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === cond.instanceId), "003-e1a: ソウルコアありなら相手の効果で破壊されない")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(cond.cores === 2, "003-e1b: ソウルコアありなら相手の効果でコアを取り除かれない")

    // ソウルコアを外すと破壊される
    s.players.p2.soulCore = { zone: "reserve" }
    delete cond.soulCoreOn
    refreshLevelAsOverrides(s)
    s.players.p1.hand.push(FLAME_DANCE)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === cond.instanceId), "003-e1a: ソウルコア無しなら破壊される")
}
{
    // 1b. 召喚時効果 lifeToll 1：ライフ1個ボイドで発揮、noBurst: true で自分のライフ減少後バーストは発動しない
    const s = fresh("p1", "main", false)
    putSp(s, "p2", C003, 1)
    placeBurst(s, "p1", BURST_LIFE)
    const deckBefore = s.players.p1.deck.length
    s.players.p1.hand.push(VIPER)
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.life === 4, "003-e2: 召喚時効果の代価でライフ1個がボイドへ")
    assert(s.players.p1.deck.length === deckBefore - 1, "003-e2: ライフを払ったので召喚時1ドローが発揮")
    assert(s.players.p1.burst === BURST_LIFE, "003-e2: noBurst: true のため自分のライフ減少後バーストは発動しない")
}
{
    // 1c. 対話ありで「置かない」を選ぶとライフが減らず召喚時効果は発揮されない／「ボイドに置く」で発揮
    const s = fresh("p1", "main", true)
    putSp(s, "p2", C003, 1)
    const deckBefore = s.players.p1.deck.length
    s.players.p1.hand.push(VIPER, VIPER)
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "003-e2: 対話ありでライフ代価の確認が出る")
    act(s, "p1", { type: "resolveChoice", option: LIFE_TOLL_OPT_SKIP })
    assert(s.players.p1.life === 5, "003-e2: 置かないを選ぶとライフは減らない")
    assert(s.players.p1.deck.length === deckBefore, "003-e2: 置かないを選ぶと召喚時効果は発揮されない")

    act(s, "p1", { type: "summon", handIndex: 0 })
    act(s, "p1", { type: "resolveChoice", option: LIFE_TOLL_OPT_PAY })
    assert(s.players.p1.life === 4 && s.players.p1.deck.length === deckBefore - 1, "003-e2: ボイドに置くを選ぶとライフ1減って1ドロー")
}
{
    // 1d. ライフがソウルコア1個だけ（通常コア0）では払えず召喚時効果は不発／通常ライフ1で払うと0になり敗北
    const s = fresh("p1", "main", false)
    putSp(s, "p2", C003, 1)
    s.players.p1.life = 1
    s.players.p1.soulCore = { zone: "life" }
    const deckBefore = s.players.p1.deck.length
    s.players.p1.hand.push(VIPER)
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.life === 1 && s.players.p1.deck.length === deckBefore, "003-e2: ソウルコアのみのライフでは払えず召喚時不発")

    const sLose = fresh("p1", "main", false)
    putSp(sLose, "p2", C003, 1)
    sLose.players.p1.life = 1
    sLose.players.p1.hand.push(VIPER)
    act(sLose, "p1", { type: "summon", handIndex: 0 })
    assert(sLose.players.p1.life === 0 && sLose.winner === "p2", "003-e2: 通常ライフ1を払うとライフ0で敗北")
}
{
    // 1e. ネクサス配置時（BS42-080）にも lifeToll 1 が掛かる
    const s = fresh("p1", "main", false)
    putSp(s, "p2", C003, 1)
    putSp(s, "p2", IMAJIN1, 1)
    s.players.p1.hand.push(C080)
    act(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(s.players.p1.life === 4, "003-e2: ネクサス配置時効果にもライフ1個ボイドが掛かる")
    assert(s.players.p2.trashCards.includes(IMAJIN1), "003-e2: 払ったので配置時効果で異魔神ブレイヴを破壊")
}

console.log("=== 2. BS42-009：煌臨・【煌臨中】耐性・lifeToll 4（noBurst: false）・合算 ===")
{
    // 2a. 煌臨（赤＆コスト3以上）と【煌臨中】耐性
    const s = fresh("p1", "attack")
    const base = putSp(s, "p1", C003, 2) // 赤・コスト3
    s.players.p1.hand.push(C009)
    act(s, "p1", { type: "attack", instanceId: base.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    const kourinInst = s.players.p1.field.spirits.find((sp) => sp.cardId === C009)
    assert(kourinInst !== undefined && (kourinInst.kourinOrigins?.length ?? 0) === 1, "009-e1: 赤コスト3以上に煌臨できる")

    // 【煌臨中】なので相手の効果でコアを取り除かれない
    s.players.p2.hand.push(POISON)
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(kourinInst!.cores === 2, "009-e3b: 【煌臨中】は相手の効果でコアを取り除かれない")

    // 【煌臨中】なら相手の効果で破壊されない。煌臨していなければ破壊される
    for (const stacked of [true, false]) {
        const sd = fresh("p2", "main")
        const target = putSp(sd, "p1", C009, 1) // Lv1 BP5000
        if (stacked) target.kourinOrigins = [C003]
        refreshLevelAsOverrides(sd)
        sd.players.p2.hand.push(CYCLONE)
        act(sd, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        for (let i = 0; i < 4 && sd.pendingChoice; i++) {
            const c = sd.pendingChoice
            act(sd, c.pid, c.kind === "option" ? { type: "resolveChoice", option: c.options![0]! } : { type: "resolveChoice", instanceId: c.candidates[0]! })
        }
        const alive = sd.players.p1.field.spirits.some((sp) => sp.instanceId === target.instanceId)
        assert(alive === stacked, `009-e3a: 【煌臨中】${stacked ? "は相手の効果で破壊されない" : "でなければ破壊される"}`)
    }

    // 2b. lifeToll 4（noBurst: false）：ライフ4個ボイドで自分のライフ減少後バーストが発動可能
    const s2 = fresh("p1", "main", false)
    putSp(s2, "p2", C009, 1)
    placeBurst(s2, "p1", BURST_LIFE)
    putSp(s2, "p2", VAN, 1) // 烈光閃刃のBP3000以下破壊対象
    s2.players.p1.hand.push(VIPER)
    act(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.life === 1, "009-e2: 召喚時効果の代価でライフ4個がボイドへ")
    assert(s2.players.p1.burst === null, "009-e2: noBurst: false のため自分のライフ減少後バーストが発動する")

    // 2c. BS42-003(1) + BS42-009(4) の合算＝5個
    const s3 = fresh("p1", "main", false)
    putSp(s3, "p2", C003, 1)
    putSp(s3, "p2", C009, 1)
    const reqs = lifeTollRequirementsForSummonEffect(s3, "p1", createInstance(VIPER, s3.turn, 1), false)
    assert(reqs.reduce((sum, r) => sum + r.count, 0) === 5, "003(1)+009(4) のライフ代価が合算5個になる")
}

console.log("=== 3. SD40-001：緑扱い・神皇/十冠/異魔神召喚 lifeToll 1・Lv2-3 制約 ===")
{
    // 3a. Lv1 で緑シンボルとしても数えられる・Lv2 でシンボル0＆アタック不可＆相手効果を受けない
    const s = fresh("p1", "main")
    const saizo = putSp(s, "p1", SAIZO, 1)
    assert(countSymbols(s.players.p1, ["green"]) === 1, "SD40-001-e1: Lv1 は緑シンボルとしても数えられる")
    saizo.cores = 2
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["red", "green"]) === 0, "SD40-001-e3d: Lv2 はシンボルを失う")
    s.phase = "attack"
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: saizo.instanceId })
    assert(atkErr !== null, "SD40-001-e3b: Lv2 はアタックできない")
}
{
    // 3b. 神皇の通常召喚でライフ1個ボイド（noBurst: true）・バニラは対象外
    const s = fresh("p1", "main", false)
    putSp(s, "p2", SAIZO, 1)
    placeBurst(s, "p1", BURST_LIFE)
    s.players.p1.hand.push(SHINKOU, VAN)
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.life === 4, "SD40-001-e2: 神皇召喚でライフ1個ボイド")
    assert(s.players.p1.burst === BURST_LIFE, "SD40-001-e2: noBurst: true のためバースト発動しない")
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.life === 4, "SD40-001-e2: 対象外（バニラ）の召喚ではライフが減らない")
}
{
    // 3c. 対話ありで「置かない」を選ぶと手札に残り召喚されない／ソウルコアのみライフでは召喚不可（Q16881）
    const s = fresh("p1", "main", true)
    putSp(s, "p2", SAIZO, 1)
    s.players.p1.hand.push(SHINKOU)
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.pendingChoice?.summonLifeTollConfirm !== undefined, "SD40-001-e2: 対話ありで召喚ライフ代価確認が出る")
    act(s, "p1", { type: "resolveChoice", option: LIFE_TOLL_OPT_SKIP })
    assert(s.players.p1.life === 5 && s.players.p1.hand.includes(SHINKOU), "SD40-001-e2: 置かないを選ぶと召喚せず手札に残る")

    s.players.p1.life = 1
    s.players.p1.soulCore = { zone: "life" }
    assert(lifeTollSummonDenial(s, "p1", SHINKOU, { from: "hand", cause: "normal" }) !== null, "SD40-001-e2: ソウルコアのみでは召喚不可（Q16881）")
}

console.log("=== 4. BS42-004：アクセルで異魔神すべて破壊→手元へ・手元の異魔神召喚/合体禁止・Lv2-3 ドロー ===")
{
    const s = fresh("p1", "attack", false)
    const atk = putSp(s, "p1", VAN, 1)
    putSp(s, "p2", IMAJIN1, 1) // スピリット状態の異魔神
    putCombined(s, "p2", VAN, IMAJIN2, 1) // 合体中の異魔神
    putSp(s, "p2", NORMAL_BRAVE, 1) // 通常ブレイヴ（残るはず）
    s.players.p1.hand.push(C004)
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-004-e2" })
    assert(s.players.p1.tegamoto.includes(C004), "004-e2: アクセル使用後に手元へ置かれる")
    assert(s.players.p2.trashCards.includes(IMAJIN1) && s.players.p2.trashCards.includes(IMAJIN2), "004-e2: スピリット状態・合体中の異魔神すべてを破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === NORMAL_BRAVE), "004-e2: 通常ブレイヴは破壊されない")

    // 手元にある間はお互い異魔神ブレイヴ召喚不可・合体不可（通常ブレイヴは可）
    assert(
        summonDenial(s, { pid: "p2", cardId: IMAJIN1, from: "hand", cause: "normal" }) !== null &&
            summonDenial(s, { pid: "p1", cardId: IMAJIN1, from: "hand", cause: "normal" }) !== null,
        "004-e1a: 手元にある間はお互い異魔神召喚不可",
    )
    assert(summonDenial(s, { pid: "p2", cardId: NORMAL_BRAVE, from: "hand", cause: "normal" }) === null, "004-e1a: 通常ブレイヴは召喚できる")
    const host = putSp(s, "p2", VAN, 1)
    assert(isCombineBanned(s, "p2", host, IMAJIN1), "004-e1b: 手元にある間は異魔神合体不可")
    assert(!isCombineBanned(s, "p2", host, NORMAL_BRAVE), "004-e1b: 通常ブレイヴは合体できる")

    // Lv2 アタック時1ドロー
    const s2 = fresh("p1", "attack", false)
    const redSprite = putSp(s2, "p1", C004, 3) // Lv2
    const deckBefore = s2.players.p1.deck.length
    act(s2, "p1", { type: "attack", instanceId: redSprite.instanceId })
    assert(s2.players.p1.deck.length === deckBefore - 1, "004-e3: Lv2 アタック時1ドロー")
}

console.log("=== 5. BS42-080：配置時 相手の異魔神1つ破壊・Lv2 死竜/無魔アタック時コア1個リザーブ ===")
{
    const s = fresh("p1", "main", false)
    putSp(s, "p2", IMAJIN1, 1)
    const oppTarget = putSp(s, "p2", VAN, 2)
    s.players.p1.hand.push(C080)
    act(s, "p1", { type: "setNexus", handIndex: 0, level: 2 })
    assert(s.players.p2.trashCards.includes(IMAJIN1), "080-e1: 配置時で相手の異魔神ブレイヴ1つを破壊")

    const muma = putSp(s, "p1", MUMA, 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: muma.instanceId })
    assert(oppTarget.cores === 1, "080-e2: Lv2 無魔アタックで相手スピリットのコア1個をリザーブへ")
}

console.log("=== 6. SD41-RVX01：selfCostAs(4)・合体禁止＆分離＋スピリット状態不可・無色・疲労破壊 ===")
{
    const s = fresh("p1", "main", false)
    assert(effectiveCost(s, "p1", getCard(NOVA)) === 7, "SD41-RVX01-e1: ブレイヴ無しならコスト7")
    putCombined(s, "p2", VAN, NORMAL_BRAVE, 1)
    assert(effectiveCost(s, "p1", getCard(NOVA)) === 4, "SD41-RVX01-e1: 場にブレイヴ（合体中）がある間コスト4")

    // 召喚すると相手の既存合体が分離され、相手はブレイヴをスピリット状態にできないのでトラッシュへ
    s.players.p1.hand.push(NOVA)
    act(s, "p1", { type: "summon", handIndex: 0, level: 2 })
    assert(s.players.p2.field.combinedBraves.length === 0, "SD41-RVX01-e2b: 相手の既存合体が分離される")
    assert(s.players.p2.trashCards.includes(NORMAL_BRAVE), "SD41-RVX01-e2c: 相手はブレイヴをスピリット状態にできずトラッシュへ")

    // 場では、ブレイヴがあってもコスト7のまま（Q16923）。手札・トラッシュは同じ盤面でコスト4
    putCombined(s, "p1", VAN, NORMAL_BRAVE, 1)
    const novaOnField = s.players.p1.field.spirits.find((sp) => sp.cardId === NOVA)!
    assert(instBaseCost(novaOnField) === 7, `SD41-RVX01-e1: 場のノヴァはコスト7のまま（実際 ${instBaseCost(novaOnField)}）`)
    for (const zone of ["hand", "trash", "tegamoto", "deck"] as const) {
        assert(zoneCardCostAs(s, "p1", getCard(NOVA), zone) === 4, `SD41-RVX01-e1: ${zone} ではコスト4`)
    }

    // Lv2 無色扱い（色もシンボルも無色）
    const novaInst = s.players.p1.field.spirits.find((sp) => sp.cardId === NOVA)!
    assert(instColors(novaInst).length === 0 && countSymbols(s.players.p1, ["purple"]) === 0, "SD41-RVX01-e3: Lv2 は色とシンボルを無色として扱う")

    // Lv2 アタック時：疲労状態の相手スピリット1体破壊
    const restedOpp = s.players.p2.field.spirits[0]!
    restedOpp.isRested = true
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: novaInst.instanceId })
    assert(s.players.p2.trashCards.includes(restedOpp.cardId), "SD41-RVX01-e4: Lv2 アタック時で疲労状態の相手スピリット1体を破壊")
}

console.log("=== 7. BS42-035：殻人アタック中バースト封じ・Lv2 アタック時手元1枚破棄で回復 ===")
{
    // 7a. 殻人アタック中にライフ減少しても相手のバーストは発動しない
    const s0 = fresh("p1", "attack", false)
    putSp(s0, "p1", C035, 1) // Lv1
    const kaku = putSp(s0, "p1", KAKUJIN, 1)
    placeBurst(s0, "p2", BURST_LIFE)
    act(s0, "p1", { type: "attack", instanceId: kaku.instanceId })
    act(s0, "p2", { type: "pass" })
    act(s0, "p1", { type: "pass" })
    act(s0, "p2", { type: "takeLife" })
    assert(s0.players.p2.burst === BURST_LIFE, "035-e1: 殻人アタック中は相手がバーストを発動できない")

    // 7b. 相手の手元1枚を破棄して回復
    const s = fresh("p1", "attack", false)
    const sabi = putSp(s, "p1", C035, 3) // Lv2
    s.players.p2.tegamoto.push(C004)
    act(s, "p1", { type: "attack", instanceId: sabi.instanceId })
    assert(s.players.p2.tegamoto.length === 0 && s.players.p2.trashCards.includes(C004), "035-e2: 相手の手元1枚を破棄した")
    assert(!sabi.isRested, "035-e2: 破棄の対価で自身が回復する")

    // 7c. 対話ありで自分・相手の両方に手元があるとき選べる（1段目：発動確認、2段目：自分/相手の手元選択）
    const s2 = fresh("p1", "attack", true)
    const sabi2 = putSp(s2, "p1", C035, 3)
    s2.players.p1.tegamoto.push(VAN)
    s2.players.p2.tegamoto.push(C004)
    act(s2, "p1", { type: "attack", instanceId: sabi2.instanceId })
    assert(s2.pendingChoice !== null, "035-e2: 対話ありでコスト支払い確認が出る")
    act(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    assert(s2.pendingChoice !== null && (s2.pendingChoice.options?.length ?? 0) === 2, "035-e2: 自分・相手の手元2枚から選べる")
    act(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options!.find((o) => o.startsWith("自分："))! })
    assert(s2.players.p1.tegamoto.length === 0 && s2.players.p1.trashCards.includes(VAN), "035-e2: 選んだ自分の手元が破棄される")
    assert(!sabi2.isRested, "035-e2: 対話選択後に回復する")

    // 7d. 両者の手元が空なら払えず疲労のまま
    const s3 = fresh("p1", "attack", false)
    const sabi3 = putSp(s3, "p1", C035, 3)
    act(s3, "p1", { type: "attack", instanceId: sabi3.instanceId })
    assert(sabi3.isRested, "035-e2: 手元が空なら払えず回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part1919）")
