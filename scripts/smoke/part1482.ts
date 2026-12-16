// smoke パート1482（PROMO15 u04：P15-21〜P15-25 の効果と placeUnblockable の whileEntry 接続）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { boardResistanceAgainst } from "../../shared/rules/resistance"

const P21 = "P15-21" // センリュウカク・影刀羅（白・アルティメット・コスト6）
const P22 = "P15-22" // シスターズシンドローム（黄・マジック・コスト4・歌）
const P23 = "P15-23" // 戦国ジークヴルム（赤・スピリット・コスト6・武竜/星竜）
const P24 = "P15-24" // 波武者ドルツグ（青・スピリット・コスト5・Sバースト）
const P25 = "P15-25" // 偽牙皇ゲルベロード（青・ブレイヴ・コスト5・合体条件コスト5以上）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000）
const ULT5 = "BS25-054" // アルティメット・バクルス（紫・アルティメット・コスト5・Lv3 BP7000）
const ULT6_STAR = "BS26-X03" // アルティメット・ジークヴルム・ノヴァ（赤・アルティメット・星竜）
const NOVA = "BS09-X35" // 超神星龍ジークヴルム・ノヴァ（赤・スピリット・コスト8・星竜）
const SHINY = "BSC18-001" // ［オレンジスマイル］ラン・ブレイセア（黄・スピリット・シャイニーハーツ）
const ULT_BRAVE = "BS29-055" // コスト3以上のスピリット/アルティメットに合体できるブレイヴ

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(P21).name === "センリュウカク・影刀羅" && getCard(P21).type === "ultimate", "P15-21はセンリュウカク・影刀羅")
    assert(getCard(P22).name === "シスターズシンドローム" && getCard(P22).type === "magic", "P15-22はシスターズシンドローム")
    assert(getCard(P23).name === "戦国ジークヴルム" && getCard(P23).type === "spirit", "P15-23は戦国ジークヴルム")
    assert(getCard(P24).name === "波武者ドルツグ" && getCard(P24).type === "spirit", "P15-24は波武者ドルツグ")
    assert(getCard(P25).name === "偽牙皇ゲルベロード" && getCard(P25).type === "brave", "P15-25は偽牙皇ゲルベロード")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1")
    assert(getCard(ULT5).name === "アルティメット・バクルス" && getCard(ULT5).type === "ultimate" && getCard(ULT5).cost === 5, "ULT5はコスト5アルティメット")
    assert(getCard(ULT6_STAR).name === "アルティメット・ジークヴルム・ノヴァ" && getCard(ULT6_STAR).type === "ultimate", "ULT6_STARは星竜アルティメット")
    assert(getCard(NOVA).name === "超神星龍ジークヴルム・ノヴァ" && getCard(NOVA).cost === 8, "NOVAはコスト8星竜")
    assert(getCard(SHINY).team?.includes("シャイニーハーツ") === true, "SHINYはシャイニーハーツ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "purple" })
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

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function setSoulOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

function closeFlash(s: GameState): void {
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
}

console.log("=== 1. P15-21 センリュウカク・影刀羅（召喚条件・超装甲・ソウルドライブ＋whileEntry） ===")
{
    // 召喚条件：ライフ5では不可、ライフ4で可
    const s1 = game("p21-summon")
    s1.players.p1.hand = [P21]
    s1.players.p1.life = 5
    const rFail = handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(rFail !== null, "ライフ5ではP15-21を召喚できない")
    s1.players.p1.life = 4
    const rOk = handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(rOk === null && s1.players.p1.field.ultimates.some((u) => u.cardId === P21), "ライフ4でP15-21を召喚できる")

    // 超装甲：赤/紫/白/青のアルティメット効果を受けず、緑/黄は受ける
    const u = s1.players.p1.field.ultimates[0]!
    assert(boardResistanceAgainst(s1, "p1", u, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "ultimate", sourceColors: ["blue"] }) !== null, "超装甲で青アルティメットの効果を防ぐ")
    assert(boardResistanceAgainst(s1, "p1", u, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["green"] }) === null, "超装甲は緑の効果を防がない")

    // 動く：Lv4（コア3＝通常2＋ソウル1）でアタック→コスト5以下アルティメットを戻し、ソウル除外後もLv4維持でブロック不可
    const s2 = game("p21-unblockable-keep-lv4")
    const me = putUlt(s2, "p1", P21, 3)
    setSoulOn(s2, "p1", me)
    const oppUlt = putUlt(s2, "p2", ULT5, 1)
    const oppBlocker = putSpirit(s2, "p2", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!s2.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId) && s2.players.p2.hand.includes(ULT5), "コスト5以下の相手アルティメットを手札に戻す")
    assert(s2.players.p1.soulCore?.zone === "removed" && me.cores === 2, "ソウルコアが除外されLv4維持（コア2）")
    const blk = declareBlock(s2, "p2", oppBlocker.instanceId)
    assert(blk !== null, "Lv4維持のままなのでブロックされない")

    // 動かない（Q19883）：Lv4（コア2＝通常1＋ソウル1）でソウル除外→Lv3に下がるのでブロックされる
    const s3 = game("p21-drop-to-lv3")
    const me3 = putUlt(s3, "p1", P21, 2)
    setSoulOn(s3, "p1", me3)
    const oppBlocker3 = putSpirit(s3, "p2", NOVA, 1) // コスト8なので前半バウンス対象外
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId })
    assert(s3.players.p1.soulCore?.zone === "removed" && me3.cores === 1, "ソウルコア除外でコア1（Lv3）に下がる")
    const blk3 = declareBlock(s3, "p2", oppBlocker3.instanceId)
    assert(blk3 === null, "Lv3に下がったのでブロックされる（whileEntry）")

    // 動かない：Lv3ではアタック時効果もソウルドライブも発揮しない
    const s4 = game("p21-lv3-no-fire")
    const me4 = putUlt(s4, "p1", P21, 1)
    setSoulOn(s4, "p1", me4)
    const oppUlt4 = putUlt(s4, "p2", ULT5, 1)
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: me4.instanceId })
    assert(s4.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt4.instanceId), "Lv3では手札に戻さない")
    assert(s4.players.p1.soulCore?.zone === "instance", "Lv3ではソウルドライブも発揮しない")
}

console.log("=== 2. P15-22 シスターズシンドローム（BP-3000破壊・ソウルコア回復・フィールド配置） ===")
{
    // 動く：ソウルコアを含めて支払い、BP0破壊・シャイニーハーツ回復・フィールド配置
    const s = game("p22-soul")
    s.players.p1.hand = [P22]
    s.players.p1.soulCore = { zone: "reserve" }
    const ally = putSpirit(s, "p1", SHINY, 1)
    ally.isRested = true
    const oppSp = putSpirit(s, "p2", VANILLA, 1) // BP2000 → 0で破壊
    const oppUlt = putUlt(s, "p2", ULT5, 1) // BP7000 → 4000で残る
    const r = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(r === null, "P15-22をソウルコア付きで使用できる")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "BP0になった相手スピリットが破壊される")
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId) && effectiveBp(s, "p2", oppUlt) === 4000, "相手アルティメットはBP-3000で残る")
    assert(!ally.isRested, "ソウルコア使用でシャイニーハーツの自分のスピリットが回復する")
    assert(s.players.p1.field.magics.some((m) => m.cardId === P22), "使用後に自分のフィールドに置かれる")

    // 動かない：ソウルコア不使用では回復しない
    const s2 = game("p22-no-soul")
    s2.players.p1.hand = [P22]
    s2.players.p1.soulCore = { zone: "trash" }
    const ally2 = putSpirit(s2, "p1", SHINY, 1)
    ally2.isRested = true
    putSpirit(s2, "p2", VANILLA, 1)
    const r2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(r2 === null, "ソウルコアなしでも使用できる")
    assert(ally2.isRested, "ソウルコア不使用ではシャイニーハーツは回復しない")
}

console.log("=== 3. P15-23 戦国ジークヴルム（召喚時6枚オープン召喚・Lv2真激突付与） ===")
{
    // 動く：召喚時に6枚オープンしてコスト8星竜を無償召喚し残り5枚をデッキ下へ
    const s = game("p23-summon")
    s.players.p1.reserve = 20
    s.players.p1.hand = [P23]
    s.players.p1.deck = [VANILLA, VANILLA, NOVA, VANILLA, VANILLA, VANILLA, VANILLA]
    const r = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
    assert(r === null, "P15-23をLv2で召喚できる")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === NOVA), "コスト8の星竜スピリットを無償召喚できる")

    // 動く：Lv2のP15-23のアタックに対し相手はアルティメットでブロック強制（ライフ受け不可）
    const s1b = game("p23-shingeki")
    const p23Inst = putSpirit(s1b, "p1", P23, 3) // Lv2
    const oppUlt = putUlt(s1b, "p2", ULT5, 1)
    handleAction(s1b, "p1", { type: "nextPhase" })
    handleAction(s1b, "p1", { type: "attack", instanceId: p23Inst.instanceId })
    closeFlash(s1b)
    const lifeRes = handleAction(s1b, "p2", { type: "takeLife" })
    assert(lifeRes !== null, "真・激突により回復アルティメットがいる間はライフで受けられない")
    const blkRes = handleAction(s1b, "p2", { type: "block", instanceId: oppUlt.instanceId })
    assert(blkRes === null, "相手のアルティメットでブロックできる")

    // 動かない：星竜アルティメットには真・激突が付かない（kinds:["spirit"]）
    const s2 = game("p23-no-ult-grant")
    putSpirit(s2, "p1", P23, 3) // Lv2
    const myStarUlt = putUlt(s2, "p1", ULT6_STAR, 1)
    putUlt(s2, "p2", ULT5, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: myStarUlt.instanceId })
    closeFlash(s2)
    const lifeOk = handleAction(s2, "p2", { type: "takeLife" })
    assert(lifeOk === null, "自分の星竜アルティメットには真・激突を与えないためライフで受けられる")
}

console.log("=== 4. P15-24 波武者ドルツグ（Sバースト合体アルティメットブレイヴ破壊＋召喚・Lv2アタック時破壊） ===")
{
    // 動く：Sバーストで相手の合体アルティメットのブレイヴを破壊して無償召喚
    const s = game("p24-burst")
    placeBurst(s, "p2", P24)
    const p1Ult = putUlt(s, "p1", ULT5, 2)
    const p1Brave = createInstance(ULT_BRAVE, s.turn, 0)
    attachBrave(s, "p1", p1Ult, p1Brave)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    takeLifeAndResolve(s, "p2")
    assert(s.players.p1.field.combinedBraves.length === 0 && s.players.p1.trashCards.includes(ULT_BRAVE), "相手の合体アルティメットのブレイヴが破壊される")
    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === p1Ult.instanceId), "ホストのアルティメットは残る")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === P24), "効果発揮後にP15-24が無償召喚される")

    // 動く：Lv2アタック時にコスト4以下の相手スピリット破壊／動かない：Lv1では発揮しない
    const s2 = game("p24-attack")
    const me2 = putSpirit(s2, "p1", P24, 2) // Lv2
    const oppLow = putSpirit(s2, "p2", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "Lv2アタック時でコスト4以下スピリットを破壊する")

    const s3 = game("p24-lv1-no-fire")
    const me3 = putSpirit(s3, "p1", P24, 1) // Lv1
    const oppLow3 = putSpirit(s3, "p2", VANILLA, 1)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId })
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === oppLow3.instanceId), "Lv1ではアタック時破壊を発揮しない")
}

console.log("=== 5. P15-25 偽牙皇ゲルベロード（合体時ターン1回ライフ→トラッシュで回復・自バースト不可） ===")
{
    // 動く：合体時アタックでライフ1→トラッシュで回復、セット中の自ライフ減少後バーストは発動しない
    const s = game("p25-combined")
    const host = putSpirit(s, "p1", P24, 1) // コスト5
    const brave = createInstance(P25, s.turn, 0)
    attachBrave(s, "p1", host, brave)
    placeBurst(s, "p1", P24) // ライフ減少後バースト

    const lifeBefore = s.players.p1.life
    const trashBefore = s.players.p1.trashCores
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(s.players.p1.life === lifeBefore - 1 && s.players.p1.trashCores === trashBefore + 1, "ライフ1個をトラッシュに置く")
    assert(!host.isRested, "合体スピリットが回復する")
    assert(s.players.p1.burst === P24, "この効果のライフ減少では自分のバーストは発動できない")

    // バトル終了後、同ターン2回目のアタックでは発揮しない（oncePerTurn）
    takeLifeAndResolve(s, "p2")
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(s.players.p1.life === lifeBefore - 1 && host.isRested, "同ターン2回目は発揮しない")

    // 動かない：合体していないスピリット状態では発揮しない
    const s2 = game("p25-uncombined")
    const solo = putSpirit(s2, "p1", P25, 1)
    const lifeBefore2 = s2.players.p1.life
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: solo.instanceId })
    assert(s2.players.p1.life === lifeBefore2 && solo.isRested, "合体していない間は発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part1482）")
