// smoke パート2395（BS5253 絶対音速：BS52-023・BS52-X03・BS53-029 と F5253-7・22・28・29。Q8197・Q8198・Q8263・Q8264・Q8346〜Q8349）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardInstance } from "../../server/src/type"
import { hasKeyword, nexusKindRules } from "../../shared/rules"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { summonModesFor } from "../../shared/rules/summonModes"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { payingTrashCoreToFieldAssigned, payingTrashCoreToFieldGrant, type PayingState } from "../../public/src/ui/paying"
import { usableOn } from "../../public/src/ui/payStages"
import { setCardDb } from "../../public/src/renderer"
import { setCardLookup } from "../../shared/cardDb"
import { CARD_DB } from "../../server/src/logic/GameState"

setCardDb([...CARD_DB.values()])
setCardLookup(getCard) // setCardDb が差し替えた共有層の参照を、ほかのパートのために戻す

const CONDUCTOR = "BS52-023" // 音獣の指揮者コングダクター（緑・コスト3・軽減緑2）
const NUBIARA = "BS52-X03" // 絶対音獣ヌビアラ・ヴァティス（緑・コスト5・軽減緑3・【絶対音速】）
const KANGOL = "BS53-029" // 八分音獣ノーツカンゴール（緑・コスト4・軽減緑2神1）
const RABBIT = "BS51-031" // 音獣エイトーンラビット（緑・コスト3・軽減緑1・【音速】）
const GREEN_GW = "BS45-X07" // 創界神ヘルメス（緑・創界神ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GREEN_VANILLA = "BS01-053" // ビャクガロウではなく緑コスト1バニラ等 → 下で確認

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CONDUCTOR).name === "音獣の指揮者コングダクター" && getCard(CONDUCTOR).cost === 3, "BS52-023")
    assert(getCard(NUBIARA).name === "絶対音獣ヌビアラ・ヴァティス" && getCard(NUBIARA).cost === 5, "BS52-X03")
    assert(getCard(KANGOL).name === "八分音獣ノーツカンゴール" && getCard(KANGOL).cost === 4, "BS53-029")
    assert(getCard(RABBIT).name === "音獣エイトーンラビット" && getCard(RABBIT).cost === 3, "BS51-031")
    assert(getCard(GREEN_GW).name === "創界神ヘルメス" && nexusKindRules(GREEN_GW).zone === "grandwalkers", "BS45-X07")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002")
    assert(getCard(GREEN_VANILLA).colors.includes("green"), "BS01-053 は緑スピリット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores: number): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterAttackFlash(s: GameState, attackerPid: PlayerId, summonerPid: PlayerId): CardInstance {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const atk = putSpirit(s, attackerPid, VANILLA, 1)
    assert(handleAction(s, attackerPid, { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言が成立する")
    assert(s.isFlashTiming, "アタック宣言後はフラッシュタイミング")
    if (s.priorityPlayer !== summonerPid) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュパスで優先権を渡す")
    }
    assert(s.priorityPlayer === summonerPid, "優先権が対象側にある")
    return atk
}

const zettaiMode = () => ({ kind: "flashSummon" as const, effectId: "BS52-X03-e1" })
const trashPayMode = (effectId: string) => ({ kind: "flashSummon" as const, effectId, trashCoreToFieldPay: true as const })
const soulZone = (st: GameState, pid: PlayerId) => st.players[pid].soulCore?.zone

console.log("=== 1. Q8263: 【絶対音速】は【音速】としては扱わない ===")
{
    assert(hasKeyword(NUBIARA, "zettaiOnsoku"), "1: BS52-X03 は【絶対音速】を持つ")
    assert(!hasKeyword(NUBIARA, "onsoku"), "1: BS52-X03 は【音速】としては扱わない（Q8263）")
    assert(hasKeyword(RABBIT, "onsoku"), "1: BS51-031 は【音速】を持つ")
    assert(!hasKeyword(RABBIT, "zettaiOnsoku"), "1: BS51-031 は【絶対音速】を持たない")
}

console.log("=== 2. BS52-X03-e1（F5253-22・【絶対音速】・Q8263） ===")
{
    // 2a: 自アタックステップのフラッシュ：リザーブの[ソウルコア]を含めて召喚できる
    const s = game("zettai-reserve-soul")
    s.players.p1.hand = [NUBIARA]
    enterAttackFlash(s, "p1", "p1")
    const modes = summonModesFor(s, "p1", NUBIARA, "hand")
    assert(modes.some((m) => m.mode.kind === "flashSummon" && m.payment === "normalWithSoulCore"), "2a: 【絶対音速】の方式が出る")
    const opts = handUsageOptions(s, "p1", 0)
    const zOpt = opts.find((o) => o.kind === "summon" && o.mode.kind === "flashSummon" && o.mode.effectId === "BS52-X03-e1")
    assert(zOpt !== undefined && zOpt.usable, "2a: handUsageOptions で【絶対音速】が使える")
    // [ソウルコア]を含めずに召喚しようとすると拒否
    const errNoSoul = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: zettaiMode() })
    assert(errNoSoul !== null, "2c: [ソウルコア]を含めないと拒否される")
    // リザーブの[ソウルコア]を含めて召喚
    const errOk = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: zettaiMode(), paySoulCoreFromReserve: true })
    assert(errOk === null, `2a: リザーブの[ソウルコア]込みで召喚成功: ${errOk}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === NUBIARA), "2a: BS52-X03が場に出る")
    assert(s.players.p1.soulCore?.zone === "trash", "2a: [ソウルコア]がトラッシュに置かれる")

    // 2b: 相手アタックステップのフラッシュ：フィールドの自分のスピリット上の[ソウルコア]を含めて召喚できる
    const s2 = game("zettai-field-soul")
    const host = putSpirit(s2, "p1", GREEN_VANILLA, 2)
    s2.players.p1.soulCore = { zone: "instance", instanceId: host.instanceId }
    s2.players.p1.hand = [NUBIARA]
    enterAttackFlash(s2, "p2", "p1")
    const errFieldSoul = handleAction(s2, "p1", {
        type: "summon",
        handIndex: 0,
        mode: zettaiMode(),
        paySources: [{ instanceId: host.instanceId, count: 1, includeSoulCore: true }],
    })
    assert(errFieldSoul === null, `2b: 相手アタックステップでフィールドの[ソウルコア]込み召喚成功: ${errFieldSoul}`)
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === NUBIARA), "2b: BS52-X03が場に出る")
    assert(soulZone(s2, "p1") === "trash", "2b: フィールドの[ソウルコア]がトラッシュへ")

    // 2d: [ソウルコア]がトラッシュにあるときは召喚できず、handUsageOptions でも使えない
    const s3 = game("zettai-soul-in-trash")
    s3.players.p1.trashCores = 1
    s3.players.p1.soulCore = { zone: "trash" }
    s3.players.p1.hand = [NUBIARA]
    enterAttackFlash(s3, "p1", "p1")
    const zOpt3 = handUsageOptions(s3, "p1", 0).find((o) => o.kind === "summon" && o.mode.kind === "flashSummon")
    assert(zOpt3 !== undefined && !zOpt3.usable, "2d: トラッシュに[ソウルコア]があると usable:false")
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0, mode: zettaiMode(), paySoulCoreFromReserve: true }) !== null, "2d: 召喚拒否")

    // 2e: [ソウルコア]がライフにあるときも召喚できない
    const s4 = game("zettai-soul-in-life")
    s4.players.p1.soulCore = { zone: "life" }
    s4.players.p1.hand = [NUBIARA]
    enterAttackFlash(s4, "p1", "p1")
    const zOpt4 = handUsageOptions(s4, "p1", 0).find((o) => o.kind === "summon" && o.mode.kind === "flashSummon")
    assert(zOpt4 !== undefined && !zOpt4.usable, "2e: ライフに[ソウルコア]があると usable:false")
    assert(handleAction(s4, "p1", { type: "summon", handIndex: 0, mode: zettaiMode(), paySoulCoreFromReserve: true }) !== null, "2e: 召喚拒否")

    // 2f: メインステップでは【絶対音速】方式が出ず、召喚も拒否
    const s5 = game("zettai-main-step")
    s5.phase = "main"
    s5.players.p1.hand = [NUBIARA]
    assert(!summonModesFor(s5, "p1", NUBIARA, "hand").some((m) => m.mode.kind === "flashSummon"), "2f: メインでは【絶対音速】方式が出ない")
    assert(handleAction(s5, "p1", { type: "summon", handIndex: 0, mode: zettaiMode(), paySoulCoreFromReserve: true }) !== null, "2f: メインでフラッシュ召喚拒否")
}

console.log("=== 3. BS52-X03-e2a/e2b（アタック/ブロック時 重疲労2体＋バトル終了時相手ライフ1リザーブ・Q8264） ===")
{
    // 3a: アタック時（e2a）
    const s = game("nubiara-attack")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const nub = putSpirit(s, "p1", NUBIARA, 1)
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    const opp2 = putSpirit(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    const resBefore = s.players.p2.reserve
    assert(handleAction(s, "p1", { type: "attack", instanceId: nub.instanceId }) === null, "3a: アタック宣言")
    assert(opp1.heavyRested === true && opp2.heavyRested === true, "3a: 相手スピリット2体が重疲労する")
    // 両者フラッシュパス → ブロックなし → ライフダメージ1 + バトル終了時ライフ1リザーブ
    assert(handleAction(s, "p2", { type: "pass" }) === null, "3a: p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "3a: p1フラッシュパス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "3a: ライフで受ける")
    assert(s.players.p2.life === lifeBefore - 2, `3a: アタックダメージ1+バトル終了時効果1でライフが2減る（${s.players.p2.life}）`)
    assert(s.players.p2.reserve === resBefore + 2, "3a: 相手リザーブにコアが2増える")

    // 3b: ブロック時（e2b）：バトル中にBS52-X03が破壊されたらバトル終了時のライフ減少は発揮しない（CONFIRMED_RULES 180行・Q8479・Q8304）
    const s2 = game("nubiara-block-destroyed")
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    // p1の高BPスピリット（BS52-023 Lv3 11000）でアタックし、p2のBS52-X03 Lv1(6000)でブロックして破壊される
    const atk = putSpirit(s2, "p1", CONDUCTOR, 5)
    const p1Other1 = putSpirit(s2, "p1", VANILLA, 1)
    const p1Other2 = putSpirit(s2, "p1", VANILLA, 1)
    const blk = putSpirit(s2, "p2", NUBIARA, 1)
    const p1LifeBefore = s2.players.p1.life
    const p1ResBefore = s2.players.p1.reserve
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "3b: p1アタック宣言")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "3b: p2パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "3b: p1パス")
    assert(handleAction(s2, "p2", { type: "block", instanceId: blk.instanceId }) === null, "3b: p2のBS52-X03でブロック")
    const heavyCount = [atk, p1Other1, p1Other2].filter((sp) => sp.heavyRested === true).length
    assert(heavyCount === 2, `3b: ブロック時効果でp1スピリット2体が重疲労（実際:${heavyCount}）`)
    assert(handleAction(s2, s2.priorityPlayer, { type: "pass" }) === null, "3b: ブロック後先手パス")
    assert(handleAction(s2, s2.priorityPlayer, { type: "pass" }) === null, "3b: ブロック後後手パス")
    // バトル解決：blk(6000) は atk(11000) に破壊されて場から離れるため、バトル終了時効果は発揮しない
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === blk.instanceId), "3b: ブロッカーBS52-X03はBP負けで破壊される")
    assert(s2.players.p1.life === p1LifeBefore, `3b: 破壊されて場にいなければバトル終了時のライフ減少は発揮しない（${s2.players.p1.life}）`)
    assert(s2.players.p1.reserve === p1ResBefore, "3b: p1リザーブも増えない")

    // 3c: ブロック時（e2b）：BS52-X03が生存していればバトル終了時に相手ライフ1リザーブ
    const s3 = game("nubiara-block-survive")
    s3.phase = "attack"
    s3.turnPlayer = "p1"
    const atk3 = putSpirit(s3, "p1", VANILLA, 1) // BP1000
    const blk3 = putSpirit(s3, "p2", NUBIARA, 1) // BP6000
    const p1LifeBefore3 = s3.players.p1.life
    const p1ResBefore3 = s3.players.p1.reserve
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "3c: p1アタック宣言")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "3c: p2パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "3c: p1パス")
    assert(handleAction(s3, "p2", { type: "block", instanceId: blk3.instanceId }) === null, "3c: p2のBS52-X03でブロック")
    assert(handleAction(s3, s3.priorityPlayer, { type: "pass" }) === null, "3c: ブロック後先手パス")
    assert(handleAction(s3, s3.priorityPlayer, { type: "pass" }) === null, "3c: ブロック後後手パス")
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === blk3.instanceId), "3c: ブロッカーBS52-X03は生存")
    assert(s3.players.p1.life === p1LifeBefore3 - 1, `3c: 生存していればバトル終了時にp1ライフが1減る（${s3.players.p1.life}）`)
    // atk3（コア1）の破壊分+1とバトル終了時のライフ減少分+1で計+2
    assert(s3.players.p1.reserve === p1ResBefore3 + 2, `3c: p1リザーブに破壊分+1とライフ分+1で計2増える（${s3.players.p1.reserve}）`)
}

console.log("=== 4. BS52-023-e1（F5253-7・【音速】/【絶対音速】3体まで戻し＋【絶対音速】ならトラッシュの[ソウルコア]をリザーブへ・Q8197） ===")
{
    // 4a: interactiveTargets: true で【音速】＋【絶対音速】を戻し、トラッシュの[ソウルコア]がリザーブへ
    const s = game("conductor-e1-with-zettai", true)
    const cond1 = putSpirit(s, "p1", CONDUCTOR, 1)
    const cond2 = putSpirit(s, "p1", CONDUCTOR, 1)
    const rab = putSpirit(s, "p1", RABBIT, 1)
    const nub = putSpirit(s, "p1", NUBIARA, 1)
    putSpirit(s, "p1", VANILLA, 1) // 対象外
    s.players.p1.trashCores = 2
    s.players.p1.soulCore = { zone: "trash" }
    enterAttackFlash(s, "p1", "p1")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: cond1.instanceId, effectId: "BS52-023-e1" })
    assert(err === null, `4a: BS52-023-e1 起動成功: ${err}`)
    assert(s.pendingChoice !== null, "4a: 戻す対象の選択待ちになる")
    // 候補は【音速】の rab と【絶対音速】の nub だけ（VANILLA や CONDUCTOR は入らない）
    assert(s.pendingChoice!.candidates.length === 2, `4a: 候補は2体（実際:${s.pendingChoice!.candidates.length}）`)
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: rab.instanceId }) === null, "4a: 1体目（【音速】）を選ぶ")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: nub.instanceId }) === null, "4a: 2体目（【絶対音速】）を選ぶ")
    assert(s.players.p1.hand.includes(RABBIT) && s.players.p1.hand.includes(NUBIARA), "4a: 両方が手札に戻る")
    assert(soulZone(s, "p1") === "reserve", "4a: 【絶対音速】を戻したのでトラッシュの[ソウルコア]がリザーブに置かれる")

    // 4d: Q8197 同名ターン1回（2体目のBS52-023は同じターンに使えない）
    putSpirit(s, "p1", NUBIARA, 1)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "4d: p2パスで優先権をp1へ戻す")
    const errTwice = handleAction(s, "p1", { type: "activateAbility", instanceId: cond2.instanceId, effectId: "BS52-023-e1" })
    assert(errTwice !== null, "4d: Q8197 同名の2体目でも同じターンは使えない")

    // 4b: 【音速】だけ戻した場合はトラッシュの[ソウルコア]が動かない
    const s2 = game("conductor-e1-onsoku-only", true)
    const c2 = putSpirit(s2, "p1", CONDUCTOR, 1)
    const rab2 = putSpirit(s2, "p1", RABBIT, 1)
    s2.players.p1.trashCores = 1
    s2.players.p1.soulCore = { zone: "trash" }
    enterAttackFlash(s2, "p1", "p1")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: c2.instanceId, effectId: "BS52-023-e1" }) === null, "4b: 起動")
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: rab2.instanceId }) === null, "4b: 【音速】だけ戻す")
    assert(s2.players.p1.hand.includes(RABBIT), "4b: 【音速】は手札に戻る")
    assert(s2.players.p1.soulCore?.zone === "trash", "4b: 【絶対音速】を戻していないので[ソウルコア]はトラッシュのまま")

    // 4e: メインステップでは起動できない
    const s3 = game("conductor-e1-main")
    s3.phase = "main"
    const c3 = putSpirit(s3, "p1", CONDUCTOR, 1)
    putSpirit(s3, "p1", NUBIARA, 1)
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: c3.instanceId, effectId: "BS52-023-e1" }) !== null, "4e: メインでは起動不可")
}

console.log("=== 5. BS52-023-e2（相手の効果でフィールドを離れるとき疲労状態で残る・Q8198） ===")
{
    // 5a: 相手の破壊効果で離れるとき疲労状態で残る
    const s = game("conductor-e2-destroy")
    const cond = putSpirit(s, "p1", CONDUCTOR, 1)
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === cond.instanceId), "5a: 相手破壊効果でもフィールドに残る")
    assert(cond.isRested === true, "5a: 疲労状態で残る")

    // 5b: 相手の手札バウンス効果で離れるときも疲労状態で残る
    const s2 = game("conductor-e2-bounce")
    const cond2 = putSpirit(s2, "p1", CONDUCTOR, 1)
    const oppSrc2 = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSrc2, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === cond2.instanceId), "5b: 相手バウンス効果でもフィールドに残る")
    assert(cond2.isRested === true, "5b: 疲労状態で残る")

    // 5c: Q8198 コア0による消滅では残れない
    const s3 = game("conductor-e2-vanish")
    const cond3 = putSpirit(s3, "p1", CONDUCTOR, 1)
    const oppSrc3 = putSpirit(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", oppSrc3, { type: "removeCores", side: "opponent", from: ["field"], to: "trash", target: "one", count: 1, filter: { kinds: ["spirit"] } })
    assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === cond3.instanceId), "5c: Q8198 消滅では残れない")
}

console.log("=== 6. BS53-029-e1（F5253-29・トラッシュの[ソウルコア]以外のコアを置いて払う・Q8346〜Q8349） ===")
{
    // 6a: Q8346 スピリットと創界神ネクサスに分けて置く（軽減後コスト3：BS53-029緑1＋創界神ヘルメス緑1＝軽減2、コスト5→3）
    const s = game("kangol-split-q8346")
    const kangol = putSpirit(s, "p1", KANGOL, 1) // Lv1（緑シンボル1）
    const gw = putGrandwalker(s, "p1", GREEN_GW, 0) // 緑シンボル1（創界神）
    s.players.p1.hand = [NUBIARA]
    s.players.p1.trashCores = 4 // 通常3＋ソウルコア1
    s.players.p1.soulCore = { zone: "trash" }
    enterAttackFlash(s, "p1", "p1")
    s.players.p1.reserve = 1 // 維持コア1だけリザーブにある
    const modes = summonModesFor(s, "p1", NUBIARA, "hand")
    assert(modes.some((m) => m.mode.kind === "flashSummon" && m.mode.trashCoreToFieldPay === true && m.payment === "trashCoreToField"), "6a: トラッシュコア置き払いの方式が出る")
    const opts = handUsageOptions(s, "p1", 0)
    const tcOpt = opts.find((o) => o.kind === "summon" && o.mode.kind === "flashSummon" && o.mode.trashCoreToFieldPay === true)
    assert(tcOpt !== undefined && tcOpt.usable, "6a: handUsageOptions でトラッシュコア置き払いが使える")

    // 6c: Q8347 混ぜ払い不可（トラッシュ2個＋リザーブ1個は拒否）
    s.players.p1.reserve = 5
    const errMix = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: trashPayMode("BS52-X03-e1"),
        trashCoreToFieldPay: [{ instanceId: kangol.instanceId, count: 2 }],
    })
    assert(errMix !== null, "6c: Q8347 トラッシュ一部＋リザーブの混ぜ払いは拒否される")

    // 6e: Q8349 軽減強制（軽減後コスト3なのに4個置こうとすると拒否）
    s.players.p1.trashCores = 5 // 通常4＋ソウルコア1
    const errOver = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: trashPayMode("BS52-X03-e1"),
        trashCoreToFieldPay: [
            { instanceId: kangol.instanceId, count: 3 },
            { instanceId: gw.instanceId, count: 1 },
        ],
    })
    assert(errOver !== null, "6e: Q8349 軽減を無視して4個置こうとすると拒否される")

    // 6a実行：スピリット2個＋創界神1個＝3個で召喚成立
    s.players.p1.trashCores = 4 // 通常3＋ソウルコア1
    s.players.p1.reserve = 1
    const errOk = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: trashPayMode("BS52-X03-e1"),
        trashCoreToFieldPay: [
            { instanceId: kangol.instanceId, count: 2 },
            { instanceId: gw.instanceId, count: 1 },
        ],
    })
    assert(errOk === null, `6a: Q8346 スピリット2+創界神1の分け置きで召喚成功: ${errOk}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === NUBIARA), "6a: BS52-X03が場に出る")
    assert(kangol.cores === 3, `6a: スピリットにコア+2（${kangol.cores}）`)
    assert(gw.cores === 1, `6a: 創界神ネクサスにコア+1（${gw.cores}）`)
    assert(s.players.p1.trashCores === 1 && s.players.p1.soulCore?.zone === "trash", "6a: トラッシュは[ソウルコア]1個だけ残る")

    // 6b: 【音速】カード（BS51-031）の召喚でも使える
    const s2 = game("kangol-with-onsoku")
    const k2 = putSpirit(s2, "p1", KANGOL, 1) // 緑シンボル1 → RABBIT コスト3→2
    s2.players.p1.hand = [RABBIT]
    s2.players.p1.trashCores = 2
    s2.players.p1.soulCore = { zone: "reserve" }
    enterAttackFlash(s2, "p2", "p1") // 相手アタックステップでも可
    s2.players.p1.reserve = 2 // 維持コア1＋ソウルコア1
    const errOnsoku = handleAction(s2, "p1", {
        type: "summon",
        handIndex: 0,
        mode: trashPayMode("BS51-031-e2"),
        trashCoreToFieldPay: [{ instanceId: k2.instanceId, count: 2 }],
    })
    assert(errOnsoku === null, `6b: 相手アタックステップで【音速】カードもトラッシュコア置き払い可: ${errOnsoku}`)
    assert(k2.cores === 3 && s2.players.p1.trashCores === 0, "6b: コア2個がスピリットへ移動")

    // 6d: Q8348 通常【絶対音速】モードに trashCoreToFieldPay を混ぜると拒否
    const s3 = game("kangol-mix-zettai-q8348")
    const k3 = putSpirit(s3, "p1", KANGOL, 1)
    s3.players.p1.hand = [NUBIARA]
    s3.players.p1.trashCores = 3
    s3.players.p1.soulCore = { zone: "reserve" }
    enterAttackFlash(s3, "p1", "p1")
    const errMixZettai = handleAction(s3, "p1", {
        type: "summon",
        handIndex: 0,
        mode: zettaiMode(),
        paySoulCoreFromReserve: true,
        trashCoreToFieldPay: [{ instanceId: k3.instanceId, count: 2 }],
    })
    assert(errMixZettai !== null, "6d: Q8348 通常【絶対音速】とトラッシュコア置き払いは混ぜられない")

    // 6f: トラッシュに[ソウルコア]しか足りないとき（通常1＋ソウル1＝合計2、必要コスト2）は不可
    const s4 = game("kangol-soul-not-usable")
    const k4 = putSpirit(s4, "p1", KANGOL, 1)
    s4.players.p1.hand = [RABBIT] // コスト3・軽減1→2
    s4.players.p1.trashCores = 2 // 通常1＋ソウルコア1
    s4.players.p1.soulCore = { zone: "trash" }
    enterAttackFlash(s4, "p1", "p1")
    const tcOpt4 = handUsageOptions(s4, "p1", 0).find((o) => o.kind === "summon" && o.mode.kind === "flashSummon" && o.mode.trashCoreToFieldPay === true)
    assert(tcOpt4 !== undefined && !tcOpt4.usable, "6f: トラッシュの通常コア不足（[ソウルコア]は置けない）で usable:false")
    assert(
        handleAction(s4, "p1", {
            type: "summon",
            handIndex: 0,
            mode: trashPayMode("BS51-031-e2"),
            trashCoreToFieldPay: [{ instanceId: k4.instanceId, count: 2 }],
        }) !== null,
        "6f: [ソウルコア]を置こうとしても拒否される",
    )

    // 6g: メインステップでは trashCoreToFieldPay 方式が出ない
    const s5 = game("kangol-main-step")
    s5.phase = "main"
    putSpirit(s5, "p1", KANGOL, 1)
    s5.players.p1.trashCores = 5
    assert(!summonModesFor(s5, "p1", NUBIARA, "hand").some((m) => m.payment === "trashCoreToField"), "6g: メインでは出ない")

    // 6h: 「お互い、トラッシュのコアをフィールドに置くことができない」（BS21-013 Lv2）の間は使えない。Lv1 なら使える
    for (const [cores, usable] of [[1, true], [Math.max(...getCard("BS21-013").levels.map((l) => l.cores)), false]] as const) {
        const s6 = game(`kangol-trash-lock-${cores}`)
        putSpirit(s6, "p1", KANGOL, 1)
        putSpirit(s6, "p2", "BS21-013", cores)
        s6.players.p1.hand = [NUBIARA]
        s6.players.p1.trashCores = 5
        enterAttackFlash(s6, "p1", "p1")
        assert(summonModesFor(s6, "p1", NUBIARA, "hand").some((m) => m.payment === "trashCoreToField") === usable, `6h: BS21-013 のコア${cores}個のとき、トラッシュのコアを置く支払いは${usable ? "使える" : "使えない"}`)
    }

    // 6i: 支払いで置くのは効果ではないので、「効果以外でコアを置くと疲労する」（BSC22-100 Lv2）で疲労する
    const s7 = game("kangol-exhaust")
    const kangol7 = putSpirit(s7, "p1", KANGOL, 1)
    const nx7 = createInstance("BSC22-100", 1, Math.max(...getCard("BSC22-100").levels.map((l) => l.cores)))
    s7.players.p2.field.nexuses.push(nx7)
    refreshLevelAsOverrides(s7)
    s7.players.p1.hand = [NUBIARA]
    s7.players.p1.trashCores = 20
    enterAttackFlash(s7, "p1", "p1")
    s7.players.p1.reserve = 5
    let placed7 = 0
    for (let n = 1; n <= 8 && placed7 === 0; n++) {
        if (handleAction(s7, "p1", { type: "summon", handIndex: 0, mode: trashPayMode("BS52-X03-e1"), trashCoreToFieldPay: [{ instanceId: kangol7.instanceId, count: n }] }) === null) placed7 = n
    }
    assert(placed7 > 0 && kangol7.cores === 1 + placed7 && kangol7.isRested === true, `6i: 支払いで置かれた緑のスピリットは BSC22-100 で疲労する（${placed7}個）`)
}

console.log("=== 7. BS53-029-e2（Lv2『お互いのアタックステップ』自スピリット召喚時に相手スピリット1体疲労） ===")
{
    // 7a: Lv2・アタックステップに自スピリット召喚 → 相手スピリット1体疲労
    const s = game("kangol-e2-lv2")
    putSpirit(s, "p1", KANGOL, 2) // Lv2
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [NUBIARA]
    enterAttackFlash(s, "p1", "p1")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: zettaiMode(), paySoulCoreFromReserve: true }) === null, "7a: 召喚")
    assert(opp.isRested === true, "7a: Lv2のBS53-029-e2で相手スピリット1体が疲労する")

    // 7b: Lv1では発火しない
    const s2 = game("kangol-e2-lv1")
    putSpirit(s2, "p1", KANGOL, 1) // Lv1
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [NUBIARA]
    enterAttackFlash(s2, "p1", "p1")
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, mode: zettaiMode(), paySoulCoreFromReserve: true }) === null, "7b: 召喚")
    assert(opp2.isRested === false, "7b: Lv1では発火しない")

    // 7c: メインステップでは発火しない
    const s3 = game("kangol-e2-main")
    s3.phase = "main"
    putSpirit(s3, "p1", KANGOL, 2) // Lv2
    const opp3 = putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [VANILLA]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0 }) === null, "7c: メイン召喚")
    assert(opp3.isRested === false, "7c: メインステップでは発火しない")
}

console.log("=== 8. UI支払いヘルパー（paying.ts / payStages.ts） ===")
{
    const s = game("ui-trash-core-pay")
    const kangol = putSpirit(s, "p1", KANGOL, 1)
    const gw = putGrandwalker(s, "p1", GREEN_GW, 0)
    s.players.p1.hand = [NUBIARA]
    s.players.p1.trashCores = 3
    s.players.p1.soulCore = { zone: "reserve" }
    enterAttackFlash(s, "p1", "p1")
    const v = viewFor(s, { kind: "player", pid: "p1" })
    const pay: PayingState = {
        handIndex: 0,
        mode: trashPayMode("BS52-X03-e1"),
        step: "cost",
        assigned: {},
        costAssigned: {},
        costReserve: 0,
        placeReserve: 0,
        discardHandIndices: [],
        millPay: 0,
        shinsokuAssistInstanceIds: [],
    }
    assert(payingTrashCoreToFieldGrant(v, pay) !== undefined, "8: payingTrashCoreToFieldGrant が有効")
    assert(usableOn(v, pay, kangol) === 3, `8: ①でスピリットに軽減後コスト3まで割り当て可（${usableOn(v, pay, kangol)}）`)
    assert(usableOn(v, pay, gw) === 3, `8: ①で創界神ネクサスにも割り当て可（${usableOn(v, pay, gw)}）`)
    pay.costAssigned = { [kangol.instanceId]: 2, [gw.instanceId]: 1 }
    pay.assigned = { [kangol.instanceId]: 2, [gw.instanceId]: 1 }
    const assigned = payingTrashCoreToFieldAssigned(v, pay)
    assert(assigned.length === 2 && assigned.reduce((a, b) => a + b.count, 0) === 3, "8: payingTrashCoreToFieldAssigned が分け置きを返す")
    pay.step = "place"
    assert(usableOn(v, pay, gw) === 1, "8: ②では創界神ネクサスから追加で取れない")
    assert(usableOn(v, pay, kangol) === 3, "8: ②ではスピリットから元の通常コア1個を追加で維持コアに取れる（2+1）")
}

console.log("part2395 OK")
console.log("=== 9. CPU が【絶対音速】の召喚を選べる（[ソウルコア]がリザーブ・フィールドにあるとき。トラッシュなら出さない） ===")
for (const where of ["reserve", "field", "trash"] as const) {
    const s = game(`cpu-${where}`)
    const host = putSpirit(s, "p1", VANILLA, 3)
    s.players.p1.hand = [NUBIARA]
    s.players.p1.trashCores = where === "trash" ? 1 : 0
    enterAttackFlash(s, "p1", "p1")
    s.players.p1.reserve = 10
    s.players.p1.soulCore = where === "reserve" ? { zone: "reserve" } : where === "field" ? { zone: "instance", instanceId: host.instanceId } : { zone: "trash" }
    const moves = enumerateLegalMoves(s, "p1").filter((m) => m.action.type === "summon")
    assert((moves.length > 0) === (where !== "trash"), `9: [ソウルコア]が${where}のとき、召喚の手は${where !== "trash" ? "ある" : "無い"}（${moves.length}）`)
    assert(moves.every((m) => handleAction(structuredClone(s), "p1", m.action) === null), `9: ${where}：出した手はすべてサーバーが受け付ける`)
}

