// smoke パート2430（BS53-t5 7枚：BS53-X02/X03/X05/X06/X07/X08/X09 ＋部品 F53B-6/7/8/9）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    putOnField,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { addCount } from "../../server/src/logic/count"
import { attachBrave } from "../../server/src/logic/brave"
import { refreshSpirit } from "../../server/src/logic/state/exhaust"
import { refreshBlockedByRule } from "../../shared/rules/cantRefresh"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { gainCoreStepCores } from "../../server/src/logic/coreStepControl"
import { flipCard } from "../../server/src/logic/flip"
import { effectiveBp, instColors, instanceSymbolCount, instanceSymbolUnits } from "../../shared/rules"
import { braveCombineCandidates } from "../../shared/summon"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { handImmuneFor } from "../../shared/rules/handImmunity"

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const RED_C3 = "BS01-008" // リザードマン（赤・コスト3）
const PURPLE_VANILLA = "BS01-029" // スカルピオーネ（紫・コスト1・非転醒）
const PURPLE_DF_SPIRIT = "BS52-015" // 影騎士デュラザール（紫・転醒スピリット・コスト5）
const PURPLE_DF_NEXUS = "BS52-061" // 魔界の決戦場（紫・転醒ネクサス・コスト4）
const BLUE_DF_KIGEN_SPIRIT = "BS52-057" // 巨人少年アルヴァ（青・起幻・転醒前スピリット）
const BLUE_DF_KIGEN_NEXUS = "BS52-065" // 大海門（青・起幻・転醒前ネクサス）
const RED_DF_KIGEN_SPIRIT = "BS52-007" // ファイター・ドラゴン（赤・起幻・転醒前スピリット）
const KIGEN_C2 = "BS52-001" // リューマン・ダッシュ（赤・起幻・コスト2）
const KIGEN_C3 = "BS52-022" // アイビーテイル（緑・起幻・コスト3）
const BLUE_SHINSOU_BRAVE = "BS48-083" // 神海三叉槍トリアイナ・ギガ（青・神装・ブレイヴ）
const WBS_DISCARD_SPIRIT = "BS53-060" // WBSレスラー シュリア（召喚時手札破棄）
const WBS_CARD = "BS53-055" // WBSレスラー クライド（手札破棄置換なし）
const NORMAL_NEXUS = "BS01-098" // 燃えさかる戦場（赤・通常ネクサス・Lv1で赤スピリットBP+1000）
const HIGH_BP_SPIRIT = "BS01-X01" // 龍皇ジークフリード（BP4000/6000/9000、コスト6）
const BIG_BP_SPIRIT = "BS53-X03" // BP9000/15000/18000、コスト8

function setup(phase: GameState["phase"] = "main", turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame("bs53t5", { p1: "P1", p2: "P2" }, { p1: { [RED_VANILLA]: 15 }, p2: { [RED_VANILLA]: 15 } })
    s.turn = 2
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.players.p1.deck = Array.from({ length: 15 }, () => RED_VANILLA)
    s.players.p2.deck = Array.from({ length: 15 }, () => RED_VANILLA)
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.soulCore = null
    s.players.p2.soulCore = null
    return s
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 4): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    return inst
}

// ============================================================
// 1. BS53-X02 冥醒王ルシフェルド（F53B-6・Q8419〜Q8424）
// ============================================================
function testX02(): void {
    // Q8419・Q8420：カウント3以上。相手のリザーブ＆通常ネクサスのコアも混ぜて1コストずつ支払い、相手のコアは相手のトラッシュへ
    {
        const s = setup("main")
        addCount(s, "p1", 3)
        s.players.p1.hand = ["BS53-X02"]
        // 召喚コスト8 + 維持1 = 9、その後トラッシュのスピリット1体（維持1）＋ネクサス1枚（維持0）用にリザーブ計10
        // 自分のコアは X02 召喚後に1個しか残らない（スピリットの維持1に使うため、2枚のコスト計2は相手コアから払う必要がある）
        s.players.p1.reserve = 10
        s.players.p1.trashCards = [PURPLE_DF_SPIRIT, PURPLE_DF_NEXUS, PURPLE_VANILLA]
        const oppNex = putNexus(s, "p2", NORMAL_NEXUS, 1)
        s.players.p2.reserve = 2
        s.players.p2.soulCore = { zone: "reserve" } // 相手リザーブ2個のうち1個はソウルコア（通常コアは1個だけ）

        act(s, "p1", { type: "summon", handIndex: 0 })

        // 紫の転醒スピリットと転醒ネクサスが出ている（非転醒の PURPLE_VANILLA は残る）
        assert(
            s.players.p1.field.spirits.some((x) => x.cardId === PURPLE_DF_SPIRIT),
            "X02 Q8419: 紫転醒スピリットが召喚される",
        )
        assert(
            s.players.p1.field.nexuses.some((x) => x.cardId === PURPLE_DF_NEXUS),
            "X02 Q8419: 紫転醒ネクサスが配置される",
        )
        assert(
            s.players.p1.trashCards.includes(PURPLE_VANILLA),
            "X02: 非転醒カードは対象外でトラッシュに残る",
        )
        // 相手のネクサス1個＋相手のリザーブ通常コア1個＝計2個が相手のトラッシュへ（ソウルコアは残る）
        assert(oppNex.cores === 0, `X02 Q8420: 相手ネクサスから1個支払われる（残${oppNex.cores}）`)
        assert(s.players.p2.reserve === 1, `X02 Q8420: 相手リザーブの通常コア1個が支払われソウルコア1個が残る（残${s.players.p2.reserve}）`)
        assert(s.players.p2.trashCores === 2, `X02 Q8420: 支払った相手コア2個は相手のトラッシュへ（${s.players.p2.trashCores}）`)
    }

    // F53B-6 対話モード：相手のコア（リザーブ／ネクサス）と自分のコアを選んで混ぜて支払える
    {
        const s = setup("main")
        s.interactiveTargets = true
        addCount(s, "p1", 3)
        s.players.p1.trashCards = [PURPLE_DF_SPIRIT, PURPLE_DF_NEXUS]
        s.players.p1.reserve = 3
        const oppNex = putNexus(s, "p2", NORMAL_NEXUS, 2)
        s.players.p2.reserve = 1
        s.players.p2.soulCore = { zone: "reserve" } // ソウルコアのみ→相手リザーブは選択肢に出ない
        const x02 = putOnField(s, "p1", "BS53-X02", 1)
        const e1 = getCard("BS53-X02").effects.find((e) => e.id === "BS53-X02-e1")!
        if (e1.kind === "triggered") {
            resolveAction(s, "p1", x02, e1.action, undefined, undefined, undefined, undefined, undefined, "BS53-X02")
        }
        // 1枚目（スピリット）を選択
        assert(s.pendingChoice?.kind === "card", "X02 対話: カード選択待ちが出る")
        act(s, "p1", { type: "resolveChoice", cardIndex: 0 })
        // 支払い元の選択待ち（相手ネクサスと自分のコアのみ。ソウルコアのみのリザーブは出ない）
        assert(s.pendingChoice?.kind === "option", "X02 対話: 支払い元選択待ちが出る")
        assert(s.pendingChoice?.sourceCardId === "BS53-X02", "X02 対話(スピリット): sourceCardId が設定される")
        assert(s.pendingChoice?.effectDefId === "BS53-X02-e1", `X02 対話(スピリット): effectDefId が設定される（${s.pendingChoice?.effectDefId}）`)
        const opts = s.pendingChoice?.options ?? []
        assert(!opts.some((o) => o.includes("相手のリザーブ")), "X02 対話: ソウルコアのみのリザーブは選べない")
        const nexOpt = opts.find((o) => o.includes("相手のネクサス"))
        assert(nexOpt !== undefined, "X02 対話: 相手ネクサスから支払う選択肢がある")
        act(s, "p1", { type: "resolveChoice", option: nexOpt! })
        // 維持コアの選択が出れば1個置く
        if (s.pendingChoice?.kind === "option" && s.pendingChoice.options && s.pendingChoice.options.some((o) => o.includes("Lv"))) {
            act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! })
        }
        // 2枚目（ネクサス）は自分のコアで支払う
        if (s.pendingChoice?.kind === "card") {
            act(s, "p1", { type: "resolveChoice", cardIndex: 0 })
        }
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("支払い元を選んでください"), "X02 対話(ネクサス): revealActionの支払い元選択待ちが出る")
        assert(s.pendingChoice?.sourceCardId === "BS53-X02", "X02 対話(ネクサス): sourceCardId が設定される")
        assert(s.pendingChoice?.effectDefId === "BS53-X02-e1", `X02 対話(ネクサス): effectDefId が設定される（${s.pendingChoice?.effectDefId}）`)
        act(s, "p1", { type: "resolveChoice", option: "自分のコアで支払う" })
        if (s.pendingChoice?.kind === "option" && s.pendingChoice.options && s.pendingChoice.options.some((o) => o.includes("Lv"))) {
            act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! })
        }
        assert(oppNex.cores === 1, `X02 対話: 相手ネクサスから1個支払われた（残${oppNex.cores}）`)
        assert(s.players.p2.trashCores === 1, `X02 対話: 相手トラッシュに1個（${s.players.p2.trashCores}）`)
        assert(s.players.p1.field.nexuses.some((n) => n.cardId === PURPLE_DF_NEXUS), "X02 対話: ネクサスが自分のコアで配置された")
    }

    // カウント2以下では相手コアで支払えない
    {
        const s = setup("main")
        addCount(s, "p1", 2)
        s.players.p1.hand = ["BS53-X02"]
        s.players.p1.reserve = 9 // X02召喚後リザーブ0（スピリット召喚のコスト1+維持1に足りない）
        s.players.p1.trashCards = [PURPLE_DF_SPIRIT]
        s.players.p2.reserve = 5
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(!s.players.p1.field.spirits.some((x) => x.cardId === PURPLE_DF_SPIRIT), "X02: カウント2以下では相手コアで支払えず召喚できない")
        assert(s.players.p2.trashCores === 0, "X02: カウント2以下では相手コアが減らない")
    }

    // Q8421：ターンに1回（同名）
    {
        const s = setup("main")
        addCount(s, "p1", 3)
        s.players.p1.hand = ["BS53-X02", "BS53-X02"]
        s.players.p1.reserve = 25
        s.players.p1.trashCards = [PURPLE_DF_NEXUS]
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.field.nexuses.length === 1, "X02 Q8421: 1体目で配置")
        s.players.p1.trashCards.push(PURPLE_DF_NEXUS)
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.field.nexuses.length === 1, "X02 Q8421: 2体目はターン1回（同名）で発揮しない")
    }

    // Q8422〜Q8424：Lv2アタック時、相手のスピリット/ネクサスすべてのLvコスト+1（維持コア不足は消滅）
    {
        const s = setup("attack")
        const x02 = putOnField(s, "p1", "BS53-X02", 2) // Lv2
        const oppSp1 = putOnField(s, "p2", RED_VANILLA, 1) // Lv1維持1→+1で維持2になり消滅
        const oppSp2 = putOnField(s, "p2", RED_VANILLA, 2) // Lv1維持2で生存
        const oppNex = putNexus(s, "p2", NORMAL_NEXUS, 1) // Lv1(0->1), Lv2(2->3)
        act(s, "p1", { type: "attack", instanceId: x02.instanceId })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp1.instanceId), "X02 Q8423: コア1個の相手スピリットはLvコスト+1で消滅")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp2.instanceId), "X02 Q8423: コア2個の相手スピリットは生存")
        assert(oppNex.cores === 1, "X02: 相手ネクサスは場に残りLvコスト+1が掛かる")
        assert(
            s.timedEffects.some((t) => t.content.some((c) => c.type === "levelCostUp" && c.nexus === true && c.amount === 1)),
            "X02: ネクサス向けlevelCostUp+1が記録されている",
        )
    }
}

// ============================================================
// 2. BS53-X03 醒獣王レオ・ジーヴェン（F53B-7・Q8425〜Q8427）
// ============================================================
function testX03(): void {
    // Q8425〜Q8427：相手の通常ネクサスを重疲労させ、次の相手のエンドステップ終了まで回復できず効果すべてを発揮させない
    {
        const s = setup("main")
        s.players.p1.hand = ["BS53-X03"]
        s.players.p1.reserve = 12
        const oppNex = putNexus(s, "p2", NORMAL_NEXUS, 1) // 赤スピリットBP+1000のネクサス
        const oppRed = putOnField(s, "p2", RED_VANILLA, 1) // 元BP1000（ネクサス効果で2000）
        // 召喚前はネクサス効果が効いている（BP+1000は自分のアタックステップ等の条件があるため、ここでは instEffectsSuppressed / timedEffects で直接確認）
        act(s, "p1", { type: "summon", handIndex: 0 })
        // 非対話では相手スピリットがいなければネクサスが選ばれる（oppRedもいるので対話でネクサスを指定するテストを別途行う）
        assert(oppNex.isRested || oppRed.isRested, "X03: 対象が重疲労している")
    }

    // F53B-7 対話モード：通常ネクサスを指定→重疲労・回復不可・効果無効・次の相手エンドステップ終了まで維持
    {
        const s = setup("main")
        s.interactiveTargets = true
        const x03 = putOnField(s, "p1", "BS53-X03", 1)
        const oppNex = putNexus(s, "p2", NORMAL_NEXUS, 1)
        const e1 = getCard("BS53-X03").effects.find((e) => e.id === "BS53-X03-e1a")!
        if (e1.kind === "triggered") {
            resolveAction(s, "p1", x03, e1.action, undefined, undefined, undefined, undefined, undefined, "BS53-X03")
        }
        // 候補1つ（oppNex）＋任意選択
        if (s.pendingChoice?.kind === "target") {
            assert(s.pendingChoice.candidates.includes(oppNex.instanceId), "X03 F53B-7: 通常ネクサスが候補に入る")
            act(s, "p1", { type: "resolveChoice", instanceId: oppNex.instanceId })
        }
        assert(oppNex.isRested && oppNex.heavyRested === true, "X03 Q8426: 通常ネクサスが重疲労状態になる")
        assert(
            s.timedEffects.some((t) => t.until === "nextOpponentEndStep" && t.content.some((c) => c.type === "effectsDisabled")),
            "X03 Q8427: 次の相手のエンドステップ終了までの効果無効が付く",
        )
        assert(
            s.timedEffects.some((t) => t.until === "nextOpponentEndStep" && t.content.some((c) => c.type === "cantRefresh" && c.cardType === "nexus")),
            "X03 Q8427: 次の相手のエンドステップ終了までの回復不可(nexus)が付く",
        )
        // 回復しようとしても回復できない
        const refreshed = refreshSpirit(s, "p2", oppNex, "spirit")
        assert(!refreshed && oppNex.heavyRested === true && refreshBlockedByRule(s, "p2", oppNex, { by: "step" }), "X03 F53B-7: ロック中は回復できない（効果・リフレッシュステップとも）")
    }

    // Q8426：すでに重疲労している相手スピリットも指定でき、効果無効・回復不可が付く
    {
        const s = setup("attack")
        const x03 = putOnField(s, "p1", "BS53-X03", 1)
        const oppSp = putOnField(s, "p2", RED_VANILLA, 1)
        oppSp.isRested = true
        oppSp.heavyRested = true
        assert(oppSp.heavyRested === true, "事前条件: 相手スピリットは既に重疲労")
        act(s, "p1", { type: "attack", instanceId: x03.instanceId })
        assert(
            s.timedEffects.some((t) => t.until === "nextOpponentEndStep" && t.content.some((c) => c.type === "effectsDisabled")),
            "X03 Q8426: 既に重疲労している相手スピリットにも効果無効が付く",
        )
        assert(!refreshSpirit(s, "p2", oppSp, "spirit") && oppSp.heavyRested === true && refreshBlockedByRule(s, "p2", oppSp, { by: "step" }), "X03 Q8426: 既に重疲労していた相手スピリットも回復できない")
    }

    // X03 Lv2-3：アタックで相手ライフを減らしたとき、カウント3以下なら1個、カウント4以上なら2個リザーブへ
    {
        const s = setup("attack")
        putOnField(s, "p1", "BS53-X03", 3) // Lv2
        const attacker = putOnField(s, "p1", RED_VANILLA, 1)
        addCount(s, "p1", 3)
        s.players.p2.life = 5
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        // アタック1点 + 効果1点 = 2点減（残3）
        assert(s.players.p2.life === 3, `X03 カウント3: ライフ2減で残3（実測${s.players.p2.life}）`)
    }
    {
        const s = setup("attack")
        putOnField(s, "p1", "BS53-X03", 3) // Lv2
        const attacker = putOnField(s, "p1", RED_VANILLA, 1)
        addCount(s, "p1", 4)
        s.players.p2.life = 5
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        // アタック1点 + 効果2点 = 3点減（残2）
        assert(s.players.p2.life === 2, `X03 カウント4: ライフ3減で残2（実測${s.players.p2.life}）`)
    }
    // Lv1では発揮しない
    {
        const s = setup("attack")
        putOnField(s, "p1", "BS53-X03", 1) // Lv1
        const attacker = putOnField(s, "p1", RED_VANILLA, 1)
        addCount(s, "p1", 4)
        s.players.p2.life = 5
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        assert(s.players.p2.life === 4, `X03 Lv1: 追加ライフ減なし（残${s.players.p2.life}）`)
    }
}

// ============================================================
// 3. BS53-X05 醒教皇メルティアナ（F53B-8・F53B-9・Q8432〜Q8434）
// ============================================================
function testX05(): void {
    // F53B-8：カウント2→基本1回＋追加2回＝計3回BP-10000。BP15000を2回で破壊＋別スピリット1回でBP0破壊
    {
        const s = setup("main")
        addCount(s, "p1", 2)
        s.players.p1.hand = ["BS53-X05"]
        s.players.p1.reserve = 10
        const oppBig = putOnField(s, "p2", BIG_BP_SPIRIT, 3) // Lv2 BP15000
        const oppSmall = putOnField(s, "p2", RED_VANILLA, 1) // BP1000
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppBig.instanceId), "X05 F53B-8: BP15000が2回のBP-10000で破壊される")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSmall.instanceId), "X05 F53B-8: 3回目で別スピリットも破壊される")
    }

    // F53B-8 対話モード・Q8434：0回（辞退）なら不発揮となりアタック時に使える／途中で追加発揮を止められる
    {
        const s = setup("main")
        s.interactiveTargets = true
        addCount(s, "p1", 2)
        s.players.p1.hand = ["BS53-X05"]
        s.players.p1.reserve = 10
        const oppBig = putOnField(s, "p2", BIG_BP_SPIRIT, 3) // BP15000
        act(s, "p1", { type: "summon", handIndex: 0 })
        if (s.pendingChoice?.kind === "option" && s.pendingChoice.options && s.pendingChoice.options.some((o) => o.includes("Lv"))) {
            act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! })
        }
        // 召喚時効果の任意確認を辞退（0回＝不発揮）
        assert(s.pendingChoice?.kind === "option", "X05 Q8434: 召喚時の発動確認が出る")
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppBig.instanceId), "X05 Q8434: 辞退したので破壊されない")

        // 同じターンのアタック時に発動できる
        s.phase = "attack"
        const x05 = s.players.p1.field.spirits.find((x) => x.cardId === "BS53-X05")!
        act(s, "p1", { type: "attack", instanceId: x05.instanceId })
        assert(s.pendingChoice?.kind === "option", "X05 Q8434: 召喚時に0回だったのでアタック時に再び確認が出る")
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        // 1回目で oppBig を BP-10000（残5000）→追加発揮の確認で「発動しない」を選ぶ
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("さらにBP-10000"), "X05 F53B-8: 追加発揮の確認が出る")
        assert(s.pendingChoice?.sourceCardId === "BS53-X05", `X05 F53B-8: sourceCardId が設定される（${s.pendingChoice?.sourceCardId}）`)
        assert(s.pendingChoice?.effectDefId === "BS53-X05-e1b", `X05 F53B-8: effectDefId が設定される（${s.pendingChoice?.effectDefId}）`)
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
        assert(effectiveBp(s, "p2", oppBig) === 5000, `X05 F53B-8: 1回で止めたのでBP5000のまま生存（実測${effectiveBp(s, "p2", oppBig)}）`)
    }

    // Q8432：ターンに1回（同名）。召喚時に使ったら同ターンにアタックしても発揮しない
    {
        const s = setup("main")
        s.players.p1.hand = ["BS53-X05"]
        s.players.p1.reserve = 10
        const opp1 = putOnField(s, "p2", RED_VANILLA, 1)
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "X05 Q8432: 召喚時で1体目破壊")
        s.phase = "attack"
        const opp2 = putOnField(s, "p2", RED_VANILLA, 1)
        const x05 = s.players.p1.field.spirits.find((x) => x.cardId === "BS53-X05")!
        act(s, "p1", { type: "attack", instanceId: x05.instanceId })
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "X05 Q8432: 同ターンにアタックしてもBP-は発揮しない")
    }

    // F53B-9・Q8433：Lv3自分のアタックステップ、ライフ増加を相手ライフ1個トラッシュに置換。2体いても1回のみ
    {
        const s = setup("attack")
        const x05a = putOnField(s, "p1", "BS53-X05", 3) // Lv3
        putOnField(s, "p1", "BS53-X05", 3) // 2体目のLv3
        s.players.p1.life = 4
        s.players.p2.life = 5
        act(s, "p1", { type: "attack", instanceId: x05a.instanceId })
        // Lv2アタック時のライフ+1が置換され、自分ライフは4のまま、相手ライフは1個だけトラッシュへ（2体いても1回）
        assert(s.players.p1.life === 4, `X05 F53B-9: 自分ライフは増えない（${s.players.p1.life}）`)
        assert(s.players.p2.life === 4, `X05 Q8433: 2体いても相手ライフは1個だけ減る（${s.players.p2.life}）`)
        assert(s.players.p2.trashCores === 1, `X05 F53B-9: 相手ライフのコアは相手のトラッシュへ（${s.players.p2.trashCores}）`)
    }

    // Lv2では置換できず普通に自分ライフ+1
    {
        const s = setup("attack")
        const x05 = putOnField(s, "p1", "BS53-X05", 2) // Lv2
        s.players.p1.life = 4
        s.players.p2.life = 5
        act(s, "p1", { type: "attack", instanceId: x05.instanceId })
        assert(s.players.p1.life === 5, `X05 Lv2: 置換せず自分ライフ+1（${s.players.p1.life}）`)
        assert(s.players.p2.life === 5, "X05 Lv2: 相手ライフは減らない")
    }
}

// ============================================================
// 4. BS53-X06 異醒龍バーシュロム（Q8435・Q8436）
// ============================================================
function testX06(): void {
    // Q8435：メインステップの召喚時は最低コスト破壊のみでコアブーストなし
    {
        const s = setup("main")
        s.players.p1.hand = ["BS53-X06"]
        s.players.p1.reserve = 10
        const oppLow = putOnField(s, "p2", RED_VANILLA, 1) // コスト1
        const oppHigh = putOnField(s, "p2", RED_C3, 1) // コスト3
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "X06: 最低コストの相手スピリットを破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "X06: コストが高い方は残る")
        const x06 = s.players.p1.field.spirits.find((x) => x.cardId === "BS53-X06")!
        assert(x06.cores === 1, `X06 Q8435: メインステップではコアが増えない（${x06.cores}）`)
    }

    // Q8435：自分のアタックステップのアタック時、破壊したらボイドからコア1個を自分のスピリットに置く
    {
        const s = setup("attack")
        const x06 = putOnField(s, "p1", "BS53-X06", 1)
        const oppLow = putOnField(s, "p2", RED_VANILLA, 1)
        act(s, "p1", { type: "attack", instanceId: x06.instanceId })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "X06: アタック時で破壊")
        assert(x06.cores === 2, `X06 Q8435: 自分のアタックステップなのでコア+1（${x06.cores}）`)
    }

    // Q8436：Lv2自分のアタックステップ、青の起幻転醒前スピリットが転醒したら相手は次のターン指定ステップを行えない
    {
        const s = setup("attack")
        putOnField(s, "p1", "BS53-X06", 3) // Lv2
        const blueDf = putOnField(s, "p1", BLUE_DF_KIGEN_SPIRIT, 1)
        flipCard(s, "p1", blueDf)
        assert(
            s.timedEffects.some((t) => t.target.kind === "player" && t.target.pid === "p2" && t.content.some((c) => c.type === "playerRule" && c.rule.type === "skipSteps")),
            "X06 Q8436: 青起幻スピリットの転醒で相手のステップ飛ばしが予約される",
        )
    }
    // 青の起幻転醒前ネクサスでも発揮し、赤の転醒前スピリットでは発揮しない
    {
        const s = setup("attack")
        putOnField(s, "p1", "BS53-X06", 3) // Lv2
        const redDf = putOnField(s, "p1", RED_DF_KIGEN_SPIRIT, 1)
        flipCard(s, "p1", redDf)
        assert(
            !s.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule" && c.rule.type === "skipSteps")),
            "X06: 青以外の転醒では発揮しない",
        )
        const blueNex = putNexus(s, "p1", BLUE_DF_KIGEN_NEXUS, 1)
        flipCard(s, "p1", blueNex)
        assert(
            s.timedEffects.some((t) => t.target.kind === "player" && t.target.pid === "p2" && t.content.some((c) => c.type === "playerRule" && c.rule.type === "skipSteps")),
            "X06 Q8436: 青起幻ネクサスの転醒でも発揮する",
        )
    }
}

// ============================================================
// 5. BS53-X07 WBSエース 吉祥女神ローカマーター（Q8437〜Q8439）
// ============================================================
function testX07(): void {
    // Q8437〜Q8439：WBSスピリットの効果で手札から破棄されるときコスト6として召喚でき、効果召喚時のみブロックされない
    {
        const s = setup("main")
        s.players.p1.hand = [WBS_DISCARD_SPIRIT, "BS53-X07"]
        s.players.p1.reserve = 15
        const oppC6 = putOnField(s, "p2", HIGH_BP_SPIRIT, 1) // コスト6（破壊対象）
        act(s, "p1", { type: "summon", handIndex: 0 }) // シュリア召喚→手札のX07を破棄→コスト6として召喚
        const x07 = s.players.p1.field.spirits.find((x) => x.cardId === "BS53-X07")
        assert(x07 !== undefined, "X07 Q8437: WBS効果の破棄で手札から召喚される")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppC6.instanceId), "X07: 召喚時でコスト8以下を破壊")
        assert(
            s.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === x07!.instanceId && t.content.some((c) => c.type === "unblockable")),
            "X07 Q8439: 効果で召喚したのでこのターンブロックされないが付く",
        )
    }

    // Q8439：通常召喚時はブロックされないが付かない
    {
        const s = setup("main")
        s.players.p1.hand = ["BS53-X07"]
        s.players.p1.reserve = 12
        const oppC6 = putOnField(s, "p2", HIGH_BP_SPIRIT, 1)
        act(s, "p1", { type: "summon", handIndex: 0 })
        const x07 = s.players.p1.field.spirits.find((x) => x.cardId === "BS53-X07")!
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppC6.instanceId), "X07: 通常召喚でもコスト8以下破壊は動く")
        assert(
            !s.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === x07!.instanceId && t.content.some((c) => c.type === "unblockable")),
            "X07 Q8439: 通常召喚時はブロックされないが付かない",
        )
    }

    // Lv2-3自分のアタックステップ：カウント1につき青シンボル+1
    {
        const s = setup("attack")
        const x07 = putOnField(s, "p1", "BS53-X07", 2) // Lv2
        addCount(s, "p1", 3)
        refreshLevelAsOverrides(s)
        assert(instanceSymbolCount(x07) === 4, `X07 Lv2カウント3: シンボル4（実測${instanceSymbolCount(x07)}）`)
        s.phase = "main"
        refreshLevelAsOverrides(s)
        assert(instanceSymbolCount(x07) === 1, "X07 メインステップ: シンボル追加なし")
        s.phase = "attack"
        x07.cores = 1 // Lv1
        refreshLevelAsOverrides(s)
        assert(instanceSymbolCount(x07) === 1, "X07 Lv1: シンボル追加なし")
    }
}

// ============================================================
// 6. BS53-X08 創醒の宝珠ヘキサ・タリスマン（Q19568・Q19569）
// ============================================================
function testX08(): void {
    // 召喚時：カウント2以上で1ドロー＋リザーブ+1、カウント1以下で不発
    {
        const s = setup("main")
        addCount(s, "p1", 2)
        s.players.p1.hand = ["BS53-X08"]
        s.players.p1.reserve = 5 // コスト2+維持1=3使用→残2+効果1=3
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.hand.length === 1, `X08 カウント2: 1ドロー（${s.players.p1.hand.length}）`)
        assert(s.players.p1.reserve === 3, `X08 カウント2: ボイドからリザーブ+1（${s.players.p1.reserve}）`)
    }
    {
        const s = setup("main")
        addCount(s, "p1", 1)
        s.players.p1.hand = ["BS53-X08"]
        s.players.p1.reserve = 5
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.hand.length === 0, "X08 カウント1: ドローなし")
        assert(s.players.p1.reserve === 2, "X08 カウント1: コア増なし")
    }

    // 合体条件：起幻＆コスト3以上（コスト2は不可）＋スピリット合体中：相手の効果で離れるとき自身破壊で疲労残存（消滅は不可：Q19568）
    {
        const s = setup("main")
        const k2 = putOnField(s, "p1", KIGEN_C2, 1)
        const k3 = putOnField(s, "p1", KIGEN_C3, 1)
        const cands = braveCombineCandidates(s, "p1", "BS53-X08")
        assert(!cands.includes(k2.instanceId), "X08: コスト2の起幻スピリットには合体不可")
        assert(cands.includes(k3.instanceId), "X08: コスト3以上の起幻スピリットに合体可能")
        const x08 = createInstance("BS53-X08", s.turn, 0)
        attachBrave(s, "p1", k3, x08)
        // 相手の効果で手札バウンス→X08を破壊して疲労状態で残る
        const oppDummy = putOnField(s, "p2", RED_VANILLA, 1)
        resolveAction(s, "p2", oppDummy, { type: "return", to: "hand", count: 1, filter: { cost: { min: 3 } } })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === k3.instanceId), "X08 Q19568: 相手効果バウンスから残る")
        assert(k3.isRested === true, "X08: 疲労状態で残る")
        assert(s.players.p1.trashCards.includes("BS53-X08"), "X08: ブレイヴ自身は破壊されてトラッシュへ")

        // Q19568：消滅（コア0）では残せない
        const k3b = putOnField(s, "p1", KIGEN_C3, 1)
        const x08b = createInstance("BS53-X08", s.turn, 0)
        attachBrave(s, "p1", k3b, x08b)
        resolveAction(s, "p2", oppDummy, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 1, target: "one", filter: { cost: { min: 3 } } })
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === k3b.instanceId), "X08 Q19568: 消滅では残せない")
    }

    // Q19569：ネクサス合体中【神域】手札5枚以下なら手札が相手の効果を受けない
    {
        const s = setup("main")
        const gw = putGrandwalker(s, "p1", "BS53-X09", 3)
        const x08 = createInstance("BS53-X08", s.turn, 0)
        attachBrave(s, "p1", gw, x08)
        s.players.p1.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA] // 5枚
        assert(handImmuneFor(s, "p1", "spirit"), "X08 Q19569: 手札5枚以下でスピリット効果耐性あり")
        assert(handImmuneFor(s, "p1", "nexus"), "X08 Q19569: ネクサス効果耐性もあり")
        s.players.p1.hand.push(RED_VANILLA) // 6枚
        assert(!handImmuneFor(s, "p1", "spirit"), "X08 Q19569: 手札6枚以上で耐性なし")
    }
}

// ============================================================
// 7. BS53-X09 創界神ラクシュミー（Q23136〜Q23140）
// ============================================================
function testX09(): void {
    // Q23136：《神託》配置時デッキ3枚で対象（起幻C3スピリット・青神装ブレイヴ・転醒ネクサス）に反応、非対象（C2起幻・通常ネクサス）には反応しない
    {
        const s = setup("main")
        s.players.p1.hand = ["BS53-X09"]
        s.players.p1.reserve = 5
        // デッキトップ3枚（配列末尾がトップ）：対象3種を積む
        s.players.p1.deck = [KIGEN_C3, BLUE_SHINSOU_BRAVE, BLUE_DF_KIGEN_NEXUS, RED_VANILLA, RED_VANILLA]
        act(s, "p1", { type: "setNexus", handIndex: 0 })
        const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === "BS53-X09")!
        assert(gw.cores === 3, `X09 Q23136: 対象3枚（起幻C3・青神装ブレイヴ・転醒ネクサス）でコア+3（実測${gw.cores}）`)
    }
    {
        const s = setup("main")
        s.players.p1.hand = ["BS53-X09"]
        s.players.p1.reserve = 5
        // 非対象3枚（コスト2起幻・通常ネクサス・コスト1バニラ）
        s.players.p1.deck = [KIGEN_C2, NORMAL_NEXUS, RED_VANILLA, RED_VANILLA, RED_VANILLA]
        act(s, "p1", { type: "setNexus", handIndex: 0 })
        const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === "BS53-X09")!
        assert(gw.cores === 0, `X09 Q23136: 非対象3枚ではコアが増えない（実測${gw.cores}）`)
    }

    // Q23137・Q23138：Lv1-2 色は白としても扱い、シンボルは青としても扱う（白シンボルにはならない）
    {
        const s = setup("main")
        const gw = putGrandwalker(s, "p1", "BS53-X09", 0)
        refreshLevelAsOverrides(s)
        const colors = instColors(gw)
        assert(colors.includes("blue") && colors.includes("white"), `X09 Q23137: 色は青かつ白（${colors.join(",")}）`)
        const syms = instanceSymbolUnits(gw).flat()
        assert(syms.includes("blue"), `X09 Q23138: シンボルは青として扱われる（${syms.join(",")}）`)
        assert(!syms.includes("white"), `X09 Q23138: シンボルは白にならない（${syms.join(",")}）`)
    }

    // Q23139：【転神：3】自分のアタックステップのフラッシュでコア3個をボイドに置いて転神、アタック時1ドロー1破棄
    // Q23140：【神域】Lv2で「WBS」が手札からトラッシュに置かれたときコスト6以下相手スピリット1体破壊
    {
        const s = setup("attack")
        const gw = putGrandwalker(s, "p1", "BS53-X09", 6) // 転神3個払っても残3でLv2維持
        s.players.p1.hand = [WBS_CARD]
        s.players.p1.deck = [RED_VANILLA, RED_VANILLA, RED_VANILLA]
        const oppC6 = putOnField(s, "p2", HIGH_BP_SPIRIT, 1) // コスト6
        const dummy = putOnField(s, "p1", RED_VANILLA, 1)
        // アタックステップのフラッシュ窓を作るために一旦アタックするか、直接フラッシュ起動
        act(s, "p1", { type: "attack", instanceId: dummy.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS53-X09-e2" })
        assert(gw.cores === 3, `X09 Q23139: 転神コスト3支払い後コア3（実測${gw.cores}）`)
        assert(gw.tenshin !== undefined && gw.tenshin.bp === 3000, "X09 Q23139: BP3000で転神状態")
        // 前のバトルを流してラクシュミーでアタック
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        // 手札をWBSのみにしておく（ドローした1枚かWBSを捨てるが、ここではWBSだけになるようデッキトップもWBSに）
        s.players.p1.hand = [WBS_CARD]
        s.players.p1.deck = [WBS_CARD, RED_VANILLA]
        act(s, "p1", { type: "attack", instanceId: gw.instanceId })
        assert(s.players.p1.trashCards.includes(WBS_CARD), "X09 Q23139: 転神アタック時で1ドロー1破棄")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppC6.instanceId), "X09 Q23140: WBS破棄で神域が誘発しコスト6以下を破壊")
    }
}

// ============================================================
// 8. F53B-9：ライフが増える全経路の網羅テスト（対話：置き換える／増やす）
// ============================================================
function testF53B9AllLifeGainPaths(): void {
    // (a) placeCores（リザーブ→ライフ2個＋後続 if(last)）：置き換えたらコア不移動・2個でも置換1回・後続不発／辞退でライフ+2
    for (const replace of [true, false]) {
        const s = setup("attack")
        s.interactiveTargets = true
        const x05 = putOnField(s, "p1", "BS53-X05", 3) // Lv3
        s.players.p1.life = 3
        s.players.p1.reserve = 4
        s.players.p1.hand = []
        s.players.p1.deck = [RED_VANILLA, RED_VANILLA]
        s.players.p2.life = 5
        resolveAction(s, "p1", x05, {
            type: "placeCores",
            from: "reserve",
            to: "life",
            count: 2,
            andThen: { type: "draw", count: 1 },
        })
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("自分のライフが増えるかわりに"), `F53B-9 placeCores(${replace}): 置換確認が出る`)
        assert(s.pendingChoice?.sourceCardId === "BS53-X05" && s.pendingChoice?.effectDefId === "BS53-X05-e3", `F53B-9 placeCores(${replace}): sourceCardId/effectDefId が設定される`)
        act(s, "p1", replace ? { type: "resolveChoice", option: "置き換える" } : { type: "resolveChoice" })
        if (replace) {
            assert(s.players.p1.life === 3, `F53B-9 placeCores(置換): ライフは増えない（${s.players.p1.life}）`)
            assert(s.players.p1.reserve === 4, `F53B-9 placeCores(置換): 元のリザーブコアは動かない（${s.players.p1.reserve}）`)
            assert(s.players.p2.life === 4 && s.players.p2.trashCores === 1, "F53B-9 placeCores(置換): 2個増でも相手ライフ1個のみトラッシュへ")
            assert(s.players.p1.hand.length === 0, "F53B-9 placeCores(置換): ライフが増えていないので後続の「そうしたとき」は発火しない")
        } else {
            assert(s.players.p1.life === 5, `F53B-9 placeCores(増やす): ライフ+2（${s.players.p1.life}）`)
            assert(s.players.p1.reserve === 2, `F53B-9 placeCores(増やす): リザーブから2個移動（${s.players.p1.reserve}）`)
            assert(s.players.p2.life === 5, "F53B-9 placeCores(増やす): 相手ライフは減らない")
            assert(s.players.p1.hand.length === 1, "F53B-9 placeCores(増やす): 後続の「そうしたとき」が発火する")
        }
    }

    // (b) placeCoresGather（複数取り元 reserve+trash → life 2個）：置き換える／増やす
    for (const replace of [true, false]) {
        const s = setup("attack")
        s.interactiveTargets = true
        const x05 = putOnField(s, "p1", "BS53-X05", 3)
        s.players.p1.life = 3
        s.players.p1.reserve = 1
        s.players.p1.trashCores = 1
        s.players.p2.life = 5
        resolveAction(s, "p1", x05, { type: "placeCores", from: ["reserve", "trash"], to: "life", count: 2 })
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("自分のライフが増えるかわりに"), `F53B-9 placeCoresGather(${replace}): 置換確認が出る`)
        act(s, "p1", replace ? { type: "resolveChoice", option: "置き換える" } : { type: "resolveChoice" })
        while (!replace && s.pendingChoice?.kind === "option") {
            act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
        }
        if (replace) {
            assert(s.players.p1.life === 3 && s.players.p1.reserve === 1 && s.players.p1.trashCores === 1, "F53B-9 placeCoresGather(置換): ライフ増えず元コア不移動")
            assert(s.players.p2.life === 4 && s.players.p2.trashCores === 1, "F53B-9 placeCoresGather(置換): 相手ライフ1個トラッシュへ")
        } else {
            assert(s.players.p1.life === 5 && s.players.p1.reserve === 0 && s.players.p1.trashCores === 0, "F53B-9 placeCoresGather(増やす): ライフ+2・取り元から移動")
            assert(s.players.p2.life === 5, "F53B-9 placeCoresGather(増やす): 相手ライフは減らない")
        }
    }

    // (c) removeCores（to:"life"・自分のスピリットからライフへ）：置き換える／増やす
    for (const replace of [true, false]) {
        const s = setup("attack")
        s.interactiveTargets = true
        putOnField(s, "p1", "BS53-X05", 3)
        const sp = putOnField(s, "p1", RED_VANILLA, 3)
        s.players.p1.life = 3
        s.players.p2.life = 5
        resolveAction(s, "p1", sp, { type: "removeCores", side: "own", from: ["spirit"], target: "self", to: "life", count: 1 })
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("自分のライフが増えるかわりに"), `F53B-9 removeCores(${replace}): 置換確認が出る`)
        act(s, "p1", replace ? { type: "resolveChoice", option: "置き換える" } : { type: "resolveChoice" })
        if (replace) {
            assert(s.players.p1.life === 3 && sp.cores === 3, "F53B-9 removeCores(置換): ライフ増えずスピリットのコアも不移動")
            assert(s.players.p2.life === 4 && s.players.p2.trashCores === 1, "F53B-9 removeCores(置換): 相手ライフ1個トラッシュへ")
        } else {
            assert(s.players.p1.life === 4 && sp.cores === 2, "F53B-9 removeCores(増やす): 元のスピリット(self)から1個ライフへ移動")
            assert(s.players.p2.life === 5, "F53B-9 removeCores(増やす): 相手ライフは減らない")
        }
    }

    // (d) 【封印】applyFuuin（soulCore.ts・[ソウルコア]をライフに置く）：置き換える／増やす
    for (const replace of [true, false]) {
        const s = setup("attack")
        s.interactiveTargets = true
        putOnField(s, "p1", "BS53-X05", 3)
        const sp = putOnField(s, "p1", RED_VANILLA, 2)
        s.players.p1.soulCore = { zone: "instance", instanceId: sp.instanceId }
        sp.soulCoreOn = true
        s.players.p1.life = 3
        s.players.p2.life = 5
        resolveAction(s, "p1", sp, { type: "moveSoulCore", to: "life" })
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("自分のライフが増えるかわりに"), `F53B-9 封印(${replace}): 置換確認が出る`)
        act(s, "p1", replace ? { type: "resolveChoice", option: "置き換える" } : { type: "resolveChoice" })
        if (replace) {
            assert(s.players.p1.life === 3, "F53B-9 封印(置換): ライフは増えない")
            assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === sp.instanceId && sp.cores === 2, "F53B-9 封印(置換): ソウルコアは元のスピリットに残る")
            assert(s.players.p2.life === 4 && s.players.p2.trashCores === 1, "F53B-9 封印(置換): 相手ライフ1個トラッシュへ")
        } else {
            assert(s.players.p1.life === 4 && (s.players.p1.soulCore as { zone: string } | null)?.zone === "life" && sp.cores === 1, "F53B-9 封印(増やす): ソウルコアがライフへ移りライフ+1")
            assert(s.players.p2.life === 5, "F53B-9 封印(増やす): 相手ライフは減らない")
        }
    }

    // (e1) reviveCostHelpers: cost.voidOneToLife（BS44-052-2）：Q8213と同様に置換しても場に残れる／辞退でライフ+1して場に残る
    for (const replace of [true, false]) {
        const s = setup("attack")
        s.interactiveTargets = true
        putOnField(s, "p1", "BS53-X05", 3)
        const sp = putOnField(s, "p1", "BS44-052", 3) // Lv3
        const oppSp = putOnField(s, "p2", RED_VANILLA, 1)
        s.players.p1.life = 3
        s.players.p2.life = 5
        resolveAction(s, "p2", oppSp, { type: "destroy", count: 1 })
        if (s.pendingChoice?.pid === "p2") {
            act(s, "p2", { type: "resolveChoice", instanceId: sp.instanceId })
        }
        if (s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option" && !s.pendingChoice.prompt.includes("自分のライフが増えるかわりに")) {
            act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
        }
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("自分のライフが増えるかわりに"), `F53B-9 voidOneToLife(${replace}): 置換確認が出る`)
        act(s, "p1", replace ? { type: "resolveChoice", option: "置き換える" } : { type: "resolveChoice" })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), `F53B-9 voidOneToLife(${replace}): 場に残る（Q8213）`)
        if (replace) {
            assert(s.players.p1.life === 3 && s.players.p2.life === 4 && s.players.p2.trashCores === 1, "F53B-9 voidOneToLife(置換): ライフ増えず相手ライフ1個トラッシュへ")
        } else {
            assert(s.players.p1.life === 4 && s.players.p2.life === 5, "F53B-9 voidOneToLife(増やす): ライフ+1・相手ライフ不変")
        }
    }

    // (e2) reviveCostHelpers: cost.trashNonSoulOneToLife（BS46-018-2）：置換時はトラッシュコア不移動で場に残る／辞退でトラッシュ→ライフ+1
    for (const replace of [true, false]) {
        const s = setup("attack")
        s.interactiveTargets = true
        putOnField(s, "p1", "BS53-X05", 3)
        const sp = putOnField(s, "p1", "BS46-018", 2) // Lv2
        const oppSp = putOnField(s, "p2", RED_VANILLA, 1)
        s.players.p1.life = 3
        s.players.p1.trashCores = 2
        s.players.p2.life = 5
        resolveAction(s, "p2", oppSp, { type: "destroy", count: 1 })
        if (s.pendingChoice?.pid === "p2") {
            act(s, "p2", { type: "resolveChoice", instanceId: sp.instanceId })
        }
        if (s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option" && !s.pendingChoice.prompt.includes("自分のライフが増えるかわりに")) {
            act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
        }
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("自分のライフが増えるかわりに"), `F53B-9 trashNonSoulOneToLife(${replace}): 置換確認が出る`)
        act(s, "p1", replace ? { type: "resolveChoice", option: "置き換える" } : { type: "resolveChoice" })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), `F53B-9 trashNonSoulOneToLife(${replace}): 場に残る（Q8213）`)
        if (replace) {
            assert(s.players.p1.life === 3 && s.players.p1.trashCores === 2, "F53B-9 trashNonSoulOneToLife(置換): ライフ増えずトラッシュコア不移動")
            assert(s.players.p2.life === 4 && s.players.p2.trashCores === 1, "F53B-9 trashNonSoulOneToLife(置換): 相手ライフ1個トラッシュへ")
        } else {
            assert(s.players.p1.life === 4 && s.players.p1.trashCores === 1 && s.players.p2.life === 5, "F53B-9 trashNonSoulOneToLife(増やす): トラッシュ-1・ライフ+1")
        }
    }

    // (f) coreStepControl: gainCoreStepCores（BS19-092 菓子の森の宴）：置き換える／増やす
    for (const replace of [true, false]) {
        const s = setup("attack") // BS53-X05 の phaseTurn 条件を満たす場面で gainCoreStepCores を直接検証
        s.interactiveTargets = true
        putOnField(s, "p1", "BS53-X05", 3)
        putNexus(s, "p1", "BS19-092", 3) // Lv2: ライフ2以下の間コアステップの1個をライフに置く
        s.players.p1.life = 2
        s.players.p2.life = 5
        gainCoreStepCores(s, "p1")
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("自分のライフが増えるかわりに"), `F53B-9 coreStepToLife(${replace}): 置換確認が出る`)
        act(s, "p1", replace ? { type: "resolveChoice", option: "置き換える" } : { type: "resolveChoice" })
        if (replace) {
            assert(s.players.p1.life === 2 && s.players.p2.life === 4 && s.players.p2.trashCores === 1, "F53B-9 coreStepToLife(置換): ライフ増えず相手ライフ1個トラッシュへ")
        } else {
            assert(s.players.p1.life === 3 && s.players.p2.life === 5, "F53B-9 coreStepToLife(増やす): ライフ+1・相手ライフ不変")
        }
    }

    // (g) 対象外の確認：同時入れ替え（swapLifeSoulCoreWithSelfCore / 【謎封印】）はライフ増加ではないため確認待ちが出ない
    {
        const s = setup("attack")
        s.interactiveTargets = true
        putOnField(s, "p1", "BS53-X05", 3)
        const sp = putOnField(s, "p1", RED_VANILLA, 2)
        s.players.p1.life = 4
        s.players.p1.soulCore = { zone: "life" }
        s.players.p2.life = 5
        resolveAction(s, "p1", sp, { type: "swapLifeSoulCoreWithSelfCore" })
        assert(s.pendingChoice === null, "F53B-9 対象外(swapLifeSoulCoreWithSelfCore): 同時入れ替えでは置換確認が出ない")
        assert(s.players.p1.life === 4 && s.players.p2.life === 5, "F53B-9 対象外(swapLifeSoulCoreWithSelfCore): ライフ数不変")

        s.players.p1.soulCore = { zone: "reserve" }
        delete sp.soulCoreOn
        s.players.p1.reserve = 2
        resolveAction(s, "p1", sp, { type: "swapReserveSoulCoreWithLifeCore" })
        assert(s.pendingChoice === null, "F53B-9 対象外(謎封印): 同時入れ替えでは置換確認が出ない")
        assert(s.players.p1.life === 4 && s.players.p2.life === 5, "F53B-9 対象外(謎封印): ライフ数不変")
    }
}

testX02()
testX03()
testX05()
testX06()
testX07()
testX08()
testX09()
testF53B9AllLifeGainPaths()
console.log("part2430: OK")
