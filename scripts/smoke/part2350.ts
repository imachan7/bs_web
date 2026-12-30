// smoke パート2350（BS50-072 カムナビノミコト：節2・G50-22 手札/手元のスピリットカード効果への2コスト支払い。REST_PARTS_gw16.md）
import { handUsageOptions } from "../../shared/rules/handUsage"
import { FROM_HAND, handCardUseTax, handCardUseTaxDenial } from "../../shared/rules/handCardTax"
import {
    assert,
    createGame,
    destroySpirit,
    endTurn,
    getCard,
    handleAction,
    putOnField,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState } from "./helpers"
import { payZoneSpiritEffectTax } from "../../server/src/logic/effectTax"

const TARGET = "BS50-072" // カムナビノミコト（青・スピリット・コスト7）
const TENKAIHOU = "BS49-X06" // 轟海覇神ヤマタハイドラノカミ（青・スピリット・コスト10・召喚時【天界放：2】）
const GW_RED = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const SOKU = "BS01-053" // リーヴォルフ（緑・スピリット・コスト2・【神速】）
const MAGIC = "BS01-144" // サイレントウォール（白・マジック・コスト4・フラッシュ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・地竜）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "カムナビノミコト" && getCard(TARGET).type === "spirit", "TARGETはカムナビノミコト")
    assert(getCard(TENKAIHOU).name === "轟海覇神ヤマタハイドラノカミ" && getCard(TENKAIHOU).type === "spirit", "TENKAIHOUは轟海覇神ヤマタハイドラノカミ")
    assert(getCard(GW_RED).name === "創界神アポローン" && getCard(GW_RED).nexusKind === "grandwalker", "GW_REDは創界神アポローン")
    assert(getCard(SOKU).name === "リーヴォルフ" && getCard(SOKU).cost === 2, "SOKUはコスト2の神速スピリット")
    assert(getCard(MAGIC).name === "サイレントウォール" && getCard(MAGIC).type === "magic", "MAGICはフラッシュマジック")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "green" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function enterAttackFlash(s: GameState, attackerId: string): void {
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attackerId }) === null, "アタック宣言")
    assert(s.isFlashTiming && s.priorityPlayer === "p2", "p2のフラッシュタイミング")
}

function triggerTenkaihou(s: GameState): void {
    s.players.p1.hand = [TENKAIHOU]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "normal" } }) === null, "【天界放】持ちを召喚して発揮")
}

console.log("=== 1. 【天界放】の前は掛からない ===")
{
    const s = game("before-tenkaihou")
    const kamunabi = putOnField(s, "p1", TARGET, 1)
    putOnField(s, "p1", GW_RED, 4)
    s.players.p2.hand = [SOKU]
    s.players.p2.reserve = 3 // コスト2 + 維持1（税なしならちょうど払える）
    enterAttackFlash(s, kamunabi.instanceId)

    const opts = handUsageOptions(viewFor(s, { kind: "player", pid: "p2" }), "p2", 0)
    const sokuOpt = opts.find((o) => o.kind === "summon" && o.mode.kind === "soku")
    assert(sokuOpt !== undefined && sokuOpt.usable, "1: 【天界放】前は神速ボタンが使える")
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) === null, "1: 【天界放】前は追加コストなしで神速召喚できる")
}

console.log("=== 2. 【天界放】の後、相手は【神速】に2コスト余分に要り、足りなければ画面のボタンも出ない ===")
{
    const s = game("after-tenkaihou-short")
    const kamunabi = putOnField(s, "p1", TARGET, 1)
    putOnField(s, "p1", GW_RED, 4)
    triggerTenkaihou(s)
    assert(handCardUseTax(s, "p2", FROM_HAND, "spiritEffect").costTotal === 2, "2: 【天界放】後は2コストの税が掛かる")

    s.players.p2.hand = [SOKU]
    s.players.p2.reserve = 4 // 神速(2+1) + 税(2) = 5 に対して 4（足りない）
    enterAttackFlash(s, kamunabi.instanceId)

    const opts = handUsageOptions(viewFor(s, { kind: "player", pid: "p2" }), "p2", 0)
    const sokuOpt = opts.find((o) => o.kind === "summon" && o.mode.kind === "soku")
    assert(sokuOpt !== undefined && !sokuOpt.usable && !sokuOpt.usableField && sokuOpt.denial !== null, "2: コア不足なら画面のボタンも出ない")
    const err = handleAction(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } })
    assert(err !== null, "2: サーバー側でも神速召喚を拒否する")
}

console.log("=== 3. フィールドのコアでも払える ===")
{
    const s = game("pay-from-field")
    const kamunabi = putOnField(s, "p1", TARGET, 1)
    putOnField(s, "p1", GW_RED, 4)
    triggerTenkaihou(s)

    putOnField(s, "p2", VANILLA, 2) // フィールドに2コア（税の2コストをここから払う）
    s.players.p2.hand = [SOKU]
    s.players.p2.reserve = 3 // リザーブは神速のコスト2+維持1のちょうど3コア
    enterAttackFlash(s, kamunabi.instanceId)

    const opts = handUsageOptions(viewFor(s, { kind: "player", pid: "p2" }), "p2", 0)
    const sokuOpt = opts.find((o) => o.kind === "summon" && o.mode.kind === "soku")
    assert(sokuOpt !== undefined && sokuOpt.usableField && sokuOpt.denial === null, "3: フィールドのコアで払えるなら画面のボタンが出る")
    const err = handleAction(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } })
    assert(err === null, `3: フィールドのコアから2コスト支払って神速召喚できる（${err ?? "ok"}）`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === SOKU), "3: リーヴォルフが場に召喚されている")
    assert(s.players.p2.reserve === 0, `3: リザーブは0になっている（実際: ${s.players.p2.reserve}）`)
    assert(s.players.p2.trashCores === 4, `3: コスト2+税2=4コアがトラッシュへ（実際: ${s.players.p2.trashCores}）`)
}

console.log("=== 3b. 使用コストに選んだスピリットのコアは、2コストの支払い元に使わない ===")
{
    const s = game("pay-hold-sources")
    const chosen = putOnField(s, "p2", VANILLA, 3)
    const other = putOnField(s, "p2", VANILLA, 2)
    s.players.p2.reserve = 1
    s.players.p2.soulCore = null
    payZoneSpiritEffectTax(s, "p2", 2, ["テスト"], 1, [{ instanceId: chosen.instanceId, count: 3 }])
    assert(chosen.cores === 3 && s.players.p2.trashCores === 2, `3b: 選んだ3個は残り、別のスピリットから2個払う（実際: ${chosen.cores}）`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === other.instanceId && x.cores > 0), "3b: 別のスピリットのコアが使われた")
}

console.log("=== 4. 普通の召喚とマジックには掛からない ===")
{
    const s = game("normal-and-magic-exempt")
    const kamunabi = putOnField(s, "p1", TARGET, 1)
    putOnField(s, "p1", GW_RED, 4)
    triggerTenkaihou(s)

    // 通常の召喚には掛からない（normal 指定）
    assert(handCardUseTax(s, "p2", FROM_HAND, "normal").costTotal === 0, "4: 通常の召喚(normal)には掛からない")
    s.players.p2.reserve = 2
    assert(handCardUseTaxDenial(s, "p2", 2, FROM_HAND, "normal", 2) === null, "4: 通常の召喚は2コスト不足でも拒否されない")

    // マジック使用には掛からない（コスト4ちょうどで使える）
    s.players.p2.hand = [MAGIC]
    s.players.p2.reserve = 4
    enterAttackFlash(s, kamunabi.instanceId)
    const opts = handUsageOptions(viewFor(s, { kind: "player", pid: "p2" }), "p2", 0)
    const magicOpt = opts.find((o) => o.kind === "magic")
    assert(magicOpt !== undefined && magicOpt.usable && magicOpt.denial === null, "4: マジックには掛からず画面でも使える")
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `4: マジックは追加コストなしで使える（${err ?? "ok"}）`)
    assert(s.players.p2.reserve === 0, "4: マジック自身のコスト4だけ払った")
}

console.log("=== 5. このスピリットが離れても残り、次のターンには消える（Q7972） ===")
{
    const s = game("persists-after-leave-expires-next-turn")
    const kamunabi = putOnField(s, "p1", TARGET, 1)
    putOnField(s, "p1", GW_RED, 4)
    triggerTenkaihou(s)

    destroySpirit(s, "p1", kamunabi.instanceId)
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === TARGET), "5: カムナビノミコトが場を離れた")
    assert(handCardUseTax(s, "p2", FROM_HAND, "spiritEffect").costTotal === 2, "5: 場を離れてもこのターンの間は残る")

    endTurn(s)
    assert(handCardUseTax(s, "p2", FROM_HAND, "spiritEffect").costTotal === 0, "5: 次のターンには消える")
}

console.log("=== 6. 2枚あっても・2回【天界放】しても2コスト（重複しない） ===")
{
    const s = game("non-stacking")
    putOnField(s, "p1", TARGET, 1)
    putOnField(s, "p1", TARGET, 1)
    putOnField(s, "p1", GW_RED, 6)
    triggerTenkaihou(s)
    s.players.p1.reserve = 12
    triggerTenkaihou(s)
    assert(handCardUseTax(s, "p2", FROM_HAND, "spiritEffect").costTotal === 2, "6: 2枚＋2回天界放でも追加コストは2のまま")
}

console.log("すべてのチェックに合格しました 🎉（part2350）")
