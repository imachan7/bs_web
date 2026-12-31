// smoke パート1798（BS39 u08：BS39-023・035・037・038・040、足りない部品 N3・N6・F17）
import {
    assert,
    assertSoulCoreConsistent,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { summonPreludeReduction, summonPreludeSpecs } from "../../shared/rules/summonPrelude"

const CROWN = "BS39-023" // 辛騎士クラウン・クレイン（緑・スピリット・コスト5・Lv1:1/Lv2:3）
const HAMTAN = "BS39-035" // ハムタン（黄・スピリット・コスト3・漂精・Lv1:1）
const CHINCHILLA = "BS39-037" // 壬の道化チンチラー（黄・スピリット・コスト5・漂精）
const DOLCE = "BS39-038" // 美食の妖精ドルチェ（黄・スピリット・コスト5・楽族・Lv2:2）
const PITAYA = "BS39-040" // 火龍果ピタージャ（黄・スピリット・コスト10・軽減Y4・漂精・Lv2:2）

const SOKU = "BS38-X03" // 乙の白騎士アルパイン・ビット（緑・スピリット・コスト4・軽減G3・【神速】）
const SOUL_SOKU = "BS38-RV010" // 星騎士ハーキュリーΩ（緑・スピリット・コスト7・軽減G3・【ソウル神速】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const VANILLA5 = "BS01-016" // スケルトン・ジョウ（赤・スピリット・コスト5）
const YELLOW_MAGIC = "BS02-109" // エンジェルボイス（黄・マジック・コスト5）
const ARMOR_GREEN = "BS02-045" // 装甲機竜ファーブニル（白・コスト6・Lv2(4コア)【装甲：赤/紫/緑】）
const EXHAUST_PREVENT = "BS18-014" // 紫・exhaustPreventByPay（自分の紫スピリットが相手スピリットの効果で疲労するときデッキ破棄で防ぐ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CROWN).name === "辛騎士クラウン・クレイン" && getCard(CROWN).cost === 5, "BS39-023確認")
    assert(getCard(HAMTAN).name === "ハムタン" && getCard(HAMTAN).family.includes("漂精"), "BS39-035確認")
    assert(getCard(CHINCHILLA).name === "壬の道化チンチラー" && getCard(CHINCHILLA).cost === 5, "BS39-037確認")
    assert(getCard(DOLCE).name === "美食の妖精ドルチェ" && getCard(DOLCE).cost === 5, "BS39-038確認")
    assert(getCard(PITAYA).name === "火龍果ピタージャ" && getCard(PITAYA).cost === 10, "BS39-040確認")
    assert(getCard(SOKU).cost === 4 && getCard(SOUL_SOKU).cost === 7, "神速・ソウル神速カード確認")
    assert(getCard(VANILLA).cost === 1 && getCard(VANILLA5).cost === 5, "バニラ確認")
    assert(getCard(YELLOW_MAGIC).type === "magic" && getCard(YELLOW_MAGIC).colors.includes("yellow"), "黄マジック確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function startAttackFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が通る（${err ?? ""}）`)
}

console.log("=== 1. N3 (field): BS39-023-e1 動く場面（アタックステップに【神速】召喚で相手疲労＋コスト軽減・Q6239） ===")
{
    const s = game("n3-crown-soku", true)
    const crown = putSpirit(s, "p1", CROWN, 3) // 緑シンボル1、Lv2
    const opp1 = putSpirit(s, "p2", VANILLA, 1) // コスト1
    const opp5 = putSpirit(s, "p2", VANILLA5, 1) // コスト5
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SOKU] // コスト4・緑軽減3
    s.players.p1.reserve = 1 // コスト4 - 5(疲労) = 0 + 乗せるコア1 = 1で召喚可能
    s.players.p1.soulCore = { zone: "removed" }

    startAttackFlash(s, "p2", oppAtk.instanceId)
    assert(s.isFlashTiming && s.priorityPlayer === "p1", "防御側 p1 にフラッシュ優先権がある")

    // 候補がいるのに preludeTargets を渡さないと強制のため断られ、盤面が変わらない
    const errMissing = handleAction(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    assert(errMissing !== null, "候補がいるのに未指定なら強制疲労のため断られる")
    assert(opp5.isRested === false && s.players.p1.hand.length === 1, "断られたとき盤面は変わらない")

    // AI はいちばんコストの高い回復状態の相手を選ぶ
    const aiMoves = enumerateLegalMoves(s, "p1").map((m) => m.action).filter((a) => a.type === "summon" && a.mode?.kind === "soku")
    assert(aiMoves.length > 0, "AI がクラウン・クレイン軽減込みの【神速】召喚手を列挙できる")
    const aiFirst = aiMoves[0]!
    assert(
        aiFirst.type === "summon" && aiFirst.preludeTargets?.[0]?.instanceIds[0] === opp5.instanceId,
        "AI は強制の疲労でいちばんコストの高い回復状態の相手を選ぶ",
    )

    const err = handleAction(s, "p1", {
        type: "summon",
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown.instanceId, instanceIds: [opp5.instanceId] }],
    })
    assert(err === null, `クラウン・クレイン軽減でリザーブ1でも【神速】召喚できる（${err ?? ""}）`)
    assert(s.pendingChoice === null, "選択の割り込みなしで完了する")
    assert(opp5.isRested === true && opp1.isRested === false, "選んだコスト5スピリットだけ疲労している")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOKU), "【神速】スピリットが召喚された")
    assert(s.players.p1.reserve === 0, "コスト0＋乗せるコア1だけリザーブから消費")
    assert(crown.cores === 3, "場のコアは使われていない")
}

console.log("=== 2. N3 (field): BS39-023-e1 動く場面（疲労済みを選ぶとコストが下がらない／相手がいなければ通常召喚） ===")
{
    // (a) すでに疲労している相手も選べるが、コストは下がらない
    const s = game("n3-crown-rested-pick", true)
    const crown = putSpirit(s, "p1", CROWN, 1) // 緑シンボル1
    const oppRested = putSpirit(s, "p2", VANILLA5, 1) // コスト5（疲労済み）
    oppRested.isRested = true
    const oppAtk = putSpirit(s, "p2", VANILLA, 1) // アタックで疲労済み
    s.players.p1.hand = [SOKU] // コスト4 - 緑1 = 3、乗せるコア1 → 合計4必要
    s.players.p1.reserve = 2 // 軽減0なので足りない
    s.players.p1.soulCore = { zone: "removed" }
    startAttackFlash(s, "p2", oppAtk.instanceId)

    const errShort = handleAction(s, "p1", {
        type: "summon",
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown.instanceId, instanceIds: [oppRested.instanceId] }],
    })
    assert(errShort !== null, "疲労済みの相手を選んでもコストは下がらず不足で断られる")
    assert(s.players.p1.hand.length === 1 && s.players.p1.reserve === 2, "断られたとき盤面は変わらない")

    // リザーブが通常コスト分（4）あれば疲労済みを選んでも召喚できる
    s.players.p1.reserve = 4
    const errOk = handleAction(s, "p1", {
        type: "summon",
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown.instanceId, instanceIds: [oppRested.instanceId] }],
    })
    assert(errOk === null, `疲労済みの相手を選んでも通常コストを払えば召喚できる（${errOk ?? ""}）`)
    assert(s.players.p1.reserve === 0, "軽減0のままコスト3＋コア1＝4を消費した")

    // (b) 相手スピリットが0体なら何も選ばず通常どおり召喚できる
    const s2 = game("n3-crown-no-opp", true)
    const crown2 = putSpirit(s2, "p1", CROWN, 1) // 緑シンボル1
    s2.players.p1.hand = [SOKU] // コスト4 - 緑1 = 3、コア1 → 4必要
    s2.players.p1.reserve = 4
    s2.players.p1.soulCore = { zone: "removed" }
    startAttackFlash(s2, "p1", crown2.instanceId) // 自分のアタックステップのフラッシュ（相手スピリット0体）
    // 優先権を p2→パス→p1 へ回す
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    const errNoOpp = handleAction(s2, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    assert(errNoOpp === null, `相手スピリットがいなければ preludeTargets なしで通常どおり【神速】召喚できる（${errNoOpp ?? ""}）`)
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === SOKU), "【神速】スピリットが召喚された")
}

console.log("=== 3. N3 (field): BS39-023-e1 動く場面（【ソウル神速】でも発動し、ソウルコアはトラッシュへ・Q6239/Q6240） ===")
{
    const s = game("n3-crown-soulsoku", true)
    const crown = putSpirit(s, "p1", CROWN, 1)
    const opp5 = putSpirit(s, "p2", VANILLA5, 1) // コスト5
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SOUL_SOKU] // コスト7・緑軽減3・【ソウル神速】
    s.players.p1.reserve = 2 // コスト7 - 緑1 - 疲労5 = 1（ソウルコアで支払い）＋乗せるコア1 = 2
    s.players.p1.soulCore = { zone: "reserve" }

    startAttackFlash(s, "p2", oppAtk.instanceId)
    const err = handleAction(s, "p1", {
        type: "summon",
        mode: { kind: "soulSoku" },
        handIndex: 0,
        level: 1,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown.instanceId, instanceIds: [opp5.instanceId] }],
    })
    assert(err === null, `【ソウル神速】でも召喚できる（${err ?? ""}）`)
    assert(opp5.isRested === true, "効果名に「神速」が入る【ソウル神速】でも相手が疲労する（Q6239）")
    assert((s.players.p1.soulCore.zone as string) === "trash", "【ソウル神速】のソウルコアはトラッシュに置かれる（Q6240）")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOUL_SOKU), "星騎士ハーキュリーΩが召喚された")
}

console.log("=== 4. N3 (field): BS39-023-e1 動かない場面（メインステップでは発動しない） ===")
{
    const s1 = game("n3-crown-main", true)
    putSpirit(s1, "p1", CROWN, 1)
    const opp5 = putSpirit(s1, "p2", VANILLA5, 1)
    s1.players.p1.hand = [SOKU] // コスト4・緑軽減1 → 実質3＋コア1＝4必要
    s1.players.p1.reserve = 2 // 軽減が無ければ足りない
    s1.phase = "main"
    const errMain = handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(errMain !== null, "メインステップではクラウン・クレインの軽減が効かず召喚不可")
    assert(opp5.isRested === false, "相手スピリットも疲労していない")
}

console.log("=== 4b. N3 (field): BS39-023-e1 装甲：緑は候補に残るが軽減0（払えなければ断られ盤面不変／払えば召喚可）＆ exhaustPreventByPay ===")
{
    const s = game("n3-crown-armor-green", true)
    const crown = putSpirit(s, "p1", CROWN, 1) // 緑シンボル1
    const armored = putSpirit(s, "p2", ARMOR_GREEN, 4) // Lv2【装甲：赤/紫/緑】・コスト6
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SOKU] // コスト4 - 緑1 = 3、乗せるコア1 → 通常4必要
    s.players.p1.reserve = 2 // 装甲で軽減0なら足りない
    s.players.p1.soulCore = { zone: "removed" }
    startAttackFlash(s, "p2", oppAtk.instanceId)

    const specs = summonPreludeSpecs(s, "p1", SOKU, { zone: "hand", index: -1 })
    assert(specs.length === 1 && specs[0]!.candidateIds.includes(armored.instanceId), "装甲持ちの相手は候補に残る")
    const target = [{ effectId: "BS39-023-e1", sourceInstanceId: crown.instanceId, instanceIds: [armored.instanceId] }]
    assert(summonPreludeReduction(s, "p1", SOKU, target, undefined, { zone: "hand", index: -1 }) === 0, "装甲：緑で疲労しない相手を選んでも軽減は0")

    const errShort = handleAction(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0, preludeTargets: target })
    assert(errShort !== null, "装甲持ちを選んで払えないときは断られる")
    assert(armored.isRested === false && s.players.p1.hand.length === 1 && s.players.p1.reserve === 2, "断られたとき盤面は変わらない")

    s.players.p1.reserve = 4
    const errOk = handleAction(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0, preludeTargets: target })
    assert(errOk === null, `装甲持ちを選んでも通常コストを払えば召喚できる（${errOk ?? ""}）`)
    assert(armored.isRested === false, "装甲：緑により相手は疲労していない")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOKU), "【神速】スピリットが召喚された")
    assert(s.players.p1.reserve === 0, "軽減0のままコスト3＋コア1＝4を消費した")

    // exhaustPreventByPay（BS18-014）：守る側（p2）に確認が出て、「支払わない」ならそのまま疲労させて召喚完了
    const s2 = game("n3-crown-exhaust-prevent", true)
    const crown2 = putSpirit(s2, "p1", CROWN, 1)
    const preventer = putSpirit(s2, "p2", EXHAUST_PREVENT, 1) // 紫・コスト4・exhaustPreventByPay
    const oppAtk2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [SOKU]
    s2.players.p1.reserve = 1
    s2.players.p1.soulCore = { zone: "removed" }
    startAttackFlash(s2, "p2", oppAtk2.instanceId)

    const errPrev = handleAction(s2, "p1", {
        type: "summon",
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown2.instanceId, instanceIds: [preventer.instanceId] }],
    })
    assert(errPrev === null, `exhaustPreventByPay 持ちを選んでも途中で壊れない（${errPrev ?? ""}）`)
    assert(s2.pendingChoice?.pid === "p2" && s2.pendingChoice.options?.includes("支払わない") === true, "守る側（p2）に疲労回避の確認が出る")
    assert(preventer.isRested === false && s2.players.p1.hand.length === 1, "確認中はまだ盤面を動かさない")
    const errDecline = handleAction(s2, "p2", { type: "resolveChoice", option: "支払わない" })
    assert(errDecline === null, `支払わないで召喚が続く（${errDecline ?? ""}）`)
    assert(s2.pendingChoice === null, "選択待ちが解消して完了する")
    assert(preventer.isRested === true && s2.players.p1.field.spirits.some((sp) => sp.cardId === SOKU), "防がなかったので疲労させて召喚完了")
}

console.log("=== 5. BS39-023-e2: クラウン・クレインのアタック時（Lv2でボイドからリザーブにコア2個） ===")
{
    const s = game("crown-e2", false)
    const crown = putSpirit(s, "p1", CROWN, 3) // Lv2
    const resBefore = s.players.p1.reserve
    startAttackFlash(s, "p1", crown.instanceId)
    assert(s.players.p1.reserve === resBefore + 2, "Lv2アタック時でリザーブが+2された")
}

console.log("=== 6. N3 (self): BS39-040-e1 動く場面（5体でコスト0・リザーブ払い・場のコア払い・AI不破壊） ===")
{
    // (a) 漂精5体破壊でコスト10→0（Q6258）。破壊した漂精のコアがリザーブへ戻るのでリザーブ0からでも乗せるコアを払える
    const s = game("n3-pitaya-5", true)
    const h = Array.from({ length: 5 }, () => putSpirit(s, "p1", HAMTAN, 1))
    s.players.p1.hand = [PITAYA] // コスト10
    s.players.p1.reserve = 0 // 破壊した5体のコア5個がリザーブへ戻り、うち1個を乗せるコアに使う
    s.players.p1.soulCore = { zone: "removed" }
    s.phase = "main"

    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-040-e1", instanceIds: h.map((x) => x.instanceId) }],
    })
    assert(err === null, `漂精5体破壊でコスト0召喚できる（${err ?? ""}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PITAYA), "ピタージャが召喚された")
    assert(s.players.p1.trashCards.filter((id) => id === HAMTAN).length === 5, "漂精5体が破壊されてトラッシュにある")
    assert(s.players.p1.reserve === 4, "破壊で戻った5コアから乗せるコア1個だけ使いリザーブ4")

    // (b) 場のコアで払う：漂精2体破壊(-4)＋残り漂精1体の黄シンボル(-1)＝実効コスト5。残った場のコアから3個＋リザーブ(破壊で戻った2個＋元1個)から払う
    const s2 = game("n3-pitaya-field-cores", true)
    const f1 = putSpirit(s2, "p1", HAMTAN, 1)
    const f2 = putSpirit(s2, "p1", HAMTAN, 1)
    const f3 = putSpirit(s2, "p1", HAMTAN, 4) // 場に残す漂精（4コア、うち3個をコスト支払いに使う）
    s2.players.p1.hand = [PITAYA]
    s2.players.p1.reserve = 1 // 元のリザーブ1 + 破壊返還2 = 3（残りコスト2＋乗せるコア1＝3）
    s2.players.p1.soulCore = { zone: "removed" }
    s2.phase = "main"

    // 破壊対象を支払い元に指定すると断られ、盤面が変わらない
    const errBadPay = handleAction(s2, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-040-e1", instanceIds: [f1.instanceId, f2.instanceId] }],
        paySources: [{ instanceId: f1.instanceId, count: 1 }],
    })
    assert(errBadPay !== null, "破壊する個体を支払い元に指定すると断られる")
    assert(s2.players.p1.field.spirits.length === 3 && s2.players.p1.hand.length === 1, "断られたとき盤面は変わらない")

    const errField = handleAction(s2, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-040-e1", instanceIds: [f1.instanceId, f2.instanceId] }],
        paySources: [{ instanceId: f3.instanceId, count: 3 }],
    })
    assert(errField === null, `場のコア指定＋破壊返還リザーブでピタージャを召喚できる（${errField ?? ""}）`)
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === PITAYA), "ピタージャが召喚された")
    assert(f3.cores === 1, "残した漂精から3コア支払って1コア残っている")
    assert(s2.players.p1.trashCards.filter((id) => id === HAMTAN).length === 2, "選んだ2体だけ破壊された")
    assert(s2.players.p1.reserve === 0, "リザーブ(元1+返還2)からコスト2＋乗せるコア1を消費")

    // (c) リザーブで払う＋AIは破壊しなくても払えるなら破壊しない
    const s3 = game("n3-pitaya-reserve-and-ai", true)
    putSpirit(s3, "p1", HAMTAN, 1) // 黄シンボル1 → コスト10 - 1 = 9、乗せるコア1 = 10
    s3.players.p1.hand = [PITAYA]
    s3.players.p1.reserve = 10
    s3.players.p1.soulCore = { zone: "removed" }
    s3.phase = "main"

    const aiPitaya = enumerateLegalMoves(s3, "p1").map((m) => m.action).filter((a) => a.type === "summon")
    assert(
        aiPitaya.length > 0 && aiPitaya.every((a) => a.type === "summon" && a.preludeTargets === undefined),
        "AI は漂精を破壊しなくても払えるなら破壊しない",
    )
    const errRes = handleAction(s3, "p1", { type: "summon", handIndex: 0 })
    assert(errRes === null, `0体指定（任意）でリザーブから通常召喚できる（${errRes ?? ""}）`)
    assert(s3.players.p1.trashCards.length === 0 && s3.players.p1.reserve === 0, "漂精を破壊せずリザーブ10で召喚した")
}

console.log("=== 7. N3 (self): BS39-040-e1 動かない場面（足りない数で断られ盤面不変／漂精以外は選べない） ===")
{
    // (a) 足りない数しか破壊せずコスト不足なら断られ、漂精も失われず盤面が一切変わらない
    const s1 = game("n3-pitaya-short", true)
    const h1 = putSpirit(s1, "p1", HAMTAN, 1)
    putSpirit(s1, "p1", HAMTAN, 1)
    s1.players.p1.hand = [PITAYA] // 1体破壊(-2)＋残り1体の軽減(-1)＝コスト7＋コア1＝8必要
    s1.players.p1.reserve = 2 // 返還1を足しても3で足りない
    s1.players.p1.soulCore = { zone: "removed" }
    s1.phase = "main"

    const errShort = handleAction(s1, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-040-e1", instanceIds: [h1.instanceId] }],
    })
    assert(errShort !== null, "破壊した数が足りず払えないときは断られる")
    assert(s1.players.p1.field.spirits.length === 2, "断られたとき漂精は破壊されず残っている")
    assert(s1.players.p1.trashCards.length === 0, "トラッシュにも送られていない")
    assert(s1.players.p1.hand.length === 1 && s1.players.p1.reserve === 2, "手札・リザーブも変わらない")

    // (b) 漂精でないスピリットは候補に入らず断られる
    const s2 = game("n3-pitaya-non-hyosei", true)
    const v1 = putSpirit(s2, "p1", VANILLA, 1) // 漂精ではない
    s2.players.p1.hand = [PITAYA]
    s2.players.p1.reserve = 10
    s2.phase = "main"

    const errNon = handleAction(s2, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-040-e1", instanceIds: [v1.instanceId] }],
    })
    assert(errNon !== null, "漂精でないスピリットを指定すると断られる")
    assert(s2.players.p1.field.spirits.length === 1 && s2.players.p1.hand.length === 1, "漂精でないスピリットも破壊されていない")
}

console.log("=== 7b. N3 (self): BS39-040-e1 『破壊時』に選択の出る漂精の破壊と、[ソウルコア]が載った漂精の破壊→支払い ===")
{
    // (a) 『破壊時』に選択の出る効果を持つ漂精（BS39-038 に一時的に漂精を付与）を破壊して召喚
    const dolceCard = getCard(DOLCE)
    dolceCard.family.push("漂精")
    try {
        const s = game("n3-pitaya-ondestroy-choice", true)
        const d1 = putSpirit(s, "p1", DOLCE, 1) // 破壊時にトラッシュの漂精を手札に戻す任意選択（e2）
        const h1 = putSpirit(s, "p1", HAMTAN, 1)
        const h2 = putSpirit(s, "p1", HAMTAN, 1)
        const h3 = putSpirit(s, "p1", HAMTAN, 1)
        const h4 = putSpirit(s, "p1", HAMTAN, 1)
        s.players.p1.trashCards = [HAMTAN, CHINCHILLA] // 破壊時効果で選ぶ漂精2枚（カード選択が出る）
        s.players.p1.hand = [PITAYA] // 5体破壊でコスト0＋コア1
        s.players.p1.reserve = 1
        s.players.p1.soulCore = { zone: "removed" }
        s.phase = "main"

        const err = handleAction(s, "p1", {
            type: "summon",
            handIndex: 0,
            preludeTargets: [{ effectId: "BS39-040-e1", instanceIds: [d1.instanceId, h1.instanceId, h2.instanceId, h3.instanceId, h4.instanceId] }],
        })
        assert(err === null, `破壊時選択ありの漂精を破壊して召喚開始できる（${err ?? ""}）`)
        assert(s.pendingChoice !== null, "破壊時効果の選択待ちが聞かれる")
        // 任意確認（option）→カード選択（card）の順に最後まで解決する
        for (let step = 0; step < 6 && s.pendingChoice !== null; step++) {
            const pc = s.pendingChoice
            if (pc.kind === "option") {
                assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }) === null, "破壊時効果の任意確認を通す")
            } else if (pc.kind === "card") {
                assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: 0 }) === null, "破壊時効果の対象カードを選ぶ")
            } else {
                break
            }
        }
        assert(s.pendingChoice === null, "破壊時効果と召喚のすべてが完了した")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PITAYA), "ピタージャが召喚されている")
        assert(s.players.p1.hand.includes(HAMTAN), "破壊時効果でトラッシュの漂精が手札に戻った")
    } finally {
        dolceCard.family.pop()
    }

    // (b) [ソウルコア]が載った漂精を破壊し、その[ソウルコア]も支払いに使う場面でコアの総数が変わらない
    const s2 = game("n3-pitaya-soulcore-return", true)
    const p1 = s2.players.p1
    const totalCores = () =>
        p1.reserve + p1.trashCores + p1.field.spirits.reduce((a, sp) => a + sp.cores, 0) + p1.field.nexuses.reduce((a, nx) => a + nx.cores, 0)
    const hSoul = putSpirit(s2, "p1", HAMTAN, 2) // 通常コア1＋ソウルコア1（計2）
    const hOther = putSpirit(s2, "p1", HAMTAN, 1) // 通常コア1
    p1.soulCore = { zone: "instance", instanceId: hSoul.instanceId }
    p1.hand = [PITAYA] // 2体破壊でコスト10 - 4 = 6（場0体なので軽減0）、乗せるコア1 → 合計7必要
    p1.reserve = 4 // 元4 + 破壊返還3（通常2＋ソウル1）＝ 7（ちょうど）
    s2.phase = "main"
    const coresBefore = totalCores()

    const errSoul = handleAction(s2, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-040-e1", instanceIds: [hSoul.instanceId, hOther.instanceId] }],
        paySoulCoreFromReserve: true,
    })
    assert(errSoul === null, `ソウルコア付き漂精を破壊してそのソウルコアも支払いに使える（${errSoul ?? ""}）`)
    assert(p1.field.spirits.some((sp) => sp.cardId === PITAYA), "ピタージャが召喚された")
    assert((p1.soulCore.zone as string) === "trash", "支払いに使ったソウルコアがトラッシュにある")
    assert(totalCores() === coresBefore, `コア総数が変わらない（前${coresBefore} / 後${totalCores()}）`)
    assert(assertSoulCoreConsistent(s2) === null, "ソウルコア整合性チェック通過")
}

console.log("=== 8. N6: BS39-037-e1 動く場面（相手スピリットをデッキ下→相手トラッシュから相手フィールドに無料召喚・相手がコア移動） ===")
{
    // (a) 非対話
    const s = game("n6-chinchilla-auto", false)
    const oppField = putSpirit(s, "p2", VANILLA, 2)
    s.players.p2.trashCards = [VANILLA5]
    s.players.p2.reserve = 3
    s.players.p1.hand = [CHINCHILLA]
    s.phase = "main"

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `チンチラー召喚が通る（${err ?? ""}）`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppField.instanceId), "相手の場のスピリットがデッキ下に戻った")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "デッキの一番下に戻っている")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA5), "相手トラッシュのスピリットが相手フィールドに召喚された（Q6255）")
    assert(s.players.p2.trashCards.length === 0, "相手トラッシュから移動している")

    // (b) 対話あり（p1がデッキ下対象と相手トラッシュのカードを選び、p2が置くコアを選ぶ）
    const s2 = game("n6-chinchilla-interactive", true)
    const oppA = putSpirit(s2, "p2", VANILLA, 2)
    s2.players.p2.trashCards = [VANILLA5, HAMTAN]
    s2.players.p2.reserve = 4
    s2.players.p1.hand = [CHINCHILLA]
    s2.phase = "main"

    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "対話モードでチンチラー召喚")
    // 任意効果の発揮確認（pay cost の対象選択または任意確認）
    if (s2.pendingChoice?.kind === "option") {
        assert(s2.pendingChoice.pid === "p1", "発動確認は p1")
        handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice.options![0]! })
    }
    if (s2.pendingChoice?.kind === "target") {
        assert(s2.pendingChoice.pid === "p1", "デッキ下に戻す対象選択は p1")
        handleAction(s2, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
    }
    assert(s2.pendingChoice?.kind === "card" && s2.pendingChoice.pid === "p1", "相手トラッシュから召喚するカード選択は p1")
    handleAction(s2, "p1", { type: "resolveChoice", cardIndex: 0 }) // VANILLA5 を選択
    assert(s2.pendingChoice?.pid === "p2", "召喚時に置くコアの移動は相手（p2）が選ぶ（Q26940）")
    if (s2.pendingChoice?.kind === "option") {
        handleAction(s2, "p2", { type: "resolveChoice", option: s2.pendingChoice.options![0]! })
    }
    assert(s2.pendingChoice === null, "すべて完了")
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA5), "p1が選んだ VANILLA5 が p2 の場に召喚された")
}

console.log("=== 9. N6: BS39-037-e1 動かない場面（相手フィールドにスピリットがいないとコストを払えず召喚されない） ===")
{
    const s = game("n6-chinchilla-no-opp", false)
    s.players.p2.trashCards = [VANILLA5]
    s.players.p1.hand = [CHINCHILLA]
    s.phase = "main"

    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "チンチラー召喚自体は通る")
    assert(s.players.p2.field.spirits.length === 0, "デッキ下に戻す相手スピリットがいないので召喚は起きない")
    assert(s.players.p2.trashCards.includes(VANILLA5), "相手トラッシュのカードは動いていない")
}

console.log("=== 10. F17: BS39-037-e2 動く場面（相手による破壊時／消滅時に黄のスピリットカード破棄で手札に戻る） ===")
{
    // (a) 相手による破壊時
    const s1 = game("f17-destroy", false)
    const chin1 = putSpirit(s1, "p1", CHINCHILLA, 1)
    s1.players.p1.hand = [HAMTAN] // 黄のスピリットカード
    destroySpirit(s1, "p1", chin1.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s1.players.p1.hand.includes(CHINCHILLA), "相手による破壊時、黄のスピリット破棄で手札に戻る")
    assert(s1.players.p1.trashCards.includes(HAMTAN), "コストにした黄のスピリットがトラッシュにある")

    // (b) 相手による消滅時
    const s2 = game("f17-vanish", false)
    putSpirit(s2, "p1", CHINCHILLA, 1)
    s2.players.p1.hand = [HAMTAN] // 黄のスピリットカード
    resolveAction(s2, "p2", null, { type: "removeCores", from: ["spirit"], side: "opponent", targets: 1, count: 1 }, undefined, ["purple"], "magic")
    assert(s2.players.p1.hand.includes(CHINCHILLA), "相手による消滅時でも黄のスピリット破棄で手札に戻る")
    assert(s2.players.p1.trashCards.includes(HAMTAN), "コストにした黄のスピリットがトラッシュにある")
}

console.log("=== 11. F17: BS39-037-e2 動かない場面（赤のスピリット・黄のマジック・自分による破壊） ===")
{
    // (a) 赤のスピリットしか手札にない → 発動しない
    const s1 = game("f17-wrong-color", false)
    const chin1 = putSpirit(s1, "p1", CHINCHILLA, 1)
    s1.players.p1.hand = [VANILLA] // 赤スピリット
    destroySpirit(s1, "p1", chin1.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s1.players.p1.hand.includes(CHINCHILLA) && s1.players.p1.trashCards.includes(CHINCHILLA), "赤スピリットではコストを払えずトラッシュへ")

    // (b) 黄のマジックしか手札にない → 発動しない
    const s2 = game("f17-yellow-magic", false)
    const chin2 = putSpirit(s2, "p1", CHINCHILLA, 1)
    s2.players.p1.hand = [YELLOW_MAGIC] // 黄マジック
    destroySpirit(s2, "p1", chin2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s2.players.p1.hand.includes(CHINCHILLA) && s2.players.p1.trashCards.includes(CHINCHILLA), "黄マジックではコストを払えずトラッシュへ")

    // (c) 自分による破壊 → 発動しない
    const s3 = game("f17-own-destroy", false)
    const chin3 = putSpirit(s3, "p1", CHINCHILLA, 1)
    s3.players.p1.hand = [HAMTAN]
    destroySpirit(s3, "p1", chin3.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!s3.players.p1.hand.includes(CHINCHILLA) && s3.players.p1.trashCards.includes(CHINCHILLA), "自分による破壊では発動しない")
}

console.log("=== 12. BS39-035 ハムタン: e1（相手コア除去の下限Lv1コスト）と e2（コスト3以下の相手アタック時ライフ+1） ===")
{
    const s = game("hamtan-e1-e2", false)
    const ham = putSpirit(s, "p1", HAMTAN, 1) // Lv1コスト1
    const oppLow = putSpirit(s, "p2", VANILLA, 1) // コスト1（3以下）
    const oppHigh = putSpirit(s, "p2", VANILLA5, 1) // コスト5（4以上）

    // e1: 相手によってLv1コスト(1)未満にならない
    resolveAction(s, "p2", null, { type: "removeCores", from: ["spirit"], side: "opponent", targets: 1, count: 1 }, undefined, ["purple"], "magic")
    assert(ham.cores === 1 && s.players.p1.field.spirits.some((sp) => sp.instanceId === ham.instanceId), "ハムタンのe1で相手によるコア除去でLv1コスト未満にならない")

    // e2: コスト3以下の相手スピリットがアタックするとライフ+1
    const lifeBefore = s.players.p1.life
    startAttackFlash(s, "p2", oppLow.instanceId)
    assert(s.players.p1.life === lifeBefore + 1, "コスト3以下の相手アタックでライフが+1された")

    // コスト5の相手スピリットのアタックでは増えない
    const s2 = game("hamtan-e2-high", false)
    putSpirit(s2, "p1", HAMTAN, 1)
    const oppH = putSpirit(s2, "p2", VANILLA5, 1)
    const lifeBefore2 = s2.players.p1.life
    startAttackFlash(s2, "p2", oppH.instanceId)
    assert(s2.players.p1.life === lifeBefore2, "コスト5の相手アタックではライフが増えない")
}

console.log("=== 13. BS39-038 美食の妖精ドルチェ: e1（召喚時）・e2（破壊時）・e3（Lv2フラッシュ） ===")
{
    // e1: 召喚時
    const s = game("dolce-all", false)
    s.players.p1.trashCards = [HAMTAN]
    s.players.p1.hand = [DOLCE]
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "ドルチェをLv2で召喚")
    assert(s.players.p1.hand.includes(HAMTAN), "e1: 召喚時でトラッシュの漂精を手札に戻した")

    // e3: Lv2フラッシュ（自分のアタックステップ、漂精1体を手札に戻してそのコスト以下の相手スピリット1体を手札に戻す）
    const dolce = s.players.p1.field.spirits.find((sp) => sp.cardId === DOLCE)!
    const ownHyosei = putSpirit(s, "p1", HAMTAN, 1) // コスト3の漂精
    const oppCost1 = putSpirit(s, "p2", VANILLA, 1) // コスト1（3以下）
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    startAttackFlash(s, "p1", attacker.instanceId)
    // フラッシュ優先権を攻撃側 p1 に回す（p2 パス）
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 がフラッシュパス")
    const errE3 = handleAction(s, "p1", { type: "activateAbility", instanceId: dolce.instanceId, effectId: "BS39-038-e3" })
    assert(errE3 === null, `e3: ドルチェのLv2フラッシュが発動する（${errE3 ?? ""}）`)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === ownHyosei.instanceId), "コストにした漂精が手札に戻った")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppCost1.instanceId), "コスト以下の相手スピリットが手札に戻った")

    // e2: 破壊時
    s.players.p1.trashCards = [CHINCHILLA] // 漂精
    destroySpirit(s, "p1", dolce.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.includes(CHINCHILLA), "e2: 破壊時でトラッシュの漂精を手札に戻した")
}

console.log("=== 14. BS39-040 火龍果ピタージャ: e2（アタック時回復）・e3（ブロック時回復） ===")
{
    // e2: Lv2アタック時（ターンに1回、トラッシュの漂精を手札に戻して回復）
    const s1 = game("pitaya-e2", false)
    const pit1 = putSpirit(s1, "p1", PITAYA, 2) // Lv2
    s1.players.p1.trashCards = [HAMTAN]
    startAttackFlash(s1, "p1", pit1.instanceId)
    assert(pit1.isRested === false, "e2: アタック時効果でピタージャが回復している")
    assert(s1.players.p1.hand.includes(HAMTAN), "e2: トラッシュの漂精が手札に戻っている")

    // e3: Lv2ブロック時（ターンに1回、トラッシュの漂精を手札に戻して回復）
    const s2 = game("pitaya-e3", false)
    const pit2 = putSpirit(s2, "p1", PITAYA, 2) // Lv2
    const oppAtk = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.trashCards = [HAMTAN]
    startAttackFlash(s2, "p2", oppAtk.instanceId)
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1 フラッシュパス")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2 フラッシュパス")
    assert(handleAction(s2, "p1", { type: "block", instanceId: pit2.instanceId }) === null, "ピタージャでブロック宣言")
    assert(pit2.isRested === false, "e3: ブロック時効果でピタージャが回復している")
    assert(s2.players.p1.hand.includes(HAMTAN), "e3: トラッシュの漂精が手札に戻っている")
}

console.log("part1798 完了")
