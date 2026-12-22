// smoke パート1793（BS38 u06：N1 beforeOwnLifeDamagedFromHand・F11 revealOpen untilMatch・F12 freeSummonFromHand ownBurstActivated＋全9枚）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const C_070 = "BS38-070" // アルティメットサンダーボルト（緑・マジック・コスト3）
const C_CP05 = "BS38-CP05" // 獄風の探索者カゲロウ・シーカー（緑・アルティメット・コスト3）
const C_RV008 = "BS38-RV008" // ダンデラビット（緑・スピリット・コスト3）
const C_RV024 = "BS38-RV024" // 千刀鳥カクレイン（緑・ブレイヴ・コスト5・異魔神）
const C_RV037 = "BS38-RV037" // カシオペアシール（緑・マジック・コスト5）
const C_RVX03 = "BS38-RVX03" // 巨蟹武神キャンサード（緑・スピリット・コスト6）
const C_XX01 = "BS38-XX01" // 獄風の四魔卿ヴァンディール（緑・アルティメット・コスト8）
const C_030 = "BS38-030" // 癸械神機シャイングリフ（白・スピリット・コスト7）
const C_073 = "BS38-073" // リアクティブバリア（白・マジック・コスト4）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const WHITE_BURST = "SD06-016" // 絶甲氷盾（白・ライフ減少後バースト）
const RED_BURST = "BS38-060" // 赤ネクサスバースト（ライフ減少後）
const RED_ULT1 = "BS38-048" // 赤アルティメット
const RED_ULT2 = "BS38-049" // 赤アルティメット

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C_070).name === "アルティメットサンダーボルト" && getCard(C_070).type === "magic", "C_070")
    assert(getCard(C_CP05).name === "獄風の探索者カゲロウ・シーカー" && getCard(C_CP05).type === "ultimate", "C_CP05")
    assert(getCard(C_RV008).name === "ダンデラビット" && getCard(C_RV008).type === "spirit", "C_RV008")
    assert(getCard(C_RV024).name === "千刀鳥カクレイン" && getCard(C_RV024).type === "brave", "C_RV024")
    assert(getCard(C_RV037).name === "カシオペアシール" && getCard(C_RV037).type === "magic", "C_RV037")
    assert(getCard(C_RVX03).name === "巨蟹武神キャンサード" && getCard(C_RVX03).type === "spirit", "C_RVX03")
    assert(getCard(C_XX01).name === "獄風の四魔卿ヴァンディール" && getCard(C_XX01).type === "ultimate", "C_XX01")
    assert(getCard(C_030).name === "癸械神機シャイングリフ" && getCard(C_030).type === "spirit", "C_030")
    assert(getCard(C_073).name === "リアクティブバリア" && getCard(C_073).type === "magic", "C_073")
    assert(getCard(WHITE_BURST).colors.includes("white"), "WHITE_BURSTは白")
    assert(getCard(RED_BURST).colors.includes("red") && !getCard(RED_BURST).colors.includes("white"), "RED_BURSTは非白")
    assert(getCard(RED_ULT1).type === "ultimate" && getCard(RED_ULT2).type === "ultimate", "RED_ULT1/2はアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putBrave(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState) {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. N1: BS38-073 リアクティブバリア（成立・対話・非成立・Q25489） ===")
{
    // 1a. 自動モード：相手の2点バーンを1点に抑え、コストを払ってフラッシュ効果（アタックステップ終了）を発揮
    const s = game("n1_auto")
    s.phase = "attack"
    s.turnPlayer = "p2"
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(C_073)
    s.players.p1.life = 5
    s.players.p1.reserve = 10
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 2 }, "テスト2点バーン")
    assert(s.players.p1.life === lifeBefore - 1, `N1自動: 2点バーンが1点に抑えられる (${lifeBefore} -> ${s.players.p1.life})`)
    assert(s.players.p1.trashCards.includes(C_073), "N1自動: リアクティブバリアが破棄されている")
    assert(s.players.p1.hand.length === 0, "N1自動: 手札から離れている")
    assert(s.players.p1.reserve === 10 - 4 + 1, `N1自動: コスト4を支払いライフ1がリザーブへ (${s.players.p1.reserve})`)
    assert(s.endAttackStepAfterBattle === true, "N1自動: フラッシュ効果でバトル終了後アタックステップ終了が立つ")

    // Q25489: 同ターン中の別効果による2点バーンはそのまま2点減る
    const lifeBefore2 = s.players.p1.life
    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 2 }, "テスト2回目の2点バーン")
    assert(s.players.p1.life === lifeBefore2 - 2, `N1 Q25489: 別の効果は通常通り2点減る (${lifeBefore2} -> ${s.players.p1.life})`)

    // 1b. 対話モード：使う→フラッシュ効果も使う
    const s2 = game("n1_interactive_yes", true)
    s2.phase = "attack"
    s2.turnPlayer = "p2"
    const atk2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand.push(C_073)
    s2.players.p1.life = 5
    s2.players.p1.reserve = 10
    handleAction(s2, "p2", { type: "attack", instanceId: atk2.instanceId })
    resolveAction(s2, "p2", null, { type: "lifeCrush", dest: "reserve", count: 2 }, "テスト2点バーン")
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.pid === "p1", "N1対話: 手札破棄の選択が出る")
    const opt = s2.pendingChoice?.options?.[0] ?? ""
    handleAction(s2, "p1", { type: "resolveChoice", option: opt })
    assert(s2.players.p1.life === 4, `N1対話: ライフが1点だけ減る (${s2.players.p1.life})`)
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.pid === "p1", "N1対話: コスト支払いの選択が出る")
    const opt2 = s2.pendingChoice?.options?.[0] ?? ""
    handleAction(s2, "p1", { type: "resolveChoice", option: opt2 })
    assert(s2.endAttackStepAfterBattle === true, "N1対話: コスト支払い後にフラッシュ効果が発揮")

    // 1c. 対話モード：断る→2点減り手札に残る
    const s3 = game("n1_interactive_no", true)
    s3.players.p1.hand.push(C_073)
    s3.players.p1.life = 5
    resolveAction(s3, "p2", null, { type: "lifeCrush", dest: "reserve", count: 2 }, "テスト2点バーン")
    assert(s3.pendingChoice?.kind === "option", "N1断る: 選択が出る")
    const declineOpt = s3.pendingChoice?.options?.find((o) => o.includes("破棄しない")) ?? ""
    handleAction(s3, "p1", { type: "resolveChoice", option: declineOpt })
    assert(s3.players.p1.life === 3, `N1断る: 2点そのまま減る (${s3.players.p1.life})`)
    assert(s3.players.p1.hand.includes(C_073), "N1断る: 手札に残る")

    // 1d. 非成立：アタックによるライフ減少では誘発しない
    const s4 = game("n1_attack_damage", true)
    s4.phase = "attack"
    s4.turnPlayer = "p2"
    const atk4 = putSpirit(s4, "p2", VANILLA, 1)
    s4.players.p1.hand.push(C_073)
    s4.players.p1.life = 5
    handleAction(s4, "p2", { type: "attack", instanceId: atk4.instanceId })
    closeFlash(s4)
    handleAction(s4, "p1", { type: "takeLife" })
    assert(s4.pendingChoice === null, "N1非成立: アタックのライフダメージでは誘発しない")
    assert(s4.players.p1.hand.includes(C_073), "N1非成立: リアクティブバリアは手札に残る")
}

console.log("=== 2. F11: BS38-XX01 獄風の四魔卿ヴァンディール（untilMatch＋召喚条件無視＋Lv4） ===")
{
    // 2a. 成立：ソウルドライブでアルティメット3枚が出るまでオープン→召喚条件無視で3体召喚、残りは破棄
    const s = game("f11_ok")
    s.phase = "attack"
    s.players.p1.life = 5 // 召喚条件(ライフ3以下等)を満たさない状態でも無視して召喚できる
    const xx = putUltimate(s, "p1", C_XX01, 5)
    xx.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: xx.instanceId }
    // 山札上: バニラ, CP05, バニラ, RED_ULT1, RED_ULT2, バニラ（後ろは残る）
    s.players.p1.deck = [VANILLA, C_CP05, VANILLA, RED_ULT1, RED_ULT2, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "attack", instanceId: xx.instanceId })
    assert((s.players.p1.soulCore as { zone: string }).zone === "removed", "F11: ソウルコアがゲームから除外された")
    assert(s.players.p1.field.ultimates.length === 4, `F11: アルティメットが3体追加召喚された (計${s.players.p1.field.ultimates.length})`)
    assert(s.players.p1.trashCards.length === 2, `F11: 間のバニラ2枚が破棄された (${s.players.p1.trashCards.length})`)
    assert(s.players.p1.deck.length === 2, `F11: 3枚目のアルティメットより下の山札2枚は残る (${s.players.p1.deck.length})`)

    // 2b. BS38-XX01-e2: Lv4で自分のアルティメットがライフを減らしたとき相手ライフ1をボイドへ
    closeFlash(s)
    const oppLifeBefore = s.players.p2.life
    const oppReserveBefore = s.players.p2.reserve
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === oppLifeBefore - 2, `XX01-e2: アタック1点+ボイド送り1点で計2点減る (${oppLifeBefore} -> ${s.players.p2.life})`)
    assert(s.players.p2.reserve === oppReserveBefore + 1, "XX01-e2: 追加1点はリザーブでなくボイドへ")

    // 2c. 非成立1：山札にアルティメットが2枚しか無い場合は全部開けて2体召喚・残り破棄
    const s2 = game("f11_partial")
    s2.phase = "attack"
    const xx2 = putUltimate(s2, "p1", C_XX01, 3)
    xx2.soulCoreOn = true
    s2.players.p1.soulCore = { zone: "instance", instanceId: xx2.instanceId }
    s2.players.p1.deck = [VANILLA, RED_ULT1, VANILLA, RED_ULT2, VANILLA]
    handleAction(s2, "p1", { type: "attack", instanceId: xx2.instanceId })
    assert(s2.players.p1.field.ultimates.length === 3, `F11不足: 2体だけ召喚 (${s2.players.p1.field.ultimates.length})`)
    assert(s2.players.p1.deck.length === 0 && s2.players.p1.trashCards.length === 3, "F11不足: 山札が空になり残り3枚破棄")

    // 2d. 非成立2：ソウルコアが乗っていないとソウルドライブは発揮しない
    const s3 = game("f11_no_sc")
    s3.phase = "attack"
    const xx3 = putUltimate(s3, "p1", C_XX01, 3)
    s3.players.p1.deck = [RED_ULT1, RED_ULT2, C_CP05]
    handleAction(s3, "p1", { type: "attack", instanceId: xx3.instanceId })
    assert(s3.players.p1.field.ultimates.length === 1, "F11非成立: ソウルコア無しでは召喚されない")
    assert(s3.players.p1.deck.length === 3, "F11非成立: 山札は開かれない")
}

console.log("=== 3. F12: BS38-030 癸械神機シャイングリフ（白バースト発動後2体召喚・非白/相手非成立・e2・e3） ===")
{
    // 3a. 成立：自分の白バースト発動後、手札の2枚のBS38-030が両方ノーコスト召喚（Q6129）
    const s = game("f12_white")
    s.turnPlayer = "p2"
    s.phase = "attack"
    placeBurst(s, "p1", WHITE_BURST)
    s.players.p1.hand.push(C_030, C_030)
    const atk = putSpirit(s, "p2", VANILLA, 1)
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    closeFlash(s)
    handleAction(s, "p1", { type: "takeLife" })
    const summoned030 = s.players.p1.field.spirits.filter((sp) => sp.cardId === C_030)
    assert(summoned030.length === 2, `F12成立: 手札の2枚が両方ノーコスト召喚 (${summoned030.length})`)
    assert(s.players.p1.hand.filter((id) => id === C_030).length === 0, "F12成立: 手札から消えている")

    // 3b. 非成立1：自分の赤バースト発動では召喚されない
    const s2 = game("f12_red")
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    placeBurst(s2, "p1", RED_BURST)
    s2.players.p1.hand.push(C_030)
    const atk2 = putSpirit(s2, "p2", VANILLA, 1)
    handleAction(s2, "p2", { type: "attack", instanceId: atk2.instanceId })
    closeFlash(s2)
    handleAction(s2, "p1", { type: "takeLife" })
    assert(s2.players.p1.field.spirits.filter((sp) => sp.cardId === C_030).length === 0, "F12非成立(赤): 非白バーストでは召喚されない")
    assert(s2.players.p1.hand.includes(C_030), "F12非成立(赤): 手札に残る")

    // 3c. 非成立2：相手の白バースト発動では自分のBS38-030は召喚されない
    const s3 = game("f12_opp_white")
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    placeBurst(s3, "p2", WHITE_BURST)
    s3.players.p1.hand.push(C_030)
    const atk3 = putSpirit(s3, "p1", VANILLA, 1)
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    closeFlash(s3)
    handleAction(s3, "p2", { type: "takeLife" })
    assert(s3.players.p1.field.spirits.filter((sp) => sp.cardId === C_030).length === 0, "F12非成立(相手白): 相手バーストでは召喚されない")

    // 3d. BS38-030-e2: Lv2ブロック時BP勝利で相手ライフ1をリザーブへ
    const s4 = game("030_e2")
    s4.turnPlayer = "p2"
    s4.phase = "attack"
    const blk = putSpirit(s4, "p1", C_030, 3) // Lv2 BP8000
    const atk4 = putSpirit(s4, "p2", VANILLA, 1) // BP2000
    const p2LifeBefore = s4.players.p2.life
    handleAction(s4, "p2", { type: "attack", instanceId: atk4.instanceId })
    closeFlash(s4)
    handleAction(s4, "p1", { type: "block", instanceId: blk.instanceId })
    closeFlash(s4)
    assert(s4.players.p2.life === p2LifeBefore - 1, `030-e2: ブロック勝利で相手ライフ-1 (${p2LifeBefore} -> ${s4.players.p2.life})`)

    // 3e. BS38-030-e3: Lv3相手のエンドステップに自分ライフが減っていなければ相手のソウルコア以外のライフ1をリザーブへ
    const s5 = game("030_e3")
    s5.turnPlayer = "p2"
    s5.phase = "attack"
    putSpirit(s5, "p1", C_030, 6) // Lv3
    s5.players.p2.life = 3
    endTurn(s5)
    assert(s5.players.p2.life === 2, `030-e3: ライフ未減少なら相手エンドステップに相手ライフ-1 (${s5.players.p2.life})`)

    // 3f. BS38-030-e3 非成立: 相手ライフがソウルコア1個だけなら減らない
    const s6 = game("030_e3_sc_only")
    s6.turnPlayer = "p2"
    s6.phase = "attack"
    putSpirit(s6, "p1", C_030, 6) // Lv3
    s6.players.p2.life = 1
    s6.players.p2.soulCore = { zone: "life" }
    endTurn(s6)
    assert(s6.players.p2.life === 1, `030-e3非成立: ソウルコアのみのライフは減らせない (${s6.players.p2.life})`)
}

console.log("=== 4. BS38-070 アルティメットサンダーボルト ===")
{
    const s = game("070_ok")
    s.phase = "attack"
    const myUlt = putUltimate(s, "p1", RED_ULT1, 5)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(C_070)
    const oppLifeBefore = s.players.p2.life
    handleAction(s, "p1", { type: "attack", instanceId: myUlt.instanceId })
    // フラッシュタイミングで相手からパス→自分が070使用
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    closeFlash(s)
    handleAction(s, "p2", { type: "block", instanceId: oppSp.instanceId })
    closeFlash(s)
    assert(s.players.p2.life === oppLifeBefore - 1, `070: アルティメットのBP勝利で相手ライフ-1 (${oppLifeBefore} -> ${s.players.p2.life})`)
}

console.log("=== 5. BS38-CP05 獄風の探索者カゲロウ・シーカー ===")
{
    const s = game("cp05_ok")
    s.phase = "main"
    s.players.p1.hand.push(C_CP05)
    s.players.p1.deck = [VANILLA, RED_ULT1, VANILLA, VANILLA]
    s.players.p1.soulCore = { zone: "reserve" }
    handleAction(s, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true })
    assert(s.players.p1.hand.includes(RED_ULT1), "CP05-e1: ソウルコア支払い召喚でオープン3枚からアルティメット1枚を手札へ")
    assert(s.players.p1.trashCards.length === 2, `CP05-e1: 残り2枚が破棄 (${s.players.p1.trashCards.length})`)
    // Lv4の赤/緑シンボル扱い（軽減確認）
    const cp05Inst = s.players.p1.field.ultimates.find((u) => u.cardId === C_CP05)!
    cp05Inst.cores = 3 // Lv4
    refreshLevelAsOverrides(s)
    s.players.p1.hand.push(C_070) // 緑2軽減コスト3
    const c070Idx = s.players.p1.hand.indexOf(C_070)
    const resBefore = s.players.p1.reserve
    // 緑1軽減効くのでコスト3→2
    handleAction(s, "p1", { type: "castMagic", handIndex: c070Idx, timing: "flash" })
    assert(s.players.p1.reserve === resBefore - 2, `CP05-e2/e3: Lv4で緑シンボルとしても扱われ軽減が効く (${resBefore} -> ${s.players.p1.reserve})`)
}

console.log("=== 6. BS38-RV008 ダンデラビット ===")
{
    const s = game("rv008_ok")
    s.phase = "main"
    const ally = putSpirit(s, "p1", C_RV008, 1) // 十冠・星魂
    s.players.p1.hand.push(C_RV008)
    const resBefore = s.players.p1.reserve
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    // コスト3 - 緑1軽減(ally) = 2支払い、召喚時+1リザーブ、ally+1コア、召喚維持に1コア
    assert(ally.cores === 2, `RV008-e1: 十冠の別スピリットにコア+1 (${ally.cores})`)
    assert(s.players.p1.reserve === resBefore - 2 - 1 + 1, `RV008-e1: リザーブ+1 (${s.players.p1.reserve})`)

    // Lv2破壊時：リザーブ1コアをトラッシュに置いて手札に戻る
    const rv008 = s.players.p1.field.spirits.find((sp) => sp.instanceId !== ally.instanceId)!
    rv008.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    const trashCoresBefore = s.players.p1.trashCores
    destroySpirit(s, "p1", rv008.instanceId, "destroy", { sourcePid: "p2" })
    assert(s.players.p1.hand.includes(C_RV008), "RV008-e2: 相手破壊時にリザーブ1トラッシュで手札に戻る")
    assert(s.players.p1.trashCores === trashCoresBefore + 1, "RV008-e2: リザーブ1コアがトラッシュへ")
}

console.log("=== 7. BS38-RV024 千刀鳥カクレイン（右合体・左合体） ===")
{
    // 7a. 右合体アタック時：相手の疲労スピリット1と疲労アルティメット1を手札に戻す
    const s = game("rv024_right")
    s.phase = "attack"
    const host = putSpirit(s, "p1", C_RVX03, 3) // コスト6
    const br = putBrave(s, "p1", C_RV024, 0)
    br.braveCombined = true
    s.players.p1.field.spirits.pop()
    s.players.p1.field.combinedBraves.push(br)
    host.braveRefs = [{ slot: "right", instanceId: br.instanceId }]
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    oppSp.isRested = true
    const oppUlt = putUltimate(s, "p2", RED_ULT1, 3)
    oppUlt.isRested = true
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "RV024-e1: 右合体アタック時に相手疲労スピリット/アルティメットを手札へ")
    assert(s.players.p2.hand.includes(VANILLA) && s.players.p2.hand.includes(RED_ULT1), "RV024-e1: 両方相手手札に戻った")

    // 7b. 左合体アタック時：相手スピリット1とアルティメット1を疲労させ、疲労させた数だけボイドから自分のスピリットにコアを置く
    const s2 = game("rv024_left")
    s2.phase = "attack"
    const host2 = putSpirit(s2, "p1", C_RVX03, 3)
    const br2 = putBrave(s2, "p1", C_RV024, 0)
    br2.braveCombined = true
    s2.players.p1.field.spirits.pop()
    s2.players.p1.field.combinedBraves.push(br2)
    host2.braveRefs = [{ slot: "left", instanceId: br2.instanceId }]
    const oppSp2 = putSpirit(s2, "p2", VANILLA, 1)
    const oppUlt2 = putUltimate(s2, "p2", RED_ULT1, 3)
    handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    assert(oppSp2.isRested && oppUlt2.isRested, "RV024-e2: 左合体アタック時に相手スピリットとアルティメットが疲労")
    assert(host2.cores === 5, `RV024-e2: 疲労させた2体分のコア2個が自分のスピリットに置かれた (${host2.cores})`)
}

console.log("=== 8. BS38-RV037 カシオペアシール（trashImmunity・5エンド回復不可・デッキ横5コア） ===")
{
    const s = game("rv037_ok")
    s.phase = "main"
    const oppUlt = putUltimate(s, "p2", RED_ULT1, 3)
    s.players.p1.hand.push(C_RV037)
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(oppUlt.isRested === true, "RV037-e1: 相手アルティメットが疲労")
    assert(oppUlt.noRefreshUntilOwnEndSteps === 5, `RV037-e1: 5回エンドステップまで回復不可 (${oppUlt.noRefreshUntilOwnEndSteps})`)
    assert(s.players.p1.deckSideToReserveCores === 5, `RV037-e1b: デッキ横に5コア置かれた (${s.players.p1.deckSideToReserveCores})`)
    const resBeforeEnd = s.players.p1.reserve
    endTurn(s) // p1のエンドステップ
    assert(s.players.p1.deckSideToReserveCores === 4, `RV037-e1b: 自分エンドステップに1個減る (${s.players.p1.deckSideToReserveCores})`)
    assert(s.players.p1.reserve === resBeforeEnd + 1, `RV037-e1b: 自分リザーブに1個移動 (${resBeforeEnd} -> ${s.players.p1.reserve})`)
    endTurn(s) // p2のエンドステップ（持ち主のエンドステップで回復不可カウンタが減る）
    assert(oppUlt.noRefreshUntilOwnEndSteps === 4, `RV037-e1: 回復不可カウンタも1減る (${oppUlt.noRefreshUntilOwnEndSteps})`)
    // trashImmunity確認：相手効果でトラッシュから除外しようとしても残る
    assert(s.players.p1.trashCards.includes(C_RV037), "RV037-e0: トラッシュにある")
    resolveAction(s, "p2", null, { type: "moveCards", from: "trash", side: "opponent", count: 1, dest: "excluded" }, "相手トラッシュ除外")
    assert(s.players.p1.trashCards.includes(C_RV037), "RV037-e0: trashImmunityにより相手効果を受けない")
}

console.log("=== 9. BS38-RVX03 巨蟹武神キャンサード（2体ブロック要求・異魔神合体ライフ貫通＋回復） ===")
{
    const s = game("rvx03_ok")
    s.phase = "attack"
    const cancer = putSpirit(s, "p1", C_RVX03, 4) // Lv2
    const br = putBrave(s, "p1", C_RV024, 0)
    br.braveCombined = true
    s.players.p1.field.spirits.pop()
    s.players.p1.field.combinedBraves.push(br)
    cancer.braveRefs = [{ slot: "right", instanceId: br.instanceId }]
    const oppSp = putSpirit(s, "p2", VANILLA, 1) // 1体だけ→ブロック不可
    const oppLifeBefore = s.players.p2.life
    handleAction(s, "p1", { type: "attack", instanceId: cancer.instanceId })
    closeFlash(s)
    // 1体だけなのでブロックできない
    const blockRes = handleAction(s, "p2", { type: "block", instanceId: oppSp.instanceId })
    assert(blockRes !== null, "RVX03-e1: 相手スピリット1体ではブロックできない")
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === oppLifeBefore - 3, `RVX03-e2: 合体2点+ライフ減少時さらに1点で計3点減る (${oppLifeBefore} -> ${s.players.p2.life})`)
    assert(cancer.isRested === false, "RVX03-e2: 異魔神合体中で自身を回復（ターン1回）")
}

console.log("すべてのチェックに合格しました 🎉（part1793）")
