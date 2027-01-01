// smoke パート2415（SD55〜SD56 転醒5枚（両面10面）＋部品 FTS-3【追撃】）
import {
    act,
    assert,
    checkNoBackFaceOffField,
    createGame,
    createInstance,
    getCard,
    placeBurst,
    putOnField,
    runTurnStart,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { viewFor } from "../../server/src/logic/GameState"
import { addCount, countOf } from "../../server/src/logic/count"
import { attachBrave, flushBraveKeeps } from "../../server/src/logic/brave"
import { exhaustSpirit, refreshSpirit } from "../../server/src/logic/state/exhaust"
import { effectiveBp } from "../../shared/rules"
import { canAttackInCurrentPosture } from "../../shared/rules/attack"
import { validateAttack } from "../../server/src/logic/RuleValidator"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { effectiveCost } from "../../shared/cost"
import { combinedSpiritSymbolColors } from "../../shared/rules/symbols"
import { bravesOf, currentLevel } from "../../shared/rules/level"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・非起幻）
const BLUE_VANILLA = "BS01-085" // ガリレオ（青・コスト1・非起幻）
const RED_KIGEN_C3 = "SD55-002" // 道化竜メルトドラゴン（赤・コスト3・起幻）
const RED_KIGEN_C4 = "SD55-004" // 道化竜ドラゴ・フランケリー（赤・コスト4・起幻）
const RED_KIGEN_C10 = "SD56-X01" // 超覇王ロード・ドラゴン・セイバーX（赤・コスト10・起幻/覇皇）
const ALEX_BURST = "BS52-RV007" // 選ばれし探索者アレックス（セット中無敵・ライフ減少後バースト）
const NON_KIGEN_BURST = "BS43-071" // 選ばれし探索者アレックス（非起幻・セット中無敵・ライフ減少後バースト）
const YUSHO_C3 = "SD56-RV001" // オードラン（赤・コスト3・雄将）
const BRAVE_C3 = "BS10-062" // 砲凰竜フェニック・キャノン（合体条件コスト3以上）
const GW_NON_KIGEN = "BS44-X07" // 創界神アポローン（創界神・非起幻）
const MAGIC_DESTROY_NEXUS = "BS01-114" // バスタースピア（ネクサス1つ破壊）
const MAGIC_DESTROY_4000 = "BS01-121" // フレイムダンス（BP4000以下破壊）
const MAGIC_BOUNCE = "BS01-146" // ドリームリボン（相手スピリット1体手札戻し）
const MAGIC_CANT_ATTACK = "BS01-142" // ピュアエリクサー（全回復＋ターン中アタック不可）
const GAURUM = "BS01-032" // ガウルム（Lv2破壊時手札戻し）
const BAALAL = "BS09-017" // 蛇凰神バァラル（Lv2〜3：相手全スピリットのLvコスト+1）
const NOVA_2SYM = "BS09-X35" // 超神星龍ジークヴルム・ノヴァ（赤シンボル2つ）
const ZUGAIN = "BS02-021" // 髑髏騎士ズ・ガイン（Lv3アタック時：相手手札1枚ランダム破棄）
const ULT_RED = "BS24-058" // アルティメット・ドラグサウルス（赤アルティメット）

function makeState(interactive = false): GameState {
    const s = createGame("sd5556-t1", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 15 }, p2: { [VANILLA]: 15 } })
    s.interactiveTargets = interactive
    s.turn = 2
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 6
    s.players.p2.reserve = 6
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array(15).fill(VANILLA)
    s.players.p2.deck = Array(15).fill(VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

function passBattleToEnd(s: GameState): void {
    for (let i = 0; i < 16 && s.battle; i++) {
        if (s.isFlashTiming) {
            act(s, s.priorityPlayer, { type: "pass" })
        } else {
            const def: PlayerId = s.turnPlayer === "p1" ? "p2" : "p1"
            act(s, def, { type: "takeLife" })
        }
    }
}

function castFlashMagic(s: GameState, pid: PlayerId, handIndex = 0): void {
    if (s.battle && s.priorityPlayer !== pid) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
    act(s, pid, { type: "castMagic", handIndex })
}

// ============================================================
console.log("=== 1. SD55-010（赤の世界 / 赤き神龍皇） ===")
// ============================================================
{
    // 1-1. 表 Lv1〜2：自分のドローステップで+1ドロー＆手札1枚破棄（相手ターンは動かない）
    const s = makeState(false)
    putNexus(s, "p1", "SD55-010", 0)
    s.players.p1.hand = [VANILLA]
    s.players.p1.trashCards = []
    runTurnStart(s)
    // 通常1枚 + 追加1枚 = +2枚引いて、1枚破棄 → 手札2枚・トラッシュ1枚
    assert(s.players.p1.hand.length === 2 && s.players.p1.trashCards.length === 1, "SD55-010: 自分のドローステップで+1ドロー＆1枚破棄")

    // 相手ターンでは発動しない
    const p2HandBefore = s.players.p2.hand.length
    const p1HandBefore = s.players.p1.hand.length
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    runTurnStart(s)
    assert(s.players.p2.hand.length === p2HandBefore + 1 && s.players.p1.hand.length === p1HandBefore, "SD55-010: 相手のドローステップでは発動しない")

    // 1-2. 転醒（動く）：赤の「起幻」スピリットのアタック時・カウント3以下・コア0のネクサスでもリザーブから1個移動して生存＋カウント+1＋転醒時1ドロー
    const s2 = makeState(false)
    const nex = putNexus(s2, "p1", "SD55-010", 0)
    const atk = putSpirit(s2, "p1", RED_KIGEN_C3, 1)
    const handBefore = s2.players.p1.hand.length
    const resBefore = s2.players.p1.reserve
    act(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(nex.cardId === "SD55-010_B", "SD55-010: 赤・起幻スピリットのアタックで裏返る")
    assert(s2.players.p1.field.spirits.includes(nex) && !s2.players.p1.field.nexuses.includes(nex), "SD55-010_B: スピリット枠へ移動する")
    assert(nex.cores === 1 && s2.players.p1.reserve === resBefore - 1, "SD55-010_B: 自分のコア1個をリザーブから移動して生存")
    assert(countOf(s2, "p1") === 1, "SD55-010_B: カウントが+1される")
    assert(s2.players.p1.hand.length === handBefore + 1, "SD55-010_B: 転醒時効果で1ドローする")

    // 1-3. 転醒（動かない）：カウント4以上 / 白の起幻 / 赤の非起幻
    for (const [label, setup] of [
        ["カウント4以上", (st: GameState) => { addCount(st, "p1", 4); return putSpirit(st, "p1", RED_KIGEN_C3, 1) }],
        ["赤以外の起幻（白・起幻）", (st: GameState) => putSpirit(st, "p1", "SD56-003", 1)],
        ["赤の非起幻", (st: GameState) => putSpirit(st, "p1", VANILLA, 1)],
    ] as const) {
        const sn = makeState(false)
        const n = putNexus(sn, "p1", "SD55-010", 0)
        const sp = setup(sn)
        act(sn, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(n.cardId === "SD55-010", `SD55-010: ${label}では転醒しない`)
    }

    // 1-4. コア移動しない（コア0のネクサスで対話キャンセル）→ 転醒中断・消滅・カウント増えない・転醒時不発
    const sNoCore = makeState(true)
    const nNoCore = putNexus(sNoCore, "p1", "SD55-010", 0)
    const atkNoCore = putSpirit(sNoCore, "p1", RED_KIGEN_C3, 1)
    const handNoCore = sNoCore.players.p1.hand.length
    act(sNoCore, "p1", { type: "attack", instanceId: atkNoCore.instanceId })
    assert(sNoCore.pendingChoice !== null, "SD55-010(対話): 転醒確認の選択が出る")
    act(sNoCore, "p1", { type: "resolveChoice", option: sNoCore.pendingChoice!.options![0]! })
    assert(sNoCore.pendingChoice !== null, "SD55-010(対話): コア移動元の選択が出る")
    const skipOpt = sNoCore.pendingChoice!.options!.find((o) => o.includes("移動しない") || o.includes("置かない") || o.includes("しない"))
    assert(skipOpt !== undefined, "SD55-010(対話): コアを置かない選択肢がある")
    act(sNoCore, "p1", { type: "resolveChoice", option: skipOpt! })
    assert(!sNoCore.players.p1.field.spirits.includes(nNoCore) && !sNoCore.players.p1.field.nexuses.includes(nNoCore), "SD55-010: コア0のままだと自壊(消滅)する")
    assert(countOf(sNoCore, "p1") === 0 && sNoCore.players.p1.hand.length === handNoCore, "SD55-010: 自壊中断時はカウント+1も転醒時ドローも起きない")
    assert(sNoCore.players.p1.trashCards.includes("SD55-010") && checkNoBackFaceOffField(sNoCore) === null, "SD55-010: 消滅後は表面IDでトラッシュへ")

    // 1-5. 相手のLvコスト増加（BS09-017 Lv2：相手スピリットのLvコスト+1 → Lv1に2個必要）でコア1個移動しかできず中断自壊
    const sLvUp = makeState(false)
    putSpirit(sLvUp, "p2", BAALAL, 5) // 蛇凰神バァラル Lv2（cores 5）
    const nLvUp = putNexus(sLvUp, "p1", "SD55-010", 0)
    const atkLvUp = putSpirit(sLvUp, "p1", RED_KIGEN_C3, 2)
    const handLvUp = sLvUp.players.p1.hand.length
    act(sLvUp, "p1", { type: "attack", instanceId: atkLvUp.instanceId })
    assert(!sLvUp.players.p1.field.spirits.includes(nLvUp) && !sLvUp.players.p1.field.nexuses.includes(nLvUp), "SD55-010(Lvコスト+1): コア1個ではLv1維持できず中断自壊")
    assert(countOf(sLvUp, "p1") === 0 && sLvUp.players.p1.hand.length === handLvUp, "SD55-010(Lvコスト+1): 中断自壊時はカウント増えず転醒時も不発")
    assert(checkNoBackFaceOffField(sLvUp) === null, "SD55-010(Lvコスト+1): 場外に裏面IDが残らない")

    // 1-6. 裏面効果：ドローステップ+1ドロー（破棄なし）・Lv2アタック不可＆完全耐性・Lv1はアタック可＆効果を受ける・場離れで表面に戻る
    const sBack = makeState(false)
    const nBack = putNexus(sBack, "p1", "SD55-010", 2) // 転醒後コア3でLv2にできる
    const atkB = putSpirit(sBack, "p1", RED_KIGEN_C3, 1)
    act(sBack, "p1", { type: "attack", instanceId: atkB.instanceId })
    passBattleToEnd(sBack)
    assert(nBack.cardId === "SD55-010_B" && nBack.cores === 3 && currentLevel(nBack).level === 2, "SD55-010_B: 実カード転醒でLv2スピリットになる")

    // 裏面のドローステップ：+1ドロー（破棄なし）
    sBack.players.p1.hand = [VANILLA]
    sBack.players.p1.trashCards = []
    runTurnStart(sBack)
    assert(sBack.players.p1.hand.length === 3 && sBack.players.p1.trashCards.length === 0, "SD55-010_B: ドローステップ+1ドロー（破棄なし）")

    // Lv2はアタック不可＆相手のマジック（ドリームリボン）を受けない
    sBack.phase = "attack"
    assert(validateAttack(sBack, "p1", nBack.instanceId) !== null, "SD55-010_B(Lv2): アタックできない")
    sBack.players.p2.hand = [MAGIC_BOUNCE]
    sBack.players.p2.reserve = 6
    sBack.turnPlayer = "p2"
    sBack.priorityPlayer = "p2"
    sBack.phase = "main"
    // 相手ターンでドリームリボンを打っても Lv2 の SD55-010_B は手札に戻らない
    const atkP2 = putSpirit(sBack, "p2", VANILLA, 1)
    sBack.phase = "attack"
    act(sBack, "p2", { type: "attack", instanceId: atkP2.instanceId })
    castFlashMagic(sBack, "p2", 0)
    assert(sBack.players.p1.field.spirits.includes(nBack), "SD55-010_B(Lv2): 相手のマジック効果を受けない")
    passBattleToEnd(sBack)

    // Lv1に下げるとアタック可＆ドリームリボンで手札に戻り、表面ID（SD55-010）に戻る
    nBack.cores = 1
    sBack.turnPlayer = "p1"
    sBack.priorityPlayer = "p1"
    sBack.phase = "attack"
    assert(validateAttack(sBack, "p1", nBack.instanceId) === null, "SD55-010_B(Lv1): アタックできる")
    act(sBack, "p1", { type: "attack", instanceId: nBack.instanceId })
    sBack.players.p2.hand = [MAGIC_BOUNCE]
    sBack.players.p2.reserve = 6
    castFlashMagic(sBack, "p2", 0)
    assert(!sBack.players.p1.field.spirits.includes(nBack), "SD55-010_B(Lv1): 相手のマジックで手札に戻る")
    assert(sBack.players.p1.hand.includes("SD55-010") && checkNoBackFaceOffField(sBack) === null, "SD55-010_B: 手札に戻ると表面ID(SD55-010)に戻る")
}

// ============================================================
console.log("=== 2. SD55-011（新しき世界 / 再生の創造主） ===")
// ============================================================
{
    // 2-1. 表 Lv1〜2：自分のメインステップで「起幻」召喚時、神シンボルを6色いずれか1つとして扱う
    const s = makeState(false)
    s.phase = "main"
    putNexus(s, "p1", "SD55-011", 0)
    const kigenWhite = getCard("SD56-003") // 白・コスト4・軽減白2・起幻
    const kigenRed = getCard("SD55-002") // 赤・コスト3・軽減赤2・起幻
    const nonKigenWhite = getCard("BS01-065") // 白・非起幻（コスト2・軽減白1）
    assert(effectiveCost(s, "p1", kigenWhite) === kigenWhite.cost - 1, "SD55-011: 自分メインステップの起幻召喚で神シンボルが白軽減1を満たす")
    assert(effectiveCost(s, "p1", kigenRed) === kigenRed.cost - 1, "SD55-011: 自分メインステップの赤起幻召喚で神シンボルが赤軽減1を満たす")
    assert(effectiveCost(s, "p1", nonKigenWhite) === nonKigenWhite.cost, "SD55-011: 非起幻スピリット召喚では神シンボルを色軽減に使えない")
    s.turnPlayer = "p2"
    assert(effectiveCost(s, "p1", kigenWhite) === kigenWhite.cost, "SD55-011: 相手ターンでは色軽減に使えない")

    // 2-2. 表 Lv2：自分の「起幻」コスト4/5/6アタック中、相手のセット中無敵バースト発動後効果を無効化（コスト3・合体後コスト8でも元コスト3は不可・コスト10・Lv1は不可）
    const runBurstBlockCheck = (nexCores: number, attackerId: string, attachBraveToAttacker: boolean): boolean => {
        const sb = makeState(false)
        addCount(sb, "p1", 4) // 表面のまま比較するため転醒しないカウントにしておく
        putNexus(sb, "p1", "SD55-011", nexCores)
        const atk = putSpirit(sb, "p1", attackerId, 1)
        if (attachBraveToAttacker) {
            const br = createInstance(BRAVE_C3, sb.turn, 0)
            attachBrave(sb, "p1", atk, br)
        }
        placeBurst(sb, "p2", ALEX_BURST)
        const p2HandBefore = sb.players.p2.hand.length
        act(sb, "p1", { type: "attack", instanceId: atk.instanceId })
        passBattleToEnd(sb)
        // バーストがトラッシュにあり、かつアレックスの効果（1ドロー／コア+1／アタックステップ終了）が出ていないか
        const alexInTrash = sb.players.p2.trashCards.includes(ALEX_BURST)
        const noEffect = sb.players.p2.hand.length === p2HandBefore && sb.phase === "attack"
        return alexInTrash && noEffect
    }
    assert(runBurstBlockCheck(2, RED_KIGEN_C4, false), "SD55-011(Lv2): コスト4の起幻アタック中は相手バースト発動後効果を無効化（セット中無敵貫通）")
    assert(!runBurstBlockCheck(0, RED_KIGEN_C4, false), "SD55-011(Lv1): バースト封じは発揮しない")
    assert(!runBurstBlockCheck(2, RED_KIGEN_C3, false), "SD55-011(Lv2): コスト3の起幻は対象外（バースト発揮）")
    assert(!runBurstBlockCheck(2, RED_KIGEN_C3, true), "SD55-011(Lv2/Q24279): 合体で合計コスト8になっても元のコスト3なので対象外")
    assert(!runBurstBlockCheck(2, RED_KIGEN_C10, false), "SD55-011(Lv2): コスト10の起幻は対象外")
    assert(!runBurstBlockCheck(2, VANILLA, false), "SD55-011(Lv2): 非起幻は対象外")

    // 2-3. 転醒（相手ライフ減少）：ソウルコアをリザーブから移動＋カウント+1＋転醒時ボイドから2コアを自分スピリットへ振り分け
    const sLife = makeState(false)
    const nLife = putNexus(sLife, "p1", "SD55-011", 0)
    const atkLife = putSpirit(sLife, "p1", VANILLA, 1)
    const allyLife = putSpirit(sLife, "p1", BLUE_VANILLA, 1)
    const totalCoresBefore = nLife.cores + atkLife.cores + allyLife.cores
    act(sLife, "p1", { type: "attack", instanceId: atkLife.instanceId })
    passBattleToEnd(sLife)
    assert(nLife.cardId === "SD55-011_B" && sLife.players.p1.field.spirits.includes(nLife), "SD55-011: 相手ライフ減少で転醒してスピリットになる")
    assert(nLife.soulCoreOn === true && countOf(sLife, "p1") === 1, "SD55-011: ソウルコア移動＆カウント+1")
    // ソウルコア1移動 + ボイドから2コア増加 = フィールド総コア +3
    const totalCoresAfter = nLife.cores + atkLife.cores + allyLife.cores
    assert(totalCoresAfter === totalCoresBefore + 3, `SD55-011_B: 転醒時効果でボイドから2コアを自分スピリットに置く（増加=${totalCoresAfter - totalCoresBefore}）`)

    // 2-4. 転醒（相手の効果でフィールドを離れるとき）：バスタースピアで破壊されそうになり転醒して場に残る
    const sLeave = makeState(false)
    sLeave.turnPlayer = "p2"
    sLeave.priorityPlayer = "p2"
    sLeave.phase = "attack"
    const nLeave = putNexus(sLeave, "p1", "SD55-011", 0)
    const atkP2 = putSpirit(sLeave, "p2", VANILLA, 1)
    sLeave.players.p2.hand = [MAGIC_DESTROY_NEXUS]
    act(sLeave, "p2", { type: "attack", instanceId: atkP2.instanceId })
    castFlashMagic(sLeave, "p2", 0)
    assert(nLeave.cardId === "SD55-011_B" && sLeave.players.p1.field.spirits.includes(nLeave), "SD55-011: 相手マジックによるネクサス破壊に対して転醒し場に残る")
    assert(countOf(sLeave, "p1") === 1, "SD55-011: 場離れ転醒でカウント+1")

    // 2-5. 転醒（動かない）：カウント4以上 / 自分の効果による破壊 / ソウルコア不在（コア0→消滅）/ Lvコスト+1で維持不足
    const sC4 = makeState(false)
    addCount(sC4, "p1", 4)
    const nC4 = putNexus(sC4, "p1", "SD55-011", 0)
    const atkC4 = putSpirit(sC4, "p1", VANILLA, 1)
    act(sC4, "p1", { type: "attack", instanceId: atkC4.instanceId })
    passBattleToEnd(sC4)
    assert(nC4.cardId === "SD55-011", "SD55-011: カウント4以上では転醒しない")

    const sNoSoul = makeState(false)
    sNoSoul.players.p1.soulCore = { zone: "removed" }
    const nNoSoul = putNexus(sNoSoul, "p1", "SD55-011", 0)
    const atkNoSoul = putSpirit(sNoSoul, "p1", VANILLA, 1)
    act(sNoSoul, "p1", { type: "attack", instanceId: atkNoSoul.instanceId })
    passBattleToEnd(sNoSoul)
    assert(!sNoSoul.players.p1.field.spirits.includes(nNoSoul) && countOf(sNoSoul, "p1") === 0, "SD55-011: ソウルコアが除外等で置けずコア0→自壊中断・カウント+1なし")
    assert(checkNoBackFaceOffField(sNoSoul) === null, "SD55-011: 自壊後に裏面IDが残らない")

    const sLvCost = makeState(false)
    putSpirit(sLvCost, "p2", BAALAL, 5)
    const nLvCost = putNexus(sLvCost, "p1", "SD55-011", 0)
    const atkLvCost = putSpirit(sLvCost, "p1", VANILLA, 2)
    act(sLvCost, "p1", { type: "attack", instanceId: atkLvCost.instanceId })
    passBattleToEnd(sLvCost)
    assert(!sLvCost.players.p1.field.spirits.includes(nLvCost) && countOf(sLvCost, "p1") === 0, "SD55-011(Lvコスト+1): ソウルコア1個ではLv1維持できず自壊中断")

    // 2-6. 裏面 Lv1〜2：自分の転醒後スピリットアタック中、相手バースト発動後効果を無効化（通常スピリットでは無効化しない）＆場離れで表面に戻る
    const sBackBurst = makeState(false)
    const nBack = putNexus(sBackBurst, "p1", "SD55-011", 0)
    const p1Atk1 = putSpirit(sBackBurst, "p1", VANILLA, 1)
    act(sBackBurst, "p1", { type: "attack", instanceId: p1Atk1.instanceId })
    passBattleToEnd(sBackBurst)
    assert(nBack.cardId === "SD55-011_B", "SD55-011_B: 裏面準備完了")

    // 転醒後スピリット（自身）のアタックで相手のアレックス（セット中無敵）を封じる
    placeBurst(sBackBurst, "p2", ALEX_BURST)
    const p2Hand1 = sBackBurst.players.p2.hand.length
    act(sBackBurst, "p1", { type: "attack", instanceId: nBack.instanceId })
    passBattleToEnd(sBackBurst)
    assert(sBackBurst.players.p2.trashCards.includes(ALEX_BURST) && sBackBurst.players.p2.hand.length === p2Hand1, "SD55-011_B: 転醒後スピリットのアタック中は相手バースト無効化")

    // 通常スピリットのアタックでは封じない（BS43-071の効果が発揮してフィールドに召喚またはコア増加／ドローが起きる）
    const p1Norm = putSpirit(sBackBurst, "p1", BLUE_VANILLA, 1)
    placeBurst(sBackBurst, "p2", NON_KIGEN_BURST)
    const p2Res2 = sBackBurst.players.p2.reserve
    const p2Hand2 = sBackBurst.players.p2.hand.length
    const p2Sp2 = sBackBurst.players.p2.field.spirits.length
    act(sBackBurst, "p1", { type: "attack", instanceId: p1Norm.instanceId })
    passBattleToEnd(sBackBurst)
    assert(
        sBackBurst.players.p2.reserve > p2Res2 || sBackBurst.players.p2.hand.length > p2Hand2 || sBackBurst.players.p2.field.spirits.length > p2Sp2,
        "SD55-011_B: 通常のスピリットのアタックでは相手バーストを封じない",
    )

    // 場離れで表面IDに戻る（p1の場のスピリットを nBack のみにしてバウンス）
    sBackBurst.players.p1.field.spirits = [nBack]
    sBackBurst.players.p2.hand = [MAGIC_BOUNCE]
    sBackBurst.players.p2.reserve = 6
    sBackBurst.turnPlayer = "p2"
    sBackBurst.priorityPlayer = "p2"
    sBackBurst.phase = "attack"
    const p2Atk = putSpirit(sBackBurst, "p2", VANILLA, 1)
    act(sBackBurst, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    castFlashMagic(sBackBurst, "p2", 0)
    assert(sBackBurst.players.p1.hand.includes("SD55-011") && checkNoBackFaceOffField(sBackBurst) === null, "SD55-011_B: バウンスで表面ID(SD55-011)に戻る")
}

// ============================================================
console.log("=== 3. SD55-TX01（龍輝神シャイニング・ドラゴン・オーバーレイX / 転醒絢爛） ===")
// ============================================================
{
    // 3-1. 表：赤軽減2を青/白/紫シンボルでも満たせる
    const sRed = makeState(false)
    sRed.phase = "main"
    putSpirit(sRed, "p1", BLUE_VANILLA, 1) // 青シンボル1
    putSpirit(sRed, "p1", "SD56-003", 1) // 白シンボル1
    const txCard = getCard("SD55-TX01") // コスト4・赤軽減2
    assert(effectiveCost(sRed, "p1", txCard) === txCard.cost - 2, "SD55-TX01: 青・白シンボルで赤軽減2を満たせる")

    // 3-2a. 表 Lv1 アタック時：1ドロー＋バトル中バースト封じ（表面のまま維持されるのでアレックスを封じる）
    const sFront = makeState(false)
    const txFront = putSpirit(sFront, "p1", "SD55-TX01", 1) // Lv1（転醒しない）
    placeBurst(sFront, "p2", ALEX_BURST)
    const p1HandF = sFront.players.p1.hand.length
    const p2HandF = sFront.players.p2.hand.length
    act(sFront, "p1", { type: "attack", instanceId: txFront.instanceId })
    assert(sFront.players.p1.hand.length === p1HandF + 1, "SD55-TX01: アタック時効果で1ドロー")
    passBattleToEnd(sFront)
    assert(sFront.players.p2.trashCards.includes(ALEX_BURST) && sFront.players.p2.hand.length === p2HandF && sFront.phase === "attack", "SD55-TX01: アタック時効果でバトル中の相手バースト無効化")

    // 3-2b. 表 Lv2 相手ライフ減少で転醒（カウント5以下）＋合体ブレイヴ維持＋転醒時 非起幻創界神破壊＆回復
    const s = makeState(false)
    const tx = putSpirit(s, "p1", "SD55-TX01", 3) // Lv2
    const br = createInstance(BRAVE_C3, s.turn, 0) // 合体条件コスト3以上
    attachBrave(s, "p1", tx, br)
    const gw = createInstance(GW_NON_KIGEN, s.turn, 3) // 非起幻の創界神
    s.players.p2.field.grandwalkers.push(gw)
    act(s, "p1", { type: "attack", instanceId: tx.instanceId })
    passBattleToEnd(s)
    assert(tx.cardId === "SD55-TX01_B" && countOf(s, "p1") === 1, "SD55-TX01: 相手ライフ減少で転醒＆カウント+1")
    const txBraves = bravesOf(s.players.p1, tx)
    assert(txBraves.length === 1 && txBraves[0]!.cardId === BRAVE_C3, "SD55-TX01: 合体したまま転醒してもブレイヴが外れない（コスト4→7）")
    assert(!s.players.p2.field.grandwalkers.includes(gw) && s.players.p2.trashCards.includes(GW_NON_KIGEN), "SD55-TX01_B: 転醒時効果で起幻を持たない創界神を破壊")
    assert(tx.isRested === false, "SD55-TX01_B: 転醒時効果で自身が回復する")

    // 3-3. 裏面 Lv2〜3 アタック時：バースト封じ＋カウント3以上で相手ライフ2個をリザーブへ（カウント2以下はバースト封じのみ）
    // いまカウント1なので相手ライフ効果は不発、バトルでライフ1だけ減る（シンボル2＝本体1＋ブレイヴ1 → 2減るのでブレイヴ外して確認）
    const sBackAtk = makeState(false)
    const tx2 = putSpirit(sBackAtk, "p1", "SD55-TX01", 3) // Lv2
    // 1回目アタックで相手ライフ減少→転醒（カウント1・回復）
    act(sBackAtk, "p1", { type: "attack", instanceId: tx2.instanceId })
    passBattleToEnd(sBackAtk)
    assert(tx2.cardId === "SD55-TX01_B" && tx2.isRested === false && countOf(sBackAtk, "p1") === 1, "SD55-TX01_B: 創界神がいなくても回復する")

    // カウント1で裏面アタック → アタック時のライフ-2は不発
    const lifeBeforeC1 = sBackAtk.players.p2.life
    act(sBackAtk, "p1", { type: "attack", instanceId: tx2.instanceId })
    assert(sBackAtk.players.p2.life === lifeBeforeC1, "SD55-TX01_B: カウント2以下ではアタック時ライフ-2は不発")
    passBattleToEnd(sBackAtk)

    // カウント3にして再アタック → アタック時に相手ライフ-2（リザーブへ）＋バースト封じ
    refreshSpirit(sBackAtk, "p1", tx2)
    addCount(sBackAtk, "p1", 2) // 合計カウント3
    placeBurst(sBackBurstDummy(sBackAtk), "p2", ALEX_BURST)
    const lifeBeforeC3 = sBackAtk.players.p2.life
    const p2ResBeforeC3 = sBackAtk.players.p2.reserve
    const p2HandBeforeC3 = sBackAtk.players.p2.hand.length
    act(sBackAtk, "p1", { type: "attack", instanceId: tx2.instanceId })
    assert(sBackAtk.players.p2.life === lifeBeforeC3 - 2 && sBackAtk.players.p2.reserve === p2ResBeforeC3 + 2, "SD55-TX01_B(Lv2/カウント3以上): アタック時効果で相手ライフ2個をリザーブへ")
    assert(sBackAtk.players.p2.trashCards.includes(ALEX_BURST) && sBackAtk.players.p2.hand.length === p2HandBeforeC3, "SD55-TX01_B(Lv2): アタック時効果で相手バーストを封じる")
    passBattleToEnd(sBackAtk)

    // 3-4. 表 転醒（相手の効果でフィールドを離れるとき）：バウンスで転醒して場に残る
    const sLeave = makeState(false)
    sLeave.turnPlayer = "p2"
    sLeave.priorityPlayer = "p2"
    const txLeave = putSpirit(sLeave, "p1", "SD55-TX01", 3) // Lv2
    const p2Atk = putSpirit(sLeave, "p2", VANILLA, 1)
    sLeave.players.p2.hand = [MAGIC_BOUNCE]
    act(sLeave, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    castFlashMagic(sLeave, "p2", 0)
    assert(txLeave.cardId === "SD55-TX01_B" && sLeave.players.p1.field.spirits.includes(txLeave), "SD55-TX01: 相手のバウンスに対して転醒し場に残る")

    // 3-5. 表 転醒（動かない）：Lv1 / カウント6以上 / Lvコスト+1で維持不足
    const sLv1 = makeState(false)
    const txLv1 = putSpirit(sLv1, "p1", "SD55-TX01", 1) // Lv1
    act(sLv1, "p1", { type: "attack", instanceId: txLv1.instanceId })
    passBattleToEnd(sLv1)
    assert(txLv1.cardId === "SD55-TX01", "SD55-TX01: Lv1では転醒しない")

    const sC6 = makeState(false)
    addCount(sC6, "p1", 6)
    const txC6 = putSpirit(sC6, "p1", "SD55-TX01", 3) // Lv2
    act(sC6, "p1", { type: "attack", instanceId: txC6.instanceId })
    passBattleToEnd(sC6)
    assert(txC6.cardId === "SD55-TX01", "SD55-TX01: カウント6以上では転醒しない")

    // 3-6. 裏面 場離れで表面IDに戻る
    sLeave.players.p2.hand = [MAGIC_BOUNCE]
    sLeave.players.p2.reserve = 6
    castFlashMagic(sLeave, "p2", 0)
    assert(sLeave.players.p1.hand.includes("SD55-TX01") && checkNoBackFaceOffField(sLeave) === null, "SD55-TX01_B: バウンスで表面ID(SD55-TX01)に戻る")
}

function sBackBurstDummy(s: GameState): GameState {
    return s
}

// ============================================================
console.log("=== 4. SD56-001（無頼漢オニ・ドラゴン / 破壊龍鬼オニ・ドラゴン -転醒-）＋ FTS-3【追撃】 ===")
// ============================================================
{
    // 4-1. 表 召喚時：バーストセットありで相手ネクサス破壊 → 相手SD55-011の効果発揮せず（場離れ転醒不可）
    const sSum1 = makeState(false)
    sSum1.phase = "main"
    sSum1.players.p1.hand = ["SD56-001"]
    sSum1.players.p1.reserve = 8
    placeBurst(sSum1, "p1", ALEX_BURST)
    const oppNex1 = putNexus(sSum1, "p2", "SD55-011", 0)
    act(sSum1, "p1", { type: "summon", handIndex: 0 })
    assert(!sSum1.players.p2.field.nexuses.includes(oppNex1) && !sSum1.players.p2.field.spirits.includes(oppNex1), "SD56-001(バースト有): 召喚時破壊は相手効果を発揮させずSD55-011の転醒を止める")

    // バーストセットなしなら相手SD55-011は場離れ転醒できる
    const sSum2 = makeState(false)
    sSum2.phase = "main"
    sSum2.players.p1.hand = ["SD56-001"]
    sSum2.players.p1.reserve = 8
    const oppNex2 = putNexus(sSum2, "p2", "SD55-011", 0)
    act(sSum2, "p1", { type: "summon", handIndex: 0 })
    assert(oppNex2.cardId === "SD55-011_B" && sSum2.players.p2.field.spirits.includes(oppNex2), "SD56-001(バースト無): 召喚時破壊に対して相手SD55-011は転醒できる")

    // 4-2. 表 アタック時（Lv2）＋ 自身アタックで転醒（コスト5赤）＋合体ブレイヴ維持＋Q1297（アタック中裏返しでBP+10000＆赤シンボル+1＆転醒時破壊は1回だけ）
    const sAtk = makeState(false)
    const oni = putSpirit(sAtk, "p1", "SD56-001", 3) // Lv2（裏面でもLv2）
    const br = createInstance(BRAVE_C3, sAtk.turn, 0)
    attachBrave(sAtk, "p1", oni, br)
    const oppGaurum = putSpirit(sAtk, "p2", GAURUM, 3) // Lv2 BP3000（破壊時手札戻し持ち）
    const oppSmall = putSpirit(sAtk, "p2", VANILLA, 1) // BP1000（5000以下）
    const p1HandBefore = sAtk.players.p1.hand.length
    const p2LifeBefore = sAtk.players.p2.life
    act(sAtk, "p1", { type: "attack", instanceId: oni.instanceId })
    // 表アタック時(1ドロー＋1体破壊)＋転醒→裏面転醒時(BP7000以下破壊・効果発揮せず)
    assert(oni.cardId === "SD56-001_B" && countOf(sAtk, "p1") === 1, "SD56-001: コスト5以上の赤スピリット（自身）のアタックで転醒＆カウント+1")
    const oniBraves = bravesOf(sAtk.players.p1, oni)
    assert(oniBraves.length === 1 && oniBraves[0]!.cardId === BRAVE_C3, "SD56-001: 合体したまま転醒してもブレイヴを維持（コスト5→7）")
    assert(sAtk.players.p1.hand.length === p1HandBefore + 1, "SD56-001(Lv2): 表アタック時で1ドロー")
    // Q1297: アタック中に裏返っても BP+10000（Lv2 10000 + フェニック・キャノン3000 + 10000 = 23000）＆赤シンボル+1（本体1+フェニック・キャノン0+追加1=2）が即適用
    assert(effectiveBp(sAtk, "p1", oni) === 23000, `SD56-001_B(Q1297): アタック中裏返しでBP+10000が即適用（実際=${effectiveBp(sAtk, "p1", oni)}）`)
    assert(combinedSpiritSymbolColors(sAtk, "p1", oni).length === 2, `SD56-001_B(Q1297): アタック中裏返しで赤シンボル+1が即適用（実際=${combinedSpiritSymbolColors(sAtk, "p1", oni).length}）`)
    passBattleToEnd(sAtk)
    assert(sAtk.players.p2.life === p2LifeBefore - 2, "SD56-001_B(Q1297): 追加シンボル込みで2点ダメージが入る")
    assert(!sAtk.players.p2.field.spirits.includes(oppGaurum) && !sAtk.players.p2.field.spirits.includes(oppSmall), "SD56-001/B: 相手スピリットを破壊")

    // 4-3. 裏面 転醒時/アタック時：相手ガウルム（Lv2破壊時手札戻し）を破壊しても手札に戻させない（suppressOwnEffects）＆Q1297で1回しか発動しない
    const sQ1297 = makeState(false)
    const oniQ = putSpirit(sQ1297, "p1", "SD56-001", 1) // Lv1（表アタック時は不発→裏面転醒時だけ1回撃つ）
    const g1 = putSpirit(sQ1297, "p2", GAURUM, 3) // Lv2 BP3000
    const g2 = putSpirit(sQ1297, "p2", VANILLA, 1) // BP1000
    act(sQ1297, "p1", { type: "attack", instanceId: oniQ.instanceId })
    const aliveP2 = sQ1297.players.p2.field.spirits.length
    assert(oniQ.cardId === "SD56-001_B" && aliveP2 === 1, `SD56-001_B(Q1297): 転醒時/アタック時は1回だけ発動し1体のみ破壊（残=${aliveP2}）`)
    // ガウルムが破壊されていれば手札に戻らずトラッシュにある
    if (!sQ1297.players.p2.field.spirits.includes(g1)) {
        assert(sQ1297.players.p2.trashCards.includes(GAURUM) && !sQ1297.players.p2.hand.includes(GAURUM), "SD56-001_B: 破壊時効果を発揮させずトラッシュへ")
    }
    void g2
    passBattleToEnd(sQ1297)

    // 4-4. 転醒（自分のバースト発動後）＆動かない条件（カウント4以上・コスト4以下・Lvコスト+1）
    const sBurst = makeState(false)
    sBurst.turnPlayer = "p2"
    sBurst.priorityPlayer = "p2"
    const oniBurst = putSpirit(sBurst, "p1", "SD56-001", 1)
    placeBurst(sBurst, "p1", ALEX_BURST)
    const p2AtkB = putSpirit(sBurst, "p2", VANILLA, 1)
    act(sBurst, "p2", { type: "attack", instanceId: p2AtkB.instanceId })
    passBattleToEnd(sBurst)
    assert(oniBurst.cardId === "SD56-001_B" && countOf(sBurst, "p1") === 1, "SD56-001: 自分のバースト発動後に転醒する")

    const sNegC4 = makeState(false)
    addCount(sNegC4, "p1", 4)
    const oniC4 = putSpirit(sNegC4, "p1", "SD56-001", 1)
    act(sNegC4, "p1", { type: "attack", instanceId: oniC4.instanceId })
    assert(oniC4.cardId === "SD56-001", "SD56-001: カウント4以上では転醒しない")

    const sNegCost4 = makeState(false)
    const oniWait = putSpirit(sNegCost4, "p1", "SD56-001", 1)
    const atkC4 = putSpirit(sNegCost4, "p1", RED_KIGEN_C4, 1) // コスト4
    act(sNegCost4, "p1", { type: "attack", instanceId: atkC4.instanceId })
    assert(oniWait.cardId === "SD56-001", "SD56-001: コスト4以下の赤スピリットのアタックでは転醒しない")

    const sNegBlue = makeState(false)
    const oniWaitB = putSpirit(sNegBlue, "p1", "SD56-001", 1)
    const atkBlue = putSpirit(sNegBlue, "p1", BLUE_VANILLA, 1) // 青（赤/白以外）
    act(sNegBlue, "p1", { type: "attack", instanceId: atkBlue.instanceId })
    assert(oniWaitB.cardId === "SD56-001", "SD56-001: 赤/白以外のスピリットのアタックでは転醒しない")

    // 4-5. FTS-3【追撃】：画面（canAttackInCurrentPosture）・サーバー（validateAttack/doAttack）・CPU（legalMoves）が同じ1つの判定を見る
    const sTsui = makeState(false)
    sTsui.players.p2.life = 10
    const tsui = putSpirit(sTsui, "p1", "SD56-001", 3) // Lv2
    const normalRested = putSpirit(sTsui, "p1", VANILLA, 1)
    exhaustSpirit(sTsui, "p1", normalRested, { kind: "declaration", actorPid: "p1" })

    // 1回目アタック → 転醒して疲労状態（SD56-001_B、heavyRested=false）
    act(sTsui, "p1", { type: "attack", instanceId: tsui.instanceId })
    passBattleToEnd(sTsui)
    assert(tsui.cardId === "SD56-001_B" && tsui.isRested === true && !tsui.heavyRested, "FTS-3: 1回目アタックで疲労状態のSD56-001_Bになる")

    // 疲労状態の【追撃】持ち → 画面・サーバー・CPU すべてアタック可！通常の疲労スピリットは不可
    const view1 = viewFor(sTsui, { kind: "player", pid: "p1" })
    const tsuiView1 = view1.players.p1.field.spirits.find((sp) => sp.instanceId === tsui.instanceId)!
    const normView1 = view1.players.p1.field.spirits.find((sp) => sp.instanceId === normalRested.instanceId)!
    assert(canAttackInCurrentPosture(view1, "p1", tsuiView1) === true, "FTS-3(画面): 疲労状態の【追撃】持ちはアタック可能")
    assert(canAttackInCurrentPosture(view1, "p1", normView1) === false, "FTS-3(画面): 通常の疲労スピリットはアタック不可")
    assert(validateAttack(sTsui, "p1", tsui.instanceId) === null, "FTS-3(サーバー): 疲労状態の【追撃】持ちはアタック可能")
    assert(validateAttack(sTsui, "p1", normalRested.instanceId) !== null, "FTS-3(サーバー): 通常の疲労スピリットはアタック不可")
    const cpuMoves1 = enumerateLegalMoves(sTsui, "p1")
    assert(cpuMoves1.some((m) => m.action.type === "attack" && m.action.instanceId === tsui.instanceId), "FTS-3(CPU): 疲労状態の【追撃】持ちが合法手に含まれる")
    assert(!cpuMoves1.some((m) => m.action.type === "attack" && m.action.instanceId === normalRested.instanceId), "FTS-3(CPU): 通常の疲労スピリットは合法手に含まれない")

    // 【追撃】で2回目アタック → 重疲労（heavyRested=true）になる
    const lifeBeforeTsui = sTsui.players.p2.life
    act(sTsui, "p1", { type: "attack", instanceId: tsui.instanceId })
    assert(tsui.heavyRested === true && tsui.isRested === true, "FTS-3: 【追撃】アタックで重疲労状態になる")
    passBattleToEnd(sTsui)
    assert(sTsui.players.p2.life === lifeBeforeTsui - 2, "FTS-3: 【追撃】アタックでLv2赤シンボル+1込み2点ダメージ")

    // 重疲労状態 → 画面・サーバー・CPU すべてアタック不可
    const view2 = viewFor(sTsui, { kind: "player", pid: "p1" })
    const tsuiView2 = view2.players.p1.field.spirits.find((sp) => sp.instanceId === tsui.instanceId)!
    assert(canAttackInCurrentPosture(view2, "p1", tsuiView2) === false, "FTS-3(画面): 重疲労状態はアタック不可")
    assert(validateAttack(sTsui, "p1", tsui.instanceId) !== null, "FTS-3(サーバー): 重疲労状態はアタック不可")
    assert(!enumerateLegalMoves(sTsui, "p1").some((m) => m.action.type === "attack" && m.action.instanceId === tsui.instanceId), "FTS-3(CPU): 重疲労状態は合法手に含まれない")

    // 1回回復 → 疲労状態に戻り、再び【追撃】でアタック可能
    refreshSpirit(sTsui, "p1", tsui)
    assert(!tsui.heavyRested && tsui.isRested === true, "FTS-3: 重疲労を1回回復すると疲労状態になる")
    assert(validateAttack(sTsui, "p1", tsui.instanceId) === null, "FTS-3: 1回回復後の疲労状態から再度【追撃】可能")

    // 「疲労せずにアタックできる」（BS39-032 癸の獣戦艦キングオックス5世）と重なっても、【追撃】で出たアタックは重疲労する。
    // この効果は系統：「神皇」/「十冠」限定なので、テストの間だけ系統を足す
    const oniFamily = getCard("SD56-001_B").family!
    oniFamily.push("神皇")
    for (const rested of [false, true]) {
        const sNoEx = makeState(false)
        putSpirit(sNoEx, "p1", "BS39-032", 1)
        const oni = putSpirit(sNoEx, "p1", "SD56-001_B", 1)
        oni.isRested = rested
        act(sNoEx, "p1", { type: "attack", instanceId: oni.instanceId })
        assert(sNoEx.battle !== null && oni.isRested === rested && (oni.heavyRested === true) === rested, rested ? "FTS-3: 疲労しない効果があっても、【追撃】のアタックは重疲労する" : "FTS-3: 疲労しない効果があれば、回復状態からのアタックでは疲労しない")
    }
    oniFamily.splice(oniFamily.indexOf("神皇"), 1)

    // アタック不可（ピュアエリクサー）を受けているときは【追撃】でもアタック不可
    sTsui.players.p1.hand = [MAGIC_CANT_ATTACK]
    sTsui.players.p1.reserve = 6
    const p1FlashAtk = putSpirit(sTsui, "p1", BLUE_VANILLA, 1)
    act(sTsui, "p1", { type: "attack", instanceId: p1FlashAtk.instanceId })
    castFlashMagic(sTsui, "p1", 0)
    passBattleToEnd(sTsui)
    exhaustSpirit(sTsui, "p1", tsui, { kind: "declaration", actorPid: "p1" })
    assert(validateAttack(sTsui, "p1", tsui.instanceId) !== null, "FTS-3: アタック不可効果中は【追撃】でもアタック不可")
    assert(!enumerateLegalMoves(sTsui, "p1").some((m) => m.action.type === "attack" && m.action.instanceId === tsui.instanceId), "FTS-3(CPU): アタック不可効果中は合法手に含まれない")

    // 場離れで表面IDに戻る（p1の場のスピリットを tsui のみにしてバウンス）
    sTsui.players.p1.field.spirits = [tsui]
    sTsui.players.p2.hand = [MAGIC_BOUNCE]
    sTsui.players.p2.reserve = 6
    sTsui.turnPlayer = "p2"
    sTsui.priorityPlayer = "p2"
    sTsui.phase = "attack"
    const p2BounceAtk = putSpirit(sTsui, "p2", VANILLA, 1)
    act(sTsui, "p2", { type: "attack", instanceId: p2BounceAtk.instanceId })
    castFlashMagic(sTsui, "p2", 0)
    assert(sTsui.players.p1.hand.includes("SD56-001") && checkNoBackFaceOffField(sTsui) === null, "SD56-001_B: バウンスで表面ID(SD56-001)に戻る")
}

// ============================================================
console.log("=== 5. SD56-003（海皇龍シーマ・クリークII / 竜宮城） ===")
// ============================================================
{
    // 5-1. 表 召喚時：覇皇/雄将のスピリット2体に1個ずつボイドからコアを置く（1体しかいなければ1個だけ）
    const sSum1 = makeState(false)
    sSum1.phase = "main"
    sSum1.players.p1.hand = ["SD56-003"]
    sSum1.players.p1.reserve = 8
    const allyYusho = putSpirit(sSum1, "p1", YUSHO_C3, 1)
    const allyNon = putSpirit(sSum1, "p1", VANILLA, 1)
    act(sSum1, "p1", { type: "summon", handIndex: 0 })
    const sima1 = sSum1.players.p1.field.spirits.find((sp) => sp.cardId === "SD56-003")!
    assert(sima1.cores === 2 && allyYusho.cores === 2 && allyNon.cores === 1, "SD56-003: 召喚時効果で覇皇/雄将の2体に1個ずつボイドからコアを置く")

    const sSum2 = makeState(false)
    sSum2.phase = "main"
    sSum2.players.p1.hand = ["SD56-003"]
    sSum2.players.p1.reserve = 8
    act(sSum2, "p1", { type: "summon", handIndex: 0 })
    const sima2 = sSum2.players.p1.field.spirits.find((sp) => sp.cardId === "SD56-003")!
    assert(sima2.cores === 2, "SD56-003: 対象が自身1体のみのときは1個だけ置く（同じスピリットに2個置けない）")

    // 5-2. 表 Lv2〜3 相手ターン：手札保護（ズ・ガインのランダム破棄を防ぐ）＋スピリット1体からのライフ減少上限1（ダブルシンボル・アルティメット例外・Lv1例外）
    const sDef = makeState(false)
    sDef.turnPlayer = "p2"
    sDef.priorityPlayer = "p2"
    putSpirit(sDef, "p1", "SD56-003", 3) // Lv2
    sDef.players.p1.hand = [VANILLA, BLUE_VANILLA]
    const zugain = putSpirit(sDef, "p2", ZUGAIN, 8) // Lv3（cores 8）アタック時手札破棄
    act(sDef, "p2", { type: "attack", instanceId: zugain.instanceId })
    assert(sDef.players.p1.hand.length === 2, "SD56-003(Lv2/相手ターン): 手札保護で相手の手札破棄を受けない")
    passBattleToEnd(sDef)

    // ダブルシンボル（ノヴァ）の攻撃が1点に抑えられる
    const nova = putSpirit(sDef, "p2", NOVA_2SYM, 1)
    const lifeBeforeNova = sDef.players.p1.life
    act(sDef, "p2", { type: "attack", instanceId: nova.instanceId })
    passBattleToEnd(sDef)
    assert(sDef.players.p1.life === lifeBeforeNova - 1, "SD56-003(Lv2/相手ターン): ダブルシンボルのスピリットでもライフは1しか減らない")

    // 別のスピリット（バニラ）の攻撃は別カウントなのでさらに1減る
    const otherSp = putSpirit(sDef, "p2", VANILLA, 1)
    const lifeBeforeOther = sDef.players.p1.life
    act(sDef, "p2", { type: "attack", instanceId: otherSp.instanceId })
    passBattleToEnd(sDef)
    assert(sDef.players.p1.life === lifeBeforeOther - 1, "SD56-003(Lv2/相手ターン): 別のスピリットからは別途1減る")

    // アルティメットは対象外（制限されない）
    const sUlt = makeState(false)
    sUlt.turnPlayer = "p2"
    sUlt.priorityPlayer = "p2"
    putSpirit(sUlt, "p1", "SD56-003", 3) // Lv2
    const ult = createInstance(ULT_RED, sUlt.turn, 3)
    sUlt.players.p2.field.ultimates.push(ult)
    const brUlt = createInstance(BRAVE_C3, sUlt.turn, 0)
    // アルティメットのアタックは通常通り通ることを確認
    const lifeBeforeUlt = sUlt.players.p1.life
    act(sUlt, "p2", { type: "attack", instanceId: ult.instanceId })
    passBattleToEnd(sUlt)
    assert(sUlt.players.p1.life === lifeBeforeUlt - 1, "SD56-003(Lv2): アルティメットのアタックは制限外")
    void brUlt

    // 5-3. 転醒（相手の効果でフィールドを離れるとき）：スピリット→ネクサスで合体ブレイヴが必ず分離する！
    const sFlip = makeState(false)
    sFlip.turnPlayer = "p2"
    sFlip.priorityPlayer = "p2"
    const simaFlip = putSpirit(sFlip, "p1", "SD56-003", 2)
    const brSep = createInstance(BRAVE_C3, sFlip.turn, 0)
    attachBrave(sFlip, "p1", simaFlip, brSep)
    const p2Atk = putSpirit(sFlip, "p2", VANILLA, 1)
    sFlip.players.p2.hand = [MAGIC_BOUNCE]
    act(sFlip, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    castFlashMagic(sFlip, "p2", 0)
    flushBraveKeeps(sFlip)
    assert(sFlip.players.p1.field.nexuses.includes(simaFlip) && simaFlip.cardId === "SD56-003_B", "SD56-003: 相手バウンスに対して転醒しネクサス(竜宮城)として場に残る")
    assert(bravesOf(sFlip.players.p1, simaFlip).length === 0, "SD56-003: ネクサスへの転醒でスピリット用ブレイヴは分離する")
    assert(countOf(sFlip, "p1") === 1, "SD56-003: 転醒でカウント+1")
    passBattleToEnd(sFlip)

    // 5-4. 転醒（動かない）：カウント4以上 / 効果発揮させない破壊（SD56-001_B のアタック時破壊）
    const sNoFlipC4 = makeState(false)
    addCount(sNoFlipC4, "p1", 4)
    sNoFlipC4.turnPlayer = "p2"
    sNoFlipC4.priorityPlayer = "p2"
    const simaC4 = putSpirit(sNoFlipC4, "p1", "SD56-003", 1)
    const p2AtkC4 = putSpirit(sNoFlipC4, "p2", VANILLA, 1)
    sNoFlipC4.players.p2.hand = [MAGIC_BOUNCE]
    act(sNoFlipC4, "p2", { type: "attack", instanceId: p2AtkC4.instanceId })
    castFlashMagic(sNoFlipC4, "p2", 0)
    assert(sNoFlipC4.players.p1.hand.includes("SD56-003"), "SD56-003: カウント4以上では転醒できず手札に戻る")

    // 5-5. 裏面（竜宮城）：両ターン手札保護 ＋ 自分のバースト発動後にボイドから1コア（同名ターン1制限：2枚あっても1回だけ）
    const sCastle = makeState(false)
    sCastle.turnPlayer = "p2"
    sCastle.priorityPlayer = "p2"
    // 2枚の SD56-003 を実カード転醒させて 竜宮城 を2つ並べる
    const c1 = putSpirit(sCastle, "p1", "SD56-003", 1)
    const c2 = putSpirit(sCastle, "p1", "SD56-003", 1)
    const p2At = putSpirit(sCastle, "p2", VANILLA, 1)
    sCastle.players.p2.hand = [MAGIC_BOUNCE, MAGIC_BOUNCE]
    sCastle.players.p2.reserve = 10
    act(sCastle, "p2", { type: "attack", instanceId: p2At.instanceId })
    castFlashMagic(sCastle, "p2", 0)
    castFlashMagic(sCastle, "p2", 0)
    assert(c1.cardId === "SD56-003_B" && c2.cardId === "SD56-003_B", "SD56-003_B: 竜宮城が2枚並ぶ")

    // 竜宮城2枚ある状態で p1 のバースト発動 → 同名ターン1なのでボイドから増えるコアは1個だけ！
    // （アレックス自身のコア+1と合わせてボイドから+2、竜宮城が2回動けば+3になる）
    const ownTotalCores = (st: GameState) =>
        st.players.p1.life +
        st.players.p1.reserve +
        st.players.p1.trashCores +
        st.players.p1.field.spirits.reduce((sum, sp) => sum + sp.cores, 0) +
        st.players.p1.field.nexuses.reduce((sum, nx) => sum + nx.cores, 0)
    placeBurst(sCastle, "p1", ALEX_BURST)
    const p1TotalBefore = ownTotalCores(sCastle)
    passBattleToEnd(sCastle)
    const p1VoidGain = ownTotalCores(sCastle) - p1TotalBefore
    assert(p1VoidGain === 2, `SD56-003_B: 竜宮城が2枚あっても同名ターン1で1コアしか増えない（アレックス+1と合わせて計+2、実際=${p1VoidGain}）`)

    // 裏面の手札保護（相手ターン）＆場離れで表面ID（SD56-003）に戻る
    sCastle.turnPlayer = "p2"
    sCastle.priorityPlayer = "p2"
    sCastle.phase = "attack"
    sCastle.players.p1.hand = [VANILLA, BLUE_VANILLA]
    const zugain2 = putSpirit(sCastle, "p2", ZUGAIN, 8)
    act(sCastle, "p2", { type: "attack", instanceId: zugain2.instanceId })
    assert(sCastle.players.p1.hand.length === 2, "SD56-003_B: 竜宮城の手札保護で相手の手札破棄を受けない")

    sCastle.players.p2.hand = [MAGIC_DESTROY_NEXUS]
    sCastle.players.p2.reserve = 6
    castFlashMagic(sCastle, "p2", 0)
    assert(sCastle.players.p1.trashCards.includes("SD56-003") && checkNoBackFaceOffField(sCastle) === null, "SD56-003_B: 破壊されると表面ID(SD56-003)でトラッシュへ")
}

// ============================================================
console.log("=== 6. 対話選択（interactiveTargets: true）での転醒＋コア移動 ===")
// ============================================================
{
    const s = makeState(true)
    const nex = putNexus(s, "p1", "SD55-010", 0)
    const atk = putSpirit(s, "p1", RED_KIGEN_C3, 1)
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "対話: 転醒の確認プロンプトが出る")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "対話: コア移動元の選択プロンプトが出る")
    const resOpt = s.pendingChoice!.options!.find((o) => o.includes("リザーブ"))!
    act(s, "p1", { type: "resolveChoice", option: resOpt })
    assert(nex.cardId === "SD55-010_B" && nex.cores === 1 && s.pendingChoice === null, "対話: リザーブから1コア移動して転醒が完了し選択待ちが残らない")
}

void putOnField
void MAGIC_DESTROY_4000
console.log("part2415: OK")
