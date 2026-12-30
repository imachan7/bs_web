// smoke パート2313（「このバトルの間、相手はフラッシュ効果を使えない」BSC22-X03・BS48-039：使う・発揮する入口すべて。Q11776・Q11777）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    giveTimedToPlayer,
    handleAction,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import {
    VAN, AWAKEN, DRAW, ACTIVATED, ACCEL, CHANGE, KOURIN, SOKU, RESSHIN, MUMEI, SWAP_SUMMON, KARAKA, SHU, GO, BURST_GRANT, KOBO, BURST_MAGIC,
    FLASH_ACTIONS, attackToFlash, endBattle, game, withMumei,
} from "./flashActions"
import type { CardInstance, GameAction, GameState } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { activatableAbility, canAwaken, flashUseDenial } from "../../shared/rules"
import { effectMagicUseDenial } from "../../shared/rules/magicUse"
import { effectMagicUseDenial as serverMagicDenial } from "../../server/src/logic/magic/effectUse"
import { kourinCheckCard } from "../../shared/rules/kourin"
import { trashSummonableIndices } from "../../server/src/logic/trashSummon"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { useAccelViable } from "../../server/src/logic/keywords/accelUse"
import { collectCastChoices } from "../../server/src/logic/keywords/godatsu"
import { changeFreeCandidates } from "../../server/src/logic/keywords/change"
import { attachBrave } from "../../server/src/logic/brave"

function lock(s: GameState, pid: "p1" | "p2" = "p1"): void {
    giveTimedToPlayer(s, pid, { type: "battleLock", lock: "allFlash" })
}

console.log("=== 1. 手からの操作：禁止が無ければ通る／あれば断る／バトルが終われば通る ===")
for (const scenarios of Object.values(FLASH_ACTIONS)) {
    for (const [name, build] of Object.entries(scenarios ?? {})) {
        for (const locked of [false, true]) {
            const s = game(`${name}-${locked}`)
            const { attacker, action } = build(s)
            const first = attacker ?? putOnField(s, "p1", VAN, 1)
            const second = putOnField(s, "p1", VAN, 1)
            // 禁止の場面では1体目を消費せず、2バトル目に同じ操作をする
            attackToFlash(s, locked ? second : first)
            if (!locked) {
                const err = handleAction(s, "p1", action())
                assert(err === null, `${name}：禁止が無ければ通る（${err}）`)
                continue
            }
            lock(s)
            assert(handleAction(s, "p1", action()) !== null, `${name}：禁止があれば断る`)
            endBattle(s)
            attackToFlash(s, first)
            const err = handleAction(s, "p1", action())
            assert(err === null, `${name}：次のバトルでは通る（${err}）`)
        }
    }
}
// 創界神ディオニュソス（BS51-X09）は未収録なので仮のカードで払う。収録したら実カードに替える
const DIONYSUS = "TEST-DIONYSUS-2313"
CARD_DB.set(DIONYSUS, { ...getCard("BS44-X09"), name: "創界神ディオニュソス", effects: [], cardId: DIONYSUS } as never)
for (const locked of [false, true]) {
    // セット中のバーストを相手のアタックステップのフラッシュで発動する（BS51-027）
    const s = game(`set-burst-${locked}`)
    s.players.p1.burst = "BS51-027"
    s.players.p1.burstSet = true
    putOnField(s, "p1", DIONYSUS, 3)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const foe = putOnField(s, "p2", VAN, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: foe.instanceId }) === null, "p2 のアタック")
    if (s.priorityPlayer === "p2") assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    if (locked) lock(s)
    assert((handleAction(s, "p1", { type: "activateSetBurst" }) === null) === !locked, `セット中のバースト：禁止${locked ? "があれば断る" : "が無ければ通る"}`)
}
CARD_DB.delete(DIONYSUS)
{
    // 「このターンの間」ではなくバトル中の禁止なので、神速などの断りがコスト不足でないことは上の「通る」側で確かめている
    const s = game("foe")
    lock(s, "p2")
    s.players.p1.hand = [DRAW]
    attackToFlash(s, putOnField(s, "p1", VAN, 1))
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "禁止した側は使える")
}

console.log("=== 2. 画面と AI の候補も同じ判定 ===")
for (const locked of [false, true]) {
    const s = game(`view-${locked}`)
    const aw = putOnField(s, "p1", AWAKEN, 1)
    const act = putOnField(s, "p1", ACTIVATED, 1)
    putOnField(s, "p1", VAN, 3)
    withMumei(s)
    attackToFlash(s, putOnField(s, "p1", VAN, 1))
    if (locked) lock(s)
    assert(canAwaken(s, "p1", aw) === !locked, "覚醒ボタン")
    assert((activatableAbility(s, "p1", act) !== null) === !locked, "起動能力ボタン")
    assert((trashSummonableIndices(s, "p1").length > 0) === !locked, "トラッシュ召喚の候補")
    const kinds = enumerateLegalMoves(s, "p1").map((m) => m.action.type)
    assert(kinds.includes("awaken") === !locked && kinds.includes("summonFromTrash") === !locked, `AI の手（${kinds.join(",")}）`)
}

console.log("=== 3. 効果でマジックを使用（BS36-043『アタック時』） ===")
for (const locked of [false, true]) {
    const s = game(`magic-${locked}`)
    const a = putOnField(s, "p1", "BS36-043", 2)
    s.players.p1.hand = ["BS02-108"] // マジックブック（黄）
    assert(getCard("BS36-043").name === "お忍び姫 須勢理" && getCard("BS02-108").colors.includes("yellow"), "カード確認")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    if (locked) lock(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: a.instanceId }) === null, "アタック")
    assert(s.players.p1.hand.includes("BS02-108") === locked, `効果でのマジック使用 locked=${locked}`)
    assert(s.battle !== null, "アタックの続きは進む")
}

console.log("=== 4. 効果で【アクセル】（BS42-026『召喚時』） ===")
for (const locked of [false, true]) {
    const s = game(`accel-${locked}`)
    const flashPurple = "BS37-015"
    const entry = getCard(flashPurple).effects.find((e) => e.kind === "handActivated")
    assert(entry?.kind === "handActivated" && entry.timing === "flash" && getCard(flashPurple).colors.includes("purple"), "紫のフラッシュ【アクセル】")
    s.players.p1.trashCards = [flashPurple]
    s.players.p1.hand = ["BS42-026"]
    if (locked) lock(s)
    assert(useAccelViable(s, "p1", null, { type: "useAccel", from: "trash", as: "resolve", pay: "free", after: "stay" }) === !locked, "候補")
    s.players.p1.hand.push(flashPurple)
    assert(useAccelViable(s, "p1", null, { type: "useAccel", from: "handOrField", as: "resolve", pay: "free", after: "stay" }) === !locked, "手札の【アクセル】の候補")
    s.players.p1.hand.pop()
    const before = s.log.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚")
    assert(s.log.slice(before).some((l) => JSON.stringify(l).includes("【アクセル】")) === !locked, `効果での【アクセル】 locked=${locked}`)
}

console.log("=== 5. 効果で【チェンジ】（CB06-073 の起動と同じ効果） ===")
for (const locked of [false, true]) {
    const s = game(`change-${locked}`)
    s.players.p1.hand = [CHANGE]
    putOnField(s, "p1", "CB04-005", 3)
    attackToFlash(s, putOnField(s, "p1", VAN, 1))
    if (locked) lock(s)
    const action = { type: "useChangeFree" as const, from: "hand" as const, optional: false, swapMode: "normal" as const, pick: {} }
    assert(changeFreeCandidates(s, "p1", null, action).length === (locked ? 0 : 1), "候補")
    resolveAction(s, "p1", null, action)
    assert(s.players.p1.hand.includes(CHANGE) === locked, `効果での【チェンジ】 locked=${locked}`)
}

console.log("=== 6. 効果で《煌臨》（BS41-021『アタック時』） ===")
for (const locked of [false, true]) {
    const s = game(`kourin-${locked}`)
    const a = putOnField(s, "p1", "BS41-021", 3)
    s.players.p1.hand = ["BS41-RV002"]
    assert(getCard("BS41-RV002").family.includes("虚神"), "虚神")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    if (locked) lock(s)
    assert((typeof kourinCheckCard(s, "p1", "BS41-RV002", { from: "hand", timing: "byEffect", soul: "keep", condition: "ignore" } as never) !== "string") === !locked, "候補")
    assert(handleAction(s, "p1", { type: "attack", instanceId: a.instanceId }) === null, "アタック")
    assert(s.players.p1.hand.includes("BS41-RV002") === locked, `効果での《煌臨》 locked=${locked}`)
    assert(s.battle !== null, "アタックの続きは進む")
}

console.log("=== 7. 直接発揮：手元（BS29-062）・もう一度発揮（BS02-106 系）・【強奪】の選択肢 ===")
for (const locked of [false, true]) {
    const s = game(`tegamoto-${locked}`)
    const host = putOnField(s, "p1", "BS29-X06", 1)
    const brave = createInstance("BS29-062", s.turn, 0)
    attachBrave(s, "p1", host, brave)
    refreshLevelAsOverrides(s)
    s.players.p1.tegamoto = ["BS03-120"] // フレイムサイクロン（コスト5・フラッシュ：破壊）
    const target = putOnField(s, "p2", VAN, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    if (locked) lock(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック")
    while (s.pendingChoice) assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", ...(s.pendingChoice.options?.[0] !== undefined ? { option: s.pendingChoice.options[0] } : {}), ...(s.pendingChoice.candidates[0] !== undefined ? { instanceId: s.pendingChoice.candidates[0] } : {}) }) === null, "回答")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId) === locked, `手元の直接発揮 locked=${locked}`)
}
for (const locked of [false, true]) {
    const s = game(`mirror-${locked}`)
    attackToFlash(s, putOnField(s, "p1", VAN, 1))
    if (locked) lock(s)
    s.lastMagicCast = { pid: "p2", cardId: DRAW, timing: "flash" }
    const target = putOnField(s, "p1", VAN, 1)
    const before = s.log.length
    resolveAction(s, "p1", null, { type: "magicMirrorRepeat" })
    assert(s.log.slice(before).some((l) => JSON.stringify(l).includes("もう一度発揮する")) === !locked && target !== null, `もう一度発揮 locked=${locked}`)
    const labels = collectCastChoices(s, "p1", DRAW, true).map((c) => c.label)
    assert(labels.includes("フラッシュ効果を発揮する") === !locked && labels.includes("メイン効果を発揮する"), `【強奪】の選択肢（${labels.join()}）`)
    assert(collectCastChoices(s, "p1", ACCEL, true).length === (locked ? 0 : 1), "【強奪】の【アクセル】")
    assert((effectMagicUseDenial(s, "p1", getCard(DRAW), "flash") === flashUseDenial(s, "p1")) && (effectMagicUseDenial(s, "p1", getCard(DRAW), "main") === null), "メインの効果は止めない")
    assert((serverMagicDenial(s, "p1", getCard(DRAW), "flash") !== null) === locked, "効果での使用の判定")
}

console.log("=== BS02-047 フレイ：ブロック後は【覚醒】【神速】もマジックも使えない（Q1774）／BS05-X18 ベヒードス：マジックだけ使えない ===")
for (const [blocker, cores, allStopped] of [["BS02-047", 2, true], ["BS05-X18", 6, false], [VAN, 1, null]] as const) {
    const s = game(`blocker-${blocker}`)
    const attacker = putOnField(s, "p1", AWAKEN, 1)
    const source = putOnField(s, "p1", VAN, 3)
    const wall = putOnField(s, "p2", blocker, cores)
    s.players.p1.hand = [DRAW, SOKU]
    attackToFlash(s, attacker)
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 パス（ブロック前のフラッシュ終了）")
    assert(handleAction(s, "p2", { type: "block", instanceId: wall.instanceId }) === null, "ブロック")
    if (s.priorityPlayer === "p2") assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス（ブロック後のフラッシュ）")
    const n = getCard(blocker).name
    // 断られる操作を先に試す（通る操作は優先権が移る）
    const magic = handleAction(structuredClone(s), "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    const soku = handleAction(structuredClone(s), "p1", { type: "summon", handIndex: 1, mode: { kind: "soku" } })
    const awaken = handleAction(structuredClone(s), "p1", { type: "awaken", instanceId: attacker.instanceId, fromInstanceId: source.instanceId, count: 1 })
    assert((magic !== null) === (allStopped !== null), `${n}：マジック（${magic}）`)
    assert((soku !== null) === (allStopped === true), `${n}：【神速】（${soku}）`)
    assert((awaken !== null) === (allStopped === true), `${n}：【覚醒】（${awaken}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2313）")
