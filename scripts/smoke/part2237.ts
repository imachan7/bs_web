// smoke パート2237（CB12 u05 14枚：既存部品による全効果エントリの動作確認）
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
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import { bravesOf, cardNameIs, hasHeavyArmorAgainst } from "../../shared/rules"
import type { GameState, PlayerId } from "./helpers"

const C010 = "CB12-010" // ローズオルフェノク（紫・コスト4・冥主/樹魔）
const C012 = "CB12-012" // ズ・ゴオマ・グ 究極体（紫・コスト6・夜族/究極体）
const C013 = "CB12-013" // クレインオルフェノク 激情態（紫・コスト6・冥主/爪鳥）
const C015 = "CB12-015" // ン・ダグバ・ゼバ ［2］（紫・コスト9・夜族/究極）
const C016 = "CB12-016" // 仮面ライダーオーガ（紫/赤・コスト9・仮面/冥主）
const C020 = "CB12-020" // 仮面ライダーゼロワン シャイニングアサルトホッパー ［2］（緑・コスト7・仮面）
const C021 = "CB12-021" // 仮面ライダーランペイジバルカン（緑・コスト8・仮面）
const C022 = "CB12-022" // 仮面ライダー電王 ソードフォーム ［3］（白・コスト4・仮面）
const C026 = "CB12-026" // ウラタロス ［2］（白・コスト5・ブレイヴ・呪鬼/道化）
const C027 = "CB12-027" // キンタロス ［2］（白・コスト5・ブレイヴ・呪鬼/道化）
const CX04 = "CB12-X04" // 仮面ライダーゼロワン メタルクラスタホッパー（緑・コスト7・仮面）
const CXX01 = "CB12-XX01" // 俺、参上！ モモタロス（白・コスト5・ブレイヴ・呪鬼/道化）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SMARTBRAIN = "CB06-072" // スマートブレイン社（紫・ネクサス）
const HORSE = "CB06-042" // ホースオルフェノク（紫/赤・コスト5）
const DENO_SWORD = "CB04-042" // 仮面ライダー電王 ソードフォーム（白・コスト5）
const DENO_LINER = "CB04-046" // 仮面ライダー電王 ライナーフォーム（白・コスト7・煌臨）
const DENO_CLIMAX = "CB04-X06" // 仮面ライダー電王 クライマックスフォーム（白・コスト8・煌臨）
const URATAROS_OLD = "CB04-061" // ウラタロス（白・コスト3・ブレイヴ・呪鬼/道化）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）
const BURST_LIFE = "BS16-X01" // ライフ減少後バースト
const BURST_SUMMON = "BS14-010" // 相手召喚時発揮後バースト
const ZERO_ONE = "CB09-X06" // 仮面ライダーゼロワン ライジングホッパー（コスト5）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C010).name === "ローズオルフェノク" && getCard(C010).cost === 4, "CB12-010確認")
    assert(getCard(C012).name === "ズ・ゴオマ・グ 究極体" && getCard(C012).cost === 6, "CB12-012確認")
    assert(getCard(C013).name === "クレインオルフェノク 激情態" && getCard(C013).cost === 6, "CB12-013確認")
    assert(getCard(C015).deckName === "ン・ダグバ・ゼバ ［2］" && getCard(C015).cost === 9, "CB12-015確認")
    assert(getCard(C016).name === "仮面ライダーオーガ" && getCard(C016).cost === 9, "CB12-016確認")
    assert(getCard(C020).deckName === "仮面ライダーゼロワン シャイニングアサルトホッパー ［2］" && getCard(C020).cost === 7, "CB12-020確認")
    assert(getCard(C021).name === "仮面ライダーランペイジバルカン" && getCard(C021).cost === 8, "CB12-021確認")
    assert(getCard(C022).deckName === "仮面ライダー電王 ソードフォーム ［3］" && getCard(C022).cost === 4, "CB12-022確認")
    assert(getCard(C026).deckName === "ウラタロス ［2］" && getCard(C026).type === "brave", "CB12-026確認")
    assert(getCard(C027).deckName === "キンタロス ［2］" && getCard(C027).type === "brave", "CB12-027確認")
    assert(getCard(CX04).name === "仮面ライダーゼロワン メタルクラスタホッパー" && getCard(CX04).cost === 7, "CB12-X04確認")
    assert(getCard(CXX01).name === "俺、参上！ モモタロス" && getCard(CXX01).type === "brave", "CB12-XX01確認")
    assert(getCard(SMARTBRAIN).name === "スマートブレイン社", "スマートブレイン社確認")
    assert(getCard(HORSE).name === "ホースオルフェノク", "ホースオルフェノク確認")
    assert(getCard(DENO_SWORD).name === "仮面ライダー電王 ソードフォーム" && getCard(DENO_SWORD).cost === 5, "電王ソード確認")
    assert(getCard(DENO_LINER).name === "仮面ライダー電王 ライナーフォーム", "電王ライナー確認")
    assert(getCard(DENO_CLIMAX).name === "仮面ライダー電王 クライマックスフォーム", "電王クライマックス確認")
    assert(getCard(URATAROS_OLD).name === "ウラタロス", "旧ウラタロス確認")
    assert(getCard(ULTIMATE).type === "ultimate", "アルティメット確認")
    assert(getCard(ZERO_ONE).name === "仮面ライダーゼロワン ライジングホッパー" && getCard(ZERO_ONE).cost === 5, "ゼロワン確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function toAttack(s: GameState): void {
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
}

function passOppFlash(s: GameState): void {
    if (s.isFlashTiming && s.priorityPlayer === "p2" && s.pendingChoice === null) {
        assert(handleAction(s, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    }
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.pendingChoice === null; i++) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュパス")
    }
}

console.log("=== 2. CB12-010 ローズオルフェノク ===")
{
    const s = game("c010-1")
    s.players.p1.hand = [C010]
    s.players.p1.deck.unshift(HORSE, SMARTBRAIN, VANILLA)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "010召喚成立")
    assert(s.players.p1.hand.includes(HORSE), "010-e1: オルフェノクを手札に")
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === SMARTBRAIN), "010-e1: スマートブレイン社を無償配置")
    assert(s.players.p1.trashCards.length === 1, "010-e1: 残り1枚を破棄")

    const s2 = game("c010-2")
    s2.players.p1.hand = [C010]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "010召喚成立(不一致)")
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.field.nexuses.length === 0 && s2.players.p1.trashCards.length === 3, "010-e1不一致")
}

console.log("=== 3. CB12-012 ズ・ゴオマ・グ 究極体 ===")
{
    // 召喚時(e2a): 消滅で1ドロー
    const s = game("c012-1")
    s.players.p1.hand = [C012]
    put(s, "p2", ULTIMATE, 2)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "012召喚成立")
    assert(s.players.p2.field.spirits.length === 0, "012-e2a: アルティメット消滅")
    assert(s.players.p1.hand.length === 1, "012-e2a: 消滅で1ドロー")

    // 煌臨(e1) + 煌臨時(e2b) + アタック時(e3)
    const s2 = game("c012-2")
    const base = put(s2, "p1", C010, 3) // 紫・コスト4
    const badBase = put(s2, "p1", VANILLA, 1)
    const opp = put(s2, "p2", VANILLA, 3)
    s2.players.p1.hand = [C012]
    s2.players.p1.soulCore = { zone: "reserve" }
    toAttack(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: badBase.instanceId }) === null, "攻撃開始")
    passOppFlash(s2)
    // 不一致（赤コスト1には煌臨不可）
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badBase.instanceId }) !== null, "012-e1不一致: 条件外は不可")
    // 成立（紫コスト3に煌臨）
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "012-e1: 煌臨成立")
    assert(opp.cores === 1, "012-e2b: 煌臨時でコア2個除去")
    assert(s2.players.p1.hand.length === 0, "012-e2b: 消滅していないのでドローなし")
    closeFlash(s2)
    takeLifeAndResolve(s2, "p2")

    // e3: Lv2アタック時 コア2個以下の相手スピリット破壊（コア3個は不可）
    const oppHigh = put(s2, "p2", VANILLA, 3)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: base.instanceId }) === null, "012 Lv2アタック")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "012-e3: コア1個の相手スピリット破壊")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppHigh.instanceId), "012-e3不一致: コア3個は残る")
}

console.log("=== 4. CB12-013 クレインオルフェノク 激情態 ===")
{
    const s = game("c013-1")
    s.players.p1.hand = [C013, HORSE]
    const opp = put(s, "p2", VANILLA, 4)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "013召喚成立")
    assert(s.players.p1.trashCards.includes(HORSE), "013-e1: オルフェノクを破棄")
    assert(opp.cores === 1, "013-e1: 相手スピリットのコア3個まで除去")

    // オルフェノク無しでも2ドローは成立
    const s2 = game("c013-2")
    s2.players.p1.hand = [C013]
    const opp2 = put(s2, "p2", VANILLA, 4)
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "013召喚(手札にオルフェノク無し)")
    assert(s2.players.p1.hand.length === 2 && opp2.cores === 4, "013-e1不一致: ドローのみ・コア除去なし")

    // e2: Lv2破壊時に固定2コストでホースオルフェノク召喚（CB12-016の名前扱いも同時確認）
    const s3 = game("c013-3")
    const me = put(s3, "p1", C013, 2)
    s3.players.p1.hand = [C016]
    destroySpirit(s3, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === C016), "013-e2 & 016-e2: ホースオルフェノク扱いの016を召喚")
    assert(s3.players.p1.trashCores === 2, "013-e2: 2コスト支払い")

    // e2 Lv1では不発
    const s4 = game("c013-4")
    const meLv1 = put(s4, "p1", C013, 1)
    s4.players.p1.hand = [HORSE]
    destroySpirit(s4, "p1", meLv1.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s4.players.p1.field.spirits.length === 0, "013-e2不一致: Lv1では不発")
}

console.log("=== 5. CB12-015 ン・ダグバ・ゼバ ［2］ ===")
{
    const s = game("c015-1")
    s.players.p1.hand = [C015]
    put(s, "p2", VANILLA, 2) // 究極を持たない→消滅
    const oppUltFam = put(s, "p2", C015, 2) // 究極を持つ→対象外
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "015召喚成立")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === oppUltFam.instanceId && oppUltFam.cores === 2, "015-e1: 究極持ちは残る")

    // e2: Lv2 自分アタックステップのフラッシュで夜族コスト6以下を1コスト召喚
    const s2 = game("c015-2")
    const me = put(s2, "p1", C015, 2)
    toAttack(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me.instanceId }) === null, "015アタック")
    passOppFlash(s2)
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB12-015-e2" }) === null, "015-e2起動成立")
}

console.log("=== 6. CB12-016 仮面ライダーオーガ ===")
{
    // e1(煌臨) + e3a(煌臨時) + e3b(アタック時) + e4b(消滅でライフ)
    const s = game("c016-1")
    const base = put(s, "p1", C013, 3) // オルフェノク・コスト6
    const badBase = put(s, "p1", C010, 1) // オルフェノク・コスト4
    const opp1 = put(s, "p2", VANILLA, 4)
    s.players.p1.hand = [C016]
    s.players.p1.soulCore = { zone: "reserve" }
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: badBase.instanceId }) === null, "攻撃開始")
    passOppFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badBase.instanceId }) !== null, "016-e1不一致: コスト4は不可")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "016-e1: 煌臨成立")
    assert(opp1.cores === 1 && s.players.p1.hand.length === 1, "016-e3a: コア3除去+1ドロー")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")

    // Lv2アタック時: e3bで相手スピリットを消滅させ、e4bで相手ライフ1減少
    const oppLifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: base.instanceId }) === null, "016 Lv2アタック")
    assert(s.players.p2.field.spirits.length === 0, "016-e3b: 相手スピリット消滅")
    assert(s.players.p2.life === oppLifeBefore - 1, "016-e4b: 消滅で相手ライフ-1")

    // e4a: アタック中に自分の効果で破壊したときも相手ライフ-1
    const opp2 = put(s, "p2", VANILLA, 1)
    const oppLifeBefore2 = s.players.p2.life
    destroySpirit(s, "p2", opp2.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s.players.p2.life === oppLifeBefore2 - 1, "016-e4a: 破壊で相手ライフ-1")
}

console.log("=== 8. CB12-020 仮面ライダーゼロワン シャイニングアサルトホッパー ［2］ ===")
{
    // e1(煌臨) + e2(コア1個トラッシュで疲労) + e3(コア5個以上配置で回復)
    const s = game("c020-1")
    const base = put(s, "p1", C022, 3) // 仮面・コスト4
    const opp = put(s, "p2", ULTIMATE, 2)
    s.players.p1.hand = [C020]
    s.players.p1.soulCore = { zone: "reserve" }
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: base.instanceId }) === null, "攻撃開始")
    passOppFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "020-e1: 煌臨成立")
    passOppFlash(s)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: base.instanceId, effectId: "CB12-020-e2" }) === null, "020-e2: コア1個トラッシュで疲労")
    assert(opp.isRested === true, "020-e2: 相手アルティメット疲労")

    // e3: Lv2 5個以上置いて回復
    base.cores = 3
    refreshLevelAsOverrides(s)
    passOppFlash(s)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: base.instanceId, effectId: "CB12-020-e3" }) === null, "020-e3起動")
    assert(base.isRested === false, "020-e3: 5個以上置いて回復")

    // e2 不一致(Q14067): コア1個しか無ければ消滅して疲労できない
    const s2 = game("c020-2")
    const me1 = put(s2, "p1", C020, 1)
    const opp2 = put(s2, "p2", VANILLA, 1)
    toAttack(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me1.instanceId }) === null, "攻撃")
    passOppFlash(s2)
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: me1.instanceId, effectId: "CB12-020-e2" }) === null, "020-e2起動(コア1)")
    assert(s2.players.p1.field.spirits.length === 0 && opp2.isRested === false, "020-e2(Q14067): 消滅したら疲労不可")

    // e3 不一致: 置けるコアが4個以下なら回復しない
    const s3 = game("c020-3")
    const me3 = put(s3, "p1", C020, 3)
    s3.players.p1.reserve = 4
    toAttack(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId }) === null, "攻撃(リザーブ4)")
    passOppFlash(s3)
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: me3.instanceId, effectId: "CB12-020-e3" }) === null, "020-e3起動(4個)")
    assert(me3.isRested === true, "020-e3不一致: 4個では回復しない")
}

console.log("=== 9. CB12-021 仮面ライダーランペイジバルカン ===")
{
    const s = game("c021-1")
    const badBase = put(s, "p1", C022, 1) // 仮面・コスト4
    const base = put(s, "p1", C020, 2) // 仮面・コスト7
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", ULTIMATE, 1)
    s.players.p1.hand = [C021]
    s.players.p1.soulCore = { zone: "reserve" }
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: badBase.instanceId }) === null, "攻撃開始")
    passOppFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badBase.instanceId }) !== null, "021-e1不一致: コスト4不可")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "021-e1: 煌臨成立")
    assert(opp1.heavyRested === true || opp2.heavyRested === true, "021-e2a: 煌臨時【旋風：1】で重疲労")
    closeFlash(s)
    const lifeBefore = s.players.p2.life
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === lifeBefore - 2, "021-e3: アタックライフ減少で追加1点")

    // e2b: アタック時【旋風：1】
    assert(handleAction(s, "p1", { type: "attack", instanceId: base.instanceId }) === null, "021アタック")
    assert(opp1.heavyRested === true && opp2.heavyRested === true, "021-e2b: アタック時【旋風：1】で2体目も重疲労")
}

console.log("=== 10. CB12-022 仮面ライダー電王 ソードフォーム ［3］ ===")
{
    // e1: フラッシュ【チェンジ】
    const s = game("c022-1")
    const deno = put(s, "p1", DENO_SWORD, 1)
    deno.isRested = true
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C022]
    toAttack(s)
    const atk = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "攻撃")
    passOppFlash(s)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB12-022-e1" }) === null, "022-e1チェンジ成立")
    assert(s.players.p2.hand.includes(opp.cardId) && s.players.p2.field.spirits.length === 0, "022-e1: 相手スピリットを手札に戻した")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C022 && sp.isRested === false), "022-e1: 電王と回復状態で入れ替え")

    // e2: 召喚時 3枚オープン→電王を手札・道化ブレイヴを手元・残りをデッキ下
    const s2 = game("c022-2")
    s2.players.p1.hand = [C022]
    s2.players.p1.deck.unshift(DENO_SWORD, C026, VANILLA)
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "022召喚成立")
    assert(s2.players.p1.hand.includes(DENO_SWORD), "022-e2: 電王を手札に")
    assert(s2.players.p1.tegamoto.includes(C026), "022-e2: 道化ブレイヴを手元に")
    assert(s2.players.p1.deck[s2.players.p1.deck.length - 1] === VANILLA, "022-e2: 残りをデッキ下に戻した")
}

console.log("=== 11. CB12-026 ウラタロス ［2］ ===")
{
    // e1: 召喚時4枚オープン（ウラタロスは手元除外）
    const s = game("c026-1")
    s.players.p1.hand = [C026]
    s.players.p1.deck.unshift(DENO_SWORD, C027, URATAROS_OLD, VANILLA)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "026召喚成立")
    assert(s.players.p1.hand.includes(DENO_SWORD), "026-e1: 電王を手札に")
    assert(s.players.p1.tegamoto.includes(C027), "026-e1: ウラタロス以外の呪鬼＆道化を手元に")
    assert(!s.players.p1.tegamoto.includes(URATAROS_OLD), "026-e1不一致: カード名ウラタロスは手元除外")

    // e2a(kourinOntoGrant) + e2b(soutenCombine)
    const s2 = game("c026-2")
    const ura = put(s2, "p1", C026, 1)
    const atk = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [DENO_CLIMAX, C012]
    s2.players.p1.soulCore = { zone: "reserve" }
    toAttack(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "攻撃")
    passOppFlash(s2)
    // 不一致: 電王を含まないカードは不可
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 1, targetInstanceId: ura.instanceId }) !== null, "026-e2a不一致: 非電王は不可")
    // 成立: 電王が条件無視で煌臨し、煌臨元ウラタロスが合体
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: ura.instanceId }) === null, "026-e2a/e2b: 煌臨＆合体成立")
    assert(ura.cardId === DENO_CLIMAX && bravesOf(s2.players.p1, ura).some((b) => b.cardId === C026) && (ura.underCards?.length ?? 0) === 0, "026-e2b: 煌臨元から合体済み")
}

console.log("=== 12. CB12-027 キンタロス ［2］ ===")
{
    const s = game("c027-1")
    const kin = put(s, "p1", C027, 1)
    const atk = put(s, "p1", VANILLA, 1)
    assert(!hasHeavyArmorAgainst(kin, ["purple"], s), "027-e2不一致: スピリット状態は重装甲なし")
    s.players.p1.hand = [DENO_CLIMAX]
    s.players.p1.soulCore = { zone: "reserve" }
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "攻撃")
    passOppFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: kin.instanceId }) === null, "027-e1a/e1b: 煌臨＆合体成立")
    assert(bravesOf(s.players.p1, kin).some((b) => b.cardId === C027), "027-e1b: 合体済み")
    assert(hasHeavyArmorAgainst(kin, ["purple"], s) && hasHeavyArmorAgainst(kin, ["white"], s) && hasHeavyArmorAgainst(kin, ["blue"], s), "027-e2: 合体中は重装甲:紫/白/青")
    assert(!hasHeavyArmorAgainst(kin, ["red"], s), "027-e2不一致: 赤には耐性なし")
}

console.log("=== 13. CB12-X04 仮面ライダーゼロワン メタルクラスタホッパー ===")
{
    // e1: メイン【チェンジ】全破棄→相手手札ぶんドロー→ゼロワンと入れ替え・ターン1回同名制限
    const s = game("cx04-1")
    const z01 = put(s, "p1", ZERO_ONE, 3) // ゼロワン・コスト5
    z01.isRested = true
    s.players.p1.hand = [CX04, VANILLA]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB12-X04-e1" }) === null, "X04-e1チェンジ成立")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CX04 && sp.isRested === false), "X04-e1: ゼロワンと回復入れ替え")
    assert(s.players.p1.hand.length === 4, "X04-e1: 相手手札3枚ドロー+戻したゼロワンで手札4枚")
    // 同名2回目は不可(Q14099)
    s.players.p1.hand.push(CX04)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: s.players.p1.hand.length - 1, effectId: "CB12-X04-e1" }) !== null, "X04-e1(Q14099): 同ターン2回目は不可")

    // Q14098: 手札がこのカード1枚だけでも入れ替えられる（ドローなし）
    const s2 = game("cx04-2")
    put(s2, "p1", ZERO_ONE, 1)
    s2.players.p1.hand = [CX04]
    s2.players.p2.hand = [VANILLA, VANILLA]
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB12-X04-e1" }) === null, "X04-e1(Q14098): 手札1枚でも入れ替え成立")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === CX04) && s2.players.p1.hand.length === 1, "X04-e1(Q14098): 0枚破棄なのでドローせずゼロワンのみ手札")

    // e2: Lv2アタック時 自身のコア数以下の相手スピリット/アルティメットからブロックされない
    const s3 = game("cx04-3")
    const me = put(s3, "p1", CX04, 3) // Lv2・コア3
    const opp3 = put(s3, "p2", VANILLA, 3)
    const opp4 = put(s3, "p2", VANILLA, 4)
    toAttack(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: me.instanceId }) === null, "X04 Lv2アタック")
    closeFlash(s3)
    assert(declareBlock(s3, "p2", opp3.instanceId) !== null, "X04-e2: コア3以下はブロック不可")
    assert(declareBlock(s3, "p2", opp4.instanceId) === null, "X04-e2不一致: コア4はブロック可能")
}

console.log("=== 14. CB12-XX01 俺、参上！ モモタロス ===")
{
    // e1: 召喚時 相手バースト1つ破棄
    const s = game("cxx01-1")
    s.players.p1.hand = [CXX01]
    placeBurst(s, "p2", BURST_LIFE)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "XX01召喚成立")
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(BURST_LIFE), "XX01-e1: 相手バースト破棄")

    // e2a(kourinOntoGrant: 仮面) + e2b(soutenCombine) + e3(合体中アタック時ブロック不可)
    const s2 = game("cxx01-2")
    const momo = put(s2, "p1", CXX01, 1)
    const opp = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [DENO_LINER, C012]
    s2.players.p1.soulCore = { zone: "reserve" }
    toAttack(s2)
    // スピリット状態ではブロックされる（e3不一致）
    assert(handleAction(s2, "p1", { type: "attack", instanceId: momo.instanceId }) === null, "モモタロス単体アタック")
    passOppFlash(s2)
    // 仮面でないC012は煌臨不可（e2a不一致）
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 1, targetInstanceId: momo.instanceId }) !== null, "XX01-e2a不一致: 非仮面は不可")
    // 仮面の電王ライナーが煌臨＆モモタロス合体（e2a/e2b）
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: momo.instanceId }) === null, "XX01-e2a/e2b: 煌臨＆合体成立")
    assert(bravesOf(s2.players.p1, momo).some((b) => b.cardId === CXX01), "XX01-e2b: 合体済み")
    closeFlash(s2)
    // 合体中アタックはブロック不可（e3）
    assert(declareBlock(s2, "p2", opp.instanceId) !== null, "XX01-e3: 合体中アタックはブロック不可")
}

console.log("すべてのチェックに合格しました 🎉（part2237）")
