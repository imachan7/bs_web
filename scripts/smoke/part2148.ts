// smoke パート2148（BSC35 u11：F3435-16・F3435-17・F3435-18 と BSC35-015/020/027。docs/design/BSC3435_PLAN_basic.md）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { coreRemovalAllowed, costRemovalAllowedOn } from "../../server/src/logic/coreGate"

const C015 = "BSC35-015" // ［スターフェス］セイクレア・メトゥーム（黄・コスト6・詩姫）
const C020 = "BSC35-020" // ［スターフェス］セフィ・アリエス（黄・コスト6・CoZ12/衣装）
const C027 = "BSC35-027" // ［水瓶の踊り子］アクアエール・シオン（黄・コスト5・CoZ12/衣装）
const DIVA_SUMMON = "BSC31-004" // ［夏休み］ジークフリーダ（黄・コスト4・詩姫・召喚時あり）
const COZ12_C4 = "BSC33-027" // ［学園制服］レオナ・ライクブーム（黄・コスト4・CoZ12/衣装）
const ARMOR_Y = "BS50-038" // クリシュナーガ・ウンハッタル（白・コスト3・Lv1-2【重装甲：黄/青】）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（赤・コスト2・創界神ネクサス）
const NORMAL_NX = "BS01-098" // 燃えさかる戦場（赤・コスト3・通常ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C015).name === "［スターフェス］セイクレア・メトゥーム" && getCard(C015).cost === 6, "C015")
    assert(getCard(C020).name === "［スターフェス］セフィ・アリエス" && getCard(C020).cost === 6, "C020")
    assert(getCard(C027).name === "［水瓶の踊り子］アクアエール・シオン" && getCard(C027).cost === 5, "C027")
    assert(getCard(DIVA_SUMMON).name === "［夏休み］ジークフリーダ" && getCard(DIVA_SUMMON).family.includes("詩姫"), "DIVA_SUMMON")
    assert(getCard(COZ12_C4).name === "［学園制服］レオナ・ライクブーム" && getCard(COZ12_C4).cost === 4 && (getCard(COZ12_C4).team?.includes("CoZ12") ?? false), "COZ12_C4")
    assert(getCard(ARMOR_Y).name === "クリシュナーガ・ウンハッタル" && getCard(ARMOR_Y).effect.includes("【重装甲：黄/青】"), "ARMOR_Y")
    assert(getCard(GW_APOLLO).name === "創界神アポローン" && getCard(GW_APOLLO).nexusKind === "grandwalker", "GW_APOLLO")
    assert(getCard(NORMAL_NX).name === "燃えさかる戦場" && getCard(NORMAL_NX).type === "nexus", "NORMAL_NX")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 10 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 10 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 2): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1a. F3435-16 / BSC35-015-e1：デッキ下オープン→詩姫無償召喚（召喚時なし）＋deckFaceUp位置保持 ===")
{
    const s = game("015-e1-ok")
    const nx = putNexus(s, "p2", NORMAL_NX, 1)
    // デッキ上は非詩姫、デッキ下は召喚時効果（ネクサス戻し）を持つ詩姫
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, DIVA_SUMMON]
    s.players.p1.deckFaceUp = [0, 2, 4]
    const me = putSpirit(s, "p1", C015, 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DIVA_SUMMON), "デッキ下の詩姫が無償召喚される")
    assert(s.players.p1.deck.length === 4 && s.players.p1.deck[0] === VANILLA, "デッキ下から1枚抜かれ上は残る")
    assert(JSON.stringify(s.players.p1.deckFaceUp) === JSON.stringify([0, 2]), "deckFaceUp の上の位置がずれず、抜かれた末尾の印だけ消える")
    assert(s.players.p2.field.nexuses.some((n) => n.instanceId === nx.instanceId), "召喚時効果は発揮されない（ネクサスが残る）")
}

console.log("=== 1b. F3435-16 / BSC35-015-e1：デッキ下が非詩姫なら召喚されず手札へ（デッキ上に詩姫がいても開かない） ===")
{
    const s = game("015-e1-nomatch")
    s.players.p1.deck = [DIVA_SUMMON, VANILLA, VANILLA]
    const handBefore = s.players.p1.hand.length
    const me = putSpirit(s, "p1", C015, 1)
    fireSummonTrigger(s, "p1", me)
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === DIVA_SUMMON), "デッキ上の詩姫はオープンされず召喚されない")
    assert(s.players.p1.hand.length === handBefore + 1 && s.players.p1.hand[s.players.p1.hand.length - 1] === VANILLA, "デッキ下の非詩姫が手札に加わる")
    assert(s.players.p1.deck[0] === DIVA_SUMMON, "デッキ上のカードはそのまま残る")
}

console.log("=== 1c. F3435-16 / BSC35-015-e1：任意を断る／対話でオープン後に召喚を断って手札に加える ===")
{
    // オープン自体を断る
    const s1 = game("015-e1-decline", true)
    s1.players.p1.deck = [VANILLA, DIVA_SUMMON]
    const handBefore = s1.players.p1.hand.length
    const me1 = putSpirit(s1, "p1", C015, 1)
    fireSummonTrigger(s1, "p1", me1)
    assert(s1.pendingChoice !== null, "任意召喚時効果の確認が出る")
    const r1 = handleAction(s1, "p1", { type: "resolveChoice" })
    assert(r1 === null, `任意を断れる: ${r1 ?? ""}`)
    assert(s1.players.p1.deck.length === 2 && s1.players.p1.hand.length === handBefore, "断ったらオープンも手札追加もしない")

    // オープンは承諾し、召喚を断って手札に加える
    const s2 = game("015-e1-skip-summon", true)
    s2.players.p1.deck = [VANILLA, DIVA_SUMMON]
    const hand2Before = s2.players.p1.hand.length
    const me2 = putSpirit(s2, "p1", C015, 1)
    fireSummonTrigger(s2, "p1", me2)
    assert(s2.pendingChoice !== null, "オープン確認が出る")
    const acceptOpt = s2.pendingChoice!.options?.[0]
    const r2a = handleAction(s2, "p1", acceptOpt !== undefined ? { type: "resolveChoice", option: acceptOpt } : { type: "resolveChoice", instanceId: me2.instanceId })
    assert(r2a === null, `オープンを承諾できる: ${r2a ?? ""}`)
    assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "card", `召喚するか選ぶ待ちになる: ${s2.pendingChoice?.kind ?? "null"}`)
    const r2b = handleAction(s2, "p1", { type: "resolveChoice" })
    assert(r2b === null, `召喚を断れる: ${r2b ?? ""}`)
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === DIVA_SUMMON), "召喚を断ったので場に出ない")
    assert(s2.players.p1.hand.length === hand2Before + 1 && s2.players.p1.hand[s2.players.p1.hand.length - 1] === DIVA_SUMMON, "残ったカードが手札に加わる")
}

console.log("=== 1d. BSC35-015-e2：Lv2-3アタック時BP-5000＆BP0破壊／Lv1不発／BP5000超は破壊されない ===")
{
    // Lv2でBP3000を破壊
    const s1 = game("015-e2-destroy")
    const me1 = putSpirit(s1, "p1", C015, 2)
    const foeLow = putSpirit(s1, "p2", VANILLA, 1) // BP1000
    fireTrigger(s1, "p1", me1, "onAttack")
    assert(!s1.players.p2.field.spirits.some((sp) => sp.instanceId === foeLow.instanceId), "BP0になった相手スピリットが破壊される")

    // Lv2でBP7000（C015 Lv2）はBP2000になり破壊されない
    const s2 = game("015-e2-survive")
    const me2 = putSpirit(s2, "p1", C015, 2)
    const foeHigh = putSpirit(s2, "p2", C015, 2) // BP7000
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === foeHigh.instanceId), "BP0にならないスピリットは破壊されない")
    assert(effectiveBp(s2, "p2", foeHigh) === 2000, "BP-5000されている")

    // Lv1では発揮しない
    const s3 = game("015-e2-lv1")
    const me3 = putSpirit(s3, "p1", C015, 1)
    const foe3 = putSpirit(s3, "p2", VANILLA, 1)
    fireTrigger(s3, "p1", me3, "onAttack")
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === foe3.instanceId), "Lv1ではアタック時効果が発揮しない")
}

console.log("=== 2a. BSC35-020-e1：バースト（モード1＝疲労状態の相手スピリット2体をデッキ下へ＋召喚） ===")
{
    const s = game("020-e1-mode1")
    placeBurst(s, "p1", C020)
    putSpirit(s, "p1", VANILLA, 1)
    const foeRest1 = putSpirit(s, "p2", VANILLA, 1)
    const foeRest2 = putSpirit(s, "p2", VANILLA, 1)
    const foeReady = putSpirit(s, "p2", VANILLA, 1)
    foeRest1.isRested = true
    foeRest2.isRested = true
    const p2DeckBefore = s.players.p2.deck.length
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C020), "バースト効果発揮後にBSC35-020が召喚される")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === foeRest1.instanceId || sp.instanceId === foeRest2.instanceId), "疲労状態の相手2体がデッキ下に戻る")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === foeReady.instanceId), "回復状態の相手スピリットは戻らない")
    assert(s.players.p2.deck.length === p2DeckBefore + 2, "相手のデッキが2枚増えている")
}

console.log("=== 2b. BSC35-020-e1：バースト（対話でモード2＝系統：「衣装」2体回復・非衣装は回復しない＋召喚） ===")
{
    const s = game("020-e1-mode2", true)
    placeBurst(s, "p1", C020)
    const ownVictim = putSpirit(s, "p1", VANILLA, 1)
    const costume1 = putSpirit(s, "p1", COZ12_C4, 1)
    const costume2 = putSpirit(s, "p1", C027, 1)
    const nonCostume = putSpirit(s, "p1", VANILLA, 1)
    costume1.isRested = true
    costume2.isRested = true
    nonCostume.isRested = true
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "spirit")
    // p2 が破壊対象に ownVictim を選ぶ
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "破壊対象の選択が出る")
    assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: ownVictim.instanceId }) === null, "破壊対象を選ぶ")
    // バースト発動確認
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "バースト発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "バースト発動を承諾")
    // モード選択（2番目＝系統：「衣装」回復）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "モード選択が出る")
    const mode2 = s.pendingChoice!.options!.find((o) => o.includes("衣装"))!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: mode2 }) === null, "モード2を選択")
    // 回復対象・召喚確認など残りの選択を完了させる
    while (s.pendingChoice !== null) {
        if (s.pendingChoice.kind === "target") {
            assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! }) === null, "対象選択")
        } else if (s.pendingChoice.kind === "option") {
            assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "選択肢応答")
        } else {
            break
        }
    }
    assert(!costume1.isRested && !costume2.isRested, "系統：「衣装」の自分のスピリット2体が回復する")
    assert(nonCostume.isRested, "系統：「衣装」でないスピリットは回復しない")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C020), "効果発揮後にBSC35-020が召喚される")
}

console.log("=== 2c. F3435-17 / BSC35-020-e2：Lv3自分のアタックステップで両陣営スピリット・通常ネクサスの通常コア保護（ソウルコアは可） ===")
{
    const s = game("020-e2-protect")
    s.turnPlayer = "p1"
    s.phase = "attack"
    putSpirit(s, "p1", C020, 3) // Lv3
    const p1Sp = putSpirit(s, "p1", VANILLA, 3)
    const p2Sp = putSpirit(s, "p2", VANILLA, 3)
    const p1Nx = putNexus(s, "p1", NORMAL_NX, 2)
    const p2Nx = putNexus(s, "p2", NORMAL_NX, 2)
    // p2Sp にソウルコアを載せる（通常コア2＋ソウルコア1）
    s.players.p2.soulCore = { zone: "instance", instanceId: p2Sp.instanceId }

    // 効果による取り除き（スピリット・通常ネクサス両陣営とも通常コア不可）
    resolveAction(s, "p1", null, { type: "removeCores", side: "opponent", from: ["nexus"], to: "reserve", target: "all", count: 1 })
    assert(p2Nx.cores === 2, "相手通常ネクサスの通常コアが効果で取り除けない")
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["nexus"], to: "reserve", target: "all", count: 1 })
    assert(p1Nx.cores === 2, "自分通常ネクサスの通常コアも効果で取り除けない")
    resolveAction(s, "p1", null, { type: "removeCores", side: "own", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    assert(p1Sp.cores === 3, "自分の効果でも自分のスピリットの通常コアを取り除けない")

    // コスト支払い・移動（Q12373・Q12375）
    assert(costRemovalAllowedOn(s, "p1", p1Sp) === 0, "自分スピリットの通常コアをコスト支払いに使えない")
    assert(costRemovalAllowedOn(s, "p1", p1Nx) === 0, "自分通常ネクサスの通常コアをコスト支払いに使えない")
    assert(costRemovalAllowedOn(s, "p2", p2Nx) === 0, "相手通常ネクサスの通常コアもコスト支払いに使えない")
    assert(coreRemovalAllowed(s, { ownerPid: "p1", target: p1Sp, amount: 1, cause: "player", actorPid: "p1", soulMode: "normalOnly" }) === 0, "通常移動・入替も通常コアは不可")

    // ソウルコアは取り除ける
    assert(coreRemovalAllowed(s, { ownerPid: "p2", target: p2Sp, amount: 1, cause: "effect", actorPid: "p1", soulMode: "soulOnly" }) === 1, "[ソウルコア]は取り除ける")
    assert(costRemovalAllowedOn(s, "p2", p2Sp) === 1, "p2Sp は[ソウルコア]1個だけコスト支払いに使える")
}

console.log("=== 2d. F3435-17 / BSC35-020-e2：動かない場面（重装甲：黄・創界神ネクサス・破壊時リザーブ・Lv2以下・相手アタック） ===")
{
    const s = game("020-e2-bypass")
    s.turnPlayer = "p1"
    s.phase = "attack"
    const ari = putSpirit(s, "p1", C020, 3) // Lv3
    const p2Armor = putSpirit(s, "p2", ARMOR_Y, 2) // 【重装甲：黄/青】
    const p2Normal = putSpirit(s, "p2", VANILLA, 2)
    const p2Gw = putNexus(s, "p2", GW_APOLLO, 3) // 創界神ネクサス

    // Q12374：【重装甲：黄】を持つ相手のスピリットの通常コアは取り除ける
    assert(coreRemovalAllowed(s, { ownerPid: "p2", target: p2Armor, amount: 2, cause: "effect", actorPid: "p1", soulMode: "normalOnly" }) === 2, "【重装甲：黄】持ちは保護を受けず通常コアを取り除ける")
    assert(costRemovalAllowedOn(s, "p2", p2Armor) === 2, "【重装甲：黄】持ちは支払いも可")

    // Q12373：創界神ネクサスは対象外（coresProtected の対象に含まれない）
    assert(s.players.p2.field.grandwalkers.some((g) => g.instanceId === p2Gw.instanceId), "創界神は grandwalkers ゾーンにある")

    // Q12376：破壊されたスピリットのコアは通常通りリザーブへ置かれる
    const p2ResBefore = s.players.p2.reserve
    destroySpirit(s, "p2", p2Normal.instanceId, "destroy")
    assert(s.players.p2.reserve === p2ResBefore + 2, "破壊に伴うコアのリザーブ行きは止まらない")

    // Lv2以下では止まらない
    const p2Nx = putNexus(s, "p2", NORMAL_NX, 2)
    ari.cores = 2
    refreshLevelAsOverrides(s)
    assert(costRemovalAllowedOn(s, "p2", p2Nx) === 2, "Lv2以下では保護しない")

    // Lv3に戻し、相手のアタックステップでは止まらない
    ari.cores = 3
    refreshLevelAsOverrides(s)
    s.turnPlayer = "p2"
    assert(costRemovalAllowedOn(s, "p2", p2Nx) === 2, "相手のアタックステップでは保護しない")
}

console.log("=== 3a. BSC35-027-e1：バウンス耐性（CoZ12かつコスト5以上／片方だけ満たす2場面は戻る） ===")
{
    const s = game("027-e1")
    const shion = putSpirit(s, "p1", C027, 1) // コスト5・CoZ12（両方満たす）
    const cozLow = putSpirit(s, "p1", COZ12_C4, 1) // コスト4・CoZ12（片方だけ①）
    // COZ12_C4 自身が持つプリティアニマルズ向けバウンス耐性を無効化し、BSC35-027-e1 だけで判定する
    cozLow.negatedDuringAction = true
    const highNonCoz = putSpirit(s, "p1", C015, 1) // コスト6・非CoZ12（片方だけ②）

    // 相手効果で手札戻し
    resolveAction(s, "p2", null, { type: "return", to: "hand", all: true })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === shion.instanceId), "CoZ12かつコスト5以上は手札に戻らない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === cozLow.instanceId), "CoZ12でもコスト4以下は手札に戻る")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === highNonCoz.instanceId), "コスト5以上でも非CoZ12は手札に戻る")

    // 相手効果でデッキ戻し
    resolveAction(s, "p2", null, { type: "return", to: "deckBottom", all: true })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === shion.instanceId), "CoZ12かつコスト5以上はデッキにも戻らない")
}

console.log("=== 3b. F3435-18 / BSC35-027-e2：相手リフレッシュでCoZ12体数分戻せない（上限4・複数発生源は合計） ===")
{
    // 1体（Lv3）＋CoZ12が2体＝計3体 → 相手トラッシュ5個のうち3個戻せず2個だけ戻る
    const s1 = game("027-e2-3")
    putSpirit(s1, "p1", C027, 3)
    putSpirit(s1, "p1", COZ12_C4, 1)
    putSpirit(s1, "p1", C020, 1)
    s1.turnPlayer = "p2"
    s1.players.p2.trashCores = 5
    s1.players.p2.reserve = 0
    runTurnStart(s1)
    assert(s1.players.p2.trashCores === 3 && s1.players.p2.reserve === 3, `計3体→3個戻せず2個戻る（＋コアステップ1個＝3個）: trash=${s1.players.p2.trashCores} res=${s1.players.p2.reserve}`)

    // 上限4個（CoZ12が5体いても1つの発生源につき最大4個）
    const s2 = game("027-e2-cap4")
    putSpirit(s2, "p1", C027, 3)
    putSpirit(s2, "p1", COZ12_C4, 1)
    putSpirit(s2, "p1", COZ12_C4, 1)
    putSpirit(s2, "p1", C020, 1)
    putSpirit(s2, "p1", C020, 1)
    s2.turnPlayer = "p2"
    s2.players.p2.trashCores = 6
    s2.players.p2.reserve = 0
    runTurnStart(s2)
    assert(s2.players.p2.trashCores === 4, `5体でも上限4個までしか止めない: trash=${s2.players.p2.trashCores}`)

    // Q12386：Lv3のBSC35-027が2体＋他CoZ12が1体＝計3体×発生源2体＝合計6個戻せない
    const s3 = game("027-e2-stack")
    putSpirit(s3, "p1", C027, 3)
    putSpirit(s3, "p1", C027, 3)
    putSpirit(s3, "p1", COZ12_C4, 1)
    s3.turnPlayer = "p2"
    s3.players.p2.trashCores = 8
    s3.players.p2.reserve = 0
    runTurnStart(s3)
    assert(s3.players.p2.trashCores === 6, `発生源2体×3体＝6個戻せない: trash=${s3.players.p2.trashCores}`)
}

console.log("=== 3c. F3435-18 / BSC35-027-e2：動かない場面（Lv2以下／自分リフレッシュ／メインステップの効果戻し Q12385） ===")
{
    // Lv2以下では止まらない
    const s1 = game("027-e2-lv2")
    putSpirit(s1, "p1", C027, 2) // Lv2
    s1.turnPlayer = "p2"
    s1.players.p2.trashCores = 4
    s1.players.p2.reserve = 0
    runTurnStart(s1)
    assert(s1.players.p2.trashCores === 0, `Lv2では全個戻る: trash=${s1.players.p2.trashCores}`)

    // 自分のリフレッシュステップでは止まらない
    const s2 = game("027-e2-own")
    putSpirit(s2, "p1", C027, 3)
    s2.turnPlayer = "p1"
    s2.players.p1.trashCores = 4
    s2.players.p1.reserve = 0
    runTurnStart(s2)
    assert(s2.players.p1.trashCores === 0, `自分のリフレッシュでは全個戻る: trash=${s2.players.p1.trashCores}`)

    // Q12385：相手のメインステップに効果でトラッシュからリザーブへ戻すのは止めない
    const s3 = game("027-e2-effect")
    putSpirit(s3, "p1", C027, 3)
    s3.turnPlayer = "p2"
    s3.phase = "main"
    s3.players.p2.trashCores = 3
    s3.players.p2.reserve = 0
    resolveAction(s3, "p2", null, { type: "removeCores", side: "own", from: ["trash"], to: "reserve", count: 3 })
    assert(s3.players.p2.trashCores === 0 && s3.players.p2.reserve === 3, "メインステップの効果による戻しは止めない")
}

console.log("すべてのチェックに合格しました 🎉（part2148）")
