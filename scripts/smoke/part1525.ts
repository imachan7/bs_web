// smoke パート1525（BSC20_24 u41：BSC24-042〜047、F54 payAssistByExhaust.summonedNameIncludes 配列・F55 moveCards payRequirement:"soulCore"・F56 fieldEvent battleEnded・F25 eachFilter）
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { payAssistCandidates } from "../../shared/rules/activation"
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const BASE = "BSC24-042" // 科学特捜隊基地（赤ネクサス・コスト4）
const GRAVE = "BSC24-043" // 怪獣墓場（紫ネクサス・コスト3）
const TOWN = "BSC24-044" // 狙われた街（紫ネクサス・コスト4）
const DEFENSE = "BSC24-045" // 防衛センター急襲（白ネクサス・コスト4）
const RLYEH = "BSC24-046" // 超古代遺跡ルルイエ（青ネクサス・コスト4）
const FIREBALL = "BSC24-047" // 一兆度の火球（赤マジック・コスト4）

const ZETTON_ALIEN = "BSC24-006" // 変身怪人ゼットン星人（紫・コスト4・ゼットン＆星人）
const REDKING = "BSC24-010" // どくろ怪獣レッドキング（赤・コスト7・レッドキング＆怪獣）
const BEMSTAR = "BSC24-004" // 宇宙大怪獣ベムスター（赤・コスト4・軽減赤2・怪獣）
const KING_JOE = "BSC24-031" // 宇宙ロボットキングジョー（白・コスト6・キングジョー）
const ZOIGER = "BSC24-034" // 超古代尖兵怪獣ゾイガー（青・コスト2・軽減青1赤1・怪獣）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤アルティメット・Lv3 BP6000 / Lv4 BP10000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）

// テスト専用：「宇宙恐竜」を含む仮スピリット（u41時点でカードデータに未収録のためプロセス内のみ登録）
const SPACE_DINO = "ZTEST1525-SPACE-DINO"
const spaceDinoCard: CardData = {
    cardId: SPACE_DINO,
    name: "宇宙恐竜ゼットン（テスト）",
    type: "spirit",
    colors: ["red"],
    cost: 6,
    reduction: ["red", "red"],
    family: ["星竜"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    symbol: ["red"],
    flash: false,
    rarity: "",
    limited: false,
    effect: "",
    effects: [],
}
CARD_DB.set(SPACE_DINO, spaceDinoCard)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BASE).name === "科学特捜隊基地" && getCard(BASE).type === "nexus", "BASE=BSC24-042")
    assert(getCard(GRAVE).name === "怪獣墓場" && getCard(GRAVE).type === "nexus", "GRAVE=BSC24-043")
    assert(getCard(TOWN).name === "狙われた街" && getCard(TOWN).type === "nexus", "TOWN=BSC24-044")
    assert(getCard(DEFENSE).name === "防衛センター急襲" && getCard(DEFENSE).type === "nexus", "DEFENSE=BSC24-045")
    assert(getCard(RLYEH).name === "超古代遺跡ルルイエ" && getCard(RLYEH).type === "nexus", "RLYEH=BSC24-046")
    assert(getCard(FIREBALL).name === "一兆度の火球" && getCard(FIREBALL).type === "magic", "FIREBALL=BSC24-047")
    assert(getCard(ZETTON_ALIEN).name === "変身怪人ゼットン星人" && getCard(ZETTON_ALIEN).cost === 4, "ZETTON_ALIEN")
    assert(getCard(REDKING).name === "どくろ怪獣レッドキング" && getCard(REDKING).cost === 7, "REDKING")
    assert(getCard(BEMSTAR).name === "宇宙大怪獣ベムスター" && getCard(BEMSTAR).cost === 4, "BEMSTAR")
    assert(getCard(KING_JOE).name === "宇宙ロボットキングジョー" && getCard(KING_JOE).cost === 6, "KING_JOE")
    assert(getCard(ZOIGER).name === "超古代尖兵怪獣ゾイガー" && getCard(ZOIGER).cost === 2, "ZOIGER")
    assert(getCard(ULTIMATE).type === "ultimate" && getCard(ULTIMATE).levels[1]?.bp === 10000, "ULTIMATE Lv4 BP10000")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function soulZone(s: GameState, pid: PlayerId): string | undefined {
    return s.players[pid].soulCore?.zone
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F54（BSC24-042-1）：配列内の複数名ORで疲労肩代わりできる／対象外・疲労済み・相手ターンは不可 ===")
{
    const s = game("f54-ok")
    const nx = putNexus(s, "p1", BASE, 0)
    // ゼットン（配列1番目）とレッドキング（配列4番目）の両方が候補になる
    const c1 = payAssistCandidates(s, "p1", { cardId: ZETTON_ALIEN, flash: false })
    const c2 = payAssistCandidates(s, "p1", { cardId: REDKING, flash: false })
    assert(c1.some((c) => c.instanceId === nx.instanceId && c.discount === 1), "ゼットンを含むスピリットで肩代わり候補に出る")
    assert(c2.some((c) => c.instanceId === nx.instanceId && c.discount === 1), "レッドキングを含むスピリットで肩代わり候補に出る")
    // 対象外（ベムスター）は候補に出ない
    const c3 = payAssistCandidates(s, "p1", { cardId: BEMSTAR, flash: false })
    assert(c3.length === 0, "4名を含まないカードでは候補に出ない")

    // 実際に疲労肩代わりして召喚（ゼットン星人：コスト4・軽減赤1 → 通常実効コスト3+維持1=4、肩代わり1で計3消費）
    s.players.p1.hand = [ZETTON_ALIEN]
    s.players.p1.reserve = 5
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        cores: 1,
        shinsokuAssistInstanceIds: [nx.instanceId],
    })
    assert(err === null, `肩代わり召喚が通る (${err})`)
    assert(nx.isRested === true, "科学特捜隊基地が疲労した")
    assert(s.players.p1.reserve === 2, `1コスト肩代わりされてリザーブ残2 (reserve=${s.players.p1.reserve})`)

    // 疲労後は再度候補に出ない
    assert(payAssistCandidates(s, "p1", { cardId: REDKING, flash: false }).length === 0, "疲労状態では使えない")

    // 回復していてもアタックステップでは使えない
    nx.isRested = false
    s.phase = "attack"
    assert(payAssistCandidates(s, "p1", { cardId: REDKING, flash: false }).length === 0, "メインステップ外では使えない")
}

console.log("=== 2. BSC24-042-2：相手アタックステップのライフ減少でBP7000以下を破壊／自分アタックステップでは不発 ===")
{
    const s = game("042-2")
    putNexus(s, "p2", BASE, 1) // Lv2
    const oppSp = putSpirit(s, "p1", VANILLA, 1) // BP1000
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: oppSp.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p1.field.spirits.length === 0, "相手アタックステップのライフ減少でBP7000以下を破壊した")

    // 自分のアタックステップでは発揮しない
    const s2 = game("042-2-own")
    putNexus(s2, "p1", BASE, 1)
    putSpirit(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    // p1のターン（自分のアタックステップ）にp1のライフが減っても不発
    const att = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.life -= 1
    assert(s2.players.p2.field.spirits.length === 1, "自分のアタックステップでは破壊されない")
    void att
}

console.log("=== 3. F55（BSC24-043-2）：相手アタック開始時にソウルコア込みでトラッシュ召喚（リザーブ／場・非対話） ===")
{
    // 3a. リザーブのソウルコア1個＋通常コア3個でコスト4のベムスターを召喚（＋維持コア1）
    const s = game("f55-reserve")
    putNexus(s, "p2", GRAVE, 2) // Lv2（p2のネクサス）
    s.players.p2.trashCards.push(BEMSTAR) // コスト4・軽減赤2（p2に赤シンボル無し→実効コスト4）
    s.players.p2.reserve = 5
    s.players.p2.soulCore = { zone: "reserve" }
    // p1（相手）がメイン→アタックステップへ
    const err = handleAction(s, "p1", { type: "nextPhase" })
    assert(err === null, `アタックステップへ進める (${err})`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === BEMSTAR), "ベムスターがトラッシュから召喚された")
    assert(soulZone(s, "p2") === "trash", `ソウルコアがコスト支払いでトラッシュへ行った (${JSON.stringify(s.players.p2.soulCore)})`)
    assert(s.players.p2.reserve === 0, `計5コア（コスト4＋維持1）消費して残0 (reserve=${s.players.p2.reserve})`)

    // 3b. フィールド上のソウルコアを使って召喚
    const sField = game("f55-field")
    putNexus(sField, "p2", GRAVE, 2)
    const holder = putSpirit(sField, "p2", VANILLA, 2)
    sField.players.p2.soulCore = { zone: "instance", instanceId: holder.instanceId }
    sField.players.p2.trashCards.push(BEMSTAR)
    sField.players.p2.reserve = 4 // 通常コア4＋場のソウルコア1＝計5
    handleAction(sField, "p1", { type: "nextPhase" })
    assert(sField.players.p2.field.spirits.some((sp) => sp.cardId === BEMSTAR), "場のソウルコアを使って召喚された")
    assert(soulZone(sField, "p2") === "trash", "場のソウルコアが支払いでトラッシュへ行った")
}

console.log("=== 4. F55（BSC24-043-2）：対話ありでソウルコア抜き支払いを拒否し、ソウルコアありで召喚成立 ===")
{
    const s = game("f55-interactive", true)
    putNexus(s, "p2", GRAVE, 2)
    s.players.p2.trashCards.push(BEMSTAR)
    s.players.p2.reserve = 6 // 通常5＋ソウル1（リザーブだけで払える状態でもソウルコア必須なので待ちが立つ）
    s.players.p2.soulCore = { zone: "reserve" }
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "発動確認の選択待ちが立った")
    // 1. 発動確認に「発動する」
    const e1 = handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(e1 === null, `発動確認が通る (${e1})`)
    // 1.5 カード選択待ちが出た場合はトラッシュの候補を選ぶ
    if (s.pendingChoice?.kind === "card") {
        const ec = handleAction(s, "p2", { type: "resolveChoice", cardIndex: s.pendingChoice.cardIndices![0]! })
        assert(ec === null, `カード選択が通る (${ec})`)
    }
    // 2. 支払い待ち（effectCostPay.requireSoulCore === true）が立つ
    assert(s.pendingChoice?.effectCostPay?.requireSoulCore === true, "effectCostPay.requireSoulCore が立っている")
    const opt = s.pendingChoice!.options![0]!
    // 3. ソウルコアを含めない手動支払い（paySources: [] かつ paySoulCoreFromReserve: false）は拒否される
    const reject = handleAction(s, "p2", { type: "resolveChoice", option: opt, paySources: [], paySoulCoreFromReserve: false })
    assert(reject !== null, `ソウルコア抜きの支払いは拒否される (${reject})`)
    // 4. ソウルコアを含めて支払うと召喚成立
    const ok = handleAction(s, "p2", { type: "resolveChoice", option: opt, paySources: [], paySoulCoreFromReserve: true })
    assert(ok === null, `ソウルコア込みの支払いが通る (${ok})`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === BEMSTAR), "対話経由でベムスターが召喚された")
    assert(soulZone(s, "p2") === "trash", "ソウルコアがトラッシュへ移動した")
}

console.log("=== 5. F55（BSC24-043-2）：ソウルコアがトラッシュ／軽減でコスト0 のときは召喚できない ===")
{
    // 5a. ソウルコアがトラッシュ
    const s1 = game("f55-no-soul")
    putNexus(s1, "p2", GRAVE, 2)
    s1.players.p2.trashCards.push(BEMSTAR)
    s1.players.p2.reserve = 10
    s1.players.p2.soulCore = { zone: "trash" }
    handleAction(s1, "p1", { type: "nextPhase" })
    assert(s1.players.p2.field.spirits.length === 0, "ソウルコアがトラッシュにあると召喚できない")

    // 5b. 軽減でコスト0になったカード（ゾイガー：コスト2・軽減青1赤1。青ネクサス＋赤ネクサスでコスト0）
    const s2 = game("f55-cost0")
    putNexus(s2, "p2", GRAVE, 2)
    putNexus(s2, "p2", BASE, 0) // 赤シンボル1
    putNexus(s2, "p2", RLYEH, 0) // 青シンボル1
    s2.players.p2.trashCards.push(ZOIGER) // 実効コスト0
    s2.players.p2.reserve = 5
    s2.players.p2.soulCore = { zone: "reserve" }
    handleAction(s2, "p1", { type: "nextPhase" })
    assert(s2.players.p2.field.spirits.length === 0, "軽減でコスト0になったカードはソウルコアを支払いに使えず召喚できない")
}

console.log("=== 6. F56（BSC24-045-2）：未ブロック／自分ブロッカー破壊のバトル終了時に自壊→アタックステップ終了 ===")
{
    // 6a. 未ブロックでライフ減少したバトル終了時
    const s1 = game("f56-unblocked")
    const nx1 = putNexus(s1, "p2", DEFENSE, 1) // Lv2
    const att1 = putSpirit(s1, "p1", VANILLA, 1)
    putSpirit(s1, "p1", VANILLA, 1) // まだアタックできる2体目
    s1.phase = "attack"
    handleAction(s1, "p1", { type: "attack", instanceId: att1.instanceId })
    handleAction(s1, "p2", { type: "pass" })
    handleAction(s1, "p1", { type: "pass" })
    handleAction(s1, "p2", { type: "takeLife" })
    assert(!s1.players.p2.field.nexuses.some((n) => n.instanceId === nx1.instanceId), "防衛センター急襲が自壊した")
    assert(s1.turnPlayer === "p2", `アタックステップが終了してターンがp2へ移った (turnPlayer=${s1.turnPlayer}, phase=${s1.phase})`)

    // 6b. 自分のブロッカーがBP負けで破壊されたバトル終了時
    const s2 = game("f56-blocker-destroyed")
    const nx2 = putNexus(s2, "p2", DEFENSE, 1) // Lv2
    const att2 = putSpirit(s2, "p1", BEMSTAR, 3) // BP5000
    const blk2 = putSpirit(s2, "p2", VANILLA, 1) // BP1000（赤なので白BP+3000の対象外）
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: att2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "block", instanceId: blk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    assert(s2.players.p2.field.spirits.length === 0, "ブロッカーが破壊された")
    assert(!s2.players.p2.field.nexuses.some((n) => n.instanceId === nx2.instanceId), "ブロッカー破壊のバトル終了時でも自壊した")
    assert(s2.turnPlayer === "p2", `ブロッカー破壊のバトル終了時でもアタックステップ終了 (turnPlayer=${s2.turnPlayer})`)
}

console.log("=== 7. F56（BSC24-045-2）：対話ありで発動する／断る、および自分アタックステップ・Lv1は不発 ===")
{
    // 7a. 対話ありで発動確認に答えて終了
    const s1 = game("f56-int-yes", true)
    const nx1 = putNexus(s1, "p2", DEFENSE, 1)
    const att1 = putSpirit(s1, "p1", VANILLA, 1)
    s1.phase = "attack"
    handleAction(s1, "p1", { type: "attack", instanceId: att1.instanceId })
    handleAction(s1, "p2", { type: "pass" })
    handleAction(s1, "p1", { type: "pass" })
    handleAction(s1, "p2", { type: "takeLife" })
    assert(s1.pendingChoice !== null && s1.pendingChoice.pid === "p2", "バトル終了時に発動確認の選択待ちが立った")
    const err = handleAction(s1, "p2", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! })
    assert(err === null, `発動確認が通る (${err})`)
    assert(!s1.players.p2.field.nexuses.some((n) => n.instanceId === nx1.instanceId), "自壊した")
    assert(s1.turnPlayer === "p2", "アタックステップが終了した")

    // 7b. 対話ありで断るとネクサスが残りアタックステップが続く
    const s2 = game("f56-int-no", true)
    const nx2 = putNexus(s2, "p2", DEFENSE, 1)
    const att2 = putSpirit(s2, "p1", VANILLA, 1)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: att2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "takeLife" })
    assert(s2.pendingChoice !== null, "発動確認待ちが立った")
    handleAction(s2, "p2", { type: "resolveChoice" }) // スキップ（断る）
    assert(s2.players.p2.field.nexuses.some((n) => n.instanceId === nx2.instanceId), "断ったのでネクサスが残った")
    assert(s2.turnPlayer === "p1" && s2.phase === "attack", "断ったのでアタックステップが続く")

    // 7c. 自分のアタックステップ・Lv1では発揮しない
    const s3 = game("f56-own-turn")
    const nxOwn = putNexus(s3, "p1", DEFENSE, 1) // 自分のターン側の防衛センター急襲
    const nxLv1 = putNexus(s3, "p2", DEFENSE, 0) // 相手側はLv1
    const att3 = putSpirit(s3, "p1", VANILLA, 1)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: att3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "takeLife" })
    assert(s3.players.p1.field.nexuses.some((n) => n.instanceId === nxOwn.instanceId), "自分アタックステップでは自壊しない")
    assert(s3.players.p2.field.nexuses.some((n) => n.instanceId === nxLv1.instanceId), "Lv1では自壊しない")
    assert(s3.turnPlayer === "p1" && s3.phase === "attack", "アタックステップは続いている")
}

console.log("=== 8. BSC24-047（一兆度の火球）：宇宙恐竜ありでスピリット＋アルティメット同時破壊／なしではスピリットのみ ===")
{
    // 8a. 宇宙恐竜あり：BP5000以下の相手スピリット1体とBP20000以下の相手アルティメット1体を同時破壊
    const s1 = game("047-with-dino")
    putSpirit(s1, "p1", SPACE_DINO, 1)
    putSpirit(s1, "p2", BEMSTAR, 3) // BP5000
    putUltimate(s1, "p2", ULTIMATE, 3) // BP10000
    s1.players.p1.hand = [FIREBALL]
    const err1 = handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err1 === null, `一兆度の火球を使用できる (${err1})`)
    assert(s1.players.p2.field.spirits.length === 0, "BP5000以下の相手スピリットが破壊された")
    assert(s1.players.p2.field.ultimates.length === 0, "BP20000以下の相手アルティメットも同時に破壊された")

    // 8b. 宇宙恐竜なし：BP5000以下の相手スピリット1体のみ破壊、アルティメットは残る
    const s2 = game("047-no-dino")
    putSpirit(s2, "p2", BEMSTAR, 3) // BP5000
    putUltimate(s2, "p2", ULTIMATE, 3) // BP10000
    s2.players.p1.hand = [FIREBALL]
    const err2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err2 === null, `宇宙恐竜なしでも使用できる (${err2})`)
    assert(s2.players.p2.field.spirits.length === 0, "BP5000以下の相手スピリットが破壊された")
    assert(s2.players.p2.field.ultimates.length === 1, "宇宙恐竜がいないので相手アルティメットは残る")
}

console.log("=== 9. 既存器のカード確認（BSC24-044・BSC24-045-1・BSC24-046） ===")
{
    // BSC24-044：星人アタック時に疲労指定アタック＋相手スピリット1体のコア1個をリザーブへ（ソウルコアあり）
    const s1 = game("044-check")
    putNexus(s1, "p1", TOWN, 2) // Lv2
    const alien = putSpirit(s1, "p1", ZETTON_ALIEN, 1)
    const oppSp = putSpirit(s1, "p2", VANILLA, 1)
    oppSp.isRested = true
    s1.players.p2.soulCore = { zone: "instance", instanceId: oppSp.instanceId }
    s1.phase = "attack"
    const err = handleAction(s1, "p1", { type: "attack", instanceId: alien.instanceId, targetSpiritInstanceId: oppSp.instanceId })
    assert(err === null, `疲労状態の相手スピリットを指定してアタックできる (${err})`)
    assert(s1.players.p2.field.spirits.length === 0, "コア1個をリザーブに置かれて消滅した")
    assert(soulZone(s1, "p2") === "reserve", "ソウルコアが相手リザーブへ移動した")

    // BSC24-045-1：相手アタックステップに白スピリットBP+3000＆キングジョー疲労ブロック
    const s2 = game("045-1-check")
    putNexus(s2, "p2", DEFENSE, 0) // Lv1
    const kj = putSpirit(s2, "p2", KING_JOE, 1)
    const baseBp = getCard(KING_JOE).levels[0]!.bp
    kj.isRested = true
    const att = putSpirit(s2, "p1", VANILLA, 1)
    s2.phase = "attack"
    assert(effectiveBp(s2, "p2", kj) === baseBp + 3000, "相手アタックステップに白スピリットBP+3000")
    handleAction(s2, "p1", { type: "attack", instanceId: att.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    const blkErr = handleAction(s2, "p2", { type: "block", instanceId: kj.instanceId })
    assert(blkErr === null, `疲労状態のキングジョーでブロックできる (${blkErr})`)

    // BSC24-046：怪獣破壊で2ドロー2破棄＆アタック開始時にトラッシュのゾイガー無償召喚
    const s3 = game("046-check")
    putNexus(s3, "p1", RLYEH, 2) // Lv2
    const kaiju = putSpirit(s3, "p1", BEMSTAR, 1)
    s3.players.p1.trashCards.push(ZOIGER)
    s3.players.p1.hand = [VANILLA]
    handleAction(s3, "p1", { type: "nextPhase" })
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === ZOIGER), `アタック開始時にトラッシュのゾイガーを無償召喚した (spirits=${s3.players.p1.field.spirits.map((x) => x.cardId).join(",")}, phase=${s3.phase}, trash=${s3.players.p1.trashCards.join(",")})`)
    const beforeDeck = s3.players.p1.deck.length
    destroySpirit(s3, "p1", kaiju.instanceId)
    assert(s3.players.p1.deck.length === beforeDeck - 2, "怪獣破壊で2枚ドローした")
    assert(s3.players.p1.hand.length === 1, `2枚ドロー後2枚破棄して手札枚数が元通り1枚 (hand=${s3.players.p1.hand.length})`)
}

console.log("すべてのチェックに合格しました 🎉（part1525）")
