// smoke パート1927（BS43 u07 / SD42：既存部品で書ける15枚。SD42-008 は消滅時手札無償召喚が未実装のため対象外）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const HIBIKI = "SD42-001" // ディケイド響鬼（赤・コスト1・仮面/呪鬼）
const RYUKI = "SD42-002" // ディケイド龍騎（赤・コスト2・仮面/竜騎）
const BLADE = "SD42-003" // ディケイドブレイド（赤・コスト3・仮面/四道）
const DECADE = "SD42-006" // 仮面ライダーディケイド（赤・コスト4・仮面）
const FAIZ = "SD42-009" // ディケイドファイズ（赤・コスト5・仮面）
const MACHINE = "SD42-013" // マシンディケイダー（赤・ネクサス・コスト3）
const ILLUSION = "SD42-014" // ディケイドイリュージョン（赤・マジック・コスト4）
const KICK = "SD42-015" // ディメンションキック（赤・マジック・コスト4）
const GHOST = "SD42-CP01" // 仮面ライダーゴースト オレ魂（赤・コスト3・仮面/魔影）
const EXAID = "SD42-CP02" // 仮面ライダーエグゼイド アクションゲーマー レベル2（赤・コスト4・仮面/動玩）
const DRIVE = "SD42-CP03" // 仮面ライダードライブ タイプスピード（赤・コスト4・仮面/爆蒼）
const FOURZE = "SD42-CP04" // 仮面ライダーフォーゼ ベースステイツ（赤・コスト5・仮面/武装）
const OOO = "SD42-CP05" // 仮面ライダーオーズ タトバ コンボ（赤・コスト5・仮面/異合）
const WIZARD = "SD42-CP06" // 仮面ライダーウィザード フレイムスタイル（赤・コスト5・仮面/導魔）
const GAIM = "SD42-CP07" // 仮面ライダー鎧武 オレンジアームズ（赤・コスト7・仮面/主君）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000・バニラ）
const BABOON = "BS01-009" // ヴォルク・バブーン（赤・コスト3・BP4000/6000・バニラ）
const GAULUM = "BS01-032" // ガウルム（紫・コスト3・Lv2 BP5000・破壊時手札戻り）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const DRAW2 = "BS01-117" // ダブルドロー（赤・マジック・コスト4・軽減赤2）
const FLAME = "BS01-121" // フレイムダンス（赤・マジック・フラッシュ BP4000以下破壊）
const POISON = "BS01-129" // ポイズンシュート（紫・マジック・フラッシュ コア1個除去）
const BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（赤・ブレイヴ・コスト5・合体条件コスト3以上）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Lv3 BP6000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HIBIKI).name === "ディケイド響鬼" && getCard(HIBIKI).cost === 1, "HIBIKI確認")
    assert(getCard(RYUKI).name === "ディケイド龍騎" && getCard(RYUKI).cost === 2, "RYUKI確認")
    assert(getCard(BLADE).name === "ディケイドブレイド" && getCard(BLADE).cost === 3, "BLADE確認")
    assert(getCard(DECADE).name === "仮面ライダーディケイド" && getCard(DECADE).cost === 4, "DECADE確認")
    assert(getCard(FAIZ).name === "ディケイドファイズ" && getCard(FAIZ).cost === 5, "FAIZ確認")
    assert(getCard(MACHINE).name === "マシンディケイダー" && getCard(MACHINE).type === "nexus", "MACHINE確認")
    assert(getCard(ILLUSION).name === "ディケイドイリュージョン" && getCard(ILLUSION).type === "magic", "ILLUSION確認")
    assert(getCard(KICK).name === "ディメンションキック" && getCard(KICK).type === "magic", "KICK確認")
    assert(getCard(GHOST).name === "仮面ライダーゴースト オレ魂" && getCard(GHOST).cost === 3, "GHOST確認")
    assert(getCard(EXAID).name === "仮面ライダーエグゼイド アクションゲーマー レベル2" && getCard(EXAID).cost === 4, "EXAID確認")
    assert(getCard(DRIVE).name === "仮面ライダードライブ タイプスピード" && getCard(DRIVE).cost === 4, "DRIVE確認")
    assert(getCard(FOURZE).name === "仮面ライダーフォーゼ ベースステイツ" && getCard(FOURZE).cost === 5, "FOURZE確認")
    assert(getCard(OOO).name === "仮面ライダーオーズ タトバ コンボ" && getCard(OOO).cost === 5, "OOO確認")
    assert(getCard(WIZARD).name === "仮面ライダーウィザード フレイムスタイル" && getCard(WIZARD).cost === 5, "WIZARD確認")
    assert(getCard(GAIM).name === "仮面ライダー鎧武 オレンジアームズ" && getCard(GAIM).cost === 7, "GAIM確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(GAULUM).name === "ガウルム" && getCard(GAULUM).type === "spirit", "GAULUM確認")
    assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus", "NEXUS確認")
    assert(getCard(FLAME).name === "フレイムダンス" && getCard(FLAME).type === "magic", "FLAME確認")
    assert(getCard(POISON).name === "ポイズンシュート" && getCard(POISON).type === "magic", "POISON確認")
    assert(getCard(BRAVE).name === "砲凰竜フェニック・キャノン" && getCard(BRAVE).type === "brave", "BRAVE確認")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULT確認")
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

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

function castFlashMagic(s: GameState, pid: PlayerId, handIndex: number, targetInstanceId?: string): void {
    if (s.isFlashTiming && s.priorityPlayer !== pid) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
    handleAction(
        s,
        pid,
        targetInstanceId !== undefined
            ? { type: "castMagic", handIndex, timing: "flash", targetInstanceId }
            : { type: "castMagic", handIndex, timing: "flash" },
    )
}

console.log("=== 1. SD42-001 ディケイド響鬼（e1 軽減シンボル追加 / e2 仮面BP+2000） ===")
{
    const s = game("sd42-001")
    const hibiki = putSpirit(s, "p1", HIBIKI, 1) // Lv1
    const ryuki = putSpirit(s, "p1", RYUKI, 1)
    const van = putSpirit(s, "p1", VANILLA, 1)
    const s1 = game("sd42-001-e1")
    putSpirit(s1, "p1", HIBIKI, 1)
    assert(effectiveCost(s1, "p1", getCard(DECADE)) === 2, "メイン中: 響鬼1体で仮面スピリット(コスト4/赤3)が赤2軽減→コスト2")
    assert(effectiveCost(s1, "p1", getCard(DRAW2)) === 3, "メイン中: マジック(コスト4/赤2)は追加シンボルなし→コスト3")
    s1.phase = "attack"
    assert(effectiveCost(s1, "p1", getCard(DECADE)) === 3, "アタックステップ中は追加シンボルなし→コスト3")
    // e2: Lv1ではBP+2000されない
    s.phase = "attack"
    assert(effectiveBp(s, "p1", hibiki) === 1000, "Lv1ではBP+2000なし")
    assert(effectiveBp(s, "p1", ryuki) === 2000, "Lv1響鬼では味方仮面もBP+2000なし")
    // Lv2（コア4）で自分のアタックステップ中のみ仮面すべてBP+2000
    hibiki.cores = 4
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", hibiki) === 7000, "Lv2・自分アタックステップ: 自身5000+2000=7000")
    assert(effectiveBp(s, "p1", ryuki) === 4000, "Lv2・自分アタックステップ: 味方仮面2000+2000=4000")
    assert(effectiveBp(s, "p1", van) === 1000, "Lv2・自分アタックステップ: 非仮面は変化なし")
    s.phase = "main"
    assert(effectiveBp(s, "p1", hibiki) === 5000, "メインステップはBP+2000なし")
}

console.log("=== 2. SD42-002 ディケイド龍騎（e1 Lv2/3アタック時1ドロー） ===")
{
    const s1 = game("sd42-002-lv1")
    const r1 = putSpirit(s1, "p1", RYUKI, 1)
    s1.players.p1.hand = []
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: r1.instanceId })
    assert(s1.players.p1.hand.length === 0, "Lv1アタック時はドローしない")

    const s2 = game("sd42-002-lv2")
    const r2 = putSpirit(s2, "p1", RYUKI, 2)
    s2.players.p1.hand = []
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: r2.instanceId })
    assert(s2.players.p1.hand.length === 1, "Lv2アタック時は1枚ドロー")
}

console.log("=== 3. SD42-003 ディケイドブレイド（e1 召喚時相手ネクサス破壊 / e2 Lv2/3アタック時BP+4000） ===")
{
    const s = game("sd42-003")
    putNexus(s, "p2", NEXUS, 0)
    s.players.p1.hand = [BLADE]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2で召喚
    assert(s.players.p2.field.nexuses.length === 0, "召喚時: 相手のネクサス1つを破壊")
    const blade = s.players.p1.field.spirits[0]!
    assert(effectiveBp(s, "p1", blade) === 4000, "アタック前はBP4000")
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: blade.instanceId })
    assert(effectiveBp(s, "p1", blade) === 8000, "Lv2アタック中: BP4000+4000=8000")
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(effectiveBp(s, "p1", blade) === 4000, "バトル終了後はBP4000に戻る")

    const s2 = game("sd42-003-lv1")
    const b1 = putSpirit(s2, "p1", BLADE, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: b1.instanceId })
    assert(effectiveBp(s2, "p1", b1) === 2000, "Lv1アタック中はBP2000のまま")
}

console.log("=== 4. SD42-006 仮面ライダーディケイド（e1 自分アタックステップ開始時 仮面コスト4以下無償召喚） ===")
{
    const s = game("sd42-006-ok")
    putSpirit(s, "p1", DECADE, 1)
    s.players.p1.hand = [RYUKI] // コスト2・仮面
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.players.p1.field.spirits.length === 2 && s.players.p1.hand.length === 0, "アタックステップ開始時にコスト4以下の仮面を無償召喚")

    // 対話ありで断る場面
    const sDecline = game("sd42-006-decline", true)
    putSpirit(sDecline, "p1", DECADE, 1)
    sDecline.players.p1.hand = [RYUKI]
    handleAction(sDecline, "p1", { type: "nextPhase" })
    assert(sDecline.pendingChoice !== null, "任意召喚の確認が出る")
    handleAction(sDecline, "p1", { type: "resolveChoice" })
    assert(sDecline.players.p1.field.spirits.length === 1 && sDecline.players.p1.hand.length === 1, "断ると手札に残る")

    // コスト5の仮面は対象外
    const sFail = game("sd42-006-cost5")
    putSpirit(sFail, "p1", DECADE, 1)
    sFail.players.p1.hand = [FAIZ] // コスト5・仮面
    handleAction(sFail, "p1", { type: "nextPhase" })
    assert(sFail.players.p1.field.spirits.length === 1 && sFail.players.p1.hand.length === 1, "コスト5の仮面は召喚できない")
}

console.log("=== 5. SD42-009 ディケイドファイズ（e1 召喚時BP6000以下破壊＋効果発揮なし / e2 Lv2バトル勝利時ライフ1点） ===")
{
    // e1: ガウルムLv2(BP5000・破壊時手札戻り)を破壊し、破壊時効果を発揮させない
    const s1 = game("sd42-009-e1")
    putSpirit(s1, "p2", GAULUM, 3) // Lv2 BP5000
    s1.players.p2.hand = []
    s1.players.p1.hand = [FAIZ]
    handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1.players.p2.field.spirits.length === 0, "相手のBP5000を破壊")
    assert(s1.players.p2.trashCards.includes(GAULUM) && !s1.players.p2.hand.includes(GAULUM), "破壊時効果は発揮されず手札に戻らずトラッシュへ")

    // e1不発: BP8000は破壊されない
    const s1b = game("sd42-009-e1-high")
    putSpirit(s1b, "p2", GAIM, 3) // Lv2 BP8000
    s1b.players.p1.hand = [FAIZ]
    handleAction(s1b, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1b.players.p2.field.spirits.length === 1, "BP8000は破壊されない")

    // e2: Lv2アタック時バトル勝利で相手ライフ-1
    const s2 = game("sd42-009-e2-atk")
    const f = putSpirit(s2, "p1", FAIZ, 3) // Lv2 BP8000
    const opp = putSpirit(s2, "p2", VANILLA, 1) // BP1000
    const lifeBefore = s2.players.p2.life
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: f.instanceId })
    closeFlash(s2)
    handleAction(s2, "p2", { type: "block", instanceId: opp.instanceId })
    closeFlash(s2)
    assert(s2.players.p2.life === lifeBefore - 1, "Lv2アタック時BP勝利で相手ライフ-1")

    // e2: Lv2ブロック時バトル勝利でも相手ライフ-1
    const s2b = game("sd42-009-e2-blk")
    const atk = putSpirit(s2b, "p1", VANILLA, 1) // BP1000
    const blk = putSpirit(s2b, "p2", FAIZ, 3) // Lv2 BP8000
    const p1LifeBefore = s2b.players.p1.life
    handleAction(s2b, "p1", { type: "nextPhase" })
    handleAction(s2b, "p1", { type: "attack", instanceId: atk.instanceId })
    closeFlash(s2b)
    handleAction(s2b, "p2", { type: "block", instanceId: blk.instanceId })
    closeFlash(s2b)
    assert(s2b.players.p1.life === p1LifeBefore - 1, "Lv2ブロック時BP勝利でも相手ライフ-1")

    // e2不発: Lv1アタック時バトル勝利ではライフは減らない
    const s2c = game("sd42-009-e2-lv1")
    const f1 = putSpirit(s2c, "p1", FAIZ, 1) // Lv1 BP5000
    const opp1 = putSpirit(s2c, "p2", VANILLA, 1) // BP1000
    const lifeBefore1 = s2c.players.p2.life
    handleAction(s2c, "p1", { type: "nextPhase" })
    handleAction(s2c, "p1", { type: "attack", instanceId: f1.instanceId })
    closeFlash(s2c)
    handleAction(s2c, "p2", { type: "block", instanceId: opp1.instanceId })
    closeFlash(s2c)
    assert(s2c.players.p2.life === lifeBefore1, "Lv1バトル勝利ではライフは減らない")
}

console.log("=== 6. SD42-013 マシンディケイダー（e1 仮面ブロック時1ドロー / e2 Lv2相手アタック時ライフ減少でBP7000以下破壊） ===")
{
    const s1 = game("sd42-013-e1-ok")
    putNexus(s1, "p1", MACHINE, 0) // Lv1
    const h = putSpirit(s1, "p1", HIBIKI, 1)
    const opp = putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p1.hand = []
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: h.instanceId })
    closeFlash(s1)
    handleAction(s1, "p2", { type: "block", instanceId: opp.instanceId })
    assert(s1.players.p1.hand.length === 1, "仮面がブロックされたとき1ドロー")

    const s1b = game("sd42-013-e1-no")
    putNexus(s1b, "p1", MACHINE, 0)
    const v = putSpirit(s1b, "p1", VANILLA, 1)
    const opp2 = putSpirit(s1b, "p2", VANILLA, 1)
    s1b.players.p1.hand = []
    handleAction(s1b, "p1", { type: "nextPhase" })
    handleAction(s1b, "p1", { type: "attack", instanceId: v.instanceId })
    closeFlash(s1b)
    handleAction(s1b, "p2", { type: "block", instanceId: opp2.instanceId })
    assert(s1b.players.p1.hand.length === 0, "非仮面がブロックされてもドローしない")

    // e2: Lv2 相手アタックステップにライフが減ったとき BP7000以下を1体破壊
    const s2 = game("sd42-013-e2-ok")
    putNexus(s2, "p2", MACHINE, 1) // Lv2
    const p1Atk = putSpirit(s2, "p1", BABOON, 1) // BP4000
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: p1Atk.instanceId })
    closeFlash(s2)
    handleAction(s2, "p2", { type: "takeLife" })
    assert(s2.players.p1.field.spirits.length === 0, "Lv2: 相手アタックステップのライフ減少でBP7000以下を破壊")

    // e2不発: Lv1のときは破壊しない
    const s2b = game("sd42-013-e2-lv1")
    putNexus(s2b, "p2", MACHINE, 0) // Lv1
    const p1Atk2 = putSpirit(s2b, "p1", BABOON, 1)
    handleAction(s2b, "p1", { type: "nextPhase" })
    handleAction(s2b, "p1", { type: "attack", instanceId: p1Atk2.instanceId })
    closeFlash(s2b)
    handleAction(s2b, "p2", { type: "takeLife" })
    assert(s2b.players.p1.field.spirits.length === 1, "Lv1ではライフ減少しても破壊しない")
}

console.log("=== 7. SD42-014 ディケイドイリュージョン（e1 消滅/破壊後バースト / e2 メイン2ドロー） ===")
{
    // e1: 相手効果による破壊でバースト発動 → ディケイド召喚(召喚時発揮なし)＋残り破棄＋thenPayメイン2ドロー
    const s1 = game("sd42-014-e1-dest")
    const atk = putSpirit(s1, "p1", VANILLA, 1)
    putNexus(s1, "p1", NEXUS, 0) // BLADEの召喚時が出ないことの確認用
    const victim = putSpirit(s1, "p2", VANILLA, 1) // 破壊対象
    placeBurst(s1, "p2", ILLUSION)
    s1.players.p2.deck = [BLADE, VANILLA, VANILLA, VANILLA, VANILLA] // 上3枚にBLADE(ディケイド含む)
    s1.players.p2.hand = []
    s1.players.p1.hand = [FLAME]
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId })
    castFlashMagic(s1, "p1", 0, victim.instanceId)
    assert(s1.players.p2.field.spirits.some((sp) => sp.cardId === BLADE), "バースト: ディケイドを含むBLADEを無償召喚")
    assert(s1.players.p1.field.nexuses.length === 1, "バースト: 召喚時効果は発揮されない（ネクサスが残る）")
    assert(s1.players.p2.trashCards.filter((c) => c === VANILLA).length >= 2, "バースト: 残りのオープンカードは破棄される")
    assert(s1.players.p2.hand.length === 2, "バースト: thenPayでメイン効果(2ドロー)も発揮")

    // e1: 相手効果による消滅でもバースト発動
    const s1v = game("sd42-014-e1-vanish")
    const atk2 = putSpirit(s1v, "p1", VANILLA, 1)
    const victim2 = putSpirit(s1v, "p2", VANILLA, 1) // コア1個→ポイズンシュートで消滅
    placeBurst(s1v, "p2", ILLUSION)
    s1v.players.p2.deck = [RYUKI, VANILLA, VANILLA, VANILLA, VANILLA]
    s1v.players.p1.hand = [POISON]
    handleAction(s1v, "p1", { type: "nextPhase" })
    handleAction(s1v, "p1", { type: "attack", instanceId: atk2.instanceId })
    castFlashMagic(s1v, "p1", 0, victim2.instanceId)
    assert(s1v.players.p2.field.spirits.some((sp) => sp.cardId === RYUKI), "バースト: 相手効果による消滅後にも発動してRYUKI召喚")

    // e2: メイン効果 2ドロー
    const s2 = game("sd42-014-e2")
    s2.players.p1.hand = [ILLUSION]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s2.players.p1.hand.length === 2, "メイン効果: 2枚ドロー")
}

console.log("=== 8. SD42-015 ディメンションキック（e1 ディケイドアタック中コスト2 / e2 フラッシュBP10000/15000破壊） ===")
{
    const s1 = game("sd42-015-e1")
    const d = putSpirit(s1, "p1", HIBIKI, 1)
    putSpirit(s1, "p1", VANILLA, 1) // 赤シンボル2つ
    s1.players.p1.hand = [KICK]
    assert(effectiveCost(s1, "p1", getCard(KICK)) === 2, "アタック前: 元コスト4-赤2=2")
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: d.instanceId })
    assert(effectiveCost(s1, "p1", getCard(KICK)) === 0, "ディケイドアタック中: コスト2-赤2=0（Q26632）")

    const s1b = game("sd42-015-e1-no")
    const v = putSpirit(s1b, "p1", VANILLA, 1)
    putSpirit(s1b, "p1", VANILLA, 1)
    s1b.players.p1.hand = [KICK]
    handleAction(s1b, "p1", { type: "nextPhase" })
    handleAction(s1b, "p1", { type: "attack", instanceId: v.instanceId })
    assert(effectiveCost(s1b, "p1", getCard(KICK)) === 2, "非ディケイドアタック中: 元コスト4-赤2=2")

    // e2: 仮面がいればBP12000(15000以下)を破壊できる
    const s2 = game("sd42-015-e2-kamen")
    const k = putSpirit(s2, "p1", HIBIKI, 1)
    putSpirit(s2, "p2", GAIM, 5) // Lv3 BP12000
    s2.players.p1.hand = [KICK]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: k.instanceId })
    castFlashMagic(s2, "p1", 0)
    assert(s2.players.p2.field.spirits.length === 0, "仮面あり: BP12000(15000以下)を破壊")

    // e2: 仮面がいなければBP10000以下のみ（BP8000は破壊）
    const s2b = game("sd42-015-e2-nokamen")
    const v2 = putSpirit(s2b, "p1", VANILLA, 1)
    putSpirit(s2b, "p2", GAIM, 3) // Lv2 BP8000
    s2b.players.p1.hand = [KICK]
    handleAction(s2b, "p1", { type: "nextPhase" })
    handleAction(s2b, "p1", { type: "attack", instanceId: v2.instanceId })
    castFlashMagic(s2b, "p1", 0)
    assert(s2b.players.p2.field.spirits.length === 0, "仮面なし: BP8000(10000以下)を破壊")
}

console.log("=== 9. SD42-CP01 仮面ライダーゴースト オレ魂（e1 召喚時トラッシュ仮面回収 / e2 Lv2相手効果破壊時手札戻り） ===")
{
    const s1 = game("sd42-cp01-e1")
    s1.players.p1.trashCards = [HIBIKI, VANILLA]
    s1.players.p1.hand = [GHOST]
    handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1.players.p1.hand.includes(HIBIKI) && !s1.players.p1.trashCards.includes(HIBIKI), "召喚時: トラッシュの仮面を手札に回収")

    // e2: Lv2で相手の効果により破壊されたとき手札に戻る
    const s2 = game("sd42-cp01-e2-ok")
    const atk = putSpirit(s2, "p1", VANILLA, 1)
    const ghost = putSpirit(s2, "p2", GHOST, 3) // Lv2 BP4000
    s2.players.p1.hand = [FLAME] // BP4000以下破壊
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    castFlashMagic(s2, "p1", 0, ghost.instanceId)
    assert(s2.players.p2.hand.includes(GHOST) && !s2.players.p2.trashCards.includes(GHOST), "Lv2: 相手効果破壊で手札に戻る")

    // e2不発: Lv1のときはトラッシュへ行く
    const s2b = game("sd42-cp01-e2-lv1")
    const atk2 = putSpirit(s2b, "p1", VANILLA, 1)
    const ghost1 = putSpirit(s2b, "p2", GHOST, 1) // Lv1 BP2000
    s2b.players.p1.hand = [FLAME]
    handleAction(s2b, "p1", { type: "nextPhase" })
    handleAction(s2b, "p1", { type: "attack", instanceId: atk2.instanceId })
    castFlashMagic(s2b, "p1", 0, ghost1.instanceId)
    assert(s2b.players.p2.trashCards.includes(GHOST) && !s2b.players.p2.hand.includes(GHOST), "Lv1: 相手効果破壊で手札に戻らずトラッシュへ")
}

console.log("=== 10. SD42-CP02 仮面ライダーエグゼイド（e1 ソウルコアありアタック時最高Lv / e2 Lv2アタック時BP6000以下破壊＆1ドロー） ===")
{
    // ソウルコア1個（本来Lv1）でアタック → 最高Lv(Lv2)になり BP7000 かつ e2 も発揮
    const s1 = game("sd42-cp02-soul")
    const ex = putSpirit(s1, "p1", EXAID, 1)
    s1.players.p1.soulCore = { zone: "instance", instanceId: ex.instanceId }
    putSpirit(s1, "p2", BABOON, 1) // BP4000
    s1.players.p1.hand = []
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: ex.instanceId })
    assert(effectiveBp(s1, "p1", ex) === 7000, "ソウルコアありアタック中: 最高Lv(Lv2)扱いでBP7000")
    assert(s1.players.p2.field.spirits.length === 0 && s1.players.p1.hand.length === 1, "Lv2扱いでBP6000以下破壊＆1ドローも発揮")

    // ソウルコアなし1個（Lv1）でアタック → Lv1のまま、e2不発
    const s2 = game("sd42-cp02-nosoul")
    const ex2 = putSpirit(s2, "p1", EXAID, 1)
    putSpirit(s2, "p2", BABOON, 1)
    s2.players.p1.hand = []
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: ex2.instanceId })
    assert(effectiveBp(s2, "p1", ex2) === 4000, "ソウルコアなしLv1: BP4000のまま")
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p1.hand.length === 0, "Lv1のままなので破壊もドローも起きない")
}

console.log("=== 11. SD42-CP03 仮面ライダードライブ（e1 真・激突 / e2a Lv2アタック時BP+5000 / e2b BP勝利時2ドロー） ===")
{
    // e1: 【真・激突】アルティメットにもブロックを強制
    const s1 = game("sd42-cp03-e1")
    const dr = putSpirit(s1, "p1", DRIVE, 1) // Lv1
    putUltimate(s1, "p2", ULT, 1) // アルティメット
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: dr.instanceId })
    closeFlash(s1)
    const lifeBefore = s1.players.p2.life
    handleAction(s1, "p2", { type: "takeLife" })
    assert(s1.players.p2.life === lifeBefore && s1.battle !== null, "真・激突: アルティメットがいるときライフ受け不可")

    // e2a + e2b: Lv2(元BP5000)アタック時BP+5000=10000でBP8000に勝利 → 2ドロー
    const s2 = game("sd42-cp03-e2")
    const dr2 = putSpirit(s2, "p1", DRIVE, 3) // Lv2 BP5000
    const opp = putSpirit(s2, "p2", GAIM, 3) // Lv2 BP8000
    s2.players.p1.hand = []
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: dr2.instanceId })
    assert(effectiveBp(s2, "p1", dr2) === 10000, "Lv2アタック中: BP5000+5000=10000")
    closeFlash(s2)
    handleAction(s2, "p2", { type: "block", instanceId: opp.instanceId })
    closeFlash(s2)
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p1.hand.length === 2, "Lv2 BP勝利で2枚ドロー")

    // e2不発: Lv1ではBP+5000も2ドローもなし
    const s2b = game("sd42-cp03-e2-lv1")
    const dr1 = putSpirit(s2b, "p1", DRIVE, 1) // Lv1 BP4000
    const opp1 = putSpirit(s2b, "p2", VANILLA, 1) // BP1000
    s2b.players.p1.hand = []
    handleAction(s2b, "p1", { type: "nextPhase" })
    handleAction(s2b, "p1", { type: "attack", instanceId: dr1.instanceId })
    assert(effectiveBp(s2b, "p1", dr1) === 4000, "Lv1アタック中: BP4000のまま")
    closeFlash(s2b)
    handleAction(s2b, "p2", { type: "block", instanceId: opp1.instanceId })
    closeFlash(s2b)
    assert(s2b.players.p1.hand.length === 0, "Lv1 BP勝利ではドローしない")
}

console.log("=== 12. SD42-CP04 仮面ライダーフォーゼ（e1 召喚時ブレイヴ無償召喚 / e2 合体時Lv2アタック時BP10000以下バウンス） ===")
{
    // e1 + e2: 召喚時にブレイヴを無償召喚（合体またはスピリット状態→合体）→ Lv2アタック時に相手のBP8000を手札に戻す
    const s1 = game("sd42-cp04-ok")
    putSpirit(s1, "p2", GAIM, 3) // Lv2 BP8000
    s1.players.p1.hand = [FOURZE, BRAVE]
    handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2で召喚
    const fourze = s1.players.p1.field.spirits.find((sp) => sp.cardId === FOURZE)!
    const braveInst = s1.players.p1.field.spirits.find((sp) => sp.cardId === BRAVE)
    assert(
        s1.players.p1.hand.length === 0 && (s1.players.p1.field.combinedBraves.length === 1 || braveInst !== undefined),
        "召喚時: 手札のブレイヴを無償召喚",
    )
    if (braveInst) {
        handleAction(s1, "p1", { type: "combineBrave", braveInstanceId: braveInst.instanceId, hostInstanceId: fourze.instanceId })
    }
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: fourze.instanceId })
    assert(s1.players.p2.field.spirits.length === 0 && s1.players.p2.hand.includes(GAIM), "合体時Lv2アタック: BP8000を手札に戻す")

    // e2不発: 非合体時はバウンスしない
    const s2 = game("sd42-cp04-uncombined")
    const f2 = putSpirit(s2, "p1", FOURZE, 3) // Lv2・非合体
    putSpirit(s2, "p2", GAIM, 3) // BP8000
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: f2.instanceId })
    assert(s2.players.p2.field.spirits.length === 1, "非合体時は手札に戻さない")
}

console.log("=== 13. SD42-CP05 仮面ライダーオーズ（e1 Lv1-3ドロー / e2 Lv2-3破壊 / e3 Lv3疲労） ===")
{
    const s1 = game("sd42-cp05-lv1")
    const o1 = putSpirit(s1, "p1", OOO, 1)
    const t1 = putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p1.hand = []
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: o1.instanceId })
    assert(s1.players.p1.hand.length === 1 && s1.players.p2.field.spirits.length === 1 && !t1.isRested, "Lv1: 1ドローのみ（破壊・疲労なし）")

    const s2 = game("sd42-cp05-lv2")
    const o2 = putSpirit(s2, "p1", OOO, 3)
    putSpirit(s2, "p2", VANILLA, 1) // 破壊対象
    const t2 = putSpirit(s2, "p2", GAIM, 3) // BP8000 残る
    s2.players.p1.hand = []
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: o2.instanceId })
    assert(s2.players.p1.hand.length === 1 && s2.players.p2.field.spirits.length === 1 && !t2.isRested, "Lv2: 1ドロー＋破壊（疲労なし）")

    // Lv3: ドロー＋破壊＋疲労
    const s3 = game("sd42-cp05-lv3")
    const o3 = putSpirit(s3, "p1", OOO, 4)
    const t3 = putSpirit(s3, "p2", GAIM, 3) // BP8000→疲労対象
    putSpirit(s3, "p2", VANILLA, 1) // 破壊対象
    s3.players.p1.hand = []
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: o3.instanceId })
    assert(s3.players.p1.hand.length === 1 && s3.players.p2.field.spirits.length === 1 && t3.isRested, "Lv3: 1ドロー＋破壊＋疲労")
}

console.log("=== 14. SD42-CP06 仮面ライダーウィザード（e1 召喚時5枚オープン→スピリット1枚手札 / e2 Lv2-3仮面アタック時BP以下破壊） ===")
{
    const s1 = game("sd42-cp06-e1")
    s1.players.p1.deck = [DRAW2, DRAW2, RYUKI, DRAW2, DRAW2, VANILLA]
    s1.players.p1.hand = [WIZARD]
    handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2で召喚
    assert(s1.players.p1.hand.includes(RYUKI), "召喚時: オープンした5枚からスピリット1枚を手札へ")
    assert(s1.players.p1.deck.length === 5 && s1.players.p1.deck[0] === VANILLA, "召喚時: 残り4枚はデッキの下へ戻る")

    const s2 = game("sd42-cp06-e2-ok")
    putSpirit(s2, "p1", WIZARD, 3) // Lv2
    const r = putSpirit(s2, "p1", RYUKI, 2) // Lv2 BP3000
    putSpirit(s2, "p2", VANILLA, 1) // BP1000（破壊対象）
    putSpirit(s2, "p2", GAIM, 3) // BP8000（対象外）
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: r.instanceId })
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]?.cardId === GAIM, "Lv2: 仮面アタック時にそのBP以下の相手を破壊")

    const s2b = game("sd42-cp06-e2-no")
    putSpirit(s2b, "p1", WIZARD, 3) // Lv2
    const v = putSpirit(s2b, "p1", VANILLA, 1)
    putSpirit(s2b, "p2", VANILLA, 1)
    handleAction(s2b, "p1", { type: "nextPhase" })
    handleAction(s2b, "p1", { type: "attack", instanceId: v.instanceId })
    assert(s2b.players.p2.field.spirits.length === 1, "非仮面のアタックでは破壊しない")
}

console.log("=== 15. SD42-CP07 仮面ライダー鎧武（e1 召喚時BP15000以下破壊 / e2 Lv2-3アタック時赤シンボル+1） ===")
{
    const s1 = game("sd42-cp07-e1")
    putSpirit(s1, "p2", GAIM, 5) // Lv3 BP12000
    s1.players.p1.hand = [GAIM]
    handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2で召喚
    assert(s1.players.p2.field.spirits.length === 0, "召喚時: BP12000(15000以下)を破壊")

    const gaim = s1.players.p1.field.spirits[0]!
    const lifeBefore = s1.players.p2.life
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: gaim.instanceId })
    closeFlash(s1)
    handleAction(s1, "p2", { type: "takeLife" })
    assert(s1.players.p2.life === lifeBefore - 2, "Lv2アタック時: 赤シンボル+1でライフ2点減少")

    const s2 = game("sd42-cp07-e2-lv1")
    const g1 = putSpirit(s2, "p1", GAIM, 1) // Lv1
    const lifeBefore2 = s2.players.p2.life
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: g1.instanceId })
    closeFlash(s2)
    handleAction(s2, "p2", { type: "takeLife" })
    assert(s2.players.p2.life === lifeBefore2 - 1, "Lv1アタック時: シンボル追加なしでライフ1点減少")
}

console.log("すべてのチェックに合格しました 🎉（part1927）")
