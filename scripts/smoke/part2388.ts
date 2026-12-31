// smoke パート2388（転醒編 SD5558 u06：SD56-CP01・SD56-RV002・SD58-014 と部品 F5558-3・F5558-4・F5558-21）
// 根拠：docs/design/SD5558_PLAN.md・docs/design/SD5558_PARTS.md・Q24288・Q24289・Q24290・Q24291・Q26678・Q26679・Q26680
import {
    act,
    assert,
    createGame,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    resolveAction,
    type GameState,
    type PlayerId,
} from "./helpers"
import { fireOwnBurstActivated } from "../../server/src/logic/keywords/burst"
import { countSymbols, instColors } from "../../shared/rules"

const HAJIME = "SD56-CP01" // 覇王 陽昇 ハジメ（創界神ネクサス・赤・コスト3）
const DOSU = "SD56-RV002" // ドス・モンキ（スピリット・赤・コスト3・雄将/皇獣）
const PICK = "SD58-014" // ピックシュート「Gt」（マジック・黄・コスト4・詩姫・【タイプ：歌】）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const LORD_DRAGON = "SD06-007" // 英雄龍ロード・ドラゴン（赤・コスト6・覇皇/戦竜・バースト召喚）
const KINTAROG = "BS14-010" // 皇牙獣キンタローグ・ベアー（赤・コスト6・覇皇/皇獣・バーストBP4000以下2体破壊）
const BAKUEN = "SD06-015" // 覇王爆炎撃（赤・コスト6・バースト持ちマジック）
const ZEKKOU = "SD06-016" // 絶甲氷盾（白・コスト4・バースト持ちマジック）
const SEAL_NEXUS = "BS38-062" // 緑・コスト4・ネクサス・Lv2『自分のアタックステップ』【封印時】相手はバーストを発動できない
const COST6_LOCK = "BSC20-009" // 緑・コスト6・スピリット・Lv2『自分のアタックステップ』[ソウルコア]持ちの間、相手はバーストを発動できない
const COST1_REVIVE = "BS02-052" // 黄・コスト1・スピリット・Lv3(BP3000)『相手のアタックステップ』相手効果で破壊されたとき残る
const NON_YUSHO_OPENER = "BS47-028" // 緑・コスト3・スピリット（非雄将）・召喚時デッキ上3枚オープン
const DIVA = "BSC33-041" // 黄・コスト3・スピリット（系統：詩姫）

console.log("=== 前提: 対象カード・補助カードの機械確認 ===")
{
    assert(getCard(HAJIME).name === "覇王 陽昇 ハジメ" && getCard(HAJIME).nexusKind === "grandwalker", "SD56-CP01は創界神ネクサス")
    assert(getCard(DOSU).name === "ドス・モンキ" && getCard(DOSU).family.includes("雄将"), "SD56-RV002は雄将スピリット")
    assert(getCard(PICK).name === "ピックシュート「Gt」" && getCard(PICK).typeTags?.includes("歌") === true, "SD58-014は【タイプ：歌】マジック")
    assert(getCard(SEAL_NEXUS).cost === 4 && getCard(SEAL_NEXUS).type === "nexus", "BS38-062はコスト4ネクサス")
    assert(getCard(COST6_LOCK).cost === 6 && getCard(COST6_LOCK).type === "spirit", "BSC20-009はコスト6スピリット")
    assert(getCard(COST1_REVIVE).cost === 1 && getCard(COST1_REVIVE).type === "spirit", "BS02-052はコスト1スピリット")
    assert(getCard(KINTAROG).family.includes("覇皇"), "BS14-010は覇皇")
    assert(!getCard(NON_YUSHO_OPENER).family.includes("雄将"), "BS47-028は雄将ではない")
    assert(getCard(DIVA).family.includes("詩姫"), "BSC33-041は詩姫")
}

function makeGame(): GameState {
    return createGame("room-2388", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
}

function makeAttackFlashState(turnPlayer: PlayerId, flashTurn: PlayerId): GameState {
    const state = makeGame()
    state.turn = 2
    state.turnPlayer = turnPlayer
    state.phase = "attack"
    state.players.p1.reserve = 10
    state.players.p2.reserve = 10
    state.players.p1.hand = []
    state.players.p2.hand = []
    const atk = putOnField(state, turnPlayer, VANILLA, 1)
    act(state, turnPlayer, { type: "attack", instanceId: atk.instanceId })
    const defender: PlayerId = turnPlayer === "p1" ? "p2" : "p1"
    if (flashTurn !== defender) {
        act(state, defender, { type: "pass" })
    }
    return state
}

// =============================================================================
// 1. SD56-CP01 覇王 陽昇 ハジメ
// =============================================================================
console.log("=== 1. SD56-CP01: 配置時神託・同名制限・マジック使用神託（Q24288/Q24289）・白シンボル ===")
{
    // 配置時神託：3枚中対象2枚でコア+2
    const state = makeGame()
    state.turnPlayer = "p1"
    state.phase = "main"
    state.players.p1.reserve = 10
    state.players.p1.hand = [HAJIME, HAJIME]
    // デッキ先頭3枚：対象2枚（LORD_DRAGON, BAKUEN）＋非対象1枚（VANILLA）
    state.players.p1.deck = [LORD_DRAGON, BAKUEN, VANILLA, VANILLA, VANILLA]
    act(state, "p1", { type: "setNexus", handIndex: 0 })
    const hajime1 = state.players.p1.field.grandwalkers.find((g) => g.cardId === HAJIME)!
    assert(hajime1 !== undefined, "1枚目のSD56-CP01が配置された")
    assert(hajime1.cores === 2, `配置時神託で対象2枚分のコア2個が置かれる (got ${hajime1.cores})`)
    assert(state.players.p1.trashCards.length === 3, "デッキ上3枚がトラッシュに置かれた")

    // CP01-2: シンボルは白としても扱うが、色そのものは赤のまま
    assert(countSymbols(state.players.p1, ["red"]) >= 1 && countSymbols(state.players.p1, ["white"]) >= 1, "Lv2ハジメのシンボルに赤と白がある")
    const cols = instColors(hajime1)
    assert(cols.includes("red") && !cols.includes("white"), `ハジメの色自体は赤のまま (got ${cols.join(",")})`)

    // 同名創界神が既にあると、2枚目の配置時神託は使えない
    state.players.p1.deck = [LORD_DRAGON, BAKUEN, ZEKKOU, VANILLA]
    act(state, "p1", { type: "setNexus", handIndex: 0 })
    const hajime2 = state.players.p1.field.grandwalkers.filter((g) => g.cardId === HAJIME)[1]!
    assert(hajime2 !== undefined, "2枚目のSD56-CP01も配置できる")
    assert(hajime2.cores === 0, `同名創界神が既にあるため2枚目は配置時神託しない (got ${hajime2.cores})`)
    assert(state.players.p1.deck.length === 4, "2枚目配置でデッキが削られていない")
}

{
    // Q24288: バースト効果を持つマジックを手札から使用すると《神託》でコア+1
    const state = makeGame()
    state.turnPlayer = "p1"
    state.phase = "main"
    state.players.p1.reserve = 10
    const hajime = putOnField(state, "p1", HAJIME, 0)
    state.players.p1.hand = [ZEKKOU]
    act(state, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(hajime.cores === 1, `Q24288: バースト持ちマジック使用で神託コア+1 (got ${hajime.cores})`)
}

{
    // Q24289: バースト効果を持つマジックをバースト発動しても《神託》しない
    const state = makeAttackFlashState("p2", "p1")
    const hajime = putOnField(state, "p1", HAJIME, 0)
    placeBurst(state, "p1", ZEKKOU)
    // p1のライフ減少後で絶甲氷盾をバースト発動
    state.players.p1.life = 5
    resolveAction(state, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(state.players.p1.burst === null, "絶甲氷盾がバースト発動した")
    assert(hajime.cores === 0, `Q24289: マジックのバースト発動では神託しない (got ${hajime.cores})`)
}

console.log("=== 2. SD56-CP01【神技：4】F5558-3：バースト発動後までコスト5以下の相手スピリット/ネクサス効果停止（Q24290/Q24291） ===")
{
    // Q24290（動く）: 相手のコスト4ネクサス BS38-062（【封印時】Lv2 相手はバースト発動不可）がいても、
    // SD56-CP01 の【神技：4】で系統：「覇皇」バースト（SD06-007）を発動して召喚できる。発動後は抑制終了
    const state = makeAttackFlashState("p2", "p1")
    enableSoulCore(state)
    state.players.p2.soulCore = { zone: "life" } // 【封印時】成立
    const lockNexus = putOnField(state, "p2", SEAL_NEXUS, 2) // Lv2
    const hajime = putOnField(state, "p1", HAJIME, 4)
    placeBurst(state, "p1", LORD_DRAGON)
    const err = handleAction(state, "p1", { type: "activateAbility", instanceId: hajime.instanceId, effectId: "SD56-CP01-e2" })
    assert(err === null, `Q24290: コスト4のバースト封じネクサスがいても神技を起動できる (err=${err})`)
    assert(hajime.cores === 1, `神技でコア4個消費後、ロード・ドラゴン召喚の《神託》で+1 (got ${hajime.cores})`)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === LORD_DRAGON), "Q24290: コスト4のバースト封じを無視して覇皇バーストを召喚できた")
    assert((state.burstEffectSuppressions?.length ?? 0) === 0, "バースト発動後は抑制が片付いている")
    // 発動後は BS38-062 の効果が復活しているため、別のバーストは発動できない
    assert(lockNexus.cores === 2, "BS38-062は場に残っている")
}

{
    // Q24291（動く）: 相手のコスト1スピリット BS02-052（Lv3 相手効果破壊時に残る）を、
    // SD56-CP01【神技：4】で発動した BS14-010（覇皇・BP4000以下破壊）で破壊すると、
    // フィールドを離れるときの効果（reviveOnDestroy）が発揮できず破壊される
    const state = makeAttackFlashState("p1", "p1")
    const hajime = putOnField(state, "p1", HAJIME, 4)
    const target = putOnField(state, "p2", COST1_REVIVE, 3) // Lv3 (BP3000)
    placeBurst(state, "p1", KINTAROG)
    act(state, "p1", { type: "activateAbility", instanceId: hajime.instanceId, effectId: "SD56-CP01-e2" })
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === target.instanceId), "Q24291: コスト5以下の相手の離れるとき効果（reviveOnDestroy）が発揮できず破壊された")
    assert(state.players.p2.trashCards.includes(COST1_REVIVE), "BS02-052がトラッシュに置かれている")
    assert((state.burstEffectSuppressions?.length ?? 0) === 0, "バースト発動後は抑制が解除されている")

    // バースト発動後は抑制が終わっているので、同じアタックステップ中に別効果で破壊した BS02-052 は残れる
    const target2 = putOnField(state, "p2", COST1_REVIVE, 3)
    resolveAction(state, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 4000 } })
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === target2.instanceId), "バースト発動後は抑制が終わっており、BS02-052のreviveOnDestroyが再び発揮できる")
}

{
    // 動かない: コスト6以上の相手のスピリット（BSC20-009・コスト6・ソウルコア持ちでバースト発動不可）は止まらない
    const state = makeAttackFlashState("p2", "p1")
    enableSoulCore(state)
    const lockSp = putOnField(state, "p2", COST6_LOCK, 3) // Lv2
    state.players.p2.soulCore = { zone: "instance", instanceId: lockSp.instanceId }
    const hajime = putOnField(state, "p1", HAJIME, 4)
    placeBurst(state, "p1", LORD_DRAGON)
    const err = handleAction(state, "p1", { type: "activateAbility", instanceId: hajime.instanceId, effectId: "SD56-CP01-e2" })
    assert(err !== null, "コスト6のバースト封じスピリットは止まらないため神技は起動不可")
    assert(state.players.p1.burst === LORD_DRAGON, "バーストは発動していない")
    assert((state.burstEffectSuppressions?.length ?? 0) === 0, "判定後に一時抑制が残らない")
}

console.log("=== 3. SD56-CP01【神域】Lv2『自分のバースト発動後』＆対話再開での抑制片付け ===")
{
    // 動く（対話モード）：神技でバースト発動→バースト発動後に神域（SD56-CP01-e3）で手札のバーストをセットし、その後抑制が片付く
    const state = makeAttackFlashState("p2", "p1")
    state.interactiveTargets = true
    enableSoulCore(state)
    state.players.p2.soulCore = { zone: "life" }
    putOnField(state, "p2", SEAL_NEXUS, 2)
    const hajime = putOnField(state, "p1", HAJIME, 5) // 4個消費後も1個残ってLv2維持
    placeBurst(state, "p1", LORD_DRAGON)
    state.players.p1.hand = [ZEKKOU]
    let err = handleAction(state, "p1", { type: "activateAbility", instanceId: hajime.instanceId, effectId: "SD56-CP01-e2" })
    assert(err === null, `対話モードで神技起動成功 (err=${err})`)
    // 神域の任意選択・カード選択を解決
    let guard = 0
    while (state.pendingChoice && guard++ < 10) {
        const pc = state.pendingChoice
        if (pc.kind === "option") {
            err = handleAction(state, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        } else if (pc.kind === "card") {
            err = handleAction(state, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        } else if (pc.kind === "target") {
            err = handleAction(state, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            throw new Error(`想定外の pendingChoice: ${pc.kind}`)
        }
        assert(err === null, `対話応答成功: ${err}`)
    }
    assert(state.players.p1.field.spirits.some((s) => s.cardId === LORD_DRAGON), "対話モードでも覇皇バーストを召喚できた")
    assert(state.players.p1.burst === ZEKKOU, `神域Lv2で手札の絶甲氷盾をセットできた (got ${state.players.p1.burst})`)
    assert((state.burstEffectSuppressions?.length ?? 0) === 0, "神域の対話完了後に抑制が確実に片付いている")
}

{
    // 動かない: バースト発動開始時点で場にいなかった SD56-CP01 は、そのバーストの『自分のバースト発動後』では誘発しない
    const state = makeAttackFlashState("p1", "p1")
    const hajime = putOnField(state, "p1", HAJIME, 1) // Lv2
    state.players.p1.hand = [ZEKKOU]
    // before に hajime.instanceId を含めない（バースト中に場に出た想定）
    fireOwnBurstActivated(state, "p1", new Set<string>(), LORD_DRAGON)
    assert(state.players.p1.burst === null, "バースト発動開始時に場にいなかったハジメの神域は誘発しない")
    assert(hajime.cores === 1, "ハジメはLv2のまま")
}

// =============================================================================
// 2. SD56-RV002 ドス・モンキ & F5558-4
// =============================================================================
console.log("=== 4. SD56-RV002: 召喚時オープン回収・同名除外・F5558-4（雄将オープン追加回収） ===")
{
    // RV002-1（動く＋同名除外）＆ RV002-2（動く：Lv2自分のメインステップ、雄将スピリットの効果でオープンされた赤/白バースト持ちマジックを追加回収）
    const state = makeGame()
    state.turnPlayer = "p1"
    state.phase = "main"
    state.players.p1.reserve = 10
    // 場に Lv2 のドス・モンキを置いておく（RV002-2 が効く状態）
    putOnField(state, "p1", DOSU, 2)
    // 手札の2体目ドス・モンキを召喚してデッキ上3枚をオープン：
    // 1枚目: SD56-CP01（ハジメ含む枠で回収）
    // 2枚目: SD56-RV002（同名なので「ドス・モンキ以外の覇皇/雄将」枠では取れない→破棄）
    // 3枚目: SD06-015（赤・バースト持ちマジック→F5558-4で追加手札回収）
    state.players.p1.hand = [DOSU]
    state.players.p1.deck = [HAJIME, DOSU, BAKUEN, VANILLA]
    act(state, "p1", { type: "summon", handIndex: 0 })
    assert(state.players.p1.hand.includes(HAJIME), "RV002-1: ハジメを含むカードを手札に加えた")
    assert(!state.players.p1.hand.includes(DOSU), "RV002-1: 同名ドス・モンキは手札に加えられない")
    assert(state.players.p1.trashCards.includes(DOSU), "RV002-1: 同名ドス・モンキは破棄された")
    assert(state.players.p1.hand.includes(BAKUEN), "RV002-2 (F5558-4): 雄将スピリットの効果でオープンされた赤バースト持ちマジックを追加で手札に加えた")
}

{
    // RV002-1（2枠目も取れるケース）
    const state = makeGame()
    state.turnPlayer = "p1"
    state.phase = "main"
    state.players.p1.reserve = 10
    state.players.p1.hand = [DOSU]
    state.players.p1.deck = [HAJIME, LORD_DRAGON, VANILLA, VANILLA]
    act(state, "p1", { type: "summon", handIndex: 0 })
    assert(state.players.p1.hand.includes(HAJIME), "ハジメ枠を回収")
    assert(state.players.p1.hand.includes(LORD_DRAGON), "ドス・モンキ以外の覇皇/雄将枠を回収")
    assert(state.players.p1.trashCards.includes(VANILLA), "残りは破棄")
}

{
    // RV002-2（動かない1：雄将を持たないスピリットの効果でオープンされた場合は追加回収できない）
    const state = makeGame()
    state.turnPlayer = "p1"
    state.phase = "main"
    state.players.p1.reserve = 10
    putOnField(state, "p1", DOSU, 2) // Lv2
    state.players.p1.hand = [NON_YUSHO_OPENER]
    state.players.p1.deck = [BAKUEN, ZEKKOU, VANILLA, VANILLA]
    act(state, "p1", { type: "summon", handIndex: 0 })
    assert(!state.players.p1.hand.includes(BAKUEN) && !state.players.p1.hand.includes(ZEKKOU), "F5558-4: 非雄将スピリットの効果でオープンされたマジックは追加回収できない")
}

{
    // RV002-2（動かない2：相手ターンでは効かない／Lv1では効かない）
    const state = makeGame()
    state.turnPlayer = "p2"
    state.phase = "main"
    state.players.p1.reserve = 10
    const dosu = putOnField(state, "p1", DOSU, 2) // Lv2 だが相手ターン
    state.players.p1.deck = [BAKUEN, VANILLA, VANILLA, VANILLA]
    resolveAction(
        state,
        "p1",
        dosu,
        { type: "sequence", keepScope: true, actions: [{ type: "revealOpen", count: 3 }, { type: "moveCards", from: "revealed", dest: "trash", count: "all" }] },
    )
    assert(!state.players.p1.hand.includes(BAKUEN), "F5558-4: 相手ターンでは追加回収できない")

    // Lv1（コア1）では自分のメインステップでも効かない
    state.turnPlayer = "p1"
    dosu.cores = 1
    state.players.p1.deck = [ZEKKOU, VANILLA, VANILLA, VANILLA]
    resolveAction(
        state,
        "p1",
        dosu,
        { type: "sequence", keepScope: true, actions: [{ type: "revealOpen", count: 3 }, { type: "moveCards", from: "revealed", dest: "trash", count: "all" }] },
    )
    assert(!state.players.p1.hand.includes(ZEKKOU), "F5558-4: Lv1では追加回収できない")
}

// =============================================================================
// 3. SD58-014 ピックシュート「Gt」 & F5558-21
// =============================================================================
console.log("=== 5. SD58-014: F5558-21（詩姫離脱後の無償使用・同名ターン1回・Q26678/Q26679/Q26680） ===")
{
    // 相手の効果で diva1 を破壊（makeAttackFlashState で p2 側にアタック用 VANILLA が1体いるので、diva破壊用の場を整える）
    const state = makeGame()
    state.turn = 2
    state.turnPlayer = "p2"
    state.phase = "main"
    state.players.p1.hand = [PICK, PICK]
    state.players.p2.hand = []
    state.players.p1.reserve = 0 // コストを払えない状態（無償使用の証明）
    state.players.p2.reserve = 10
    const diva1 = putOnField(state, "p1", DIVA, 1)
    const diva2 = putOnField(state, "p1", DIVA, 1)
    const opp1 = putOnField(state, "p2", VANILLA, 1) // BP1000 -> BP-10000でBP0破壊
    const opp2 = putOnField(state, "p2", VANILLA, 1)

    // 相手の効果で diva1 を破壊
    resolveAction(state, "p2", opp1, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(!state.players.p1.field.spirits.some((s) => s.instanceId === diva1.instanceId), "diva1は破壊された")
    assert(state.players.p1.trashCards.includes(DIVA), "Q26678: diva1がトラッシュに置かれた後に発動している")
    assert(state.players.p1.hand.length === 1, `1枚目のピックシュートが無償使用された (hand=${state.players.p1.hand.length})`)
    assert(state.players.p1.field.magics.some((m) => m.cardId === PICK), "014-3: 使用後にフィールドに置かれた")
    assert(state.players.p2.field.spirits.length === 1, `フラッシュ効果で相手スピリット1体をBP-10000して破壊 (remaining=${state.players.p2.field.spirits.length})`)
    assert(opp1.instanceId !== opp2.instanceId, "2体いたうちの1体が破壊された")

    // Q26679（動かない）: 同じターンに2体目の詩姫が相手によって破壊されても、手札の2枚目（同名）は使えない
    resolveAction(state, "p2", opp2, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(!state.players.p1.field.spirits.some((s) => s.instanceId === diva2.instanceId), "diva2も破壊された")
    assert(state.players.p1.hand.length === 1, "Q26679: 同名ターン1回のため2枚目は無償使用できない")
    assert(state.players.p2.field.spirits.length === 1, "2枚目が使われないため残りの相手スピリットは破壊されない")

    // Q26680（動かない）: フィールドに置かれたピックシュートは、コストを払っても再使用できない
    const fieldMagic = state.players.p1.field.magics.find((m) => m.cardId === PICK)!
    state.players.p1.reserve = 10
    const reuseErr = handleAction(state, "p1", { type: "activateAbility", instanceId: fieldMagic.instanceId, effectId: "SD58-014-e2" })
    assert(reuseErr !== null, "Q26680: フィールドに置かれたピックシュートは再使用できない")
}

{
    // 動く2（Q26678 消滅）: 相手のコア除去で詩姫が消滅しトラッシュに置かれた後に無償使用
    const state = makeGame()
    state.turn = 2
    state.turnPlayer = "p2"
    state.phase = "main"
    putOnField(state, "p1", DIVA, 1)
    const opp = putOnField(state, "p2", VANILLA, 1)
    state.players.p1.reserve = 0
    state.players.p1.hand = [PICK]
    resolveAction(state, "p2", opp, { type: "removeCores", from: ["spirit"], side: "opponent", target: "one", count: 1, to: "reserve" })
    assert(state.players.p1.trashCards.includes(DIVA), "詩姫が消滅してトラッシュに置かれた")
    assert(state.players.p1.hand.length === 0, "Q26678: 相手の効果による消滅後にも無償使用できる")
    assert(state.players.p2.field.spirits.length === 0, "相手スピリットがBP0破壊された")
}

{
    // 動く3（Q26678 バウンス）: 相手の効果で詩姫が手札に戻った後に無償使用
    const state = makeGame()
    state.turn = 2
    state.turnPlayer = "p2"
    state.phase = "main"
    putOnField(state, "p1", DIVA, 1)
    const opp = putOnField(state, "p2", VANILLA, 1)
    state.players.p1.reserve = 0
    state.players.p1.hand = [PICK]
    resolveAction(state, "p2", opp, { type: "return", to: "hand", count: 1 })
    assert(state.players.p1.hand.includes(DIVA), "詩姫が手札に戻った")
    assert(!state.players.p1.hand.includes(PICK), "Q26678: 相手の効果で手札に戻った後にも無償使用できる")
    assert(state.players.p2.field.spirits.length === 0, "相手スピリットがBP0破壊された")
}

{
    // 動く4（対話モード）: interactiveTargets=true で handFreeMagic 選択が出て承諾すると無償使用できる
    const state = makeGame()
    state.turn = 2
    state.turnPlayer = "p2"
    state.phase = "main"
    state.interactiveTargets = true
    putOnField(state, "p1", DIVA, 1)
    const opp = putOnField(state, "p2", VANILLA, 1)
    state.players.p1.reserve = 0
    state.players.p1.hand = [PICK]
    resolveAction(state, "p2", opp, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    // 破壊対象選択 → handFreeMagic 選択 → 対象選択 → placeSelfOnField 任意選択
    let sawHandFreeMagic = false
    let guard = 0
    while (state.pendingChoice && guard++ < 10) {
        const pc = state.pendingChoice
        let err: string | null = null
        if (pc.kind === "option") {
            if ("type" in pc.action && pc.action.type === "resolveHandFreeMagic") sawHandFreeMagic = true
            err = handleAction(state, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        } else if (pc.kind === "target") {
            err = handleAction(state, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            throw new Error(`想定外の pendingChoice: ${pc.kind}`)
        }
        assert(err === null, `対話応答成功: ${err}`)
    }
    assert(sawHandFreeMagic, "対話モードで handFreeMagic 選択が出た")
    assert(state.players.p1.hand.length === 0 && state.players.p1.field.magics.some((m) => m.cardId === PICK), "対話モードで無償使用＋フィールド置きまで完了")
    assert(state.players.p2.field.spirits.length === 0, "対話モードで相手スピリットを破壊した")
}

{
    // 動かない2: 自分の効果で詩姫が破壊されたときは無償使用できない
    const state = makeAttackFlashState("p1", "p1")
    putOnField(state, "p1", DIVA, 1)
    putOnField(state, "p2", VANILLA, 1)
    state.players.p1.reserve = 0
    state.players.p1.hand = [PICK]
    resolveAction(state, "p1", null, { type: "destroy", count: 1, side: "own" })
    assert(state.players.p1.hand.includes(PICK), "自分の効果で離れたときは無償使用できない")
}

{
    // 動かない3: 詩姫を持たない自分のスピリットが相手によって破壊されたときは無償使用できない
    const state = makeAttackFlashState("p2", "p2")
    putOnField(state, "p1", VANILLA, 1)
    const opp = putOnField(state, "p2", VANILLA, 1)
    state.players.p1.reserve = 0
    state.players.p1.hand = [PICK]
    resolveAction(state, "p2", opp, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(state.players.p1.hand.includes(PICK), "系統：「詩姫」を持たないスピリットが離れても無償使用できない")
}

console.log("✅ part2388 完了")
