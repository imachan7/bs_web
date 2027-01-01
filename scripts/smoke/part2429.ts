// smoke パート2429（BS53 両面6枚12面：BS53-TCP01・TCP02・TCP03・TX01・TX02・TX04。Q8442〜Q8444・Q8450・Q8452・Q8455・Q8456・Q8458・Q8461・Q8463・Q23118〜Q23122・Q24625・Q23133〜Q23135）
import {
    act,
    assert,
    checkNoBackFaceOffField,
    createGame,
    handleAction,
    putOnField,
    resolveAction,
    type GameState,
    type PlayerId,
} from "./helpers"
import { addCount, countOf } from "../../server/src/logic/count"
import { attachBrave, flushBraveKeeps } from "../../server/src/logic/brave"
import { countSymbols, instanceSymbolCount } from "../../shared/rules/symbols"
import { trashCardNameMatches } from "../../shared/rules/targetFilter"
import { instColors } from "../../shared/rules/level"
import { grantedZoneNames } from "../../shared/rules/cardPick"

const TCP01 = "BS53-TCP01" // アポローン・パスト（赤・スピリット）
const TCP01_B = "BS53-TCP01_B" // アポローン・フューチャー（赤・創界神ネクサス）
const TCP02 = "BS53-TCP02" // アテナ・パスト（白・スピリット）
const TCP02_B = "BS53-TCP02_B" // アテナ・フューチャー（白・創界神ネクサス）
const TCP03 = "BS53-TCP03" // ポセイドン・パスト（青・スピリット）
const TCP03_B = "BS53-TCP03_B" // ポセイドン・フューチャー（青・創界神ネクサス）
const TX01 = "BS53-TX01" // 竜騎士ソーディアス・ドラグーン（紫・スピリット）
const TX01_B = "BS53-TX01_B" // 龍騎皇ドラゴニック・アーサー（赤・スピリット）
const TX02 = "BS53-TX02" // 紫の世界（紫・ネクサス）
const TX02_B = "BS53-TX02_B" // 紫の悪魔神（紫・スピリット）
const TX04 = "BS53-TX04" // 黄の世界（黄・ネクサス）
const TX04_B = "BS53-TX04_B" // 黄の夢想神（黄・スピリット）

const RED_SP_LOW = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000/5000）
const RED_KIGEN = "BS52-001" // リューマン・ダッシュ（赤1色・起幻）
const WHITE_KIGEN = "BS52-032" // 小氷姫クラーラ（白1色・起幻）
const YELLOW_KIGEN = "BS52-039" // ピュア・ペンタン（黄1色・起幻・BP3000/4000/5000）
const PURPLE_KIGEN = "BS52-014" // 吸血男爵レザールード（紫1色・起幻）
const PURPLE_SP = "BS01-030" // スカルピオーネ（紫・非起幻）
const BLUE_SP = "BS04-060" // 戦士グスタフ（青・コスト1）
const HIGH_BP = "BS09-X35" // 超神星龍ジークヴルム・ノヴァ（赤・コスト8・BP10000/12000/15000）
const ULT_MID = "BS24-058" // アルティメット・ドラグサウルス（BP10000）
const SIX_COLOR_NEXUS = "SD57-006" // オワリノ世界（6色ネクサス）
const MULTI_COLOR_SP = "SD57-TX01" // 天魔王ゴッド・ゼクス -地ノ型-（6色スピリット）
const RED_NEXUS = "BS01-098" // 燃え盛る戦場（赤ネクサス）
const KIGEN_LIFE_GAIN = "BS53-RV005" // オリンピアの天使ファレグ（起幻・Lv2-3【聖命】）
const NON_KIGEN_LIFE_MAGIC = "BS03-133" // ハイエリクサー（非起幻・ライフ+2）
const MAGIC_BOUNCE = "BS01-146" // ドリームリボン（相手スピリット1体手札戻し）
const MAGIC_REFRESH = "BS02-102" // 自分のスピリット1体を回復させる
const MAGIC_RED = "BS01-122" // フレイムテンペスト（赤マジック）
const BRAVE_C3 = "BS10-062" // 砲凰竜フェニック・キャノン（赤・コスト4・合体条件コスト3以上）

function makeState(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "P1", p2: "P2" }, { p1: { [RED_SP_LOW]: 20 }, p2: { [RED_SP_LOW]: 20 } })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array(20).fill(RED_SP_LOW)
    s.players.p2.deck = Array(20).fill(RED_SP_LOW)
    return s
}

function drainPending(s: GameState, preferOption = 0, limit = 16): void {
    for (let i = 0; i < limit && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            const idx = Math.min(preferOption, pc.options.length - 1)
            act(s, pc.pid, { type: "resolveChoice", option: pc.options[idx]! })
        } else if (pc.kind === "target" && pc.candidates && pc.candidates.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        } else {
            act(s, pc.pid, { type: "resolveChoice" })
        }
    }
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 4 && s.isFlashTiming; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

function ensureFlashPriority(s: GameState, pid: PlayerId): void {
    if (s.isFlashTiming && s.priorityPlayer !== pid) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

function passBattleToEnd(s: GameState): void {
    for (let i = 0; i < 20 && s.battle; i++) {
        if (s.pendingChoice) {
            drainPending(s, 0, 1)
            continue
        }
        if (s.isFlashTiming) {
            act(s, s.priorityPlayer, { type: "pass" })
        } else {
            const def: PlayerId = s.turnPlayer === "p1" ? "p2" : "p1"
            act(s, def, { type: "takeLife" })
        }
    }
}

// ---------------------------------------------------------------------------
// 1. BS53-TCP01 アポローン・パスト / BS53-TCP01_B アポローン・フューチャー
// ---------------------------------------------------------------------------
function testTcp01(): void {
    // 1-1. カード名扱い（ゾーン・トラッシュ）＋アタック時（1ドロー＆BP5000以下破壊、BP10000は残る）
    {
        const s = makeState("tcp01-name-atk")
        const apollo = putOnField(s, "p1", TCP01, 1)
        assert(grantedZoneNames(s, "p1", TCP01).includes("創界神アポローン"), "TCP01 ゾーンで「創界神アポローン」扱い")
        assert(trashCardNameMatches(TCP01, "創界神アポローン", s), "TCP01 トラッシュで「創界神アポローン」扱い")

        const lowOpp = putOnField(s, "p2", RED_SP_LOW, 1) // BP1000
        const highOpp = putOnField(s, "p2", HIGH_BP, 1) // BP10000
        const handBefore = s.players.p1.hand.length
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === lowOpp.instanceId), "事前確認: lowOpp 在場")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === highOpp.instanceId), "事前確認: highOpp 在場")

        act(s, "p1", { type: "attack", instanceId: apollo.instanceId })
        drainPending(s)
        assert(s.players.p1.hand.length === handBefore + 1, "TCP01 アタック時 1ドロー")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === lowOpp.instanceId), "TCP01 アタック時 BP5000以下破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === highOpp.instanceId), "TCP01 アタック時 BP10000は残る")
        checkNoBackFaceOffField(s)
    }

    // 1-2. 転醒（相手ライフ減少）＋Q8450（コアすべてリザーブ・ブレイヴ分離）＋Q8452（裏返り神託と転醒時破壊の解決順選択）
    {
        const s = makeState("tcp01-flip-q8450-q8452", true)
        const apollo = putOnField(s, "p1", TCP01, 3)
        const brave = putOnField(s, "p1", BRAVE_C3, 0)
        attachBrave(s, "p1", apollo, brave)
        const bigOpp = putOnField(s, "p2", HIGH_BP, 3) // Lv2 BP10000（転醒時破壊対象）
        const smallOpp = putOnField(s, "p2", RED_SP_LOW, 1) // BP1000（対象外）
        // デッキ上3枚：赤スピリット2枚＋赤マジック1枚 → 神託でコア+2
        s.players.p1.deck = [RED_SP_LOW, MAGIC_RED, RED_KIGEN, RED_SP_LOW, RED_SP_LOW]
        const reserveBefore = s.players.p1.reserve

        const atk = putOnField(s, "p1", RED_KIGEN, 1)
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        passFlash(s)
        act(s, "p2", { type: "takeLife" })

        assert(s.pendingChoice !== null, "TCP01 相手ライフ減少で転醒選択")
        const flipOpt = s.pendingChoice!.options?.find((o) => o.includes("転醒") || o.includes("裏返")) ?? s.pendingChoice!.options![0]!
        act(s, "p1", { type: "resolveChoice", option: flipOpt })

        // Q8450: 合体していたブレイヴは分離される（残さない側を選んで先へ進める）
        while (s.pendingChoice && !s.pendingChoice.options?.some((o) => o.includes("神託"))) {
            const pc = s.pendingChoice
            if (pc.kind === "option" && pc.options) {
                const discardOpt = pc.options.find((o) => o.includes("トラッシュ") || o.includes("破棄") || o.includes("残さない")) ?? pc.options[pc.options.length - 1]!
                act(s, pc.pid, { type: "resolveChoice", option: discardOpt })
            } else {
                drainPending(s, 0, 1)
            }
        }
        flushBraveKeeps(s)

        assert(s.players.p1.field.grandwalkers.some((g) => g.cardId === TCP01_B), "TCP01_B が創界神ゾーンへ")
        assert(countOf(s, "p1") === 1, "TCP01_B 裏返りでカウント+1")
        const detachedBrave = s.players.p1.field.spirits.find((x) => x.cardId === BRAVE_C3)
        assert(detachedBrave !== undefined || s.players.p1.trashCards.includes(BRAVE_C3), "Q8450 合体していたブレイヴは分離される")
        const returnedCores = s.players.p1.reserve - reserveBefore + (detachedBrave?.cores ?? 0)
        assert(returnedCores === 3, `Q8450 置かれていたコア3個すべてリザーブへ（実際=${returnedCores}）`)

        // Q8452: 裏返り時の《神託》と『このネクサスの転醒時』が同時発揮し、解決順を選べる
        assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) >= 2, "Q8452 神託と転醒時効果の同時解決順選択が出る")
        const oracleOpt = s.pendingChoice!.options!.find((o) => o.includes("神託"))
        assert(oracleOpt !== undefined, "Q8452 選択肢に神託が含まれる")
        act(s, "p1", { type: "resolveChoice", option: oracleOpt! })
        drainPending(s, 0)

        const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === TCP01_B)!
        assert(gw.cores === 2, `TCP01_B 裏返り神託で赤スピリット2枚ぶんコア2個（実際=${gw.cores}）`)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === bigOpp.instanceId), "TCP01_B 転醒時 BP10000破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === smallOpp.instanceId), "TCP01_B 転醒時 BP1000は残る")
        checkNoBackFaceOffField(s)
    }

    // 1-3. TCP01 カウント6では転醒不可 ＋ TCP01_B 召喚神託ターン1回 ＋ 【神技：3】赤1色起幻/星竜へ赤シンボル+1
    {
        const s = makeState("tcp01-count6-limit")
        addCount(s, "p1", 6)
        const apollo = putOnField(s, "p1", TCP01, 1)
        s.players.p2.hand = [MAGIC_BOUNCE]
        const atk = putOnField(s, "p1", RED_KIGEN, 1)
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        ensureFlashPriority(s, "p2")
        s.interactiveTargets = true
        act(s, "p2", { type: "castMagic", handIndex: 0 })
        act(s, "p2", { type: "resolveChoice", instanceId: apollo.instanceId })
        assert(!s.players.p1.field.grandwalkers.some((g) => g.cardId === TCP01_B), "TCP01 カウント6では転醒不可")
        assert(s.players.p1.hand.includes(TCP01), "TCP01 転醒せず手札へ戻る")
    }
    {
        const s = makeState("tcp01b-oracle-and-skill")
        s.phase = "main"
        const gw = putOnField(s, "p1", TCP01_B, 3)
        s.players.p1.hand = [RED_KIGEN, RED_SP_LOW]
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        drainPending(s, 0)
        assert(gw.cores === 4, `TCP01_B 1回目赤スピリット召喚で神託+1（実際=${gw.cores}）`)
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        drainPending(s, 0)
        assert(gw.cores === 4, "TCP01_B 2回目赤スピリット召喚ではターン1回制限で増えない")

        s.phase = "attack"
        const redKigen = s.players.p1.field.spirits.find((x) => x.cardId === RED_KIGEN)!
        putOnField(s, "p1", MULTI_COLOR_SP, 1)
        const symBefore = instanceSymbolCount(redKigen)
        act(s, "p1", { type: "attack", instanceId: redKigen.instanceId })
        ensureFlashPriority(s, "p1")
        act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS53-TCP01_B-e2" })
        drainPending(s, 0)
        assert(gw.cores === 1, `TCP01_B 神技：3 支払い後コア1（実際=${gw.cores}）`)
        assert(instanceSymbolCount(redKigen) === symBefore + 1, "TCP01_B 神技：赤1色起幻に赤シンボル+1")
        assert(countSymbols(s.players.p1, ["red"]) >= 2, "TCP01_B 追加赤シンボル反映")
        checkNoBackFaceOffField(s)
    }
    console.log("  ✅ BS53-TCP01 / BS53-TCP01_B ok")
}

// ---------------------------------------------------------------------------
// 2. BS53-TCP02 アテナ・パスト / BS53-TCP02_B アテナ・フューチャー
// ---------------------------------------------------------------------------
function testTcp02(): void {
    // 2-1. カード名扱い＋【アクセル：コスト3(1)】（相手ネクサスデッキ下戻し＋1コスト支払って召喚 Q8455）
    {
        const s = makeState("tcp02-accel-summon", true)
        assert(trashCardNameMatches(TCP02, "創界神アテナ", s), "TCP02 トラッシュで「創界神アテナ」扱い")
        const oppNex = putOnField(s, "p2", RED_NEXUS, 0)
        const atk = putOnField(s, "p1", WHITE_KIGEN, 1)
        s.players.p1.hand = [TCP02]
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        ensureFlashPriority(s, "p1")
        act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS53-TCP02-e2" })
        if (s.pendingChoice?.kind === "target") {
            act(s, "p1", { type: "resolveChoice", instanceId: oppNex.instanceId })
        }
        assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) >= 2, "Q8455 アクセル後 手元置き／1コスト召喚選択が出る")
        const summonOpt = s.pendingChoice!.options!.find((o) => o.includes("召喚"))
        assert(summonOpt !== undefined, "Q8455 召喚する選択肢がある")
        act(s, "p1", { type: "resolveChoice", option: summonOpt! })
        drainPending(s, 0)
        assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === oppNex.instanceId), "TCP02 アクセル 相手ネクサスデッキ下戻し")
        assert(s.players.p2.deck[s.players.p2.deck.length - 1] === RED_NEXUS, "TCP02 相手ネクサスがデッキ下にある")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === TCP02), "Q8455 アクセル後 1コスト支払って召喚できた")
        checkNoBackFaceOffField(s)
    }
    // 2-2. アクセル後 手元置きルート
    {
        const s = makeState("tcp02-accel-tegamoto", true)
        const oppNex = putOnField(s, "p2", RED_NEXUS, 0)
        const atk = putOnField(s, "p1", WHITE_KIGEN, 1)
        s.players.p1.hand = [TCP02]
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        ensureFlashPriority(s, "p1")
        act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS53-TCP02-e2" })
        if (s.pendingChoice?.kind === "target") {
            act(s, "p1", { type: "resolveChoice", instanceId: oppNex.instanceId })
        }
        const tegaOpt = s.pendingChoice!.options!.find((o) => o.includes("手元"))
        assert(tegaOpt !== undefined, "TCP02 手元に置く選択肢がある")
        act(s, "p1", { type: "resolveChoice", option: tegaOpt! })
        drainPending(s, 0)
        assert(s.players.p1.tegamoto.includes(TCP02), "TCP02 アクセル後 手元に置かれた")
    }
    // 2-3. Lv1では転醒不可・Lv2で転醒（Q8456）＋裏返り神託＆転醒時2枚オープン（Q8458）＋【神技：3】ブロックされない
    {
        const s = makeState("tcp02-lv1-no-flip")
        const athenaLv1 = putOnField(s, "p1", TCP02, 1)
        const atk = putOnField(s, "p1", WHITE_KIGEN, 1)
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        passBattleToEnd(s)
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === athenaLv1.instanceId), "TCP02 Lv1では相手ライフ減少でも転醒不可")
    }
    {
        const s = makeState("tcp02-flip-q8458-skill", true)
        putOnField(s, "p1", TCP02, 3) // Lv2
        s.players.p1.deck = [WHITE_KIGEN, RED_SP_LOW, WHITE_KIGEN, WHITE_KIGEN, WHITE_KIGEN, RED_SP_LOW]
        const atk = putOnField(s, "p1", WHITE_KIGEN, 1)
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        passFlash(s)
        act(s, "p2", { type: "takeLife" })
        const flipOpt = s.pendingChoice!.options?.find((o) => o.includes("転醒") || o.includes("裏返")) ?? s.pendingChoice!.options![0]!
        act(s, "p1", { type: "resolveChoice", option: flipOpt })
        assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) >= 2, "Q8458 転醒時と神託の解決順選択が出る")
        const flipEffOpt = s.pendingChoice!.options!.find((o) => !o.includes("神託")) ?? s.pendingChoice!.options![0]!
        act(s, "p1", { type: "resolveChoice", option: flipEffOpt })
        drainPending(s, 0)

        const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === TCP02_B)!
        assert(gw !== undefined, "TCP02_B 転醒成功")
        assert(s.players.p1.tegamoto.includes(WHITE_KIGEN), "TCP02_B 転醒時 白1色起幻スピリットを手元へ")
        assert(s.players.p1.trashCards.includes(RED_SP_LOW), "TCP02_B 転醒時 残りの赤スピリットは破棄")
        assert(gw.cores === 3, `TCP02_B 裏返り神託で白スピリット3枚ぶんコア3個（実際=${gw.cores}）`)

        const atk2 = putOnField(s, "p1", WHITE_KIGEN, 1)
        const oppBlocker = putOnField(s, "p2", RED_SP_LOW, 1)
        act(s, "p1", { type: "attack", instanceId: atk2.instanceId })
        ensureFlashPriority(s, "p1")
        act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS53-TCP02_B-e2" })
        if (s.pendingChoice?.kind === "target") {
            act(s, "p1", { type: "resolveChoice", instanceId: atk2.instanceId })
        }
        drainPending(s, 0)
        assert(gw.cores === 0, "TCP02_B 神技：3 支払い後コア0")
        passFlash(s)
        const res = handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
        assert(res !== null, "TCP02_B 神技：ブロックされない効果により相手はブロック不可")
        checkNoBackFaceOffField(s)
    }
    console.log("  ✅ BS53-TCP02 / BS53-TCP02_B ok")
}

// ---------------------------------------------------------------------------
// 3. BS53-TCP03 ポセイドン・パスト / BS53-TCP03_B ポセイドン・フューチャー
// ---------------------------------------------------------------------------
function testTcp03(): void {
    // 3-1. カード名扱い＋アタック時（相手デッキ2枚破棄＆ブレイヴ無視コスト4以下破壊）＋Lv2転醒（Q8461）＋Q8463＋転醒時3枚除外＆スピリット数コア
    {
        const s = makeState("tcp03-atk-flip-q8461-q8463", true)
        assert(trashCardNameMatches(TCP03, "創界神ポセイドン", s), "TCP03 トラッシュで「創界神ポセイドン」扱い")
        const pos = putOnField(s, "p1", TCP03, 2) // Lv2
        const oppC1 = putOnField(s, "p2", RED_SP_LOW, 1)
        const oppBr = putOnField(s, "p2", BRAVE_C3, 0)
        attachBrave(s, "p2", oppC1, oppBr)
        const oppC8 = putOnField(s, "p2", HIGH_BP, 1) // コスト8（対象外）
        s.players.p2.deck = [RED_SP_LOW, RED_SP_LOW, BLUE_SP, MAGIC_RED, RED_SP_LOW, RED_SP_LOW]
        s.players.p1.deck = [BLUE_SP, RED_SP_LOW, BLUE_SP, RED_SP_LOW]

        act(s, "p1", { type: "attack", instanceId: pos.instanceId })
        let sawOrderChoice = false
        for (let i = 0; i < 20 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            if (pc.kind === "option" && pc.options) {
                if (pc.options.some((o) => o.includes("神託")) && pc.options.length >= 2) {
                    sawOrderChoice = true
                }
                const flipOpt = pc.options.find((o) => o.includes("転醒") || o.includes("裏返"))
                act(s, pc.pid, { type: "resolveChoice", option: flipOpt ?? pc.options[0]! })
            } else {
                drainPending(s, 0, 1)
            }
        }

        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppC1.instanceId), "TCP03 アタック時 ブレイヴのコストを無視してコスト4以下破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppC8.instanceId), "TCP03 アタック時 コスト8は残る")
        assert(sawOrderChoice, "Q8463 裏返り神託と転醒時効果の同時解決順選択が出る")
        const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === TCP03_B)!
        assert(gw !== undefined, "Q8461 相手デッキ破棄でポセイドン・フューチャーへ転醒")
        assert(s.players.p2.excludedCards.length === 3, `TCP03_B 転醒時 相手デッキ上3枚除外（実際=${s.players.p2.excludedCards.length}）`)
        assert(gw.cores === 4, `TCP03_B 神託2+除外スピリット2=コア4個（実際=${gw.cores}）`)
        checkNoBackFaceOffField(s)
    }

    // 3-2. TCP03_B 【神技：4】相手のアタックステップでも使える＆ブレイヴ無視コスト6以下破壊
    {
        const s = makeState("tcp03b-skill-opp-turn")
        s.turnPlayer = "p2"
        s.priorityPlayer = "p2"
        s.phase = "attack"
        const gw = putOnField(s, "p1", TCP03_B, 4)
        const oppAtk = putOnField(s, "p2", TX01, 1) // コスト6
        const oppBr = putOnField(s, "p2", BRAVE_C3, 0)
        attachBrave(s, "p2", oppAtk, oppBr)
        const oppC8 = putOnField(s, "p2", HIGH_BP, 1) // コスト8（対象外）

        act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
        ensureFlashPriority(s, "p1")
        act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS53-TCP03_B-e2" })
        drainPending(s, 0)
        assert(gw.cores === 0, "TCP03_B 神技：4 支払い後コア0")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppAtk.instanceId), "TCP03_B 相手アタックステップにブレイヴ無視コスト6以下破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppC8.instanceId), "TCP03_B コスト8は対象外")
        checkNoBackFaceOffField(s)
    }
    console.log("  ✅ BS53-TCP03 / BS53-TCP03_B ok")
}

// ---------------------------------------------------------------------------
// 4. BS53-TX01 竜騎士ソーディアス・ドラグーン / BS53-TX01_B 龍騎皇ドラゴニック・アーサー
// ---------------------------------------------------------------------------
function testTx01(): void {
    // 4-1. Q8442（色）・Q8443（疲労状態のコア2個以上を指定アタック可、コア1個は不可）・アタック時カウント2以上で2コア除去→消滅でライフ1トラッシュ
    {
        const s = makeState("tx01-direct-and-vanish")
        const dragoon = putOnField(s, "p1", TX01, 3) // Lv2
        assert(instColors(dragoon).length === 1 && instColors(dragoon)[0] === "purple", "Q8442 A面は紫1色")

        const opp1Core = putOnField(s, "p2", RED_SP_LOW, 1)
        const opp2CoreRested = putOnField(s, "p2", RED_SP_LOW, 2)
        opp2CoreRested.isRested = true

        const badDirect = handleAction(s, "p1", { type: "attack", instanceId: dragoon.instanceId, targetSpiritInstanceId: opp1Core.instanceId })
        assert(badDirect !== null, "TX01 コア1個の相手スピリットは指定不可")

        // Q8443: コア2個以上の疲労相手スピリットを指定アタック可（カウント1ではコア除去不発）
        addCount(s, "p1", 1)
        act(s, "p1", { type: "attack", instanceId: dragoon.instanceId, targetSpiritInstanceId: opp2CoreRested.instanceId })
        assert(opp1Core.cores === 1 && opp2CoreRested.cores === 2, "TX01 カウント1ではアタック時コア除去不発")
        passBattleToEnd(s)
        checkNoBackFaceOffField(s)
    }
    // 4-1b. TX01 カウント2以上でアタック → コア2個除去で消滅 → 相手ライフ1個トラッシュへ
    {
        const s = makeState("tx01-count2-vanish-lifecrush")
        const dragoon = putOnField(s, "p1", TX01, 3) // Lv2
        addCount(s, "p1", 2)
        const opp2CoreFresh = putOnField(s, "p2", RED_SP_LOW, 2)
        const lifeBefore = s.players.p2.life
        const oppTrashCoresBefore = s.players.p2.trashCores
        act(s, "p1", { type: "attack", instanceId: dragoon.instanceId })
        drainPending(s, 0)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp2CoreFresh.instanceId), "TX01 カウント2以上 コア2個除去で相手スピリット消滅")
        assert(s.players.p2.life === lifeBefore - 1, "TX01 カウント2以上 コア2個除去で消滅→相手ライフ1個トラッシュへ")
        assert(s.players.p2.trashCores >= oppTrashCoresBefore + 3, "TX01 除去コア2＋ライフコア1が相手トラッシュへ")
        checkNoBackFaceOffField(s)
    }

    // 4-2. コア2個以上のブロックで転醒 → B面（赤1色・BP15000以下スピリット＆BP30000以下アルティメット全破壊）＋Q8444（指定なしバトル終了時回復・ターン1回）＋Lv4ライフ2ボイド
    {
        const s = makeState("tx01-flip-and-arthur")
        const dragoon = putOnField(s, "p1", TX01, 6) // Lv3（裏返り後 Lv4 コア6）
        const oppBlocker1 = putOnField(s, "p2", RED_SP_LOW, 1) // コア1（転醒しない）
        const oppBlocker2 = putOnField(s, "p2", HIGH_BP, 2) // コア2・BP12000（転醒する＋BP15000以下破壊対象）
        const oppSp16k = putOnField(s, "p2", TX01_B, 4) // Lv3 BP16000（BP15000以下対象外）
        const oppUlt10k = putOnField(s, "p2", ULT_MID, 1) // アルティメット BP10000（BP30000以下破壊対象）

        // コア1個にブロックされても転醒しない
        act(s, "p1", { type: "attack", instanceId: dragoon.instanceId })
        passFlash(s)
        act(s, "p2", { type: "block", instanceId: oppBlocker1.instanceId })
        passBattleToEnd(s)
        assert(dragoon.cardId === TX01, "TX01 コア1個のブロッカーでは転醒しない")
        dragoon.isRested = false

        // コア2個のブロッカーにブロックされて転醒
        act(s, "p1", { type: "attack", instanceId: dragoon.instanceId })
        passFlash(s)
        act(s, "p2", { type: "block", instanceId: oppBlocker2.instanceId })
        drainPending(s, 0)

        assert(dragoon.cardId === TX01_B, "TX01 コア2個以上のブロッカーにブロックされB面へ転醒")
        assert(instColors(dragoon).length === 1 && instColors(dragoon)[0] === "red", "Q8442 B面は赤1色")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppBlocker2.instanceId), "TX01_B 転醒時 BP15000以下スピリット破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp16k.instanceId), "TX01_B 転醒時 BP16000スピリットは残る")
        assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt10k.instanceId), "TX01_B 転醒時 BP30000以下アルティメット破壊")

        // Q8444: 指定アタックなしでもバトル終了時に回復できる（ターン1回）
        passBattleToEnd(s)
        assert(!dragoon.isRested, "Q8444 TX01_B バトル終了時に回復")

        // 2回目アタック（Lv4：相手ライフ2個をボイドへ）＋2回目バトル終了時はターン1回制限で回復しない
        const lifeBefore = s.players.p2.life
        const oppResBefore = s.players.p2.reserve
        const oppTrashBefore = s.players.p2.trashCores
        act(s, "p1", { type: "attack", instanceId: dragoon.instanceId })
        drainPending(s, 0)
        assert(s.players.p2.life === lifeBefore - 2, "TX01_B Lv4 アタック時 相手ライフ2個をボイドへ")
        assert(s.players.p2.reserve === oppResBefore && s.players.p2.trashCores === oppTrashBefore, "TX01_B ボイド送りでリザーブ/トラッシュは増えない")
        passBattleToEnd(s)
        assert(dragoon.isRested, "TX01_B バトル終了時回復はターン1回制限で2回目は回復しない")
        checkNoBackFaceOffField(s)
    }
    console.log("  ✅ BS53-TX01 / BS53-TX01_B ok")
}

// ---------------------------------------------------------------------------
// 5. BS53-TX02 紫の世界 / BS53-TX02_B 紫の悪魔神
// ---------------------------------------------------------------------------
function testTx02(): void {
    // 5-1. 配置時1ドロー＋Q23121（6色ネクサス混在でも紫のみ扱い、赤ネクサス混在で不発、重複不可）
    {
        const s = makeState("tx02-deploy-and-q23121")
        s.phase = "main"
        s.players.p1.hand = [TX02]
        const handBefore = s.players.p1.hand.length
        act(s, "p1", { type: "setNexus", handIndex: 0, cores: 0 })
        drainPending(s, 0)
        assert(s.players.p1.hand.length === handBefore, "TX02 配置時1ドロー（手札-1+1）")

        putOnField(s, "p1", TX02, 0)
        putOnField(s, "p1", SIX_COLOR_NEXUS, 0)
        s.turnPlayer = "p2"
        s.priorityPlayer = "p2"
        s.phase = "attack"
        const oppAtk = putOnField(s, "p2", RED_SP_LOW, 3)
        act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
        drainPending(s, 0)
        assert(oppAtk.cores === 2, `Q23121 6色ネクサス共存で発火＆重複不可でコア1個のみ除去（実際=${oppAtk.cores}）`)
        passBattleToEnd(s)

        putOnField(s, "p1", RED_NEXUS, 0)
        const oppAtk2 = putOnField(s, "p2", RED_SP_LOW, 3)
        act(s, "p2", { type: "attack", instanceId: oppAtk2.instanceId })
        drainPending(s, 0)
        assert(oppAtk2.cores === 3, "TX02 赤単色ネクサス混在時はアタック時コア除去不発")
        checkNoBackFaceOffField(s)
    }

    // 5-2. Q23118（相手が自分のスピリットを破壊しても転醒）＋Q24625（トラッシュ起幻紫1色2枚につき1個を1体から）＋Q23122（破壊待機中は対象不可）
    {
        const s = makeState("tx02-flip-q23118-q24625-q23122")
        const world1 = putOnField(s, "p1", TX02, 0)
        const world2 = putOnField(s, "p1", TX02, 0)
        s.players.p1.trashCards = [PURPLE_KIGEN, PURPLE_KIGEN, PURPLE_KIGEN, PURPLE_KIGEN, PURPLE_SP, MULTI_COLOR_SP]
        const oppTarget = putOnField(s, "p2", HIGH_BP, 4) // コア4 → 2個取られコア2へ
        putOnField(s, "p2", RED_SP_LOW, 1) // 相手が自分のスピリットを破壊する（Q23118）

        resolveAction(s, "p2", null, { type: "destroy", side: "own", count: 1, filter: { kinds: ["spirit"], maxBp: 5000 } })
        drainPending(s, 0)

        const demon = s.players.p1.field.spirits.find((x) => x.cardId === TX02_B)
        assert(demon !== undefined, "Q23118 相手自身のスピリット破壊で紫の世界が転醒")
        assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === demon!.instanceId, "TX02 ソウルコアを置いて裏返る")
        assert(oppTarget.cores === 2, `Q24625 トラッシュ起幻紫1色4枚→2個を1体から除去（実際=${oppTarget.cores}）`)
        assert(s.players.p1.field.nexuses.some((n) => n.instanceId === world2.instanceId), "Q23122 2枚目の紫の世界は連鎖転醒しない")
        assert(!s.players.p1.field.nexuses.some((n) => n.instanceId === world1.instanceId), "1枚目は裏返ってネクサスゾーンにない")
        checkNoBackFaceOffField(s)
    }

    // 5-3. Q23119・Q23120（F53B-13）：【根幻回帰】と手札破棄が同時発揮、ターンプレイヤーが解決順を選択
    //   (a) 手札破棄を先に解決 → 相手手札1枚破棄＋その後【根幻回帰】でA面配置（カウント増えない）
    {
        const s = makeState("tx02b-q23120-discard-first", true)
        const demon = putOnField(s, "p1", TX02_B, 1)
        s.players.p2.hand = [RED_SP_LOW, BLUE_SP, WHITE_KIGEN]
        const oppHandBefore = s.players.p2.hand.length
        const countBefore = countOf(s, "p1")

        resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
        if (s.pendingChoice?.kind === "target") {
            act(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: demon.instanceId })
        }
        assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) >= 2, "Q23120(a) 同時発揮の解決順選択が出る")
        const kaikiOpt = s.pendingChoice!.options!.find((o) => o.includes("根幻回帰"))
        const discardOpt = s.pendingChoice!.options!.find((o) => !o.includes("根幻回帰"))
        assert(kaikiOpt !== undefined && discardOpt !== undefined, "Q23120(a) 根幻回帰と手札破棄の両方が選択肢にある")

        act(s, "p1", { type: "resolveChoice", option: discardOpt! })
        assert(s.players.p2.hand.length === oppHandBefore - 1, "Q23120(a) 先に解決した手札破棄で相手手札が1枚減る")

        drainPending(s, 0)
        assert(s.players.p1.field.nexuses.some((n) => n.cardId === TX02), "Q23119/Q23120(a) 手札破棄後に根幻回帰でA面を再配置")
        assert(countOf(s, "p1") === countBefore, "Q23119 根幻回帰の配置ではカウントが増えない")
        checkNoBackFaceOffField(s)
    }

    //   (b) 【根幻回帰】を先に解決 → 離脱待機が消え、手札破棄は不発（Q23120）
    {
        const s = makeState("tx02b-q23120-kaiki-first", true)
        const demon = putOnField(s, "p1", TX02_B, 1)
        s.players.p2.hand = [RED_SP_LOW, BLUE_SP, WHITE_KIGEN]
        const oppHandBefore = s.players.p2.hand.length

        resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
        if (s.pendingChoice?.kind === "target") {
            act(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: demon.instanceId })
        }
        assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) >= 2, "Q23120(b) 同時発揮の解決順選択が出る")
        const kaikiOpt = s.pendingChoice!.options!.find((o) => o.includes("根幻回帰"))
        assert(kaikiOpt !== undefined, "Q23120(b) 根幻回帰の選択肢がある")

        act(s, "p1", { type: "resolveChoice", option: kaikiOpt! })
        drainPending(s, 0)
        assert(s.players.p1.field.nexuses.some((n) => n.cardId === TX02), "Q23120(b) 根幻回帰でA面を再配置")
        assert(s.players.p2.hand.length === oppHandBefore, "Q23120(b) 根幻回帰を先に解決すると手札破棄は不発")
        checkNoBackFaceOffField(s)
    }

    // 5-4. F53B-13 別の起幻紫1色スピリットが相手効果で消滅 → 破棄発火、バトル破壊・非起幻・重複不可の負例
    {
        const s = makeState("tx02b-f53b13-edge")
        putOnField(s, "p1", TX02_B, 1)
        putOnField(s, "p1", TX02_B, 1) // 2体いても重複不可
        const allyKigen = putOnField(s, "p1", PURPLE_KIGEN, 1)
        const allyNonKigen = putOnField(s, "p1", PURPLE_SP, 1)
        s.players.p2.hand = [RED_SP_LOW, BLUE_SP, WHITE_KIGEN, RED_KIGEN]

        resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], target: "one", count: 1, to: "reserve", filter: { kinds: ["spirit"], family: "起幻", cost: { max: 5 } } })
        drainPending(s, 0)
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === allyKigen.instanceId), "事前確認: allyKigen 消滅")
        assert(s.players.p2.hand.length === 3, "F53B-13 消滅で発火＆重複不可で1枚のみ破棄")

        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"], cost: { max: 3 } } })
        drainPending(s, 0)
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === allyNonKigen.instanceId), "事前確認: allyNonKigen 破壊")
        assert(s.players.p2.hand.length === 3, "F53B-13 非起幻紫スピリットでは不発")

        const allyKigen2 = putOnField(s, "p1", PURPLE_KIGEN, 1)
        const oppBig = putOnField(s, "p2", HIGH_BP, 1)
        act(s, "p1", { type: "attack", instanceId: allyKigen2.instanceId })
        passFlash(s)
        act(s, "p2", { type: "block", instanceId: oppBig.instanceId })
        passBattleToEnd(s)
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === allyKigen2.instanceId), "事前確認: allyKigen2 バトル破壊")
        assert(s.players.p2.hand.length === 3, "F53B-13 バトル破壊では不発")
        checkNoBackFaceOffField(s)
    }
    console.log("  ✅ BS53-TX02 / BS53-TX02_B ok")
}

// ---------------------------------------------------------------------------
// 6. BS53-TX04 黄の世界 / BS53-TX04_B 黄の夢想神
// ---------------------------------------------------------------------------
function testTx04(): void {
    // 6-1. 配置時 BP-6000＆BP0破壊＋相手アタックステップ本来のコスト6以下効果回復不可（ブレイヴ合体でも不可、コスト8は可）
    {
        const s = makeState("tx04-deploy-and-cantrefresh")
        s.phase = "main"
        const oppLow = putOnField(s, "p2", RED_SP_LOW, 1) // BP1000 → BP-6000で0破壊
        const oppHigh = putOnField(s, "p2", HIGH_BP, 1) // BP10000 → 残る
        s.players.p1.hand = [TX04]
        act(s, "p1", { type: "setNexus", handIndex: 0, cores: 0 })
        drainPending(s, 0)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "TX04 配置時 BP-6000でBP0破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "TX04 配置時 BP10000は残る")

        s.turnPlayer = "p2"
        s.priorityPlayer = "p2"
        s.phase = "attack"
        const oppC6 = putOnField(s, "p2", TX01, 1) // 本来のコスト6
        const oppBr = putOnField(s, "p2", BRAVE_C3, 0)
        attachBrave(s, "p2", oppC6, oppBr)
        oppC6.isRested = true
        oppHigh.isRested = true // 本来のコスト8

        const oppAtk = putOnField(s, "p2", RED_SP_LOW, 1)
        s.players.p2.hand = [MAGIC_REFRESH, MAGIC_REFRESH]
        act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })

        s.interactiveTargets = true
        ensureFlashPriority(s, "p2")
        act(s, "p2", { type: "castMagic", handIndex: 0 })
        if (s.pendingChoice?.kind === "target") {
            act(s, "p2", { type: "resolveChoice", instanceId: oppC6.instanceId })
        }
        assert(oppC6.isRested, "TX04 本来のコスト6（合体込み10）は効果回復不可で疲労のまま")

        ensureFlashPriority(s, "p2")
        act(s, "p2", { type: "castMagic", handIndex: 0 })
        if (s.pendingChoice?.kind === "target") {
            act(s, "p2", { type: "resolveChoice", instanceId: oppHigh.instanceId })
        }
        assert(!oppHigh.isRested, "TX04 本来のコスト8は効果回復できた")
        checkNoBackFaceOffField(s)
    }

    // 6-2. 転醒（非起幻ライフ増加は不可／起幻【聖命】ライフ増加で可）＋B面転醒時＋アタック時BP-5000＆任意BP0破壊＋根幻回帰（Q23135）
    {
        const s = makeState("tx04-flip-and-dream")
        s.players.p2.life = 10
        putOnField(s, "p1", TX04, 0)
        s.players.p1.hand = [NON_KIGEN_LIFE_MAGIC]
        const atkDummy = putOnField(s, "p1", RED_SP_LOW, 1)
        act(s, "p1", { type: "attack", instanceId: atkDummy.instanceId })
        ensureFlashPriority(s, "p1")
        act(s, "p1", { type: "castMagic", handIndex: 0 })
        drainPending(s, 0)
        assert(s.players.p1.field.nexuses.some((n) => n.cardId === TX04), "TX04 非起幻効果での自ライフ増加では転醒不可")
        passBattleToEnd(s)

        addCount(s, "p1", 1) // 転醒後カウント2になる
        const oppS1 = putOnField(s, "p2", RED_SP_LOW, 1)
        const oppS2 = putOnField(s, "p2", BLUE_SP, 1)
        const phaleg = putOnField(s, "p1", KIGEN_LIFE_GAIN, 2)
        act(s, "p1", { type: "attack", instanceId: phaleg.instanceId })
        passBattleToEnd(s)

        const dream = s.players.p1.field.spirits.find((x) => x.cardId === TX04_B)!
        assert(dream !== undefined, "TX04 起幻【聖命】での自ライフ増加で黄の夢想神へ転醒")
        assert(countOf(s, "p1") === 2, "TX04_B カウント+1でカウント2")
        const hasCantAB = (id: string): boolean => {
            const recs = s.timedEffects.filter((r) => r.target.kind === "instance" && r.target.instanceId === id)
            return recs.some((r) => r.content.some((c) => c.type === "cantAttack")) && recs.some((r) => r.content.some((c) => c.type === "cantBlock"))
        }
        assert(hasCantAB(oppS1.instanceId), "TX04_B 転醒時 1体目アタック/ブロック不可")
        assert(hasCantAB(oppS2.instanceId), "TX04_B 転醒時 2体目アタック/ブロック不可")

        // (a) 起幻黄スピリットアタック時：BP-5000は強制、BP0破壊は任意でスキップ可能
        s.interactiveTargets = true
        const oppB3k = putOnField(s, "p2", YELLOW_KIGEN, 1) // BP3000
        const yKigen = putOnField(s, "p1", YELLOW_KIGEN, 1)
        act(s, "p1", { type: "attack", instanceId: yKigen.instanceId })
        if (s.pendingChoice?.kind === "target") {
            act(s, "p1", { type: "resolveChoice", instanceId: oppB3k.instanceId })
        }
        assert(s.pendingChoice?.optional === true, "TX04_B BP0破壊は任意でスキップ可能")
        act(s, "p1", { type: "resolveChoice" })
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppB3k.instanceId), "TX04_B BP0破壊をスキップすれば残る")
        s.interactiveTargets = false
        passBattleToEnd(s)

        // (b) 転醒後スピリット自身のアタックで BP-5000＆BP0破壊実行
        const oppB3k2 = putOnField(s, "p2", YELLOW_KIGEN, 1)
        act(s, "p1", { type: "attack", instanceId: dream.instanceId })
        drainPending(s, 0)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppB3k2.instanceId), "TX04_B 転醒後スピリットアタックでBP-5000＆BP0破壊")
        passBattleToEnd(s)

        // (c) 転醒前かつ非黄・非起幻のアタックでは不発
        const oppB3k3 = putOnField(s, "p2", YELLOW_KIGEN, 1)
        const nonMatch = putOnField(s, "p1", PURPLE_SP, 1)
        act(s, "p1", { type: "attack", instanceId: nonMatch.instanceId })
        drainPending(s, 0)
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppB3k3.instanceId), "TX04_B 非黄・非起幻・転醒前のアタックでは不発")
        passBattleToEnd(s)

        // Q23135: 【根幻回帰】相手効果離脱時にA面を再配置し、配置時BP-6000も発揮
        s.players.p1.reserve = 12
        const countBefore = countOf(s, "p1")
        resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"], family: "想獣" } })
        drainPending(s, 0)
        assert(s.players.p1.field.nexuses.some((n) => n.cardId === TX04), "Q23135 根幻回帰で黄の世界を再配置")
        assert(countOf(s, "p1") === countBefore, "Q23135 根幻回帰ではカウントが増えない")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppB3k3.instanceId), "Q23135 再配置時のBP-6000＆BP0破壊が発揮")
        checkNoBackFaceOffField(s)
    }
    console.log("  ✅ BS53-TX04 / BS53-TX04_B ok")
}

testTcp01()
testTcp02()
testTcp03()
testTx01()
testTx02()
testTx04()
console.log("part2429: すべてのテストが通りました ✅")
