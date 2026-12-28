// smoke パート2181（BS49 u05：BS49-023 破壊魔龍バイラヴァー・BS49-026 天騎士ナミテントウ・BS49-CP01 月紫龍ストライク・ジークヴルム）
// 処理順: docs/design/WAVE1_GW_BS49_PLAN.md、裁定: docs/design/BS49_QA.md（Q7784〜Q7787・Q7885）
import {
    assert,
    autoPickTarget,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"

const BAIRAVA = "BS49-023" // 破壊魔龍バイラヴァー（紫・コスト7・Lv1:1/Lv2:3/Lv3:5）
const STRIKE = "BS49-CP01" // 月紫龍ストライク・ジークヴルム（紫・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PURPLE = "BS01-031" // デス・ハーデス（紫1色・コスト3・バニラ）
const GW_RED = "BS44-X07" // 創界神アポローン（創界神ネクサス・赤）
const GW_PURPLE = "BS44-X08" // 創界神オシリス（創界神ネクサス・紫）
const SET_BURST = "BS47-031" // 相手による自分のスピリット消滅/破壊後バースト
const IMMUNE_FD = "BS49-018" // 障壁の舞踏龍ナーティヤドラゴン（Lv2: 裏向き手元は相手の効果を受けない）

const D_MULTI = "T2181-MULTI" // 紫/赤2色スピリット（テスト専用）
const D_BAN_BURST = "T2181-BAN-BURST" // 相手のバースト発動禁止（テスト専用）
const D_BAN_TEGA = "T2181-BAN-TEGA" // 相手の手元カード使用禁止（テスト専用）

const DUMMIES: Record<string, CardData> = {
    [D_MULTI]: {
        cardId: D_MULTI,
        name: "テスト紫赤2色スピリット",
        type: "spirit",
        colors: ["purple", "red"],
        cost: 3,
        reduction: ["purple"],
        family: ["死竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    [D_BAN_BURST]: {
        cardId: D_BAN_BURST,
        name: "テストバースト封じネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "相手のバーストは発動できない。",
        effects: [
            {
                id: `${D_BAN_BURST}-e1`,
                kind: "globalConstraint",
                levels: null,
                constraint: {
                    type: "battleLockWhileBattling",
                    lock: "burst",
                    role: "attacker",
                },
            },
        ],
    },
    [D_BAN_TEGA]: {
        cardId: D_BAN_TEGA,
        name: "テスト手元使用封じネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "相手は手元のカードを使用できない。",
        effects: [
            {
                id: `${D_BAN_TEGA}-e1`,
                kind: "globalConstraint",
                levels: null,
                constraint: {
                    type: "battleLockWhileBattling",
                    lock: "handAndTegamoto",
                    role: "attacker",
                },
            },
        ],
    },
}

for (const [id, card] of Object.entries(DUMMIES)) {
    CARD_DB.set(id, card)
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BAIRAVA).name === "破壊魔龍バイラヴァー" && getCard(BAIRAVA).type === "spirit", "BS49-023は破壊魔龍バイラヴァー")
    assert(getCard(STRIKE).name === "月紫龍ストライク・ジークヴルム" && getCard(STRIKE).type === "spirit", "BS49-CP01は月紫龍ストライク・ジークヴルム")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1")
    assert(getCard(PURPLE).name === "デス・ハーデス" && getCard(PURPLE).colors.length === 1 && getCard(PURPLE).colors[0] === "purple", "PURPLEは紫1色")
    assert(getCard(GW_RED).name === "創界神アポローン" && getCard(GW_RED).nexusKind === "grandwalker", "GW_REDは創界神ネクサス")
    assert(getCard(GW_PURPLE).name === "創界神オシリス" && getCard(GW_PURPLE).nexusKind === "grandwalker" && getCard(GW_PURPLE).colors.includes("purple"), "GW_PURPLEは紫の創界神ネクサス")
    assert(getCard(IMMUNE_FD).name === "障壁の舞踏龍ナーティヤドラゴン", "IMMUNE_FDはBS49-018")
    assert(getCard(SET_BURST).type === "spirit", "SET_BURSTはBS47-031")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterBattle(s: GameState, attackerPid: PlayerId, attackerId: string) {
    s.phase = "attack"
    s.turnPlayer = attackerPid
    s.battle = {
        attackerInstanceId: attackerId,
        blockerInstanceId: null,
        directed: false,
    }
}

function resolveAll(s: GameState, opts?: { modeSubstring?: string; yesBurst?: boolean }): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            let pick = pc.options?.[0]
            if (opts?.modeSubstring) {
                const matched = pc.options?.find((o) => o.includes(opts.modeSubstring!))
                if (matched !== undefined) pick = matched
            }
            if (opts?.yesBurst !== false && pc.options?.includes("発動する")) {
                pick = "発動する"
            }
            if (pc.options?.includes("召喚する")) {
                pick = "召喚する"
            }
            const err = handleAction(s, pc.pid, { type: "resolveChoice", ...(pick !== undefined ? { option: pick } : {}) } as never)
            if (err) {
                console.log("  [debug option err]", err, pc.prompt, pc.options)
                break
            }
        } else if (pc.kind === "target") {
            const pick = autoPickTarget(pc)
            const err = handleAction(s, pc.pid, (pick ? { type: "resolveChoice", instanceId: pick } : { type: "resolveChoice" }) as never)
            if (err) {
                console.log("  [debug target err]", err, pc.prompt)
                break
            }
        } else if (pc.orderPick) {
            const err = handleAction(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys } as never)
            if (err) {
                console.log("  [debug order err]", err, pc.prompt)
                break
            }
        } else if (pc.kind === "card") {
            const err = handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 } as never)
            if (err) {
                console.log("  [debug card err]", err, pc.prompt)
                break
            }
        } else {
            console.log("  [debug unhandled pendingChoice]", (pc as { kind?: string }).kind)
            break
        }
    }
}

console.log("=== 1. BS49-023 動く: 裏向き手元からバースト発動（モード1：フィールドコア3個をリザーブ・創界神は除外）＋無償召喚 ===")
{
    const s = game("bairava-mode1", true)
    s.players.p1.tegamotoFaceDown = [BAIRAVA]
    const victim = putSpirit(s, "p1", VANILLA, 1)
    const oppSp1 = putSpirit(s, "p2", VANILLA, 4)
    const oppGw = putGrandwalker(s, "p2", GW_RED, 5)
    s.players.p2.reserve = 0

    // 発動宣言前のプライバシー確認（相手にカード名・IDが漏れないこと）
    const oppViewBefore = viewFor(s, { kind: "player", pid: "p2" })
    const oppP1Json = JSON.stringify(oppViewBefore.players.p1)
    assert(oppViewBefore.players.p1.tegamotoFaceDownCount === 1 && !oppP1Json.includes(BAIRAVA), "宣言前に相手ViewにカードIDは出ない")

    // 相手効果で自分のスピリットを破壊
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })

    assert(s.pendingChoice !== null, "裏向き手元のバースト宣言待ちになる")
    assert(!JSON.stringify(s.log).includes("破壊魔龍バイラヴァー"), "宣言前のログにカード名は漏れない")

    resolveAll(s, { modeSubstring: "リザーブ" })

    assert(!s.players.p1.tegamotoFaceDown.includes(BAIRAVA), "発動後、裏向き手元から離れている")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BAIRAVA), "バースト効果発揮後にコストを支払わず召喚された")
    assert(oppSp1.cores === 1 && s.players.p2.reserve === 3, `相手フィールドのコア3個が相手リザーブに移動した（実際: sp=${oppSp1.cores}, rsv=${s.players.p2.reserve}）`)
    assert(oppGw.cores === 5, "創界神ネクサスのコアはモード1では動かない")
}

console.log("=== 2. BS49-023 動く: モード2（相手の創界神ネクサスのコア3個をボイドへ） ===")
{
    const s = game("bairava-mode2", true)
    s.players.p1.tegamotoFaceDown = [BAIRAVA]
    const victim = putSpirit(s, "p1", VANILLA, 1)
    const oppGw = putGrandwalker(s, "p2", GW_RED, 5)

    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.pendingChoice !== null, "バースト宣言待ち")

    resolveAll(s, { modeSubstring: "ボイド" })

    assert(oppGw.cores === 2, `相手の創界神ネクサスのコア3個がボイドへ置かれた（実際: ${oppGw.cores}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BAIRAVA), "モード2でも無償召喚される")
}

console.log("=== 3. BS49-023 動かない: 自分の効果による破壊では発動しない ===")
{
    const s = game("bairava-own-destroy", true)
    s.players.p1.tegamotoFaceDown = [BAIRAVA]
    const victim = putSpirit(s, "p1", VANILLA, 1)

    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })

    assert(s.pendingChoice === null, "自分の効果による破壊では裏向き手元バーストは聞かれない")
    assert(s.players.p1.tegamotoFaceDown.includes(BAIRAVA), "カードは裏向き手元に残る")
}

console.log("=== 4. BS49-023 Q7784/Q7785: 相手のバースト発動禁止で止まり、裏向き手元耐性があれば発動できる ===")
{
    // Q7784: 止められる
    const s1 = game("bairava-q7784", true)
    s1.players.p1.tegamotoFaceDown = [BAIRAVA]
    const victim1 = putSpirit(s1, "p1", VANILLA, 1)
    s1.timedEffects.push({
        id: "t-ban-burst-1",
        ownerPid: "p2",
        target: { kind: "player", pid: "p1" },
        duration: "turn",
        content: [{ type: "battleLock", lock: "burst" }],
        sourceName: "テストバースト封じ",
    } as never)

    destroySpirit(s1, "p1", victim1.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })

    assert(s1.pendingChoice === null, "Q7784: 相手のバースト発動禁止中は発動できない")
    assert(s1.players.p1.tegamotoFaceDown.includes(BAIRAVA), "Q7784: 裏向き手元に残る")

    // Q7785: 自分の裏向き手元耐性（BS49-018 Lv2）があれば発動できる
    const s2 = game("bairava-q7785", true)
    s2.players.p1.tegamotoFaceDown = [BAIRAVA]
    putSpirit(s2, "p1", IMMUNE_FD, 2) // Lv2
    const victim2 = putSpirit(s2, "p1", VANILLA, 1)
    s2.timedEffects.push({
        id: "t-ban-burst-2",
        ownerPid: "p2",
        target: { kind: "player", pid: "p1" },
        duration: "turn",
        content: [{ type: "battleLock", lock: "burst" }],
        sourceName: "テストバースト封じ",
    } as never)

    destroySpirit(s2, "p1", victim2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })

    assert(s2.pendingChoice !== null, "Q7785: 裏向き手元耐性があれば発動できる")
}

console.log("=== 5. BS49-023 Q7787: 手元カードの使用禁止中でもバーストは発動できる ===")
{
    const s = game("bairava-q7787", true)
    s.players.p1.tegamotoFaceDown = [BAIRAVA]
    const victim = putSpirit(s, "p1", VANILLA, 1)
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    putNexus(s, "p2", D_BAN_TEGA, 0)
    enterBattle(s, "p2", oppAtk.instanceId)

    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })

    assert(s.pendingChoice !== null, "Q7787: 手元の使用禁止でもバースト発動はできる（使用ではない）")
}

console.log("=== 6. BS49-023 Q7786: セットバーストと同時成立で宣言順を選ぶ ===")
{
    const s = game("bairava-q7786", true)
    s.players.p1.tegamotoFaceDown = [BAIRAVA]
    placeBurst(s, "p1", SET_BURST)
    const victim = putSpirit(s, "p1", VANILLA, 1)

    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })

    assert(s.pendingChoice !== null, "セットと裏向き手元の両方が成立したとき選択が出る")
    const choiceText = JSON.stringify(s.pendingChoice)
    assert(choiceText.includes("裏向きの手元のバースト"), "選択肢に裏向きの手元のバーストが含まれる")
}

console.log("=== 7. BS49-023 動かない: 同名ターン1回（2枚目を発動できない） ===")
{
    const s = game("bairava-once-name", true)
    s.players.p1.tegamotoFaceDown = [BAIRAVA, BAIRAVA]
    const v1 = putSpirit(s, "p1", VANILLA, 1)
    const v2 = putSpirit(s, "p1", VANILLA, 1)

    destroySpirit(s, "p1", v1.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.pendingChoice !== null, "1枚目は宣言できる")
    resolveAll(s, { modeSubstring: "リザーブ" })

    // 2体目が破壊されても、2枚目のバイラヴァーは同じターンに発動できない
    destroySpirit(s, "p1", v2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.pendingChoice === null, "同名ターン1回のため2枚目は発動できない")
    assert(s.players.p1.tegamotoFaceDown.includes(BAIRAVA), "2枚目は裏向き手元に残る")
}

console.log("=== 8. BS49-023 Lv2/Lv3 アタック/ブロック時：個体ごとのターン1回（アタックとブロックで共有） ===")
{
    const s = game("bairava-ab", false)
    const b1 = putSpirit(s, "p1", BAIRAVA, 3) // Lv2
    const b2 = putSpirit(s, "p1", BAIRAVA, 3) // 2体目 Lv2
    const bLv1 = putSpirit(s, "p1", BAIRAVA, 1) // Lv1
    putSpirit(s, "p2", VANILLA, 1, true) // 疲労1
    putSpirit(s, "p2", VANILLA, 1, true) // 疲労2
    putSpirit(s, "p2", VANILLA, 1, false) // 回復（破壊対象外）

    // Lv1アタックでは発動しない
    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: bLv1.instanceId })
    assert(s.players.p2.field.spirits.length === 3, "Lv1アタックでは破壊されない")

    // b1アタック → 疲労1体破壊
    s.battle = null
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: b1.instanceId })
    assert(s.players.p2.field.spirits.length === 2, `Lv2アタックで疲労状態の相手1体を破壊（実際: ${s.players.p2.field.spirits.length}）`)

    // 同じターンにb1がブロック → ターン1回を共有しているため破壊しない
    s.battle = { attackerInstanceId: s.players.p2.field.spirits[0]!.instanceId, blockerInstanceId: null, directed: false }
    b1.isRested = false
    s.turnPlayer = "p2"
    s.isFlashTiming = false
    const blockErr = handleAction(s, "p1", { type: "block", instanceId: b1.instanceId })
    assert(blockErr === null, `ブロックは成立している（err=${blockErr}）`)
    assert(s.players.p2.field.spirits.length === 2, "同じ個体のブロックでは2回目の破壊は起きない")

    // 2体目b2がアタック → 別個体なので疲労2体目を破壊できる
    s.battle = null
    s.turnPlayer = "p1"
    b2.isRested = false
    handleAction(s, "p1", { type: "attack", instanceId: b2.instanceId })
    assert(s.players.p2.field.spirits.length === 1, `別個体b2は同じターンでも破壊できる（実際: ${s.players.p2.field.spirits.length}）`)
    assert(!s.players.p2.field.spirits[0]!.isRested, "残っているのは回復状態の相手スピリットのみ")
}
{
    const s = game("bairava-block", false)
    const b = putSpirit(s, "p1", BAIRAVA, 3) // Lv2
    const attacker = putSpirit(s, "p2", VANILLA, 1, true)
    putSpirit(s, "p2", VANILLA, 1, true)
    enterBattle(s, "p2", attacker.instanceId)
    s.isFlashTiming = false
    const err = handleAction(s, "p1", { type: "block", instanceId: b.instanceId })
    assert(err === null, `ブロックは成立している（err=${err}）`)
    assert(s.players.p2.field.spirits.length === 1, `そのターン最初のブロックで、疲労状態の相手1体を破壊する（実際: ${s.players.p2.field.spirits.length}）`)
}

console.log("=== 9. BS49-CP01-1 動く: 紫1色スピリット破壊時に2コスト支払って裏向き手元から召喚＋手札1枚を裏向きで手元に置く ===")
{
    const s = game("strike-ok", true)
    s.players.p1.tegamotoFaceDown = [STRIKE]
    s.players.p1.hand = [VANILLA]
    s.players.p1.reserve = 5
    const purpleSp = putSpirit(s, "p1", PURPLE, 1)

    destroySpirit(s, "p1", purpleSp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })

    assert(s.pendingChoice !== null, "裏向き手元のBS49-CP01の召喚宣言待ちになる")
    resolveAll(s)

    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === STRIKE), "BS49-CP01が召喚された")
    assert(s.players.p1.tegamotoFaceDown.includes(VANILLA), "手札1枚が裏向きで手元に置かれた")
}

console.log("=== 10. BS49-CP01-1 動かない: 紫赤2色／非紫／手札・表向き手元／消滅 ===")
{
    // 紫赤2色スピリット破壊では発動しない
    const s1 = game("strike-multi", true)
    s1.players.p1.tegamotoFaceDown = [STRIKE]
    s1.players.p1.hand = [VANILLA]
    const multi = putSpirit(s1, "p1", D_MULTI, 1)
    destroySpirit(s1, "p1", multi.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s1.pendingChoice === null, "紫赤2色の破壊では反応しない")

    // 赤スピリット破壊では発動しない
    const s2 = game("strike-red", true)
    s2.players.p1.tegamotoFaceDown = [STRIKE]
    s2.players.p1.hand = [VANILLA]
    const red = putSpirit(s2, "p1", VANILLA, 1)
    destroySpirit(s2, "p1", red.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.pendingChoice === null, "非紫の破壊では反応しない")

    // 手札にある場合は発動しない
    const s3 = game("strike-hand", true)
    s3.players.p1.hand = [STRIKE, VANILLA]
    const p3 = putSpirit(s3, "p1", PURPLE, 1)
    destroySpirit(s3, "p1", p3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s3.pendingChoice === null, "手札にある場合は反応しない")

    // 表向き手元にある場合は発動しない
    const s4 = game("strike-faceup", true)
    s4.players.p1.tegamoto = [STRIKE]
    s4.players.p1.hand = [VANILLA]
    const p4 = putSpirit(s4, "p1", PURPLE, 1)
    destroySpirit(s4, "p1", p4.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s4.pendingChoice === null, "表向き手元にある場合は反応しない")

    // 消滅では発動しない
    const s5 = game("strike-vanish", true)
    s5.players.p1.tegamotoFaceDown = [STRIKE]
    s5.players.p1.hand = [VANILLA]
    const p5 = putSpirit(s5, "p1", PURPLE, 1)
    destroySpirit(s5, "p1", p5.instanceId, "deplete", { sourcePid: "p2" })
    assert(s5.pendingChoice === null, "消滅では反応しない")
}

console.log("=== 11. BS49-CP01-2 動く: Lv2アタック時 裏向き手元1枚除外で回復（相手への秘匿＆除外後のみ公開）・ターン1回・紫創界神でアンブロッカブル ===")
{
    const s = game("strike-e2-ok", true)
    const cp = putSpirit(s, "p1", STRIKE, 3) // Lv2 (3コア)
    putGrandwalker(s, "p1", GW_PURPLE, 0)
    const oppBlocker = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.tegamotoFaceDown = [VANILLA, PURPLE]

    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: cp.instanceId })

    // 選択待ち（任意確認→裏向き手元選択）の間、相手のViewとログに裏向き手元の中身が出ないこと
    assert(s.pendingChoice !== null, "CP01-e2: アタック時に確認が出る")
    const oppViewBefore = viewFor(s, { kind: "player", pid: "p2" })
    const oppBeforeStr = JSON.stringify(oppViewBefore)
    assert(!oppBeforeStr.includes("ロクケラトプス") && !oppBeforeStr.includes("デス・ハーデス"), "除外前に相手Viewへ裏向き手元の中身は漏れない")
    assert(!JSON.stringify(s.log).includes("ロクケラトプス") && !JSON.stringify(s.log).includes("デス・ハーデス"), "除外前にログへ裏向き手元の中身は漏れない")

    // 任意確認で「使う」→ 1枚目（ロクケラトプス）を選んで除外
    resolveAll(s, { modeSubstring: "ロクケラトプス" })

    assert(s.pendingChoice === null, "CP01-e2: 選択完了")
    assert(s.players.p1.excludedCards.includes(VANILLA), "選んだ裏向き手元1枚がゲームから除外された")
    assert(s.players.p1.tegamotoFaceDown.length === 1 && s.players.p1.tegamotoFaceDown[0] === PURPLE, "残りの裏向き手元1枚は残る")
    assert(!cp.isRested, "裏向き手元を除外したことでこのスピリットが回復した")

    // 除外後の相手View・ログには、除外して表になったロクケラトプスだけが出て、残ったデス・ハーデスは漏れない
    const oppViewAfter = viewFor(s, { kind: "player", pid: "p2" })
    assert(oppViewAfter.players.p1.excludedCards.includes(VANILLA), "除外後は表になったカードが相手Viewの除外領域に出る")
    assert(!JSON.stringify(oppViewAfter.players.p1).includes(PURPLE), "残った裏向き手元は相手Viewに出ない")
    const logStr = JSON.stringify(s.log)
    assert(logStr.includes("ロクケラトプス") && !logStr.includes("デス・ハーデス"), "ログに出るのは除外後に表になったカード名だけ")

    // 自分の紫の創界神ネクサスがある間、ブロックできない
    s.isFlashTiming = false
    const blockErr = handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    assert(blockErr !== null && !blockErr.includes("フラッシュ"), `紫の創界神がある間はブロックできない（err=${blockErr}）`)

    // 同じターン2回目のアタックではターン1回のため除外・回復できないが、紫の創界神があるのでブロックはできないまま
    s.battle = null
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: cp.instanceId })
    assert(s.pendingChoice === null, "ターン1回消費済みのため2回目のアタックでは除外確認が出ない")
    assert(cp.isRested, "2回目のアタックでは回復しない")
    s.isFlashTiming = false
    const blockErr2 = handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    assert(blockErr2 !== null && !blockErr2.includes("フラッシュ"), `2回目のアタックでも紫の創界神がある間はブロックできない（err=${blockErr2}）`)
}

console.log("=== 12. BS49-CP01-2 動かない: 表向き手元のみ／裏向き0枚／Lv1／赤の創界神のみ ===")
{
    // 表向き手元しか無いときは除外できず回復しない
    const s1 = game("strike-e2-faceup-only", true)
    const cp1 = putSpirit(s1, "p1", STRIKE, 3) // Lv2
    s1.players.p1.tegamoto = [VANILLA] // 表向きのみ
    s1.phase = "attack"
    s1.turnPlayer = "p1"
    handleAction(s1, "p1", { type: "attack", instanceId: cp1.instanceId })
    assert(s1.pendingChoice === null, "表向き手元のみでは裏向き手元除外の確認が出ない")
    assert(cp1.isRested && s1.players.p1.tegamoto.includes(VANILLA) && s1.players.p1.excludedCards.length === 0, "表向き手元は除外されず回復しない")

    // Lv1では除外もアンブロッカブルも発揮しない
    const s2 = game("strike-e2-lv1", true)
    const cp2 = putSpirit(s2, "p1", STRIKE, 1) // Lv1
    putGrandwalker(s2, "p1", GW_PURPLE, 0)
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.tegamotoFaceDown = [VANILLA]
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    handleAction(s2, "p1", { type: "attack", instanceId: cp2.instanceId })
    assert(s2.pendingChoice === null, "Lv1では除外確認が出ない")
    assert(cp2.isRested, "Lv1では回復しない")
    s2.isFlashTiming = false
    const errLv1 = handleAction(s2, "p2", { type: "block", instanceId: opp2.instanceId })
    assert(errLv1 === null, `Lv1ではブロックできる（err=${errLv1}）`)

    // 赤の創界神のみではブロックできる
    const s3 = game("strike-e2-red-gw", false)
    const cp3 = putSpirit(s3, "p1", STRIKE, 3) // Lv2
    putGrandwalker(s3, "p1", GW_RED, 0) // 赤の創界神
    const opp3 = putSpirit(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    s3.turnPlayer = "p1"
    handleAction(s3, "p1", { type: "attack", instanceId: cp3.instanceId })
    s3.isFlashTiming = false
    const errRed = handleAction(s3, "p2", { type: "block", instanceId: opp3.instanceId })
    assert(errRed === null, `赤の創界神のみではブロックできる（err=${errRed}）`)
}

console.log("=== 13. BS49-026: 殻人へコア+1 → 4枚オープンし、《神託》に「殻人」がある創界神だけを手札に加える ===")
{
    const NAMI = "BS49-026"
    const GW_KAKUJIN = "BSC32-016" // 宝緑院 兼続（《神託》に「殻人」）
    assert(getCard(NAMI).name === "天騎士ナミテントウ", "BS49-026は天騎士ナミテントウ")
    assert(JSON.stringify(getCard(GW_KAKUJIN).oracle).includes("殻人") && !JSON.stringify(getCard(GW_RED).oracle).includes("殻人"), "前提：神託条件の「殻人」の有無")
    const summonNami = (top: string[]): GameState => {
        const s = game("nami", true)
        s.phase = "main"
        s.turnPlayer = "p1"
        s.players.p1.hand = [NAMI]
        s.players.p1.deck = [...top, ...s.players.p1.deck]
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0 } as never)
        assert(err === null, `召喚できる（err=${err}）`)
        return s
    }
    const s = summonNami([GW_RED, VANILLA, GW_KAKUJIN, PURPLE])
    const deckBefore = s.players.p1.deck.length
    resolveAll(s)
    const nami = s.players.p1.field.spirits.find((sp) => sp.cardId === NAMI)!
    assert(nami.cores === 2, `殻人（自身も含む）にコア1個が置かれた（実際: ${nami.cores}）`)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === GW_KAKUJIN, `神託条件に「殻人」がある創界神だけが手札に加わる（実際: ${s.players.p1.hand.join()}）`)
    assert(s.players.p1.deck.length === deckBefore - 1 && s.players.p1.deck.slice(-3).sort().join() === [GW_RED, VANILLA, PURPLE].sort().join(), "残り3枚はデッキの下に戻る")

    const s2 = summonNami([GW_RED, VANILLA, VANILLA, PURPLE])
    resolveAll(s2)
    assert(s2.players.p1.hand.length === 0, "神託条件に「殻人」が無い創界神は手札に加わらない")

    const s3 = summonNami([GW_KAKUJIN, VANILLA, VANILLA, PURPLE])
    let guard = 0
    while (s3.pendingChoice && guard++ < 10) {
        const pc = s3.pendingChoice
        handleAction(s3, pc.pid, (pc.kind === "target" ? { type: "resolveChoice", instanceId: autoPickTarget(pc) } : { type: "resolveChoice", ...(pc.optional ? {} : { option: pc.options?.at(-1) }) }) as never)
    }
    assert(s3.pendingChoice === null && s3.players.p1.deck[0] === GW_KAKUJIN && s3.players.p1.hand.length === 0, "オープンを断るとデッキは動かない")
    assert(s3.players.p1.field.spirits.find((sp) => sp.cardId === NAMI)!.cores === 2, "オープンを断ってもコアは置かれる")
}

console.log("すべてのチェックに合格しました 🎉（part2181）")
