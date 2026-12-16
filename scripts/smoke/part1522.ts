// smoke パート1522（BSC20_24 u35：N12 combineOwnBrave 召喚個体への最大2つ合体、F47 onstageReturnSubstitute の restTarget、BSC23-X01〜X05）
import {
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { fireFieldEventTriggers } from "../../server/src/logic/fieldEventTriggers"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { ONSTAGE_SUBSTITUTE_REST, ONSTAGE_SUBSTITUTE_REST_SUBJECT, ONSTAGE_SUBSTITUTE_RETURN } from "../../server/src/logic/keywords/onstage"

const X01 = "BSC23-X01" // ［輝き天女］レイ・オーバ（黄・コスト8・シャイニーハーツ）
const X02 = "BSC23-X02" // リゼ・クロムウェル（黄・コスト0・アブソリューツ・私服）
const X03 = "BSC23-X03" // ［戦国の女神］ディアナ・フルール（黄・コスト7・ソロパート）
const X04 = "BSC23-X04" // 戦国姫 真姫奈（黄・コスト8・Sバースト）
const X05 = "BSC23-X05" // ［戦国艶姫］ブラックスター（黄・コスト7・レジェンドール）
const RABBY = "BSC16-003" // ラビィ・ダーリン（黄・コスト1・オンステージ・シャイニーハーツ）
const RABBY_COSTUME = "BSC18-002" // ［グリーンバンビーナ］ラビィ・ダーリン（黄・コスト5・衣装・シャイニーハーツ）
const BRAVE1 = "BS10-065" // ヘッジボルグ（紫・コスト4・合体条件コスト4以上）
const BRAVE2 = "BS10-066" // 騎士王蛇ペンドラゴン（紫・コスト5・合体条件コスト3以上）
const BACKSTAGE = "BSC18-039" // バックステージ（黄・ネクサス・onstageReturnSubstitute）
const DIANA_PLAIN = "BSC18-028" // ディアナ・フルール（黄・コスト4・私服）
const BOUNCE_IMMUNE = "BS28-002" // 自分の赤すべて手札/デッキに戻らない
const SHIEN = "BS33-019" // 紫煙獅子（紫・コスト6・Lv2-3 効果召喚に5コスト余分）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X01).name === "［輝き天女］レイ・オーバ" && getCard(X01).cost === 8, "X01")
    assert(getCard(X02).name === "リゼ・クロムウェル" && getCard(X02).cost === 0, "X02")
    assert(getCard(X03).name === "［戦国の女神］ディアナ・フルール" && getCard(X03).cost === 7, "X03")
    assert(getCard(X04).name === "戦国姫 真姫奈" && getCard(X04).cost === 8, "X04")
    assert(getCard(X05).name === "［戦国艶姫］ブラックスター" && getCard(X05).cost === 7, "X05")
    assert(getCard(RABBY).name === "ラビィ・ダーリン" && getCard(RABBY_COSTUME).name === "［グリーンバンビーナ］ラビィ・ダーリン", "オンステージ組")
    assert(getCard(BRAVE1).type === "brave" && getCard(BRAVE2).type === "brave", "ブレイヴ2種")
    assert(getCard(BACKSTAGE).name === "バックステージ" && getCard(BACKSTAGE).type === "nexus", "バックステージ")
    assert(getCard(DIANA_PLAIN).name === "ディアナ・フルール", "私服ディアナ")
    assert(getCard(BOUNCE_IMMUNE).type === "spirit" && getCard(BOUNCE_IMMUNE).colors.includes("red"), "バウンス耐性持ち赤スピリット")
    assert(getCard(SHIEN).name === "紫煙獅子", "紫煙獅子")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCore(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
    refreshLevelAsOverrides(s)
}

function finishSummonPrompts(s: GameState, pid: PlayerId): void {
    for (let i = 0; i < 6; i++) {
        if (s.pendingChoice?.kind === "card") {
            handleAction(s, pid, { type: "resolveChoice", cardIndex: s.pendingChoice.cardIndices![0]! })
            continue
        }
        if (answerCoreLevel(s, pid)) continue
        break
    }
}

console.log("=== 1. N12（23-X01-2）動く（対話）：他シャイニーハーツのオンステージで場＋付け替えの計2つを合体 ===")
{
    const s = game("u35-n12-ok", true)
    s.phase = "attack"
    put(s, "p1", X01, 1)
    const rabby = put(s, "p1", RABBY, 1)
    const b1 = put(s, "p1", BRAVE1, 1) // スピリット状態
    const otherHost = put(s, "p1", VANILLA, 1)
    const b2 = createInstance(BRAVE2, s.turn, 0)
    attachBrave(s, "p1", otherHost, b2) // 他スピリットに合体中
    s.players.p1.hand = [RABBY_COSTUME]
    refreshLevelAsOverrides(s)

    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: rabby.instanceId, effectId: "BSC16-003-e1" })
    assert(err === null, `オンステージ起動が通る（${err}）`)
    finishSummonPrompts(s, "p1")
    // X01-e2 の発動確認
    assert(s.pendingChoice?.confirm === true, "X01-e2 の任意発動確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    // 1つ目のブレイヴ選択（スピリット状態の b1）
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional === true, "1つ目のブレイヴ選択待ち（任意）")
    assert(s.pendingChoice!.candidates.includes(b1.instanceId) && s.pendingChoice!.candidates.includes(b2.instanceId), "スピリット状態と合体中の両方が候補")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: b1.instanceId })
    // 2つ目のブレイヴ選択（合体中の b2 を付け替え）
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional === true, "2つ目のブレイヴ選択待ち（任意）")
    assert(!s.pendingChoice!.candidates.includes(b1.instanceId) && s.pendingChoice!.candidates.includes(b2.instanceId), "1つ目は除外され2つ目だけ候補")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: b2.instanceId })
    assert(s.pendingChoice === null, "2つ合体で完了")

    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === RABBY_COSTUME)
    assert(summoned !== undefined, "衣装ラビィが場にいる")
    assert((summoned?.braveRefs?.length ?? 0) === 2, "ブレイヴ2つと合体している")
    assert((otherHost.braveRefs?.length ?? 0) === 0, "元のホストからブレイヴが外れて付け替わった")
}

console.log("=== 2. N12（23-X01-2）動く（対話途中スキップ）：1つだけ合体して2つ目をやめる ===")
{
    const s = game("u35-n12-skip", true)
    s.phase = "attack"
    put(s, "p1", X01, 1)
    const rabby = put(s, "p1", RABBY, 1)
    const b1 = put(s, "p1", BRAVE1, 1)
    put(s, "p1", BRAVE2, 1)
    s.players.p1.hand = [RABBY_COSTUME]
    refreshLevelAsOverrides(s)

    handleAction(s, "p1", { type: "activateAbility", instanceId: rabby.instanceId, effectId: "BSC16-003-e1" })
    finishSummonPrompts(s, "p1")
    handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    handleAction(s, "p1", { type: "resolveChoice", instanceId: b1.instanceId })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional === true, "2つ目の選択待ちが出る")
    handleAction(s, "p1", { type: "resolveChoice" }) // スキップ
    assert(s.pendingChoice === null, "スキップで終了")

    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === RABBY_COSTUME)
    assert((summoned?.braveRefs?.length ?? 0) === 1, "1つだけ合体して終えられる")
}

console.log("=== 3. N12（23-X01-2）動かない：レイ・オーバ自身のオンステージ召喚では不発 ===")
{
    const s = game("u35-n12-self", false)
    s.phase = "attack"
    const x01 = put(s, "p1", X01, 1)
    x01.summonedBy = "onstage"
    put(s, "p1", BRAVE1, 1)
    refreshLevelAsOverrides(s)

    fireFieldEventTriggers(s, "p1", "ownSpiritSummoned", { pid: "p1", inst: x01 }, undefined, x01.instanceId, undefined, { summonedBy: "onstage" })
    assert((x01.braveRefs?.length ?? 0) === 0, "自身のオンステージ召喚では合体しない（excludeSelf）")
}

console.log("=== 4. F47（23-X02-2）動く（対話・ソウルコアあり）：自身疲労の X02 下でオンステージ主体を疲労させて場に残す ===")
{
    const s = game("u35-f47-ok", true)
    s.phase = "attack"
    const x02 = put(s, "p1", X02, 1)
    x02.isRested = true // 発生源自身が疲労していても可
    putSoulCore(s, "p1", x02)
    const rabby = put(s, "p1", RABBY, 1)
    s.players.p1.hand = [RABBY_COSTUME]
    refreshLevelAsOverrides(s)

    const handBefore = s.players.p1.hand.length
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: rabby.instanceId, effectId: "BSC16-003-e1" })
    assert(err === null, `オンステージ起動が通る（${err}）`)
    assert(s.pendingChoice?.kind === "option", "置換の選択待ちが出る")
    assert(s.pendingChoice!.options?.includes(ONSTAGE_SUBSTITUTE_REST_SUBJECT) === true, "主体疲労の選択肢が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: ONSTAGE_SUBSTITUTE_REST_SUBJECT })
    finishSummonPrompts(s, "p1")
    assert(s.pendingChoice === null, "処理完了")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === rabby.instanceId), "オンステージしたラビィが場に残る")
    assert(rabby.isRested === true, "オンステージしたラビィが疲労している")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RABBY_COSTUME), "手札の衣装ラビィが無償召喚された")
    assert(s.players.p1.hand.length === handBefore, "1枚召喚＋1枚ドローで手札枚数が戻る")
}

console.log("=== 5. F47（23-X02-2）動く（両方あるときの3択）：バックステージと X02 が両方あれば両方を選択肢に出す ===")
{
    const s = game("u35-f47-both", true)
    s.phase = "attack"
    const bs = createInstance(BACKSTAGE, s.turn, 0)
    s.players.p1.field.nexuses.push(bs)
    const x02 = put(s, "p1", X02, 1)
    putSoulCore(s, "p1", x02)
    const rabby = put(s, "p1", RABBY, 1)
    s.players.p1.hand = [RABBY_COSTUME]
    refreshLevelAsOverrides(s)

    handleAction(s, "p1", { type: "activateAbility", instanceId: rabby.instanceId, effectId: "BSC16-003-e1" })
    assert(s.pendingChoice?.kind === "option", "3択の選択待ちが出る")
    const opts = s.pendingChoice!.options ?? []
    assert(
        opts.includes(ONSTAGE_SUBSTITUTE_REST) && opts.includes(ONSTAGE_SUBSTITUTE_REST_SUBJECT) && opts.includes(ONSTAGE_SUBSTITUTE_RETURN),
        `3択がすべて出る（実際: ${opts.join(" / ")}）`,
    )
    // 主体疲労を選ぶとネクサスは回復のまま・主体だけ疲労
    handleAction(s, "p1", { type: "resolveChoice", option: ONSTAGE_SUBSTITUTE_REST_SUBJECT })
    finishSummonPrompts(s, "p1")
    assert(bs.isRested === false && rabby.isRested === true, "主体疲労を選べばネクサスは回復のまま・主体が疲労")
}

console.log("=== 6. F47（23-X02-2）動かない：ソウルコア無し／戻す側選択では通常どおりデッキ下へ戻る ===")
{
    // ソウルコア無し
    const s = game("u35-f47-no-sc", true)
    s.phase = "attack"
    put(s, "p1", X02, 1) // ソウルコアなし
    const rabby = put(s, "p1", RABBY, 1)
    s.players.p1.hand = [RABBY_COSTUME]
    refreshLevelAsOverrides(s)

    handleAction(s, "p1", { type: "activateAbility", instanceId: rabby.instanceId, effectId: "BSC16-003-e1" })
    assert(s.pendingChoice?.options?.includes(ONSTAGE_SUBSTITUTE_REST_SUBJECT) !== true, "ソウルコア無しでは置換の選択肢が出ない")
    finishSummonPrompts(s, "p1")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === rabby.instanceId), "通常どおりデッキの下に戻った")

    // ソウルコアありでも「デッキの下に戻す」を選ぶ
    const s2 = game("u35-f47-return", true)
    s2.phase = "attack"
    const x02 = put(s2, "p1", X02, 1)
    putSoulCore(s2, "p1", x02)
    const rabby2 = put(s2, "p1", RABBY, 1)
    s2.players.p1.hand = [RABBY_COSTUME]
    refreshLevelAsOverrides(s2)

    handleAction(s2, "p1", { type: "activateAbility", instanceId: rabby2.instanceId, effectId: "BSC16-003-e1" })
    handleAction(s2, "p1", { type: "resolveChoice", option: ONSTAGE_SUBSTITUTE_RETURN })
    finishSummonPrompts(s2, "p1")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === rabby2.instanceId), "戻す側を選べば通常どおりデッキの下に戻る")
}

console.log("=== 7. 23-X03-2（ソロパート・ソウルコアあり／なし）：破壊耐性の有無 ===")
{
    const s = game("u35-x03", false)
    const x03 = put(s, "p1", X03, 1)
    putSoulCore(s, "p1", x03)
    const diana = put(s, "p1", DIANA_PLAIN, 1)
    const oppSp = put(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)

    resolveAction(s, "p2", oppSp, { type: "destroy", all: true })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === x03.instanceId), "ソウルコアありで X03 は相手の効果で破壊されない")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === diana.instanceId), "ソウルコアありで私服ディアナも破壊されない")

    // ソウルコアを外すと破壊される
    s.players.p1.soulCore = { zone: "reserve" }
    delete x03.soulCoreOn
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", oppSp, { type: "destroy", all: true })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === diana.instanceId), "ソウルコア無しでは破壊される")
}

console.log("=== 8. 23-X04-2（Sバースト）：自身の戻らない効果は無効にしてデッキ下へ、他カード付与は戻らない ===")
{
    const burstEff = getCard(X04).effects.find((e) => e.kind === "burst")!
    assert(burstEff.kind === "burst" && burstEff.sBurst === true, "X04 は Sバースト")

    // 対象自身の効果によるデッキ戻し耐性：無効にして戻せる
    const s1 = game("u35-x04-direct", false)
    s1.players.p1.burst = X04
    s1.players.p1.burstSet = true
    const bImm = put(s1, "p2", BOUNCE_IMMUNE, 1)
    refreshLevelAsOverrides(s1)
    resolveAction(s1, "p1", null, burstEff.action, undefined, undefined, undefined, undefined, undefined, X04)
    assert(!s1.players.p2.field.spirits.some((sp) => sp.instanceId === bImm.instanceId), "自身のバウンス耐性は無効化されデッキ下へ戻った")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === X04), "効果発揮後に X04 が無償召喚された")

    // 他カードから付与されたデッキ戻し耐性：対象自身の効果でないので戻らない
    const s2 = game("u35-x04-other", false)
    s2.players.p1.burst = X04
    s2.players.p1.burstSet = true
    put(s2, "p2", BOUNCE_IMMUNE, 1) // 別のカードが赤すべてに耐性付与（BP3000）
    const otherRed = put(s2, "p2", VANILLA, 1) // 赤（BP1000）
    refreshLevelAsOverrides(s2)
    s2.interactiveTargets = true
    resolveAction(s2, "p1", null, burstEff.action, undefined, undefined, undefined, undefined, undefined, X04)
    assert(s2.pendingChoice?.kind === "target", "X04 の対象選択待ちが出る")
    handleAction(s2, "p1", { type: "resolveChoice", instanceId: otherRed.instanceId })
    finishSummonPrompts(s2, "p1")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === otherRed.instanceId), "他カード付与のバウンス耐性は無効にならず場に残る")
}

console.log("=== 9. 23-X05-3（ソウルコアあり／なし・紫煙獅子）：余分コストなしで無償召喚／Lv1下がりは不可 ===")
{
    const s = game("u35-x05-ok", false)
    s.phase = "attack"
    const x05 = put(s, "p1", X05, 3) // Lv2（維持コア2。ソウルコアをトラッシュへ置いても2コアでLv2維持）
    putSoulCore(s, "p1", x05)
    const shien = put(s, "p2", SHIEN, 2) // Lv2（5コスト余分に支払う）
    s.players.p1.hand = [DIANA_PLAIN]
    s.players.p1.reserve = 1 // 余分5コストは払えない状態（維持コア1のみ）
    refreshLevelAsOverrides(s)

    const err = handleAction(s, "p1", { type: "attack", instanceId: x05.instanceId })
    assert(err === null, `X05 アタック宣言が通る（${err}）`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === shien.instanceId), "紫煙獅子が手札に戻った")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DIANA_PLAIN), "5コスト余分を払わず手札の詩姫が無償召喚された")

    // ソウルコアを置くとLv1に下がる（コア2＝うちソウルコア1）では後半を発揮できない
    const s2 = game("u35-x05-lvdown", false)
    s2.phase = "attack"
    const x05Low = put(s2, "p1", X05, 2) // Lv2だがソウルコアを外すとコア1＝Lv1
    putSoulCore(s2, "p1", x05Low)
    put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [DIANA_PLAIN]
    refreshLevelAsOverrides(s2)

    handleAction(s2, "p1", { type: "attack", instanceId: x05Low.instanceId })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === DIANA_PLAIN), "ソウルコアを置いてLv1に下がる場合は後半を発揮できない")
}

console.log("✅ part1522（BSC20_24 u35）すべて通過")
