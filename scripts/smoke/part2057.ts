// smoke パート2057（BSC32残り4枚：003コガネヒメ／007カンクウ／034敗者必滅／039いけいけスピリットやってちょーだい。docs/design/SDBSC47_PLAN_basic.md）
import { act, assert, createGame, createInstance, currentLevel, declareBlock, destroyNexus, destroySpirit, effectiveBp, getCard, handleAction, refreshLevelAsOverrides, refreshSpirit, resolveAction, runTurnStart, spiritHasKeyword, viewFor } from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { summonCostAllOptions, summonCostAllPayment } from "../../shared/rules/summonCostAll"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { timedEffectComboError } from "../../server/src/logic/actions/timedEffect"

// smoke パート2057（BSC32-003［五穀豊穣］コガネヒメ：003-1 コア除去不可／003-2 重疲労置換／003-3 相手疲労で効果を受けない。docs/design/SDBSC47_PLAN_basic.md・BSC32_QA.md Q12218〜Q12229）
{
    const KOGANE = "BSC32-003" // ［五穀豊穣］コガネヒメ（緑・スピリット・コスト5・Lv2コア3・Lv3コア5）
    const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
    const HEAVY_GREEN = "BS12-030" // 機人フォルセティ（白・スピリット・Lv1【重装甲：紫/緑】）
    const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）

    console.log("=== 前提: カードの機械確認 ===")
    {
        assert(getCard(KOGANE).name === "［五穀豊穣］コガネヒメ" && getCard(KOGANE).type === "spirit" && getCard(KOGANE).cost === 5, "BSC32-003 はコスト5の緑スピリット")
        assert(getCard(KOGANE).colors.includes("green"), "BSC32-003 は緑")
        assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "BS01-002 はスピリット")
        assert(getCard(HEAVY_GREEN).name === "機人フォルセティ" && getCard(HEAVY_GREEN).type === "spirit", "BS12-030 はスピリット")
        assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus", "BS01-098 はネクサス")
    }

    function game(seed: string, interactive = false): GameState {
        const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
        s.interactiveTargets = interactive
        runTurnStart(s)
        s.turn = 3
        s.players.p1.reserve = 12
        s.players.p2.reserve = 12
        s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
        s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
        return s
    }

    function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
        const inst = createInstance(cardId, s.turn, cores)
        inst.isRested = rested
        s.players[pid].field.spirits.push(inst)
        refreshLevelAsOverrides(s)
        return inst
    }

    console.log("=== 003-1: 相手は疲労状態のスピリットすべての[ソウルコア]以外のコアを取り除けない ===")
    {
        // 動く：相手（p2）の効果では、両陣営の疲労状態スピリットのコアを取り除けない（Q12218・Q12219）
        const s = game("003-1-effect")
        put(s, "p1", KOGANE, 1) // Lv1
        const ownRested = put(s, "p1", VANILLA, 3, true)
        const foeRested = put(s, "p2", VANILLA, 3, true)
        foeRested.heavyRested = true
        const foe = put(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", foe, { type: "removeCores", from: ["spirit"], count: 1, to: "trash", side: "any" }, ownRested.instanceId, ["red"], "spirit", undefined, undefined, foe.cardId)
        assert(ownRested.cores === 3, "相手の効果では疲労状態の自分のスピリットのコアを取り除けない")
        resolveAction(s, "p2", foe, { type: "removeCores", from: ["spirit"], count: 1, to: "trash", side: "any" }, foeRested.instanceId, ["red"], "spirit", undefined, undefined, foe.cardId)
        assert(foeRested.cores === 3, "相手の効果では重疲労状態の相手自身のスピリットのコアも取り除けない")
        // 動かない：発生源の持ち主（p1）自身の効果では取り除ける
        resolveAction(s, "p1", null, { type: "removeCores", from: ["spirit"], count: 1, to: "trash", side: "any" }, foeRested.instanceId, ["green"], "spirit")
        assert(foeRested.cores === 2, "発生源の持ち主自身は疲労状態のスピリットのコアを取り除ける")
    }
    {
        // 動く：メインステップのコア移動・コスト支払いも止まる（Q12220）。動かない：回復状態・【重装甲：緑】持ちは取り除ける（Q12221）
        const s = game("003-1-main")
        put(s, "p1", KOGANE, 1)
        s.turnPlayer = "p2"
        s.phase = "main"
        const foeRested = put(s, "p2", VANILLA, 3, true)
        assert(act(s, "p2", { type: "moveCore", instanceId: foeRested.instanceId, direction: "remove" }) !== null, "メインステップで疲労状態のスピリットのコアを戻せない")
        assert(foeRested.cores === 3, "コアは減っていない")
        s.players.p2.hand = [VANILLA]
        assert(
            act(s, "p2", { type: "summon", handIndex: 0, paySources: [{ instanceId: foeRested.instanceId, count: 1 }] }) !== null,
            "疲労状態のスピリットのコアをコスト支払いに使えない",
        )
        const foeRefreshed = put(s, "p2", VANILLA, 3)
        assert(act(s, "p2", { type: "moveCore", instanceId: foeRefreshed.instanceId, direction: "remove" }) === null, "回復状態のスピリットのコアは戻せる")
        const foeHeavy = put(s, "p2", HEAVY_GREEN, 3, true)
        assert(act(s, "p2", { type: "moveCore", instanceId: foeHeavy.instanceId, direction: "remove" }) === null, "【重装甲：緑】を持つ疲労状態のスピリットのコアは取り除ける")
        assert(foeHeavy.cores === 2, "【重装甲：緑】持ちのコアが1個減る")
    }
    {
        // 動く：[ソウルコア]との入れ替えで疲労状態のスピリットの通常コアを取り除けない（Q12222）
        // 動かない：[ソウルコア]自体は対象外なので、疲労状態のスピリット上の[ソウルコア]は交換できる
        const s = game("003-1-soul")
        put(s, "p1", KOGANE, 1)
        s.turnPlayer = "p2"
        s.phase = "main"
        const soulHost = put(s, "p2", VANILLA, 2)
        const rested = put(s, "p2", VANILLA, 2, true)
        s.players.p2.soulCore = { zone: "instance", instanceId: soulHost.instanceId }
        soulHost.soulCoreOn = true
        assert(act(s, "p2", { type: "swapSoulCore", fromInstanceId: soulHost.instanceId, toInstanceId: rested.instanceId }) !== null, "疲労状態のスピリットの通常コアとは[ソウルコア]を入れ替えられない")
        delete soulHost.soulCoreOn
        s.players.p2.soulCore = { zone: "instance", instanceId: rested.instanceId }
        rested.soulCoreOn = true
        assert(act(s, "p2", { type: "swapSoulCore", fromInstanceId: rested.instanceId, toInstanceId: soulHost.instanceId }) === null, "[ソウルコア]自体は疲労状態のスピリットからでも交換できる")
    }
    {
        // 動かない：破壊された疲労状態スピリットのコアは通常どおりリザーブへ行く（Q12223）
        const s = game("003-1-destroyed")
        put(s, "p1", KOGANE, 1)
        const foeRested = put(s, "p2", VANILLA, 3, true)
        const reserveBefore = s.players.p2.reserve
        resolveAction(s, "p1", null, { type: "destroy", count: 1 }, foeRested.instanceId, ["green"], "spirit")
        assert(!s.players.p2.field.spirits.some((i) => i.instanceId === foeRested.instanceId), "疲労状態のスピリットは破壊される")
        assert(s.players.p2.reserve === reserveBefore + 3, "破壊されたスピリットのコア3個はリザーブへ行く")
    }

    console.log("=== 003-2: 自分の効果で疲労する相手のスピリットすべてを重疲労させる ===")
    {
        // 動く：Lv2で自分の効果により疲労した相手は重疲労し、1回の回復で疲労状態になる
        const s = game("003-2-heavy")
        put(s, "p1", KOGANE, 3) // Lv2
        const foe = put(s, "p2", VANILLA, 1)
        resolveAction(s, "p1", null, { type: "exhaust", count: 1 }, foe.instanceId, ["green"], "spirit")
        assert(foe.isRested === true && foe.heavyRested === true, "自分の効果で疲労した相手のスピリットは重疲労する")
        refreshSpirit(s, "p2", foe)
        assert(foe.isRested === true && foe.heavyRested !== true, "1回の回復で疲労状態になる")
    }
    {
        // 動かない：Lv1では重疲労しない／すでに疲労状態のものは重疲労しない（Q12224）
        const s = game("003-2-lv1")
        put(s, "p1", KOGANE, 1) // Lv1
        const foe = put(s, "p2", VANILLA, 1)
        resolveAction(s, "p1", null, { type: "exhaust", count: 1 }, foe.instanceId, ["green"], "spirit")
        assert(foe.isRested === true && foe.heavyRested !== true, "Lv1では通常の疲労になる")
        const s2 = game("003-2-rested")
        put(s2, "p1", KOGANE, 3)
        const foeRested = put(s2, "p2", VANILLA, 1, true)
        resolveAction(s2, "p1", null, { type: "exhaust", count: 1 }, foeRested.instanceId, ["green"], "spirit")
        assert(foeRested.heavyRested !== true, "すでに疲労状態の相手は疲労させる効果で重疲労しない")
    }
    {
        // 動かない：【重装甲：緑】持ちを緑以外の自分の効果で疲労させても重疲労しない（Q12225）
        const s = game("003-2-armor")
        put(s, "p1", KOGANE, 3)
        const foeHeavy = put(s, "p2", HEAVY_GREEN, 1)
        resolveAction(s, "p1", null, { type: "exhaust", count: 1 }, foeHeavy.instanceId, ["red"], "magic")
        assert(foeHeavy.isRested === true && foeHeavy.heavyRested !== true, "【重装甲：緑】持ちは緑以外の効果で疲労しても重疲労しない")
    }
    {
        // 動かない：ブロックした相手は重疲労しない（Q12228）
        const s = game("003-2-block")
        put(s, "p1", KOGANE, 3)
        const attacker = put(s, "p1", VANILLA, 1)
        const blocker = put(s, "p2", VANILLA, 1)
        s.turnPlayer = "p1"
        s.phase = "attack"
        assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言できる")
        assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック宣言できる")
        assert(blocker.isRested === true && blocker.heavyRested !== true, "ブロックした相手は重疲労しない")
    }

    console.log("=== 003-3: 相手のスピリット/マジックの効果の対象になるとき、相手のスピリット1体を疲労させて受けない ===")
    {
        // 動く（非対話・スピリットの効果）：相手のスピリット1体を重疲労させて破壊を受けない（Q12229）
        const s = game("003-3-spirit")
        const kogane = put(s, "p1", KOGANE, 5) // Lv3
        const foe = put(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", foe, { type: "destroy", count: 1 }, kogane.instanceId, ["red"], "spirit", undefined, undefined, foe.cardId)
        assert(s.players.p1.field.spirits.some((i) => i.instanceId === kogane.instanceId), "相手のスピリットを疲労させて破壊を受けない")
        assert(foe.isRested === true && foe.heavyRested === true, "疲労させた相手は重疲労する")
    }
    {
        // 動く（非対話・マジックの効果）
        const s = game("003-3-magic")
        const kogane = put(s, "p1", KOGANE, 5)
        const foe = put(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, kogane.instanceId, ["red"], "magic")
        assert(s.players.p1.field.spirits.some((i) => i.instanceId === kogane.instanceId), "マジックの効果でも相手を疲労させて受けない")
        assert(foe.heavyRested === true, "マジックの効果でも疲労させた相手は重疲労する")
    }
    {
        // 動かない：相手のネクサスの効果では発揮しない
        const s = game("003-3-nexus")
        const kogane = put(s, "p1", KOGANE, 5)
        const foe = put(s, "p2", VANILLA, 1)
        const nexusInst = createInstance(NEXUS, s.turn, 0)
        s.players.p2.field.nexuses.push(nexusInst)
        resolveAction(s, "p2", nexusInst, { type: "destroy", count: 1 }, kogane.instanceId, ["red"], "nexus", undefined, undefined, nexusInst.cardId)
        assert(!s.players.p1.field.spirits.some((i) => i.instanceId === kogane.instanceId), "ネクサスの効果では受けないことはできず破壊される")
        assert(foe.isRested === false, "ネクサスの効果では相手を疲労させない")
    }
    {
        // 動かない：同名しかいない／疲労させられる相手がいない／Lv2では受けないことはできない
        const sSame = game("003-3-same-name")
        const koganeSame = put(sSame, "p1", KOGANE, 5)
        const foeSame = put(sSame, "p2", KOGANE, 5)
        resolveAction(sSame, "p2", foeSame, { type: "destroy", count: 1 }, koganeSame.instanceId, ["green"], "spirit", undefined, undefined, foeSame.cardId)
        assert(!sSame.players.p1.field.spirits.some((i) => i.instanceId === koganeSame.instanceId), "同名の相手しかいなければ破壊される")
        assert(foeSame.isRested === false, "同名の相手は疲労させられない")

        const sRested = game("003-3-rested")
        const koganeRested = put(sRested, "p1", KOGANE, 5)
        const foeRested = put(sRested, "p2", VANILLA, 1, true)
        resolveAction(sRested, "p2", foeRested, { type: "destroy", count: 1 }, koganeRested.instanceId, ["red"], "spirit", undefined, undefined, foeRested.cardId)
        assert(!sRested.players.p1.field.spirits.some((i) => i.instanceId === koganeRested.instanceId), "疲労状態の相手しかいなければ破壊される")
        assert(foeRested.heavyRested !== true, "疲労状態の相手は重疲労させられない")

        const sLv2 = game("003-3-lv2")
        const koganeLv2 = put(sLv2, "p1", KOGANE, 3) // Lv2
        const foeLv2 = put(sLv2, "p2", VANILLA, 1)
        resolveAction(sLv2, "p2", foeLv2, { type: "destroy", count: 1 }, koganeLv2.instanceId, ["red"], "spirit", undefined, undefined, foeLv2.cardId)
        assert(!sLv2.players.p1.field.spirits.some((i) => i.instanceId === koganeLv2.instanceId), "Lv2では発揮せず破壊される")
    }
    {
        // 動かない：【重装甲：緑】持ちしかいなければ、その相手を疲労させて受けることはできない
        const s = game("003-3-armor")
        const kogane = put(s, "p1", KOGANE, 5)
        const foeHeavy = put(s, "p2", HEAVY_GREEN, 1)
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, kogane.instanceId, ["red"], "magic")
        assert(!s.players.p1.field.spirits.some((i) => i.instanceId === kogane.instanceId), "【重装甲：緑】持ちしかいなければ破壊される")
        assert(foeHeavy.isRested === false, "【重装甲：緑】持ちは疲労させられない")
    }
    {
        // 動く（対話あり）：疲労させる相手を選んで再開し、破壊を受けない
        const s = game("003-3-interactive", true)
        const kogane = put(s, "p1", KOGANE, 5)
        const foeA = put(s, "p2", VANILLA, 1)
        const foeB = put(s, "p2", HEAVY_GREEN, 1)
        resolveAction(s, "p2", foeA, { type: "destroy", count: 1 }, kogane.instanceId, ["red"], "spirit", undefined, undefined, foeA.cardId)
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "対話：疲労させる相手の選択肢が立つ")
        assert(s.pendingChoice?.pid === "p1", "対話：選ぶのは守る側（p1）")
        assert(s.pendingChoice?.options?.includes("効果を受ける") === true, "対話：効果を受ける選択肢もある")
        assert(s.pendingChoice?.options?.some((o) => o.includes("機人フォルセティ")) !== true, "対話：【重装甲：緑】持ちは候補に出ない")
        assert(s.pendingChoice?.optionCards?.length === s.pendingChoice?.options?.length && s.pendingChoice?.optionCards?.[0]?.cardId === foeA.cardId && s.pendingChoice?.optionCards?.[0]?.zone === "field", "対話：候補のカードが optionCards で届く（カード名だけの選択肢にしない）")
        handleAction(s, "p1", { type: "resolveChoice", option: "疲労させる：ロクケラトプス" })
        assert(s.pendingChoice === null, "対話：再開が完了する")
        assert(s.players.p1.field.spirits.some((i) => i.instanceId === kogane.instanceId), "対話：選んだ相手を疲労させて破壊を受けない")
        assert(foeA.heavyRested === true && foeB.isRested === false, "対話：選んだ相手だけが重疲労する")
    }
    {
        // 対話あり・効果を受けるを選ぶ：相手を疲労させず破壊される
        const s = game("003-3-interactive-skip", true)
        const kogane = put(s, "p1", KOGANE, 5)
        const foe = put(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", foe, { type: "destroy", count: 1 }, kogane.instanceId, ["red"], "spirit", undefined, undefined, foe.cardId)
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "対話（受け入れる）：確認が立つ")
        handleAction(s, "p1", { type: "resolveChoice", option: "効果を受ける" })
        assert(!s.players.p1.field.spirits.some((i) => i.instanceId === kogane.instanceId), "対話（受け入れる）：破壊される")
        assert(foe.isRested === false, "対話（受け入れる）：相手は疲労しない")
    }

    console.log("すべてのチェックに合格しました 🎉（part2057）")
}

// smoke パート2057（BSC32-007 南海の守護者カンクウ：F47-33「1コストで召喚コストすべてを支払う」）
{
    const KANKUU = "BSC32-007" // 南海の守護者カンクウ（青/白・コスト3）
    const LINK = "P17-17" // 南海の守護神リンクウ（青・コスト6・軽減白2青3）
    const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
    const PEN = "BS10-044" // 森の妖精ペンタン（黄・コスト2・バニラ）
    const DRAW = "BS19-014" // ダーク・ソードール（紫・コスト3。召喚時：1枚ドロー）
    const RED_DESTROY = "BS20-005" // クイックサンド・ドラゴン（赤・コスト4。召喚時：BP4000以下を破壊）
    const SURCHARGE = "BS22-072" // アトライア海帝国（ネクサス。Lv2：相手メイン、コスト6・7のスピリット召喚に+3）

    console.log("=== 前提: カードの機械確認 ===")
    {
        const k = getCard(KANKUU)
        assert(k.name === "南海の守護者カンクウ" && k.type === "spirit" && k.cost === 3, "カンクウはコスト3のスピリット")
        assert(k.colors.includes("blue") && k.colors.includes("white"), "Q12238：カンクウは青と白（手札・トラッシュでも同じデータ）")
        assert(getCard(LINK).name === "南海の守護神リンクウ" && getCard(LINK).cost === 6, "リンクウはコスト6")
        assert(getCard(LINK).effects.some((e) => e.kind === "summonEffectTakeover"), "リンクウは自身の効果で手札から召喚できる")
        assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(PEN).name === "森の妖精ペンタン", "名前の違うカード2種")
        assert(getCard(DRAW).name === "ダーク・ソードール" && getCard(RED_DESTROY).name === "クイックサンド・ドラゴン", "召喚時効果持ち2種")
        assert(getCard(SURCHARGE).name === "アトライア海帝国" && getCard(SURCHARGE).type === "nexus", "割増ネクサス")
        assert(k.effects.some((e) => e.kind === "summonCostAllFor"), "007-2 の効果エントリがある")
    }

    function game(seed: string, interactive = true): GameState {
        const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
        s.interactiveTargets = interactive
        runTurnStart(s)
        s.turn = 3
        s.turnPlayer = "p1"
        s.phase = "main"
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            const p = s.players[pid]
            p.reserve = 14
            p.hand = []
            p.deck = Array.from({ length: 40 }, () => VANILLA)
            p.trashCards = []
        }
        return s
    }

    function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
        const inst = createInstance(cardId, s.turn, cores)
        const f = s.players[pid].field
        ;(getCard(cardId).type === "nexus" ? f.nexuses : f.spirits).push(inst)
        refreshLevelAsOverrides(s)
        return inst
    }

    const find = (s: GameState, pid: PlayerId, cardId: string): CardInstance | undefined => s.players[pid].field.spirits.find((x) => x.cardId === cardId)

    function ok(s: GameState, pid: PlayerId, action: GameAction, label: string): void {
        const err = handleAction(s, pid, action)
        assert(err === null, `${label}（${err ?? "ok"}）`)
    }

    // 選択待ちに答える。skip＝何も付けない（発動しない）
    function reply(s: GameState, p?: "skip" | { option: string } | { card: number } | { order: string[] }): void {
        const c = s.pendingChoice!
        const a: Extract<GameAction, { type: "resolveChoice" }> = { type: "resolveChoice" }
        if (p === "skip") {
            // 選ばない
        } else if (p && "option" in p) a.option = p.option
        else if (p && "card" in p) a.cardIndex = p.card
        else if (p && "order" in p) a.order = p.order
        else if (c.orderPick) a.order = [...c.orderPick.keys]
        else if (c.kind === "option") a.option = c.options![0]!
        else if (c.kind === "card") a.cardIndex = c.cardIndices![0]!
        else a.instanceId = c.candidates[0]!
        const err = handleAction(s, c.pid, a)
        assert(err === null, `選択「${c.prompt}」に答えられる（${err ?? "ok"}）`)
    }

    function finish(s: GameState): void {
        for (let n = 0; s.pendingChoice && n < 40; n++) reply(s)
        assert(s.pendingChoice === null, "選択待ちが残らない")
    }

    console.log("=== 007-1 召喚時：ドロー→破棄とオープン（破棄はオープンを見る前に決める） ===")
    {
        const s = game("e1-open")
        s.players.p1.hand = [KANKUU, VANILLA, PEN]
        // デッキ上：ドロー1枚（ペンタン）、オープン4枚（リンクウ＋バニラ3枚）
        s.players.p1.deck = [PEN, LINK, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 35 }, () => VANILLA)]
        ok(s, "p1", { type: "summon", handIndex: 0 }, "カンクウを召喚できる")
        // ドロー済みで、破棄の選択待ち。オープンしたカード（リンクウ）はまだ手札に無い＝破棄候補に出ない
        assert(s.players.p1.hand.includes(PEN) && !s.players.p1.hand.includes(LINK), "007-1：先に1枚ドローし、オープン分はまだ見えていない")
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "007-1：手札1枚の破棄を選ぶ")
        const discardAt = s.players.p1.hand.indexOf(VANILLA)
        reply(s, { card: discardAt })
        assert(s.players.p1.trashCards.includes(VANILLA), "007-1：選んだ手札を破棄した")
        // オープンの任意確認
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "007-1：デッキ上4枚のオープンは任意（確認が出る）")
        reply(s)
        // 候補はリンクウ1枚だけなので自動で手札に加わり、残り3枚の戻す順番を選ぶ
        assert(s.players.p1.hand.includes(LINK) && s.revealedCards?.cardIds.length === 3, "007-1：オープンした4枚からリンクウを手札に加えた")
        assert(s.pendingChoice?.orderPick !== undefined, "007-1：残りをデッキの下に戻す順番を選ぶ")
        finish(s)
        assert(s.players.p1.hand.includes(LINK), "007-1：リンクウを手札に加えた")
        assert(s.players.p1.deck.length === 38, `007-1：残り3枚はデッキの下へ戻る（デッキ${s.players.p1.deck.length}枚）`)
        assert(find(s, "p1", KANKUU) !== undefined, "007-1：カンクウは場にいる")
    }
    {
        // オープンを断る：ドローと破棄だけ
        const s = game("e1-decline")
        s.players.p1.hand = [KANKUU, VANILLA]
        s.players.p1.deck = [PEN, LINK, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 35 }, () => VANILLA)]
        ok(s, "p1", { type: "summon", handIndex: 0 }, "カンクウを召喚できる")
        reply(s, { card: s.players.p1.hand.indexOf(VANILLA) })
        reply(s, "skip")
        assert(s.pendingChoice === null && !s.players.p1.hand.includes(LINK) && s.players.p1.deck[0] === LINK, "007-1：オープンを断ればデッキはそのまま")
        assert(s.players.p1.hand.includes(PEN) && s.players.p1.trashCards.includes(VANILLA), "007-1：断ってもドローと破棄は済んでいる")
    }

    console.log("=== 007-2 通常召喚：1コストで召喚コストすべて（任意選択） ===")
    {
        // カンクウ（青シンボル）で通常はコスト6-1=5。リザーブ2（1＋維持1）では通常召喚できないが、1コスト払いならできる
        const s = game("e2-normal")
        put(s, "p1", KANKUU, 1)
        s.players.p1.hand = [LINK]
        s.players.p1.reserve = 2
        const opts = handUsageOptions(s, "p1", 0)
        const all = opts.find((o) => o.action.type === "summon" && o.action.payAllCost === 1)
        assert(all !== undefined && all.usable && all.cost === 1, "007-2：画面の選択肢に「1コストで召喚コストすべて」が出て、使える")
        assert(opts.some((o) => o.action.type === "summon" && o.action.payAllCost === undefined && !o.usable), "007-2：通常の召喚はコスト不足で使えない")
        assert(summonCostAllPayment(s, "p1", getCard(LINK), 1) === 1, "007-2：共通計算が1を返す")
        assert(summonCostAllOptions(s, "p1", getCard(VANILLA)).length === 0, "007-2：名前が違うカードには出ない")
        ok(s, "p1", { type: "summon", handIndex: 0, payAllCost: 1 }, "007-2：1コスト払いを選んでリンクウを召喚できる")
        assert(find(s, "p1", LINK) !== undefined && s.players.p1.reserve === 0 && s.players.p1.trashCores === 1, `007-2：支払いは1＋維持1だけ（reserve=${s.players.p1.reserve} trash=${s.players.p1.trashCores}）`)
    }
    {
        // 選ばない：通常コスト（6-青1=5）を払う
        const s = game("e2-decline")
        put(s, "p1", KANKUU, 1)
        s.players.p1.hand = [LINK]
        s.players.p1.reserve = 10
        ok(s, "p1", { type: "summon", handIndex: 0 }, "007-2：通常の支払いでも召喚できる")
        assert(find(s, "p1", LINK) !== undefined && s.players.p1.trashCores === 5, `007-2：選ばなければ通常コスト5を払う（trash=${s.players.p1.trashCores}）`)
    }
    {
        // 割増（+3）が乗っても「すべて」は1のまま
        const s = game("e2-surcharge")
        put(s, "p1", KANKUU, 1)
        put(s, "p2", SURCHARGE, 1) // Lv2
        s.players.p1.hand = [LINK]
        s.players.p1.reserve = 2
        ok(s, "p1", { type: "summon", handIndex: 0, payAllCost: 1 }, "007-2：割増があっても1コスト払いで召喚できる")
        assert(find(s, "p1", LINK) !== undefined && s.players.p1.trashCores === 1, "007-2：割増は上乗せされない（支払い1だけ）")
    }
    {
        // 動かない：カンクウがいない／相手のカンクウ／名前違い／1＋維持が払えない
        const none = game("e2-none")
        none.players.p1.hand = [LINK]
        assert(handUsageOptions(none, "p1", 0).every((o) => o.action.type !== "summon" || o.action.payAllCost === undefined), "007-2：カンクウがいなければ選択肢に出ない")
        assert(handleAction(none, "p1", { type: "summon", handIndex: 0, payAllCost: 1 }) !== null, "007-2：カンクウがいなければ1コスト払いは弾かれる")

        const opp = game("e2-opp")
        put(opp, "p2", KANKUU, 1)
        opp.players.p1.hand = [LINK]
        assert(summonCostAllOptions(opp, "p1", getCard(LINK)).length === 0, "007-2：相手のカンクウでは使えない")

        const wrong = game("e2-wrong")
        put(wrong, "p1", KANKUU, 1)
        wrong.players.p1.hand = [VANILLA]
        assert(handleAction(wrong, "p1", { type: "summon", handIndex: 0, payAllCost: 1 }) !== null, "007-2：名前が違うカードは1コスト払いできない")

        const poor = game("e2-poor")
        put(poor, "p1", KANKUU, 1)
        poor.players.p1.hand = [LINK]
        poor.players.p1.reserve = 1 // 1コスト＋維持1が払えない
        const opt = handUsageOptions(poor, "p1", 0).find((o) => o.action.type === "summon" && o.action.payAllCost === 1)
        assert(opt !== undefined && !opt.usable, "007-2：1＋維持が払えなければ選択肢は使えない")
        assert(handleAction(poor, "p1", { type: "summon", handIndex: 0, payAllCost: 1 }) !== null, "007-2：払えなければ召喚できない")
    }
    {
        // AI の合法手にも同じ計算で出る
        const s = game("e2-ai", false)
        put(s, "p1", KANKUU, 1)
        s.players.p1.hand = [LINK]
        s.players.p1.reserve = 2
        const moves = enumerateLegalMoves(s, "p1")
        assert(moves.some((m) => m.action.type === "summon" && m.action.payAllCost === 1), "007-2：AIの合法手に1コスト払いの召喚が出る")
    }

    console.log("=== 007-2 自身の効果召喚（Q12239：リンクウの引き取りでも使える） ===")
    const PAY_ALL = "発動する（1コストで召喚コストすべてを支払う）"
    const PAY_NORMAL = "発動する（通常のコストを支払う）"
    {
        // 両方払える：選択肢が2つ出て、1コスト払いを選ぶ
        const s = game("e2-take-all")
        put(s, "p2", KANKUU, 1)
        s.players.p2.hand = [LINK]
        s.players.p2.reserve = 10
        s.players.p1.hand = [DRAW]
        ok(s, "p1", { type: "summon", handIndex: 0 }, "相手が召喚時ドローのスピリットを召喚できる")
        assert(s.pendingChoice?.summonTakeover !== undefined && s.pendingChoice.pid === "p2", "Q12239：引き取りの確認が出る")
        assert(s.pendingChoice!.options!.includes(PAY_ALL) && s.pendingChoice!.options!.includes(PAY_NORMAL), "Q12239：支払い方を2つから選べる")
        reply(s, { option: PAY_ALL })
        finish(s) // 置くコアの数に答える
        assert(find(s, "p2", LINK) !== undefined && s.players.p2.trashCores === 1, `Q12239：1コスト払いで引き取った（trash=${s.players.p2.trashCores}）`)
        assert(s.players.p2.hand.length === 1 && s.players.p1.hand.length === 0, "Q12239：引き取った側が1枚ドローし、元の側はしない")
    }
    {
        // 通常の支払いを選ぶ（カンクウの青で6-1=5）
        const s = game("e2-take-normal")
        put(s, "p2", KANKUU, 1)
        s.players.p2.hand = [LINK]
        s.players.p2.reserve = 10
        s.players.p1.hand = [DRAW]
        ok(s, "p1", { type: "summon", handIndex: 0 }, "相手が召喚できる")
        reply(s, { option: PAY_NORMAL })
        finish(s)
        assert(find(s, "p2", LINK) !== undefined && s.players.p2.trashCores === 5, `Q12239：通常を選べば5を払う（trash=${s.players.p2.trashCores}）`)
    }
    {
        // 通常は払えないが1＋維持なら払える：1コスト払いだけが出る
        const s = game("e2-take-poor")
        put(s, "p2", KANKUU, 1)
        s.players.p2.hand = [LINK]
        s.players.p2.reserve = 2
        s.players.p1.hand = [DRAW]
        ok(s, "p1", { type: "summon", handIndex: 0 }, "相手が召喚できる")
        assert(s.pendingChoice?.summonTakeover !== undefined, "Q12239：通常コストが払えなくても確認が出る")
        assert(s.pendingChoice!.options!.join() === PAY_ALL, "Q12239：出るのは1コスト払いだけ")
        reply(s, { option: PAY_ALL })
        finish(s)
        assert(find(s, "p2", LINK) !== undefined && s.players.p2.reserve === 0, "Q12239：1＋維持で引き取れた")
    }
    {
        // 断る：元の効果が解決する
        const s = game("e2-take-decline")
        put(s, "p2", KANKUU, 1)
        s.players.p2.hand = [LINK]
        s.players.p1.hand = [DRAW]
        ok(s, "p1", { type: "summon", handIndex: 0 }, "相手が召喚できる")
        reply(s, "skip")
        assert(s.pendingChoice === null && s.players.p1.hand.length === 1 && s.players.p2.hand.join() === LINK, "Q12239：断れば元の効果が解決し、リンクウは手札に残る")
    }
    {
        // カンクウがいなければ従来どおり（通常の支払いだけ・払えなければ聞かない）
        const s = game("e2-take-none")
        s.players.p2.hand = [LINK]
        s.players.p2.reserve = 2
        s.players.p1.hand = [DRAW]
        ok(s, "p1", { type: "summon", handIndex: 0 }, "相手が召喚できる")
        assert(s.pendingChoice === null && s.players.p1.hand.length === 1, "007-2：カンクウが無く通常コストも払えなければ聞かない")
    }

    console.log("=== 007-3 Lv2：相手の効果を受けない／アタック・ブロックできない／シンボルを失う ===")
    {
        const s = game("e3", false)
        const k = put(s, "p1", KANKUU, 2) // Lv2
        assert(instanceSymbolCount(k) === 0, "007-3：Lv2はシンボルを失う")
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: k.instanceId }) !== null, "007-3：Lv2はアタックできない")
        // 相手の召喚時「BP4000以下を破壊」（カンクウLv2はBP2000）を受けない
        s.phase = "main"
        s.turnPlayer = "p2"
        s.players.p2.hand = [RED_DESTROY]
        ok(s, "p2", { type: "summon", handIndex: 0 }, "相手が破壊効果のスピリットを召喚できる")
        assert(find(s, "p1", KANKUU) !== undefined, "007-3：Lv2は相手の効果を受けない")
    }
    {
        // Lv1 は通常どおり（シンボルあり・破壊される）
        const s = game("e3-lv1", false)
        const k = put(s, "p1", KANKUU, 1)
        assert(instanceSymbolCount(k) === 1, "007-3：Lv1はシンボルがある")
        s.turnPlayer = "p2"
        s.players.p2.hand = [RED_DESTROY]
        ok(s, "p2", { type: "summon", handIndex: 0 }, "相手が召喚できる")
        assert(find(s, "p1", KANKUU) === undefined, "007-3：Lv1は相手の破壊効果を受ける")
    }
    {
        // ブロックできない
        const s = game("e3-block", false)
        const at = put(s, "p1", VANILLA, 1)
        const k = put(s, "p2", KANKUU, 2)
        s.phase = "attack"
        ok(s, "p1", { type: "attack", instanceId: at.instanceId }, "アタックできる")
        assert(declareBlock(s, "p2", k.instanceId) !== null, "007-3：Lv2はブロックできない")
    }
}

// smoke パート2057（BSC32-034 敗者必滅：F47-37 消滅/破壊の行き先を除外へ置き換え・
// F47-38 本来のコスト7以上の相手のカードを除外したとき手札の系統：「光導」を
// 軽減すべてを満たしたものとして召喚。Q26193〜Q26197。設計は SDBSC47_PLAN_basic.md 034-1〜2）
{
    const TARGET = "BSC32-034" // 敗者必滅（紫マジック・コスト4）
    const KOUDOU = "BS10-X06" // 天蠍神騎スコル・スピア（青・コスト5・軽減2・系統：光導）
    const COST7 = "BS03-068" // フォルトロス（緑・コスト7・バニラ）
    const COST6 = "BS02-023" // 双蛇ヒュドラム（紫・コスト6・バニラ）
    const COST5 = "BS03-009" // 火吹きメルト（赤・コスト5・バニラ）
    const COST4 = "BS03-018" // ダークレイス（紫・コスト4・バニラ）
    const BRAVE3 = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤ブレイヴ・コスト3）
    const BRAVE7 = "SD10-X02" // 輝きの聖剣シャイニング・ソード（赤ブレイヴ・コスト7）
    const ULT7 = "BS25-053" // アルティメット・エクス・キャリバス（赤アルティメット・コスト7）
    const NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス・コスト3）
    const DESTROYER = "CB02-005" // メラモン（赤・コスト4。召喚時にBP7000以下の相手のスピリット1体を破壊）
    const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

    console.log("=== 前提: カードの機械確認 ===")
    {
        const t = getCard(TARGET)
        assert(t.name === "敗者必滅" && t.type === "magic" && t.cost === 4 && t.colors.includes("purple"), "TARGETは敗者必滅")
        const k = getCard(KOUDOU)
        assert(k.name === "天蠍神騎スコル・スピア" && k.type === "spirit" && k.cost === 5 && k.reduction.length === 2 && k.family.includes("光導"), "KOUDOUはコスト5・軽減2・系統：光導")
        assert(getCard(COST7).name === "フォルトロス" && getCard(COST7).cost === 7, "COST7はコスト7")
        assert(getCard(COST6).name === "双蛇ヒュドラム" && getCard(COST6).cost === 6, "COST6はコスト6")
        assert(getCard(COST5).name === "火吹きメルト" && getCard(COST5).cost === 5, "COST5はコスト5")
        assert(getCard(COST4).name === "ダークレイス" && getCard(COST4).cost === 4, "COST4はコスト4")
        assert(getCard(BRAVE3).name === "剣鎧竜バスター・ドラゴン" && getCard(BRAVE3).type === "brave" && getCard(BRAVE3).cost === 3, "BRAVE3はコスト3のブレイヴ")
        assert(getCard(BRAVE7).name === "輝きの聖剣シャイニング・ソード" && getCard(BRAVE7).type === "brave" && getCard(BRAVE7).cost === 7, "BRAVE7はコスト7のブレイヴ")
        assert(getCard(ULT7).name === "アルティメット・エクス・キャリバス" && getCard(ULT7).type === "ultimate" && getCard(ULT7).cost === 7, "ULT7はコスト7のアルティメット")
        assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
        assert(getCard(DESTROYER).name === "メラモン" && getCard(DESTROYER).cost === 4, "DESTROYERはメラモン")
        assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1")
    }

    function game(seed: string, interactive = false): GameState {
        const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "green" })
        s.interactiveTargets = interactive
        s.turn = 3
        s.turnPlayer = "p1"
        s.phase = "main"
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            s.players[pid].reserve = 20
            s.players[pid].life = 5
            s.players[pid].hand = []
            s.players[pid].tegamoto = []
            s.players[pid].trashCards = []
            s.players[pid].excludedCards = []
            s.players[pid].trashCores = 0
            s.players[pid].deck = Array.from({ length: 20 }, () => VANILLA)
        }
        return s
    }

    function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
        const inst = createInstance(cardId, 1, cores)
        const type = getCard(cardId).type
        if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
        else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
        else s.players[pid].field.spirits.push(inst)
        refreshLevelAsOverrides(s)
        return inst
    }

    function putFieldMagic(s: GameState, pid: PlayerId) {
        const inst = createInstance(TARGET, 1, 0)
        s.players[pid].field.magics.push(inst)
        refreshLevelAsOverrides(s)
        return inst
    }

    function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
        const brave = createInstance(braveCardId, 1, 0)
        brave.braveCombined = true
        s.players[pid].field.combinedBraves.push(brave)
        host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
        refreshLevelAsOverrides(s)
        return brave
    }

    function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
        const f = s.players[pid].field
        return [...f.spirits, ...f.ultimates, ...f.combinedBraves].some((i) => i.cardId === cardId)
    }

    // 選択待ちを最後まで答える。候補は先頭、選択肢は prefer 優先（無ければ先頭）。
    // prefer が "__skip__" を返したら、任意の選択を断る（候補も選択肢も選ばない）
    function drain(s: GameState, prefer?: (options: string[], prompt: string) => string | undefined): string[] {
        const prompts: string[] = []
        for (let i = 0; i < 40 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            prompts.push(pc.prompt)
            const options = pc.options ?? []
            const preferred = prefer?.(options, pc.prompt)
            const skip = preferred === "__skip__"
            const option = skip ? undefined : preferred ?? options[0]
            const err = handleAction(s, pc.pid, {
                type: "resolveChoice",
                ...(option !== undefined ? { option } : {}),
                ...(!skip && pc.candidates.length > 0 ? { instanceId: pc.candidates[0] } : {}),
                ...(!skip && pc.cardIndices !== undefined && pc.cardIndices.length > 0 ? { cardIndex: pc.cardIndices[0] } : {}),
            })
            assert(err === null, `選択に答えられる（${pc.prompt} / ${err}）`)
        }
        assert(s.pendingChoice === null, "選択待ちが残らない")
        return prompts
    }

    console.log("=== 1. メインで使うとフィールドに置かれ、相手のコスト7破壊で除外＋光導を召喚できる（対話） ===")
    {
        const s = game("p2057-main", true)
        put(s, "p2", COST7, 1)
        s.players.p1.hand = [TARGET, DESTROYER, KOUDOU]
        let err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
        assert(err === null, `メインで使える（${err}）`)
        assert(s.players.p1.field.magics.some((i) => i.cardId === TARGET), "前提：敗者必滅はフィールドに置かれた")
        assert(!s.players.p1.trashCards.includes(TARGET), "前提：敗者必滅はトラッシュに行っていない")
        err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(err === null, `メラモンを召喚できる（${err}）`)
        const prompts = drain(s)
        assert(s.players.p2.excludedCards.includes(COST7), "破壊されたコスト7はトラッシュではなく除外された")
        assert(!s.players.p2.trashCards.includes(COST7), "コスト7はトラッシュに無い")
        assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.excludedCards.includes(COST7), "除外したカードは相手側からも確認できる（Q26194）")
        assert(viewFor(s, { kind: "player", pid: "p2" }).players.p2.excludedCards.includes(COST7), "除外したカードは持ち主からも確認できる（Q26194）")
        assert(prompts.some((p) => p.includes("天蠍神騎スコル・スピア") || p.includes("召喚")), "光導の召喚選択が提示された")
        assert(onField(s, "p1", KOUDOU), "手札の系統：光導を召喚した")
        // コスト5・軽減2をすべて満たしたものとして払うのは3。メラモンの召喚コストもトラッシュのコアに含まれるため、
        // ここでは光導が場に出たことと手札から消えたことで見る
        assert(!s.players.p1.hand.includes(KOUDOU), "光導は手札から消えた")
    }

    console.log("=== 2. 任意：召喚を断れる ===")
    {
        const s = game("p2057-decline", true)
        putFieldMagic(s, "p1")
        put(s, "p2", COST7, 1)
        s.players.p1.hand = [KOUDOU]
        resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
        handleAction(s, "p1", { type: "nextPhase" })
        drain(s, (_options, prompt) => (prompt.includes("召喚するカード") ? "__skip__" : undefined))
        assert(s.players.p2.excludedCards.includes(COST7), "前提：コスト7は除外された")
        assert(!onField(s, "p1", KOUDOU) && s.players.p1.hand.includes(KOUDOU), "断れば光導は手札に残る")
    }

    console.log("=== 3. コスト6は除外されるが召喚は出ない／自分のコスト7でも出ない ===")
    {
        const s = game("p2057-cost6")
        putFieldMagic(s, "p1")
        put(s, "p2", COST6, 1)
        s.players.p1.hand = [KOUDOU]
        resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
        handleAction(s, "p1", { type: "nextPhase" })
        assert(s.players.p2.excludedCards.includes(COST6), "コスト6も除外される")
        assert(!onField(s, "p1", KOUDOU), "本来のコスト7未満では召喚できない")
    }
    {
        const s = game("p2057-own7")
        putFieldMagic(s, "p1")
        const own = put(s, "p1", COST7, 1)
        s.players.p1.hand = [KOUDOU]
        destroySpirit(s, "p1", own.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        handleAction(s, "p1", { type: "nextPhase" })
        assert(s.players.p1.excludedCards.includes(COST7), "自分のスピリットもお互いの効果で除外される")
        assert(!onField(s, "p1", KOUDOU), "相手のカードではないので召喚できない")
    }

    console.log("=== 4. 消滅・アルティメット・スピリット状態ブレイヴも除外される ===")
    {
        const s = game("p2057-vanish")
        putFieldMagic(s, "p1")
        const opp = put(s, "p2", COST7, 1)
        s.players.p1.hand = [KOUDOU]
        destroySpirit(s, "p2", opp.instanceId, "deplete", { sourcePid: "p1", sourceType: "magic" })
        handleAction(s, "p1", { type: "nextPhase" })
        assert(s.players.p2.excludedCards.includes(COST7) && !s.players.p2.trashCards.includes(COST7), "消滅したスピリットも除外される")
        assert(onField(s, "p1", KOUDOU), "消滅で除外したコスト7でも光導を召喚できる")
    }
    {
        const s = game("p2057-ultimate")
        putFieldMagic(s, "p1")
        const ult = put(s, "p2", ULT7, 1)
        s.players.p1.hand = [KOUDOU]
        destroySpirit(s, "p2", ult.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
        handleAction(s, "p1", { type: "nextPhase" })
        assert(s.players.p2.excludedCards.includes(ULT7), "破壊されたアルティメットも除外される")
        assert(onField(s, "p1", KOUDOU), "コスト7のアルティメット除外で光導を召喚できる")
    }
    {
        const s = game("p2057-brave-state")
        putFieldMagic(s, "p1")
        const brave = put(s, "p2", BRAVE3, 1)
        destroySpirit(s, "p2", brave.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
        handleAction(s, "p1", { type: "nextPhase" })
        assert(s.players.p2.excludedCards.includes(BRAVE3) && !s.players.p2.trashCards.includes(BRAVE3), "スピリット状態のブレイヴも除外される")
    }

    console.log("=== 5. 合体：コスト4＋コスト3ブレイヴは両方除外されても召喚できない（Q26195） ===")
    {
        const s = game("p2057-combined", true)
        putFieldMagic(s, "p1")
        const host = put(s, "p2", COST4, 1)
        combine(s, "p2", host, BRAVE3)
        s.players.p1.hand = [KOUDOU]
        s.players.p2.reserve = 0 // ブレイヴを残すコアが無い
        resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
        handleAction(s, "p1", { type: "nextPhase" })
        drain(s, (_options, prompt) => (prompt.includes("残しますか") ? "__skip__" : undefined))
        assert(s.players.p2.excludedCards.includes(COST4), "ホストは除外された")
        assert(s.players.p2.excludedCards.includes(BRAVE3), "残さないブレイヴも除外された")
        assert(!s.players.p2.trashCards.includes(COST4) && !s.players.p2.trashCards.includes(BRAVE3), "どちらもトラッシュに無い")
        assert(!onField(s, "p1", KOUDOU), "合計コスト7でも1枚ごとの本来のコストが7未満なら召喚できない（Q26195）")
    }

    console.log("=== 6. 煌臨元：コスト5のホストでも煌臨元がコスト7なら召喚できる（Q26196） ===")
    {
        const s = game("p2057-kourin")
        putFieldMagic(s, "p1")
        const host = put(s, "p2", COST5, 1)
        host.kourinOrigins = [COST7]
        s.players.p1.hand = [KOUDOU]
        resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
        handleAction(s, "p1", { type: "nextPhase" })
        assert(s.players.p2.excludedCards.includes(COST5), "ホストは除外された")
        assert(s.players.p2.excludedCards.includes(COST7), "煌臨元カードも除外された")
        assert(onField(s, "p1", KOUDOU), "煌臨元の本来のコスト7で光導を召喚できる（Q26196）")
    }

    console.log("=== 7. 敗者必滅2枚なら光導を2枚召喚できる（Q26197） ===")
    {
        const s = game("p2057-two")
        putFieldMagic(s, "p1")
        putFieldMagic(s, "p1")
        put(s, "p2", COST7, 1)
        s.players.p1.hand = [KOUDOU, KOUDOU]
        resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
        handleAction(s, "p1", { type: "nextPhase" })
        assert(s.players.p2.excludedCards.filter((id) => id === COST7).length === 1, "前提：コスト7は1枚だけ除外された")
        assert(s.players.p1.field.spirits.filter((i) => i.cardId === KOUDOU).length === 2, "それぞれの効果で光導を1枚ずつ合計2枚召喚できる（Q26197）")
    }

    console.log("=== 8. ネクサスの破壊は除外されない／敗者必滅が無ければ通常どおりトラッシュ ===")
    {
        const s = game("p2057-nexus")
        putFieldMagic(s, "p1")
        const nexus = put(s, "p2", NEXUS, 0)
        destroyNexus(s, "p2", nexus.instanceId, { sourcePid: "p1", sourceType: "magic" })
        handleAction(s, "p1", { type: "nextPhase" })
        assert(s.players.p2.trashCards.includes(NEXUS) && !s.players.p2.excludedCards.includes(NEXUS), "ネクサスは効果文の種別に無いのでトラッシュへ行く")
    }
    {
        const s = game("p2057-none")
        put(s, "p2", COST7, 1)
        s.players.p1.hand = [KOUDOU]
        resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
        handleAction(s, "p1", { type: "nextPhase" })
        assert(s.players.p2.trashCards.includes(COST7) && s.players.p2.excludedCards.length === 0, "敗者必滅が無ければ通常どおりトラッシュ")
        assert(!onField(s, "p1", KOUDOU), "除外していないので召喚できない")
    }

    console.log("=== 9. 相手のアタックでライフが減ったら破棄され、以降は通常どおりトラッシュ ===")
    {
        const s = game("p2057-discard")
        putFieldMagic(s, "p1")
        const attacker = put(s, "p2", VANILLA, 1)
        s.turnPlayer = "p2"
        s.phase = "attack"
        let err = handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId })
        assert(err === null, `アタックできる（${err}）`)
        for (let i = 0; i < 6 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
            handleAction(s, s.priorityPlayer, { type: "pass" })
        }
        err = handleAction(s, "p1", { type: "takeLife" })
        assert(err === null, `ライフを受けられる（${err}）`)
        assert(s.players.p1.life === 4, "前提：ライフが減った")
        assert(s.players.p1.field.magics.length === 0, "敗者必滅はフィールドから破棄された")
        assert(s.players.p1.trashCards.includes(TARGET), "破棄された敗者必滅はトラッシュへ行く（マジックは除外対象でない）")
        const opp = put(s, "p2", COST7, 1)
        destroySpirit(s, "p2", opp.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
        assert(s.players.p2.trashCards.includes(COST7) && !s.players.p2.excludedCards.includes(COST7), "破棄された後は通常どおりトラッシュに置かれる")
    }

    console.log("=== 10. フラッシュ：スピリット1体をBP+4000 ===")
    {
        const s = game("p2057-flash", true)
        const own = put(s, "p1", VANILLA, 1)
        const bpBefore = effectiveBp(s, "p1", own)
        s.players.p1.hand = [TARGET]
        s.phase = "attack"
        let err = handleAction(s, "p1", { type: "attack", instanceId: own.instanceId })
        assert(err === null, `アタックできる（${err}）`)
        if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
        err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(err === null, `フラッシュで使える（${err}）`)
        drain(s)
        assert(effectiveBp(s, "p1", own) === bpBefore + 4000, `BP+4000が付いた（${bpBefore} → ${effectiveBp(s, "p1", own)}）`)
        assert(s.players.p1.trashCards.includes(TARGET), "フラッシュで使った敗者必滅はトラッシュへ行く")
        assert(s.players.p1.field.magics.length === 0, "フラッシュではフィールドに置かれない")
    }

    console.log("=== 11. 合体ブレイヴだけの破壊も除外され、コスト7なら召喚できる／残したブレイヴは除外されない ===")
    {
        const s = game("p2057-brave-only")
        putFieldMagic(s, "p1")
        const host = put(s, "p2", COST5, 1)
        combine(s, "p2", host, BRAVE7)
        s.players.p1.hand = [KOUDOU]
        resolveAction(s, "p1", null, { type: "destroyBrave" })
        handleAction(s, "p1", { type: "nextPhase" })
        assert(onField(s, "p2", COST5), "前提：ホストは場に残る")
        assert(s.players.p2.excludedCards.includes(BRAVE7) && !s.players.p2.trashCards.includes(BRAVE7), "合体ブレイヴだけの破壊も除外される")
        assert(onField(s, "p1", KOUDOU), "コスト7のブレイヴ除外で光導を召喚できる")
    }
    {
        const s = game("p2057-brave-keep", true)
        putFieldMagic(s, "p1")
        const host = put(s, "p2", COST4, 1)
        combine(s, "p2", host, BRAVE3)
        resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
        handleAction(s, "p1", { type: "nextPhase" })
        drain(s) // 「残す」を選ぶ
        assert(s.players.p2.excludedCards.includes(COST4), "前提：ホストは除外された")
        assert(onField(s, "p2", BRAVE3), "残したブレイヴはスピリット状態で場に残る")
        assert(!s.players.p2.excludedCards.includes(BRAVE3), "残したブレイヴは除外されない")
    }

    console.log("すべてのチェックに合格しました 🎉（part2057）")
}

// smoke パート2057（BSC32-039 いけいけスピリットやってちょーだい：F47-40 指定1体への期間つき付与。SDBSC47_PLAN_basic.md 039-1〜2）
{
    const TARGET = "BSC32-039" // いけいけスピリットやってちょーだい（青・マジック・コスト4）
    const FUNSAI = "BS03-080" // ロック・ゴレム（青・スピリット・【粉砕】・青シンボル1つ）
    const DAI = "BS15-X06" // 鉄の覇王サイゴード・ゴレム（青・スピリット・【大粉砕】・Lv3は8コア）
    const BRAVE_FUNSAI = "BS11-059" // レチクル・アームズ（青・ブレイヴ・【合体時】【粉砕】）
    const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・効果なし）

    console.log("=== 前提: カードの機械確認 ===")
    {
        assert(getCard(TARGET).name === "いけいけスピリットやってちょーだい" && getCard(TARGET).type === "magic" && getCard(TARGET).cost === 4 && getCard(TARGET).colors.join() === "blue", "TARGETはいけいけスピリットやってちょーだい（青・マジック・コスト4）")
        assert(getCard(FUNSAI).name === "ロック・ゴレム" && getCard(FUNSAI).effects.some((e) => e.kind === "keyword" && e.keyword === "funsai"), "FUNSAIは【粉砕】持ち")
        assert(getCard(DAI).name === "鉄の覇王サイゴード・ゴレム" && getCard(DAI).effects.some((e) => e.kind === "keyword" && e.keyword === "daifunsai"), "DAIは【大粉砕】持ち")
        assert(getCard(BRAVE_FUNSAI).name === "レチクル・アームズ" && getCard(BRAVE_FUNSAI).type === "brave", "BRAVE_FUNSAIはレチクル・アームズ")
        assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effects.length === 0, "VANILLAは効果なし")
        const s = createGame("bsc32-039-premise", { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
        runTurnStart(s)
        const f = createInstance(FUNSAI, s.turn, 1)
        const d = createInstance(DAI, s.turn, 1)
        s.players.p1.field.spirits.push(f, d)
        refreshLevelAsOverrides(s)
        assert(spiritHasKeyword(s, "p1", f, "funsai") && !spiritHasKeyword(s, "p1", f, "daifunsai"), "前提: ロック・ゴレムは【粉砕】だけ")
        assert(spiritHasKeyword(s, "p1", d, "daifunsai") && !spiritHasKeyword(s, "p1", d, "funsai"), "前提: サイゴード・ゴレムは【大粉砕】だけ")
        assert(currentLevel(d).level === 1, "前提: コア1個のサイゴード・ゴレムはLv1")
    }

    function game(seed: string): GameState {
        const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
        s.interactiveTargets = true
        runTurnStart(s)
        s.turn = 3
        s.players.p1.reserve = 15
        s.players.p2.reserve = 15
        s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
        s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
        s.players.p1.hand = []
        s.players.p2.hand = []
        return s
    }

    function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
        const inst = createInstance(cardId, s.turn, cores)
        s.players[pid].field.spirits.push(inst)
        refreshLevelAsOverrides(s)
        return inst
    }

    function chooseTarget(s: GameState, pid: PlayerId, instanceId: string): void {
        const pc = s.pendingChoice
        assert(pc?.pid === pid && pc.kind === "target", `${pid}への対象選択が出る（実際: ${pc?.pid}/${pc?.kind} ${pc?.prompt ?? ""}）`)
        assert(pc?.candidates.includes(instanceId) === true, "候補に指定先が含まれる")
        assert(handleAction(s, pid, { type: "resolveChoice", instanceId }) === null, "対象を選ぶ")
    }

    function castMainDesignating(s: GameState, instanceId: string): void {
        s.players.p1.hand = [TARGET, ...s.players.p1.hand]
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "メイン効果を使用する")
        chooseTarget(s, "p1", instanceId)
        assert(s.pendingChoice === null, "指定の選択待ちが解消する")
    }

    function closeFlash(s: GameState): void {
        for (let i = 0; i < 6 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
            handleAction(s, s.priorityPlayer, { type: "pass" })
        }
    }

    function attackAndTakeLife(s: GameState, instanceId: string): void {
        assert(handleAction(s, "p1", { type: "attack", instanceId }) === null, "アタックする")
        closeFlash(s)
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
    }

    console.log("=== 1. 動く（039-1【粉砕】）: 青シンボルは発揮のたびに数え、指定していない【粉砕】には付かない ===")
    {
        const s = game("bsc32-039-funsai")
        const designated = put(s, "p1", FUNSAI, 1)
        put(s, "p1", VANILLA, 1)
        s.players.p1.hand = [FUNSAI]
        // 使用時点の青シンボルは1つ（指定先だけ）
        castMainDesignating(s, designated.instanceId)
        assert(s.timedEffects.some((r) => r.target.kind === "instance" && r.target.instanceId === designated.instanceId && r.content.some((c) => c.type === "funsaiMillBonusPerSymbol")), "指定した【粉砕】持ちに期間つき付与が記録される")
        // その後もう1体青の【粉砕】を召喚して青シンボルを2つにする
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "2体目のロック・ゴレムを召喚する")
        const other = s.players.p1.field.spirits.find((sp) => sp.cardId === FUNSAI && sp.instanceId !== designated.instanceId)
        assert(other !== undefined, "2体目のロック・ゴレムが場にいる")
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        const deckBefore = s.players.p2.deck.length
        assert(handleAction(s, "p1", { type: "attack", instanceId: designated.instanceId }) === null, "指定したスピリットでアタックする")
        assert(s.players.p2.deck.length === deckBefore - 3, `【粉砕】はLv1＋今の青シンボル2つ＝3枚破棄（実際: ${deckBefore - s.players.p2.deck.length}枚）`)
        closeFlash(s)
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
        const deckBefore2 = s.players.p2.deck.length
        assert(handleAction(s, "p1", { type: "attack", instanceId: other!.instanceId }) === null, "指定していない【粉砕】持ちでアタックする")
        assert(s.players.p2.deck.length === deckBefore2 - 1, `指定していない方はLv1の1枚だけ破棄（実際: ${deckBefore2 - s.players.p2.deck.length}枚）`)
        closeFlash(s)
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
    }

    console.log("=== 2. 動く（039-1【大粉砕】）: 最高Lv扱い＋ライフを減らしたとき5枚破棄 ===")
    {
        const s = game("bsc32-039-dai")
        const dai = put(s, "p1", DAI, 1)
        put(s, "p1", VANILLA, 1)
        castMainDesignating(s, dai.instanceId)
        assert(currentLevel(dai).level === 3, `コア1個でも最高Lv3として扱われる（実際: Lv${currentLevel(dai).level}）`)
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        const deckBefore = s.players.p2.deck.length
        const lifeBefore = s.players.p2.life
        assert(handleAction(s, "p1", { type: "attack", instanceId: dai.instanceId }) === null, "【大粉砕】持ちでアタックする")
        assert(s.players.p2.deck.length === deckBefore - 15, `【大粉砕】はLv3×5＝15枚破棄（実際: ${deckBefore - s.players.p2.deck.length}枚）`)
        closeFlash(s)
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
        assert(s.players.p2.life === lifeBefore - 1, "相手のライフが1減る")
        assert(s.players.p2.deck.length === deckBefore - 20, `ライフを減らしたときさらに5枚破棄（合計実際: ${deckBefore - s.players.p2.deck.length}枚）`)
    }

    console.log("=== 3. 動く（039-1両方）: 【粉砕】と【大粉砕】の両方を持つと両方が働く ===")
    {
        const s = game("bsc32-039-both")
        const host = put(s, "p1", DAI, 1)
        const brave = createInstance(BRAVE_FUNSAI, s.turn, 0)
        brave.braveCombined = true
        s.players.p1.field.combinedBraves.push(brave)
        host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
        put(s, "p1", VANILLA, 1)
        refreshLevelAsOverrides(s)
        assert(spiritHasKeyword(s, "p1", host, "funsai") && spiritHasKeyword(s, "p1", host, "daifunsai"), "前提: 合体スピリットは【粉砕】と【大粉砕】の両方を持つ")
        castMainDesignating(s, host.instanceId)
        assert(currentLevel(host).level === 3, "最高Lv3として扱われる")
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        const deckBefore = s.players.p2.deck.length
        assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "両方持ちでアタックする")
        // 【粉砕】Lv3＋青シンボル1つ＝4枚、【大粉砕】Lv3×5＝15枚
        assert(s.players.p2.deck.length === deckBefore - 19, `アタック時に【粉砕】4枚＋【大粉砕】15枚＝19枚破棄（実際: ${deckBefore - s.players.p2.deck.length}枚）`)
        closeFlash(s)
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
        assert(s.players.p2.deck.length === deckBefore - 24, `ライフを減らしたときさらに5枚破棄（合計実際: ${deckBefore - s.players.p2.deck.length}枚）`)
    }

    console.log("=== 4. 動かない（039-1）: どちらも持たないスピリットを指定しても何も付かない／ターンを過ぎれば消える ===")
    {
        const s = game("bsc32-039-neither")
        const vanilla = put(s, "p1", VANILLA, 1)
        put(s, "p1", FUNSAI, 1)
        castMainDesignating(s, vanilla.instanceId)
        assert(!s.timedEffects.some((r) => r.target.kind === "instance" && r.target.instanceId === vanilla.instanceId), "どちらも持たない指定先には期間つき付与が記録されない")
        assert(currentLevel(vanilla).level === 1, "Lvも変わらない")
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        const deckBefore = s.players.p2.deck.length
        attackAndTakeLife(s, vanilla.instanceId)
        assert(s.players.p2.deck.length === deckBefore, "デッキ破棄は起きない")

        const s2 = game("bsc32-039-expire")
        const dai = put(s2, "p1", DAI, 1)
        put(s2, "p1", VANILLA, 1)
        castMainDesignating(s2, dai.instanceId)
        assert(currentLevel(dai).level === 3, "このターンの間は最高Lv3")
        assert(handleAction(s2, "p1", { type: "endTurn" }) === null, "ターンを終える")
        assert(currentLevel(dai).level === 1, `ターンを過ぎればLv1に戻る（実際: Lv${currentLevel(dai).level}）`)
    }

    console.log("=== 5. 動く（039-2）: フラッシュでスピリット1体をこのターンの間BP+2000 ===")
    {
        const s = game("bsc32-039-flash")
        const mine = put(s, "p1", VANILLA, 1)
        put(s, "p2", VANILLA, 1)
        const bpBefore = effectiveBp(s, "p1", mine)
        s.players.p1.hand = [TARGET]
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s, "p1", { type: "attack", instanceId: mine.instanceId }) === null, "アタックする")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "相手がフラッシュをパスする")
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ効果を使用する")
        chooseTarget(s, "p1", mine.instanceId)
        assert(effectiveBp(s, "p1", mine) === bpBefore + 2000, `BP+2000される（実際: ${bpBefore}→${effectiveBp(s, "p1", mine)}）`)
    }

    console.log("=== 6. 組み合わせ検査: 書けない形は timedEffectComboError で落ちる ===")
    {
        assert(timedEffectComboError({ duration: "turn", target: "lastTargets", content: [{ type: "funsaiMillBonusPerSymbol", color: "blue" }] }) === null, "turn＋lastTargets＋funsaiMillBonusPerSymbol は書ける")
        assert(timedEffectComboError({ duration: "battle", target: "lastTargets", content: [{ type: "funsaiMillBonusPerSymbol", color: "blue" }] }) !== null, "battle＋funsaiMillBonusPerSymbol は書けない")
        assert(timedEffectComboError({ duration: "turn", target: "lastTargets", content: [{ type: "level", up: 1 }] }) !== null, "lastTargets＋level の up は書けない（そのまま記録できない）")
        assert(timedEffectComboError({ duration: "turn", target: "lastTargets", content: [{ type: "level", max: true }, { type: "grantTrigger" }] }) === null, "lastTargets＋level max＋grantTrigger は書ける")
        assert(timedEffectComboError({ duration: "turn", side: "own", content: [{ type: "funsaiMillBonusPerSymbol", color: "blue" }, { type: "playerRule" }] }) !== null, "funsaiMillBonusPerSymbol と playerRule は並べられない")
    }

    console.log("すべてのチェックに合格しました 🎉（part2057）")
}
