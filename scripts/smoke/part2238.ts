// smoke パート2238（CB10-028・032・060・X03 と小さい部品4つ：cantRefresh nextOpponentEndStep / trashReturnOnOwnSpiritDestroyed.familyAll / if.oncePerTurn(self=null,onceScope:name) / shared payResolve discard deck固定枚数）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveCost,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activatableAbilities } from "../../shared/rules/activation"

const C028 = "CB10-028" // アリエス・ゾディアーツ（紫・コスト5）
const C032 = "CB10-032" // 仮面ライダースペクター ノブナガ魂（紫・コスト6・仮面/魔影）
const C060 = "CB10-060" // 仮面ライダー鎧武 イチゴアームズ（黄・コスト3・仮面/主君）
const CX03 = "CB10-X03" // 仮面ライダーナイトサバイブ（紫・コスト8・仮面/戦騎）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const COST7 = "BS01-023" // 原始鳥フェニキオス（赤・コスト7）
const MAEI_ONLY = "BS02-018" // 悪魔スプラー（紫・コスト4・魔影のみ）
const REFRESH_MAGIC = "BS01-142" // ディフェンシブオーラ（白・コスト3・フラッシュ：自分の疲労スピリット全回復）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C028).name === "アリエス・ゾディアーツ" && getCard(C028).cost === 5, "C028確認")
    assert(getCard(C032).name === "仮面ライダースペクター ノブナガ魂" && getCard(C032).family.includes("仮面") && getCard(C032).family.includes("魔影"), "C032確認")
    assert(getCard(C060).name === "仮面ライダー鎧武 イチゴアームズ" && getCard(C060).family.includes("仮面") && !getCard(C060).family.includes("魔影"), "C060確認")
    assert(getCard(CX03).name === "仮面ライダーナイトサバイブ" && getCard(CX03).cost === 8, "CX03確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(COST7).name === "原始鳥フェニキオス" && getCard(COST7).cost === 7, "COST7確認")
    assert(getCard(MAEI_ONLY).name === "悪魔スプラー" && getCard(MAEI_ONLY).family.includes("魔影") && !getCard(MAEI_ONLY).family.includes("仮面"), "MAEI_ONLY確認")
    assert(getCard(REFRESH_MAGIC).type === "magic" && getCard(REFRESH_MAGIC).flash, "REFRESH_MAGIC確認")
    assert(getCard(ULT).type === "ultimate", "ULT確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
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

function ok(err: string | null, msg: string): void {
    assert(err === null, `${msg} (err=${String(err)})`)
}

console.log("=== 1. CB10-028-e1: 召喚時疲労＋次の相手のエンドステップまで回復不可（Q13872） ===")
{
    const s = game("c028_e1")
    const oppReady = put(s, "p2", VANILLA, 1)
    const oppAlreadyRested = put(s, "p2", VANILLA, 1)
    oppAlreadyRested.isRested = true
    s.players.p1.hand = [C028]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }), "CB10-028召喚")
    assert(oppReady.isRested, "CB10-028-e1: 回復状態の相手スピリットを疲労させた")

    // p1ターン終了 → p2のリフレッシュステップ
    endTurn(s)
    assert(s.turnPlayer === "p2", "p2のターンに入った")
    assert(oppReady.isRested, "CB10-028-e1: この効果で疲労したスピリットは相手のリフレッシュステップで回復しない")
    assert(!oppAlreadyRested.isRested, "CB10-028-e1: 元々疲労していたスピリットは対象外で回復する")

    // p2のターン中に効果（BS01-142）で回復させようとしても回復しない
    s.players.p2.hand = [REFRESH_MAGIC]
    ok(handleAction(s, "p2", { type: "nextPhase" }), "p2アタックステップへ")
    ok(handleAction(s, "p2", { type: "attack", instanceId: oppAlreadyRested.instanceId }), "p2アタック")
    ok(handleAction(s, "p1", { type: "pass" }), "p1フラッシュパス")
    ok(handleAction(s, "p2", { type: "castMagic", handIndex: 0, paySources: [] }), "p2ディフェンシブオーラ使用")
    assert(oppReady.isRested, "CB10-028-e1: 次の相手のエンドステップまでは効果でも回復しない")

    // バトル終了 → p2ターン終了（次の『相手のエンドステップ』通過）
    while (s.isFlashTiming) ok(handleAction(s, s.priorityPlayer, { type: "pass" }), "フラッシュパス")
    ok(handleAction(s, "p1", { type: "takeLife" }), "p1ライフ受け")
    endTurn(s)
    assert(s.turnPlayer === "p1", "p1のターンに戻った")
    endTurn(s)
    assert(s.turnPlayer === "p2", "p2の次のターンに入った")
    assert(!oppReady.isRested, "CB10-028-e1(Q13872): 次の『相手のエンドステップ』の後、次のリフレッシュステップで回復する")
}

console.log("=== 1b. CB10-028-e1: 対話モードで対象選択＋既に疲労していたスピリットのみ ===")
{
    const s = game("c028_e1_int", true)
    const oppA = put(s, "p2", VANILLA, 1)
    const oppB = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C028]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }), "対話でCB10-028召喚")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "CB10-028-e1: 対話で疲労対象を選ぶ")
    ok(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId }), "oppBを選択")
    assert(oppB.isRested && !oppA.isRested, "選んだoppBだけ疲労")
    endTurn(s)
    assert(oppB.isRested, "対話で選んだoppBも次の相手リフレッシュステップで回復しない")

    // 元々疲労していた相手スピリットしかいない場合は cantRefresh が付かない
    const s2 = game("c028_e1_already")
    const onlyRested = put(s2, "p2", VANILLA, 1)
    onlyRested.isRested = true
    s2.players.p1.hand = [C028]
    ok(handleAction(s2, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }), "CB10-028召喚(相手は既疲労のみ)")
    endTurn(s2)
    assert(!onlyRested.isRested, "CB10-028-e1: 既に疲労していたスピリットはこの効果で疲労していないので回復する")
}

console.log("=== 2. CB10-028-e2: Lv2アタック時 疲労コスト6以下破壊で1ドロー ===")
{
    const s = game("c028_e2")
    const c028 = put(s, "p1", C028, 3) // Lv2
    const oppCost6 = put(s, "p2", C032, 1) // コスト6
    oppCost6.isRested = true
    const handBefore = s.players.p1.hand.length
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(s, "p1", { type: "attack", instanceId: c028.instanceId }), "CB10-028 Lv2アタック")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppCost6.instanceId), "CB10-028-e2: 疲労状態のコスト6を破壊")
    assert(s.players.p1.hand.length === handBefore + 1, "CB10-028-e2: 1枚ドローした")

    // 不成立：疲労状態のコスト7しかいない
    const s2 = game("c028_e2_cost7")
    const c028b = put(s2, "p1", C028, 3) // Lv2
    const oppCost7 = put(s2, "p2", COST7, 1)
    oppCost7.isRested = true
    const handBefore2 = s2.players.p1.hand.length
    ok(handleAction(s2, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(s2, "p1", { type: "attack", instanceId: c028b.instanceId }), "CB10-028 Lv2アタック(相手コスト7のみ)")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === oppCost7.instanceId), "CB10-028-e2: コスト7は破壊できない")
    assert(s2.players.p1.hand.length === handBefore2, "CB10-028-e2: 破壊できなければドローしない")

    // 不成立：回復状態のコスト1しかいない
    const s3 = game("c028_e2_ready")
    const c028c = put(s3, "p1", C028, 3) // Lv2
    const oppReady = put(s3, "p2", VANILLA, 1)
    const handBefore3 = s3.players.p1.hand.length
    ok(handleAction(s3, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(s3, "p1", { type: "attack", instanceId: c028c.instanceId }), "CB10-028 Lv2アタック(相手回復のみ)")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === oppReady.instanceId), "CB10-028-e2: 回復状態は破壊できない")
    assert(s3.players.p1.hand.length === handBefore3, "CB10-028-e2: ドローしない")
}

console.log("=== 3. CB10-032-e1: 系統「仮面」と「魔影」両方を持つ自分のスピリットが相手によって破壊されたとき ===")
{
    // 成立：両方持つ（CB10-032）が相手の効果で破壊、トラッシュに2枚あってもターンに1枚だけ（Q13885）
    const s = game("c032_e1_effect", true)
    const both = put(s, "p1", C032, 1)
    s.players.p1.trashCards = [C032, C032]
    destroySpirit(s, "p1", both.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "CB10-032-e1: 対話で戻す確認が出る")
    ok(handleAction(s, "p1", { type: "resolveChoice", option: "戻す" }), "戻すを選択")
    assert(s.pendingChoice === null, "CB10-032-e1(Q13885): ターン1回なので2枚目の確認は出ない")
    assert(s.players.p1.hand.filter((id) => id === C032).length === 1, "CB10-032-e1: 1枚だけ手札に戻った")
    assert(s.players.p1.trashCards.filter((id) => id === C032).length === 2, "CB10-032-e1: 残り1枚と破壊された1枚がトラッシュにある")

    // 成立：バトルで破壊されたときも戻せる
    const sBattle = game("c032_e1_battle")
    const att = put(sBattle, "p1", C032, 1) // BP5000
    const blk = put(sBattle, "p2", CX03, 1) // BP8000
    sBattle.players.p1.trashCards = [C032]
    ok(handleAction(sBattle, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(sBattle, "p1", { type: "attack", instanceId: att.instanceId }), "CB10-032アタック")
    while (sBattle.isFlashTiming) ok(handleAction(sBattle, sBattle.priorityPlayer, { type: "pass" }), "フラッシュパス(前)")
    ok(handleAction(sBattle, "p2", { type: "block", instanceId: blk.instanceId }), "p2ブロック")
    while (sBattle.isFlashTiming) ok(handleAction(sBattle, sBattle.priorityPlayer, { type: "pass" }), "フラッシュパス(後)")
    assert(sBattle.players.p1.hand.includes(C032), "CB10-032-e1: バトル破壊でも手札に戻せる")

    // 不成立：系統「仮面」だけ（CB10-060）
    const sKamen = game("c032_e1_kamen_only")
    const kamenOnly = put(sKamen, "p1", C060, 1)
    sKamen.players.p1.trashCards = [C032]
    destroySpirit(sKamen, "p1", kamenOnly.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(!sKamen.players.p1.hand.includes(C032), "CB10-032-e1: 「仮面」のみでは戻らない")

    // 不成立：系統「魔影」だけ（BS02-018）
    const sMaei = game("c032_e1_maei_only")
    const maeiOnly = put(sMaei, "p1", MAEI_ONLY, 1)
    sMaei.players.p1.trashCards = [C032]
    destroySpirit(sMaei, "p1", maeiOnly.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(!sMaei.players.p1.hand.includes(C032), "CB10-032-e1: 「魔影」のみでは戻らない")

    // 不成立：自分の効果による破壊
    const sOwn = game("c032_e1_own")
    const bothOwn = put(sOwn, "p1", C032, 1)
    sOwn.players.p1.trashCards = [C032]
    destroySpirit(sOwn, "p1", bothOwn.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceColors: ["purple"] })
    assert(!sOwn.players.p1.hand.includes(C032), "CB10-032-e1: 自分の効果による破壊では戻らない")
}

console.log("=== 4. CB10-032-e2: 【チェンジ】相手スピリット1体のコア2個をリザーブ＋系統「仮面」コスト6以下と入れ替え ===")
{
    const s = game("c032_e2")
    const host = put(s, "p1", C060, 2) // 仮面・コスト3
    host.isRested = true
    const oppSp = put(s, "p2", VANILLA, 3)
    s.players.p1.hand = [C032]
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    const dummy = put(s, "p1", VANILLA, 1)
    ok(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }), "アタック")
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-032-e2", paySources: [] }), "CB10-032チェンジ使用")
    assert(oppSp.cores === 1, `CB10-032-e2: 相手スピリットのコアが2個減った (got ${oppSp.cores})`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C032 && !x.isRested), "CB10-032-e2: 回復状態で入れ替わった")
    assert(s.players.p1.hand.includes(C060), "CB10-032-e2: 元のスピリットが手札に戻った")

    // 不成立（入れ替え先なし）：コスト8の「仮面」しかいない → コア除去は行い、チェンジ元はトラッシュ
    const s2 = game("c032_e2_noswap")
    put(s2, "p1", CX03, 1) // 仮面・コスト8（入れ替え対象外）
    const oppSp2 = put(s2, "p2", VANILLA, 3)
    s2.players.p1.hand = [C032]
    ok(handleAction(s2, "p1", { type: "nextPhase" }), "アタックステップへ")
    const dummy2 = put(s2, "p1", VANILLA, 1)
    ok(handleAction(s2, "p1", { type: "attack", instanceId: dummy2.instanceId }), "アタック")
    ok(handleAction(s2, "p2", { type: "pass" }), "p2パス")
    ok(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-032-e2", paySources: [] }), "CB10-032チェンジ使用(入れ替え先なし)")
    assert(oppSp2.cores === 1, "CB10-032-e2: コア除去は行われた")
    assert(s2.players.p1.trashCards.includes(C032), "CB10-032-e2: 入れ替え対象が無いのでトラッシュへ")
}

console.log("=== 5. CB10-060-e1: 【チェンジ】〔ターンに1回：同名〕トラッシュの通常コア1個をライフへ＋入れ替え ===")
{
    const s = game("c060_e1")
    const host = put(s, "p1", C032, 2) // 仮面・コスト6
    host.isRested = true
    s.players.p1.life = 3
    s.players.p1.trashCores = 3 // 通常コア2 + ソウルコア1
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.hand = [C060, C060]
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    const att = put(s, "p1", VANILLA, 1)
    ok(handleAction(s, "p1", { type: "attack", instanceId: att.instanceId }), "アタック")
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")

    // 1回目：ライフ+1、ソウルコアはトラッシュに残る、入れ替え成立
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-060-e1", paySources: [] }), "CB10-060 1回目チェンジ")
    assert(s.players.p1.life === 4, `CB10-060-e1: 1回目でライフが+1された (got ${s.players.p1.life})`)
    assert(s.players.p1.soulCore.zone === "trash", "CB10-060-e1: ソウルコアはトラッシュに残る")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C060 && !x.isRested), "CB10-060-e1: 1回目入れ替え成立")

    // 2回目（同ターン）：ライフは増えないが、入れ替えは行う
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    const idx2 = s.players.p1.hand.indexOf(C060)
    assert(idx2 >= 0, "2枚目のCB10-060が手札にある")
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: idx2, effectId: "CB10-060-e1", paySources: [] }), "CB10-060 2回目チェンジ")
    assert(s.players.p1.life === 4, `CB10-060-e1: 同ターン2回目はライフが増えない (got ${s.players.p1.life})`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C060), "CB10-060-e1: 同ターン2回目でも入れ替えは行う")

    // 次のターン：再びライフが増える
    while (s.isFlashTiming) ok(handleAction(s, s.priorityPlayer, { type: "pass" }), "フラッシュパス")
    ok(handleAction(s, "p2", { type: "takeLife" }), "p2ライフ受け")
    endTurn(s) // p2ターン
    endTurn(s) // p1の次のターン
    s.players.p1.reserve = 12
    s.players.p1.trashCores = 2 // 通常コア1 + ソウルコア1
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.hand = [C060]
    ok(handleAction(s, "p1", { type: "nextPhase" }), "次ターンアタックステップへ")
    const att2 = s.players.p1.field.spirits.find((x) => x.cardId === VANILLA)!
    ok(handleAction(s, "p1", { type: "attack", instanceId: att2.instanceId }), "アタック")
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-060-e1", paySources: [] }), "次ターンCB10-060チェンジ")
    assert(s.players.p1.life === 5, `CB10-060-e1: 次のターンは再びライフが増える (got ${s.players.p1.life})`)

    // トラッシュが[ソウルコア]だけのとき（コスト無償使用でトラッシュに通常コアが落ちない状況）：ライフは増えない
    const sSoul = game("c060_e1_soul_only")
    sSoul.players.p1.life = 3
    sSoul.players.p1.trashCores = 1
    sSoul.players.p1.soulCore = { zone: "trash" }
    const e1 = getCard(C060).effects.find((e) => e.id === "CB10-060-e1")
    assert(e1 !== undefined && e1.kind === "handActivated" && e1.action.type === "change", "CB10-060-e1取得")
    if (e1 && e1.kind === "handActivated" && e1.action.type === "change") {
        resolveAction(sSoul, "p1", null, e1.action.then, undefined, ["yellow"], "spirit", undefined, undefined, C060)
    }
    assert(sSoul.players.p1.life === 3, `CB10-060-e1: トラッシュがソウルコアだけならライフは増えない (got ${sSoul.players.p1.life})`)
    assert(sSoul.players.p1.soulCore.zone === "trash", "CB10-060-e1: ソウルコアはトラッシュに残る")
}

console.log("=== 6. CB10-060-e2: Lv2アタック時 デッキの下から1枚ドロー ===")
{
    const s = game("c060_e2")
    const c060 = put(s, "p1", C060, 3) // Lv2
    s.players.p1.deck = [VANILLA, VANILLA, COST7] // 一番下が COST7
    s.players.p1.hand = []
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(s, "p1", { type: "attack", instanceId: c060.instanceId }), "CB10-060 Lv2アタック")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === COST7, "CB10-060-e2: デッキの下から1枚ドローした")

    // 不成立：Lv1ではドローしない
    const sLv1 = game("c060_e2_lv1")
    const c060Lv1 = put(sLv1, "p1", C060, 1) // Lv1
    sLv1.players.p1.hand = []
    ok(handleAction(sLv1, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(sLv1, "p1", { type: "attack", instanceId: c060Lv1.instanceId }), "CB10-060 Lv1アタック")
    assert(sLv1.players.p1.hand.length === 0, "CB10-060-e2: Lv1ではドローしない")
}

console.log("=== 7. CB10-X03-e1/e2/e3: 《煌臨：コスト5以上》・無色化（Q13948）・スピリット/アルティメットからコア2個をトラッシュ ===")
{
    // e1 + e2：コスト5以上に煌臨、相手スピリットとアルティメットからコア2個をトラッシュ、無色化で紫軽減不可
    const s = game("cx03_kourin")
    const base = put(s, "p1", C028, 3) // コスト5
    const oppSp = put(s, "p2", VANILLA, 2)
    const oppUlt = put(s, "p2", ULT, 2)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [CX03, C032]
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(s, "p1", { type: "attack", instanceId: base.instanceId }), "コスト5スピリットでアタック")
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    // 煌臨前の紫軽減確認（C028の紫シンボル1つで C032 はコスト6→5）
    assert(effectiveCost(s, "p1", getCard(C032)) === 5, "煌臨前は紫シンボル1つで軽減される")
    const soulZone = (): string | undefined => s.players.p1.soulCore?.zone
    ok(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }), "CB10-X03煌臨")
    assert(soulZone() === "trash", "CB10-X03-e1: ソウルコアがトラッシュに置かれた")
    assert(oppSp.cores + oppUlt.cores === 2 && s.players.p2.trashCores === 2, "CB10-X03-e2: 相手のスピリット/アルティメットからコア2個が相手のトラッシュへ")
    assert(effectiveCost(s, "p1", getCard(C032)) === 6, `CB10-X03-e2(Q13948): 無色化中は紫のシンボルとして軽減に使えない (got ${effectiveCost(s, "p1", getCard(C032))})`)

    // 不成立：コスト4以下には煌臨できない
    const sBad = game("cx03_kourin_bad")
    const low = put(sBad, "p1", VANILLA, 2) // コスト1
    sBad.players.p1.soulCore = { zone: "reserve" }
    sBad.players.p1.hand = [CX03]
    ok(handleAction(sBad, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(sBad, "p1", { type: "attack", instanceId: low.instanceId }), "コスト1でアタック")
    ok(handleAction(sBad, "p2", { type: "pass" }), "p2パス")
    const err = handleAction(sBad, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low.instanceId })
    assert(err !== null, "CB10-X03-e1: コスト4以下には煌臨できない")

    // e3：アタック時にも無色化＋相手アルティメットからコア2個トラッシュ
    const sAtk = game("cx03_attack")
    const x03 = put(sAtk, "p1", CX03, 1) // Lv1
    const oppUltOnly = put(sAtk, "p2", ULT, 3)
    ok(handleAction(sAtk, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(sAtk, "p1", { type: "attack", instanceId: x03.instanceId }), "CB10-X03アタック")
    assert(oppUltOnly.cores === 1 && sAtk.players.p2.trashCores === 2, "CB10-X03-e3: アタック時に相手アルティメットのコア2個をトラッシュへ")
    assert(effectiveCost(sAtk, "p1", getCard(C032)) === 6, "CB10-X03-e3(Q13948): アタック時もバトル中は紫軽減に使えない")
}

console.log("=== 8. CB10-X03-e4: Lv2フラッシュ ターン1回デッキ上3枚破棄で回復（ボタン表示と拒否も確認） ===")
{
    const hasBtn = (s: GameState, inst: ReturnType<typeof createInstance>): boolean =>
        activatableAbilities(viewFor(s, { kind: "player", pid: "p1" }), "p1", inst).some((a) => a.effectId === "CB10-X03-e4")

    // 成立：デッキ3枚ちょうど・疲労状態・Lv2
    const s = game("cx03_e4_ok")
    const x03 = put(s, "p1", CX03, 3) // Lv2
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA] // 3枚ちょうど
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(s, "p1", { type: "attack", instanceId: x03.instanceId }), "CB10-X03アタック")
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    assert(hasBtn(s, x03), "CB10-X03-e4: デッキ3枚ちょうど・疲労状態でボタンが出る")
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: x03.instanceId, effectId: "CB10-X03-e4" }), "CB10-X03-e4起動")
    assert(s.players.p1.deck.length === 0 && s.players.p1.trashCards.length === 3, "CB10-X03-e4: デッキから3枚破棄した")
    assert(!x03.isRested, "CB10-X03-e4: 回復した")

    // 不成立：同じターンに2回目は使えない（再度疲労＋デッキ補充しても不可）
    x03.isRested = true
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    assert(!hasBtn(s, x03), "CB10-X03-e4: 同ターン2回目はボタンが出ない")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: x03.instanceId, effectId: "CB10-X03-e4" }) !== null, "CB10-X03-e4: 同ターン2回目は送っても断られる")

    // 不成立：デッキ2枚ではボタンも出ず、送っても断られる
    const s2 = game("cx03_e4_deck2")
    const x03b = put(s2, "p1", CX03, 3) // Lv2
    s2.players.p1.deck = [VANILLA, VANILLA] // 2枚
    ok(handleAction(s2, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(s2, "p1", { type: "attack", instanceId: x03b.instanceId }), "CB10-X03アタック")
    ok(handleAction(s2, "p2", { type: "pass" }), "p2パス")
    assert(!hasBtn(s2, x03b), "CB10-X03-e4: デッキ2枚ではボタンが出ない")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: x03b.instanceId, effectId: "CB10-X03-e4" }) !== null, "CB10-X03-e4: デッキ2枚では送っても断られる")

    // 不成立：既に回復状態のときはボタンも出ず、送っても断られる
    const s3 = game("cx03_e4_ready")
    const x03c = put(s3, "p1", CX03, 3) // Lv2・回復状態
    const att3 = put(s3, "p1", VANILLA, 1)
    s3.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    ok(handleAction(s3, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(s3, "p1", { type: "attack", instanceId: att3.instanceId }), "別スピリットでアタック")
    ok(handleAction(s3, "p2", { type: "pass" }), "p2パス")
    assert(!hasBtn(s3, x03c), "CB10-X03-e4: 回復状態ではボタンが出ない")
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: x03c.instanceId, effectId: "CB10-X03-e4" }) !== null, "CB10-X03-e4: 回復状態では送っても断られる")

    // 不成立：Lv1では使えない
    const s4 = game("cx03_e4_lv1")
    const x03d = put(s4, "p1", CX03, 1) // Lv1
    s4.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    ok(handleAction(s4, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(s4, "p1", { type: "attack", instanceId: x03d.instanceId }), "CB10-X03 Lv1アタック")
    ok(handleAction(s4, "p2", { type: "pass" }), "p2パス")
    assert(!hasBtn(s4, x03d), "CB10-X03-e4: Lv1ではボタンが出ない")
    assert(handleAction(s4, "p1", { type: "activateAbility", instanceId: x03d.instanceId, effectId: "CB10-X03-e4" }) !== null, "CB10-X03-e4: Lv1では送っても断られる")
}

console.log("=== 9. 「ターンに1回」の枠は、条件を満たさなかったときは消費しない ===")
for (const withSelf of [true, false]) {
    const s = game(`once_unmet_${withSelf}`)
    const me = withSelf ? put(s, "p1", C060, 1) : null
    s.players.p1.trashCores = 0
    s.players.p1.deck = Array.from({ length: 10 }, () => VANILLA)
    s.players.p1.hand = []
    const run = (): void =>
        resolveAction(s, "p1", me, { type: "if", cond: { count: "ownTrashCores", atLeast: 1 }, oncePerTurn: "t-once", onceScope: "name", then: { type: "draw", count: 1 } }, undefined, ["yellow"], "spirit", undefined, undefined, C060)
    run()
    assert(s.players.p1.hand.length === 0, "条件を満たさないので何も起きない")
    s.players.p1.trashCores = 1
    run()
    assert(s.players.p1.hand.length === 1, `発生源の個体${withSelf ? "あり" : "なし"}：条件を満たした1回目は発揮する`)
    run()
    assert(s.players.p1.hand.length === 1, "2回目は発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part2238）")
