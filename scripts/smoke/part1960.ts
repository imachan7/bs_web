// smoke パート1960（CB01 u01：赤・紫 24枚のカード効果・不発条件・選択再開の確認）
import { instHasColor } from "../../shared/rules/level"
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const C001 = "CB01-001" // 友好巨鳥リドリアス（赤・コスト1・バニラ）
const C002 = "CB01-002" // 宇宙恐竜ハイパーゼットン（コクーン）（赤・コスト2）
const C003 = "CB01-003" // 風ノ魔王獣マガバッサー（赤・コスト3）
const C004 = "CB01-004" // 宇宙怪獣ベムラー（赤・コスト3・バニラ）
const C006 = "CB01-006" // 火ノ魔王獣マガパンドン（赤・コスト4）
const C007 = "CB01-007" // 宇宙恐竜ハイパーゼットン（ギガント）（赤・コスト5）
const C009 = "CB01-009" // 土ノ魔王獣マガグランドキング（赤・コスト5）
const C010 = "CB01-010" // 円盤生物ノーバ（赤・コスト5）
const C012 = "CB01-012" // 大魔王獣マガオロチ（赤・コスト6）
const C013 = "CB01-013" // 光ノ魔王獣マガゼットン（赤・コスト7）
const C057 = "CB01-057" // コラプサーオーラ（赤・マジック・コスト4）
const C058 = "CB01-058" // マガタノ迅雷（赤・マジック・コスト4）
const CX02 = "CB01-X02" // 滅亡の邪神ハイパーゼットン（イマーゴ）（赤・コスト12）
const C016 = "CB01-016" // 分身宇宙人ガッツ星人ドッペル（紫・コスト2）
const C017 = "CB01-017" // 誘拐怪人ケムール人（紫・コスト3・バニラ）
const C018 = "CB01-018" // 極悪宇宙人テンペラー星人バチスタ（紫・コスト3）
const C019 = "CB01-019" // 地獄星人ヒッポリト星人カリスト（紫・コスト4）
const C020 = "CB01-020" // 触角宇宙人バット星人（紫・コスト5）
const C021 = "CB01-021" // ダークルギエル（紫・コスト6）
const C022 = "CB01-022" // 炎魔戦士キリエロイドII（紫・コスト6）
const C023 = "CB01-023" // 暗黒宇宙大皇帝エンペラ星人（紫・コスト7）
const C024 = "CB01-024" // 百体怪獣ベリュドラ（紫・コスト8）
const C053 = "CB01-053" // 宝石になった都市（紫・ネクサス・コスト4）
const C059 = "CB01-059" // デスシウム光線（紫・マジック・コスト4）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・コスト3）
const BELIAL = "BSC24-X03" // ウルトラマンベリアル（紫・スピリット・コスト8）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C001).name === "友好巨鳥リドリアス" && getCard(C001).effects.length === 0, "CB01-001")
    assert(getCard(C002).name === "宇宙恐竜ハイパーゼットン（コクーン）", "CB01-002")
    assert(getCard(C003).name === "風ノ魔王獣マガバッサー", "CB01-003")
    assert(getCard(C004).name === "宇宙怪獣ベムラー" && getCard(C004).effects.length === 0, "CB01-004")
    assert(getCard(C006).name === "火ノ魔王獣マガパンドン", "CB01-006")
    assert(getCard(C007).name === "宇宙恐竜ハイパーゼットン（ギガント）", "CB01-007")
    assert(getCard(C009).name === "土ノ魔王獣マガグランドキング", "CB01-009")
    assert(getCard(C010).name === "円盤生物ノーバ", "CB01-010")
    assert(getCard(C012).name === "大魔王獣マガオロチ", "CB01-012")
    assert(getCard(C013).name === "光ノ魔王獣マガゼットン", "CB01-013")
    assert(getCard(C057).name === "コラプサーオーラ" && getCard(C057).type === "magic", "CB01-057")
    assert(getCard(C058).name === "マガタノ迅雷" && getCard(C058).type === "magic", "CB01-058")
    assert(getCard(CX02).name === "滅亡の邪神ハイパーゼットン（イマーゴ）", "CB01-X02")
    assert(getCard(C016).name === "分身宇宙人ガッツ星人ドッペル", "CB01-016")
    assert(getCard(C017).name === "誘拐怪人ケムール人" && getCard(C017).effects.length === 0, "CB01-017")
    assert(getCard(C018).name === "極悪宇宙人テンペラー星人バチスタ", "CB01-018")
    assert(getCard(C019).name === "地獄星人ヒッポリト星人カリスト", "CB01-019")
    assert(getCard(C020).name === "触角宇宙人バット星人", "CB01-020")
    assert(getCard(C021).name === "ダークルギエル", "CB01-021")
    assert(getCard(C022).name === "炎魔戦士キリエロイドII", "CB01-022")
    assert(getCard(C023).name === "暗黒宇宙大皇帝エンペラ星人", "CB01-023")
    assert(getCard(C024).name === "百体怪獣ベリュドラ", "CB01-024")
    assert(getCard(C053).name === "宝石になった都市" && getCard(C053).type === "nexus", "CB01-053")
    assert(getCard(C059).name === "デスシウム光線" && getCard(C059).type === "magic", "CB01-059")
    assert(getCard(ULT).type === "ultimate" && getCard(BRAVE).type === "brave", "ULT/BRAVE")
    assert(getCard(BELIAL).name === "ウルトラマンベリアル", "BELIAL")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    while (s.isFlashTiming) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err) break
    }
}

console.log("=== 1. CB01-002 コクーン（アタック不可・相手破壊耐性・ゼットン召喚時赤シンボル+2） ===")
{
    const s = game("cb01-002")
    const cocoon = put(s, "p1", C002, 1)
    assert(effectiveCost(s, "p1", getCard(C013), false, [], false, true) === 4, "002: ゼットンは赤シンボル+2でコスト4")
    assert(effectiveCost(s, "p1", getCard(C006), false, [], false, true) === 3, "002: ゼットン以外は+2なし")
    assert(effectiveCost(s, "p1", getCard(C013), false, [], false, false) === 6, "002: 手札以外は+2なし")

    handleAction(s, "p1", { type: "nextPhase" })
    assert(effectiveCost(s, "p1", getCard(C013), false, [], false, true) === 6, "002: アタックステップ中は+2なし")
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: cocoon.instanceId })
    assert(atkErr !== null, "002: アタックできない")

    const s2 = game("cb01-002-imm")
    const cocoon2 = put(s2, "p2", C002, 1) // BP5000
    const nova = put(s2, "p1", C010, 1) // アタック時BP6000以下破壊
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: nova.instanceId })
    assert(s2.players.p2.field.spirits.some(sp => sp.instanceId === cocoon2.instanceId), "002: 相手の効果で破壊されない")
}

console.log("=== 2. CB01-003 マガバッサー（アタック時1ドロー） ===")
{
    const s = game("cb01-003")
    const mb = put(s, "p1", C003, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: mb.instanceId })
    assert(s.players.p1.hand.length === 1, "003: アタック時1ドロー")
}

console.log("=== 3. CB01-006 マガパンドン（Lv2/3アタック時BP10000以下破壊） ===")
{
    const s1 = game("cb01-006-lv1")
    const mp1 = put(s1, "p1", C006, 1) // Lv1
    const opp1 = put(s1, "p2", C004, 3) // BP10000
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: mp1.instanceId })
    assert(s1.players.p2.field.spirits.some(sp => sp.instanceId === opp1.instanceId), "006: Lv1では不発")

    const s2 = game("cb01-006-lv2")
    const mp2 = put(s2, "p1", C006, 4) // Lv2
    const opp2 = put(s2, "p2", C004, 3) // BP10000
    const oppBig = put(s2, "p2", C012, 5) // BP12000
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: mp2.instanceId })
    assert(!s2.players.p2.field.spirits.some(sp => sp.instanceId === opp2.instanceId), "006: Lv2でBP10000を破壊")
    assert(s2.players.p2.field.spirits.some(sp => sp.instanceId === oppBig.instanceId), "006: BP12000は破壊されない")
}

console.log("=== 4. CB01-007 ギガント（バトル破壊時2ドロー／Lv3ライフ減少時自壊→イマーゴ無償召喚） ===")
{
    // e1: BP比べで相手だけ破壊→2ドロー
    const s1 = game("cb01-007-win")
    const gig = put(s1, "p1", C007, 1) // Lv1 BP6000
    const opp = put(s1, "p2", C001, 1) // BP3000
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: gig.instanceId })
    declareBlock(s1, "p2", opp.instanceId)
    closeFlash(s1)
    assert(s1.players.p1.hand.length === 2, "007-e1: バトル勝利で2ドロー")

    // e2: Lv3 ライフ減少→自壊してイマーゴ無償召喚
    const s2 = game("cb01-007-imago")
    const gig2 = put(s2, "p1", C007, 4) // Lv3
    s2.players.p1.hand = [CX02]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: gig2.instanceId })
    closeFlash(s2)
    takeLifeAndResolve(s2, "p2")
    assert(!s2.players.p1.field.spirits.some(sp => sp.instanceId === gig2.instanceId), "007-e2: ギガント自壊")
    assert(s2.players.p1.field.spirits.some(sp => sp.cardId === CX02), "007-e2: イマーゴ無償召喚")

    // e2 負のケース: 手札にイマーゴがない→コスト不払いで自壊しない
    const s3 = game("cb01-007-nohand")
    const gig3 = put(s3, "p1", C007, 4) // Lv3
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: gig3.instanceId })
    closeFlash(s3)
    takeLifeAndResolve(s3, "p2")
    assert(s3.players.p1.field.spirits.some(sp => sp.instanceId === gig3.instanceId), "007-e2: イマーゴ無しなら自壊しない")

    // e2 負のケース: Lv2では不発
    const s4 = game("cb01-007-lv2")
    const gig4 = put(s4, "p1", C007, 3) // Lv2
    s4.players.p1.hand = [CX02]
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: gig4.instanceId })
    closeFlash(s4)
    takeLifeAndResolve(s4, "p2")
    assert(s4.players.p1.field.spirits.some(sp => sp.instanceId === gig4.instanceId), "007-e2: Lv2は不発")

    // e2 任意断り（interactiveTargets: true）
    const s5 = game("cb01-007-decline", true)
    const gig5 = put(s5, "p1", C007, 4) // Lv3
    s5.players.p1.hand = [CX02]
    handleAction(s5, "p1", { type: "nextPhase" })
    handleAction(s5, "p1", { type: "attack", instanceId: gig5.instanceId })
    closeFlash(s5)
    takeLifeAndResolve(s5, "p2")
    assert(s5.pendingChoice !== undefined, "007-e2: interactive時は選択待ち")
    handleAction(s5, "p1", { type: "resolveChoice" })
    assert(s5.players.p1.field.spirits.some(sp => sp.instanceId === gig5.instanceId), "007-e2: 断ると自壊しない")
    assert(s5.players.p1.hand.includes(CX02), "007-e2: 断るとイマーゴは手札のまま")
}

console.log("=== 5. CB01-009 マガグランドキング（SC時魔王獣BP+5000・Lv2/3ネクサス2破壊） ===")
{
    const s = game("cb01-009")
    const gk = put(s, "p1", C009, 3) // Lv2 BP7000
    const mb = put(s, "p1", C003, 1) // 魔王獣 Lv1 BP2000
    const non = put(s, "p1", C001, 1) // 非魔王獣 Lv1 BP3000
    gk.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: gk.instanceId }
    putNexus(s, "p2", C053, 0)
    putNexus(s, "p2", C053, 0)

    assert(effectiveBp(s, "p1", gk) === 7000, "009-e1: メインステップ中は+5000なし")
    handleAction(s, "p1", { type: "nextPhase" })
    assert(effectiveBp(s, "p1", gk) === 12000, "009-e1: アタックステップ＋SCで自身+5000")
    assert(effectiveBp(s, "p1", mb) === 7000, "009-e1: 他の魔王獣も+5000")
    assert(effectiveBp(s, "p1", non) === 3000, "009-e1: 非魔王獣は+5000なし")

    delete gk.soulCoreOn
    s.players.p1.soulCore = { zone: "reserve" }
    assert(effectiveBp(s, "p1", gk) === 7000, "009-e1: SC無しで+5000解除")
    gk.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: gk.instanceId }

    handleAction(s, "p1", { type: "attack", instanceId: gk.instanceId })
    assert(s.players.p2.field.nexuses.length === 0, "009-e2: Lv2アタック時ネクサス2つ破壊")

    const s2 = game("cb01-009-lv1")
    const gk2 = put(s2, "p1", C009, 1) // Lv1
    putNexus(s2, "p2", C053, 0)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: gk2.instanceId })
    assert(s2.players.p2.field.nexuses.length === 1, "009-e2: Lv1ではネクサス破壊不発")
}

console.log("=== 6. CB01-010 ノーバ（アタック時BP6000以下破壊） ===")
{
    const s = game("cb01-010")
    const nova = put(s, "p1", C010, 1)
    const opp6k = put(s, "p2", C004, 1) // BP6000
    const opp7k = put(s, "p2", C017, 1) // BP7000
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: nova.instanceId })
    assert(!s.players.p2.field.spirits.some(sp => sp.instanceId === opp6k.instanceId), "010: BP6000破壊")
    assert(s.players.p2.field.spirits.some(sp => sp.instanceId === opp7k.instanceId), "010: BP7000は生存")
}

console.log("=== 7. CB01-012 マガオロチ（BP5000以下2破壊+破壊枚数ドロー・Lv2/3魔王獣指定アタック） ===")
{
    const s = game("cb01-012")
    const oro = put(s, "p1", C012, 3) // Lv2
    const mb = put(s, "p1", C003, 1) // 魔王獣
    put(s, "p2", C001, 1) // BP3000
    put(s, "p2", C001, 3) // BP5000
    const big = put(s, "p2", C004, 1) // BP6000
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: oro.instanceId })
    assert(s.players.p2.field.spirits.length === 1, "012-e1: BP5000以下2体破壊")
    assert(s.players.p1.hand.length === 2, "012-e1: 破壊2体につき2ドロー")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")

    const daErr = handleAction(s, "p1", { type: "attack", instanceId: mb.instanceId, targetSpiritInstanceId: big.instanceId })
    assert(daErr === null, "012-e2: Lv2で魔王獣が指定アタック可能")

    const s2 = game("cb01-012-lv1")
    put(s2, "p1", C012, 1) // Lv1
    const mb2 = put(s2, "p1", C003, 1)
    const big2 = put(s2, "p2", C004, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    const daErr2 = handleAction(s2, "p1", { type: "attack", instanceId: mb2.instanceId, targetSpiritInstanceId: big2.instanceId })
    assert(daErr2 !== null, "012-e2: Lv1では指定アタック不可")
}

console.log("=== 8. CB01-013 マガゼットン（バースト破壊+召喚・Lv2/3 BP15000以上破壊/失敗1ドロー） ===")
{
    const s = game("cb01-013-burst")
    const atk = put(s, "p1", C004, 1) // BP6000
    const sub = put(s, "p1", C006, 4) // BP8000
    const big = put(s, "p1", C012, 5) // BP12000
    placeBurst(s, "p2", C013)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(!s.players.p1.field.spirits.some(sp => sp.instanceId === atk.instanceId), "013-e1: BP6000破壊")
    assert(!s.players.p1.field.spirits.some(sp => sp.instanceId === sub.instanceId), "013-e1: BP8000破壊")
    assert(s.players.p1.field.spirits.some(sp => sp.instanceId === big.instanceId), "013-e1: BP12000は生存")
    assert(s.players.p2.field.spirits.some(sp => sp.cardId === C013), "013-e1: 自身を無償召喚")

    const s2 = game("cb01-013-hit")
    const mz = put(s2, "p1", C013, 3) // Lv2
    const opp15k = put(s2, "p2", CX02, 1) // BP15000
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: mz.instanceId })
    assert(!s2.players.p2.field.spirits.some(sp => sp.instanceId === opp15k.instanceId), "013-e2: BP15000破壊")
    assert(s2.players.p1.hand.length === 0, "013-e2: 破壊できたのでドローなし")

    const s3 = game("cb01-013-miss")
    const mz3 = put(s3, "p1", C013, 3) // Lv2
    put(s3, "p2", C004, 3) // BP10000
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: mz3.instanceId })
    assert(s3.players.p1.hand.length === 1, "013-e2: 破壊できなかったので1ドロー")

    const s4 = game("cb01-013-lv1")
    const mz4 = put(s4, "p1", C013, 1) // Lv1
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: mz4.instanceId })
    assert(s4.players.p1.hand.length === 0, "013-e2: Lv1では不発")
}

console.log("=== 9. CB01-057 コラプサーオーラ（アタック後バースト破壊+フラッシュ／ネクサス破壊→ゼットン回復） ===")
{
    const s = game("cb01-057-burst")
    const atk = put(s, "p1", C004, 3) // BP10000
    putNexus(s, "p1", C053, 0)
    const zet = put(s, "p2", C007, 1)
    zet.isRested = true
    placeBurst(s, "p2", C057)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(!s.players.p1.field.spirits.some(sp => sp.instanceId === atk.instanceId), "057-e1: バーストでBP10000破壊")
    assert(s.players.p1.field.nexuses.length === 0, "057-e2: thenPayフラッシュでネクサス破壊")
    assert(!zet.isRested, "057-e2: ネクサス破壊によりゼットン回復")

    const s2 = game("cb01-057-nonexus")
    const zet2 = put(s2, "p1", C007, 1)
    zet2.isRested = true
    s2.players.p1.hand = [C057]
    const mb = put(s2, "p1", C003, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: mb.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(zet2.isRested, "057-e2: ネクサス未破壊なので回復しない")
}

console.log("=== 10. CB01-058 マガタノ迅雷（メイン2ドロー+SC時魔王獣回収・フラッシュ両側BP+2000） ===")
{
    const s1 = game("cb01-058-sc")
    s1.players.p1.hand = [C058]
    s1.players.p1.trashCards = [C003]
    s1.players.p1.soulCore = { zone: "reserve" }
    handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "main", paySoulCoreFromReserve: true })
    assert(s1.players.p1.hand.length === 3 && s1.players.p1.hand.includes(C003), "058-e1: SC支払いで2ドロー+魔王獣回収")

    const s2 = game("cb01-058-nosc")
    s2.players.p1.hand = [C058]
    s2.players.p1.trashCards = [C003]
    s2.players.p1.soulCore = { zone: "trash" }
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s2.players.p1.hand.length === 2 && s2.players.p1.trashCards.includes(C003), "058-e1: SC無しでは回収しない")

    const s3 = game("cb01-058-flash", true)
    const mine = put(s3, "p1", C001, 1) // BP3000
    const opp = put(s3, "p2", C001, 1) // BP3000
    s3.players.p1.hand = [C058]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: mine.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s3.pendingChoice !== undefined, "058-e2: 両側スピリットから選択待ち")
    handleAction(s3, "p1", { type: "resolveChoice", instanceId: opp.instanceId })
    assert(effectiveBp(s3, "p2", opp) === 5000, "058-e2: 相手スピリットもBP+2000可能")
}

console.log("=== 11. CB01-X02 イマーゴ（召喚時3体破壊+コア回収・Lv2/3アタック時4種同時破壊） ===")
{
    const s1 = game("cb01-x02-summon")
    s1.players.p1.hand = [CX02]
    s1.players.p1.reserve = 15
    s1.players.p1.trashCores = 6
    put(s1, "p2", C001, 1) // BP3000
    put(s1, "p2", C004, 3) // BP10000
    putUltimate(s1, "p2", ULT, 1) // BP6000
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    const imago = s1.players.p1.field.spirits.find(sp => sp.cardId === CX02)!
    assert(s1.players.p2.field.spirits.length === 0 && s1.players.p2.field.ultimates.length === 0, "X02-e1: 3体破壊")
    // 召喚コスト12がトラッシュへ移動(6+12=18)、その後3体×2＝6コアを自身へ戻すため残12
    assert(imago.cores === 7 && s1.players.p1.trashCores === 12, "X02-e1: 3体×2＝6コアをトラッシュから自身へ")

    const s2 = game("cb01-x02-atk")
    const imago2 = put(s2, "p1", CX02, 3) // Lv2
    put(s2, "p2", C001, 1)
    const oppSpHost = put(s2, "p2", C004, 1)
    const braveInst = createInstance(BRAVE, s2.turn, 0)
    s2.players.p2.field.combinedBraves.push(braveInst)
    oppSpHost.braveRefs = [{ slot: "single", instanceId: braveInst.instanceId }]
    refreshLevelAsOverrides(s2)
    const oppUlt = putUltimate(s2, "p2", ULT, 1)
    putNexus(s2, "p2", C053, 0)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: imago2.instanceId })
    assert(s2.players.p2.field.spirits.length === 1, "X02-e2: スピリット1体破壊")
    assert(!s2.players.p2.field.ultimates.some(u => u.instanceId === oppUlt.instanceId), "X02-e2: アルティメット1体破壊")
    assert(s2.players.p2.field.combinedBraves.length === 0, "X02-e2: 合体ブレイヴ1つ破壊")
    assert(s2.players.p2.field.nexuses.length === 0, "X02-e2: ネクサス1つ破壊")

    const s3 = game("cb01-x02-lv1")
    const imago3 = put(s3, "p1", CX02, 1) // Lv1
    put(s3, "p2", C001, 1)
    putNexus(s3, "p2", C053, 0)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: imago3.instanceId })
    assert(s3.players.p2.field.spirits.length === 1 && s3.players.p2.field.nexuses.length === 1, "X02-e2: Lv1不発")
}

console.log("=== 12. CB01-016 ガッツ星人ドッペル（召喚時トラッシュ召喚/コスト払い/召喚時無効・デアボリック-1） ===")
{
    const s = game("cb01-016")
    s.players.p1.hand = [C016]
    s.players.p1.trashCards = [C016]
    s.players.p1.reserve = 10
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.spirits.filter(sp => sp.cardId === C016).length === 2, "016-e1: トラッシュのガッツ星人も召喚")
    // 1体目コスト2+維持1=3、2体目コスト1(紫1軽減)+維持1=2 → リザーブ10-5=5
    assert(s.players.p1.reserve === 5, "016-e1: 召喚コストを支払って召喚（2体目は紫1軽減）")

    const fakeDeabolic = { ...getCard(C024), name: "奇機械怪獣デアボリック", cost: 8, reduction: [] }
    assert(effectiveCost(s, "p1", fakeDeabolic, false, [], false, true) === 6, "016-e2: 2体でデアボリックのコスト-2")
    assert(effectiveCost(s, "p1", fakeDeabolic, false, [], false, false) === 8, "016-e2: 手札以外は-1なし")
    handleAction(s, "p1", { type: "nextPhase" })
    assert(effectiveCost(s, "p1", fakeDeabolic, false, [], false, true) === 8, "016-e2: アタックステップ中は-1なし")

    const s2 = game("cb01-016-decline", true)
    s2.players.p1.hand = [C016]
    s2.players.p1.trashCards = [C016]
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.pendingChoice !== undefined, "016-e1: 任意選択待ち")
    handleAction(s2, "p1", { type: "resolveChoice" })
    assert(s2.players.p1.field.spirits.length === 1 && s2.players.p1.trashCards.length === 1, "016-e1: 断るとトラッシュのまま")
}

console.log("=== 13. CB01-018 バチスタ & CB01-019 カリスト（召喚時・デアボリック-1・Lv2相互疲労コスト効果） ===")
{
    const s = game("cb01-018-019")
    const opp = put(s, "p2", C004, 5)
    s.players.p1.hand = [C018, C019]
    handleAction(s, "p1", { type: "summon", handIndex: 0 }) // 018召喚
    assert(s.players.p1.hand.length === 2, "018-e1: 召喚時1ドロー")
    handleAction(s, "p1", { type: "summon", handIndex: 0 }) // 019召喚
    assert(opp.cores === 4, "019-e1: 召喚時コア1個をリザーブへ")

    const fakeDeabolic = { ...getCard(C024), name: "奇機械怪獣デアボリック", cost: 8, reduction: [] }
    assert(effectiveCost(s, "p1", fakeDeabolic, false, [], false, true) === 6, "018-e2/019-e2: デアボリック-2")

    const s2 = game("cb01-018-atk")
    const bati = put(s2, "p1", C018, 3) // Lv2
    const kali = put(s2, "p1", C019, 1)
    const opp2 = put(s2, "p2", C004, 4)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: bati.instanceId })
    assert(kali.isRested && opp2.cores === 1, "018-e3: カリスト疲労でコア3個除去")

    const s2n = game("cb01-018-nokali")
    const batiN = put(s2n, "p1", C018, 3) // Lv2
    const opp2n = put(s2n, "p2", C004, 4)
    handleAction(s2n, "p1", { type: "nextPhase" })
    handleAction(s2n, "p1", { type: "attack", instanceId: batiN.instanceId })
    assert(opp2n.cores === 4, "018-e3: カリスト不在で不発")

    const s3 = game("cb01-019-atk")
    const kali3 = put(s3, "p1", C019, 3) // Lv2
    const bati3 = put(s3, "p1", C018, 1)
    s3.players.p2.reserve = 7
    s3.players.p2.trashCores = 0
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: kali3.instanceId })
    assert(bati3.isRested && s3.players.p2.reserve === 0 && s3.players.p2.trashCores === 7, "019-e3: バチスタ疲労でリザーブ全トラッシュ")

    const s3n = game("cb01-019-lv1")
    const kali3n = put(s3n, "p1", C019, 1) // Lv1
    const bati3n = put(s3n, "p1", C018, 1)
    s3n.players.p2.reserve = 5
    handleAction(s3n, "p1", { type: "nextPhase" })
    handleAction(s3n, "p1", { type: "attack", instanceId: kali3n.instanceId })
    assert(!bati3n.isRested && s3n.players.p2.reserve === 5, "019-e3: Lv1では不発")
}

console.log("=== 14. CB01-020 バット星人（召喚/破壊時ゼットン回収+コスト以下疲労破壊・赤扱い） ===")
{
    const s = game("cb01-020-summon")
    s.players.p1.hand = [C020]
    s.players.p1.trashCards = [C007] // コスト5 ゼットン
    const oppRest5 = put(s, "p2", C009, 1) // コスト5
    oppRest5.isRested = true
    const oppRest6 = put(s, "p2", C012, 1) // コスト6
    oppRest6.isRested = true
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    const bat = s.players.p1.field.spirits.find(sp => sp.cardId === C020)!
    assert(s.players.p1.hand.includes(C007), "020-e1: ゼットンをトラッシュから回収")
    assert(!s.players.p2.field.spirits.some(sp => sp.instanceId === oppRest5.instanceId), "020-e1: コスト5以下の疲労スピリット破壊")
    assert(s.players.p2.field.spirits.some(sp => sp.instanceId === oppRest6.instanceId), "020-e1: コスト6は破壊されない")
    assert(instHasColor(bat, "red") && instHasColor(bat, "purple"), "020-e3: 赤としても扱う")

    const s2 = game("cb01-020-destroy")
    const bat2 = put(s2, "p1", C020, 1)
    s2.players.p1.trashCards = [C007]
    const oppRest = put(s2, "p2", C009, 1)
    oppRest.isRested = true
    destroySpirit(s2, "p1", bat2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p1.hand.includes(C007), "020-e2: 破壊時にゼットン回収")
    assert(!s2.players.p2.field.spirits.some(sp => sp.instanceId === oppRest.instanceId), "020-e2: 破壊時にも疲労スピリット破壊")

    const s3 = game("cb01-020-decline", true)
    s3.players.p1.hand = [C020]
    s3.players.p1.trashCards = [C007]
    const oppRest3 = put(s3, "p2", C009, 1)
    oppRest3.isRested = true
    handleAction(s3, "p1", { type: "summon", handIndex: 0 })
    assert(s3.pendingChoice !== undefined, "020-e1: 任意回収の選択待ち")
    handleAction(s3, "p1", { type: "resolveChoice" })
    assert(s3.players.p1.trashCards.includes(C007), "020-e1: 断ると回収しない")
    assert(s3.players.p2.field.spirits.some(sp => sp.instanceId === oppRest3.instanceId), "020-e1: 未回収なら破壊もしない")
}

console.log("=== 15. CB01-021 ダークルギエル（フラッシュ無償召喚・アタック時疲労破壊→2ドロー） ===")
{
    const s = game("cb01-021-flash")
    const ultra = put(s, "p1", BELIAL, 1) // ウルトラマンベリアル
    s.players.p2.hand = [C021]
    s.players.p2.reserve = 1 // 維持コア1のみ（無償召喚でないと出せない）
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ultra.instanceId })
    const err = handleAction(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "CB01-021-e1" } })
    assert(err === null && s.players.p2.field.spirits.some(sp => sp.cardId === C021), "021-e1: ウルトラマンがいればフラッシュ無償召喚")

    const s2 = game("cb01-021-noultra")
    const nonUltra = put(s2, "p1", C001, 1)
    s2.players.p2.hand = [C021]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: nonUltra.instanceId })
    const err2 = handleAction(s2, "p2", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "CB01-021-e1" } })
    assert(err2 !== null, "021-e1: ウルトラマン不在ならフラッシュ召喚不可")

    const s3 = game("cb01-021-atk")
    const lug = put(s3, "p1", C021, 1)
    const oppRest = put(s3, "p2", C004, 1)
    oppRest.isRested = true
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: lug.instanceId })
    assert(!s3.players.p2.field.spirits.some(sp => sp.instanceId === oppRest.instanceId), "021-e2: 疲労スピリット破壊")
    assert(s3.players.p1.hand.length === 2, "021-e2: 破壊コスト成立で2ドロー")

    const s4 = game("cb01-021-noopp")
    const lug4 = put(s4, "p1", C021, 1)
    put(s4, "p2", C004, 1) // 回復状態
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: lug4.instanceId })
    assert(s4.players.p2.field.spirits.length === 1 && s4.players.p1.hand.length === 0, "021-e2: 疲労対象無しなら0ドロー")
}

console.log("=== 16. CB01-022 キリエロイドII（アタック/ブロック時モード選択・Lv2/3疲労ブロック） ===")
{
    const s1 = game("cb01-022-atk", true)
    const kiri = put(s1, "p1", C022, 1)
    const opp2c = put(s1, "p2", C001, 2) // コア2個
    const opp3c = put(s1, "p2", C004, 3) // コア3個（対象外）
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: kiri.instanceId })
    assert(s1.pendingChoice?.kind === "option", "022-e1: モード選択待ち")
    const opt1 = s1.pendingChoice?.options?.[1]
    if (opt1 !== undefined) handleAction(s1, "p1", { type: "resolveChoice", option: opt1 })
    if (s1.pendingChoice) handleAction(s1, "p1", { type: "resolveChoice", instanceId: opp2c.instanceId })
    assert(s1.players.p2.hand.includes(C001), "022-e1: コア2個以下を手札に戻した")
    assert(s1.players.p2.field.spirits.some(sp => sp.instanceId === opp3c.instanceId), "022-e1: コア3個は対象外")

    const s2 = game("cb01-022-block", true)
    const atk = put(s2, "p1", C004, 2) // コア2個
    const kiri2 = put(s2, "p2", C022, 2) // Lv2
    kiri2.isRested = true
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    const blkErr = declareBlock(s2, "p2", kiri2.instanceId)
    assert(blkErr === null, "022-e3: Lv2は疲労状態でブロック可能")
    assert(s2.pendingChoice?.kind === "option", "022-e2: ブロック時モード選択待ち")
    const opt0 = s2.pendingChoice?.options?.[0]
    if (opt0 !== undefined) handleAction(s2, "p2", { type: "resolveChoice", option: opt0 })
    if (s2.pendingChoice) handleAction(s2, "p2", { type: "resolveChoice", instanceId: atk.instanceId })
    assert(!s2.players.p1.field.spirits.some(sp => sp.instanceId === atk.instanceId), "022-e2: ブロック時にコア2個以下を破壊")

    const s3 = game("cb01-022-lv1")
    const atk3 = put(s3, "p1", C004, 1)
    const kiri3 = put(s3, "p2", C022, 1) // Lv1
    kiri3.isRested = true
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    const blkErr3 = declareBlock(s3, "p2", kiri3.instanceId)
    assert(blkErr3 !== null, "022-e3: Lv1は疲労状態でブロック不可")
}

console.log("=== 17. CB01-023 エンペラ星人（召喚時2ドロー・Lv2/3自壊コア除去1体集中・Lv3ウルトラマン破壊） ===")
{
    const s1 = game("cb01-023-summon")
    s1.players.p1.hand = [C023]
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.hand.length === 2, "023-e1: 召喚時2ドロー")

    const s2 = game("cb01-023-lv2", true)
    const emp = put(s2, "p1", C023, 2) // Lv2
    const ally = put(s2, "p1", C018, 1) // コスト3「星人」
    const oppA = put(s2, "p2", C004, 2) // コア2個
    const oppB = put(s2, "p2", BELIAL, 3) // ウルトラマン
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: emp.instanceId })
    if (s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.[0] !== undefined) {
        handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice.options[0] })
    }
    assert(s2.pendingChoice?.kind === "target", "023-e2: 破壊する自分の怪獣/星人を選択待ち")
    handleAction(s2, "p1", { type: "resolveChoice", instanceId: ally.instanceId })
    assert(s2.pendingChoice?.kind === "target", "023-e2: コア除去先の相手スピリット1体を選択待ち")
    handleAction(s2, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
    assert(!s2.players.p1.field.spirits.some(sp => sp.instanceId === ally.instanceId), "023-e2: 自分の星人を破壊")
    assert(!s2.players.p2.field.spirits.some(sp => sp.instanceId === oppA.instanceId), "023-e2: 選んだ1体からコア除去（消滅）")
    assert(oppB.cores === 3 && s2.players.p2.field.spirits.some(sp => sp.instanceId === oppB.instanceId), "023-e2/e3: 余剰コアは他へ分割されずLv2ではウルトラマン破壊も不発")

    const s3 = game("cb01-023-lv3", true)
    const emp3 = put(s3, "p1", C023, 5) // Lv3
    const ally3 = put(s3, "p1", C018, 1)
    const ultra3 = put(s3, "p2", BELIAL, 3)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: emp3.instanceId })
    while (s3.pendingChoice) {
        const ch = s3.pendingChoice
        const firstOpt = ch.options?.[0]
        const firstCand = ch.candidates?.[0]
        if (ch.kind === "option" && firstOpt !== undefined) {
            handleAction(s3, "p1", { type: "resolveChoice", option: firstOpt })
        } else if (ch.kind === "target" && ch.optional) {
            handleAction(s3, "p1", { type: "resolveChoice" })
        } else if (ch.kind === "target" && firstCand !== undefined) {
            handleAction(s3, "p1", { type: "resolveChoice", instanceId: firstCand })
        } else {
            break
        }
    }
    assert(s3.players.p1.field.spirits.some(sp => sp.instanceId === ally3.instanceId), "023-e2: 任意断りで味方生存")
    assert(!s3.players.p2.field.spirits.some(sp => sp.instanceId === ultra3.instanceId), "023-e3: Lv3でウルトラマン破壊")
}

console.log("=== 18. CB01-024 ベリュドラ（ベリアル扱い・トラッシュ戻し×2コア除去） & CB01-059 デスシウム光線 ===")
{
    const s1 = game("cb01-024-atk")
    const ber = put(s1, "p1", C024, 1)
    s1.players.p1.trashCards = [C004, C018, C001] // 怪獣1・星人1・無関係1
    const oppA = put(s1, "p2", C001, 3)
    const oppB = put(s1, "p2", C004, 3)
    const deckBefore = s1.players.p1.deck.length
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: ber.instanceId })
    assert(s1.players.p1.deck.length === deckBefore + 2, "024-e2: 怪獣/星人2枚をデッキ下へ戻した")
    assert(s1.players.p1.trashCards.length === 1 && s1.players.p1.trashCards[0] === C001, "024-e2: 無関係カードはトラッシュに残る")
    assert(oppA.cores + oppB.cores === 2, "024-e2: 2枚×2＝4コア除去")

    const s2 = game("cb01-059-belial")
    const ber2 = put(s2, "p1", C024, 1)
    const opp1c = put(s2, "p2", C001, 1) // コア1個
    const opp3c = putUltimate(s2, "p2", ULT, 3) // コア3個アルティメット
    s2.players.p1.hand = [C059]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: ber2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s2.players.p2.field.spirits.some(sp => sp.instanceId === opp1c.instanceId), "059-e1: コア1個以下破壊")
    assert(!s2.players.p2.field.ultimates.some(u => u.instanceId === opp3c.instanceId), "024-e1/059-e1: ベリアル扱いでコア3個以下アルティメットも追加破壊")

    const s3 = game("cb01-059-nobelial")
    const atk3 = put(s3, "p1", C001, 1)
    const opp1c3 = put(s3, "p2", C001, 1)
    const opp3c3 = putUltimate(s3, "p2", ULT, 3)
    s3.players.p1.hand = [C059]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s3.players.p2.field.spirits.some(sp => sp.instanceId === opp1c3.instanceId), "059-e1: コア1個以下破壊")
    assert(s3.players.p2.field.ultimates.some(u => u.instanceId === opp3c3.instanceId), "059-e1: ベリアル不在ならコア3個以下は生存")
}

console.log("=== 19. CB01-053 宝石になった都市（白扱い・Lv2怪獣/星人6枚破棄で疲労残留） ===")
{
    const s1 = game("cb01-053-revive")
    const nex = putNexus(s1, "p1", C053, 2) // Lv2
    assert(instHasColor(nex, "white") && instHasColor(nex, "purple"), "053-e1: 白としても扱う")
    const ally = put(s1, "p1", C018, 1) // 星人
    const deckBefore = s1.players.p1.deck.length
    destroySpirit(s1, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s1.players.p1.field.spirits.some(sp => sp.instanceId === ally.instanceId) && ally.isRested, "053-e2: デッキ6枚破棄で疲労残留")
    assert(s1.players.p1.deck.length === deckBefore - 6, "053-e2: デッキ6枚破棄")

    const s2 = game("cb01-053-neg")
    putNexus(s2, "p1", C053, 0) // Lv1
    const ally2 = put(s2, "p1", C018, 1)
    destroySpirit(s2, "p1", ally2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s2.players.p1.field.spirits.some(sp => sp.instanceId === ally2.instanceId), "053-e2: Lv1では残留しない")

    const s3 = game("cb01-053-nonmatch")
    putNexus(s3, "p1", C053, 2) // Lv2
    const nonMatch = put(s3, "p1", C001, 1) // 非怪獣/星人
    destroySpirit(s3, "p1", nonMatch.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s3.players.p1.field.spirits.some(sp => sp.instanceId === nonMatch.instanceId), "053-e2: 怪獣/星人以外は残留しない")

    const s4 = game("cb01-053-decline", true)
    putNexus(s4, "p1", C053, 2) // Lv2
    const ally4 = put(s4, "p1", C018, 1)
    const deckBefore4 = s4.players.p1.deck.length
    destroySpirit(s4, "p1", ally4.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s4.pendingChoice !== undefined, "053-e2: 任意残留の選択待ち")
    handleAction(s4, "p1", { type: "resolveChoice" })
    assert(!s4.players.p1.field.spirits.some(sp => sp.instanceId === ally4.instanceId), "053-e2: 断ると破壊される")
    assert(s4.players.p1.deck.length === deckBefore4, "053-e2: 断るとデッキ破棄なし")
}

console.log("すべてのチェックに合格しました 🎉（part1960）")
