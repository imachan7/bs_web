// smoke パート1998（BS44 u02 13枚・BS44 u03 12枚：計25枚・53エントリの動作確認）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    endTurn,
    fireSummonTrigger,
    getCard,
    handleAction,
    hasKeyword,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { countSymbols } from "../../shared/rules/symbols"
import { attachBrave } from "../../server/src/logic/brave"

// u02（赤・紫・赤白ブレイヴ 13枚）
const C001 = "BS44-001" // 突恐龍パッキーケット（赤・コスト2・地竜）
const C003 = "BS44-003" // サマー・トライアングル・ドラゴン（赤・コスト3・星竜）
const C004 = "BS44-004" // スプリング・トライアングル・ドラゴン（赤・コスト3・星竜）
const C074 = "BS44-074" // オリン円錐山（赤・ネクサス・コスト4）
const C015 = "BS44-015" // スモッグフィンクス（紫・コスト2・霊獣）
const C016 = "BS44-016" // アンクスネーク（紫・コスト3・妖蛇）
const C017 = "BS44-017" // 風切りヘビ（紫・コスト3・妖蛇）
const C022 = "BS44-022" // ミイラドラゴン（紫・コスト5・死竜）
const C023 = "BS44-023" // エイリアンバイパー（紫・コスト5・妖蛇）
const C025 = "BS44-025" // 蛇神妃ハトシェプスト（紫・コスト6・妖蛇）
const C076 = "BS44-076" // 浮遊ピラミッド群（紫・ネクサス・コスト4）
const CRV2 = "BS44-RV002" // 冥蛇士ボティス（紫・コスト5・妖蛇・煌臨）
const C10X = "BS44-10thX02" // 聖皇兵装ジークフリーデン・キャノン（赤白・ブレイヴ・コスト5・装填）

// u03（緑・白 12枚）
const C027 = "BS44-027" // タケノコーギー（緑・コスト1・剣獣）
const C029 = "BS44-029" // パキラフォックス（緑・コスト3・剣獣）
const C031 = "BS44-031" // アグラオペリカン（緑・コスト4・爪鳥・神速・旋風1）
const C033 = "BS44-033" // 英雄獣 老将タイガー・ネストール（緑・コスト5・勇傑/剣獣）
const C069 = "BS44-069" // 刃狼鎧ベリオ・ウルフ（緑・ブレイヴ・コスト5・剣獣）
const C078 = "BS44-078" // 遺跡草原（緑・ネクサス・コスト4）
const CRV3 = "BS44-RV003" // 草原の狩人キングゲパルド（緑・コスト4・剣獣）
const CX03 = "BS44-X03" // 七大英雄獣 疾風王アキレウザー（緑・コスト8・勇傑/剣獣・煌臨）
const C037 = "BS44-037" // チタニウムクォーツ・リザード（白・コスト2・甲竜）
const C042 = "BS44-042" // スプレッド・トータス（白・コスト4・界渡/機獣/甲獣）
const C047 = "BS44-047" // 巨砲機獣カリュドーン・ボアー（白・コスト8・機獣・煌臨）
const C080 = "BS44-080" // 氷柱の大陸橋（白・ネクサス・コスト4）

// 補助カード
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const KOURIN_C5 = "BS40-CP04" // 煌龍皇エグゼシードラゴン（赤・コスト8・《煌臨：コスト5以上》）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(KOURIN_C5).name === "煌龍皇エグゼシードラゴン" && getCard(KOURIN_C5).cost === 8, "KOURIN_C5確認")
    assert(getCard(C001).name === "突恐龍パッキーケット" && getCard(C001).cost === 2, "C001確認")
    assert(getCard(C003).name === "サマー・トライアングル・ドラゴン" && getCard(C003).cost === 3, "C003確認")
    assert(getCard(C004).name === "スプリング・トライアングル・ドラゴン" && getCard(C004).cost === 3, "C004確認")
    assert(getCard(C074).name === "オリン円錐山" && getCard(C074).type === "nexus", "C074確認")
    assert(getCard(C015).name === "スモッグフィンクス" && getCard(C015).cost === 2, "C015確認")
    assert(getCard(C016).name === "アンクスネーク" && getCard(C016).cost === 3, "C016確認")
    assert(getCard(C017).name === "風切りヘビ" && getCard(C017).cost === 3, "C017確認")
    assert(getCard(C022).name === "ミイラドラゴン" && getCard(C022).cost === 5, "C022確認")
    assert(getCard(C023).name === "エイリアンバイパー" && getCard(C023).cost === 5, "C023確認")
    assert(getCard(C025).name === "蛇神妃ハトシェプスト" && getCard(C025).cost === 6, "C025確認")
    assert(getCard(C076).name === "浮遊ピラミッド群" && getCard(C076).type === "nexus", "C076確認")
    assert(getCard(CRV2).name === "冥蛇士ボティス" && getCard(CRV2).cost === 5, "CRV2確認")
    assert(getCard(C10X).name === "聖皇兵装ジークフリーデン・キャノン" && getCard(C10X).type === "brave", "C10X確認")
    assert(getCard(C027).name === "タケノコーギー" && getCard(C027).cost === 1, "C027確認")
    assert(getCard(C029).name === "パキラフォックス" && getCard(C029).cost === 3, "C029確認")
    assert(getCard(C031).name === "アグラオペリカン" && getCard(C031).cost === 4, "C031確認")
    assert(getCard(C033).name === "英雄獣 老将タイガー・ネストール" && getCard(C033).cost === 5, "C033確認")
    assert(getCard(C069).name === "刃狼鎧ベリオ・ウルフ" && getCard(C069).type === "brave", "C069確認")
    assert(getCard(C078).name === "遺跡草原" && getCard(C078).type === "nexus", "C078確認")
    assert(getCard(CRV3).name === "草原の狩人キングゲパルド" && getCard(CRV3).cost === 4, "CRV3確認")
    assert(getCard(CX03).name === "七大英雄獣 疾風王アキレウザー" && getCard(CX03).cost === 8, "CX03確認")
    assert(getCard(C037).name === "チタニウムクォーツ・リザード" && getCard(C037).cost === 2, "C037確認")
    assert(getCard(C042).name === "スプレッド・トータス" && getCard(C042).cost === 4, "C042確認")
    assert(getCard(C047).name === "巨砲機獣カリュドーン・ボアー" && getCard(C047).cost === 8, "C047確認")
    assert(getCard(C080).name === "氷柱の大陸橋" && getCard(C080).type === "nexus", "C080確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, hostId: string, braveCardId: string) {
    const host = s.players[pid].field.spirits.find((x) => x.instanceId === hostId)!
    const brave = createInstance(braveCardId, s.turn, 0)
    attachBrave(s, pid, host, brave)
    refreshLevelAsOverrides(s)
    return brave
}

function closeFlash(s: GameState) {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

// p1 にアタックステップのフラッシュ優先権を渡す（バニラでアタック→p2パス）
function enterP1AttackFlash(s: GameState) {
    s.turnPlayer = "p1"
    s.phase = "attack"
    const atk = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "フラッシュ開始用アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パスでp1へフラッシュ優先権")
}

console.log("=== 1. BS44-001 突恐龍パッキーケット（e1: 疲労中耐性 / e2: Lv2ブロックされた時BP10000以下破壊） ===")
{
    // e1: 疲労中は相手スピリット効果を受けない／回復中は受ける
    const s = game("c001-e1")
    const spRest = putSpirit(s, "p1", C001, 1, true)
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === spRest.instanceId), "001-e1: 疲労中は相手スピリット効果で破壊されない")

    spRest.isRested = false
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === spRest.instanceId), "001-e1(負): 回復中は破壊される")

    // e2: Lv2 でBP10000以下にブロックされたら破壊／BP12000やLv1は破壊されない
    const s2 = game("c001-e2-ok")
    s2.phase = "attack"
    const atk = putSpirit(s2, "p1", C001, 2) // Lv2
    const blk = putSpirit(s2, "p2", C016, 1) // BP2000 <= 10000
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "001-e2: アタック")
    closeFlash(s2)
    declareBlock(s2, "p2", blk.instanceId)
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === blk.instanceId), "001-e2: BP10000以下のブロック相手を破壊")

    const s3 = game("c001-e2-highbp")
    s3.phase = "attack"
    const atk3 = putSpirit(s3, "p1", C001, 2) // Lv2
    const blkBig = putSpirit(s3, "p2", C047, 2) // Lv2 BP12000 > 10000
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "001-e2(負BP): アタック")
    closeFlash(s3)
    declareBlock(s3, "p2", blkBig.instanceId)
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === blkBig.instanceId), "001-e2(負): BP12000は破壊されない")

    const s4 = game("c001-e2-lv1")
    s4.phase = "attack"
    const atk4 = putSpirit(s4, "p1", C001, 1) // Lv1
    const blk4 = putSpirit(s4, "p2", C016, 1) // BP2000
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "001-e2(負Lv1): アタック")
    closeFlash(s4)
    declareBlock(s4, "p2", blk4.instanceId)
    assert(s4.players.p2.field.spirits.some((x) => x.instanceId === blk4.instanceId), "001-e2(負): Lv1では破壊しない")
}

console.log("=== 2. BS44-003 サマー・トライアングル・ドラゴン（e1: アタック時1ドロー / e2: Lv2他の星竜でターン1回復） ===")
{
    const s = game("c003-ok")
    s.phase = "attack"
    const sp = putSpirit(s, "p1", C003, 3) // Lv2
    putSpirit(s, "p1", C004, 1) // 他の星竜
    const h0 = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "003: 1回目アタック")
    assert(s.players.p1.hand.length === h0 + 1, "003-e1: アタック時1ドロー")
    assert(sp.isRested === false, "003-e2: 他の星竜がいるのでLv2で回復")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")

    // 2回目アタックはターン1なので回復しない（1ドローはする）
    const h1 = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "003: 2回目アタック")
    assert(s.players.p1.hand.length === h1 + 1, "003-e1: 2回目も1ドロー")
    assert(sp.isRested === true, "003-e2(負): ターン1なので2回目は回復しない")

    // 負例: 他の星竜がいないときは回復しない
    const sNo = game("c003-alone")
    sNo.phase = "attack"
    const spNo = putSpirit(sNo, "p1", C003, 3)
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: spNo.instanceId }) === null, "003(単独): アタック")
    assert(spNo.isRested === true, "003-e2(負): 他の星竜がいないと回復しない")
}

console.log("=== 3. BS44-004 スプリング・トライアングル・ドラゴン（e1: 指定アタック / e2: 星竜2体以上アタック時BP+5000） ===")
{
    const s = game("c004-ok")
    s.phase = "attack"
    const sp = putSpirit(s, "p1", C004, 1) // Lv1 BP3000
    putSpirit(s, "p1", C003, 1) // 星竜2体目
    const opp = putSpirit(s, "p2", VANILLA, 1) // 回復状態
    assert(effectiveBp(s, "p1", sp) === 3000, "004-e2: アタック前はBP3000")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId, targetSpiritInstanceId: opp.instanceId }) === null, "004-e1: 回復状態の相手スピリットを指定アタック")
    assert(effectiveBp(s, "p1", sp) === 8000, "004-e2: 星竜2体以上でアタック中BP+5000 (3000→8000)")

    const sAlone = game("c004-alone")
    sAlone.phase = "attack"
    const spA = putSpirit(sAlone, "p1", C004, 1)
    assert(handleAction(sAlone, "p1", { type: "attack", instanceId: spA.instanceId }) === null, "004(単独): アタック")
    assert(effectiveBp(sAlone, "p1", spA) === 3000, "004-e2(負): 星竜1体のみではBP+5000されない")
}

console.log("=== 4. BS44-074 オリン円錐山（e1: 赤デッキバウンス耐性 / e2: Lv2ドローステップ+1） ===")
{
    const s = game("c074-e1")
    putNexus(s, "p1", C074, 0) // Lv1
    const redSp = putSpirit(s, "p1", VANILLA, 1)
    const purSp = putSpirit(s, "p1", C015, 1)
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "return", to: "deckBottom", count: 1, filter: { color: "red" } })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === redSp.instanceId), "074-e1: 自分の赤スピリットはデッキに戻らない")
    resolveAction(s, "p2", oppSrc, { type: "return", to: "deckBottom", count: 1, filter: { color: "purple" } })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === purSp.instanceId), "074-e1(負): 紫スピリットは戻る")

    // e2: Lv2 ドローステップ+1 / Lv1は+0
    const sLv2 = game("c074-e2-lv2")
    putNexus(sLv2, "p1", C074, 3) // Lv2
    sLv2.turnPlayer = "p2"
    const hBefore = sLv2.players.p1.hand.length
    endTurn(sLv2)
    assert(sLv2.players.p1.hand.length === hBefore + 2, `074-e2: Lv2はドローステップで2枚ドロー (${sLv2.players.p1.hand.length - hBefore})`)

    const sLv1 = game("c074-e2-lv1")
    putNexus(sLv1, "p1", C074, 0) // Lv1
    sLv1.turnPlayer = "p2"
    const hBefore1 = sLv1.players.p1.hand.length
    endTurn(sLv1)
    assert(sLv1.players.p1.hand.length === hBefore1 + 1, `074-e2(負): Lv1はドローステップ1枚ドロー (${sLv1.players.p1.hand.length - hBefore1})`)
}

console.log("=== 5. BS44-015 スモッグフィンクス（e1: 相手破壊時手札戻り＋ネクサスありでコア1除去） ===")
{
    const s = game("c015-with-nex")
    const sp = putSpirit(s, "p1", C015, 1)
    putNexus(s, "p1", C076, 0)
    const opp = putSpirit(s, "p2", VANILLA, 3)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(s.players.p1.hand.includes(C015), "015-e1: 相手による破壊で手札に戻る")
    assert(opp.cores === 2, `015-e1: ネクサスがあるので相手スピリットからコア1個リザーブ (${opp.cores})`)

    const sNoNex = game("c015-no-nex")
    putSpirit(sNoNex, "p1", C015, 1)
    const opp2 = putSpirit(sNoNex, "p2", VANILLA, 3)
    resolveAction(sNoNex, "p2", opp2, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(sNoNex.players.p1.hand.includes(C015), "015-e1: ネクサス無しでも手札に戻る")
    assert(opp2.cores === 3, "015-e1(負): ネクサス無しではコア除去しない")

    const sSelf = game("c015-self")
    const sp3 = putSpirit(sSelf, "p1", C015, 1)
    destroySpirit(sSelf, "p1", sp3.instanceId, "destroy", { sourcePid: "p1" })
    assert(!sSelf.players.p1.hand.includes(C015) && sSelf.players.p1.trashCards.includes(C015), "015-e1(負): 自分の破壊では手札に戻らない")
}

console.log("=== 6. BS44-016 アンクスネーク（e1: 召喚時1ドロー / e2: Lv2アタック時ネクサスあり1ドロー） ===")
{
    const s = game("c016")
    const sp = putSpirit(s, "p1", C016, 3) // Lv2
    const h0 = s.players.p1.hand.length
    fireSummonTrigger(s, "p1", sp)
    assert(s.players.p1.hand.length === h0 + 1, "016-e1: 召喚時1ドロー")

    s.phase = "attack"
    putNexus(s, "p1", C076, 0)
    const h1 = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "016-e2: Lv2＋ネクサスでアタック")
    assert(s.players.p1.hand.length === h1 + 1, "016-e2: ネクサスありで1ドロー")

    const sNo = game("c016-no")
    sNo.phase = "attack"
    const spNo = putSpirit(sNo, "p1", C016, 3)
    const hNo = sNo.players.p1.hand.length
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: spNo.instanceId }) === null, "016-e2(負): ネクサス無しアタック")
    assert(sNo.players.p1.hand.length === hNo, "016-e2(負): ネクサス無しはドローしない")
}

console.log("=== 7. BS44-017 風切りヘビ（e1: 召喚時コア1除去＋ネクサスあり1ドロー） ===")
{
    const s = game("c017-nex")
    putNexus(s, "p1", C076, 0)
    const opp = putSpirit(s, "p2", VANILLA, 3)
    const sp = putSpirit(s, "p1", C017, 1)
    const h0 = s.players.p1.hand.length
    fireSummonTrigger(s, "p1", sp)
    assert(opp.cores === 2 && s.players.p1.hand.length === h0 + 1, "017-e1: コア1個除去＋ネクサスあり1ドロー")

    const sNo = game("c017-nonex")
    const opp2 = putSpirit(sNo, "p2", VANILLA, 3)
    const sp2 = putSpirit(sNo, "p1", C017, 1)
    const h1 = sNo.players.p1.hand.length
    fireSummonTrigger(sNo, "p1", sp2)
    assert(opp2.cores === 2 && sNo.players.p1.hand.length === h1, "017-e1(負): ネクサス無しはコア除去のみでドロー無し")
}

console.log("=== 8. BS44-022 ミイラドラゴン（e1: アタック時、自分ネクサス+1個コア除去） ===")
{
    const s = game("c022")
    s.phase = "attack"
    const sp = putSpirit(s, "p1", C022, 1)
    putNexus(s, "p1", C076, 0)
    putNexus(s, "p1", C074, 0) // ネクサス2つ → 2+1 = 3個
    const opp = putSpirit(s, "p2", VANILLA, 5)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "022-e1: アタック")
    assert(opp.cores === 2, `022-e1: ネクサス2つで3個除去 (5→${opp.cores})`)
}

console.log("=== 9. BS44-023 エイリアンバイパー（e1: 妖蛇召喚時紫3シンボル / e2a・e2b: Lv2アタック・ブロック時2シンボル以上全コア除去） ===")
{
    // e1: 自分メインステップで妖蛇スピリット(C025: コスト6・軽減紫3)召喚時は紫3シンボル軽減 → コスト3
    const s = game("c023-e1")
    putSpirit(s, "p1", C023, 1)
    assert(effectiveCost(s, "p1", getCard(C025)) === 3, `023-e1: 自分メインステップの妖蛇(コスト6/紫3軽減)がコスト3 (${effectiveCost(s, "p1", getCard(C025))})`)
    assert(effectiveCost(s, "p1", getCard(C022)) === 4, `023-e1(負): 死竜(コスト5/紫3軽減)は1軽減でコスト4 (${effectiveCost(s, "p1", getCard(C022))})`)
    s.phase = "attack"
    assert(effectiveCost(s, "p1", getCard(C025)) === 5, `023-e1(負): メインステップ外は1軽減でコスト5 (${effectiveCost(s, "p1", getCard(C025))})`)

    // e2a: Lv2 アタック時、2シンボル相手スピリットの全コアをリザーブ（C047 Lv3＋白ネクサス＝2シンボル）
    const sA = game("c023-e2a")
    sA.phase = "attack"
    const spA = putSpirit(sA, "p1", C023, 2) // Lv2
    const oppSingle = putSpirit(sA, "p2", VANILLA, 3) // 1シンボル
    putNexus(sA, "p2", C080, 0) // 白ネクサスでC047 Lv3が2シンボル
    const oppDouble = putSpirit(sA, "p2", C047, 4) // Lv3 2シンボル
    assert(handleAction(sA, "p1", { type: "attack", instanceId: spA.instanceId }) === null, "023-e2a: アタック")
    assert(oppDouble.cores === 0 || !sA.players.p2.field.spirits.some((x) => x.instanceId === oppDouble.instanceId), `023-e2a: 2シンボルの相手スピリットのコア全てリザーブ (cores=${oppDouble.cores})`)
    assert(oppSingle.cores === 3, "023-e2a(負): 1シンボルは対象外")

    // e2b: Lv2 ブロック時
    const sB = game("c023-e2b")
    sB.phase = "attack"
    sB.turnPlayer = "p2"
    putNexus(sB, "p2", C080, 0)
    const oppAtk = putSpirit(sB, "p2", C047, 4) // Lv3 2シンボル
    const spB = putSpirit(sB, "p1", C023, 2) // Lv2
    assert(handleAction(sB, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "023-e2b: 相手アタック")
    closeFlash(sB)
    declareBlock(sB, "p1", spB.instanceId)
    assert(oppAtk.cores === 0 || !sB.players.p2.field.spirits.some((x) => x.instanceId === oppAtk.instanceId), `023-e2b: ブロック時2シンボルのコア全てリザーブ (cores=${oppAtk.cores})`)
}

console.log("=== 10. BS44-025 蛇神妃ハトシェプスト（e1: 召喚時妖蛇破棄→コスト分除去 / e2: Lv2ブロックされた時全除去→1ドロー） ===")
{
    // e1: 妖蛇コスト5破棄→5個除去
    const s = game("c025-e1")
    s.players.p1.hand.push(C023) // 妖蛇コスト5
    const opp = putSpirit(s, "p2", VANILLA, 6)
    const sp = putSpirit(s, "p1", C025, 1)
    fireSummonTrigger(s, "p1", sp)
    assert(s.players.p1.trashCards.includes(C023), "025-e1: 手札の妖蛇を破棄")
    assert(opp.cores === 1, `025-e1: 破棄したコスト5ぶんコア除去 (6→${opp.cores})`)

    // 「破棄できる。その破棄した…」は「ことで」ではないので、相手の場にコアを取る相手がいなくても破棄だけはできる
    const sNone = game("c025-e1-none")
    sNone.players.p1.hand.push(C023)
    const spN = putSpirit(sNone, "p1", C025, 1)
    fireSummonTrigger(sNone, "p1", spN)
    assert(sNone.players.p1.trashCards.includes(C023), "025-e1: 相手のスピリットがいなくても破棄できる")

    // e1 対話で断る
    const sDec = game("c025-e1-dec", true)
    sDec.players.p1.hand.push(C023)
    const oppD = putSpirit(sDec, "p2", VANILLA, 6)
    const spD = putSpirit(sDec, "p1", C025, 1)
    fireSummonTrigger(sDec, "p1", spD)
    assert(sDec.pendingChoice !== null, "025-e1(任意): 確認が出る")
    assert(handleAction(sDec, "p1", { type: "resolveChoice" }) === null, "025-e1(任意): 断る")
    assert(sDec.players.p1.hand.includes(C023) && oppD.cores === 6, "025-e1(任意): 破棄せずコアも減らない")

    // e2: Lv2 ブロックされた時、ブロックした相手のコア全てリザーブ→1ドロー
    const s2 = game("c025-e2")
    s2.phase = "attack"
    const sp2 = putSpirit(s2, "p1", C025, 3) // Lv2
    const blk = putSpirit(s2, "p2", C047, 4) // Lv3
    const h0 = s2.players.p1.hand.length
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "025-e2: アタック")
    closeFlash(s2)
    declareBlock(s2, "p2", blk.instanceId)
    assert(blk.cores === 0 || !s2.players.p2.field.spirits.some((x) => x.instanceId === blk.instanceId), `025-e2: ブロック相手のコア全てリザーブ (cores=${blk.cores}, inField=${s2.players.p2.field.spirits.some((x) => x.instanceId === blk.instanceId)})`)
    assert(s2.players.p1.hand.length === h0 + 1, "025-e2: コア除去のあと1ドロー")
}

console.log("=== 11. BS44-076 浮遊ピラミッド群（e1: 紫破壊時相手疲労 / e2a・e2b: Lv2アタックステップ相手破壊・消滅時紫回復） ===")
{
    // e1
    const s = game("c076-e1")
    putNexus(s, "p1", C076, 0)
    const myPur = putSpirit(s, "p1", C016, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    destroySpirit(s, "p1", myPur.instanceId, "destroy", { sourcePid: "p2" })
    assert(opp.isRested === true, "076-e1: 自分の紫スピリット破壊で相手スピリット1体疲労")

    // e2a: 自分の効果で相手スピリット破壊
    const s2a = game("c076-e2a")
    s2a.phase = "attack"
    putNexus(s2a, "p1", C076, 2) // Lv2
    const restPur = putSpirit(s2a, "p1", C016, 1, true)
    const opp2a = putSpirit(s2a, "p2", VANILLA, 1)
    resolveAction(s2a, "p1", restPur, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(!s2a.players.p2.field.spirits.some((x) => x.instanceId === opp2a.instanceId), "076-e2a: 相手破壊成立")
    assert(restPur.isRested === false, "076-e2a: Lv2アタックステップ相手破壊で自分の紫スピリット回復")

    // e2b: 自分の効果で相手スピリット消滅
    const s2b = game("c076-e2b")
    s2b.phase = "attack"
    putNexus(s2b, "p1", C076, 2) // Lv2
    const restPur2 = putSpirit(s2b, "p1", C016, 1, true)
    putSpirit(s2b, "p2", VANILLA, 1)
    resolveAction(s2b, "p1", restPur2, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    assert(restPur2.isRested === false, "076-e2b: Lv2アタックステップ相手消滅で自分の紫スピリット回復")

    // 負例: Lv1 では回復しない
    const sLv1 = game("c076-e2-lv1")
    sLv1.phase = "attack"
    putNexus(sLv1, "p1", C076, 0) // Lv1
    const restPur3 = putSpirit(sLv1, "p1", C016, 1, true)
    putSpirit(sLv1, "p2", VANILLA, 1)
    resolveAction(sLv1, "p1", restPur3, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(restPur3.isRested === true, "076-e2(負): Lv1では回復しない")
}

console.log("=== 12. BS44-RV002 冥蛇士ボティス（e1: 煌臨コスト5以上 / e2: 妖蛇上3ドロー・他1ドロー） ===")
{
    // 妖蛇コスト5（C023）に煌臨 → 3ドロー
    const s = game("rv002-yosha")
    const hostY = putSpirit(s, "p1", C023, 2)
    const lowHost = putSpirit(s, "p1", C016, 1) // コスト3
    s.players.p1.hand.push(CRV2)
    enterP1AttackFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lowHost.instanceId }) !== null, "RV002-e1(負): コスト3には煌臨できない")
    const h0 = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostY.instanceId }) === null, "RV002-e1: コスト5妖蛇へ煌臨")
    assert(hostY.cardId === CRV2, "RV002-e1: 重ねられた")
    assert(s.players.p1.hand.length === h0 - 1 + 3, `RV002-e2: 妖蛇に重ねたので3ドロー (${s.players.p1.hand.length})`)

    // 死竜コスト5（C022）に煌臨 → 1ドロー
    const s2 = game("rv002-other")
    const hostO = putSpirit(s2, "p1", C022, 2)
    s2.players.p1.hand.push(CRV2)
    enterP1AttackFlash(s2)
    const h2 = s2.players.p1.hand.length
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostO.instanceId }) === null, "RV002-e1: 非妖蛇コスト5へ煌臨")
    assert(s2.players.p1.hand.length === h2 - 1 + 1, `RV002-e2: 妖蛇以外なので1ドロー (${s2.players.p1.hand.length})`)
}

console.log("=== 13. BS44-10thX02 聖皇兵装ジークフリーデン・キャノン（e1: アクセル / e2・e3: 装填 / e4: 合体アタック時コスト8まで破壊） ===")
{
    // e1: 【アクセル】フラッシュ、BP7000以下2体破壊＋手元に置く
    const s = game("c10x-e1")
    s.players.p1.hand.push(C10X)
    const o1 = putSpirit(s, "p2", VANILLA, 1) // BP1000
    const o2 = putSpirit(s, "p2", C042, 1) // BP5000
    const oBig = putSpirit(s, "p2", C047, 2) // BP12000 > 7000
    enterP1AttackFlash(s)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS44-10thX02-e1" }) === null, "10thX02-e1: アクセル使用")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === o1.instanceId), "10thX02-e1: BP1000破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === o2.instanceId), "10thX02-e1: BP5000破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oBig.instanceId), "10thX02-e1: BP12000は残る")
    assert(s.players.p1.tegamoto.includes(C10X), "10thX02-e1: 使用後手元に置かれる")

    // e2・e3: 【装填】スピリット状態の10thX02にコスト8煌臨(BS40-CP04)→合体する
    const sSouten = game("c10x-souten", true)
    const gun = putSpirit(sSouten, "p1", C10X, 1)
    sSouten.players.p1.hand.push(KOURIN_C5)
    enterP1AttackFlash(sSouten)
    assert(handleAction(sSouten, "p1", { type: "kourin", handIndex: 0, targetInstanceId: gun.instanceId }) === null, "10thX02-e2: スピリット状態のブレイヴへ煌臨")
    assert(sSouten.pendingChoice !== null && sSouten.pendingChoice.options?.some((o) => o.includes("合体する")) === true, "10thX02-e3: 装填の合体選択が出る")
    const yesOpt = sSouten.pendingChoice!.options!.find((o) => o.includes("合体する"))!
    assert(handleAction(sSouten, "p1", { type: "resolveChoice", option: yesOpt }) === null, "10thX02-e3: 合体するを選択")
    assert(gun.cardId === KOURIN_C5 && (gun.braveRefs?.length ?? 0) === 1, "10thX02-e3: 装填で合体した")

    // e4: 合体アタック時、合計コスト8まで破壊
    const s4 = game("c10x-e4")
    s4.phase = "attack"
    const host = putSpirit(s4, "p1", C025, 1) // コスト6
    combineBrave(s4, "p1", host.instanceId, C10X)
    const opp3 = putSpirit(s4, "p2", C003, 1) // コスト3
    const opp5 = putSpirit(s4, "p2", C022, 1) // コスト5（合計8）
    assert(handleAction(s4, "p1", { type: "attack", instanceId: host.instanceId }) === null, "10thX02-e4: 合体アタック")
    assert(!s4.players.p2.field.spirits.some((x) => x.instanceId === opp3.instanceId || x.instanceId === opp5.instanceId), "10thX02-e4: コスト3+5=8を2体破壊")
}

console.log("=== 14. BS44-027 タケノコーギー（e1: Lv2相手ターン効果手札増加で同数破棄） ===")
{
    const s = game("c027-ok")
    s.turnPlayer = "p2"
    putSpirit(s, "p1", C027, 2) // Lv2
    s.players.p2.hand.push(VANILLA, VANILLA, VANILLA)
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    const hBefore = s.players.p2.hand.length
    resolveAction(s, "p2", oppSrc, { type: "draw", count: 2 })
    assert(s.players.p2.hand.length === hBefore && s.players.p2.trashCards.length === 2, `027-e1: 2枚増えたので2枚破棄 (hand=${s.players.p2.hand.length}, trash=${s.players.p2.trashCards.length})`)

    const sLv1 = game("c027-lv1")
    sLv1.turnPlayer = "p2"
    putSpirit(sLv1, "p1", C027, 1) // Lv1
    const oppSrc1 = putSpirit(sLv1, "p2", VANILLA, 1)
    resolveAction(sLv1, "p2", oppSrc1, { type: "draw", count: 2 })
    assert(sLv1.players.p2.trashCards.length === 0, "027-e1(負): Lv1では破棄しない")
}

console.log("=== 15. BS44-029 パキラフォックス（e1a: 召喚時コア+1 / e1b: 手札3以下5枚オープン英雄獣回収） ===")
{
    const s = game("c029-ok")
    s.players.p1.hand = [VANILLA, VANILLA] // 2枚 <= 3
    s.players.p1.deck.unshift(VANILLA, C033, VANILLA, VANILLA, C033) // 上5枚に英雄獣2枚
    const res0 = s.players.p1.reserve
    const sp = putSpirit(s, "p1", C029, 1)
    fireSummonTrigger(s, "p1", sp)
    assert(s.players.p1.reserve === res0 + 1, "029-e1a: ボイドからリザーブにコア+1")
    assert(s.players.p1.hand.filter((c) => c === C033).length === 2, "029-e1b: オープンした5枚から英雄獣2枚を手札へ")

    const sMany = game("c029-hand4")
    sMany.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA] // 4枚 > 3
    sMany.players.p1.deck.unshift(VANILLA, C033, VANILLA, VANILLA, C033)
    const sp2 = putSpirit(sMany, "p1", C029, 1)
    fireSummonTrigger(sMany, "p1", sp2)
    assert(!sMany.players.p1.hand.includes(C033), "029-e1b(負): 手札4枚以上ではオープンしない")
}

console.log("=== 16. BS44-031 アグラオペリカン（e1: 神速 / e2: 旋風1） ===")
{
    assert(hasKeyword(C031, "soku"), "031-e1: 【神速】を持つ")
    const s = game("c031")
    const opp = putSpirit(s, "p2", VANILLA, 1)
    const sp = putSpirit(s, "p1", C031, 1)
    fireSummonTrigger(s, "p1", sp)
    assert(opp.isRested === true && opp.heavyRested === true, "031-e2: 【旋風：1】で相手スピリット1体を重疲労")
}

console.log("=== 17. BS44-033 英雄獣 老将タイガー・ネストール（e1a: +2コア / e1b: トラッシュ除外→3枚ごと重疲労 / e2: Lv2アタック時1コアトラッシュ回復） ===")
{
    const s = game("c033")
    s.players.p2.trashCards = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 6枚 → 2体重疲労
    const o1 = putSpirit(s, "p2", VANILLA, 1)
    const o2 = putSpirit(s, "p2", C001, 1)
    const o3 = putSpirit(s, "p2", C003, 1)
    const sp = putSpirit(s, "p1", C033, 1)
    fireSummonTrigger(s, "p1", sp)
    assert(sp.cores === 3, `033-e1a: ボイドからこのスピリットに+2コア (1→${sp.cores})`)
    assert(s.players.p2.trashCards.length === 0 && s.players.p2.excludedCards.length === 6, "033-e1b: 相手トラッシュ6枚を全てゲームから除外")
    const heavyCount = [o1, o2, o3].filter((o) => o.heavyRested).length
    assert(heavyCount === 2, `033-e1b: 6÷3=2体を重疲労 (${heavyCount})`)

    // e2: Lv2（コア3以上）アタック時、1コアトラッシュで回復（ターン1）
    s.phase = "attack"
    const tr0 = s.players.p1.trashCores
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "033-e2: Lv2アタック")
    assert(s.players.p1.trashCores === tr0 + 1 && sp.isRested === false, "033-e2: 1コアをトラッシュに置いて回復")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "033-e2: 2回目アタック")
    assert(sp.isRested === true, "033-e2(負): ターン1なので2回目は回復しない")
}

console.log("=== 18. BS44-069 刃狼鎧ベリオ・ウルフ（e1: 合体アタック中コア保護 / e2: バトル勝利ライフ2個） ===")
{
    const s = game("c069")
    s.phase = "attack"
    const host = putSpirit(s, "p1", C033, 3) // BP9000 + ブレイヴBP5000 = 14000
    combineBrave(s, "p1", host.instanceId, C069)
    const opp = putSpirit(s, "p2", VANILLA, 1) // BP1000
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "069: 合体アタック")
    // e1: 合体アタック中、相手のコア除去効果から保護される
    resolveAction(s, "p2", opp, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 2 })
    assert(host.cores === 3, `069-e1: 合体アタック中はバトル中スピリットのコアが減らない (${host.cores})`)

    // e2: バトル勝利で相手ライフ2個リザーブ
    const life0 = s.players.p2.life
    closeFlash(s)
    declareBlock(s, "p2", opp.instanceId)
    closeFlash(s)
    assert(s.players.p2.life === life0 - 2, `069-e2: バトル勝利で相手ライフ-2 (${life0}→${s.players.p2.life})`)
}

console.log("=== 19. BS44-078 遺跡草原（e1: 相手アタックステップライフ減少ドロー / e2a: Lv2トラッシュ保護 / e2b: Lv2手札保護） ===")
{
    // e1: 相手アタックステップでライフ-2 → 2ドロー
    const s = game("c078-e1")
    s.turnPlayer = "p2"
    s.phase = "attack"
    putNexus(s, "p1", C078, 0)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    const h0 = s.players.p1.hand.length
    resolveAction(s, "p2", opp, { type: "lifeCrush", dest: "reserve", count: 2 })
    assert(s.players.p1.hand.length === h0 + 2, `078-e1: ライフ2減少で2ドロー (${s.players.p1.hand.length - h0})`)

    // e2a・e2b: Lv2 でトラッシュと手札が効果を受けない
    const s2 = game("c078-e2")
    putNexus(s2, "p1", C078, 3) // Lv2
    s2.players.p1.trashCards = [VANILLA, C001]
    s2.players.p1.hand = [VANILLA, C001]
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2, { type: "moveCards", from: "trash", side: "opponent", dest: "excluded", count: "all" })
    assert(s2.players.p1.trashCards.length === 2, "078-e2a: Lv2でトラッシュは除外されない")
    resolveAction(s2, "p2", opp2, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(s2.players.p1.hand.length === 2, "078-e2b: Lv2で自分の手札は相手の効果を受けない")

    const s2Lv1 = game("c078-e2-lv1")
    putNexus(s2Lv1, "p1", C078, 0) // Lv1
    s2Lv1.players.p1.hand = [VANILLA, C001]
    const opp2Lv1 = putSpirit(s2Lv1, "p2", VANILLA, 1)
    resolveAction(s2Lv1, "p2", opp2Lv1, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(s2Lv1.players.p1.hand.length === 1, "078-e2b(負): Lv1では手札が破棄される")
}

console.log("=== 20. BS44-RV003 草原の狩人キングゲパルド（e1: ライフ3以上回復 / e2: ライフ3以下疲労デッキ下 / e3a・e3b: Lv2コア+1） ===")
{
    // ライフ3：e1（回復）と e2（疲労デッキ下）と e3a（Lv2コア+1）が全て同時成立
    const s = game("rv003-life3")
    s.phase = "attack"
    s.players.p1.life = 3
    const sp = putSpirit(s, "p1", CRV3, 3) // Lv2
    const oppRest = putSpirit(s, "p2", VANILLA, 1, true)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "RV003: ライフ3でLv2アタック")
    assert(sp.isRested === false, "RV003-e1: ライフ3以上でターン1回復")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRest.instanceId), "RV003-e2: ライフ3以下で相手疲労スピリットをデッキ下")
    assert(sp.cores === 4, `RV003-e3a: Lv2アタック時コア+1 (3→${sp.cores})`)

    // ライフ2：e1は回復しない、e2は戻る
    const sLow = game("rv003-life2")
    sLow.phase = "attack"
    sLow.players.p1.life = 2
    const spL = putSpirit(sLow, "p1", CRV3, 1) // Lv1
    const oppR2 = putSpirit(sLow, "p2", VANILLA, 1, true)
    assert(handleAction(sLow, "p1", { type: "attack", instanceId: spL.instanceId }) === null, "RV003(ライフ2): アタック")
    assert(spL.isRested === true, "RV003-e1(負): ライフ2では回復しない")
    assert(!sLow.players.p2.field.spirits.some((x) => x.instanceId === oppR2.instanceId), "RV003-e2: ライフ2でもデッキ下")
    assert(spL.cores === 1, "RV003-e3a(負): Lv1ではコア+1しない")

    // e3b: Lv2ブロック時コア+1
    const sBlk = game("rv003-e3b")
    sBlk.phase = "attack"
    sBlk.turnPlayer = "p2"
    const oppAtk = putSpirit(sBlk, "p2", VANILLA, 1)
    const spB = putSpirit(sBlk, "p1", CRV3, 3) // Lv2
    assert(handleAction(sBlk, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "RV003-e3b: 相手アタック")
    closeFlash(sBlk)
    declareBlock(sBlk, "p1", spB.instanceId)
    assert(spB.cores === 4, `RV003-e3b: Lv2ブロック時コア+1 (3→${spB.cores})`)
}

console.log("=== 21. BS44-X03 七大英雄獣 疾風王アキレウザー（e1: 煌臨剣獣コスト6以上自分ターン / e2: 耐性 / e3: Lv2重疲労→回復） ===")
{
    // e1: 自分ターンフラッシュで剣獣コスト6以上（CX03自身コスト8）に煌臨可／コスト5剣獣は不可
    const s = game("cx03-e1")
    const hostOk = putSpirit(s, "p1", CX03, 3) // 剣獣コスト8 Lv2
    const hostLow = putSpirit(s, "p1", C033, 1) // 剣獣コスト5
    s.players.p1.hand.push(CX03)
    enterP1AttackFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostLow.instanceId }) !== null, "X03-e1(負): コスト5剣獣には煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostOk.instanceId }) === null, "X03-e1: コスト8剣獣へ煌臨")

    // e2: 相手スピリット/アルティメット/ネクサス効果耐性
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 30000 } })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === hostOk.instanceId), "X03-e2: 相手スピリット効果を受けない")

    // e3: Lv2アタック時、相手スピリット1体重疲労→自分回復
    const s3 = game("cx03-e3")
    s3.phase = "attack"
    const x03 = putSpirit(s3, "p1", CX03, 3) // Lv2
    const opp = putSpirit(s3, "p2", VANILLA, 1)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: x03.instanceId }) === null, "X03-e3: Lv2アタック")
    assert(opp.heavyRested === true && x03.isRested === false, "X03-e3: 相手を重疲労させて回復")
}

console.log("=== 22. BS44-037 チタニウムクォーツ・リザード（e1a: 自分バーストセット時 / e1b: 相手バーストセット時バウンス） ===")
{
    const s1 = game("c037-own")
    putSpirit(s1, "p1", C037, 1)
    const opp1 = putSpirit(s1, "p2", VANILLA, 1)
    placeBurst(s1, "p1", C042)
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId) && s1.players.p2.hand.includes(VANILLA), "037-e1a: 自分バーストセット時相手スピリット手札バウンス")

    const s2 = game("c037-opp")
    putSpirit(s2, "p1", C037, 1)
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    placeBurst(s2, "p2", C042)
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId) && s2.players.p2.hand.includes(VANILLA), "037-e1b: 相手バーストセット時相手スピリット手札バウンス")
}

console.log("=== 23. BS44-042 スプレッド・トータス（e1: 手札破棄ライフ保護 / e2a・e2b: 召喚・ブロック時コア+1 / e3: 重装甲赤緑） ===")
{
    // e1: 相手効果でライフが減るとき手札から破棄して減らない
    const s = game("c042-e1")
    s.players.p1.hand.push(C042)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    const life0 = s.players.p1.life
    resolveAction(s, "p2", opp, { type: "lifeCrush", dest: "reserve", count: 2 })
    assert(s.players.p1.life === life0 && s.players.p1.trashCards.includes(C042), "042-e1: 手札から破棄して相手効果のライフ減少を0にした")

    // e2a: 召喚時+1コア / e3: Lv2【重装甲：赤/緑】
    const s2 = game("c042-e2-e3")
    const sp = putSpirit(s2, "p1", C042, 1) // Lv1
    const oppRed = putSpirit(s2, "p2", VANILLA, 1)
    const oppGrn = putSpirit(s2, "p2", C027, 1)
    const oppPur = putSpirit(s2, "p2", C016, 1)
    fireSummonTrigger(s2, "p1", sp)
    assert(sp.cores === 2, `042-e2a: 召喚時ボイドから+1コア (1→${sp.cores})`)
    // Lv2なので赤・緑の相手スピリット効果は受けず、紫は受ける
    resolveAction(s2, "p2", oppRed, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "042-e3: Lv2は【重装甲：赤】で赤スピリット効果を受けない")
    resolveAction(s2, "p2", oppGrn, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "042-e3: Lv2は【重装甲：緑】で緑スピリット効果を受けない")
    resolveAction(s2, "p2", oppPur, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "042-e3(負): 紫には重装甲が効かず破壊される")

    // Lv1では赤スピリット効果を受ける
    const s2Lv1 = game("c042-e3-lv1")
    const spLv1 = putSpirit(s2Lv1, "p1", C042, 1) // Lv1
    const oppRed1 = putSpirit(s2Lv1, "p2", VANILLA, 1)
    resolveAction(s2Lv1, "p2", oppRed1, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(!s2Lv1.players.p1.field.spirits.some((x) => x.instanceId === spLv1.instanceId), "042-e3(負): Lv1では赤スピリット効果を受ける")

    // e2b: ブロック時+1コア
    const s3 = game("c042-e2b")
    s3.phase = "attack"
    s3.turnPlayer = "p2"
    const oppAtk = putSpirit(s3, "p2", VANILLA, 1)
    const blk = putSpirit(s3, "p1", C042, 1)
    assert(handleAction(s3, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "042-e2b: 相手アタック")
    closeFlash(s3)
    declareBlock(s3, "p1", blk.instanceId)
    assert(blk.cores === 2, `042-e2b: ブロック時ボイドから+1コア (1→${blk.cores})`)
}

console.log("=== 24. BS44-047 巨砲機獣カリュドーン・ボアー（e1: 煌臨機獣コスト5以上 / e2a・e2b: 召喚・煌臨時バウンス＋相手アタックステップ終了 / e3: Lv3白ネクサスでシンボル+1） ===")
{
    // e2a: 召喚時バウンス（自分ターンなのでアタックステップ終了フラグは立たない）
    const sSum = game("c047-e2a")
    const oppS = putSpirit(sSum, "p2", VANILLA, 1)
    const spS = putSpirit(sSum, "p1", C047, 1)
    fireSummonTrigger(sSum, "p1", spS)
    assert(!sSum.players.p2.field.spirits.some((x) => x.instanceId === oppS.instanceId), "047-e2a: 召喚時相手スピリット1体手札バウンス")
    assert(sSum.endAttackStepAfterBattle !== true, "047-e2a(負): 相手アタックステップ外では終了フラグが立たない")

    // e1・e2b: 相手アタックステップ中に機獣コスト5以上（C047自身コスト8）へ煌臨 → バウンス＋バトル後アタックステップ終了
    const sK = game("c047-e1-e2b")
    sK.turnPlayer = "p2"
    sK.phase = "attack"
    const hostOk = putSpirit(sK, "p1", C047, 2) // 機獣コスト8
    const hostLow = putSpirit(sK, "p1", C042, 1) // 機獣コスト4
    const oppK = putSpirit(sK, "p2", VANILLA, 1)
    sK.players.p1.hand.push(C047)
    assert(handleAction(sK, "p2", { type: "attack", instanceId: oppK.instanceId }) === null, "047: 相手アタックでp1へフラッシュ優先権")
    assert(handleAction(sK, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostLow.instanceId }) !== null, "047-e1(負): コスト4機獣には煌臨できない")
    assert(handleAction(sK, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostOk.instanceId }) === null, "047-e1: 相手アタックステップに機獣コスト8へ煌臨")
    assert(!sK.players.p2.field.spirits.some((x) => x.instanceId === oppK.instanceId), "047-e2b: 煌臨時バウンス")
    assert(sK.endAttackStepAfterBattle === true, "047-e2b: 相手アタックステップ中なのでバトル後アタックステップ終了")

    // e3: Lv3で白ネクサスありなら白シンボル+1（計2、白ネクサス分+1と合わせて白シンボル合計3）
    const s3 = game("c047-e3")
    const sp3 = putSpirit(s3, "p1", C047, 4) // Lv3
    assert(countSymbols(s3.players.p1, ["white"]) === 1, "047-e3(負): 白ネクサス無しでは白シンボル1")
    putNexus(s3, "p1", C080, 0) // 白ネクサス（白シンボル1）
    assert(countSymbols(s3.players.p1, ["white"]) === 3, `047-e3: Lv3＋白ネクサスありで白シンボル+1（本体2+ネクサス1=3, 実際=${countSymbols(s3.players.p1, ["white"])}）`)
    sp3.cores = 2 // Lv2
    refreshLevelAsOverrides(s3)
    assert(countSymbols(s3.players.p1, ["white"]) === 2, "047-e3(負): Lv2では本体1+ネクサス1=2")
}

console.log("=== 25. BS44-080 氷柱の大陸橋（e1: 相手アタックステップライフ減少1まで / e2: Lv2手札5以下手札保護） ===")
{
    // e1: 相手アタックステップ、相手による自分ライフ減少は1まで
    const s = game("c080-e1")
    s.turnPlayer = "p2"
    s.phase = "attack"
    putNexus(s, "p1", C080, 0) // Lv1
    const opp = putSpirit(s, "p2", VANILLA, 1)
    const life0 = s.players.p1.life
    resolveAction(s, "p2", opp, { type: "lifeCrush", dest: "reserve", count: 3 })
    assert(s.players.p1.life === life0 - 1, `080-e1: 3点バーンでもライフ減少は1まで (${life0}→${s.players.p1.life})`)

    // e2: Lv2手札5枚以下で手札保護／6枚以上では保護されない
    const s2 = game("c080-e2-ok")
    putNexus(s2, "p1", C080, 1) // Lv2
    s2.players.p1.hand = [VANILLA, VANILLA, VANILLA] // 3枚 <= 5
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(s2.players.p1.hand.length === 3, "080-e2: Lv2手札3枚は相手効果を受けない")

    const s6 = game("c080-e2-6")
    putNexus(s6, "p1", C080, 1) // Lv2
    s6.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 6枚 > 5
    const opp6 = putSpirit(s6, "p2", VANILLA, 1)
    resolveAction(s6, "p2", opp6, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(s6.players.p1.hand.length === 5, "080-e2(負): 手札6枚以上では保護されず破棄される")
}

console.log("すべてのチェックに合格しました 🎉（part1998）")
