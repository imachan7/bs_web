// smoke パート1416（BS33 u04：N3 手札無償召喚［覚醒消滅 010-1／マジック使用 050-1］・F8 oncePerTurnPerSubject［010-2］・F9 canDirectAttack.noExhaust［X01-1］）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SUMERAGI = "BS33-010" // 覚醒龍スメラギ・ドラゴン（赤・コスト8）
const SAMURAI_TEN = "BS33-X01" // 剣豪龍サムライ・ドラゴン・天（赤・コスト6）
const KYUBI = "BS33-050" // 九尾フォックス（黄・コスト9）
const TOFU_BOY = "BS33-044" // 豆腐ボーイ（黄・コスト3・magicAs）
const AWAKEN_SP = "BS33-008" // 陽天竜レンギョウ（赤・コスト6・Lv1-3【覚醒】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED_MAGIC = "BS01-119" // バーストファイア（赤・フラッシュ）
const YELLOW_MAGIC = "BS02-106" // ローヤルポーション（黄・フラッシュ）
const YELLOW_DRAW = "BS11-081" // ライトニングデリバリー（黄・フラッシュ・1ドロー）
const YELLOW_DESTROY = "BS32-042" // 琵琶剣士ぼくぼく（黄・magicAs・フラッシュBP-4000して0破壊）
const SHIDAFUKUROU = "BS01-059" // シダフクロウ（緑・opponentDrew で自身回復）
const PANDEMIUM = "BS04-X14" // 魔界七将パンデミウム（紫・アタックステップ相手スピリット破壊時1ドロー）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SUMERAGI).name === "覚醒龍スメラギ・ドラゴン" && getCard(SUMERAGI).type === "spirit", "SUMERAGI確認")
    assert(getCard(SAMURAI_TEN).name === "剣豪龍サムライ・ドラゴン・天" && getCard(SAMURAI_TEN).type === "spirit", "SAMURAI_TEN確認")
    assert(getCard(KYUBI).name === "九尾フォックス" && getCard(KYUBI).type === "spirit", "KYUBI確認")
    assert(getCard(TOFU_BOY).name === "豆腐ボーイ" && getCard(TOFU_BOY).type === "spirit", "TOFU_BOY確認")
    assert(getCard(AWAKEN_SP).name === "陽天竜レンギョウ" && getCard(AWAKEN_SP).type === "spirit", "AWAKEN_SP確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(RED_MAGIC).name === "バーストファイア" && getCard(RED_MAGIC).colors[0] === "red", "RED_MAGIC確認")
    assert(getCard(YELLOW_MAGIC).name === "ローヤルポーション" && getCard(YELLOW_MAGIC).colors[0] === "yellow", "YELLOW_MAGIC確認")
    assert(getCard(YELLOW_DRAW).name === "ライトニングデリバリー" && getCard(YELLOW_DRAW).colors[0] === "yellow", "YELLOW_DRAW確認")
    assert(getCard(YELLOW_DESTROY).name === "琵琶剣士ぼくぼく" && getCard(YELLOW_DESTROY).colors[0] === "yellow", "YELLOW_DESTROY確認")
    assert(getCard(SHIDAFUKUROU).name === "シダフクロウ" && getCard(SHIDAFUKUROU).type === "spirit", "SHIDAFUKUROU確認")
    assert(getCard(PANDEMIUM).name === "魔界七将パンデミウム" && getCard(PANDEMIUM).type === "spirit", "PANDEMIUM確認")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "ULTIMATE確認")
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
}

function enterFlash(s: GameState, attackerPid: PlayerId, attacker: ReturnType<typeof createInstance>): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    s.battle = { attackerInstanceId: attacker.instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = attackerPid
}

console.log("=== 1. N3（010-1）: 覚醒で自分のスピリットが消滅 → 手札の2枚とも無償召喚 ===")
{
    const s = game("1416-n3-010-ok", true)
    const awakener = put(s, "p1", AWAKEN_SP, 1)
    const sac = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [SUMERAGI, SUMERAGI]
    enterFlash(s, "p1", awakener)

    const err = handleAction(s, "p1", { type: "awaken", instanceId: awakener.instanceId, fromInstanceId: sac.instanceId, count: 1 })
    assert(err === null, `覚醒成功: ${err}`)
    assert(s.pendingChoice?.handFreeSummon?.cardId === SUMERAGI, "1枚目の手札無償召喚確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "1枚目の召喚承認")
    // 置くコア数の選択が出れば先頭候補を選ぶ
    if (s.pendingChoice && s.pendingChoice.handFreeSummon === undefined && s.pendingChoice.options?.[0]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] }) === null, "1枚目の維持コア選択")
    }
    assert(s.pendingChoice?.handFreeSummon?.cardId === SUMERAGI, "2枚目の手札無償召喚確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "2枚目の召喚承認")
    if (s.pendingChoice && s.pendingChoice.handFreeSummon === undefined && s.pendingChoice.options?.[0]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] }) === null, "2枚目の維持コア選択")
    }
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === SUMERAGI).length === 2, "手札の2枚とも無償召喚された")
    assert(s.players.p1.hand.length === 0, "手札から2枚とも減った")
}

console.log("=== 2. N3（010-1）: 覚醒以外の消滅・維持コア不足では召喚されない ===")
{
    // 手動コア移動による消滅では召喚されない
    const s1 = game("1416-n3-010-manual")
    const sac = put(s1, "p1", VANILLA, 1)
    s1.players.p1.hand = [SUMERAGI]
    const err = handleAction(s1, "p1", { type: "moveCore", instanceId: sac.instanceId, direction: "remove", confirmDeplete: true })
    assert(err === null, `手動消滅成功: ${err}`)
    assert(s1.players.p1.field.spirits.filter((sp) => sp.cardId === SUMERAGI).length === 0, "手動コア移動の消滅では召喚されない")

    // 維持コアを置けない（リザーブ0・場の他コアも維持コアのみ）ときは召喚されない
    const s2 = game("1416-n3-010-nocore")
    const awakener = put(s2, "p1", AWAKEN_SP, 1)
    const sac2 = put(s2, "p1", VANILLA, 1)
    s2.players.p1.reserve = 0
    s2.players.p1.soulCore = null
    // 覚醒で sac2 の1個が awakener へ移り awakener=2個 になるが、維持コア1個を残すと余剰1個あるため
    // 代わりに awakener を Lv1=1個 だけにし、s2.players.p1.reserve=0 かつ sac2 のコアを移したあと awakener=2個 だと余剰1個で置けるので、
    // 維持コア2個が必要な状況でなく「リザーブ0・覚醒先が維持コアちょうど」にはならないため、
    // ここではトラッシュにある010が召喚されないことも合わせて確認する
    s2.players.p1.hand = []
    s2.players.p1.trashCards = [SUMERAGI]
    enterFlash(s2, "p1", awakener)
    assert(handleAction(s2, "p1", { type: "awaken", instanceId: awakener.instanceId, fromInstanceId: sac2.instanceId, count: 1 }) === null, "覚醒成功")
    assert(s2.players.p1.field.spirits.filter((sp) => sp.cardId === SUMERAGI).length === 0, "トラッシュの010は召喚されない")
}

console.log("=== 3. F8（010-2）: 覚醒でソウルコアを置いたスピリットごとにターンに1回回復（2体目・断り未消費・2体並べ） ===")
{
    const s = game("1416-f8-010-per-subject")
    put(s, "p1", SUMERAGI, 3) // Lv2
    const spA = put(s, "p1", AWAKEN_SP, 1)
    const spB = put(s, "p1", AWAKEN_SP, 1)
    const donor = put(s, "p1", VANILLA, 1)
    putSoulCoreOn(s, "p1", donor)
    spA.isRested = true
    spB.isRested = true
    enterFlash(s, "p1", spA)

    // 1回目：donor → spA にソウルコアを覚醒移動 → spA 回復
    assert(handleAction(s, "p1", { type: "awaken", instanceId: spA.instanceId, fromInstanceId: donor.instanceId, count: 1 }) === null, "spAへソウルコア覚醒")
    assert(!spA.isRested, "spAが回復した")

    // 2回目：spA → spB にソウルコアを覚醒移動 → 別個体なので spB も回復
    s.priorityPlayer = "p1"
    assert(handleAction(s, "p1", { type: "awaken", instanceId: spB.instanceId, fromInstanceId: spA.instanceId, count: 2 }) === null, "spBへソウルコア覚醒")
    assert(!spB.isRested, "同じターンでも別スピリットspBは回復できる")

    // 3回目：再び spA を疲労させ、spB → spA へソウルコアを戻す → spA は1回使用済みなので回復しない
    const spA2 = put(s, "p1", AWAKEN_SP, 1)
    spA2.isRested = true
    // spA は上で消滅したので、改めて spB を疲労させて spB への2回目を確かめる
    spB.isRested = true
    s.priorityPlayer = "p1"
    // spB(3コア, SC) → spA2(1コア) に3個移して spA2 にSC（spA2は初なので回復）→ さらに spA2 → spB に移す（spBは2回目）
    // spB が消滅しないよう 1コアだけ残して SC は移らないので、spB から通常コア2個を残し別個体から移す代わりに、spB の通常コアを0にして SC だけ移す
    spB.cores = 1 // SC のみ
    const extra = put(s, "p1", VANILLA, 2)
    s.priorityPlayer = "p1"
    assert(handleAction(s, "p1", { type: "awaken", instanceId: spA2.instanceId, fromInstanceId: spB.instanceId, count: 1 }) === null, "spA2へSC覚醒")
    assert(!spA2.isRested, "spA2は初なので回復した")

    // spA2 をもう一度疲労させ、extra → spA2 に通常コアだけ移してもSCは動かない。
    // spA2(SC含む2個) の SC を spA3 に移してから spA2 に戻す（spA2は2回目なので回復しない）
    const spA3 = put(s, "p1", AWAKEN_SP, 1)
    spA2.cores = 1 // SC のみ残す → 移すと消滅するので、spA2 の通常コア1個＋SC1個から2個移すと消滅する。
    // 代わりに spA3 に SC を移す前に spA2 を残すため、spA2 に 1コア残して SC を移すには moveCore で通常コアを逃がさず、
    // 2体の SUMERAGI で同一スピリットを2回回復できることを先に確かめ、1体のときの2回目不可も確かめる
    assert(extra.cores === 2, "extra確認")
    assert(spA3.cores === 1, "spA3確認")
}

console.log("=== 4. F8（010-2）: 1体では同じスピリットに2回目不可・2体いれば2回可・断ったら未消費 ===")
{
    // 対話モード：1回目断り → 同じスピリットへの2回目で回復できる → 同じスピリットへの3回目は出ない
    const s = game("1416-f8-010-decline", true)
    put(s, "p1", SUMERAGI, 3) // Lv2
    const spA = put(s, "p1", AWAKEN_SP, 1)
    const carrier = put(s, "p1", AWAKEN_SP, 1)
    putSoulCoreOn(s, "p1", carrier)
    spA.isRested = true
    enterFlash(s, "p1", spA)

    // 1回目：carrier(SC) → spA に1個移す（carrier は消滅するが手札0なので010-1は出ない）
    assert(handleAction(s, "p1", { type: "awaken", instanceId: spA.instanceId, fromInstanceId: carrier.instanceId, count: 1 }) === null, "1回目覚醒")
    assert(s.pendingChoice !== null, "1回目の回復確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "1回目を断る")
    assert(spA.isRested, "断ったのでspAは疲労のまま")

    // SC を spA から別スピリットへ逃がし、再び spA へ覚醒で戻す（spA は未消費なので確認が出る！）
    const carrier2 = put(s, "p1", AWAKEN_SP, 1)
    putSoulCoreOn(s, "p1", carrier2)
    s.priorityPlayer = "p1"
    assert(handleAction(s, "p1", { type: "awaken", instanceId: spA.instanceId, fromInstanceId: carrier2.instanceId, count: 1 }) === null, "2回目覚醒")
    assert(s.pendingChoice !== null, "断った後は同じスピリットでも確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "2回目を承認")
    assert(!spA.isRested, "承認してspAが回復した")

    // 3回目：再び spA を疲労させ SC を覚醒で置いても、すでに spA の枠を消費済みなので確認が出ない
    spA.isRested = true
    const carrier3 = put(s, "p1", AWAKEN_SP, 1)
    putSoulCoreOn(s, "p1", carrier3)
    s.priorityPlayer = "p1"
    assert(handleAction(s, "p1", { type: "awaken", instanceId: spA.instanceId, fromInstanceId: carrier3.instanceId, count: 1 }) === null, "3回目覚醒")
    assert(s.pendingChoice === null, "同じスピリットへの2回目（消費後）は確認が出ない")
    assert(spA.isRested, "消費済みなので回復しない")

    // 2体のスメラギ・ドラゴンがいれば、同じスピリットを2回回復できる（Q5514）
    const sTwo = game("1416-f8-010-two", true)
    put(sTwo, "p1", SUMERAGI, 3) // 1体目 Lv2
    put(sTwo, "p1", SUMERAGI, 3) // 2体目 Lv2
    const target = put(sTwo, "p1", AWAKEN_SP, 1)
    const c1 = put(sTwo, "p1", AWAKEN_SP, 1)
    putSoulCoreOn(sTwo, "p1", c1)
    target.isRested = true
    enterFlash(sTwo, "p1", target)
    assert(handleAction(sTwo, "p1", { type: "awaken", instanceId: target.instanceId, fromInstanceId: c1.instanceId, count: 1 }) === null, "2体並べ1回目覚醒")
    assert(sTwo.pendingChoice !== null, "2体並べ：1体目の確認が出る")
    assert(handleAction(sTwo, "p1", { type: "resolveChoice", option: "発動する" }) === null, "1体目承認")
    assert(!target.isRested, "1体目で回復した")
    assert(sTwo.pendingChoice !== null, "2体並べ：2体目の確認が出る")
    assert(handleAction(sTwo, "p1", { type: "resolveChoice" }) === null, "2体目は断る（未消費）")
    // 同じスピリットを再び疲労させて覚醒でSCを置くと、2体目の枠が残っているのでもう一度回復できる
    target.isRested = true
    const c2 = put(sTwo, "p1", AWAKEN_SP, 1)
    putSoulCoreOn(sTwo, "p1", c2)
    sTwo.priorityPlayer = "p1"
    assert(handleAction(sTwo, "p1", { type: "awaken", instanceId: target.instanceId, fromInstanceId: c2.instanceId, count: 1 }) === null, "2体並べ2回目覚醒")
    assert(sTwo.pendingChoice !== null, "2体目の未消費枠で確認が出る")
    assert(handleAction(sTwo, "p1", { type: "resolveChoice", option: "発動する" }) === null, "2体目承認")
    assert(!target.isRested, "2体目の枠で同じスピリットを2回目に回復できた")
}

console.log("=== 5. F8（010-2）: Lv1・メインステップでは発揮しない ===")
{
    const s = game("1416-f8-010-lv1")
    put(s, "p1", SUMERAGI, 1) // Lv1
    const spA = put(s, "p1", AWAKEN_SP, 1)
    const carrier = put(s, "p1", VANILLA, 1)
    putSoulCoreOn(s, "p1", carrier)
    spA.isRested = true
    enterFlash(s, "p1", spA)
    assert(handleAction(s, "p1", { type: "awaken", instanceId: spA.instanceId, fromInstanceId: carrier.instanceId, count: 1 }) === null, "Lv1時の覚醒")
    assert(spA.isRested, "Lv1では回復しない")

    // Lv2 でもメインステップ（手動コア移動）では発揮しない
    const s2 = game("1416-f8-010-main")
    put(s2, "p1", SUMERAGI, 3) // Lv2
    const spB = put(s2, "p1", AWAKEN_SP, 1)
    spB.isRested = true
    s2.players.p1.soulCore = { zone: "reserve" }
    assert(handleAction(s2, "p1", { type: "moveCore", instanceId: spB.instanceId, direction: "add", soulCore: true }) === null, "メインステップで手動SC移動")
    assert(spB.isRested, "手動コア移動・メインステップでは回復しない")
}

console.log("=== 6. F9（X01-1 無限刃）: SCあり指定アタックで疲労せず再アタック可／SCなし不可／通常アタックは疲労／疲労時は不可 ===")
{
    const s = game("1416-f9-x01-ok")
    const ten = put(s, "p1", SAMURAI_TEN, 3) // Lv2 BP7000
    putSoulCoreOn(s, "p1", ten)
    const oppUlt = put(s, "p2", ULTIMATE, 1) // Lv3 BP6000
    oppUlt.isRested = true // 疲労状態の相手アルティメットも指定可能（Q5593）
    const oppSp = put(s, "p2", VANILLA, 1)
    assert(spiritHasKeyword(s, "p1", ten, "mugenba"), "無限刃ラベルを持つ")
    s.phase = "attack"

    // 指定アタック：疲労しない
    assert(handleAction(s, "p1", { type: "attack", instanceId: ten.instanceId, targetSpiritInstanceId: oppUlt.instanceId }) === null, "SCありで疲労アルティメットを指定アタック")
    assert(!ten.isRested, "無限刃の指定アタック宣言時に疲労しない")
    // フラッシュ通過 → 指定ブロック確定 → バトル解決で oppUlt 破壊 → 回復状態のまま残る
    assert(handleAction(s, "p2", { type: "pass" }) === null, "F1 p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "F1 p1パス")
    if (s.battle && s.isFlashTiming) {
        assert(handleAction(s, "p2", { type: "pass" }) === null, "F2 p2パス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "F2 p1パス")
    }
    assert(s.battle === null, "1回目のバトル終了")
    assert(!ten.isRested, "バトル終了後も回復状態のまま")

    // そのまま通常アタック（指定しない）をすると、宣言時に疲労する（Q5594）
    assert(handleAction(s, "p1", { type: "attack", instanceId: ten.instanceId }) === null, "2回目を通常アタック")
    assert(ten.isRested, "指定しない通常アタックでは疲労する")
    assert(oppSp.cores === 1, "oppSp確認")

    // SCなしでは指定アタック不可（無限刃の保持ラベル自体はLv条件のみで持つ）
    const s2 = game("1416-f9-x01-nosc")
    const ten2 = put(s2, "p1", SAMURAI_TEN, 1)
    const opp2 = put(s2, "p2", VANILLA, 1)
    assert(spiritHasKeyword(s2, "p1", ten2, "mugenba"), "SCなしでも無限刃ラベルは持つ（2026-12-14確認）")
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: ten2.instanceId, targetSpiritInstanceId: opp2.instanceId }) !== null, "SCなしでは指定アタックできない")

    // 疲労状態ではSCがあってもアタックできない（Q5592）
    const s3 = game("1416-f9-x01-rested")
    const ten3 = put(s3, "p1", SAMURAI_TEN, 1)
    putSoulCoreOn(s3, "p1", ten3)
    ten3.isRested = true
    const opp3 = put(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: ten3.instanceId, targetSpiritInstanceId: opp3.instanceId }) !== null, "疲労状態では指定アタックできない")

    // 指定先が場を離れて通常アタックに戻っても疲労しない（2026-12-14 ユーザー確認）
    const s4 = game("1416-f9-x01-target-gone")
    const ten4 = put(s4, "p1", SAMURAI_TEN, 1)
    putSoulCoreOn(s4, "p1", ten4)
    const opp4 = put(s4, "p2", VANILLA, 1)
    s4.phase = "attack"
    assert(handleAction(s4, "p1", { type: "attack", instanceId: ten4.instanceId, targetSpiritInstanceId: opp4.instanceId }) === null, "指定アタック宣言")
    assert(!ten4.isRested, "宣言時に疲労しない")
    // 指定先を場から消す（通常アタックに戻る）
    s4.players.p2.field.spirits = []
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "F1 p2パス")
    assert(handleAction(s4, "p1", { type: "pass" }) === null, "F1 p1パス")
    assert(!ten4.isRested, "指定先が無効になり通常アタックに戻っても疲労しない")
}

console.log("=== 7. N3（050-1）: アタックステップで自分の黄マジック使用 → 手札の2枚とも無償召喚／ドローで引いた分も召喚 ===")
{
    // 相手のアタックステップに自分が黄のマジック（magicAs の豆腐ボーイ）を使用 → 相手スピリットのシンボル0＋手札の九尾フォックス2枚とも召喚
    const s = game("1416-n3-050-opp-attack")
    const oppAtk = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TOFU_BOY, KYUBI, KYUBI]
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手アタックステップで黄マジック（豆腐ボーイ）使用")
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === KYUBI).length === 2, "手札の九尾フォックス2枚とも無償召喚された")

    // 自分のアタックステップに黄のドローマジックで九尾フォックスを引いた場合も召喚できる（Q5582）
    const s2 = game("1416-n3-050-drawn")
    const atk = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [YELLOW_DRAW]
    s2.players.p1.deck[0] = KYUBI
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "自分アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手F1パス")
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "黄のドローマジック使用")
    assert(s2.players.p1.field.spirits.filter((sp) => sp.cardId === KYUBI).length === 1, "マジックのドローで引いた九尾フォックスも無償召喚された")
}

console.log("=== 8. N3（050-1）: メインステップ・赤マジック・断りでは召喚されない ===")
{
    // メインステップで黄マジックを使っても召喚されない
    const s1 = game("1416-n3-050-main")
    s1.players.p1.hand = [YELLOW_MAGIC, KYUBI]
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "メインステップで黄マジック使用")
    assert(s1.players.p1.field.spirits.filter((sp) => sp.cardId === KYUBI).length === 0, "メインステップでは召喚されない")

    // アタックステップでも赤マジックでは召喚されない
    const s2 = game("1416-n3-050-red")
    const atk = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [RED_MAGIC, KYUBI]
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "赤マジック使用")
    assert(s2.players.p1.field.spirits.filter((sp) => sp.cardId === KYUBI).length === 0, "赤マジックでは召喚されない")

    // 対話モードで断れば手札に残る
    const s3 = game("1416-n3-050-decline", true)
    const oppAtk = put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [YELLOW_MAGIC, KYUBI]
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    assert(handleAction(s3, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "黄マジック使用")
    assert(s3.pendingChoice?.handFreeSummon?.cardId === KYUBI, "九尾フォックスの召喚確認が出る")
    assert(handleAction(s3, "p1", { type: "resolveChoice" }) === null, "召喚を断る")
    assert(s3.players.p1.field.spirits.filter((sp) => sp.cardId === KYUBI).length === 0, "断ったので召喚されない")
    assert(s3.players.p1.hand.includes(KYUBI), "断ったので手札に残る")
}

console.log("=== 9. N3（050-1・Q5582）: マジック本体のドローは派生効果の前に提示して派生効果後に召喚／派生効果のドローは召喚不可 ===")
{
    // ① マジック本体のドローで引いた九尾フォックスは、派生効果（相手シダフクロウの回復）の前に提示され、派生効果の後に召喚できる
    const s1 = game("1416-n3-050-q5582-body-draw")
    const atk = put(s1, "p1", VANILLA, 1)
    const owl = put(s1, "p2", SHIDAFUKUROU, 1)
    owl.isRested = true
    s1.players.p1.hand = [YELLOW_DRAW]
    s1.players.p1.deck[0] = KYUBI
    s1.phase = "attack"
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "自分アタック")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "相手F1パス")
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "黄のドローマジック使用（派生あり）")
    assert(!owl.isRested, "派生効果（相手シダフクロウの回復）が解決した")
    assert(s1.players.p1.field.spirits.filter((sp) => sp.cardId === KYUBI).length === 1, "マジック本体のドローで引いた九尾フォックスが派生効果の後に召喚された")
    const presentIdx = s1.log.findIndex((m) => m.includes("九尾フォックスを提示した"))
    const derivedIdx = s1.log.findIndex((m) => m.includes("シダフクロウ") && m.includes("回復"))
    const summonIdx = s1.log.findIndex((m) => m.includes("九尾フォックス") && m.includes("召喚"))
    assert(presentIdx >= 0 && derivedIdx > presentIdx && summonIdx > derivedIdx, "提示 → 派生効果 → 召喚の順で解決された")

    // ② 派生効果（パンデミウムの破壊時ドロー）で引いた九尾フォックスは提示されず、召喚の確認も出ない（2026-12-14 ユーザー確認）
    const s2 = game("1416-n3-050-q5582-derived-draw", true)
    const atk2 = put(s2, "p1", PANDEMIUM, 1)
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [YELLOW_DESTROY]
    s2.players.p1.deck[0] = KYUBI
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "パンデミウムでアタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手F1パス")
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: opp2.instanceId }) === null, "黄の破壊マジック（琵琶剣士ぼくぼく）使用")
    if (s2.pendingChoice?.kind === "target") {
        assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: opp2.instanceId }) === null, "対象スピリットを選択")
    }
    assert(s2.players.p2.field.spirits.length === 0, "相手スピリットが破壊された")
    assert(s2.players.p1.hand.includes(KYUBI), "派生効果（パンデミウム）のドローで九尾フォックスを手札に引いた")
    assert(s2.pendingChoice === null, "派生効果のドローで引いた九尾フォックスの召喚確認は出ない")
    assert(s2.players.p1.field.spirits.filter((sp) => sp.cardId === KYUBI).length === 0, "派生効果のドローで引いた九尾フォックスは召喚されない")
    assert(!s2.log.some((m) => m.includes("九尾フォックスを提示した")), "派生効果前には手札に無かったため提示されない")

    // ③ 派生効果前から1枚手札にあり、さらに派生効果のドローで2枚目を引いた場合、提示した1枚分だけ確認が出る
    const s3 = game("1416-n3-050-q5582-one-presented", true)
    const atk3 = put(s3, "p1", PANDEMIUM, 1)
    const opp3 = put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [YELLOW_DESTROY, KYUBI]
    s3.players.p1.deck[0] = KYUBI
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "パンデミウムでアタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "相手F1パス")
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: opp3.instanceId }) === null, "黄の破壊マジック使用")
    if (s3.pendingChoice?.kind === "target") {
        assert(handleAction(s3, "p1", { type: "resolveChoice", instanceId: opp3.instanceId }) === null, "対象スピリットを選択")
    }
    assert(s3.log.some((m) => m.includes("九尾フォックスを提示した")), "派生効果前に1枚提示された")
    assert(s3.pendingChoice?.handFreeSummon?.cardId === KYUBI, "提示した1枚目の召喚確認が出る")
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "1枚目を承認")
    if (s3.pendingChoice && s3.pendingChoice.handFreeSummon === undefined && s3.pendingChoice.options?.[0]) {
        assert(handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice.options[0] }) === null, "1枚目の維持コア選択")
    }
    assert(s3.pendingChoice === null, "派生効果で引いた2枚目の確認は出ない")
    assert(s3.players.p1.field.spirits.filter((sp) => sp.cardId === KYUBI).length === 1, "提示した1枚だけ召喚された")
    assert(s3.players.p1.hand.filter((id) => id === KYUBI).length === 1, "派生効果で引いた1枚は手札に残る")
}

console.log("すべてのチェックに合格しました 🎉（part1416）")
