// smoke パート1916（煌臨編 段3 u08：今の部品に欄を1つ足して書く 9枚）
import {
    assert,
    createGame,
    createInstance,
    fireStepTriggers,
    getCard,
    handleAction,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const C001 = "BS42-001" // 煌星竜スター・ブレイドラ（赤・コスト0・星竜）
const C008 = "BS42-008" // 電岩竜ダイナモドラゴン（赤・コスト4・星竜）
const C018 = "BS42-018" // 智の伝承者ワイズスネーク（紫・コスト4・妖蛇）
const C020 = "BS42-020" // 妖の伝承者アラネイア（紫・コスト5・妖蛇）
const RV003 = "BS42-RV003" // 魔界七将ベルドゴール（紫・コスト3・呪鬼）
const C065 = "BS42-065" // 龍皇海賊団 操舵のビッグマウス（青・コスト4・異合・名前に「海賊」）
const C046 = "BS42-046" // 秩序の戦乙女機グリムゲルデ（白・コスト8・機人/武装）
const C054 = "BS42-054" // 不思議王国ハートナイトジャック（黄・コスト4・四道）
const C088 = "BS42-088" // 龍皇海賊団の隠し港（青・ネクサス・コスト3・名前に「海賊」）

const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・Lv1 BP1000 / Lv2 BP3000 / Lv3 BP4000）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤マジック・フラッシュ BP4000以下1体破壊）
const BURST_DESTROY = "BS14-092" // 烈光閃刃（赤バースト・ライフ減少後 BP3000以下すべて破壊）
const SUNGRAZER = "BS41-003" // 彗星竜サングレーザー（赤・星竜・アタック時1ドロー＆BP3000以下1体破壊）
const VIPER = "BS01-038" // スケル・バイパー（紫・妖蛇・召喚時1ドロー）
const GRIP = "BS01-030" // グリプ・ハンズ（紫・霊獣・召喚時1ドロー）
const COBRA = "BS01-041" // コブライガ（紫・妖蛇・召喚時コア1個残しリザーブ）
const POISON = "BS01-129" // ポイズンシュート（紫マジック・フラッシュ コア1個リザーブ）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤マジック・メイン2ドロー）
const KOURIN_PURPLE = "BS40-019" // 紫の《煌臨：紫＆コスト3以上》持ち（Lv1 BP6000 / Lv2 BP10000）
const KOURIN_RED = "BS40-008" // 赤の《煌臨：コスト3以上》持ち
const NEXUS_DESTROY = "BS01-011" // ドラグサウルス（召喚時ネクサス1つ破壊）
const NEXUS_BOUNCE = "BS18-058" // ガン・ホース（召喚時相手ネクサス1つ手札）
const NEXUS_DECK_TOP = "BS13-055" // シールド・ドラゴンMk-II（召喚時相手ネクサス1つデッキ上）
const NEXUS_DECK_BOT = "BS31-106" // タイムリワインド（メイン相手ネクサス1つデッキ下）
const NON_BLUE_NEX = "BS01-098" // 燃えさかる戦場（赤ネクサス）
const NON_PIRATE_BLUE_NEX = "SD02-014" // 魔法監視塔（青ネクサス・名前に「海賊」なし）
const DOUBLE_SYM = "BS04-X13" // 魔龍帝ジークフリード（赤・ダブルシンボル）
const ULT = "BSC17-001" // アルティメット・ブレイドラ（アルティメット・コスト1）
const TRASH_FREEZE = "BS34-055" // トラッシュ凍結（trashFrozen）
const PIRATE_SP = "BS11-042" // 海賊ラッコルセア（青・名前に「海賊」）
const BP5000 = "BS40-008" // Lv1 BP5000
const HIGH_BP = "BS40-019" // Lv1 BP6000 / Lv2(2c) BP10000

function fresh(turn: PlayerId = "p1", phase: GameState["phase"] = "main", interactive = false): GameState {
    const s = createGame("part1916", { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.turnPlayer = turn
    s.phase = phase
    s.turn = 2
    s.interactiveTargets = interactive
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array(20).fill(VAN)
    s.players.p2.deck = Array(20).fill(VAN)
    return s
}

function putSp(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    return inst
}

function putNex(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2]): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `action failed (${action.type}): ${err}`)
}

function attackUnblocked(s: GameState, atkPid: PlayerId, attackerId: string): void {
    const defPid: PlayerId = atkPid === "p1" ? "p2" : "p1"
    s.turnPlayer = atkPid
    s.phase = "attack"
    act(s, atkPid, { type: "attack", instanceId: attackerId })
    if (s.battle) act(s, defPid, { type: "pass" })
    if (s.battle) act(s, atkPid, { type: "pass" })
    if (s.battle) act(s, defPid, { type: "takeLife" })
}

console.log("=== 前提: カード確認 ===")
{
    assert(getCard(C001).name === "煌星竜スター・ブレイドラ" && getCard(C001).cost === 0, "001")
    assert(getCard(C008).name === "電岩竜ダイナモドラゴン" && getCard(C008).cost === 4, "008")
    assert(getCard(C018).name === "智の伝承者ワイズスネーク" && getCard(C018).family.includes("妖蛇"), "018")
    assert(getCard(C020).name === "妖の伝承者アラネイア" && getCard(C020).family.includes("妖蛇"), "020")
    assert(getCard(RV003).name === "魔界七将ベルドゴール" && getCard(RV003).cost === 3, "RV003")
    assert(getCard(C065).name === "龍皇海賊団 操舵のビッグマウス" && getCard(C065).name.includes("海賊"), "065")
    assert(getCard(C046).name === "秩序の戦乙女機グリムゲルデ" && getCard(C046).cost === 8, "046")
    assert(getCard(C054).name === "不思議王国ハートナイトジャック" && getCard(C054).cost === 4, "054")
    assert(getCard(C088).name === "龍皇海賊団の隠し港" && getCard(C088).type === "nexus", "088")
    assert(getCard(DOUBLE_SYM).symbol.length === 2, "DOUBLE_SYM はシンボル2つ")
    assert(getCard(ULT).type === "ultimate", "ULT はアルティメット")
    assert(getCard(BP5000).levels[0]?.bp === 5000, "BP5000 の Lv1 は BP5000")
    assert(getCard(NON_PIRATE_BLUE_NEX).colors.includes("blue") && !getCard(NON_PIRATE_BLUE_NEX).name.includes("海賊"), "青・非海賊ネクサス")
}

console.log("=== 1. BS42-001 / BS42-008：手元の destroyBpThresholdBonus（+1000）とアクセル・Lv2-3星竜+3000 ===")
{
    // 1a. 001 アクセルでBP+3000して手元へ → 手元にある間マジックのBP破壊上限+1000（4000→5000）
    const s = fresh("p1", "attack")
    const ally = putSp(s, "p1", VAN, 1) // BP1000
    const opp5000 = putSp(s, "p2", BP5000, 1) // Lv1 BP5000
    s.players.p1.hand.push(C001, FLAME_DANCE)
    act(s, "p1", { type: "attack", instanceId: ally.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-001-e2" })
    assert(s.players.p1.tegamoto.includes(C001), "001-e2: アクセル使用後に手元へ置かれる")
    assert(ally.tempBpBuff === 3000, "001-e2: 自分のスピリット1体がBP+3000")
    // フラッシュでフレイムダンス（本来BP4000以下）→ 手元の001でBP5000以下を破壊できる
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp5000.instanceId), "001-e1: 手元の001でマジック破壊上限+1000（BP5000破壊）")

    // 1b. フィールドの001は whileInTegamoto のみなので上限を上げない（非発火）
    const sField = fresh("p1", "attack")
    const allyF = putSp(sField, "p1", VAN, 1)
    putSp(sField, "p1", C001, 1) // 場に出ている（手元ではない）
    const opp5000F = putSp(sField, "p2", BP5000, 1) // Lv1 BP5000
    sField.players.p1.hand.push(FLAME_DANCE)
    act(sField, "p1", { type: "attack", instanceId: allyF.instanceId })
    act(sField, "p2", { type: "pass" })
    act(sField, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sField.players.p2.field.spirits.some((x) => x.instanceId === opp5000F.instanceId), "001-e1 非発火: 場の001はBP破壊上限を上げない")

    // 1c. 008 メインアクセル（1ドロー→手元）＋手元の001/008はバーストのBP破壊上限も+1000（Q6680）
    const sBurst = fresh("p1", "main")
    sBurst.players.p1.hand.push(C008)
    act(sBurst, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-008-e2" })
    assert(sBurst.players.p1.tegamoto.includes(C008) && sBurst.players.p1.hand.length === 1, "008-e2: メインアクセルで1ドローして手元へ")
    sBurst.players.p1.burst = BURST_DESTROY // ライフ減少後 BP3000以下すべて破壊
    const oppAtk4000 = putSp(sBurst, "p2", VAN, 3) // Lv3 BP4000
    attackUnblocked(sBurst, "p2", oppAtk4000.instanceId)
    assert(!sBurst.players.p2.field.spirits.some((x) => x.instanceId === oppAtk4000.instanceId), "008-e1 Q6680: 手元の008でバースト破壊上限+1000（BP4000破壊）")

    // 1d. 008-e3：場のLv2で星竜スピリットのBP破壊上限+3000（サングレーザー3000→6000）、Lv1では不発
    const sLv2 = fresh("p1", "attack")
    putSp(sLv2, "p1", C008, 3) // Lv2
    const sun = putSp(sLv2, "p1", SUNGRAZER, 1) // 星竜・アタック時BP3000以下破壊
    const opp6000 = putSp(sLv2, "p2", HIGH_BP, 1) // BP6000
    act(sLv2, "p1", { type: "attack", instanceId: sun.instanceId })
    assert(!sLv2.players.p2.field.spirits.some((x) => x.instanceId === opp6000.instanceId), "008-e3: Lv2の008で星竜のBP破壊上限+3000（BP6000破壊）")

    const sLv1 = fresh("p1", "attack")
    putSp(sLv1, "p1", C008, 1) // Lv1
    const sun1 = putSp(sLv1, "p1", SUNGRAZER, 1)
    const opp6000b = putSp(sLv1, "p2", HIGH_BP, 1)
    act(sLv1, "p1", { type: "attack", instanceId: sun1.instanceId })
    assert(sLv1.players.p2.field.spirits.some((x) => x.instanceId === opp6000b.instanceId), "008-e3 非発火: Lv1では上限が上がらない")
}

console.log("=== 2. BS42-018：妖蛇スピリットのコア除去のみリザーブ→トラッシュ＋Lv2-3アタック時トラッシュ送り ===")
{
    // 2a. 妖蛇スピリット（コブライガ）の「リザーブに置く」がトラッシュへ変更される
    const s = fresh("p1", "main")
    putSp(s, "p1", C018, 1) // Lv1
    const oppTarget = putSp(s, "p2", VAN, 3)
    const oppRes0 = s.players.p2.reserve
    const oppTr0 = s.players.p2.trashCores
    s.players.p1.hand.push(COBRA) // 妖蛇・召喚時コア1個残してリザーブへ（2個移動）
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(oppTarget.cores === 1, "前提: 相手スピリットのコアが3→1")
    assert(s.players.p2.reserve === oppRes0 && s.players.p2.trashCores === oppTr0 + 2, "018-e1: 妖蛇スピリットの効果でリザーブ行きがトラッシュ行きに変わる")

    // 2b. 非妖蛇スピリット（ベルドゴール＝呪鬼）では変わらずリザーブへ行く
    const sNonYoja = fresh("p1", "main")
    putSp(sNonYoja, "p1", C018, 1)
    putSp(sNonYoja, "p2", VAN, 3)
    const resB = sNonYoja.players.p2.reserve
    const trB = sNonYoja.players.p2.trashCores
    sNonYoja.players.p1.hand.push(RV003) // 呪鬼・召喚時コア1個を相手リザーブへ
    act(sNonYoja, "p1", { type: "summon", handIndex: 0 })
    assert(sNonYoja.players.p2.reserve === resB + 1 && sNonYoja.players.p2.trashCores === trB, "018-e1 非発火: 非妖蛇スピリットの効果はリザーブへ行く")

    // 2c. マジック（ポイズンシュート）でも変わらずリザーブへ行く
    const sMagic = fresh("p1", "attack")
    const atkM = putSp(sMagic, "p1", C018, 1) // Lv1なのでe2は出ない
    putSp(sMagic, "p2", VAN, 3)
    sMagic.players.p1.hand.push(POISON)
    act(sMagic, "p1", { type: "attack", instanceId: atkM.instanceId })
    act(sMagic, "p2", { type: "pass" })
    const resM = sMagic.players.p2.reserve
    const trM = sMagic.players.p2.trashCores
    act(sMagic, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sMagic.players.p2.reserve === resM + 1 && sMagic.players.p2.trashCores === trM, "018-e1 非発火: マジックの効果はリザーブへ行く")

    // 2d. 018-e2：Lv2アタック時に相手スピリットのコア1個をトラッシュへ
    const sAtk = fresh("p1", "attack")
    const wise = putSp(sAtk, "p1", C018, 3) // Lv2
    const oppSp = putSp(sAtk, "p2", VAN, 2)
    const trA = sAtk.players.p2.trashCores
    act(sAtk, "p1", { type: "attack", instanceId: wise.instanceId })
    assert(oppSp.cores === 1 && sAtk.players.p2.trashCores === trA + 1, "018-e2: Lv2アタック時に相手スピリットのコア1個をトラッシュへ")
}

console.log("=== 3. BS42-020：フラッシュ妖蛇蘇生（同名不可＋エンド時破壊）＆Lv2-3妖蛇ドロー+1 ===")
{
    // 3a. 020-e2：Lv2の020がいれば妖蛇スピリット（スケル・バイパー）の1ドローが+1で2枚になる
    const s = fresh("p1", "main")
    putSp(s, "p1", C020, 3) // Lv2
    s.players.p1.hand.push(VIPER) // 妖蛇・召喚時1ドロー
    const handBefore = s.players.p1.hand.length
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.length === handBefore - 1 + 2, `020-e2: 妖蛇スピリットの1ドローが+1で2枚になる（手札=${s.players.p1.hand.length}）`)

    // 3b. 非妖蛇スピリット（グリプ・ハンズ）・マジック（ダブルドロー）・Lv1の020では増えない
    const sNon = fresh("p1", "main")
    putSp(sNon, "p1", C020, 3) // Lv2
    sNon.players.p1.hand.push(GRIP, DOUBLE_DRAW)
    act(sNon, "p1", { type: "summon", handIndex: 0 })
    assert(sNon.players.p1.hand.length === 2, "020-e2 非発火: 非妖蛇スピリット（霊獣）のドローは増えない（1枚のまま）")
    act(sNon, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(sNon.players.p1.hand.length === 3, "020-e2 非発火: マジック（ダブルドロー）は増えない（2枚のまま）")

    const sLv1 = fresh("p1", "main")
    putSp(sLv1, "p1", C020, 1) // Lv1
    sLv1.players.p1.hand.push(VIPER)
    act(sLv1, "p1", { type: "summon", handIndex: 0 })
    assert(sLv1.players.p1.hand.length === 1, "020-e2 非発火: Lv1の020ではドローが増えない")

    // 3c. 020-e1：自分アタックステップのフラッシュでトラッシュの同名以外の妖蛇を無償召喚→エンドステップに破壊
    const sRev = fresh("p1", "attack")
    const aranea = putSp(sRev, "p1", C020, 1)
    sRev.players.p1.trashCards.push(C020, C018) // 同名(C020)は対象外、C018のみ対象
    act(sRev, "p1", { type: "attack", instanceId: aranea.instanceId })
    act(sRev, "p2", { type: "pass" })
    act(sRev, "p1", { type: "activateAbility", instanceId: aranea.instanceId, effectId: "BS42-020-e1" })
    assert(sRev.players.p1.field.spirits.some((x) => x.cardId === C018), "020-e1: トラッシュの同名以外の妖蛇(018)を無償召喚")
    assert(sRev.players.p1.trashCards.includes(C020), "020-e1: 同名の妖の伝承者アラネイアは対象外でトラッシュに残る")
    // エンドステップで召喚したスピリットが破壊される
    sRev.battle = null
    sRev.phase = "end"
    fireStepTriggers(sRev, "end")
    assert(!sRev.players.p1.field.spirits.some((x) => x.cardId === C018), "020-e1: エンドステップに蘇生したスピリットが破壊される")
}

console.log("=== 4. BS42-RV003：紫の煌臨時にトラッシュから同名1体まで無償召喚＋召喚時コア除去＆煌臨元移動 ===")
{
    // 4a. トラッシュに2枚のRV003がある状態で紫のスピリットが煌臨 → 同名1体だけ召喚＋相手コスト4以下コア1除去＋紫煌臨元の下へ任意移動
    const s = fresh("p1", "attack")
    const base = putSp(s, "p1", C018, 2) // 紫・コスト4（煌臨対象）
    const oppCost4 = putSp(s, "p2", VAN, 2) // コスト1（コスト4以下）
    s.players.p1.hand.push(KOURIN_PURPLE)
    s.players.p1.trashCards.push(RV003, RV003) // 同名2枚
    act(s, "p1", { type: "attack", instanceId: base.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    // uniqueByName: true なので1枚だけトラッシュから出て、もう1枚はトラッシュに残る
    const remainingRvInTrash = s.players.p1.trashCards.filter((id) => id === RV003).length
    assert(remainingRvInTrash === 1, `RV003-e1: トラッシュに2枚あっても同名1体まで召喚（残=${remainingRvInTrash}）`)
    assert(oppCost4.cores === 1, "RV003-e2: 召喚時で相手のコスト4以下スピリットのコア1個をリザーブへ")
    // 自動モードでは任意の moveKourinOrigin も実行され、紫の煌臨スピリットの下へ入る
    assert((base.kourinOrigins ?? []).includes(RV003), "RV003-e2: 自身を自分の紫の煌臨スピリットの煌臨元へ追加")

    // 4b. 紫以外の煌臨（赤のBS40-008）では誘発しない
    const sRed = fresh("p1", "attack")
    const baseR = putSp(sRed, "p1", C008, 2) // 赤・コスト4
    sRed.players.p1.hand.push(KOURIN_RED)
    sRed.players.p1.trashCards.push(RV003)
    act(sRed, "p1", { type: "attack", instanceId: baseR.instanceId })
    act(sRed, "p2", { type: "pass" })
    act(sRed, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseR.instanceId })
    assert(sRed.players.p1.trashCards.includes(RV003) && !sRed.players.p1.field.spirits.some((x) => x.cardId === RV003), "RV003-e1 非発火: 赤の煌臨では召喚されない")
}

console.log("=== 5. BS42-065：青ネクサスの破壊/手札戻し/デッキ戻し耐性＆「海賊」ネクサス破壊で疲労残し ===")
{
    // 5a. 065-e1：相手の破壊・手札戻し・デッキ上戻し・デッキ下戻しから自分の青ネクサスを守る（非青ネクサスは守らない）
    const s = fresh("p2", "main")
    putSp(s, "p1", C065, 1) // Lv1
    const redNex = putNex(s, "p1", NON_BLUE_NEX, 0) // 赤ネクサス（先頭に置いて非対話で選ばれるようにする）
    const blueNex = putNex(s, "p1", C088, 0) // 青ネクサス
    // 相手がデッキ上戻し（BS13-055）を召喚：赤ネクサスはデッキ上へ戻る
    s.players.p2.hand.push(NEXUS_DECK_TOP)
    act(s, "p2", { type: "summon", handIndex: 0 })
    assert(!s.players.p1.field.nexuses.some((x) => x.instanceId === redNex.instanceId) && s.players.p1.deck[0] === NON_BLUE_NEX, "065-e1 非対象: 赤ネクサスはデッキ上へ戻る")
    // 残った青ネクサスに対してデッキ上戻し・デッキ下戻し・手札戻し・破壊を使ってもすべて守られる
    s.players.p2.reserve = 20
    s.players.p2.hand.push(NEXUS_DECK_TOP, NEXUS_DECK_BOT, NEXUS_BOUNCE, NEXUS_DESTROY)
    act(s, "p2", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.nexuses.some((x) => x.instanceId === blueNex.instanceId), "065-e1: 青ネクサスはデッキ上戻しを受けない")
    s.players.p2.reserve = 20
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.field.nexuses.some((x) => x.instanceId === blueNex.instanceId), "065-e1: 青ネクサスはデッキ下戻しを受けない")
    s.players.p2.reserve = 20
    act(s, "p2", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.nexuses.some((x) => x.instanceId === blueNex.instanceId), "065-e1: 青ネクサスは手札戻しを受けない")
    s.players.p2.reserve = 20
    act(s, "p2", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.nexuses.some((x) => x.instanceId === blueNex.instanceId), "065-e1: 青ネクサスは破壊を受けない")

    // 5b. 065-e2：Lv2で相手による破壊時、「海賊」ネクサス1つを破壊して疲労状態で残る（対話確認あり）
    const sRev = fresh("p2", "main", true)
    const bm = putSp(sRev, "p1", C065, 3) // Lv2 (BP5000)
    const pirateNex = putNex(sRev, "p1", C088, 0) // 「海賊」ネクサス
    resolveAction(sRev, "p2", null, { type: "destroy", count: 1 }, bm.instanceId, ["red"], "magic")
    assert(sRev.pendingChoice !== null, "065-e2 対話: 「海賊」ネクサス破壊の任意確認が出る")
    for (let i = 0; i < 4 && sRev.pendingChoice !== null; i++) {
        const ch = sRev.pendingChoice
        if (ch.kind === "option" && ch.options?.[0] !== undefined) act(sRev, ch.pid, { type: "resolveChoice", option: ch.options[0] })
        else if (ch.candidates[0] !== undefined) act(sRev, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0] })
    }
    assert(sRev.players.p1.field.spirits.some((x) => x.instanceId === bm.instanceId && x.isRested), "065-e2: 「海賊」ネクサスを破壊して疲労状態で場に残る")
    assert(!sRev.players.p1.field.nexuses.some((x) => x.instanceId === pirateNex.instanceId), "065-e2: コストの「海賊」ネクサスが破壊された")

    // 5c. 065-e2 非発火：「海賊」を含まない青ネクサスしかない場合は残せない
    const sNoPirate = fresh("p2", "main", true)
    const bm2 = putSp(sNoPirate, "p1", C065, 3) // Lv2
    putNex(sNoPirate, "p1", NON_PIRATE_BLUE_NEX, 0) // 「海賊」なし
    resolveAction(sNoPirate, "p2", null, { type: "destroy", count: 1 }, bm2.instanceId, ["red"], "magic")
    assert(sNoPirate.pendingChoice === null, "065-e2 非発火: 「海賊」ネクサスが無ければ確認も出ず破壊される")
    assert(!sNoPirate.players.p1.field.spirits.some((x) => x.instanceId === bm2.instanceId), "065-e2 非発火: ビッグマウスは破壊された")
}

console.log("=== 6. BS42-046：ライフ減少数による分岐バースト（1減→手札1 / 2以上減→デッキ下2）＆Lv2重装甲：紫/青 ===")
{
    // 6a. ライフ1減少 → 相手スピリット1体を手札に戻し召喚
    const s1 = fresh("p2", "attack")
    s1.players.p1.burst = C046
    const oppAtk1 = putSp(s1, "p2", VAN, 1) // シンボル1
    const oppUlt1 = putSp(s1, "p2", ULT, 1) // アルティメット（1減少ルートでは対象外）
    attackUnblocked(s1, "p2", oppAtk1.instanceId)
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === C046), "046-e1(1減): 召喚された")
    assert(s1.players.p2.hand.includes(VAN) && !s1.players.p2.field.spirits.some((x) => x.instanceId === oppAtk1.instanceId), "046-e1(1減): 相手スピリット1体を手札に戻した")
    assert(s1.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt1.instanceId), "046-e1(1減): アルティメットは残る")

    // 6b. ライフ2減少（ダブルシンボル）→ 相手スピリット/アルティメット合計2体をデッキ下に戻し召喚
    const s2 = fresh("p2", "attack")
    s2.players.p1.burst = C046
    const oppAtk2 = putSp(s2, "p2", DOUBLE_SYM, 1) // シンボル2
    const oppUlt2 = putSp(s2, "p2", ULT, 1)
    const deckLen0 = s2.players.p2.deck.length
    attackUnblocked(s2, "p2", oppAtk2.instanceId)
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === C046), "046-e1(2減): 召喚された")
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.field.ultimates.length === 0, "046-e1(2減): 相手のスピリットとアルティメット合計2体が場から消えた")
    const bot2 = s2.players.p2.deck.slice(-2)
    assert(s2.players.p2.deck.length === deckLen0 + 2 && bot2.includes(DOUBLE_SYM) && bot2.includes(ULT), "046-e1(2減): 2体ともデッキの下に戻った")

    // 6c. 046-e2：Lv2【重装甲：紫/青】で紫の効果を受けない
    const sArm = fresh("p2", "main")
    const gLv2 = putSp(sArm, "p1", C046, 3) // Lv2
    sArm.players.p2.hand.push(COBRA) // 紫・コア除去
    act(sArm, "p2", { type: "summon", handIndex: 0 })
    assert(gLv2.cores === 3, "046-e2: Lv2は【重装甲：紫/青】で紫のコア除去を受けない")
}

console.log("=== 7. BS42-054：手元に同コスト2枚以上でBP-5000をもう1回発揮→BP0破壊 ===")
{
    // 7a. 手元に同コスト（コスト4×2）あり → 1回目-5000、2回目-5000でBP10000の相手をBP0にして破壊（対話あり）
    const s = fresh("p1", "attack", true)
    const jack = putSp(s, "p1", C054, 1)
    s.players.p1.tegamoto.push(C008, C018) // どちらもコスト4
    const opp10k = putSp(s, "p2", HIGH_BP, 2) // Lv2 BP10000
    act(s, "p1", { type: "attack", instanceId: jack.instanceId })
    // 対話モード：1回目の対象選択→2回目の確認→2回目の対象選択
    let repeatAsked = false
    for (let i = 0; i < 6 && s.pendingChoice !== null; i++) {
        const ch = s.pendingChoice
        if (ch.kind === "option" && ch.options?.[0] !== undefined) {
            repeatAsked = true
            act(s, ch.pid, { type: "resolveChoice", option: ch.options[0] })
        } else if (ch.candidates[0] !== undefined) {
            act(s, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0] })
        }
    }
    assert(repeatAsked, "054-e1 対話: 同コスト2枚以上で2回目の確認が出た")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp10k.instanceId), "054-e1: 2回のBP-5000でBP10000の相手がBP0になり破壊された")

    // 7b. 手元に異なるコスト2枚（コスト0とコスト4）→ 1回しか発揮できず、BP10000は残る
    const sDiff = fresh("p1", "attack", true)
    const jack2 = putSp(sDiff, "p1", C054, 1)
    sDiff.players.p1.tegamoto.push(C001, C008) // コスト0とコスト4
    const opp10k2 = putSp(sDiff, "p2", HIGH_BP, 2) // BP10000
    act(sDiff, "p1", { type: "attack", instanceId: jack2.instanceId })
    let repeatAskedDiff = false
    for (let i = 0; i < 6 && sDiff.pendingChoice !== null; i++) {
        const ch = sDiff.pendingChoice
        if (ch.kind === "option" && ch.options?.[0] !== undefined) {
            repeatAskedDiff = true
            act(sDiff, ch.pid, { type: "resolveChoice", option: ch.options[0] })
        } else if (ch.candidates[0] !== undefined) {
            act(sDiff, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0] })
        }
    }
    assert(!repeatAskedDiff, "054-e1 非発火: 異なるコスト2枚では2回目の確認が出ない")
    assert(sDiff.players.p2.field.spirits.some((x) => x.instanceId === opp10k2.instanceId), "054-e1 非発火: BP-5000が1回のみでBP10000は残る")
}

console.log("=== 8. BS42-088：トラッシュから「海賊」召喚で手札に戻る＆エンドステップ2ドロー2破棄（同名1回） ===")
{
    // 8a. 088-e1：自分の「海賊」スピリット召喚でトラッシュの088が手札に戻る（非海賊・トラッシュ凍結では戻らない）
    const s = fresh("p1", "main")
    s.players.p1.trashCards.push(C088)
    s.players.p1.hand.push(VAN, PIRATE_SP)
    // 非海賊スピリット召喚 → 戻らない
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.trashCards.includes(C088), "088-e1 非発火: 非「海賊」スピリット召喚ではトラッシュから戻らない")
    // 「海賊」スピリット召喚 → 戻る
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.includes(C088) && !s.players.p1.trashCards.includes(C088), "088-e1: 「海賊」スピリット召喚でトラッシュの088が手札に戻る")

    // 8b. トラッシュ凍結（trashTakeableByEffect が false）なら戻らない
    const sFrz = fresh("p1", "main")
    putSp(sFrz, "p2", TRASH_FREEZE, 1)
    sFrz.players.p1.trashCards.push(C088)
    sFrz.players.p1.hand.push(PIRATE_SP)
    act(sFrz, "p1", { type: "summon", handIndex: 0 })
    assert(sFrz.players.p1.trashCards.includes(C088) && !sFrz.players.p1.hand.includes(C088), "088-e1 非発火: トラッシュ凍結中は戻らない")

    // 8c. 088-e2：自分エンドステップに「海賊」がいれば2ドロー＆2破棄（2つあっても同名1回のみ）
    const sEnd = fresh("p1", "end")
    putNex(sEnd, "p1", C088, 0)
    putNex(sEnd, "p1", C088, 0) // 同名2つ配置
    putSp(sEnd, "p1", PIRATE_SP, 1) // 「海賊」あり
    const deck0 = sEnd.players.p1.deck.length
    fireStepTriggers(sEnd, "end")
    assert(sEnd.players.p1.deck.length === deck0 - 2, `088-e2: 同名2つあってもターン1回で2枚のみドロー（減=${deck0 - sEnd.players.p1.deck.length}）`)
    assert(sEnd.players.p1.trashCards.length === 2, "088-e2: ドロー後に手札2枚を破棄")

    // 8d. 088-e2 非発火：「海賊」がいなければ発動しない
    const sNoP = fresh("p1", "end")
    putNex(sNoP, "p1", C088, 0)
    const deckNoP = sNoP.players.p1.deck.length
    fireStepTriggers(sNoP, "end")
    assert(sNoP.players.p1.deck.length === deckNoP, "088-e2 非発火: 「海賊」がいなければドローしない")
}

console.log("✅ part1916 すべて通過")
