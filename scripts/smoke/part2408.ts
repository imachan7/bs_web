// smoke パート2408（BS5253 u21：BS53-CP07・BS53-CP08・BS53-041。F5253-43・F5253-44・F5253-30）
import {
    assert,
    createGame,
    destroySpirit,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState } from "./helpers"
import { handUsageOptions, tegamotoUsageOptions } from "../../shared/rules/handUsage"

const CP07 = "BS53-CP07" // 「運命の図柄を描く者」ラケシス（6色・スピリット・コスト9）
const CP08 = "BS53-CP08" // 九神龍「闘」アラバスター（6色・スピリット・コスト10）
const DEUCALION = "BS53-041" // 放浪の鋼鉄機士デウカリオン（白・スピリット・コスト5）
const CP09 = "BS53-CP09" // アイリエッタ・ラッシュ（神域：ミニオン召喚時に疲労で2コスト肩代わり）
const IONE = "BS46-043" // 神調査員 鋼鉄乙女010イオネ（Lv2：相手は効果でライフに[ソウルコア]以外のコアを置けない）
const THOTH = "BS47-095" // トトの聖刻神殿（Lv2：緑の効果でトラッシュのコアを移動できない）
const STEEL = "BS46-046" // 鋼鉄機士アガピオス（白・スピリット・機人・名前に「鋼鉄」）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RECOVER_TRASH = "BS01-118" // コールオブロスト（トラッシュからスピリット回収マジック）
const LIFE_BURST = "BS14-020" // ナスノ・アーチャー（自分のライフ減少後バースト）
const SUMMON_BURST = "BS14-010" // 皇牙獣キンタローグ・ベアー（相手の『召喚時』発揮後バースト）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CP07).name === "「運命の図柄を描く者」ラケシス" && getCard(CP07).cost === 9, "BS53-CP07")
    assert(getCard(CP08).name === "九神龍「闘」アラバスター" && getCard(CP08).cost === 10, "BS53-CP08")
    assert(getCard(DEUCALION).name === "放浪の鋼鉄機士デウカリオン" && getCard(DEUCALION).cost === 5, "BS53-041")
    assert(getCard(CP09).name === "アイリエッタ・ラッシュ", "BS53-CP09")
    assert(getCard(IONE).name === "神調査員 鋼鉄乙女010イオネ", "BS46-043")
    assert(getCard(THOTH).name === "トトの聖刻神殿", "BS47-095")
    assert(getCard(STEEL).name === "鋼鉄機士アガピオス" && getCard(STEEL).family.includes("機人"), "BS46-046")
    assert(getCard(RECOVER_TRASH).name === "コールオブロスト", "BS01-118")
    assert(getCard(LIFE_BURST).name === "ナスノ・アーチャー", "BS14-020")
    assert(getCard(SUMMON_BURST).name === "皇牙獣キンタローグ・ベアー", "BS14-010")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. BS53-CP07-e1: トラッシュにあるこのカードは一切の効果を受けない ===")
{
    const s = game("cp07-e1")
    s.players.p1.trashCards = [CP07]
    s.players.p1.hand = [RECOVER_TRASH]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(s.players.p1.trashCards.includes(CP07) && !s.players.p1.hand.includes(CP07), "トラッシュのラケシスは回収されない")
}

console.log("=== 2. BS53-CP07-e2 (F5253-43): CP09神域で支払って召喚→入れ替え成立・ライフ減少後バースト不発（Q8475・Q8476） ===")
{
    const s = game("cp07-e2-ok")
    const cp09 = putOnField(s, "p1", CP09, 3) // Lv2: コア2個で神域有効
    // 相手ライフ：通常4個＋ソウルコア1個＝計5個、相手トラッシュ：通常2個（ソウルコアはライフ）
    s.players.p2.life = 5
    s.players.p2.trashCores = 2
    s.players.p2.soulCore = { zone: "life" }
    placeBurst(s, "p2", LIFE_BURST)
    s.players.p1.hand = [CP07]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1, shinsokuAssistInstanceIds: [cp09.instanceId] })
    assert(err === null, `CP09神域での召喚が通る: ${err}`)
    assert(cp09.isRested, "CP09が疲労している")
    // 入れ替え後：ライフ＝ソウル1＋元トラッシュ通常2＝3、トラッシュ＝元ライフ通常4
    assert(s.players.p2.life === 3, `相手ライフが3になる（実際: ${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === 4, `相手トラッシュが4になる（実際: ${s.players.p2.trashCores}）`)
    assert(s.players.p2.soulCore?.zone === "life", "相手のライフのソウルコアは動かない")
    assert(s.players.p2.burst === LIFE_BURST, "Q8475: 入れ替えではライフ減少後バーストは発動しない")
}

console.log("=== 3. BS53-CP07-e2: 相手トラッシュに通常コアが無いとき使えない（ソウルコアのみでも不可・召喚時バーストも不発） ===")
{
    const s = game("cp07-e2-no-normal")
    s.players.p2.life = 5
    s.players.p2.trashCores = 1
    s.players.p2.soulCore = { zone: "trash" }
    placeBurst(s, "p2", SUMMON_BURST)
    s.players.p1.hand = [CP07]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(err === null, `召喚が通る: ${err}`)
    assert(s.players.p2.life === 5 && s.players.p2.trashCores === 1, "相手トラッシュに通常コアが無ければ入れ替わらない")
    assert(s.players.p2.burst === SUMMON_BURST, "条件不成立で召喚時効果は発揮扱いにならずバーストも発動しない")
}

console.log("=== 4. BS53-CP07-e2 (Q8477): BS46-043 ライフにコアを置けない効果の下では入れ替えられない ===")
{
    const s = game("cp07-e2-blocked-life")
    putOnField(s, "p2", IONE, 3) // Lv2
    putOnField(s, "p2", STEEL, 1) // 他の機人スピリット
    s.players.p2.life = 5
    s.players.p2.trashCores = 2
    s.players.p1.hand = [CP07]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(err === null, `召喚が通る: ${err}`)
    assert(s.players.p2.life === 5 && s.players.p2.trashCores === 2, "Q8477: ライフにコアを置けないときは入れ替えられない")
}

console.log("=== 5. BS53-CP07-e2 (Q8477): BS47-095 トラッシュのコアを移動できない効果の下では入れ替えられない ===")
{
    const s = game("cp07-e2-blocked-trash")
    putOnField(s, "p2", THOTH, 2) // Lv2: 緑の効果でトラッシュのコアを移動できない（CP07は6色なので緑を含む）
    s.players.p2.life = 5
    s.players.p2.trashCores = 2
    s.players.p1.hand = [CP07]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(err === null, `召喚が通る: ${err}`)
    assert(s.players.p2.life === 5 && s.players.p2.trashCores === 2, "Q8477: トラッシュのコアを移動できないときは入れ替えられない")
}

console.log("=== 6. BS53-CP08-e1: 軽減シンボル（神×4）を赤/紫/緑/白/黄/青としても扱う ===")
{
    const s = game("cp08-e1")
    putOnField(s, "p1", VANILLA, 1) // 赤シンボル1
    putOnField(s, "p1", VANILLA, 1) // 赤シンボル2
    const cost = effectiveCost(s, "p1", getCard(CP08))
    assert(cost === 8, `赤シンボル2つで神軽減2つを満たしコスト10→8になる（実際: ${cost}）`)
}

console.log("=== 7. BS53-CP08-e2 (F5253-44): 召喚されたターンの最初のアタックで疲労しない ===")
{
    const s = game("cp08-e2-ok")
    s.players.p1.hand = [CP08]
    const err1 = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(err1 === null, `アラバスター召喚: ${err1}`)
    const alabaster = s.players.p1.field.spirits.find((x) => x.cardId === CP08)!
    assert(alabaster.summonedTurn === s.turn, "召喚ターンが記録されている")
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    const err2 = handleAction(s, "p1", { type: "attack", instanceId: alabaster.instanceId })
    assert(err2 === null, `アタック宣言: ${err2}`)
    assert(!alabaster.isRested, "召喚されたターンの最初のアタックでは疲労しない")
}

console.log("=== 8. BS53-CP08-e2 (Q8478): 他のスピリットが先にアタックしたターンは疲労する ===")
{
    const s = game("cp08-e2-second")
    const other = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.hand = [CP08]
    handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    const alabaster = s.players.p1.field.spirits.find((x) => x.cardId === CP08)!
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: other.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    const err = handleAction(s, "p1", { type: "attack", instanceId: alabaster.instanceId })
    assert(err === null, `2回目のアタック宣言: ${err}`)
    assert(alabaster.isRested, "Q8478: 先に他のスピリットがアタックしていれば疲労する")
}

console.log("=== 9. BS53-CP08-e2 (F5253-44): 召喚された次のターンの最初のアタックでは疲労する ===")
{
    const s = game("cp08-e2-next-turn")
    const alabaster = putOnField(s, "p1", CP08, 1)
    alabaster.summonedTurn = s.turn - 2 // 前の自分のターンに召喚
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    const err = handleAction(s, "p1", { type: "attack", instanceId: alabaster.instanceId })
    assert(err === null, `次ターン最初のアタック宣言: ${err}`)
    assert(alabaster.isRested, "召喚されたターンでなければ最初のアタックでも疲労する")
}

console.log("=== 10. BS53-CP08-e3: Lv3アタック→バトル終了時に相手ライフ3個をリザーブへ ===")
{
    const s = game("cp08-e3-ok")
    const alabaster = putOnField(s, "p1", CP08, 6) // Lv3 (6コア)
    const blocker = putOnField(s, "p2", VANILLA, 1)
    s.players.p2.life = 5
    const oppResBefore = s.players.p2.reserve
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: alabaster.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    // ブロックされてBP勝ち→バトル終了時にライフ3個がリザーブへ
    assert(s.players.p2.life === 2, `相手ライフが5→2になる（実際: ${s.players.p2.life}）`)
    assert(s.players.p2.reserve === oppResBefore + 4, "相手リザーブに3個増える")
}

console.log("=== 11. BS53-CP08-e3 (Q8479): バトル中にこのスピリットが場を離れればバトル終了時効果は発揮しない ===")
{
    const s = game("cp08-e3-left")
    const alabaster = putOnField(s, "p1", CP08, 6) // Lv3
    s.players.p2.life = 5
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: alabaster.instanceId })
    // フラッシュ中にアラバスターが破壊されて場を離れる
    destroySpirit(s, "p1", alabaster.instanceId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.players.p2.life === 5, `Q8479: バトル終了時にいなければ相手ライフは減らない（実際: ${s.players.p2.life}）`)
}

console.log("=== 12. BS53-041-e2: 【アクセル】で機人スピリットを回復し手元へ置く ===")
{
    const s = game("041-e2")
    const ally = putOnField(s, "p1", STEEL, 1)
    ally.isRested = true
    s.players.p1.hand = [DEUCALION]
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS53-041-e2" })
    assert(err === null, `アクセル使用: ${err}`)
    assert(!ally.isRested, "機人スピリットが回復する")
    assert(s.players.p1.tegamoto.includes(DEUCALION), "使用後、手元に置かれる")
}

console.log("=== 13. BS53-041-e1 (F5253-30): アタックステップのフラッシュで手元から破棄して「鋼鉄」スピリットを回復 ===")
{
    const s = game("041-e1-ok")
    const steel = putOnField(s, "p1", STEEL, 1)
    steel.isRested = true
    const attacker = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.tegamoto = [DEUCALION]
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" }) // p1 にフラッシュ優先権
    // UI選択肢（tegamotoUsageOptions）にも出ていることを確認
    const opts = tegamotoUsageOptions(viewFor(s, { kind: "player", pid: "p1" }), "p1", 0)
    const abilOpt = opts.find((o) => o.kind === "handAbility" && o.effectId === "BS53-041-e1")
    assert(abilOpt !== undefined && abilOpt.usable, "tegamotoUsageOptions に BS53-041-e1 が使用可能として出る")
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS53-041-e1", fromTegamoto: true })
    assert(err === null, `手元破棄起動が通る: ${err}`)
    assert(!steel.isRested, "「鋼鉄」を含む自分のスピリットが回復する")
    assert(!s.players.p1.tegamoto.includes(DEUCALION) && s.players.p1.trashCards.includes(DEUCALION), "手元から破棄されてトラッシュへ置かれる")
}

console.log("=== 14. BS53-041-e1 (F5253-30): 手札・メインステップ・対象不在では使えない ===")
{
    // (a) 手札にある間は使えない
    const s1 = game("041-e1-hand")
    const steel1 = putOnField(s1, "p1", STEEL, 1)
    steel1.isRested = true
    const attacker1 = putOnField(s1, "p1", VANILLA, 1)
    s1.players.p1.hand = [DEUCALION]
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: attacker1.instanceId })
    handleAction(s1, "p2", { type: "pass" })
    const handOpts = handUsageOptions(viewFor(s1, { kind: "player", pid: "p1" }), "p1", 0)
    assert(!handOpts.some((o) => o.kind === "handAbility" && o.effectId === "BS53-041-e1"), "手札の選択肢には出ない")
    const errHand = handleAction(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS53-041-e1" })
    assert(errHand !== null, "手札からは使えない")

    // (b) メインステップでは使えない
    const s2 = game("041-e1-main")
    const steel2 = putOnField(s2, "p1", STEEL, 1)
    steel2.isRested = true
    s2.players.p1.tegamoto = [DEUCALION]
    const errMain = handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS53-041-e1", fromTegamoto: true })
    assert(errMain !== null, "メインステップでは使えない")

    // (c) 「鋼鉄」を含む自分のスピリットがいないときは使えない（CONFIRMED_RULES 110行）
    const s3 = game("041-e1-no-target")
    const attacker3 = putOnField(s3, "p1", VANILLA, 1)
    s3.players.p1.tegamoto = [DEUCALION]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: attacker3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    const opts3 = tegamotoUsageOptions(viewFor(s3, { kind: "player", pid: "p1" }), "p1", 0)
    const abilOpt3 = opts3.find((o) => o.kind === "handAbility" && o.effectId === "BS53-041-e1")
    assert(abilOpt3 !== undefined && !abilOpt3.usable, "対象不在時は UI 選択肢でも使用不可")
    const errNoTarget = handleAction(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS53-041-e1", fromTegamoto: true })
    assert(errNoTarget !== null, "対象がいなければ使えない")
}

console.log("すべてのチェックに合格しました 🎉（part2408）")
