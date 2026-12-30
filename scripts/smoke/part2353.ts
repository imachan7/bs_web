// smoke パート2353（CB09-064 仮面ライダーオーズ スーパータトバ コンボ 節3：F0911-19 [ソウルコア]をトラッシュに置かなければ手札/手元のカードを使用できない）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardData, CardInstance, GameState, PlayerId } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { handUsageOptions, tegamotoUsageOptions } from "../../shared/rules/handUsage"
import { FROM_HAND, handCardUseTax, tegamotoUseFrom } from "../../shared/rules/handCardTax"
import { moveSoulCore } from "../../server/src/logic/soulCore"

setCardLookup(getCard)

const SUPER_TATOBA = "CB09-064" // Lv2(4コア)『自分のアタックステップ』[ソウルコア]をトラッシュに置かなければ手札/手元を使用不可
const HAKUSHO = "BS33-079" // 白晶防壁（コスト4・白・フラッシュ。コスト支払いに[ソウルコア]使用時ライフ制限）
const SOKU = "BS01-053" // 【神速】スピリット（フラッシュ召喚）
const ACCEL = "BS37-004" // フラッシュ【アクセル：コスト4(2)】
const VANILLA = "BS01-002" // ロクケラトプス（コスト1・赤・通常スピリット）

// 場のフラッシュ起動効果を持つテストスピリット（手札/手元ではないので掛からない確認用）
const FIELD_ACT = "ZTEST2353-FIELD-ACT"
CARD_DB.set(FIELD_ACT, {
    cardId: FIELD_ACT,
    name: "テスト場起動",
    type: "spirit",
    colors: ["red"],
    cost: 1,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv1フラッシュ：1枚ドロー",
    effects: [
        {
            id: "ZTEST2353-FIELD-ACT-e1",
            kind: "activated",
            timing: "flash",
            levels: [1],
            action: { type: "draw", count: 1 },
        },
    ],
} as unknown as CardData)

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "white" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 10
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// p1 のアタックステップで p1 のアタックを宣言し、p2 にフラッシュ優先権を渡す
function enterP1AttackFlashForP2(s: GameState, attacker: CardInstance): void {
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "p1 アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "p1 アタック宣言")
    assert(s.priorityPlayer === "p2", "p2 にフラッシュ優先権")
}

console.log("=== 1. マジック・召喚（神速）・【アクセル】・手元のカードすべてに[ソウルコア]の代価が掛かる ===")
{
    // 1a. マジック（[ソウルコア]がトラッシュなら拒否、リザーブにあればトラッシュへ置いて使用可）
    const s = game("magic-tax")
    const tatoba = putSpirit(s, "p1", SUPER_TATOBA, 4) // Lv2
    const dummy = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [HAKUSHO]
    enterP1AttackFlashForP2(s, tatoba)

    // トラッシュに[ソウルコア]があると使用不可
    moveSoulCore(s.players.p2, { zone: "trash" })
    assert(handCardUseTax(s, "p2", FROM_HAND, "normal").soulCore === true, "1a: handCardUseTax.soulCore が true")
    const denied = handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: dummy.instanceId })
    assert(denied !== null, "1a: ソウルコアがトラッシュならマジック不可")

    // リザーブに[ソウルコア]があれば、トラッシュへ置いて使用可
    moveSoulCore(s.players.p2, { zone: "reserve" })
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: dummy.instanceId }) === null, "1a: リザーブのソウルコアでマジック可")
    const soulZone = (s.players.p2.soulCore as { zone: string } | null)?.zone
    assert(soulZone === "trash", "1a: 使用後にソウルコアがトラッシュへ移動")
}

{
    // 1b. 召喚（【神速】）
    const s = game("soku-tax")
    const tatoba = putSpirit(s, "p1", SUPER_TATOBA, 4)
    s.players.p2.hand = [SOKU]
    enterP1AttackFlashForP2(s, tatoba)

    moveSoulCore(s.players.p2, { zone: "trash" })
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) !== null, "1b: ソウルコアがトラッシュなら【神速】召喚不可")

    moveSoulCore(s.players.p2, { zone: "reserve" })
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) === null, "1b: リザーブのソウルコアで【神速】召喚可")
    const soulZone = (s.players.p2.soulCore as { zone: string } | null)?.zone
    assert(soulZone === "trash", "1b: 召喚後にソウルコアがトラッシュへ移動")
}

{
    // 1c. 【アクセル】
    const s = game("accel-tax")
    const tatoba = putSpirit(s, "p1", SUPER_TATOBA, 4)
    s.players.p2.hand = [ACCEL]
    enterP1AttackFlashForP2(s, tatoba)

    moveSoulCore(s.players.p2, { zone: "trash" })
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" }) !== null, "1c: ソウルコアがトラッシュなら【アクセル】不可")

    moveSoulCore(s.players.p2, { zone: "reserve" })
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" }) === null, "1c: リザーブのソウルコアで【アクセル】可")
    const soulZone = (s.players.p2.soulCore as { zone: string } | null)?.zone
    assert(soulZone === "trash", "1c: 【アクセル】後にソウルコアがトラッシュへ移動")
}

{
    // 1d. 手元のカード
    const s = game("tegamoto-tax")
    const tatoba = putSpirit(s, "p1", SUPER_TATOBA, 4)
    const dummy = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.tegamoto = [HAKUSHO]
    enterP1AttackFlashForP2(s, tatoba)

    assert(handCardUseTax(s, "p2", tegamotoUseFrom(false, HAKUSHO), "normal").soulCore === true, "1d: 手元にも soulCore 税が掛かる")
    moveSoulCore(s.players.p2, { zone: "trash" })
    assert(
        handleAction(s, "p2", { type: "castMagic", handIndex: 0, fromTegamoto: true, targetInstanceId: dummy.instanceId }) !== null,
        "1d: ソウルコアがトラッシュなら手元のマジック不可",
    )

    moveSoulCore(s.players.p2, { zone: "reserve" })
    assert(
        handleAction(s, "p2", { type: "castMagic", handIndex: 0, fromTegamoto: true, targetInstanceId: dummy.instanceId }) === null,
        "1d: リザーブのソウルコアで手元のマジック可",
    )
    const soulZone = (s.players.p2.soulCore as { zone: string } | null)?.zone
    assert(soulZone === "trash", "1d: 手元マジック後にソウルコアがトラッシュへ移動")
}

console.log("=== 2. 1枚使ったら2枚目は使えない ===")
{
    const s = game("second-card-blocked")
    const dummy1 = putSpirit(s, "p1", VANILLA, 1)
    const tatoba = putSpirit(s, "p1", SUPER_TATOBA, 4)
    s.players.p2.hand = [ACCEL, HAKUSHO]
    s.players.p2.reserve = 12
    enterP1AttackFlashForP2(s, tatoba)

    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" }) === null, "2: 1枚目は使える")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === tatoba.instanceId), "2: スーパータトバは場に残っている")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 フラッシュパス")
    assert(s.priorityPlayer === "p2", "p2 へ再び優先権")
    assert(
        handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: dummy1.instanceId }) !== null,
        "2: 2枚目はソウルコアがトラッシュなので使えない",
    )
}

console.log("=== 3. Q13782: 白晶防壁の「[ソウルコア]をコストで支払ったとき」は起きない・二重使用不可 ===")
{
    const s = game("q13782-hakusho")
    const tatoba = putSpirit(s, "p1", SUPER_TATOBA, 4)
    const dummy = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [HAKUSHO]
    s.players.p2.reserve = 5 // 通常コア4 + ソウルコア1
    enterP1AttackFlashForP2(s, tatoba)

    // ソウルコアをコスト支払いにも使おうとする指定は拒否
    assert(
        handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: dummy.instanceId, paySoulCoreFromReserve: true }) !== null,
        "3a: paySoulCoreFromReserve: true は二重使用なので拒否",
    )

    // ソウルコア込みでちょうど4コアしかない（置くと残り3コアでコスト4に足りない）ときは使用不可
    s.players.p2.reserve = 4
    assert(
        handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: dummy.instanceId }) !== null,
        "3b: ソウルコアを置くとコスト4が払えないので拒否",
    )

    // 通常4 + ソウル1 = 5コアなら使用でき、白晶防壁の「[ソウルコア]をコストで支払ったとき」のライフ制限は付かない
    s.players.p2.reserve = 5
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: dummy.instanceId }) === null, "3c: 通常4+ソウル1で使用可")
    const soulZone = (s.players.p2.soulCore as { zone: string } | null)?.zone
    assert(soulZone === "trash", "3c: ソウルコアはトラッシュへ")
    const hasLifeGuard = s.timedEffects.some((t) =>
        t.content.some((c) => c.type === "playerRule" && c.rule.type === "lifeGuard"),
    )
    assert(!hasLifeGuard, "3c: Q13782 コスト支払いではないので白晶防壁のライフ制限は発揮しない")
}

console.log("=== 4. スピリットの上の[ソウルコア]でも払え、維持コアを割れば消滅する・ライフからも払える ===")
{
    // 4a. スピリットの上（1コア＝ソウルコアのみ）→ 支払いで維持コア割れ消滅
    const s = game("field-soul-deplete")
    const tatoba = putSpirit(s, "p1", SUPER_TATOBA, 4)
    const dummy = putSpirit(s, "p1", VANILLA, 1)
    const p2Sp = putSpirit(s, "p2", VANILLA, 0)
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: p2Sp.instanceId })
    assert(p2Sp.cores === 1, "4a: p2 スピリットはソウルコア1個のみ")
    s.players.p2.hand = [HAKUSHO]
    s.players.p2.reserve = 6
    enterP1AttackFlashForP2(s, tatoba)

    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: dummy.instanceId }) === null, "4a: スピリット上のソウルコアでマジック可")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === p2Sp.instanceId), "4a: 維持コア割れで消滅")
    const soulZone = (s.players.p2.soulCore as { zone: string } | null)?.zone
    assert(soulZone === "trash", "4a: ソウルコアはトラッシュへ")
}

{
    // 4b. ライフの[ソウルコア]でも払え、ライフが1減る
    const s = game("life-soul")
    const tatoba = putSpirit(s, "p1", SUPER_TATOBA, 4)
    const dummy = putSpirit(s, "p1", VANILLA, 1)
    moveSoulCore(s.players.p2, { zone: "life" })
    const lifeBefore = s.players.p2.life
    s.players.p2.hand = [HAKUSHO]
    s.players.p2.reserve = 6
    enterP1AttackFlashForP2(s, tatoba)

    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: dummy.instanceId }) === null, "4b: ライフのソウルコアでマジック可")
    assert(s.players.p2.life === lifeBefore - 1, "4b: ライフが1減る")
    const soulZone = (s.players.p2.soulCore as { zone: string } | null)?.zone
    assert(soulZone === "trash", "4b: ソウルコアはトラッシュへ")
}

console.log("=== 5. Lv1・相手のアタックステップ・場のカードの効果には掛からない ===")
{
    // 5a. Lv1（コア1個）では掛からない
    const s = game("lv1-no-tax")
    const tatoba = putSpirit(s, "p1", SUPER_TATOBA, 1) // Lv1
    const dummy = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [HAKUSHO]
    enterP1AttackFlashForP2(s, tatoba)

    moveSoulCore(s.players.p2, { zone: "trash" })
    assert(handCardUseTax(s, "p2", FROM_HAND, "normal").soulCore === false, "5a: Lv1では掛からない")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: dummy.instanceId }) === null, "5a: Lv1ならソウルコアがトラッシュでも使用可")
}

{
    // 5b. 相手（p2）のアタックステップでは掛からない
    const s = game("opp-attack-no-tax")
    putSpirit(s, "p1", SUPER_TATOBA, 4) // Lv2
    const p2Attacker = putSpirit(s, "p2", VANILLA, 1)
    const p1Dummy = putSpirit(s, "p1", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [HAKUSHO]
    moveSoulCore(s.players.p2, { zone: "trash" })
    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "p2 アタックステップへ")
    assert(handleAction(s, "p2", { type: "attack", instanceId: p2Attacker.instanceId }) === null, "p2 アタック宣言")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 フラッシュパス")
    assert(handCardUseTax(s, "p2", FROM_HAND, "normal").soulCore === false, "5b: 相手のアタックステップでは掛からない")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: p1Dummy.instanceId }) === null, "5b: 相手のアタックステップなら使用可")
}

{
    // 5c. 場のカードの効果には掛からない
    const s = game("field-effect-no-tax")
    const tatoba = putSpirit(s, "p1", SUPER_TATOBA, 4) // Lv2
    const p2Field = putSpirit(s, "p2", FIELD_ACT, 1)
    enterP1AttackFlashForP2(s, tatoba)

    moveSoulCore(s.players.p2, { zone: "trash" })
    const handBefore = s.players.p2.hand.length
    assert(
        handleAction(s, "p2", { type: "activateAbility", instanceId: p2Field.instanceId, effectId: "ZTEST2353-FIELD-ACT-e1" }) === null,
        "5c: 場のカードのフラッシュ効果はソウルコアがトラッシュでも使える",
    )
    assert(s.players.p2.hand.length === handBefore + 1, "5c: 1枚ドローが解決した")
}

console.log("=== 6. 画面のボタン（handUsageOptions・tegamotoUsageOptions）と一致する ===")
{
    const s = game("ui-sync")
    const tatoba = putSpirit(s, "p1", SUPER_TATOBA, 4)
    putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [HAKUSHO]
    s.players.p2.tegamoto = [HAKUSHO]
    s.players.p2.reserve = 5 // 通常4 + ソウル1
    enterP1AttackFlashForP2(s, tatoba)

    // 払えるときはボタン有効
    const hOk = handUsageOptions(s, "p2", 0).find((o) => o.kind === "magic")
    const tOk = tegamotoUsageOptions(s, "p2", 0).find((o) => o.kind === "magic")
    assert(hOk !== undefined && hOk.usable && hOk.denial === null, "6a: 手札のマジックボタン有効")
    assert(tOk !== undefined && tOk.usable && tOk.denial === null, "6a: 手元のマジックボタン有効")

    // ソウルコア込みで4コアしかないときはボタン無効
    s.players.p2.reserve = 4
    const hShort = handUsageOptions(s, "p2", 0).find((o) => o.kind === "magic")
    assert(hShort !== undefined && !hShort.usable && !hShort.usableField && hShort.denial !== null, "6b: ソウルコアを除くとコスト不足ならボタン無効")

    // ソウルコアがトラッシュにあるときはボタン無効
    s.players.p2.reserve = 10
    moveSoulCore(s.players.p2, { zone: "trash" })
    const hNoSoul = handUsageOptions(s, "p2", 0).find((o) => o.kind === "magic")
    const tNoSoul = tegamotoUsageOptions(s, "p2", 0).find((o) => o.kind === "magic")
    assert(hNoSoul !== undefined && !hNoSoul.usable && !hNoSoul.usableField && hNoSoul.denial !== null, "6c: ソウルコアなしなら手札ボタン無効")
    assert(tNoSoul !== undefined && !tNoSoul.usable && !tNoSoul.usableField && tNoSoul.denial !== null, "6c: ソウルコアなしなら手元ボタン無効")
}

console.log("すべてのチェックに合格しました 🎉（part2353）")
