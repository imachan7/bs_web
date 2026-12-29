// smoke パート1875（BS40 u11c：BS40-040 / BS40-093 / BS40-X02・KOURIN.md §5 離場時の煌臨元召喚）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    hasKeyword,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardType, Color, EffectAction } from "../../server/src/type"
import { soulCoreInTrash, soulCoreOnInstance } from "../../server/src/logic/soulCore"

const SIEGMUND = "BS40-040" // 銃皇機ジークムント（白・コスト7・武装・煌臨元離場召喚・超装甲5色・アタック/ブロック時）
const BERSERK = "BS40-093" // バーサククラッシュ（青・コスト3・マジック・煌臨中破壊→一番下の煌臨元召喚）
const DESIRE = "BS40-X02" // 死神魔龍ディザイアスター（紫・コスト8・死竜/呪鬼・煌臨：紫＆コスト5以上・煌臨時・離場時全煌臨元召喚）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const PURPLE5 = "BS01-042" // ミストウィゼル（紫・コスト5・霊獣）
const DRAW_SUMMON = "BS01-030" // スケル・バイパー（紫・コスト3・召喚時1ドロー）
const REVIVE_ANGEL = "BS10-046" // 天使長ソフィア（黄・破壊時に手札マジック破棄で疲労復活）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SIEGMUND).name === "銃皇機ジークムント" && getCard(SIEGMUND).cost === 7, "BS40-040")
    assert(getCard(BERSERK).name === "バーサククラッシュ" && getCard(BERSERK).type === "magic", "BS40-093")
    assert(getCard(DESIRE).name === "死神魔龍ディザイアスター" && getCard(DESIRE).cost === 8, "BS40-X02")
    assert(hasKeyword(DESIRE, "kourin"), "BS40-X02 has kourin")
    assert(hasKeyword(SIEGMUND, "superArmor"), "BS40-040 has superArmor")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 10
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].trashCards = []
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, origins?: string[]) {
    const inst = createInstance(cardId, s.turn, cores)
    if (origins && origins.length > 0) inst.kourinOrigins = [...origins]
    s.players[pid].field[getCard(cardId).type === "ultimate" ? "ultimates" : "spirits"].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function runEffect(s: GameState, owner: PlayerId, action: EffectAction, colors: Color[], srcType: CardType = "magic"): void {
    resolveAction(s, owner, null, action, undefined, colors, srcType)
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.battle && s.isFlashTiming; i++) {
        if (handleAction(s, s.priorityPlayer!, { type: "pass" }) !== null) break
    }
}

function inOwnFlash(s: GameState, use: () => string | null): string | null {
    const dummy = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "dummy attack")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 pass flash")
    const err = use()
    closeFlash(s)
    if (s.battle) handleAction(s, "p2", { type: "takeLife" })
    closeFlash(s)
    const idx = s.players.p1.field.spirits.indexOf(dummy)
    if (idx >= 0) s.players.p1.field.spirits.splice(idx, 1)
    return err
}

// ============================================================
// 1. BS40-X02（死神魔龍ディザイアスター）：煌臨中の本体効果（相手の効果で離れるとき）
// ============================================================
console.log("=== 1a: BS40-X02 Lv2 が相手の効果で破壊→煌臨元すべて召喚（召喚時効果も発揮） ===")
{
    const s = game("bs40-u11c-1a")
    putSpirit(s, "p1", DESIRE, 2, [PURPLE5, DRAW_SUMMON])
    const handBefore = s.players.p1.hand.length
    runEffect(s, "p2", { type: "destroy", count: 1 }, ["red"])
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === DESIRE), "本体はトラッシュへ")
    assert(s.players.p1.trashCards.includes(DESIRE), "本体がトラッシュにある")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE5), "煌臨元1が召喚された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DRAW_SUMMON), "煌臨元2が召喚された")
    assert(s.players.p1.hand.length === handBefore + 1, "煌臨元2の召喚時1ドローが発揮した")
}

console.log("=== 1b: BS40-X02 Lv2 が相手の効果で消滅→煌臨元召喚（消滅前のLvで判定） ===")
{
    const s = game("bs40-u11c-1b")
    putSpirit(s, "p1", DESIRE, 2, [PURPLE5])
    runEffect(s, "p2", { type: "removeCores", side: "opponent", from: ["field"], to: "trash", count: 2, target: "one" }, ["purple"])
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === DESIRE), "本体は消滅")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE5), "消滅時も煌臨元が召喚された")
}

console.log("=== 1c: BS40-X02 Lv2 が相手の効果で手札に戻る→煌臨元召喚 ===")
{
    const s = game("bs40-u11c-1c")
    putSpirit(s, "p1", DESIRE, 2, [PURPLE5])
    runEffect(s, "p2", { type: "return", to: "hand", count: 1 }, ["white"])
    assert(s.players.p1.hand.includes(DESIRE), "本体は手札へ戻った")
    assert(!s.players.p1.hand.includes(PURPLE5), "煌臨元は手札に入らず場へ")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE5), "バウンス時も煌臨元が召喚された")
}

console.log("=== 1d: BS40-X02 非発動（Lv1／自分の効果／BP破壊） ===")
{
    // Lv1
    const s1 = game("bs40-u11c-1d-lv1")
    putSpirit(s1, "p1", DESIRE, 1, [PURPLE5])
    runEffect(s1, "p2", { type: "destroy", count: 1 }, ["red"])
    assert(!s1.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE5), "Lv1では召喚しない")
    assert(s1.players.p1.trashCards.includes(PURPLE5), "煌臨元も一緒にトラッシュ")

    // 自分の効果
    const s2 = game("bs40-u11c-1d-own")
    putSpirit(s2, "p1", DESIRE, 2, [PURPLE5])
    runEffect(s2, "p1", { type: "destroy", side: "own", count: 1 }, ["purple"])
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE5), "自分の効果では召喚しない")

    // BP破壊
    const s3 = game("bs40-u11c-1d-bp")
    const host = putSpirit(s3, "p1", DESIRE, 2, [PURPLE5])
    destroySpirit(s3, "p1", host.instanceId, "destroy", { battle: { attackerColors: ["red"] } })
    assert(!s3.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE5), "BP破壊では召喚しない")
}

console.log("=== 1e: BS40-X02 残す効果（天使長ソフィア）で場に残ったときは発動しない ===")
{
    const s = game("bs40-u11c-1e")
    const host = putSpirit(s, "p1", DESIRE, 2, [PURPLE5])
    putSpirit(s, "p1", REVIVE_ANGEL, 1)
    s.players.p1.hand.push(BERSERK)
    runEffect(s, "p2", { type: "destroy", count: 1, filter: { cost: { min: 8 } } }, ["red"])
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === host.instanceId), "本体は場に残った")
    assert((host.kourinOrigins?.length ?? 0) === 1, "煌臨元も残っている")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE5), "場に残ったので召喚されない")
}

// ============================================================
// 2. BS40-040（銃皇機ジークムント）：煌臨元自身の効果＋超装甲＋アタック/ブロック時
// ============================================================
console.log("=== 2a: BS40-040 煌臨元の離場時召喚（自分の破壊・相手のデッキ下バウンス） ===")
{
    const s1 = game("bs40-u11c-2a-own")
    putSpirit(s1, "p1", PURPLE5, 1, [SIEGMUND])
    runEffect(s1, "p1", { type: "destroy", side: "own", count: 1 }, ["purple"])
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === SIEGMUND), "自分の効果でも煌臨元BS40-040を召喚")

    const s2 = game("bs40-u11c-2a-deck")
    putSpirit(s2, "p1", PURPLE5, 1, [SIEGMUND])
    runEffect(s2, "p2", { type: "return", to: "deckBottom", count: 1 }, ["white"])
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === SIEGMUND), "デッキ下戻しでも煌臨元BS40-040を召喚")
}

console.log("=== 2b: BS40-040 非発動（自身が本体／場に残る効果で残ったとき） ===")
{
    const s1 = game("bs40-u11c-2b-host")
    putSpirit(s1, "p1", SIEGMUND, 1)
    runEffect(s1, "p2", { type: "destroy", count: 1 }, ["red"])
    assert(!s1.players.p1.field.spirits.some((sp) => sp.cardId === SIEGMUND), "本体自身は召喚されない")

    const s2 = game("bs40-u11c-2b-stay")
    const host = putSpirit(s2, "p1", PURPLE5, 1, [SIEGMUND])
    putSpirit(s2, "p1", REVIVE_ANGEL, 1)
    s2.players.p1.hand.push(BERSERK)
    runEffect(s2, "p2", { type: "destroy", count: 1, filter: { cost: { min: 5 } } }, ["red"])
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === host.instanceId), "本体は場に残った")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === SIEGMUND), "場に残ったので煌臨元も召喚されない")
}

console.log("=== 2c: BS40-040 超装甲（紫/緑/白/黄/青）＋Lv2アタック時・ブロック時 ===")
{
    const s = game("bs40-u11c-2c")
    const sieg = putSpirit(s, "p1", SIEGMUND, 2)
    // 超装甲で紫の効果を受けない
    runEffect(s, "p2", { type: "destroy", count: 1 }, ["purple"])
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === sieg.instanceId), "超装甲で紫破壊を防ぐ")

    // Lv2 アタック時：煌臨中ではない相手のスピリット/アルティメットを戻し、トラッシュのソウルコアを自分スピリットへ
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.reserve -= 1
    s.players.p1.trashCores += 1 // 数値も一緒に動かす（案B-inside）
    const kourinEnemy = putSpirit(s, "p2", PURPLE5, 1, [VANILLA])
    const nonKourinEnemy = putSpirit(s, "p2", ULT, 3)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sieg.instanceId }) === null, "sieg attack")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === kourinEnemy.instanceId), "煌臨中の相手は戻らない")
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === nonKourinEnemy.instanceId), "煌臨中でないアルティメットが戻った")
    assert(soulCoreOnInstance(s.players.p1, sieg.instanceId), "トラッシュのソウルコアが自分スピリットへ")
    closeFlash(s)
    if (s.battle) handleAction(s, "p2", { type: "takeLife" })
    closeFlash(s)

    // Lv2 ブロック時
    const s2 = game("bs40-u11c-2c-block")
    s2.turnPlayer = "p2"
    const attacker = putSpirit(s2, "p2", VANILLA, 1)
    const blocker = putSpirit(s2, "p1", SIEGMUND, 2)
    s2.players.p1.soulCore = { zone: "trash" }
    s2.players.p1.reserve -= 1
    s2.players.p1.trashCores += 1
    assert(handleAction(s2, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2 attack")
    closeFlash(s2)
    assert(handleAction(s2, "p1", { type: "block", instanceId: blocker.instanceId }) === null, "sieg block")
    assert(s2.players.p2.hand.includes(VANILLA), "ブロック時でアタッカーを手札に戻した")
    assert(soulCoreOnInstance(s2.players.p1, blocker.instanceId), "ブロック時でもソウルコアを移動")
}

// ============================================================
// 3. BS40-093（バーサククラッシュ）：離場原因側の効果（一番下の煌臨元召喚・召喚時なし）
// ============================================================
console.log("=== 3a: BS40-093 一番下の煌臨元スピリット召喚（召喚時発揮なし）＋相手破壊 ===")
{
    const s = game("bs40-u11c-3a")
    // kourinOrigins[0] が上、末尾が一番下（KOURIN.md §1）
    putSpirit(s, "p1", PURPLE5, 1, [VANILLA, DRAW_SUMMON])
    const enemy = putSpirit(s, "p2", ULT, 3) // コスト4 <= コスト5
    s.players.p1.hand.push(BERSERK)
    const handBeforeUse = s.players.p1.hand.length
    const err = inOwnFlash(s, () => handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }))
    assert(err === null, `BS40-093 使用成功: ${err}`)
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE5), "自分の煌臨中スピリットが破壊された")
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === enemy.instanceId), "コスト以下の相手アルティメットが破壊された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DRAW_SUMMON), "一番下の煌臨元（BS01-030）が召喚された")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "上の煌臨元は召喚されない")
    assert(s.players.p1.trashCards.includes(VANILLA), "上の煌臨元はトラッシュへ")
    // BS01-042（ミストウィゼル）の破壊時3ドローのみが発揮し、BS01-030の召喚時1ドローは発揮されない（手札=1-1+3=3、4ではない）
    assert(s.players.p1.hand.length === handBeforeUse - 1 + 3, `召喚時1ドローは発揮されない（手札:${s.players.p1.hand.length}）`)
    const drawLogIdx = s.log.findIndex((l) => l.includes("3枚ドローした"))
    const summonLogIdx = s.log.findIndex((l) => l.includes("煌臨元カードの") && l.includes("召喚した"))
    assert(drawLogIdx >= 0 && summonLogIdx > drawLogIdx, "Q25533: 破壊時効果が発揮してから煌臨元が召喚された")
}

console.log("=== 3b: BS40-093 非発動（一番下がマジックカード） ===")
{
    const s = game("bs40-u11c-3b")
    putSpirit(s, "p1", PURPLE5, 1, [VANILLA, BERSERK])
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(BERSERK)
    const err = inOwnFlash(s, () => handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }))
    assert(err === null, `BS40-093 使用成功: ${err}`)
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "一番下がスピリットでないので召喚されない")
}

console.log("=== 3c: BS40-093 残す効果（天使長ソフィア）で場に残ったときは召喚しない ===")
{
    const s = game("bs40-u11c-3c")
    const host = putSpirit(s, "p1", PURPLE5, 1, [DRAW_SUMMON])
    putSpirit(s, "p1", REVIVE_ANGEL, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(BERSERK, BERSERK) // 1枚使用、1枚はソフィアの破棄コスト
    const err = inOwnFlash(s, () => handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }))
    assert(err === null, `BS40-093 使用成功: ${err}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === host.instanceId), "本体はソフィアで場に残った")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === DRAW_SUMMON), "場に残ったので一番下は召喚されない")
}

// ============================================================
// 4. 複数スピリット同時離場（2体とも処理してから移動）
// ============================================================
console.log("=== 4: 2体同時破壊で両方の離場時召喚が動いてからまとめてトラッシュへ ===")
{
    const s = game("bs40-u11c-4")
    putSpirit(s, "p1", DESIRE, 2, [PURPLE5])
    putSpirit(s, "p1", VANILLA, 1, [SIEGMUND])
    runEffect(s, "p2", { type: "destroy", count: 1, all: true }, ["red"])
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === DESIRE), "1体目本体はトラッシュへ")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "2体目本体はトラッシュへ")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE5), "1体目の煌臨元が召喚された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SIEGMUND), "2体目の煌臨元が召喚された")
}

// ============================================================
// 5. 対話選択（コア配置の選択中断→再開→最終移動）
// ============================================================
console.log("=== 5: 対話モードで召喚確認＋コア配置中断から再開して本体がトラッシュへ移動 ===")
{
    const s = game("bs40-u11c-5", true)
    putSpirit(s, "p1", DESIRE, 2, [PURPLE5])
    runEffect(s, "p2", { type: "destroy", count: 1 }, ["red"])
    // 1. 召喚するか確認（option）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", `召喚確認が出た: ${s.pendingChoice?.kind}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "召喚するを選択")
    // 2. コア配置の選択中断（summonCores.ts は kind:"option" でコアの移動元を聞く）
    let sawCoreChoice = false
    let steps = 0
    while (s.pendingChoice && steps < 10) {
        steps++
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            if (pc.prompt.includes("コア")) sawCoreChoice = true
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }) === null, "option選択")
        } else {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, `target選択: ${pc.kind}`)
        }
    }
    assert(sawCoreChoice, "コア配置の選択中断を通った")
    assert(s.pendingChoice === null, "全ての選択が完了した")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === DESIRE), "再開後に本体がトラッシュへ移った")
    assert(s.players.p1.trashCards.includes(DESIRE), "本体がトラッシュにある")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE5), "煌臨元が召喚された")
}

// ============================================================
// 6. BS40-X02 の《煌臨：紫＆コスト5以上》と煌臨時効果
// ============================================================
console.log("=== 6: BS40-X02 煌臨＋煌臨時（手札破棄→破棄枚数だけ相手コアをトラッシュへ） ===")
{
    const s = game("bs40-u11c-6")
    const base = putSpirit(s, "p1", PURPLE5, 1)
    const enemy = putSpirit(s, "p2", ULT, 4)
    s.players.p1.hand.push(DESIRE, VANILLA, VANILLA)
    const err = inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }))
    assert(err === null, `BS40-X02 煌臨成功: ${err}`)
    assert(soulCoreInTrash(s.players.p1), "ソウルコアがトラッシュに置かれた")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DESIRE && sp.kourinOrigins?.includes(PURPLE5)), "BS40-X02 が煌臨中")
    assert(s.players.p1.hand.length === 0, "手札2枚を破棄した")
    assert(enemy.cores === 2, `相手アルティメットのコアが2個トラッシュへ（残${enemy.cores}）`)
}

console.log("✅ part1875 すべて通過")
