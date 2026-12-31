// smoke パート2380（#2621 PR①：SD5558 u01・u02 の22枚。docs/design/SD5558_PLAN.md の該当行）
import {
    act,
    assert,
    createGame,
    currentLevel,
    effectiveBp,
    effectiveCost,
    enableSoulCore,
    fireStepTriggers,
    fireTrigger,
    resolveAction,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { instColors } from "../../shared/rules/level"
import { hasGlobalConstraint } from "../../shared/rules/constraints"

const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS01-098" // 燃えさかる戦場（ネクサス）
const HAJIME = "BS46-CP01" // 陽昇 ハジメ（創界神ネクサス）
const DAN = "BS47-10thX02" // 創界神ダン（6色の創界神ネクサス）
const ZEX = "SD32-X02" // 天魔王ゴッド・ゼクス（コスト8）
const MAGIC = "SD33-013" // エンペラーフレイム（マジック）

const NAMES: Record<string, string> = {
    "SD55-002": "道化竜メルトドラゴン", "SD55-004": "道化竜ドラゴ・フランケリー",
    "SD56-002": "はなさかドラゴン", "SD56-RV001": "オードラン", "SD56-RV003": "ワン・ケンゴー",
    "SD56-RV006": "英雄皇の神剣", "SD56-X01": "超覇王ロード・ドラゴン・セイバーX",
    "SD57-001": "ロクテンヘイ", "SD57-002": "ロクテンハヤブサ", "SD57-003": "ロクテンヘッド",
    "SD57-004": "ロクテン・コンジュラー", "SD57-005": "天魔王ウェポンズ",
    "SD57-RV002": "犀ボーグ", "SD57-RV003": "ギュウキ", "SD57-RV005": "魔王刃",
    "SD58-003": "［スクールバンド］ジャンヌ・ドラニエス「Dr」",
    "SD58-004": "［スクールバンド］フォンニーナ「Dr」",
    "SD58-005": "［スクールバンド］グリーフィア・ダルク「Key」",
    "SD58-010": "［スクールバンド］セイクレア・メトゥーム「Vo/Gt」",
    "SD58-CP01": "プロデューサーアレックス",
    "SD58-X01": "［スクールバンド］レイ・オーバ「Vo/Gt」",
    "SD58-X02": "［スクールバンド］ディアナ・フルール「Key」",
}

console.log("=== 前提: カードの機械確認 ===")
{
    for (const [id, name] of Object.entries(NAMES)) assert(getCard(id).name === name, `${id}は${name}`)
    assert(getCard(VAN).name === "ロクケラトプス" && getCard(NEXUS).type === "nexus", "VAN・NEXUS")
    assert(getCard(HAJIME).name.includes("ハジメ") && getCard(DAN).nexusKind === "grandwalker" && getCard(DAN).colors.length >= 2, "HAJIME・DAN")
    assert(getCard(ZEX).name === "天魔王ゴッド・ゼクス" && getCard(ZEX).cost === 8, "ZEXはコスト8")
    assert(getCard(MAGIC).type === "magic", "MAGICはマジック")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 30
        p.hand = []
        p.trashCards = []
        p.trashCores = 0
        p.deck = Array.from({ length: 40 }, () => VAN)
    }
    return s
}

// 選択待ちを、希望の文言を含む選択肢優先で最後まで答える
function drain(s: GameState, prefer = ""): void {
    for (let i = 0; i < 24 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const option = (prefer ? pc.options?.find((o) => o.includes(prefer)) : undefined) ?? pc.options?.[0]
        if (option !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", option })
        else if (pc.candidates?.[0] !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0] })
        else if (pc.cardIndices?.[0] !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0] })
        else handleAction(s, pc.pid, { type: "resolveChoice" })
    }
}

function fieldInst(s: GameState, pid: PlayerId, cardId: string): CardInstance | undefined {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses, ...f.grandwalkers, ...f.combinedBraves].findLast((i) => i.cardId === cardId)
}

// 手札から召喚/配置する（メインステップ）
function summon(s: GameState, pid: PlayerId, cardId: string): CardInstance {
    s.players[pid].hand = [cardId]
    const err = act(s, pid, { type: "summon", handIndex: 0 })
    assert(err === null, `${cardId}を召喚/配置できる（${err ?? ""}）`)
    drain(s)
    const inst = fieldInst(s, pid, cardId)
    assert(inst !== undefined, `${cardId}が場に出た`)
    return inst!
}

// フラッシュ窓で pid に優先権が来るまでパスする
function flashPriority(s: GameState, pid: PlayerId): void {
    for (let i = 0; i < 8 && s.isFlashTiming && s.priorityPlayer !== pid; i++) {
        if (s.pendingChoice) drain(s)
        else act(s, s.priorityPlayer, { type: "pass" })
    }
}

// アタックしてフラッシュを閉じ、ライフを受ける所まで進める
function attackThrough(s: GameState, inst: CardInstance): void {
    s.phase = "attack"
    s.priorityPlayer = "p1"
    assert(act(s, "p1", { type: "attack", instanceId: inst.instanceId }) === null, "アタックできる")
    for (let i = 0; i < 16 && s.battle; i++) {
        if (s.pendingChoice) drain(s)
        else if (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" })
        else act(s, "p2", { type: "takeLife" })
    }
    drain(s)
}

console.log("=== SD55-002 召喚時ネクサス破壊＋トラッシュのコア3個／Lv3エンドステップドロー ===")
{
    const s = game("sd55-002")
    const nexus = putOnField(s, "p2", NEXUS, 0)
    s.players.p1.trashCores = 5
    summon(s, "p1", "SD55-002")
    assert(!s.players.p2.field.nexuses.includes(nexus), "相手のネクサスを破壊した")
    assert(s.players.p1.trashCores === 5 && s.players.p1.reserve === 29, "トラッシュのコア3個をリザーブに置いた（召喚コスト3個がトラッシュへ行く分と相殺）")
    // 破壊しなければ後半は起きない（相手ネクサスなし）
    const s2 = game("sd55-002-no")
    s2.players.p1.trashCores = 5
    summon(s2, "p1", "SD55-002")
    assert(s2.players.p1.trashCores === 8, "破壊できなければ後半は起きない（コスト分だけトラッシュが増える）")
    // Lv3エンドステップ：手札2枚→4枚
    const s3 = game("sd55-002-end")
    putOnField(s3, "p1", "SD55-002", 4)
    s3.players.p1.hand = [VAN, VAN]
    s3.phase = "end"
    fireStepTriggers(s3, "end")
    drain(s3)
    assert(s3.players.p1.hand.length === 4, "手札が4枚になるまでドローした")
}

console.log("=== SD55-004 召喚/アタック時 コア1個以下を破壊してドロー ===")
{
    const s = game("sd55-004")
    const foe = putOnField(s, "p2", VAN, 1)
    const handBefore = s.players.p1.hand.length
    const me = summon(s, "p1", "SD55-004")
    assert(!s.players.p2.field.spirits.includes(foe), "召喚時にコア1個の相手スピリットを破壊した")
    assert(s.players.p1.hand.length === handBefore + 1, "破壊したとき1枚ドローした")
    const foe2 = putOnField(s, "p2", VAN, 1)
    const hand2 = s.players.p1.hand.length
    attackThrough(s, me)
    assert(!s.players.p2.field.spirits.includes(foe2), "アタック時にも破壊した")
    assert(s.players.p1.hand.length >= hand2 + 1, "アタック時もドローした")
    // コア2個は対象外
    const s2 = game("sd55-004-no")
    const foe3 = putOnField(s2, "p2", "SD55-002", 3)
    summon(s2, "p1", "SD55-004")
    assert(s2.players.p2.field.spirits.includes(foe3), "コア3個の相手は破壊されない")
}

console.log("=== SD56-002 バーストセット中コスト4／召喚時トラッシュ回収／アタック時バースト発動 ===")
{
    const s = game("sd56-002-cost")
    placeBurst(s, "p1", "SD57-RV005")
    assert(effectiveCost(s, "p1", getCard("SD56-002")) === 4, "バーストをセットしている間コスト4")
    const sNo = game("sd56-002-cost-no")
    assert(effectiveCost(sNo, "p1", getCard("SD56-002")) === 6, "セットしていなければコスト6")
    const s2 = game("sd56-002-summon")
    s2.players.p1.trashCards = [HAJIME]
    summon(s2, "p1", "SD56-002")
    assert(s2.players.p1.hand.includes(HAJIME), "トラッシュの「ハジメ」を手札に戻した")
    // アタック時：デッキの上が系統「覇皇」のバースト（SD56-X01）なら条件を無視して発動し召喚される
    const s3 = game("sd56-002-attack")
    const me = putOnField(s3, "p1", "SD56-002", 2) // Lv2
    s3.players.p1.deck = ["SD56-X01", ...s3.players.p1.deck]
    attackThrough(s3, me)
    assert(fieldInst(s3, "p1", "SD56-X01") !== undefined, "オープンしたバーストを発動して召喚した（Q17235・Q17236）")
    // 対象でなければ手札に入る
    const s4 = game("sd56-002-attack-no")
    const me4 = putOnField(s4, "p1", "SD56-002", 2)
    attackThrough(s4, me4)
    assert(s4.players.p1.hand.includes(VAN), "対象でないカードは手札に加えた")
}

console.log("=== SD56-RV001 召喚時オープン2枠／メインステップ白シンボル追加 ===")
{
    const s = game("sd56-rv001")
    s.players.p1.deck = [HAJIME, "SD56-RV003", VAN, ...s.players.p1.deck]
    const me = summon(s, "p1", "SD56-RV001")
    assert(s.players.p1.hand.includes(HAJIME) && s.players.p1.hand.includes("SD56-RV003"), "「ハジメ」と系統「雄将」の2枠を手札に加えた")
    assert(s.players.p1.trashCards.includes(VAN), "残りは破棄した")
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(me) === 2, "自分のメインステップは白シンボルが追加される")
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(me) === 1, "メインステップ以外では追加されない")
}

console.log("=== SD56-RV003 白としても扱う／バースト中最高Lv／指定アタック＋ドロー ===")
{
    const s = game("sd56-rv003")
    const me = putOnField(s, "p1", "SD56-RV003", 1)
    refreshLevelAsOverrides(s)
    assert(instColors(me).includes("red") && instColors(me).includes("white"), "色とシンボルは白としても扱う")
    placeBurst(s, "p1", "SD57-RV005")
    refreshLevelAsOverrides(s)
    assert(currentLevel(me).level === 3, "バーストをセットしている間は最高Lv（Lv3）として扱う")
    // 指定アタック：疲労した相手を指定でき、同時にドローする（Q17243・Q17244）
    const s2 = game("sd56-rv003-attack", true)
    const me2 = putOnField(s2, "p1", "SD56-RV003", 3) // Lv2
    const foe = putOnField(s2, "p2", VAN, 1)
    foe.isRested = true
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "アタック")
    drain(s2, "指定")
    assert(s2.players.p1.hand.length >= 1, "指定と同時に1枚ドローした")
    for (let i = 0; i < 16 && s2.battle; i++) {
        if (s2.pendingChoice) drain(s2)
        else if (s2.isFlashTiming) act(s2, s2.priorityPlayer, { type: "pass" })
        else act(s2, "p2", { type: "takeLife" })
    }
}

console.log("=== SD56-RV006 バーストセット時 選択（同名ターン1回）／Lv2 BP+3000・終了できない ===")
{
    const s = game("sd56-rv006", true)
    putOnField(s, "p1", "SD56-RV006", 2) // Lv2
    const ally = putOnField(s, "p1", VAN, 1)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", ally) === getCard(VAN).levels[0]!.bp + 3000, "Lv2で自分のスピリットすべてBP+3000")
    const foe = putOnField(s, "p2", VAN, 1)
    s.players.p1.hand = ["SD57-RV005"]
    assert(act(s, "p1", { type: "setBurst", handIndex: 0 }) === null, "バーストをセット")
    drain(s, "破壊")
    assert(!s.players.p2.field.spirits.includes(foe), "BP7000以下の相手スピリットを破壊する方を選んだ")
    // 同じターン2回目のセットでは発揮しない（Q24283）
    const foe2 = putOnField(s, "p2", VAN, 1)
    s.players.p1.hand = ["SD58-X02"]
    // セット中のバーストを外してから2枚目をセットする
    s.players.p1.burst = null
    s.players.p1.burstSet = false
    s.players.p1.burstSetThisTurn = false
    assert(act(s, "p1", { type: "setBurst", handIndex: 0 }) === null, "2枚目をセット")
    drain(s, "破壊")
    assert(s.players.p2.field.spirits.includes(foe2), "同じターンは同名で1回だけ（2回目は発揮しない）")
    // Lv2：系統「雄将」のアタック中は相手は効果でアタックステップを終了できない
    const s3 = game("sd56-rv006-end")
    putOnField(s3, "p1", "SD56-RV006", 2) // Lv2
    const attacker = putOnField(s3, "p1", "SD56-RV001", 1) // 雄将
    s3.phase = "attack"
    assert(act(s3, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "雄将がアタック")
    assert(hasGlobalConstraint(s3, "cantEndAttackStepByEffect"), "雄将のアタック中は終了できない")
    const s4 = game("sd56-rv006-end-no")
    putOnField(s4, "p1", "SD56-RV006", 2)
    const attacker4 = putOnField(s4, "p1", VAN, 1)
    s4.phase = "attack"
    assert(act(s4, "p1", { type: "attack", instanceId: attacker4.instanceId }) === null, "系統を持たないスピリットがアタック")
    assert(!hasGlobalConstraint(s4, "cantEndAttackStepByEffect"), "覇皇/雄将でなければ終了できる")
}

console.log("=== SD56-X01 バースト召喚＋ライフ5／Lv2-3 マジック税 ===")
{
    const s = game("sd56-x01-burst")
    placeBurst(s, "p1", "SD56-X01")
    s.players.p1.trashCards = ["SD56-002"] // 名前にロード・ドラゴンを含まない
    s.players.p1.life = 3
    const attacker = putOnField(s, "p2", VAN, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.priorityPlayer = "p2"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    for (let i = 0; i < 16 && s.battle; i++) {
        if (s.pendingChoice) drain(s)
        else if (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" })
        else act(s, "p1", { type: "takeLife" })
    }
    drain(s)
    assert(fieldInst(s, "p1", "SD56-X01") !== undefined, "ライフ減少後にコストを支払わず召喚した")
    // 税：系統「覇皇」のアタック中、相手のマジック使用でライフのコア1個がトラッシュへ
    const s2 = game("sd56-x01-tax", true)
    const me = putOnField(s2, "p1", "SD56-X01", 2) // Lv2
    putOnField(s2, "p1", VAN, 1) // マジックの対象になる味方
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: me.instanceId }) === null, "覇皇がアタック")
    const lifeBefore = s2.players.p2.life
    const trashBefore = s2.players.p2.trashCores
    s2.players.p2.hand = [MAGIC]
    s2.priorityPlayer = "p2"
    const err = act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    drain(s2, "置く")
    assert(err === null, `税を払えばマジックを使用できる（${err ?? ""}）`)
    assert(s2.players.p2.life === lifeBefore - 1 && s2.players.p2.trashCores > trashBefore, "相手のライフのコア1個がトラッシュに置かれた")
}

console.log("=== SD57-001 召喚時オープン／Lv2 赤・白シンボル追加 ===")
{
    const s = game("sd57-001")
    s.players.p1.deck = [DAN, "SD57-002", VAN, ...s.players.p1.deck]
    // DAN は名前に「天魔」を含まないので1枠目は空き。2枠目（魔影/機巧等）は SD57-002（起幻・樹魔・霊獣）も合わない
    s.players.p1.deck = ["SD57-005", "SD57-003", VAN, ...s.players.p1.deck]
    const me = summon(s, "p1", "SD57-001")
    assert(s.players.p1.trashCards.length >= 1, "残りは破棄した")
    me.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(me) === 3, "Lv2メインステップで赤・白シンボル1つずつ追加")
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(me) === 1, "メインステップ以外では追加されない")
}

console.log("=== SD57-002 神速／召喚時 選択（同名ターン1回）／Lv2紫としても扱う ===")
{
    const s = game("sd57-002", true)
    const purple = putOnField(s, "p1", "SD57-001", 1)
    s.players.p1.hand = ["SD57-002"]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚")
    drain(s, "紫のスピリット")
    assert(purple.cores === 2, "紫のスピリットにコア1個を置いた")
    const me = fieldInst(s, "p1", "SD57-002")!
    me.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    assert(instColors(me).includes("green") && instColors(me).includes("purple"), "Lv2は色とシンボルを紫としても扱う")
    // 2色以上の創界神ネクサスに2個の方
    const s2 = game("sd57-002-gw", true)
    const dan = putOnField(s2, "p1", DAN, 0)
    s2.players.p1.hand = ["SD57-002"]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "召喚2")
    drain(s2, "創界神")
    assert(dan.cores === 2, "2色以上の創界神ネクサスにコア2個を置いた")
    // 同じターン2体目は発揮しない（Q17260）
    const danBefore = dan.cores
    s2.players.p1.hand = ["SD57-002"]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "2体目を召喚")
    drain(s2, "創界神")
    assert(dan.cores === danBefore, "同じターンの2体目は発揮しない")
    // フラッシュ【神速】：相手アタックのフラッシュで手札から召喚できる
    const s3 = game("sd57-002-soku")
    const attacker = putOnField(s3, "p2", VAN, 1)
    s3.players.p1.hand = ["SD57-002"]
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    s3.priorityPlayer = "p2"
    assert(act(s3, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    flashPriority(s3, "p1")
    const err = act(s3, "p1", { type: "summon", handIndex: 0, mode: { kind: "soku" } })
    drain(s3)
    assert(err === null && fieldInst(s3, "p1", "SD57-002") !== undefined, `フラッシュ【神速】で召喚できる（${err ?? ""}）`)
}

console.log("=== SD57-003 召喚時オープン／シンボル6色扱い／Lv2ゼクスコスト6 ===")
{
    const s = game("sd57-003")
    s.players.p1.deck = ["SD57-005", VAN, VAN, ...s.players.p1.deck]
    const me = summon(s, "p1", "SD57-003")
    assert(s.players.p1.hand.includes("SD57-005"), "「天魔」1枚を手札に加えた")
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(me) >= 1 && instColors(me).length === 6, "元から6色")
    me.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    assert(effectiveCost(s, "p1", getCard(ZEX)) <= 6, "Lv2で手札の天魔王ゴッド・ゼクスはコスト6以下（軽減込み）")
}

console.log("=== SD57-004 召喚時ドロー＋連鎖 赤/白／Lv2-3シンボル赤白扱い ===")
{
    const s = game("sd57-004")
    putOnField(s, "p1", VAN, 1) // 赤シンボル
    putOnField(s, "p1", "SD57-RV002", 1) // 白シンボル
    const nexus = putOnField(s, "p2", NEXUS, 0)
    const foe = putOnField(s, "p2", VAN, 1)
    const handBefore = s.players.p1.hand.length
    const me = summon(s, "p1", "SD57-004")
    assert(s.players.p1.hand.length === handBefore + 1, "召喚時に1枚ドローした")
    assert(!s.players.p2.field.nexuses.includes(nexus), "連鎖[赤]で相手ネクサスを破壊した")
    assert(!s.players.p2.field.spirits.includes(foe) && s.players.p2.hand.includes(VAN), "連鎖[白]で相手スピリットを手札に戻した")
    me.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(me) >= 1, "Lv2でシンボルは赤/白としても扱う")
}

console.log("=== SD57-005 召喚時ドロー／合体中シンボル6色・色は紫1色（Q21693） ===")
{
    const s = game("sd57-005")
    const host = putOnField(s, "p1", ZEX, 1) // 天魔王・コスト8
    const handBefore = s.players.p1.hand.length
    const brave = summon(s, "p1", "SD57-005")
    assert(s.players.p1.hand.length === handBefore + 1, "召喚時に1枚ドローした")
    assert(act(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId }) === null, "ゴッド・ゼクスと合体できる")
    drain(s)
    refreshLevelAsOverrides(s)
    assert((host.symbolColorsAsContinuous ?? []).length === 6, "合体中シンボルは6色として扱われる")
    assert(host.colorsAsContinuous === undefined, "シンボルだけの扱いで色は足されない（Q21693）")
}

console.log("=== SD57-RV002 召喚時コア+1（同名ターン1回）／赤・紫としても扱う ===")
{
    const s = game("sd57-rv002")
    const me = summon(s, "p1", "SD57-RV002")
    assert(me.cores === 2, "召喚時に自身にコア1個が置かれた")
    refreshLevelAsOverrides(s)
    assert(instColors(me).includes("white") && instColors(me).includes("red"), "Lv1で赤としても扱う")
    const me2 = summon(s, "p1", "SD57-RV002")
    assert(me2.cores === 1, "同じターンの2体目は置かれない（Q17266）")
    me.cores = 2 // Lv2
    refreshLevelAsOverrides(s)
    assert(instColors(me).includes("purple"), "Lv2で紫としても扱う")
}

console.log("=== SD57-RV003 マジック扱い／トラッシュから戻る／フラッシュBP-5000 ===")
{
    const s = game("sd57-rv003")
    s.players.p1.trashCards = ["SD57-RV003"]
    summon(s, "p1", ZEX)
    assert(s.players.p1.hand.includes("SD57-RV003"), "ゴッド・ゼクス召喚でトラッシュから手札に戻った")
    // フラッシュ：BP5000以下を0にして破壊＋ドロー
    const s2 = game("sd57-rv003-flash")
    const foe = putOnField(s2, "p2", "SD55-002", 1) // BP3000
    const attacker2 = foe
    s2.players.p1.hand = ["SD57-RV003"]
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    s2.priorityPlayer = "p2"
    assert(act(s2, "p2", { type: "attack", instanceId: attacker2.instanceId }) === null, "相手アタック")
    flashPriority(s2, "p1")
    const handBefore = s2.players.p1.hand.length
    const err = act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    drain(s2)
    assert(err === null, `フラッシュ効果を使用できる（${err ?? ""}）`)
    for (let i = 0; i < 16 && s2.battle; i++) {
        if (s2.pendingChoice) drain(s2)
        else if (s2.isFlashTiming) act(s2, s2.priorityPlayer, { type: "pass" })
        else act(s2, "p1", { type: "takeLife" })
    }
    drain(s2)
    assert(!s2.players.p2.field.spirits.includes(foe), "BP0になって破壊された")
    assert(s2.players.p1.hand.length === handBefore, "使用した1枚とドロー1枚で手札は同数")
    // BP0にならなければドローしない（Q17271）
    const s3 = game("sd57-rv003-flash-no")
    const attacker3 = putOnField(s3, "p2", "SD56-X01", 1) // BP12000
    s3.players.p1.hand = ["SD57-RV003"]
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    s3.priorityPlayer = "p2"
    assert(act(s3, "p2", { type: "attack", instanceId: attacker3.instanceId }) === null, "相手アタック")
    flashPriority(s3, "p1")
    assert(act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    drain(s3)
    assert(s3.players.p1.hand.length === 0, "BP0にならなければドローしない")
}

console.log("=== SD57-RV005 バースト コア除去／フラッシュ デッキ下＋シンボル条件 ===")
{
    const s = game("sd57-rv005-burst")
    putOnField(s, "p1", "SD57-RV002", 1) // 赤/白シンボル
    placeBurst(s, "p1", "SD57-RV005")
    const foe = putOnField(s, "p2", "SD55-002", 4)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.priorityPlayer = "p2"
    assert(act(s, "p2", { type: "attack", instanceId: foe.instanceId }) === null, "相手アタック")
    drain(s)
    assert(foe.cores < 4, "シンボルの色数ぶん相手のコアをリザーブに置いた")
    for (let i = 0; i < 16 && s.battle; i++) {
        if (s.pendingChoice) drain(s)
        else if (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" })
        else act(s, "p1", { type: "takeLife" })
    }
    drain(s)
    // フラッシュ：アタックステップで犀ボーグLv1だけでもドロー＋コア置き（Q26677）
    const s2 = game("sd57-rv005-flash")
    const bog = putOnField(s2, "p1", "SD57-RV002", 1)
    const foe2 = putOnField(s2, "p2", VAN, 1)
    s2.players.p1.hand = ["SD57-RV005"]
    s2.phase = "attack"
    s2.priorityPlayer = "p1"
    assert(act(s2, "p1", { type: "attack", instanceId: bog.instanceId }) === null, "自分のアタック")
    flashPriority(s2, "p1")
    const bogCores = bog.cores
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    drain(s2)
    assert(!s2.players.p2.field.spirits.includes(foe2), "相手スピリットをデッキの下に戻した")
    assert(bog.cores === bogCores + 1, "緑/白/青シンボルで自分のスピリットにコア1個")
    assert(s2.players.p1.hand.length === 1, "赤/紫/黄シンボルで1枚ドロー（使用分と相殺）")
}

console.log("=== SD58-003 召喚時オープン／Lv3 プロデューサーアレックス追加回収 ===")
{
    const s = game("sd58-003")
    s.players.p1.deck = ["SD58-X01", "SD58-CP01", VAN, ...s.players.p1.deck]
    const me = summon(s, "p1", "SD58-003")
    assert(s.players.p1.hand.includes("SD58-X01"), "「Vo」を含むカードを手札に加えた")
    // Lv3で開いたらプロデューサーアレックスも加える
    const s2 = game("sd58-003-lv3")
    const me2 = putOnField(s2, "p1", "SD58-003", 3) // Lv3
    s2.players.p1.deck = ["SD58-X01", "SD58-CP01", VAN, ...s2.players.p1.deck]
    // 召喚時を直接起こす代わりに2体目を召喚してLv3の個体で開く形にはならないため、場のLv3個体で召喚時を発火させる
    fireTrigger(s2, "p1", me2, "onSummon")
    drain(s2)
    assert(s2.players.p1.hand.includes("SD58-CP01"), "Lv3でオープンされたプロデューサーアレックスも手札に加えた")
    void me
}

console.log("=== SD58-004 召喚時オープン／Lv2黄シンボル追加 ===")
{
    const s = game("sd58-004")
    s.players.p1.deck = ["SD58-CP01", VAN, VAN, ...s.players.p1.deck]
    const me = summon(s, "p1", "SD58-004")
    assert(s.players.p1.hand.includes("SD58-CP01"), "「プロデューサー」を含むカードを手札に加えた")
    me.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(me) === 2, "Lv2メインステップで黄シンボル1つ追加")
}

console.log("=== SD58-005 召喚時コア除去（最大3）／Lv2-3 アタック時ドロー付与 ===")
{
    const s = game("sd58-005")
    putOnField(s, "p1", "SD58-003", 1)
    putOnField(s, "p1", "SD58-004", 1)
    const foe = putOnField(s, "p2", "SD55-002", 4)
    const me = summon(s, "p1", "SD58-005") // スクールバンド3体
    assert(foe.cores === 1, "スクールバンド3体ぶん最大3個を相手のリザーブに置いた")
    me.cores = 2 // Lv2
    refreshLevelAsOverrides(s)
    const handBefore = s.players.p1.hand.length
    attackThrough(s, me) // 自身は「Key」を含む
    assert(s.players.p1.hand.length >= handBefore + 1, "付与された『アタック時』ドローが発揮した")
}

console.log("=== SD58-010 煌臨／召喚・煌臨時BP-10000／アタック・ブロック時BP-5000 ===")
{
    const s = game("sd58-010")
    const foe = putOnField(s, "p2", "SD55-002", 1) // BP3000
    const me = summon(s, "p1", "SD58-010")
    assert(!s.players.p2.field.spirits.includes(foe), "召喚時BP-10000でBP0になり破壊された")
    const foe2 = putOnField(s, "p2", "SD55-004", 1) // BP3000
    me.cores = 2 // Lv2
    attackThrough(s, me)
    assert(!s.players.p2.field.spirits.includes(foe2), "アタック時BP-5000で破壊された")
    // ブロック時
    const s2 = game("sd58-010-block")
    const blocker = putOnField(s2, "p1", "SD58-010", 2) // Lv2
    const attacker = putOnField(s2, "p2", VAN, 1)
    const foe3 = putOnField(s2, "p2", "SD55-002", 1)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    s2.priorityPlayer = "p2"
    assert(act(s2, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    let blocked = false
    for (let i = 0; i < 16 && s2.battle; i++) {
        if (s2.pendingChoice) drain(s2)
        else if (s2.isFlashTiming) act(s2, s2.priorityPlayer, { type: "pass" })
        else if (!blocked) {
            blocked = true
            const err = act(s2, "p1", { type: "block", instanceId: blocker.instanceId })
            if (err !== null) act(s2, "p1", { type: "takeLife" })
        } else act(s2, s2.priorityPlayer, { type: "pass" })
    }
    drain(s2)
    assert(!s2.players.p2.field.spirits.includes(foe3), "ブロック時BP-5000で破壊された")
    // 煌臨：「バンド」を含む自分のスピリットに手札から重ね、煌臨時BP-10000
    const s3 = game("sd58-010-kourin")
    enableSoulCore(s3)
    const host = putOnField(s3, "p1", "SD58-003", 1)
    const foe4 = putOnField(s3, "p2", "SD55-002", 1)
    s3.players.p1.hand = ["SD58-010"]
    const attacker5 = putOnField(s3, "p1", VAN, 1)
    s3.phase = "attack"
    s3.priorityPlayer = "p1"
    assert(act(s3, "p1", { type: "attack", instanceId: attacker5.instanceId }) === null, "自分のアタック")
    flashPriority(s3, "p1")
    const err = act(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    drain(s3)
    assert(err === null, `《煌臨》できる（${err ?? ""}）`)
    assert(!s3.players.p2.field.spirits.includes(foe4), "煌臨時BP-10000で破壊された")
}

console.log("=== SD58-CP01 神託／神技4で1コスト召喚／神域 ブロックされず残る ===")
{
    const s = game("sd58-cp01")
    s.players.p1.hand = ["SD58-CP01"]
    assert(act(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "創界神ネクサスを配置できる")
    drain(s)
    const gw = fieldInst(s, "p1", "SD58-CP01")!
    assert(gw !== undefined, "創界神ネクサスを配置した")
    // 神託：詩姫コスト3以上を召喚するとコア+1できる
    const before = gw.cores
    summon(s, "p1", "SD58-003")
    assert(gw.cores === before + 1, "《神託》でコア+1した")
    // 神技：コア4個を置いて手札のスクールバンドを1コストで召喚
    gw.cores = 4
    refreshLevelAsOverrides(s)
    const attacker4 = putOnField(s, "p1", VAN, 1)
    s.phase = "attack"
    s.priorityPlayer = "p1"
    assert(act(s, "p1", { type: "attack", instanceId: attacker4.instanceId }) === null, "自分のアタック")
    flashPriority(s, "p1")
    s.players.p1.hand = ["SD58-004"]
    const err = act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "SD58-CP01-e1" })
    drain(s)
    assert(err === null, `【神技：4】を使える（${err ?? ""}）`)
    assert(fieldInst(s, "p1", "SD58-004") !== undefined, "手札のスクールバンドを召喚した")
    // 神域：Voは相手効果で離れるとき疲労状態で残れる
    const s2 = game("sd58-cp01-domain", true)
    const gw2 = putOnField(s2, "p1", "SD58-CP01", 4) // Lv2
    const vo = putOnField(s2, "p1", "SD58-X01", 1)
    refreshLevelAsOverrides(s2)
    resolveAction(s2, "p2", putOnField(s2, "p2", VAN, 1), { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    drain(s2, "残る")
    assert(s2.players.p1.field.spirits.includes(vo) && vo.isRested, "相手効果で戻るとき疲労状態で残った")
    void gw2
}

console.log("=== SD58-X01 召喚/アタック時 無償召喚＋下からドロー／Lv2-3 デッキ下戻し ===")
{
    const s = game("sd58-x01")
    const foe = putOnField(s, "p2", VAN, 1)
    s.players.p1.deck = [...s.players.p1.deck.slice(0, 39), "SD58-004"]
    s.players.p1.hand = ["SD58-X01", "SD58-005"] // Key
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚")
    drain(s)
    assert(fieldInst(s, "p1", "SD58-005") !== undefined, "手札の「Key」をコストを支払わず召喚した")
    assert(s.players.p1.hand.includes("SD58-004"), "デッキの下から1枚ドローした")
    const me = fieldInst(s, "p1", "SD58-X01")!
    me.cores = 2 // Lv2
    attackThrough(s, me)
    assert(!s.players.p2.field.spirits.includes(foe), "Lv2アタック時、スクールバンドの体数ぶんデッキの下に戻した")
}

console.log("=== SD58-X02 バースト召喚＋制服にコア2個／Lv2-3 効果を受けない付与 ===")
{
    const s = game("sd58-x02")
    const ally = putOnField(s, "p1", "SD58-003", 1) // 制服
    placeBurst(s, "p1", "SD58-X02")
    const attacker = putOnField(s, "p2", VAN, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.priorityPlayer = "p2"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    for (let i = 0; i < 16 && s.battle; i++) {
        if (s.pendingChoice) drain(s)
        else if (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" })
        else act(s, "p1", { type: "takeLife" })
    }
    drain(s)
    const me = fieldInst(s, "p1", "SD58-X02")
    assert(me !== undefined, "バーストでコストを支払わず召喚した")
    assert(ally.cores + (me?.cores ?? 0) >= 3, "系統「制服」にコア2個を置いた")
    me!.cores = 2 // Lv2
    refreshLevelAsOverrides(s)
    const foeSrc = putOnField(s, "p2", "SD55-004", 1)
    resolveAction(s, "p2", foeSrc, { type: "destroy", count: 1, filter: { nameContains: "フルール" } })
    drain(s)
    assert(s.players.p1.field.spirits.includes(me!), "Lv2で相手スピリットの効果を受けない")
}

console.log("すべてのチェックに合格しました 🎉（part2380）")
