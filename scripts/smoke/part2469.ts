// smoke パート2469（BS55 u14 全10枚・11面：058/060/061/062(A)(B)/064/065/067/X04/X06/X08。TENSEI_PLAN_BS55B/C・BS55_QA）
import {
    assert,
    createGame,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { burstZoneChoiceId, cardFamilies, instHasColor, instanceSymbolCount, symbolUnitsForInstance } from "../../shared/rules"

const C058 = "BS55-058" // モルダバイト・ゴレム
const C060 = "BS55-060" // 時冠の先兵クロノトルーパー
const C061 = "BS55-061" // ロクテン・ゴレム
const C062 = "BS55-062" // WBSレスラー アールシュ
const C062B = "BS55-062_B" // WBSグレートルーキー アールシュ
const C064 = "BS55-064" // 蒼き稲妻 WBSレスラー シュリア
const C065 = "BS55-065" // 時空乱龍パラドラクス
const C067 = "BS55-067" // デストネーション
const CX04 = "BS55-X04" // 五英雄 大守護樹グレート・ボタニカイザー
const CX06 = "BS55-X06" // 五英雄 氷槍の聖女グラフィーラ
const CX08 = "BS55-X08" // 五英雄 WBSゼオフィラス

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000）
const BLUE_BRAVE = "BS10-076" // バズーカ・アームズ（青ブレイヴ・コスト3）
const RED_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤ブレイヴ・コスト3）
const JIKAN_BLUE = "BS55-063" // 時の番犬クロノ・ベロス（青1色・時冠・スピリット）
const TENMA_GW = "SD57-CP01" // 天魔 信長（6色・創界神）
const LAKSHMI = "BS53-X09" // 創界神ラクシュミー（青・創界神・起幻）
const KAITEIKOKU = "BS28-071" // 海帝国の秘宝（青ネクサス・非起幻・手札耐性・青破棄-1）
const WHITE_WORLD = "BS52-TX02" // 白の世界（白・通常ネクサス・起幻）
const GREEN_STONE1 = "BS54-TX03" // 凶虎王の大創界石（緑/白・創界石・起幻・コア3で転醒）
const GREEN_STONE2 = "BS54-063" // 樹魔の創界石（緑・創界石・起幻）
const RED_STONE = "BS54-061" // 竜人の創界石（赤・創界石・起幻）
const ICE_PRINCESS = "BS55-040" // 氷の家令ライサ（白・氷姫）
const SEIOU_WHITE = "BS55-X06" // 五英雄 氷槍の聖女グラフィーラ（白・醒皇・別個体で確認）
const ULTIMATE4 = "BS24-058" // アルティメット・ドラグサウルス（赤アルティメット・コスト4・BP6000/10000）
const ALEX_BURST = "BS52-RV007" // 選ばれし探索者アレックス（セット中一切の効果を受けない）
const HAKUSHO = "BS52-RV008" // 白晶防壁（フラッシュマジック・コスト4）
const IMMUNE_SPIRIT = "BS55-049" // 果物人キウイーバードマン（ソウルコアがあると相手効果耐性）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C058).name === "モルダバイト・ゴレム" && getCard(C058).type === "spirit", "C058")
    assert(getCard(C060).name === "時冠の先兵クロノトルーパー" && getCard(C060).type === "spirit", "C060")
    assert(getCard(C061).name === "ロクテン・ゴレム" && getCard(C061).type === "spirit", "C061")
    assert(getCard(C062).name === "WBSレスラー アールシュ" && getCard(C062).type === "spirit", "C062")
    assert(getCard(C062B).name === "WBSグレートルーキー アールシュ" && getCard(C062B).type === "spirit", "C062B")
    assert(getCard(C064).name === "蒼き稲妻 WBSレスラー シュリア" && getCard(C064).type === "spirit", "C064")
    assert(getCard(C065).name === "時空乱龍パラドラクス" && getCard(C065).type === "spirit", "C065")
    assert(getCard(C067).name === "デストネーション" && getCard(C067).type === "magic", "C067")
    assert(getCard(CX04).name === "五英雄 大守護樹グレート・ボタニカイザー" && getCard(CX04).type === "spirit", "CX04")
    assert(getCard(CX06).name === "五英雄 氷槍の聖女グラフィーラ" && getCard(CX06).type === "spirit", "CX06")
    assert(getCard(CX08).name === "五英雄 WBSゼオフィラス" && getCard(CX08).type === "spirit", "CX08")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(BLUE_BRAVE).type === "brave" && getCard(BLUE_BRAVE).colors.includes("blue"), "BLUE_BRAVE")
    assert(getCard(RED_BRAVE).type === "brave" && getCard(RED_BRAVE).colors.includes("red"), "RED_BRAVE")
    assert(getCard(JIKAN_BLUE).family.includes("時冠") && getCard(JIKAN_BLUE).colors.length === 1 && getCard(JIKAN_BLUE).colors[0] === "blue", "JIKAN_BLUE")
    assert(getCard(TENMA_GW).name.includes("天魔") && getCard(TENMA_GW).nexusKind === "grandwalker", "TENMA_GW")
    assert(getCard(LAKSHMI).name === "創界神ラクシュミー" && getCard(LAKSHMI).nexusKind === "grandwalker", "LAKSHMI")
    assert(getCard(KAITEIKOKU).name === "海帝国の秘宝" && !getCard(KAITEIKOKU).family.includes("起幻"), "KAITEIKOKU")
    assert(getCard(WHITE_WORLD).nexusKind === "normal" && getCard(WHITE_WORLD).family.includes("起幻"), "WHITE_WORLD")
    assert(getCard(GREEN_STONE1).nexusKind === "creationStone" && getCard(GREEN_STONE1).colors.includes("green"), "GREEN_STONE1")
    assert(getCard(GREEN_STONE2).nexusKind === "creationStone" && getCard(GREEN_STONE2).colors.includes("green"), "GREEN_STONE2")
    assert(getCard(RED_STONE).nexusKind === "creationStone" && !getCard(RED_STONE).colors.includes("green"), "RED_STONE")
    assert(getCard(ICE_PRINCESS).family.includes("氷姫") && getCard(ICE_PRINCESS).colors.includes("white"), "ICE_PRINCESS")
    assert(getCard(SEIOU_WHITE).family.includes("醒皇") && getCard(SEIOU_WHITE).colors.includes("white"), "SEIOU_WHITE")
    assert(getCard(ULTIMATE4).type === "ultimate" && getCard(ULTIMATE4).cost === 4, "ULTIMATE4")
    assert(getCard(ALEX_BURST).effects.some((e) => e.kind === "burstSetImmunity"), "ALEX_BURST")
    assert(getCard(HAKUSHO).type === "magic", "HAKUSHO")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function drainFlashToBlockOrLife(s: GameState): void {
    while (s.phase === "attack" && s.isFlashTiming && s.pendingChoice === null) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `pass failed: ${err}`)
    }
}

console.log("=== 1. BS55-058 モルダバイト・ゴレム（e1: 青ブレイヴ召喚・Q8681同名ターン1 / e2: Lv2耐性・Q8682消滅とバトル不可） ===")
{
    // e1 動く＋Q8681（2体並んでも同名ターン1で1体しか増えない）
    const s = game("c058-e1")
    const g1 = putOnField(s, "p1", C058, 1)
    const g2 = putOnField(s, "p1", C058, 1)
    s.players.p1.hand = [RED_BRAVE, BLUE_BRAVE, BLUE_BRAVE]
    // 赤ブレイヴでは増えない
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "赤ブレイヴ召喚")
    assert(g1.cores === 1 && g2.cores === 1, "赤ブレイヴではコアは増えない")
    // 1体目の青ブレイヴ召喚で同名ターン1が1回だけ増える（g1のみ+1、g2は増えない）
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "青ブレイヴ1体目召喚")
    assert(g1.cores + g2.cores === 3, `Q8681: 2体並んでも合計+1個のみ (got ${g1.cores}+${g2.cores})`)
    // 2体目の青ブレイヴ召喚ではもう増えない
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "青ブレイヴ2体目召喚")
    assert(g1.cores + g2.cores === 3, "同ターン2体目の青ブレイヴでも増えない")

    // e2 動く（Lv2が相手の効果で破壊・デッキバウンスされると疲労で残る）
    const s2 = game("c058-e2-stay")
    const gLv2 = putOnField(s2, "p1", C058, 3) // Lv2は3コア
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, gLv2.instanceId, ["red"], "magic")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === gLv2.instanceId && sp.isRested), "Lv2相手効果破壊で疲労して残る")
    // 相手効果の手札戻しでも疲労で残る
    gLv2.isRested = false
    resolveAction(s2, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } }, gLv2.instanceId, ["white"], "magic")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === gLv2.instanceId && sp.isRested), "Q8682: 相手効果手札戻しでも疲労して残る")

    // e2 動かない（Lv1は残らない・Q8682消滅は残らない・バトル破壊は残らない）
    const s3 = game("c058-e2-no")
    const gLv1 = putOnField(s3, "p1", C058, 1)
    resolveAction(s3, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, gLv1.instanceId, ["red"], "magic")
    assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === gLv1.instanceId), "Lv1は残らない")

    const gVanish = putOnField(s3, "p1", C058, 3)
    resolveAction(s3, "p2", null, { type: "removeCores", from: ["spirit"], count: 3, to: "reserve", filter: { kinds: ["spirit"] } }, gVanish.instanceId, ["purple"], "magic")
    assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === gVanish.instanceId), "Q8682: 相手効果の消滅では残らない")

    const gBattle = putOnField(s3, "p1", C058, 3) // BP6000
    const blockerBig = putOnField(s3, "p2", CX04, 1) // BP10000
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "バトル検証: アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: gBattle.instanceId }) === null, "バトル検証: アタック")
    drainFlashToBlockOrLife(s3)
    assert(handleAction(s3, "p2", { type: "block", instanceId: blockerBig.instanceId }) === null, "バトル検証: ブロック")
    drainFlashToBlockOrLife(s3)
    assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === gBattle.instanceId), "バトル破壊では残らない")
}

console.log("=== 2. BS55-060 時冠の先兵クロノトルーパー（e1a/e1b: 召喚/アタック時3枚オープン・青1色時冠 / e2: Lv2相手破壊ボイド1） ===")
{
    // e1a 動く＋同ターンアタック e1b はターン1共有で不発
    const s = game("c060-e1a")
    s.players.p1.hand = [C060]
    // デッキの上3枚：青1色時冠(JIKAN_BLUE)、非時冠青(C058)、赤(VANILLA)
    s.players.p1.deck = [JIKAN_BLUE, C058, VANILLA, ...s.players.p1.deck]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "C060召喚")
    assert(s.players.p1.hand.includes(JIKAN_BLUE), "e1a: 青1色「時冠」を手札に加える")
    assert(s.players.p1.trashCards.includes(C058) && s.players.p1.trashCards.includes(VANILLA), "e1a: 残りは破棄")
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === C060)!
    const deckBeforeAtk = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "同ターンアタック")
    assert(s.players.p1.deck.length === deckBeforeAtk, "e1a使用後は同ターンe1bは不発（ターン1共有）")

    // e1b 動く（アタック時単独）
    const s2 = game("c060-e1b")
    const sp2 = putOnField(s2, "p1", C060, 1)
    s2.players.p1.deck = [JIKAN_BLUE, VANILLA, VANILLA, ...s2.players.p1.deck]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "e1bアタック")
    assert(s2.players.p1.hand.includes(JIKAN_BLUE), "e1b: アタック時に青1色「時冠」を手札に加える")

    // e2 動く（Lv2相手破壊でリザーブ+1）・動かない（Lv1破壊・自分効果破壊）
    const s3 = game("c060-e2")
    const spLv2 = putOnField(s3, "p1", C060, 3) // Lv2は3コア
    const res0 = s3.players.p1.reserve
    resolveAction(s3, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, spLv2.instanceId, ["red"], "magic")
    // 破壊で3コアがリザーブへ戻り、さらにe2でボイドからリザーブへ+1（計+4）
    assert(s3.players.p1.reserve === res0 + 4, `e2: Lv2相手破壊で元の3コア+ボイド1 (got +${s3.players.p1.reserve - res0})`)

    const spLv1 = putOnField(s3, "p1", C060, 1)
    const res1 = s3.players.p1.reserve
    resolveAction(s3, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, spLv1.instanceId, ["red"], "magic")
    assert(s3.players.p1.reserve === res1 + 1, "e2: Lv1ではボイドから増えない（元の1コアのみ）")

    const spOwn = putOnField(s3, "p1", C060, 3)
    const res2 = s3.players.p1.reserve
    resolveAction(s3, "p1", null, { type: "destroy", side: "own", count: 1, filter: { kinds: ["spirit"] } }, spOwn.instanceId, ["red"], "magic")
    assert(s3.players.p1.reserve === res2 + 3, "e2: 自分の効果の破壊ではボイドから増えない（元の3コアのみ）")
}

console.log("=== 3. BS55-061 ロクテン・ゴレム（e1: 2ドロー1破棄 / e2: 赤扱い / e3a/e3b: Lv2天魔創界神配置） ===")
{
    // e1 + e2
    const s = game("c061-e1e2")
    s.players.p1.hand = [C061]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "C061召喚(Lv2)")
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.length === 1, "e1: 2ドロー1破棄")
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === C061)!
    sp.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    assert(instHasColor(sp, "red") && instHasColor(sp, "blue"), "e2: フィールドで赤としても扱う")
    assert(symbolUnitsForInstance(sp).some((u) => u.includes("red")), "e2: シンボルも赤として扱う")

    // e3a アタック時（Lv2）
    s.players.p1.trashCards = [TENMA_GW, LAKSHMI]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "C061アタック")
    assert(s.players.p1.field.grandwalkers.some((gw) => gw.cardId === TENMA_GW), "e3a: トラッシュから天魔創界神をノーコスト配置")
    assert(!s.players.p1.field.grandwalkers.some((gw) => gw.cardId === LAKSHMI), "e3a: 非天魔の創界神は配置しない")

    // e3b 破壊時（Lv2）・Lv1では不発
    const s2 = game("c061-e3b")
    const spLv2 = putOnField(s2, "p1", C061, 3)
    s2.players.p1.trashCards = [TENMA_GW]
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, spLv2.instanceId, ["red"], "magic")
    assert(s2.players.p1.field.grandwalkers.some((gw) => gw.cardId === TENMA_GW), "e3b: Lv2破壊時に天魔創界神を配置")

    const s3 = game("c061-e3-lv1")
    const spLv1 = putOnField(s3, "p1", C061, 1)
    s3.players.p1.trashCards = [TENMA_GW]
    resolveAction(s3, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, spLv1.instanceId, ["red"], "magic")
    assert(s3.players.p1.field.grandwalkers.length === 0, "e3b: Lv1破壊時は不発")
}

console.log("=== 4. BS55-062(A)/(B) WBSレスラー アールシュ（e1: Q8687手元 / e2: コスト4以下破壊+2コア / 転醒Q8685-8686 / B-e1a/e1b Q8688-8689 / B-e2シンボル+1） ===")
{
    // (A) e1 Q8687: WBS効果で手札破棄→手元に表向き
    const s = game("c062-e1")
    const wbs = putOnField(s, "p1", C064, 1)
    s.players.p1.hand = [C062]
    resolveAction(s, "p1", wbs, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["blue"], "spirit")
    assert(s.players.p1.tegamoto.includes(C062), "Q8687: WBSスピリット効果の破棄で手元に表向きに置ける")

    // 非WBS効果の破棄ではトラッシュへ
    const sNo = game("c062-e1-no")
    const nonWbs = putOnField(sNo, "p1", C061, 1)
    sNo.players.p1.hand = [C062]
    resolveAction(sNo, "p1", nonWbs, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["blue"], "spirit")
    assert(sNo.players.p1.trashCards.includes(C062) && sNo.players.p1.tegamoto.length === 0, "非WBS効果では手元に置けない")

    // (A) e2 動く（コスト4以下破壊→+2コア）＆動かない（コスト5以上のみ→0コア）
    const s2 = game("c062-e2")
    const oppSmall = putOnField(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [C062]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "C062召喚")
    const me062 = s2.players.p1.field.spirits.find((x) => x.cardId === C062)!
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppSmall.instanceId), "e2: コスト4以下を破壊")
    assert(me062.cores === 3, `e2: 破壊したらボイドから+2コア (got ${me062.cores})`)

    const s2No = game("c062-e2-no")
    putOnField(s2No, "p2", C065, 1) // コスト7
    s2No.players.p1.hand = [C062]
    assert(handleAction(s2No, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "C062召喚(対象なし)")
    const me062No = s2No.players.p1.field.spirits.find((x) => x.cardId === C062)!
    assert(me062No.cores === 1, "e2: 破壊できなければコアは増えない")

    // (A) 転醒（Q8685・Q8686）→ (B) e1a（転醒時2ドロー＋WBS重み破棄Q8688）→ (B) e2（アタック中WBSとラクシュミーに青シンボル+1）
    const s3 = game("c062-rebirth", true)
    const arsh = putOnField(s3, "p1", C062, 3) // Lv2
    const allyWbs = putOnField(s3, "p1", C064, 1)
    const gwLakshmi = putOnField(s3, "p1", LAKSHMI, 1)
    s3.players.p1.hand = [C064, VANILLA] // WBSスピリット1枚＋非WBS1枚
    s3.players.p1.deck = [VANILLA, VANILLA, ...s3.players.p1.deck]
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: arsh.instanceId }) === null, "Lv2アタックで転醒確認")
    assert(s3.pendingChoice !== null && (s3.pendingChoice.options?.length ?? 0) >= 2, "転醒の任意確認")
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![0]! }) === null, "転醒を実行")
    assert(arsh.cardId === C062B && s3.players.p1.count === 1 && arsh.cores === 3, "Q8685/Q8686: 転醒成功・カウント+1・コア移動なし")
    // (B) e1a の重み付き破棄選択（手札は [C064, VANILLA, VANILLA, VANILLA]）
    // Q8688: WBSスピリット(index 0)を選ぶと重み2で即完了（2枚目は選べない）
    assert(s3.pendingChoice !== null && s3.pendingChoice.kind !== "target", "B-e1a: 手札破棄選択")
    const handBeforeDiscard = s3.players.p1.hand.length
    assert(handleAction(s3, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "Q8688: WBSスピリット1枚を破棄")
    // C064-e1（WBS効果で破棄されたら手元へ）の確認が出たら断る
    if (s3.pendingChoice?.options && s3.pendingChoice.options.length >= 2) {
        assert(handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice.options[1]! }) === null, "C064-e1を断る")
    }
    assert(s3.pendingChoice === null && s3.players.p1.hand.length === handBeforeDiscard - 1, `Q8688: WBS1枚で破棄完了 (pending=${s3.pendingChoice?.kind}, len=${s3.players.p1.hand.length})`)
    // (B) e2: Lv2アタックステップ中、WBSスピリットと創界神ラクシュミーに青シンボル+1
    refreshLevelAsOverrides(s3)
    assert(instanceSymbolCount(arsh) === 2, `B-e2: 自身(WBS)シンボル2 (got ${instanceSymbolCount(arsh)})`)
    assert(instanceSymbolCount(allyWbs) === 2, `B-e2: 味方WBSシンボル2 (got ${instanceSymbolCount(allyWbs)})`)
    assert(instanceSymbolCount(gwLakshmi) === 2, `B-e2: 創界神ラクシュミー(神1+青1)シンボル2 (got ${instanceSymbolCount(gwLakshmi)})`)

    // (B) e1b + Q8689（海帝国の秘宝Lv2で破棄枚数-1 → WBSは候補から外れ、非WBS1枚のみ破棄；手札がWBSのみなら0枚破棄）
    const s4 = game("c062b-q8689", true)
    const arshB = putOnField(s4, "p1", C062B, 3)
    putOnField(s4, "p1", KAITEIKOKU, 2) // Lv2: 青スピリット効果の破棄-1
    s4.players.p1.hand = [C064] // WBSのみ
    s4.players.p1.deck = [C064, C064, ...s4.players.p1.deck] // 2ドローしてもWBSのみ
    assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: arshB.instanceId }) === null, "B-e1bアタック")
    // 破棄枚数1になったので重み2のWBSスピリットは破棄不可 → 0枚破棄で完了
    assert(s4.pendingChoice === null && s4.players.p1.hand.length === 3, "Q8689: 破棄-1で手札がWBSのみなら0枚破棄")

    // (A) 転醒不可（カウント4以上）
    const s5 = game("c062-no-rebirth", true)
    s5.players.p1.count = 4
    const arshNo = putOnField(s5, "p1", C062, 3)
    assert(handleAction(s5, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s5, "p1", { type: "attack", instanceId: arshNo.instanceId }) === null, "カウント4でアタック")
    assert(arshNo.cardId === C062 && s5.pendingChoice === null, "カウント4では転醒できない")
}

console.log("=== 5. BS55-064 蒼き稲妻 WBSレスラー シュリア（e1: Q8694手元 / e2: コスト6以下S/U破壊 / e3a/e3b: Lv2手元WBS固定1召喚） ===")
{
    // e1 Q8694
    const s = game("c064-e1")
    const gw = putOnField(s, "p1", LAKSHMI, 1)
    s.players.p1.hand = [C064]
    resolveAction(s, "p1", gw, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["blue"], "nexus")
    assert(s.players.p1.tegamoto.includes(C064), "Q8694: ラクシュミー効果の破棄で手元へ")

    // e2 動く（コスト4アルティメット破壊）＆動かない（コスト7スピリット）
    const s2 = game("c064-e2")
    const oppUlt = putOnField(s2, "p2", ULTIMATE4, 1)
    const oppBig = putOnField(s2, "p2", C065, 1) // コスト7
    s2.players.p1.hand = [C064]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "C064召喚")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppUlt.instanceId), "e2: コスト6以下のアルティメットを破壊")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === oppBig.instanceId), "e2: コスト7は破壊されない")

    // e3a アタック時（Lv2: 3コア）で手元のWBSを固定1コスト召喚
    const shuria = s2.players.p1.field.spirits.find((x) => x.cardId === C064)!
    shuria.cores = 3
    s2.players.p1.tegamoto = [C062]
    const resBefore = s2.players.p1.reserve
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: shuria.instanceId }) === null, "e3aアタック")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === C062), "e3a: 手元からWBSスピリットを召喚")
    // コスト1＋召喚コア1＝2コア消費
    assert(s2.players.p1.reserve <= resBefore - 1, "e3a: 1コスト支払い")

    // e3b 破壊時（Lv2: 3コア）
    const s3 = game("c064-e3b")
    const shuria2 = putOnField(s3, "p1", C064, 3)
    s3.players.p1.tegamoto = [C062]
    resolveAction(s3, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, shuria2.instanceId, ["red"], "magic")
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === C062), "e3b: Lv2破壊時に手元WBSを召喚")
}

console.log("=== 6. BS55-065 時空乱龍パラドラクス（e1: AuraCounter.opponentNexuses通常/創界神/創界石 / e2a/e2b / e3 / e4 Q8695） ===")
{
    // e1: 相手ネクサスなし→7、非起幻→7、起幻通常→4、起幻創界神→4、起幻創界石→4
    const s = game("c065-e1")
    assert(effectiveCost(s, "p1", getCard(C065)) === 7, "相手ネクサスなしはコスト7")
    putOnField(s, "p2", KAITEIKOKU, 1) // 非起幻
    assert(effectiveCost(s, "p1", getCard(C065)) === 7, "非起幻ネクサスのみならコスト7")

    const sNorm = game("c065-e1-norm")
    putOnField(sNorm, "p2", WHITE_WORLD, 1) // 起幻・通常ネクサス
    assert(effectiveCost(sNorm, "p1", getCard(C065)) === 4, "起幻・通常ネクサスでコスト4")

    const sGw = game("c065-e1-gw")
    putOnField(sGw, "p2", LAKSHMI, 1) // 起幻・創界神
    assert(effectiveCost(sGw, "p1", getCard(C065)) === 4, "起幻・創界神ネクサスでコスト4")

    const sStone = game("c065-e1-stone")
    putOnField(sStone, "p2", GREEN_STONE1, 1) // 起幻・創界石
    assert(effectiveCost(sStone, "p1", getCard(C065)) === 4, "起幻・創界石ネクサスでコスト4")

    // e2a 召喚時 ＋ e3 相手ネクサス耐性 ＋ e2b/e4 アタック時（Q8695: 相手ネクサスなし→自分ネクサスを必ず破壊＋ターン1回復）
    const s2 = game("c065-e2e3e4")
    const oppUlt = putOnField(s2, "p2", ULTIMATE4, 1)
    const oppSp2 = putOnField(s2, "p2", VANILLA, 1)
    const ownNex1 = putOnField(s2, "p1", KAITEIKOKU, 1)
    const ownNex2 = putOnField(s2, "p1", KAITEIKOKU, 1)
    s2.players.p1.hand = [C065]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "C065召喚(Lv2)")
    assert(s2.players.p2.field.spirits.length === 1, "e2a: 召喚時にコスト6以下1体破壊")
    const para = s2.players.p1.field.spirits.find((x) => x.cardId === C065)!
    para.cores = 2 // Lv2
    // e3: 相手ネクサス効果の破壊を受けない
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, para.instanceId, ["red"], "nexus")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === para.instanceId), "e3: 相手ネクサスの効果を受けない")
    // e2b + e4 (Q8695): 相手ネクサスがないので自分のネクサスを破壊し、ターン1で回復する
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: para.instanceId }) === null, "C065 1回目アタック")
    assert(s2.players.p2.field.spirits.length === 0, "e2b: アタック時に残り1体を破壊")
    assert(s2.players.p1.field.nexuses.length === 1, `Q8695: 相手ネクサスなしなので自分ネクサス1つを破壊 (remaining ${s2.players.p1.field.nexuses.length})`)
    assert(!para.isRested, "e4: ターン1回復")
    // バトル終了後、同ターン2回目アタック：自分ネクサスもう1つ破壊するが回復はターン1済みで不発
    drainFlashToBlockOrLife(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "1回目ライフ受け")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: para.instanceId }) === null, "C065 2回目アタック")
    assert(s2.players.p1.field.nexuses.length === 0, "e4: 2回目アタックでもネクサス破壊は強制")
    assert(para.isRested, "e4: 2回目アタックはターン1済みで回復しない")
    void oppUlt
    void oppSp2
    void ownNex1
    void ownNex2
}

console.log("=== 7. BS55-067 デストネーション（e1: 場外でも起幻 / e2: カウント0はBP7000以下S2体・カウント1以上はBP12000以下S/U2体） ===")
{
    const s = game("c067")
    assert(cardFamilies(s, "p1", getCard(C067)).includes("起幻"), "e1: 場外でも系統「起幻」を持つ")
    // カウント0：BP1000スピリットは破壊、BP6000アルティメットは破壊されない
    const spLow = putOnField(s, "p2", VANILLA, 1) // BP1000
    const ult6k = putOnField(s, "p2", ULTIMATE4, 1) // BP6000 ultimate
    s.players.p1.hand = [C067]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "カウント0でフラッシュ使用")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === spLow.instanceId), "カウント0: BP7000以下スピリット破壊")
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === ult6k.instanceId), "カウント0: アルティメットは対象外")

    // カウント1以上：BP10000アルティメット＋スピリット2体を破壊
    const s2 = game("c067-c1")
    s2.players.p1.count = 1
    const ult10k = putOnField(s2, "p2", ULTIMATE4, 3) // BP10000 ultimate
    const sp2 = putOnField(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [C067]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "カウント1でフラッシュ使用")
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.field.ultimates.length === 0, "カウント1以上: BP12000以下スピリット/アルティメット2体破壊")
    void ult10k
    void sp2
}

console.log("=== 8. BS55-X04 大守護樹グレート・ボタニカイザー（e1: 緑創界石最大3つに1個ずつ同時配置 / e2: 重疲労・Q8710/8711貫通・ターン1ライフ＆回復） ===")
{
    // e1 interactive: 緑創界石4つ＋赤創界石1つ → 赤は候補外・同じ石は2回選べない・3つ選んで同時配置
    const s = game("cx04-e1-pick3", true)
    const gStoneA = putOnField(s, "p1", GREEN_STONE1, 2) // 3個で転醒
    const gStoneB = putOnField(s, "p1", GREEN_STONE1, 2) // 3個で転醒
    const gStoneC = putOnField(s, "p1", GREEN_STONE1, 0)
    const gStoneD = putOnField(s, "p1", GREEN_STONE1, 0)
    const rStone = putOnField(s, "p1", RED_STONE, 0)
    s.players.p1.hand = [CX04]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "X04召喚")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional === true, "e1: 1つ目の選択（任意）")
    assert(!s.pendingChoice!.candidates.includes(rStone.instanceId), "e1: 赤の創界石は候補外")
    assert(s.pendingChoice!.candidates.length === 4, "e1: 緑の創界石4つが候補")
    // 1つ目(gStoneA)選択→まだコアは置かれない（同時配置）・gStoneAは2つ目の候補から外れる
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gStoneA.instanceId }) === null, "1つ目選択")
    assert(gStoneA.cores === 2, "同時配置: 1つ目選択時点ではまだコアを置かない")
    assert(s.pendingChoice?.kind === "target" && !s.pendingChoice.candidates.includes(gStoneA.instanceId), "同じ創界石は2回選べない")
    // 2つ目(gStoneB)選択→まだコアは置かれない
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gStoneB.instanceId }) === null, "2つ目選択")
    assert(gStoneA.cores === 2 && gStoneB.cores === 2, "同時配置: 2つ目選択時点でもまだ置かない")
    // 3つ目(gStoneC)選択→3つに同時に+1コアされ、gStoneA/gStoneBの転醒確認が出る
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gStoneC.instanceId }) === null, "3つ目選択")
    assert(gStoneA.cores === 3 && gStoneB.cores === 3 && gStoneC.cores === 1 && gStoneD.cores === 0, "同時配置完了: 選んだ3つに1個ずつ")
    assert(s.pendingChoice !== null, "置き終わった後に《転醒》確認が発火")

    // e1 interactive: 少なく置く（1つ選んで2つ目でスキップ）・0個置く（1つ目でスキップ）
    const sLess = game("cx04-e1-less", true)
    const gs1 = putOnField(sLess, "p1", GREEN_STONE1, 0)
    const gs2 = putOnField(sLess, "p1", GREEN_STONE1, 0)
    sLess.players.p1.hand = [CX04]
    assert(handleAction(sLess, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "X04召喚(少なく置く)")
    assert(handleAction(sLess, "p1", { type: "resolveChoice", instanceId: gs1.instanceId }) === null, "1つ目選択")
    assert(handleAction(sLess, "p1", { type: "resolveChoice" }) === null, "2つ目をスキップで確定")
    assert(gs1.cores === 1 && gs2.cores === 0 && sLess.pendingChoice === null, "1つだけ選んでスキップすると1つにだけ置かれる")

    const sZero = game("cx04-e1-zero", true)
    const gz1 = putOnField(sZero, "p1", GREEN_STONE1, 0)
    sZero.players.p1.hand = [CX04]
    assert(handleAction(sZero, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "X04召喚(置かない)")
    assert(handleAction(sZero, "p1", { type: "resolveChoice" }) === null, "1つ目をスキップ")
    assert(gz1.cores === 0 && sZero.pendingChoice === null, "0個スキップで置かずに完了")

    // e2: カウント1（耐性持ちを重疲労できずライフ減・回復も不発） vs カウント2（Q8710/Q8711耐性貫通→重疲労＋ライフ-1＋回復、2回目アタックは重疲労のみ）
    const sNoPierce = game("cx04-e2-nopierce")
    sNoPierce.players.p1.count = 1
    const bot1 = putOnField(sNoPierce, "p1", CX04, 3) // Lv2
    const imm1 = putOnField(sNoPierce, "p2", IMMUNE_SPIRIT, 1)
    imm1.soulCoreOn = true
    sNoPierce.players.p2.soulCore = { zone: "instance", instanceId: imm1.instanceId }
    refreshLevelAsOverrides(sNoPierce)
    assert(handleAction(sNoPierce, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sNoPierce, "p1", { type: "attack", instanceId: bot1.instanceId }) === null, "カウント1アタック")
    assert(!imm1.heavyRested && sNoPierce.players.p2.life === 5 && bot1.isRested, "カウント1: 耐性持ちは重疲労せず、ライフ減・回復も不発")

    const sPierce = game("cx04-e2-pierce")
    sPierce.players.p1.count = 2
    const bot2 = putOnField(sPierce, "p1", CX04, 3) // Lv2
    const imm2 = putOnField(sPierce, "p2", IMMUNE_SPIRIT, 1)
    imm2.soulCoreOn = true
    sPierce.players.p2.soulCore = { zone: "instance", instanceId: imm2.instanceId }
    const ultOpp = putOnField(sPierce, "p2", ULTIMATE4, 1)
    refreshLevelAsOverrides(sPierce)
    assert(handleAction(sPierce, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sPierce, "p1", { type: "attack", instanceId: bot2.instanceId }) === null, "カウント2・1回目アタック")
    assert(Boolean(imm2.heavyRested || ultOpp.heavyRested) && sPierce.players.p2.life === 4 && !bot2.isRested, "Q8710/Q8711: カウント2で耐性貫通重疲労＋相手ライフ-1＋自身回復")
    // 同ターン2回目アタック：重疲労はできるがライフ減と回復はターン1済みで不発
    drainFlashToBlockOrLife(sPierce)
    assert(handleAction(sPierce, "p2", { type: "takeLife" }) === null, "ライフ受け")
    const lifeBefore2 = sPierce.players.p2.life
    assert(handleAction(sPierce, "p1", { type: "attack", instanceId: bot2.instanceId }) === null, "カウント2・2回目アタック")
    assert(sPierce.players.p2.life === lifeBefore2 && bot2.isRested, "e2: 2回目アタックはターン1済みでライフ減・回復は不発")
}

console.log("=== 9. BS55-X06 氷槍の聖女グラフィーラ（e1a/e1b: スピリット/バースト一体選択・Q8719-8720 / e2: 氷姫・醒皇シンボル+1 / e3: Lv3マジック課税・Q8721） ===")
{
    // e1a interactive: 相手スピリット＋セット中バーストが1つの候補一覧に出る・バーストは裏向き(burstZoneChoiceId)でカードID非露出・戻すときに公開ログ(Q8720)
    const s = game("cx06-e1a-burst", true)
    const graf = putOnField(s, "p1", CX06, 2) // Lv2
    putOnField(s, "p1", ICE_PRINCESS, 1)
    putOnField(s, "p1", SEIOU_WHITE, 1)
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    placeBurst(s, "p2", HAKUSHO)
    // e2: 非アタック時はシンボル1
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(graf) === 1, "e2: 非アタック時は追加シンボルなし")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: graf.instanceId }) === null, "X06アタック")
    // e2: アタック中は他の白「氷姫」「醒皇」2体分でシンボル+2 → 合計3
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(graf) === 3, `e2: アタック中は白氷姫/醒皇2体分でシンボル3 (got ${instanceSymbolCount(graf)})`)
    // e1a: 1つの候補一覧に oppSp と burstZoneChoiceId("p2") が両方入り、HAKUSHO は入らない
    const bId = burstZoneChoiceId("p2")
    assert(s.pendingChoice !== null, "e1a: ターゲット選択")
    assert(s.pendingChoice!.candidates.includes(oppSp.instanceId) && s.pendingChoice!.candidates.includes(bId), "e1a: スピリットとセット中バーストが1つの候補一覧にある")
    assert(!s.pendingChoice!.candidates.includes(HAKUSHO), "裏向きのまま選択（カードIDは候補に出ない）")
    const logLenBefore = s.log.length
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: bId }) === null, "バーストを選択してデッキの下へ")
    assert(s.players.p2.burst === null && s.players.p2.deck[s.players.p2.deck.length - 1] === HAKUSHO, "セット中バーストが相手デッキの下へ戻った")
    const newLogs = s.log.slice(logLenBefore).join("\n")
    assert(newLogs.includes("白晶防壁") && newLogs.includes("公開"), `Q8720: 戻すときに公開ログが出る (got: ${newLogs})`)

    // e1a: カウント1では効果を受けないバースト(ALEX_BURST)は候補外、カウント2では貫通して候補に入りデッキ下へ
    const sImm = game("cx06-e1a-imm", true)
    sImm.players.p1.count = 1
    const graf1 = putOnField(sImm, "p1", CX06, 1)
    placeBurst(sImm, "p2", ALEX_BURST)
    assert(handleAction(sImm, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sImm, "p1", { type: "attack", instanceId: graf1.instanceId }) === null, "カウント1アタック")
    assert(sImm.pendingChoice === null && sImm.players.p2.burst === ALEX_BURST, "カウント1: 効果を受けないバーストは候補から外れ残る")

    const sPierce = game("cx06-e1a-pierce", true)
    sPierce.players.p1.count = 2
    const graf2 = putOnField(sPierce, "p1", CX06, 1)
    putOnField(sPierce, "p2", VANILLA, 1) // 2候補にしてpendingChoiceで確認
    placeBurst(sPierce, "p2", ALEX_BURST)
    assert(handleAction(sPierce, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sPierce, "p1", { type: "attack", instanceId: graf2.instanceId }) === null, "カウント2アタック")
    assert(Boolean(sPierce.pendingChoice?.candidates.includes(burstZoneChoiceId("p2"))), "カウント2: 効果を受けないバーストを貫通して候補に含める")
    assert(handleAction(sPierce, "p1", { type: "resolveChoice", instanceId: burstZoneChoiceId("p2") }) === null, "耐性バーストを戻す")
    assert(sPierce.players.p2.burst === null && sPierce.players.p2.deck[sPierce.players.p2.deck.length - 1] === ALEX_BURST, "カウント2: 耐性バーストもデッキの下へ戻った")

    // e1b: ブロック時にもスピリットをデッキの下へ戻せる
    const sBlk = game("cx06-e1b")
    const atkOpp = putOnField(sBlk, "p1", VANILLA, 1)
    const grafBlk = putOnField(sBlk, "p2", CX06, 1)
    const oppOther = putOnField(sBlk, "p1", VANILLA, 2) // BP3000の方が自動で選ばれる
    assert(handleAction(sBlk, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sBlk, "p1", { type: "attack", instanceId: atkOpp.instanceId }) === null, "相手アタック")
    drainFlashToBlockOrLife(sBlk)
    assert(handleAction(sBlk, "p2", { type: "block", instanceId: grafBlk.instanceId }) === null, "X06ブロック")
    assert(sBlk.players.p1.field.spirits.length === 1, "e1b: ブロック時に相手スピリット1体をデッキの下へ戻す")
    void oppOther

    // e3: Lv3『お互いのアタックステップ』相手のマジック使用に自分スピリット1体をデッキ下に戻す課税（0体なら使用不可・Q8721手札耐性で免除）
    const sTax = game("cx06-e3-tax")
    const grafLv3 = putOnField(sTax, "p1", CX06, 4) // Lv3は4コア
    const p2Sp = putOnField(sTax, "p2", VANILLA, 1)
    sTax.players.p2.hand = [HAKUSHO]
    assert(handleAction(sTax, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sTax, "p1", { type: "attack", instanceId: grafLv3.instanceId }) === null, "アタックでフラッシュ発生")
    // e1a が p2Sp を戻したので p2 はスピリット0体 → 課税が払えずマジック使用不可
    assert(sTax.players.p2.field.spirits.length === 0, "p2のスピリットは0体")
    assert(sTax.isFlashTiming && sTax.priorityPlayer === "p2", "p2のフラッシュ権")
    assert(handleAction(sTax, "p2", { type: "castMagic", handIndex: 0 }) !== null, "e3: 自分のスピリット0体では課税を払えずマジック使用不可")
    // p2にスピリットを1体置けば使用でき、使用時にそのスピリットがデッキの下へ戻る
    const p2TaxFodder = putOnField(sTax, "p2", VANILLA, 1)
    assert(handleAction(sTax, "p2", { type: "castMagic", handIndex: 0 }) === null, "課税を払って白晶防壁使用")
    assert(!sTax.players.p2.field.spirits.some((x) => x.instanceId === p2TaxFodder.instanceId), "e3: 課税で自分のスピリットがデッキの下へ戻った")
    void p2Sp

    // Q8721: 相手に海帝国の秘宝（手札は相手の効果を受けない）があればスピリット0体でもマジック使用可能
    const sQ8721 = game("cx06-q8721")
    const grafQ = putOnField(sQ8721, "p1", CX06, 4)
    putOnField(sQ8721, "p1", VANILLA, 1) // デストネーションの破壊対象
    putOnField(sQ8721, "p2", KAITEIKOKU, 1) // 手札耐性
    sQ8721.players.p2.hand = [C067]
    assert(handleAction(sQ8721, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sQ8721, "p1", { type: "attack", instanceId: grafQ.instanceId }) === null, "アタック")
    const q8721Err = handleAction(sQ8721, "p2", { type: "castMagic", handIndex: 0 })
    assert(q8721Err === null, `Q8721: 相手の手札が効果を受けないなら課税なしでマジック使用可能 (err=${q8721Err})`)
}

console.log("=== 10. BS55-X08 五英雄 WBSゼオフィラス（e1: WBS破壊/消滅で手札ノーコスト召喚 / e2a/e2b: 同名ターン1・Q8724 / e3: 最高コスト破壊・Q8725-8726） ===")
{
    // e1: 相手によるWBSスピリット破壊で手札からノーコスト召喚（＋e2a召喚時2ドロー1破棄）
    const s = game("cx08-e1")
    const ownWbs = putOnField(s, "p1", C062, 1)
    s.players.p1.hand = [CX08]
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, ownWbs.instanceId, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === CX08), "e1: 相手によるWBS破壊で手札からノーコスト召喚")
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.length >= 1, "e2a: 召喚時2ドロー1破棄")

    // e1: 消滅でも発動、非WBS破壊では発動しない
    const sVan = game("cx08-e1-vanish")
    const ownWbs2 = putOnField(sVan, "p1", C064, 1)
    sVan.players.p1.hand = [CX08]
    resolveAction(sVan, "p2", null, { type: "removeCores", from: ["spirit"], count: 1, to: "reserve", filter: { kinds: ["spirit"] } }, ownWbs2.instanceId, ["purple"], "magic")
    assert(sVan.players.p1.field.spirits.some((x) => x.cardId === CX08), "e1: 相手によるWBS消滅でも手札からノーコスト召喚")

    const sNonWbs = game("cx08-e1-nonwbs")
    const nonWbs = putOnField(sNonWbs, "p1", VANILLA, 1)
    sNonWbs.players.p1.hand = [CX08]
    resolveAction(sNonWbs, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, nonWbs.instanceId, ["red"], "magic")
    assert(!sNonWbs.players.p1.field.spirits.some((x) => x.cardId === CX08), "e1: 非WBSの破壊では発動しない")

    // e2b + 同名ターン1 + Q8724（ドローできなかったら破棄しない）
    const s2 = game("cx08-e2b")
    const zeo1 = putOnField(s2, "p1", CX08, 2) // Lv2
    const zeo2 = putOnField(s2, "p1", CX08, 2)
    s2.players.p1.hand = [VANILLA]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: zeo1.instanceId }) === null, "zeo1アタック(e2b)")
    assert(s2.players.p1.hand.length === 2, "e2b: 2ドロー1破棄で手札1→2")
    drainFlashToBlockOrLife(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "ライフ受け")
    const handBefore2 = s2.players.p1.hand.length
    assert(handleAction(s2, "p1", { type: "attack", instanceId: zeo2.instanceId }) === null, "2体目zeo2アタック")
    assert(s2.players.p1.hand.length === handBefore2, "e2b: 同名ターン1で2体目は不発")

    // e3: 最もコストが高い相手スピリット破壊（カウント1は耐性貫通なし vs カウント2はQ8725/Q8726貫通）
    const s3 = game("cx08-e3-high")
    s3.players.p1.count = 0
    const zeo = putOnField(s3, "p1", CX08, 2) // Lv2
    const lowSp = putOnField(s3, "p2", VANILLA, 1) // コスト1
    const highSp = putOnField(s3, "p2", C065, 1) // コスト7
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: zeo.instanceId }) === null, "zeoアタック(最高コスト破壊)")
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === highSp.instanceId), "e3: 最もコストが高いスピリット(コスト7)を破壊")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === lowSp.instanceId), "e3: コスト1は残る")

    const s3Pierce = game("cx08-e3-pierce")
    s3Pierce.players.p1.count = 2
    const zeoP = putOnField(s3Pierce, "p1", CX08, 2)
    const immHigh = putOnField(s3Pierce, "p2", IMMUNE_SPIRIT, 1) // コスト5・耐性持ち
    immHigh.soulCoreOn = true
    s3Pierce.players.p2.soulCore = { zone: "instance", instanceId: immHigh.instanceId }
    const lowSp2 = putOnField(s3Pierce, "p2", VANILLA, 1) // コスト1
    refreshLevelAsOverrides(s3Pierce)
    assert(handleAction(s3Pierce, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s3Pierce, "p1", { type: "attack", instanceId: zeoP.instanceId }) === null, "カウント2アタック(耐性貫通)")
    assert(!s3Pierce.players.p2.field.spirits.some((x) => x.instanceId === immHigh.instanceId), "Q8725/Q8726: カウント2で最高コストの耐性持ちを貫通破壊")
    assert(s3Pierce.players.p2.field.spirits.some((x) => x.instanceId === lowSp2.instanceId), "低コストは残る")
}

// BS55-X06×BS55-XX02：「お互いのバーストは離れない」間はバーストを選べない。カウント2以上（相手の効果では防げない）なら、相手が出している分は越えて戻せる
for (const [count, blocked] of [[0, true], [2, false]] as const) {
    const s = game(`x06-xx02-${count}`)
    s.players.p1.count = count
    const gra = putOnField(s, "p1", CX06, 1)
    putOnField(s, "p2", "BS55-XX02", 1) // シュレディンガー・ドラゴン（ライフ3以上の間は相手の効果を受けない）
    placeBurst(s, "p2", "BS14-092")
    s.players.p2.life = 5
    const e1 = getCard(CX06).effects.find((e) => e.id === "BS55-X06-e1a")!
    if (e1.kind === "triggered") resolveAction(s, "p1", gra, e1.action)
    const kept = s.players.p2.burst !== null
    const xx = s.players.p2.field.spirits.some((x) => x.cardId === "BS55-XX02")
    if (blocked) assert(kept && xx, "X06×XX02：カウント0ではバーストもシュレディンガーも戻らない")
    else assert(!kept || !xx, "X06×XX02：カウント2以上なら、どちらか1つをデッキの下に戻せる")
}

console.log("すべてのチェックに合格しました 🎉（part2469）")
