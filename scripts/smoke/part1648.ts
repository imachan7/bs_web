// smoke パート1648（BS35 u03 紫8枚・部品 F4・F5・F7）
import {
    assert,
    createGame,
    createInstance,
    fireTrigger,
    getCard,
    handleAction,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { validateAttack, validateCastMagic } from "../../server/src/logic/RuleValidator"
import { FROM_HAND } from "../../shared/rules/handCardTax"
import { zoneCardCostAs } from "../../shared/cost"
import { hasEffectTax } from "../../server/src/logic/effectTax"

const METAL_BONE = "BS35-016" // メタルボーンドラゴン（F4: コア2個以上の相手スピリット指定アタック＋Lv2アタック時コア1除去→消滅で1ドロー）
const GREIZAS = "BS35-018" // 騎死龍グレイザス（F5: 相手による消滅/破壊時効果発揮＋合体時アタック時ハンデス）
const SHIEN_KIRIN = "BS35-020" // 紫煙麒麟（トラッシュでコスト3扱い＋召喚時トラッシュ霊獣数だけコア除去）
const ZON_SAAG = "BS35-021" // 冥龍ゾン・サーグ（相手による消滅/破壊時に相手コア1個ボイド→回復残存＋合体時アタック時全コアリザーブ）
const TSUCHIMIKADO = "BS35-022" // 陰陽鬼ツチミカド（Sバースト召喚＋【起導：紫/黄/青】＋発動後紫マジック回収）
const PALACE_CASTLE = "BS35-075" // No.4 パレスキャッスル（呪鬼/霊獣破壊ドロー＋Lv2エンド時トラッシュにソウルコアでSバーストセット）
const RETURN_SMOKE = "BS35-088" // リターンスモーク（メイン：トラッシュからコスト4以下/ソウルコア使用時6以下蘇生、フラッシュ：BP+3000）
const DIES_IRAE = "BS35-X02" // 六冥魔導ディエス・レイス（F7: 合体スピリットアタック中のマジック使用税＋合体時アタック時コア除去）

const SHIKIONI_MAJIN = "BS35-068" // 式鬼魔神（紫・異魔神ブレイヴ）
const NORMAL_BRAVE = "BS10-062" // 通常ブレイヴ
const JUMETSUGEKI_SP = "BS28-016" // Lv1-3通常破壊時1ドロー＋Lv3【呪滅撃】『相手によるこのスピリットの破壊時』
const SUPER_ARMOR_PURPLE = "BS28-030" // 【超装甲：赤/紫/青】
const HAND_IMMUNE_NEXUS = "BS28-071" // Lv1-2 自分の手札は相手の効果を受けない
const FLASH_MAGIC = "BS01-125" // デッドリィバランス（紫・コスト3・フラッシュ：お互いスピリット1体破壊）
const PURPLE_MAGIC = "BS35-088" // 紫マジック（回収対象・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const ULT_RED = "BS24-058" // アルティメット・ドラグサウルス

const newGame = (): GameState =>
    createGame("g", { p1: "先攻", p2: "後攻" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } }, "p1", { soulCore: true })

const setSoulOn = (player: GameState["players"]["p1"], inst: ReturnType<typeof createInstance>) => {
    player.soulCore = { zone: "instance", instanceId: inst.instanceId }
}

const setupAttack = (interactiveTargets = false): GameState => {
    const state = newGame()
    state.interactiveTargets = interactiveTargets
    state.turnPlayer = "p1"
    state.priorityPlayer = "p1"
    state.turn = 3
    state.phase = "attack"
    state.players.p1.reserve = 10
    state.players.p2.reserve = 10
    return state
}

const attachBrave = (state: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string, imajinSlot?: "left" | "right") => {
    const brave = createInstance(braveId, state.turn, 0)
    brave.braveCombined = true
    state.players[pid].field.combinedBraves.push(brave)
    ;(host.braveRefs ??= []).push({ instanceId: brave.instanceId, slot: imajinSlot ?? "single" })
    return brave
}

console.log("=== 前提: カード8枚の定義確認 ===")
{
    for (const id of [METAL_BONE, GREIZAS, SHIEN_KIRIN, ZON_SAAG, TSUCHIMIKADO, PALACE_CASTLE, RETURN_SMOKE, DIES_IRAE]) {
        const c = getCard(id)
        assert(c.cardId === id && c.effects.length >= 2, `${id} が定義されている`)
    }
}

console.log("=== 1. F4: BS35-016 メタルボーンドラゴン（targetMinCores: 2 の指定アタック＋消滅ドロー） ===")
{
    // 動く場面：コア2個以上の回復/疲労スピリット（Q5780）は指定アタック可
    // 動かない場面：コア1個のスピリット・アルティメットは指定アタック不可
    const state = setupAttack()
    const attacker = createInstance(METAL_BONE, 1, 3) // Lv2
    const opp2 = createInstance(VANILLA, 1, 2)
    const opp2Rested = createInstance(VANILLA, 1, 2)
    opp2Rested.isRested = true
    const opp1 = createInstance(VANILLA, 1, 1)
    const oppUlt = createInstance(ULT_RED, 1, 3)
    state.players.p1.field.spirits.push(attacker)
    state.players.p2.field.spirits.push(opp2, opp2Rested, opp1)
    state.players.p2.field.ultimates.push(oppUlt)

    assert(validateAttack(state, "p1", attacker.instanceId, opp2.instanceId) === null, "コア2個の相手スピリットを指定アタックできる")
    assert(validateAttack(state, "p1", attacker.instanceId, opp2Rested.instanceId) === null, "コア2個の疲労スピリットも指定アタックできる（Q5780）")
    assert(validateAttack(state, "p1", attacker.instanceId, opp1.instanceId) !== null, "コア1個の相手スピリットは指定アタックできない")
    assert(validateAttack(state, "p1", attacker.instanceId, oppUlt.instanceId) !== null, "アルティメットは指定アタックできない")

    // Lv2アタック時：コア1個除去→消滅したとき1ドロー
    state.players.p2.field.spirits = [opp1]
    const handBefore = state.players.p1.hand.length
    const err = handleAction(state, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(err === null, `アタック成功（${err ?? "ok"}）`)
    assert(state.players.p2.field.spirits.length === 0, "BS35-016 Lv2アタック時でコア1個の相手スピリットが消滅")
    assert(state.players.p1.hand.length === handBefore + 1, "消滅したとき1枚ドローする")
}

{
    // 消滅しなければドローしない
    const state = setupAttack()
    const attacker = createInstance(METAL_BONE, 1, 3)
    const opp3 = createInstance(VANILLA, 1, 3)
    state.players.p1.field.spirits.push(attacker)
    state.players.p2.field.spirits.push(opp3)
    const handBefore = state.players.p1.hand.length
    handleAction(state, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(opp3.cores === 2, "コア3個の相手スピリットから1個取り除く")
    assert(state.players.p1.hand.length === handBefore, "消滅していなければドローしない")
}

console.log("=== 2. F5: BS35-018 騎死龍グレイザス（相手による消滅/破壊時効果の発揮＋対話＋除外） ===")
{
    // 動く場面：BS35-021 ゾン・サーグの『相手による消滅/破壊時』を消滅/破壊させずに発揮（Q5784：回復しない）
    const state = setupAttack(false)
    const greizas = createInstance(GREIZAS, 1, 1)
    const zonsaag = createInstance(ZON_SAAG, 1, 1)
    zonsaag.isRested = true
    const oppSp = createInstance(VANILLA, 1, 2)
    state.players.p1.field.spirits.push(greizas, zonsaag)
    state.players.p2.field.spirits.push(oppSp)

    handleAction(state, "p1", { type: "attack", instanceId: greizas.instanceId })
    assert(oppSp.cores === 1, "グレイザスのアタック時でゾン・サーグの効果を発揮し相手コア1個をボイドへ")
    assert(zonsaag.cores === 2, "ボイドからコア1個をゾン・サーグに置く")
    assert(zonsaag.isRested === true, "消滅/破壊待機中ではないためゾン・サーグは回復しない（Q5784）")
}

{
    // 中断再開（interactiveTargets: true）：BS35-021 の onDestroy/onVanish ペアが二重候補にならず1回で発揮できる
    const state = setupAttack(true)
    const greizas = createInstance(GREIZAS, 1, 1)
    const zonsaag = createInstance(ZON_SAAG, 1, 1)
    const oppSp = createInstance(VANILLA, 1, 2)
    state.players.p1.field.spirits.push(greizas, zonsaag)
    state.players.p2.field.spirits.push(oppSp)

    handleAction(state, "p1", { type: "attack", instanceId: greizas.instanceId })
    assert(state.pendingChoice !== null, "対話モードでゾン・サーグの効果発揮の確認で中断する")
    handleAction(state, "p1", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
    if (state.pendingChoice) {
        handleAction(state, "p1", { type: "resolveChoice", option: state.pendingChoice.options![0]! })
    }
    assert(state.pendingChoice === null, "対話再開後に完了する")
    assert(oppSp.cores === 1 && zonsaag.cores === 2, "対話再開でゾン・サーグの効果が正しく解決される")
}

{
    // 動かない場面：通常破壊時効果（Q5781）と【呪滅撃】（Q5782）は発揮させられない
    const state = setupAttack(false)
    const greizas = createInstance(GREIZAS, 1, 1)
    const jumetsu = createInstance(JUMETSUGEKI_SP, 1, 6) // Lv3（通常破壊時1ドロー＋Lv3【呪滅撃】）
    state.players.p1.field.spirits.push(greizas, jumetsu)
    const handBefore = state.players.p1.hand.length
    const oppLifeBefore = state.players.p2.life

    handleAction(state, "p1", { type: "attack", instanceId: greizas.instanceId })
    assert(state.players.p1.hand.length === handBefore, "通常の破壊時効果は発揮させられない（Q5781）")
    assert(state.players.p2.life === oppLifeBefore, "【呪滅撃】は発揮させられない（Q5782）")
}

{
    // BS35-018 Lv2合体時：合体スピリットがアタックしたとき相手手札1枚をランダム破棄
    const state = setupAttack(false)
    const greizas = createInstance(GREIZAS, 1, 3) // Lv2
    attachBrave(state, "p1", greizas, NORMAL_BRAVE)
    state.players.p1.field.spirits.push(greizas)
    state.players.p2.hand = [VANILLA, VANILLA]

    handleAction(state, "p1", { type: "attack", instanceId: greizas.instanceId })
    assert(state.players.p2.hand.length === 1, "合体時Lv2のグレイザスで合体スピリットアタック時に相手手札1枚を破棄")
}

console.log("=== 3. F7: BS35-X02 六冥魔導ディエス・レイス（マジック使用税・Q5825・Q5826・Q5827・対話・ソウルコア） ===")
{
    // 動く場面（合体スピリットアタック中）：相手スピリットに通常コア4個以上あれば4個ボイド置きでマジック使用可
    const state = setupAttack(false)
    const dies = createInstance(DIES_IRAE, 1, 1) // Lv1
    const att = createInstance(METAL_BONE, 1, 1) // コスト4・Lv1（合体条件コスト3以上を満たし、Lv1アタック時効果なし）
    attachBrave(state, "p1", att, NORMAL_BRAVE)
    state.players.p1.field.spirits.push(dies, att)

    const p2Sp = createInstance(VANILLA, 1, 5)
    state.players.p2.field.spirits.push(p2Sp)
    state.players.p2.hand = [FLASH_MAGIC]

    handleAction(state, "p1", { type: "attack", instanceId: att.instanceId })
    assert(state.battle !== null, "合体スピリットのアタックでバトル中")
    assert(hasEffectTax(state, "p2", "magic", { from: FROM_HAND }), "BS35-X02の使用税が有効")
    assert(validateCastMagic(state, "p2", 0) === null, "通常コア5個あるスピリットがいればマジック使用可能")
    assert(!hasEffectTax(state, "p2", "burst"), "バースト発動には課税されない（Q5827）")
    const castErr = handleAction(state, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(castErr === null, `マジック使用成功（${castErr ?? "ok"}）`)
    assert(p2Sp.cores === 1, "マジック使用税として相手スピリットからコア4個がボイドに置かれた")
}

{
    // 中断再開（interactiveTargets: true）：複数スピリットから4個選んでボイドに置く（blocksUse なので断れない）
    const state = setupAttack(true)
    const dies = createInstance(DIES_IRAE, 1, 1)
    const att = createInstance(METAL_BONE, 1, 1)
    attachBrave(state, "p1", att, NORMAL_BRAVE)
    state.players.p1.field.spirits.push(dies, att)

    const p2a = createInstance(VANILLA, 1, 3)
    const p2b = createInstance(VANILLA, 1, 3)
    state.players.p2.field.spirits.push(p2a, p2b)
    state.players.p2.hand = [FLASH_MAGIC]

    handleAction(state, "p1", { type: "attack", instanceId: att.instanceId })
    handleAction(state, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(state.pendingChoice !== null && state.pendingChoice.pid === "p2", "対話モードでボイドに置くコアの選択で中断する")
    assert(state.pendingChoice!.optional === false, "blocksUse のため任意で断る選択肢にならない")
    handleAction(state, "p2", { type: "resolveChoice", instanceId: p2a.instanceId })
    handleAction(state, "p2", { type: "resolveChoice", instanceId: p2a.instanceId })
    handleAction(state, "p2", { type: "resolveChoice", instanceId: p2b.instanceId })
    handleAction(state, "p2", { type: "resolveChoice", instanceId: p2b.instanceId })
    assert(p2a.cores === 1 && p2b.cores === 1, "選んだ配分どおりにコア4個がボイドに置かれた")
    // 税の支払い後にデッドリィバランス本体の破壊選択へ進む
    for (let i = 0; i < 6 && state.pendingChoice; i++) {
        const c = state.pendingChoice
        if (c.candidates.length > 0) {
            handleAction(state, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! })
        } else if (c.options && c.options.length > 0) {
            handleAction(state, c.pid, { type: "resolveChoice", option: c.options[0]! })
        } else {
            break
        }
    }
    assert(state.pendingChoice === null, "4個選び終えてマジック解決が完了する")
}

{
    // 動かない場面（ソウルコア込み4個・通常コア3個）：ソウルコアはボイドに置けないため使用不可
    const state = setupAttack(false)
    const dies = createInstance(DIES_IRAE, 1, 1)
    const att = createInstance(METAL_BONE, 1, 1)
    attachBrave(state, "p1", att, NORMAL_BRAVE)
    state.players.p1.field.spirits.push(dies, att)

    const p2Sp = createInstance(VANILLA, 1, 4)
    state.players.p2.field.spirits.push(p2Sp)
    setSoulOn(state.players.p2, p2Sp) // 通常コア3 + ソウルコア1
    state.players.p2.hand = [FLASH_MAGIC]

    handleAction(state, "p1", { type: "attack", instanceId: att.instanceId })
    const err = validateCastMagic(state, "p2", 0)
    assert(err !== null, "ソウルコア込み4個（通常コア3個）ではボイドに4個置けずマジックを使用できない")
}

{
    // 動かない場面（Q5826）：【超装甲：紫】のスピリットからはディエス・レイスの効果でコアをボイドに置けず使用不可
    const state = setupAttack(false)
    const dies = createInstance(DIES_IRAE, 1, 1)
    const att = createInstance(METAL_BONE, 1, 1)
    attachBrave(state, "p1", att, NORMAL_BRAVE)
    state.players.p1.field.spirits.push(dies, att)

    const armored = createInstance(SUPER_ARMOR_PURPLE, 1, 5) // 【超装甲：赤/紫/青】
    state.players.p2.field.spirits.push(armored)
    state.players.p2.hand = [FLASH_MAGIC]

    handleAction(state, "p1", { type: "attack", instanceId: att.instanceId })
    const err = validateCastMagic(state, "p2", 0)
    assert(err !== null, "【超装甲：紫】のスピリットからはボイドに置けずマジックを使用できない（Q5826）")
}

{
    // 課税されない場面1：非合体スピリットのアタック中は課税なし
    const state = setupAttack(false)
    const dies = createInstance(DIES_IRAE, 1, 1)
    const att = createInstance(METAL_BONE, 1, 1) // 非合体
    state.players.p1.field.spirits.push(dies, att)
    state.players.p2.hand = [FLASH_MAGIC] // 相手スピリット0体

    handleAction(state, "p1", { type: "attack", instanceId: att.instanceId })
    assert(validateCastMagic(state, "p2", 0) === null, "非合体スピリットのアタック中は使用税が掛からない")
}

{
    // 課税されない場面2（Q5825）：手札が相手の効果を受けないなら手札からマジック使用時に課税なし
    const state = setupAttack(false)
    const dies = createInstance(DIES_IRAE, 1, 1)
    const att = createInstance(METAL_BONE, 1, 1)
    attachBrave(state, "p1", att, NORMAL_BRAVE)
    state.players.p1.field.spirits.push(dies, att)

    const nexus = createInstance(HAND_IMMUNE_NEXUS, 1, 1)
    const p2Sp = createInstance(VANILLA, 1, 5)
    state.players.p2.field.nexuses.push(nexus)
    state.players.p2.field.spirits.push(p2Sp)
    state.players.p2.hand = [FLASH_MAGIC]

    handleAction(state, "p1", { type: "attack", instanceId: att.instanceId })
    assert(validateCastMagic(state, "p2", 0) === null, "手札耐性があればマジック使用可能（Q5825）")
    handleAction(state, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(p2Sp.cores === 5, "手札耐性があればコアをボイドに置かずにマジックを使える（Q5825）")
}

{
    // BS35-X02 Lv2合体時アタック時：異魔神合体なら6個トラッシュ、通常ブレイヴ合体なら3個リザーブ
    const state1 = setupAttack(false)
    const dies1 = createInstance(DIES_IRAE, 1, 3) // Lv2
    attachBrave(state1, "p1", dies1, SHIKIONI_MAJIN, "left")
    const opp1 = createInstance(VANILLA, 1, 7)
    state1.players.p1.field.spirits.push(dies1)
    state1.players.p2.field.spirits.push(opp1)
    const trashBefore = state1.players.p2.trashCores
    handleAction(state1, "p1", { type: "attack", instanceId: dies1.instanceId })
    assert(opp1.cores === 1 && state1.players.p2.trashCores === trashBefore + 6, "異魔神合体時は相手スピリットのコア6個をトラッシュへ")

    const state2 = setupAttack(false)
    const dies2 = createInstance(DIES_IRAE, 1, 3) // Lv2
    attachBrave(state2, "p1", dies2, NORMAL_BRAVE)
    const opp2 = createInstance(VANILLA, 1, 5)
    state2.players.p1.field.spirits.push(dies2)
    state2.players.p2.field.spirits.push(opp2)
    const reserveBefore = state2.players.p2.reserve
    handleAction(state2, "p1", { type: "attack", instanceId: dies2.instanceId })
    assert(opp2.cores === 2 && state2.players.p2.reserve === reserveBefore + 3, "通常ブレイヴ合体時は相手スピリットのコア3個をリザーブへ")
}

console.log("=== 4. 既存5枚（BS35-020・021・022・075・088）＋ソウルコアあり場面 ===")
{
    // BS35-020 紫煙麒麟：トラッシュでコスト3扱い＋召喚時トラッシュ霊獣枚数ぶんコア除去
    const state = newGame()
    state.players.p1.trashCards = [SHIEN_KIRIN, SHIEN_KIRIN]
    assert(zoneCardCostAs(state, "p1", getCard(SHIEN_KIRIN), "trash") === 3, "BS35-020はトラッシュでコスト3扱い")

    const kirin = createInstance(SHIEN_KIRIN, 1, 1)
    const oppUlt = createInstance(ULT_RED, 1, 4)
    state.players.p1.field.spirits.push(kirin)
    state.players.p2.field.ultimates.push(oppUlt)
    fireTrigger(state, "p1", kirin, "onSummon")
    assert(oppUlt.cores === 2, "トラッシュの霊獣2枚ぶん相手のアルティメットからコア2個除去")
}

{
    // BS35-021 冥龍ゾン・サーグ：ソウルコアあり場面（相手スピリットがソウルコアのみならボイドに置けず残存不可）
    const state = setupAttack(false)
    const zonsaag = createInstance(ZON_SAAG, 1, 1)
    zonsaag.isRested = true
    const oppSoulOnly = createInstance(VANILLA, 1, 1)
    state.players.p1.field.spirits.push(zonsaag)
    state.players.p2.field.spirits.push(oppSoulOnly)
    setSoulOn(state.players.p2, oppSoulOnly)

    resolveAction(state, "p2", null, { type: "destroy", count: 1 })
    assert(state.players.p1.field.spirits.length === 0, "相手スピリットがソウルコアのみだとボイドに置けずゾン・サーグは残れない")
}

{
    // BS35-022 陰陽鬼ツチミカド：【起導：紫/黄/青】ソウルコア→トラッシュで紫Sバースト発動＋紫マジック回収
    const state = setupAttack(false)
    const tsuchi = createInstance(TSUCHIMIKADO, 1, 3) // Lv2（ソウルコア1個をトラッシュへ置いてもLv2維持）
    state.players.p1.field.spirits.push(tsuchi)
    setSoulOn(state.players.p1, tsuchi)
    state.players.p1.burst = TSUCHIMIKADO // 紫のSバースト（召喚）
    state.players.p1.burstSet = true
    state.players.p1.trashCards = [PURPLE_MAGIC]

    handleAction(state, "p1", { type: "attack", instanceId: tsuchi.instanceId })
    assert(state.players.p1.burst === null, "起導でSバーストが発動した")
    assert(state.players.p1.field.spirits.length === 2, "発動したSバースト（ツチミカド）が召喚された")
    assert(state.players.p1.hand.includes(PURPLE_MAGIC), "発動後にトラッシュの紫マジック1枚を手札に戻した")
}

{
    // BS35-075 No.4 パレスキャッスル：Lv2エンドステップにトラッシュにソウルコアがあるときだけSバーストスピリットをセット
    const state = newGame()
    state.turnPlayer = "p1"
    state.priorityPlayer = "p1"
    state.phase = "attack"
    const castle = createInstance(PALACE_CASTLE, 1, 1) // Lv2
    state.players.p1.field.nexuses.push(castle)
    state.players.p1.trashCards = [TSUCHIMIKADO]
    state.players.p1.trashCores = 1
    state.players.p1.soulCore = { zone: "trash" }
    handleAction(state, "p1", { type: "endTurn" })
    assert(state.players.p1.burst === TSUCHIMIKADO, "トラッシュにソウルコアがあるとエンドステップでSバーストスピリットをセットできる")

    const state2 = newGame()
    state2.turnPlayer = "p1"
    state2.priorityPlayer = "p1"
    state2.phase = "attack"
    const castle2 = createInstance(PALACE_CASTLE, 1, 1)
    state2.players.p1.field.nexuses.push(castle2)
    state2.players.p1.trashCards = [TSUCHIMIKADO]
    state2.players.p1.soulCore = { zone: "reserve" }
    handleAction(state2, "p1", { type: "endTurn" })
    assert(state2.players.p1.burst === null, "トラッシュにソウルコアが無ければセットできない")
}

{
    // BS35-088 リターンスモーク：ソウルコア不使用→コスト4以下（トラッシュコスト3扱いのBS35-020可、コスト6不可）、ソウルコア使用→コスト6以下可
    const state1 = newGame()
    state1.turnPlayer = "p1"
    state1.priorityPlayer = "p1"
    state1.phase = "main"
    state1.players.p1.reserve = 6
    state1.players.p1.hand = [RETURN_SMOKE]
    state1.players.p1.trashCards = [SHIEN_KIRIN] // 本来コスト6だがトラッシュでコスト3扱い
    handleAction(state1, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(state1.players.p1.field.spirits.some((s) => s.cardId === SHIEN_KIRIN), "ソウルコア不使用でトラッシュコスト3扱いの紫煙麒麟を召喚できる")

    const state2 = newGame()
    state2.turnPlayer = "p1"
    state2.priorityPlayer = "p1"
    state2.phase = "main"
    state2.players.p1.reserve = 6
    state2.players.p1.soulCore = { zone: "reserve" }
    state2.players.p1.hand = [RETURN_SMOKE]
    state2.players.p1.trashCards = [DIES_IRAE] // コスト6
    handleAction(state2, "p1", { type: "castMagic", handIndex: 0, timing: "main", paySoulCoreFromReserve: true })
    assert(state2.players.p1.field.spirits.some((s) => s.cardId === DIES_IRAE), "ソウルコア使用でコスト6のディエス・レイスを召喚できる")
}

console.log("✅ part1648 完了")
