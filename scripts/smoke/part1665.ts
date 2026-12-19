// smoke パート1665（BS35 u12：N1 手札と場のスピリットの非召喚入れ替え handSwapWithField／BS35-XX02／BS35-CP01）
import {
    act,
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { recordTimed } from "../../server/src/logic/state/continuous"
import { effectiveBp, instanceSymbolColors } from "../../shared/rules"
import { handUsageOptions } from "../../shared/rules/handUsage"

const DAITEIOU = "BS35-CP01" // 玉帝龍ダイテイオウ（6色・コスト12・赤シンボル1）
const GOD_ZEX_SHU = "BS35-XX02" // 天魔王ゴッド・ゼクス -終ノ型-（6色・コスト12・白シンボル1）
const GOD_ZEX_GO = "BS35-041" // 天魔王ゴッド・ゼクス -伍ノ型-（白・コスト5）
const GOD_ZEX_ZERO = "BS34-016" // 天魔王ゴッド・ゼクス -零ノ型-（紫・コスト4）
const GALE_PHOENIX = "BS35-X03" // 酉の十二神皇ゲイル・フェニックス（緑・系統:神皇）
const MAJIN_HIME = "BS35-071" // 魔神姫（黄・異魔神ブレイヴ・左右コスト4以上）
const YOUMAJIN = "BS36-058" // 妖魔神（紫・異魔神ブレイヴ・左右コスト4以下）
const ULT_DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤・究極シンボル）

const ROQUELATOPS = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const TAURUS = "BS01-013" // タウロスナイト（赤・コスト4・赤シンボル）
const GRIP_HANDS = "BS01-030" // グリプ・ハンズ（紫・コスト3・紫シンボル）
const PERILIF = "BS01-052" // ペリリィフ（緑・コスト2・緑シンボル）
const RAY_BULLET = "BS01-076" // レイ・ブレット（白・コスト2・白シンボル）
const KID_DRACULA = "BS35-049" // 妖戒王子キッドラキュラ（黄・コスト4・黄シンボル）
const SUNA_MERRY = "BS35-056" // 海傭師団スナ・メリー（青・コスト1・青シンボル）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤マジック・コスト5・フラッシュBP4000以下破壊）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DAITEIOU).name === "玉帝龍ダイテイオウ" && getCard(DAITEIOU).cost === 12, "BS35-CP01は玉帝龍ダイテイオウ")
    assert(getCard(GOD_ZEX_SHU).name === "天魔王ゴッド・ゼクス -終ノ型-" && getCard(GOD_ZEX_SHU).cost === 12, "BS35-XX02は天魔王ゴッド・ゼクス -終ノ型-")
    assert(getCard(GOD_ZEX_GO).name === "天魔王ゴッド・ゼクス -伍ノ型-" && getCard(GOD_ZEX_GO).cost === 5, "BS35-041はゴッド・ゼクス -伍ノ型-")
    assert(getCard(GOD_ZEX_ZERO).name === "天魔王ゴッド・ゼクス -零ノ型-" && getCard(GOD_ZEX_ZERO).cost === 4, "BS34-016はゴッド・ゼクス -零ノ型-")
    assert(getCard(GALE_PHOENIX).name === "酉の十二神皇ゲイル・フェニックス" && getCard(GALE_PHOENIX).family.includes("神皇"), "BS35-X03は神皇")
    assert(getCard(MAJIN_HIME).name === "魔神姫" && getCard(MAJIN_HIME).type === "brave", "BS35-071は魔神姫")
    assert(getCard(YOUMAJIN).name === "妖魔神" && getCard(YOUMAJIN).type === "brave", "BS36-058は妖魔神")
    assert(getCard(ROQUELATOPS).name === "ロクケラトプス" && getCard(ROQUELATOPS).cost === 1, "BS01-002はロクケラトプス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => ROQUELATOPS)
    s.players.p2.deck = Array.from({ length: 40 }, () => ROQUELATOPS)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. N1 動く：自分のアタックステップのフラッシュでコア(ソウルコア)・合体ブレイヴ・BP効果・バトルごと入れ替える ===")
{
    const s = game("n1-own-attack")
    enableSoulCore(s)
    const host = put(s, "p1", GOD_ZEX_GO, 5)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: host.instanceId })
    const brave = createInstance(MAJIN_HIME, s.turn, 0)
    attachBrave(s, "p1", host, brave)
    // 受けていたBP-5000の期間つき効果
    recordTimed(s, {
        ownerPid: "p2",
        target: { kind: "instance", instanceId: host.instanceId },
        until: "turn",
        content: [{ type: "bp", amount: -5000 }],
    })
    refreshLevelAsOverrides(s)

    s.players.p1.hand = [GOD_ZEX_SHU]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    // 優先権を p2→p1 に回す
    act(s, "p2", { type: "pass" })

    const opts = handUsageOptions(s, "p1", 0)
    const swapOpt = opts.find((o) => o.kind === "handSwap")
    assert(swapOpt !== undefined && swapOpt.usable === true, "フラッシュ中に handUsageOptions に usable な handSwap が出る")

    const reserveBefore = s.players.p1.reserve
    const coresBefore = host.cores
    const err = handleAction(s, "p1", { type: "handSwapWithField", handIndex: 0, effectId: "BS35-XX02-e1" })
    assert(err === null, `入れ替え成功（err=${String(err)}）`)
    assert(host.cardId === GOD_ZEX_SHU, "場の個体が終ノ型に入れ替わった")
    assert(s.players.p1.hand.includes(GOD_ZEX_GO), "元のゴッド・ゼクス -伍ノ型- が手札に戻った")
    assert(!s.players.p1.hand.includes(GOD_ZEX_SHU), "終ノ型は手札から消えた")
    assert(s.players.p1.reserve === reserveBefore, "召喚ではないためコストを支払わない")
    assert(host.isRested === true, "疲労状態を引き継いだ")
    assert(
        host.cores === coresBefore && s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === host.instanceId,
        `コアとソウルコアを引き継いだ（cores=${host.cores}, soulCore=${JSON.stringify(s.players.p1.soulCore)}）`,
    )
    assert((host.braveRefs ?? []).length === 1 && s.players.p1.field.combinedBraves.length === 1, "合体条件を満たす魔神姫は合体したまま引き継いだ")
    assert(s.battle?.attackerInstanceId === host.instanceId, "アタック中のバトルを引き継いだ")
    // Lv3 BP27000 + 魔神姫 +4000 - 5000 = 26000
    assert(effectiveBp(s, "p1", host) === 27000 + 4000 - 5000, `受けていたBP-5000を引き継いだ（実効BP=${effectiveBp(s, "p1", host)}）`)
}

console.log("=== 2. N1 動く：相手のアタックステップのフラッシュでも入れ替えられる ===")
{
    const s = game("n1-opp-attack")
    const oppAtk = put(s, "p2", TAURUS, 1)
    const myZex = put(s, "p1", GOD_ZEX_GO, 2)
    s.players.p1.hand = [GOD_ZEX_SHU]
    s.turnPlayer = "p2"
    s.phase = "attack"
    act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    // 防御側（p1）にフラッシュ優先権がある
    const err = handleAction(s, "p1", { type: "handSwapWithField", handIndex: 0, effectId: "BS35-XX02-e1" })
    assert(err === null, `相手アタックステップでも入れ替え成功（err=${String(err)}）`)
    assert(myZex.cardId === GOD_ZEX_SHU && myZex.isRested === false, "回復状態のまま終ノ型に入れ替わった")
}

console.log("=== 3. N1 対話あり：候補が2体いれば pendingChoice で止まり、選んだ個体と入れ替わる ===")
{
    const s = game("n1-interactive", true)
    const z1 = put(s, "p1", GOD_ZEX_GO, 2)
    const z2 = put(s, "p1", GOD_ZEX_ZERO, 2)
    s.players.p1.hand = [GOD_ZEX_SHU]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: z1.instanceId })
    act(s, "p2", { type: "pass" })

    const err1 = handleAction(s, "p1", { type: "handSwapWithField", handIndex: 0, effectId: "BS35-XX02-e1" })
    assert(err1 === null, "対話開始エラーなし")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target" && s.pendingChoice.candidates.length === 2, "2体の候補で選択待ちになる")
    const err2 = handleAction(s, "p1", { type: "resolveChoice", instanceId: z2.instanceId })
    assert(err2 === null, "選択解決エラーなし")
    assert(z1.cardId === GOD_ZEX_GO && z2.cardId === GOD_ZEX_SHU, "選んだ2体目（零ノ型）が終ノ型に入れ替わった")
    assert(s.players.p1.hand.includes(GOD_ZEX_ZERO), "零ノ型が手札に戻った")
}

console.log("=== 4. N1 動かない：メインステップ不可・対象不在不可・合体条件を満たさないブレイヴは分離する ===")
{
    const s = game("n1-denials")
    put(s, "p1", GOD_ZEX_GO, 2)
    s.players.p1.hand = [GOD_ZEX_SHU]
    // メインステップでは使えない
    const mainOpt = handUsageOptions(s, "p1", 0).find((o) => o.kind === "handSwap")
    assert(mainOpt !== undefined && mainOpt.usable === false, "メインステップでは handSwap は usable:false")
    const errMain = handleAction(s, "p1", { type: "handSwapWithField", handIndex: 0, effectId: "BS35-XX02-e1" })
    assert(errMain !== null, "メインステップでの handSwapWithField は拒否される")

    // ゴッド・ゼクスが場にいないとき（別名スピリットだけ）
    const s2 = game("n1-no-target")
    const taurus = put(s2, "p1", TAURUS, 1)
    s2.players.p1.hand = [GOD_ZEX_SHU]
    act(s2, "p1", { type: "nextPhase" })
    act(s2, "p1", { type: "attack", instanceId: taurus.instanceId })
    act(s2, "p2", { type: "pass" })
    const errNoTarget = handleAction(s2, "p1", { type: "handSwapWithField", handIndex: 0, effectId: "BS35-XX02-e1" })
    assert(errNoTarget !== null, "ゴッド・ゼクスが場にいないときは拒否される")

    // 合体条件（コスト4以下）を満たさないブレイヴ（BS36-058 妖魔神）は分離してスピリット状態で残る
    const s3 = game("n1-brave-separate")
    const zero = put(s3, "p1", GOD_ZEX_ZERO, 2) // コスト4
    const youmajin = createInstance(YOUMAJIN, s3.turn, 0) // 左/右コスト4以下
    attachBrave(s3, "p1", zero, youmajin)
    assert(s3.players.p1.field.combinedBraves.length === 1, "入れ替え前は妖魔神と合体している")
    s3.players.p1.hand = [GOD_ZEX_SHU]
    act(s3, "p1", { type: "nextPhase" })
    act(s3, "p1", { type: "attack", instanceId: zero.instanceId })
    act(s3, "p2", { type: "pass" })
    const errSwap = handleAction(s3, "p1", { type: "handSwapWithField", handIndex: 0, effectId: "BS35-XX02-e1" })
    assert(errSwap === null, "入れ替え自体は成功")
    assert(zero.cardId === GOD_ZEX_SHU, "終ノ型に入れ替わった")
    assert(s3.players.p1.field.combinedBraves.length === 0, "コスト4以下の妖魔神は合体条件を失い分離した")
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === YOUMAJIN), "分離した妖魔神はスピリット状態でフィールドに残る")
}

console.log("=== 5. XX02-3 【六天連鎖：条件《シンボル6色》】：6色あれば6色固定でライフ6点／5色＋究極やLv2は固定されない ===")
{
    // 動く：Lv3・自分のターン・6色シンボルあり
    const s = game("xx02-6colors")
    const shu = put(s, "p1", GOD_ZEX_SHU, 5) // Lv3・白シンボル
    put(s, "p1", TAURUS, 1) // 赤
    put(s, "p1", GRIP_HANDS, 1) // 紫
    put(s, "p1", PERILIF, 1) // 緑
    put(s, "p1", KID_DRACULA, 1) // 黄
    put(s, "p1", SUNA_MERRY, 1) // 青
    // アタック前は固定されない
    assert(instanceSymbolColors(shu).length === 1, "アタック前は白1シンボルのまま")

    s.players.p2.life = 10
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: shu.instanceId })
    refreshLevelAsOverrides(s)
    assert(instanceSymbolColors(shu).length === 6, `アタック中は6色6シンボルに固定（実=${instanceSymbolColors(shu).length}）`)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 4, `ブロックされなければライフを6減らす（10→${s.players.p2.life}）`)

    // 動かない：5色＋究極シンボル（究極シンボルは6色に数えない）
    const s2 = game("xx02-5colors-ult")
    const shu2 = put(s2, "p1", GOD_ZEX_SHU, 5) // 白
    put(s2, "p1", TAURUS, 1) // 赤
    put(s2, "p1", GRIP_HANDS, 1) // 紫
    put(s2, "p1", PERILIF, 1) // 緑
    put(s2, "p1", KID_DRACULA, 1) // 黄（青なし）
    const ult = createInstance(ULT_DRAG, s2.turn, 1)
    s2.players.p1.field.ultimates.push(ult)
    refreshLevelAsOverrides(s2)
    act(s2, "p1", { type: "nextPhase" })
    act(s2, "p1", { type: "attack", instanceId: shu2.instanceId })
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolColors(shu2).length === 1, "5色＋究極シンボルでは6色に届かず固定されない")
}

console.log("=== 6. XX02-2 Lv3自分のターン耐性（相手のスピリット/マジック効果を受けない／Lv2では受ける） ===")
{
    const s = game("xx02-immune")
    const shu = put(s, "p1", GOD_ZEX_SHU, 5) // Lv3
    const ally = put(s, "p1", ROQUELATOPS, 1) // BP1000（フレイムダンスBP3000以下破壊の範囲）
    s.players.p2.hand = [FLAME_DANCE]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: shu.instanceId })
    // 相手がフラッシュでフレイムダンスを撃っても自分のスピリットは破壊されない
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === ally.instanceId), "Lv3自分のターンは相手マジックの破壊を受けない")

    // Lv2（コア2個）では耐性が消えて破壊される
    const s2 = game("xx02-no-immune-lv2")
    const shu2 = put(s2, "p1", GOD_ZEX_SHU, 2) // Lv2
    const ally2 = put(s2, "p1", ROQUELATOPS, 1)
    s2.players.p2.hand = [FLAME_DANCE]
    act(s2, "p1", { type: "nextPhase" })
    act(s2, "p1", { type: "attack", instanceId: shu2.instanceId })
    act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === ally2.instanceId), "Lv2では耐性がなく相手マジックで破壊される")
}

console.log("=== 7. BS35-CP01 玉帝龍ダイテイオウ（召喚時12枚オープン神皇召喚／Lv3アタック時神皇1体につき破壊） ===")
{
    const s = game("cp01-summon-and-attack")
    s.players.p1.hand = [DAITEIOU]
    s.players.p1.reserve = 30
    // デッキ上12枚のうち2枚を神皇（ゲイル・フェニックス）にする
    s.players.p1.deck = [GALE_PHOENIX, ROQUELATOPS, GALE_PHOENIX, ...Array.from({ length: 20 }, () => ROQUELATOPS)]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 12 })
    const shinouCount = s.players.p1.field.spirits.filter((sp) => sp.cardId === GALE_PHOENIX).length
    assert(shinouCount === 2, `召喚時12枚オープンで神皇2体を無償召喚（実=${shinouCount}）`)

    // Lv3アタック時：神皇2体なので相手スピリット1体＋アルティメット1体の計2体を破壊
    const dai = s.players.p1.field.spirits.find((sp) => sp.cardId === DAITEIOU)!
    put(s, "p2", TAURUS, 1)
    const oppUlt = createInstance(ULT_DRAG, s.turn, 1)
    s.players.p2.field.ultimates.push(oppUlt)
    refreshLevelAsOverrides(s)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: dai.instanceId })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "Lv3アタック時に神皇2体ぶん相手のスピリットとアルティメットを破壊")
}

console.log("=== part1665 完了 ===")
