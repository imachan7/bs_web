// smoke パート1909（BS42 u01：既存部品で書ける14枚・全29エントリの動作確認）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"

const C002 = "BS42-002" // 恐龍同盟ドロマエオー（赤・スピリット・地竜）
const C005 = "BS42-005" // 勇輝獣クライミング・マーゲイ（赤・スピリット）
const C006 = "BS42-006" // 恐龍同盟 針山のアンペローザ（赤・スピリット・地竜）
const C007 = "BS42-007" // 煌星竜スピキュールドラゴン（赤・スピリット・星竜・アクセル）
const C010 = "BS42-010" // 勇輝砲牛メルトバッファロー（赤・スピリット・アクセル）
const C011 = "BS42-011" // 恐龍同盟 刃雷のエレクトロサウルス（赤・スピリット・地竜・バースト）
const C079 = "BS42-079" // 角竜の山（赤・ネクサス）
const CRV1 = "BS42-RV001" // 恐竜姫ジュラ（赤・スピリット・地竜）
const C014 = "BS42-014" // 傀儡兵（紫・スピリット）
const C015 = "BS42-015" // 紫骸旅団ボーンヘッド・ドラコ（紫・スピリット・死竜/無魔）
const C016 = "BS42-016" // 紫骸旅団ゾンビドラゴン（紫・スピリット・死竜/無魔・アクセル）
const C017 = "BS42-017" // 蛇戦士フェウラーガ（紫・スピリット・アクセル）
const C019 = "BS42-019" // 紫骸旅団デスリブドラゴン（紫・スピリット・死竜/無魔・アクセル）
const C024 = "BS42-024" // 不思議竜ジャバウォッキー（紫・スピリット・死竜・アクセル）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const TANSHOSHIN = "BS40-CP01" // 輝石十二晶 七月帝ジュライア（赤・誕晶神）
const KOURIN = "BS40-008" // 煌速龍マッハドラゴン（赤・コスト6・《煌臨：コスト3以上》）
const MAKAI = "BS01-X02" // 魔界七将デスペラード（紫・カード名に「魔界」）
const SUMMON_DRAW = "BS01-030" // グリプ・ハンズ（紫・召喚時1ドロー）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C002).name === "恐龍同盟ドロマエオー", "BS42-002の名前")
    assert(getCard(C005).name === "勇輝獣クライミング・マーゲイ", "BS42-005の名前")
    assert(getCard(C006).name === "恐龍同盟 針山のアンペローザ", "BS42-006の名前")
    assert(getCard(C007).name === "煌星竜スピキュールドラゴン", "BS42-007の名前")
    assert(getCard(C010).name === "勇輝砲牛メルトバッファロー", "BS42-010の名前")
    assert(getCard(C011).name === "恐龍同盟 刃雷のエレクトロサウルス", "BS42-011の名前")
    assert(getCard(C079).name === "角竜の山" && getCard(C079).type === "nexus", "BS42-079の名前と種別")
    assert(getCard(CRV1).name === "恐竜姫ジュラ", "BS42-RV001の名前")
    assert(getCard(C014).name === "傀儡兵", "BS42-014の名前")
    assert(getCard(C015).name === "紫骸旅団ボーンヘッド・ドラコ", "BS42-015の名前")
    assert(getCard(C016).name === "紫骸旅団ゾンビドラゴン", "BS42-016の名前")
    assert(getCard(C017).name === "蛇戦士フェウラーガ", "BS42-017の名前")
    assert(getCard(C019).name === "紫骸旅団デスリブドラゴン", "BS42-019の名前")
    assert(getCard(C024).name === "不思議竜ジャバウォッキー", "BS42-024の名前")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(TANSHOSHIN).family.includes("誕晶神"), "TANSHOSHINは誕晶神")
    assert(getCard(MAKAI).name.includes("魔界"), "MAKAIは魔界を含む")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    while (s.isFlashTiming && s.battle && !s.pendingChoice) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. BS42-002 恐龍同盟ドロマエオー（e1 アタック時ドロー / e2 Lv2疲労耐性） ===")
{
    const s = game("002")
    const me = putSpirit(s, "p1", C002, 1) // Lv1
    handleAction(s, "p1", { type: "nextPhase" })
    const before = s.players.p1.hand.length
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p1.hand.length === before + 1, "002-e1: Lv1アタック時1ドロー")
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    // Lv1疲労状態では相手スピリット効果を受ける
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.length === 0, "002-e2: Lv1では耐性なし")

    // Lv2疲労状態では相手スピリット・ブレイヴ効果を受けない／マジック効果は受ける
    const s2 = game("002-lv2")
    const lv2Rested = putSpirit(s2, "p1", C002, 3, true) // Lv2・BP6000・疲労
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["red"], "spirit")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === lv2Rested.instanceId), "002-e2: Lv2疲労は相手スピリット効果を受けない")
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["red"], "brave")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === lv2Rested.instanceId), "002-e2: Lv2疲労は相手ブレイヴ効果を受けない")
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["red"], "magic")
    assert(s2.players.p1.field.spirits.length === 0, "002-e2: Lv2疲労でも相手マジック効果は受ける")

    // Lv2回復状態は相手スピリット効果を受ける
    const s3 = game("002-lv2-active")
    putSpirit(s3, "p1", C002, 3, false)
    resolveAction(s3, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["red"], "spirit")
    assert(s3.players.p1.field.spirits.length === 0, "002-e2: Lv2回復状態は相手スピリット効果を受ける")
}

console.log("=== 2. BS42-005 勇輝獣クライミング・マーゲイ（e1 オープン回収 / e2 誕晶神＋相手ライフ減ドロー） ===")
{
    // e1: トップが赤なら手札に加える
    const s = game("005-red")
    const me = putSpirit(s, "p1", C005, 1)
    s.players.p1.deck[0] = VANILLA // 赤
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p1.hand.includes(VANILLA), "005-e1: トップ赤を手札に加える")

    // e1: トップが紫ならデッキの上に戻す
    const s2 = game("005-purple")
    const me2 = putSpirit(s2, "p1", C005, 1)
    s2.players.p1.deck[0] = C014 // 紫
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.deck[0] === C014, "005-e1: 赤以外はデッキの上に戻す")

    // e1: 任意（断れる）
    const sOpt = game("005-opt", true)
    const meOpt = putSpirit(sOpt, "p1", C005, 1)
    sOpt.players.p1.deck[0] = VANILLA
    handleAction(sOpt, "p1", { type: "nextPhase" })
    handleAction(sOpt, "p1", { type: "attack", instanceId: meOpt.instanceId })
    assert(sOpt.pendingChoice?.kind === "option", "005-e1: 任意の確認が出る")
    assert(handleAction(sOpt, "p1", { type: "resolveChoice" }) === null, "005-e1: 任意を断れる")
    assert(sOpt.players.p1.hand.length === 0 && sOpt.players.p1.deck[0] === VANILLA, "005-e1: 断るとオープンしない")

    // e2: Lv2＋誕晶神ありで相手ライフ減少→1ドロー
    const s3 = game("005-e2")
    putSpirit(s3, "p1", C005, 2) // Lv2
    putSpirit(s3, "p1", TANSHOSHIN, 1)
    const hBefore = s3.players.p1.hand.length
    resolveAction(s3, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s3.players.p1.hand.length === hBefore + 1, "005-e2: Lv2＋誕晶神ありで相手ライフ減少時1ドロー")

    // e2: 誕晶神なしでは発火しない
    const s4 = game("005-e2-no")
    putSpirit(s4, "p1", C005, 2)
    resolveAction(s4, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s4.players.p1.hand.length === 0, "005-e2: 誕晶神なしではドローしない")

    // e2: Lv1では発火しない
    const s5 = game("005-e2-lv1")
    putSpirit(s5, "p1", C005, 1)
    putSpirit(s5, "p1", TANSHOSHIN, 1)
    resolveAction(s5, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s5.players.p1.hand.length === 0, "005-e2: Lv1ではドローしない")
}

console.log("=== 3. BS42-006 恐龍同盟 針山のアンペローザ（e1a 召喚時 / e1b 破壊時 / e2 Lv2疲労耐性） ===")
{
    // e1a: 相手ネクサスありで召喚→破壊＆1ドロー
    const s = game("006-summon")
    putNexus(s, "p2", NEXUS, 0)
    s.players.p1.hand.push(C006)
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p2.field.nexuses.length === 0, "006-e1a: 召喚時で相手ネクサス破壊")
    assert(s.players.p1.hand.length === 1, "006-e1a: 破壊したので1ドロー")

    // e1a: 相手ネクサスなしで召喚→ドローしない
    const sNo = game("006-summon-no")
    sNo.players.p1.hand.push(C006)
    handleAction(sNo, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sNo.players.p1.hand.length === 0, "006-e1a: ネクサス破壊できなければドローしない")

    // e1b: 破壊時 相手ネクサス破壊＆1ドロー
    const sDes = game("006-destroy")
    const me = putSpirit(sDes, "p1", C006, 1)
    putNexus(sDes, "p2", NEXUS, 0)
    destroySpirit(sDes, "p1", me.instanceId)
    assert(sDes.players.p2.field.nexuses.length === 0, "006-e1b: 破壊時で相手ネクサス破壊")
    assert(sDes.players.p1.hand.length === 1, "006-e1b: 破壊したので1ドロー")

    // e2: Lv2疲労で相手スピリット効果耐性
    const sRes = game("006-lv2")
    const lv2 = putSpirit(sRes, "p1", C006, 3, true)
    resolveAction(sRes, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["red"], "spirit")
    assert(sRes.players.p1.field.spirits.some((x) => x.instanceId === lv2.instanceId), "006-e2: Lv2疲労は相手スピリット効果を受けない")
}

console.log("=== 4. BS42-007 煌星竜スピキュールドラゴン（e1 アクセル / e2a 召喚時 / e2b 破壊時） ===")
{
    // e1: アクセルで相手ネクサス破壊＆手元へ
    const s = game("007-accel")
    putNexus(s, "p2", NEXUS, 0)
    s.players.p1.hand.push(C007)
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-007-e1" })
    assert(s.players.p2.field.nexuses.length === 0, "007-e1: アクセルで相手ネクサス破壊")
    assert(s.players.p1.tegamoto.includes(C007), "007-e1: 発揮後オープンして手元に置く")

    // e2a: 召喚時トラッシュの星竜回収（非星竜は回収しない）
    const sSum = game("007-summon")
    sSum.players.p1.trashCards.push(VANILLA, C007)
    sSum.players.p1.hand.push(C007)
    handleAction(sSum, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sSum.players.p1.hand.includes(C007) && !sSum.players.p1.hand.includes(VANILLA), "007-e2a: 召喚時トラッシュの星竜だけ手札に戻す")

    // e2b: 破壊時トラッシュの星竜回収
    const sDes = game("007-destroy")
    const me = putSpirit(sDes, "p1", C007, 1)
    sDes.players.p1.trashCards.push(C007)
    destroySpirit(sDes, "p1", me.instanceId)
    assert(sDes.players.p1.hand.includes(C007), "007-e2b: 破壊時トラッシュの星竜を手札に戻す")
}

console.log("=== 5. BS42-010 勇輝砲牛メルトバッファロー（e1 アクセル2択 / e2 誕晶神バトル終了時ライフ減） ===")
{
    // e1: モード0（BP5000以下2体破壊）
    const s1 = game("010-m0", true)
    putSpirit(s1, "p2", VANILLA, 1) // BP1000
    putSpirit(s1, "p2", VANILLA, 1) // BP1000
    s1.players.p1.hand.push(C010)
    handleAction(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-010-e1" })
    assert(s1.pendingChoice?.kind === "option", "010-e1: 2択の選択が出る")
    const opt0 = s1.pendingChoice?.kind === "option" ? (s1.pendingChoice.options ?? [])[0] : undefined
    assert(opt0 !== undefined, "010-e1: モード0選択肢がある")
    handleAction(s1, "p1", { type: "resolveChoice", option: opt0! })
    assert(s1.players.p2.field.spirits.length === 0, "010-e1: モード0でBP5000以下2体破壊")
    assert(s1.players.p1.tegamoto.includes(C010), "010-e1: モード0後に手元に置く")

    // e1: モード1（BP10000以下1体手札戻し）
    const s2 = game("010-m1", true)
    putSpirit(s2, "p2", C011, 1) // BP5000
    s2.players.p1.hand.push(C010)
    handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-010-e1" })
    assert(s2.pendingChoice?.kind === "option", "010-e1: モード1選択が出る")
    const opt1 = s2.pendingChoice?.kind === "option" ? (s2.pendingChoice.options ?? [])[1] : undefined
    assert(opt1 !== undefined, "010-e1: モード1選択肢がある")
    handleAction(s2, "p1", { type: "resolveChoice", option: opt1! })
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.hand.includes(C011), "010-e1: モード1でBP10000以下1体を手札に戻す")
    assert(s2.players.p1.tegamoto.includes(C010), "010-e1: モード1後に手元に置く")

    // e2: Lv2＋誕晶神ありでアタック→バトル終了時に相手ライフ1減
    const s3 = game("010-e2")
    const me = putSpirit(s3, "p1", C010, 3) // Lv2
    putSpirit(s3, "p1", TANSHOSHIN, 1)
    const blocker = putSpirit(s3, "p2", VANILLA, 1)
    handleAction(s3, "p1", { type: "nextPhase" })
    const lifeBefore = s3.players.p2.life
    handleAction(s3, "p1", { type: "attack", instanceId: me.instanceId })
    closeFlash(s3)
    declareBlock(s3, "p2", blocker.instanceId)
    closeFlash(s3)
    assert(s3.players.p2.life === lifeBefore - 1, "010-e2: ブロックされてもバトル終了時に相手ライフ1減")

    // e2: 誕晶神なしでは減らない
    const s4 = game("010-e2-no")
    const me4 = putSpirit(s4, "p1", C010, 3)
    const blocker4 = putSpirit(s4, "p2", VANILLA, 1)
    handleAction(s4, "p1", { type: "nextPhase" })
    const lifeBefore4 = s4.players.p2.life
    handleAction(s4, "p1", { type: "attack", instanceId: me4.instanceId })
    closeFlash(s4)
    declareBlock(s4, "p2", blocker4.instanceId)
    closeFlash(s4)
    assert(s4.players.p2.life === lifeBefore4, "010-e2: 誕晶神なしでは減らない")
}

console.log("=== 6. BS42-011 恐龍同盟 刃雷のエレクトロサウルス（e1 バースト / e2 煌臨重ねるとき煌臨元追加） ===")
{
    // e1: 相手召喚時発揮後バースト→BP10000以下1体＋ネクサス1破壊＆無償召喚
    const s = game("011-burst")
    placeBurst(s, "p2", C011)
    putNexus(s, "p1", NEXUS, 0)
    s.players.p1.hand.push(SUMMON_DRAW) // BP2000・召喚時1ドロー
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.field.spirits.length === 0, "011-e1: バーストで相手スピリット破壊")
    assert(s.players.p1.field.nexuses.length === 0, "011-e1: バーストで相手ネクサス破壊")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === C011), "011-e1: 発揮後に自身を無償召喚")

    // e2: Lv2のBS42-011に《煌臨》重ねるとき、手札の地竜スピリット1枚を煌臨元に追加
    const s2 = game("011-kourin")
    s2.players.p1.soulCore = { zone: "reserve" }
    const host = putSpirit(s2, "p1", C011, 2) // Lv2・コスト6
    const attacker = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand.push(KOURIN, C002) // KOURIN=《煌臨：コスト3以上》、C002=地竜
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s2, "p2", { type: "pass" }) // フラッシュ先手は防御側
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "011-e2: 煌臨コマンド成功")
    assert(host.cardId === KOURIN, "011-e2: 煌臨が成立")
    assert((host.kourinOrigins ?? []).includes(C011) && (host.kourinOrigins ?? []).includes(C002), "011-e2: 手札の地竜が煌臨元に追加される")
    assert(!s2.players.p1.hand.includes(C002), "011-e2: 追加した地竜が手札から減る")

    // e2: Lv1では発火しない
    const s3 = game("011-kourin-lv1")
    s3.players.p1.soulCore = { zone: "reserve" }
    const host3 = putSpirit(s3, "p1", C011, 1) // Lv1
    const attacker3 = putSpirit(s3, "p1", VANILLA, 1)
    s3.players.p1.hand.push(KOURIN, C002)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: attacker3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host3.instanceId }) === null, "011-e2: Lv1煌臨コマンド成功")
    assert((host3.kourinOrigins ?? []).length === 1 && host3.kourinOrigins?.[0] === C011, "011-e2: Lv1では煌臨元追加しない")
    assert(s3.players.p1.hand.includes(C002), "011-e2: Lv1では手札の地竜は残る")
}

console.log("=== 7. BS42-079 角竜の山（e1a/e1b ドローステップ+1＆1破棄 / e2 ライフ減少時煌臨元追加） ===")
{
    // e1a + e1b: 自分のドローステップで2枚ドロー＋1枚破棄
    const s = game("079-draw")
    putNexus(s, "p1", C079, 0) // Lv1
    s.players.p1.hand = [VANILLA]
    const trashBefore = s.players.p1.trashCards.length
    runTurnStart(s)
    assert(s.players.p1.hand.length === 2, "079-e1a/e1b: 手札1→+2ドロー-1破棄＝2枚")
    assert(s.players.p1.trashCards.length === trashBefore + 1, "079-e1b: ドロー後1枚破棄")

    // e2: Lv2 自分アタックステップ 自分スピリットが相手ライフを減らしたとき手札の地竜を《煌臨》持ちの下へ
    const s2 = game("079-e2")
    putNexus(s2, "p1", C079, 1) // Lv2
    const kourinHost = putSpirit(s2, "p1", KOURIN, 1) // 《煌臨》持ち
    const attacker = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand.push(C002) // 地竜
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: attacker.instanceId })
    closeFlash(s2)
    handleAction(s2, "p2", { type: "takeLife" })
    assert((kourinHost.kourinOrigins ?? []).includes(C002), "079-e2: ライフ減少時、手札の地竜を《煌臨》持ちの下へ追加")

    // e2: Lv1では発火しない
    const s3 = game("079-e2-lv1")
    putNexus(s3, "p1", C079, 0) // Lv1
    const kourinHost3 = putSpirit(s3, "p1", KOURIN, 1)
    const attacker3 = putSpirit(s3, "p1", VANILLA, 1)
    s3.players.p1.hand.push(C002)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: attacker3.instanceId })
    closeFlash(s3)
    handleAction(s3, "p2", { type: "takeLife" })
    assert((kourinHost3.kourinOrigins ?? []).length === 0 && s3.players.p1.hand.includes(C002), "079-e2: Lv1では追加しない")
}

console.log("=== 8. BS42-RV001 恐竜姫ジュラ（e1 地竜バウンス耐性 / e2 Lv2疲労耐性） ===")
{
    const s = game("rv001")
    const jura = putSpirit(s, "p1", CRV1, 3, true) // Lv2・地竜・疲労
    const ally = putSpirit(s, "p1", C002, 1) // 地竜
    const nonChiryuu = putSpirit(s, "p1", C005, 1) // 非地竜

    // e1: 手札戻し・デッキ戻しを地竜は防ぐ（非地竜は戻る）
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, all: true }, undefined, ["white"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === jura.instanceId), "RV001-e1: 自身（地竜）は手札に戻らない")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === ally.instanceId), "RV001-e1: 味方地竜は手札に戻らない")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === nonChiryuu.instanceId), "RV001-e1: 非地竜は手札に戻る")

    resolveAction(s, "p2", null, { type: "return", to: "deckBottom", count: 1, all: true }, undefined, ["white"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === ally.instanceId), "RV001-e1: 味方地竜はデッキにも戻らない")

    // e2: Lv2疲労状態で相手スピリット効果を受けない
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === jura.instanceId), "RV001-e2: Lv2疲労は相手スピリット効果を受けない")
}

console.log("=== 9. BS42-014 傀儡兵（e1a 相手破壊時 / e1b 相手消滅時 魔界回収） ===")
{
    // e1a: 相手効果による破壊でトラッシュの「魔界」スピリット回収
    const s1 = game("014-destroy")
    putSpirit(s1, "p1", C014, 1)
    s1.players.p1.trashCards.push(VANILLA, MAKAI)
    resolveAction(s1, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, undefined, ["red"], "magic")
    assert(s1.players.p1.hand.includes(MAKAI) && !s1.players.p1.hand.includes(VANILLA), "014-e1a: 相手破壊時に魔界スピリット回収")

    // e1a: 自分の効果による破壊では発火しない
    const s1Own = game("014-own-destroy")
    putSpirit(s1Own, "p1", C014, 1)
    s1Own.players.p1.trashCards.push(MAKAI)
    resolveAction(s1Own, "p1", null, { type: "destroy", side: "own", count: 1 }, undefined, ["purple"], "magic")
    assert(!s1Own.players.p1.hand.includes(MAKAI), "014-e1a: 自壊では回収しない")

    // e1b: 相手効果による消滅でトラッシュの「魔界」スピリット回収
    const s2 = game("014-vanish")
    putSpirit(s2, "p1", C014, 1)
    s2.players.p1.trashCards.push(MAKAI)
    resolveAction(s2, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "all", count: 1 }, undefined, ["purple"], "magic")
    assert(s2.players.p1.hand.includes(MAKAI), "014-e1b: 相手消滅時に魔界スピリット回収")
}

console.log("=== 10. BS42-015 紫骸旅団ボーンヘッド・ドラコ（e1 自分アタックステップ紫骸バウンス耐性 / e2 Lv2相手破壊時2ドロー） ===")
{
    // e1: 自分アタックステップ中は紫骸スピリットがバウンスされない
    const s = game("015-atk")
    const draco = putSpirit(s, "p1", C015, 1)
    const zombie = putSpirit(s, "p1", C016, 1) // 紫骸旅団ゾンビドラゴン
    const other = putSpirit(s, "p1", C014, 1) // 紫骸を含まない
    handleAction(s, "p1", { type: "nextPhase" }) // 自分アタックステップ
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, all: true }, undefined, ["white"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === draco.instanceId), "015-e1: 自分アタックステップ中は自身が戻らない")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === zombie.instanceId), "015-e1: 自分アタックステップ中は味方紫骸が戻らない")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === other.instanceId), "015-e1: 紫骸以外は戻る")

    // e1: メインステップでは戻る
    const sMain = game("015-main")
    putSpirit(sMain, "p1", C015, 1)
    resolveAction(sMain, "p2", null, { type: "return", to: "hand", count: 1, all: true }, undefined, ["white"], "magic")
    assert(sMain.players.p1.field.spirits.length === 0, "015-e1: メインステップではバウンスされる")

    // e2: Lv2 相手による破壊で2ドロー（Lv1はドローしない）
    const sLv2 = game("015-lv2")
    putSpirit(sLv2, "p1", C015, 3) // Lv2
    resolveAction(sLv2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["red"], "magic")
    assert(sLv2.players.p1.hand.length === 2, "015-e2: Lv2相手破壊時に2ドロー")

    const sLv1 = game("015-lv1")
    putSpirit(sLv1, "p1", C015, 1) // Lv1
    resolveAction(sLv1, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["red"], "magic")
    assert(sLv1.players.p1.hand.length === 0, "015-e2: Lv1相手破壊時はドローしない")
}

console.log("=== 11. BS42-016 紫骸旅団ゾンビドラゴン（e1 アクセル疲労破壊 / e2 召喚時1ドロー） ===")
{
    // e1: アクセルで疲労状態の相手スピリット破壊（回復状態は破壊しない）
    const s = game("016-accel")
    const rested = putSpirit(s, "p2", VANILLA, 1, true)
    const active = putSpirit(s, "p2", VANILLA, 1, false)
    s.players.p1.hand.push(C016)
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-016-e1" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === rested.instanceId), "016-e1: 疲労状態の相手スピリット破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === active.instanceId), "016-e1: 回復状態は破壊しない")
    assert(s.players.p1.tegamoto.includes(C016), "016-e1: 発揮後手元に置く")

    // e2: 召喚時1ドロー
    const sSum = game("016-summon")
    sSum.players.p1.hand.push(C016)
    handleAction(sSum, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sSum.players.p1.hand.length === 1, "016-e2: 召喚時1ドロー")
}

console.log("=== 12. BS42-017 蛇戦士フェウラーガ（e1 アクセル トラッシュ通常コア→ライフ / e2 破壊時1ドロー） ===")
{
    // e1: トラッシュに通常コアあり→ライフ+1＆手元へ
    const s = game("017-accel")
    s.players.p1.trashCores = 2
    s.players.p1.hand.push(C017)
    const lifeBefore = s.players.p1.life
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-017-e1" })
    assert(s.players.p1.life === lifeBefore + 1, "017-e1: トラッシュの通常コア1個をライフに置く")
    assert(s.players.p1.tegamoto.includes(C017), "017-e1: 発揮後手元に置く")

    // e1: トラッシュにソウルコアのみ（通常コア0）→ライフ増えない
    const sSoulDirect = game("017-soul-direct")
    sSoulDirect.players.p1.trashCores = 0
    sSoulDirect.players.p1.soulCore = { zone: "trash" }
    const lb = sSoulDirect.players.p1.life
    resolveAction(sSoulDirect, "p1", null, { type: "placeCores", from: "trash", to: "life", count: 1, excludeSoulCore: true })
    assert(sSoulDirect.players.p1.life === lb && sSoulDirect.players.p1.soulCore.zone === "trash", "017-e1: ソウルコアはライフに置かれない")

    // e2: 破壊時1ドロー
    const sDes = game("017-destroy")
    const me = putSpirit(sDes, "p1", C017, 1)
    destroySpirit(sDes, "p1", me.instanceId)
    assert(sDes.players.p1.hand.length === 1, "017-e2: 破壊時1ドロー")
}

console.log("=== 13. BS42-019 紫骸旅団デスリブドラゴン（e1 手元で相手ボイドコア増加上限1 / e2 メインアクセル） ===")
{
    // e2: メインアクセルで手札の死竜破棄→2ドロー＆手元へ
    const s = game("019-accel")
    s.players.p1.hand.push(C019, C015) // C015=死竜/無魔
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-019-e2" })
    assert(s.players.p1.trashCards.includes(C015), "019-e2: 手札の死竜を破棄")
    assert(s.players.p1.hand.length === 2, "019-e2: 2ドロー")
    assert(s.players.p1.tegamoto.includes(C019), "019-e2: 発揮後手元に置く")

    // e1: 手元にC019がある間、相手は効果でターンに1個までしかボイドからコアを増やせない
    const rBefore = s.players.p2.reserve
    resolveAction(s, "p2", null, { type: "placeCores", from: "void", to: "reserve", count: 3 }, undefined, ["green"], "magic")
    assert(s.players.p2.reserve === rBefore + 1, "019-e1: 手元にある間、相手効果のボイドコア増加はターン1個まで")

    // e1: 場にある間（手元にない間）は制限されない
    const sField = game("019-field")
    putSpirit(sField, "p1", C019, 1)
    const rFieldBefore = sField.players.p2.reserve
    resolveAction(sField, "p2", null, { type: "placeCores", from: "void", to: "reserve", count: 3 }, undefined, ["green"], "magic")
    assert(sField.players.p2.reserve === rFieldBefore + 3, "019-e1: 場にある間は制限しない")

    // e2: 対象（死竜/無魔）が手札にないときはドローせず手元へ
    const sNo = game("019-accel-no")
    sNo.players.p1.hand.push(C019, VANILLA)
    handleAction(sNo, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-019-e2" })
    assert(sNo.players.p1.hand.length === 1 && sNo.players.p1.hand[0] === VANILLA, "019-e2: 対象なしでは破棄もドローも起きない")
    assert(sNo.players.p1.tegamoto.includes(C019), "019-e2: 対象なしでも発揮後手元に置く")
}

console.log("=== 14. BS42-024 不思議竜ジャバウォッキー（e1 アクセル コア2除去＋コア1ブロック不可 / e2 Lv2アタック時手元枚数コア除去） ===")
{
    // e1: 相手スピリット・アルティメットすべてからコア2個ずつリザーブへ＋コア1個の相手スピリット/アルティメットからブロックされない
    const s = game("024-accel")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const oppSp1 = putSpirit(s, "p2", VANILLA, 3) // 3→1
    const oppSp2 = putSpirit(s, "p2", VANILLA, 4) // 4→2
    const oppUlt = putSpirit(s, "p2", ULTIMATE, 3) // 3→1
    s.players.p1.hand.push(C024)
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-024-e1" })
    assert(oppSp1.cores === 1 && oppSp2.cores === 2 && oppUlt.cores === 1, "024-e1: 相手スピリット/アルティメットすべてからコア2個ずつリザーブへ")
    assert(s.players.p1.tegamoto.includes(C024), "024-e1: 発揮後手元に置く")

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    closeFlash(s)
    assert(canBlock(s, "p2", oppSp1, "p1", atk) !== null, "024-e1: コア1個の相手スピリットからブロックされない")
    assert(canBlock(s, "p2", oppUlt, "p1", atk) !== null, "024-e1: コア1個の相手アルティメットからブロックされない")
    assert(canBlock(s, "p2", oppSp2, "p1", atk) === null, "024-e1: コア2個の相手スピリットはブロックできる")

    // e2: Lv2アタック時 手元の【アクセル】持ち紫/黄スピリット枚数ぶん相手スピリットのコアをリザーブへ
    const s2 = game("024-e2")
    const me = putSpirit(s2, "p1", C024, 2) // Lv2
    s2.players.p1.tegamoto.push(C016, C017, C007, C014) // 紫アクセル2枚（C016,C017）＋赤アクセル1枚（C007）＋非アクセル紫1枚（C014）
    const oppTarget = putSpirit(s2, "p2", VANILLA, 5)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: me.instanceId })
    assert(oppTarget.cores === 3, "024-e2: 手元の紫/黄アクセル2枚ぶん、相手スピリットから2個リザーブへ")

    // e2: Lv1では発火しない
    const s3 = game("024-e2-lv1")
    const me3 = putSpirit(s3, "p1", C024, 1) // Lv1
    s3.players.p1.tegamoto.push(C016, C017)
    const oppTarget3 = putSpirit(s3, "p2", VANILLA, 5)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId })
    assert(oppTarget3.cores === 5, "024-e2: Lv1ではコア除去しない")
}

console.log("すべてのチェックに合格しました 🎉（part1909）")
