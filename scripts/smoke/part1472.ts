// smoke パート1472（BS34 u21：BS34-070 No.35 マウンテンマウス / BS34-X06 七海大名シロナガス / バニラ付与一般則）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    endTurn,
} from "./helpers"
import { instIsVanilla } from "../../shared/rules/level"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import type { GameState, PlayerId } from "./helpers"
import type { SoulCoreLocation } from "../../server/src/type"

const MOUSE = "BS34-070" // No.35 マウンテンマウス（青ネクサス・コスト4）
const SHIRONAGASU = "BS34-X06" // 七海大名シロナガス（青スピリット・コスト12・主君/獣頭）
const VANILLA0 = "BS34-049" // 小波童子（青スピリット・コスト0・バニラ）
const VANILLA3 = "BS34-053" // ワニアラシ（青スピリット・コスト3・バニラ）
const NON_VANILLA_ZOHEI = "BS03-023" // 人造生命体No.44（紫スピリット・コスト7・造兵）
const END_ON_DESTROY = "BS01-096" // 相手ターン破壊時アタックステップ終了
const SILENT_WALL = "BS01-144" // サイレントウォール（バトル終了後アタックステップ終了）
const FLAME_DANCE = "BS01-121" // フレイムダンス（BP4000以下破壊）
const FEATHER_BARRIER = "BS01-139" // フェザーバリア（ブロック中耐性）
const GRANT_CLASH = "BS16-073" // 【激突】付与マジック
const VANILLA_AS_MAGIC = "BS04-109" // スイッチヒッター（造兵にvanillaAsGrant）
const BRAVE_WHILE_COMBINED = "BS10-062" // 砲凰竜フェニック・キャノン（【合体時】効果あり）
const BRAVE_NO_COMBINED = "P13-09" // ハンマブレイク（【合体時】効果なし）
const BRAVE_RED_SYM = "BS34-058" // 炎龍刀オニマル・真打（赤シンボル1・コスト6）
const ULT_RED = "BS25-052" // アルティメット・ジークヴルム（コスト6・究極シンボル1）
const SUMMON_LIMIT_NEXUS = "BS12-071" // 効果記述あり召喚制限ネクサス

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MOUSE).name === "No.35 マウンテンマウス" && getCard(MOUSE).type === "nexus", "BS34-070確認")
    assert(getCard(SHIRONAGASU).name === "七海大名シロナガス" && getCard(SHIRONAGASU).cost === 12, "BS34-X06確認")
    assert(getCard(VANILLA0).effects.length === 0 && getCard(VANILLA3).effects.length === 0, "バニラ確認")
    assert(getCard(ULT_RED).type === "ultimate" && getCard(ULT_RED).cost === 6, "相手アルティメット確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA0)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA0)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS34-070-1: バニラ召喚で2ドロー2破棄（成立・不成立） ===")
{
    const s = game("070-1-ok")
    putNexus(s, "p1", MOUSE, 0)
    s.players.p1.hand = [VANILLA0, VANILLA3]
    const handBefore = s.players.p1.hand.length
    const deckBefore = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "バニラを召喚できた")
    assert(s.players.p1.hand.length === handBefore - 1, "バニラ召喚で2ドロー2破棄が解決された")
    assert(s.players.p1.deck.length === deckBefore - 2, "デッキから2枚ドロー")
    assert(s.players.p1.trashCards.length === 2, "手札2枚を破棄")
}
{
    const s = game("070-1-ng-nonvanilla")
    putNexus(s, "p1", MOUSE, 0)
    s.players.p1.hand = [NON_VANILLA_ZOHEI]
    const deckBefore = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "効果記述ありスピリットを召喚できた")
    assert(s.players.p1.deck.length === deckBefore, "効果記述ありスピリット召喚では誘発しない")
    assert(s.players.p1.trashCards.length === 0, "効果記述ありでは破棄も起きない")
}

console.log("=== 2. BS34-070-2 (F33): アタックステップ終了を阻止（即時・バトル後・条件外） ===")
{
    // 成立1: 相手効果によるバトル終了後の終了（サイレントウォール）を阻止
    const s = game("070-2-after-battle")
    putNexus(s, "p1", MOUSE, 2) // Lv2
    const attacker = putSpirit(s, "p1", VANILLA0, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.reserve = 5
    putSpirit(s, "p1", VANILLA3, 1) // 2体目のアタッカー
    s.players.p2.hand = [SILENT_WALL]
    s.players.p2.reserve = 10

    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.phase === "attack", "アタックステップに移行")
    assert((s.players.p1.soulCore as SoulCoreLocation | null)?.zone === "trash", "ソウルコアがトラッシュに置かれた")

    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がサイレントウォール使用")
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.turnPlayer === "p1" && s.phase === "attack", "バニラのアタック中は相手のサイレントウォールでアタックステップが終了しない")
}
{
    // 成立2: 相手効果による即時終了（BS01-096破壊時）を阻止
    const s = game("070-2-immediate")
    putNexus(s, "p1", MOUSE, 2)
    const attacker = putSpirit(s, "p1", VANILLA3, 3) // BP14000
    const blocker = putSpirit(s, "p2", END_ON_DESTROY, 1) // BP2000
    s.players.p1.soulCore = { zone: "instance", instanceId: attacker.instanceId }

    handleAction(s, "p1", { type: "nextPhase" })
    assert((s.players.p1.soulCore as SoulCoreLocation | null)?.zone === "trash", "スピリット上のソウルコアもトラッシュへ置ける")
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(s.turnPlayer === "p1" && s.phase === "attack", "破壊時の即時アタックステップ終了も阻止される")
}
{
    // 不成立1: ソウルコアがネクサス上にある場合はコストを払えず、終了を止められない
    const s = game("070-2-ng-nexus-sc")
    const nx = putNexus(s, "p1", MOUSE, 2)
    const attacker = putSpirit(s, "p1", VANILLA0, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: nx.instanceId }
    s.players.p2.hand = [SILENT_WALL]

    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.players.p1.soulCore?.zone === "instance", "ネクサス上のソウルコアは移動できない")
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がサイレントウォール使用")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.turnPlayer === "p2", `効果を使っていないのでアタックステップが終了して相手ターンへ (turnPlayer=${s.turnPlayer}, phase=${s.phase}, endAfter=${s.endAttackStepAfterBattle})`)
}
{
    // 不成立2: 非バニラのアタック中は止められない
    const s = game("070-2-ng-nonvanilla-atk")
    putNexus(s, "p1", MOUSE, 2)
    const attacker = putSpirit(s, "p1", NON_VANILLA_ZOHEI, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.hand = [SILENT_WALL]

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がサイレントウォール使用")
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.turnPlayer === "p2", `効果記述ありのアタックでは相手の終了効果を防げない (turnPlayer=${s.turnPlayer}, phase=${s.phase})`)
}
{
    // 不成立3: 自分側の効果で終了する場合は止めない
    const s = game("070-2-own-end-allowed")
    putNexus(s, "p1", MOUSE, 2)
    const attacker = putSpirit(s, "p1", VANILLA0, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [SILENT_WALL]

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const errOwn = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(errOwn === null, `自分がサイレントウォール使用: ${errOwn}`)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.turnPlayer === "p2", `自分側の効果によるアタックステップ終了は止めない (turnPlayer=${s.turnPlayer}, phase=${s.phase})`)
}

console.log("=== 3. BS34-X06-1: Sバーストで主君/獣頭以外を全破壊＆ノーコスト召喚 ===")
{
    const s = game("x06-1-burst")
    placeBurst(s, "p1", SHIRONAGASU)
    const ownVictim = putSpirit(s, "p1", VANILLA0, 1) // BP2000
    const ownKeep = putSpirit(s, "p1", SHIRONAGASU, 1) // 主君/獣頭
    const ownBig = putSpirit(s, "p1", "BS43-033", 3) // BP15000。フレイムダンスでは破壊されない
    const oppVictim = putSpirit(s, "p2", VANILLA3, 1) // 非主君/獣頭
    const oppKeep = putUltimate(s, "p2", ULT_RED, 1) // アルティメットは対象外
    s.players.p2.hand = [FLAME_DANCE]

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ownKeep.instanceId })
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がフレイムダンス使用")
    assert(
        !s.players.p1.field.spirits.some((x) => x.instanceId === ownVictim.instanceId),
        "相手の効果で自分のスピリットが破壊された"
    )
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === ownBig.instanceId), "主君/獣頭を持たない自分のスピリットもバーストで破壊される（Q5747）")
    assert(
        s.players.p1.field.spirits.some((x) => x.instanceId === ownKeep.instanceId),
        "主君/獣頭を持つスピリットは残る"
    )
    assert(
        !s.players.p2.field.spirits.some((x) => x.instanceId === oppVictim.instanceId),
        "相手の主君/獣頭以外スピリットが破壊される"
    )
    assert(
        s.players.p2.field.ultimates.some((x) => x.instanceId === oppKeep.instanceId),
        "相手のアルティメットは破壊されない"
    )
    assert(
        s.players.p1.field.spirits.filter((x) => x.cardId === SHIRONAGASU).length === 2,
        "Sバーストの七海大名シロナガスがノーコスト召喚された"
    )
}

console.log("=== 4. BS34-X06-2 (F34): ライフ3以下で破壊した対象のシンボル数だけ青シンボル追加 ===")
{
    // 成立: ライフ3、2シンボル（コスト5+ブレイヴ6=11 <= 12）破壊 → 青シンボル+2（計3シンボル）
    const s = game("x06-2-ok")
    s.players.p1.life = 3
    const shiro = putSpirit(s, "p1", SHIRONAGASU, 3) // Lv2
    const oppTarget = putSpirit(s, "p2", "BS34-055", 1) // コスト5（合体条件: コスト5以上）
    const brave = createInstance(BRAVE_RED_SYM, s.turn, 0) // コスト6・赤シンボル1
    brave.braveCombined = true
    s.players.p2.field.combinedBraves.push(brave)
    ;(oppTarget.braveRefs ??= []).push({ slot: "single", instanceId: brave.instanceId })
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppTarget) === 2, `合体スピリットのシンボルが2 (actual=${instanceSymbolCount(oppTarget)})`)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: shiro.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppTarget.instanceId), "相手2シンボルスピリットが破壊された")
    assert(instanceSymbolCount(shiro) === 3, "破壊した対象のシンボル2つ分、青シンボルが追加された（1+2=3）")
}
{
    // 成立: アルティメット（コスト6 <= 12）破壊でもシンボル1つ追加
    const s = game("x06-2-ult")
    s.players.p1.life = 3
    const shiro = putSpirit(s, "p1", SHIRONAGASU, 3)
    putUltimate(s, "p2", ULT_RED, 1)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: shiro.instanceId })
    assert(s.players.p2.field.ultimates.length === 0, "相手アルティメットも破壊できる")
    assert(instanceSymbolCount(shiro) === 2, "アルティメットのシンボル1つ分追加（1+1=2）")
}
{
    // 不成立1: ライフ4以上では発揮しない
    const s = game("x06-2-ng-life4")
    s.players.p1.life = 4
    const shiro = putSpirit(s, "p1", SHIRONAGASU, 3)
    putUltimate(s, "p2", ULT_RED, 1)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: shiro.instanceId })
    assert(s.players.p2.field.ultimates.length === 1, "ライフ4以上では破壊しない")
    assert(instanceSymbolCount(shiro) === 1, "シンボルは増えない")
}
{
    // 不成立2: 耐性で破壊できなかったときは0個（+0）
    const s = game("x06-2-ng-immune")
    s.players.p1.life = 3
    const shiro = putSpirit(s, "p1", SHIRONAGASU, 3)
    const oppTarget = putSpirit(s, "p2", VANILLA0, 1)
    s.timedEffects.push({
        content: [{ type: "immune" }],
        target: { kind: "instance", instanceId: oppTarget.instanceId },
        until: "turn",
        ownerPid: "p2",
    })
    refreshLevelAsOverrides(s)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: shiro.instanceId })
    assert(s.players.p2.field.spirits.length === 1, "耐性で破壊されない")
    assert(instanceSymbolCount(shiro) === 1, "破壊できていないのでシンボル追加も0")
}

console.log("=== 5. 一般則: instIsVanilla と 効果付与 / ブレイヴ / vanillaAsGrant / summonGate ===")
{
    // (a) 【激突】を付与されたバニラは効果の記述を持たないまま
    const s = game("rule-clash-grant")
    const v = putSpirit(s, "p1", VANILLA3, 1)
    assert(instIsVanilla(v) === true, "初期状態はバニラ")
    s.players.p1.hand = [GRANT_CLASH]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: v.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "【激突】付与マジックを使用")
    assert(instIsVanilla(v) === true, "【激突】を与えられただけでも効果の記述を持たないまま")

    endTurn(s)
    assert(instIsVanilla(v) === true, "ターン終了後もバニラのまま")
}
{
    // (b) 効果の記述を持つブレイヴと合体したら持つ扱い、外れたら戻る（【合体時】に限らない）
    const s = game("rule-brave")
    const v1 = putSpirit(s, "p1", VANILLA3, 1)
    const b1 = createInstance(BRAVE_WHILE_COMBINED, s.turn, 0)
    b1.braveCombined = true
    s.players.p1.field.combinedBraves.push(b1)
    ;(v1.braveRefs ??= []).push({ slot: "single", instanceId: b1.instanceId })
    const v2 = putSpirit(s, "p1", VANILLA3, 1)
    const b2 = createInstance(BRAVE_NO_COMBINED, s.turn, 0)
    b2.braveCombined = true
    s.players.p1.field.combinedBraves.push(b2)
    ;(v2.braveRefs ??= []).push({ slot: "single", instanceId: b2.instanceId })
    refreshLevelAsOverrides(s)
    assert(instIsVanilla(v1) === false, "【合体時】効果ありブレイヴ合体中は効果の記述を持つ扱い")
    assert(instIsVanilla(v2) === false, "【合体時】なし・効果文ありブレイヴ合体中も効果の記述を持つ扱い")

    // 外れたら戻る
    v1.braveRefs = []
    v2.braveRefs = []
    s.players.p1.field.combinedBraves = []
    refreshLevelAsOverrides(s)
    assert(instIsVanilla(v1) === true && instIsVanilla(v2) === true, "ブレイヴが外れたら効果の記述を持たない扱いに戻る")
}
{
    // (c) vanillaAsGrant は効果付与・ブレイヴ合体より優先して true
    const s = game("rule-vanilla-as-priority")
    const zohei = putSpirit(s, "p1", NON_VANILLA_ZOHEI, 1)
    s.players.p1.hand = [VANILLA_AS_MAGIC, GRANT_CLASH]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "スイッチヒッターを使用")
    assert(instIsVanilla(zohei) === true, "vanillaAsGrant でバニラ扱い")
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: zohei.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "【激突】付与マジックを使用")
    assert(instIsVanilla(zohei) === true, "【激突】付与後でも vanillaAsGrant が優先して true")
}
{
    // (d) summonGate.ts:268 が instIsVanilla を見ていること
    const s = game("rule-summon-gate")
    putNexus(s, "p2", SUMMON_LIMIT_NEXUS, 3) // Lv2（維持コア3）: 効果記述あり召喚はターン1体まで
    const v = putSpirit(s, "p1", VANILLA3, 1) // バニラを召喚した状態
    v.summonedTurn = s.turn
    s.players.p1.hand = [NON_VANILLA_ZOHEI]
    // バニラに【激突】が付与されてもバニラのままなので、効果記述ありスピリットを追加召喚できる
    s.timedEffects.push({
        content: [{ type: "keyword", keyword: "clash" }],
        target: { kind: "instance", instanceId: v.instanceId },
        until: "turn",
        ownerPid: "p1",
    })
    refreshLevelAsOverrides(s)
    assert(
        handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null,
        "【激突】を付与されたバニラはバニラのままなので、効果記述ありを召喚できる"
    )
    // 効果記述ありを召喚した後（summonedTurn === s.turn）は2体目の効果記述ありを召喚できない
    s.players.p1.hand = [NON_VANILLA_ZOHEI]
    assert(
        handleAction(s, "p1", { type: "summon", handIndex: 0 }) !== null,
        "効果記述あり召喚後は2体目の効果記述ありを召喚できない"
    )
}

console.log("すべてのチェックに合格しました 🎉（part1472）")
