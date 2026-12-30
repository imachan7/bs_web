// smoke パート2266（BS50 u04：G50-1 whileInTrash／G50-2 onMilledFromDeck free／removeCores.pierce・BS50-001/002/004/005/009/012/015/027/037/RV001）
import { CARD_DB } from "../../server/src/logic/GameState"
import {
    act,
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    getCard,
    giveBp,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { destroyBpThresholdBonusFor } from "../../server/src/logic/EffectModules"
import { destroyBpThresholdBonusFor as sharedDestroyBpThresholdBonusFor } from "../../shared/rules/targetCandidates"
import { destroyTargetsBatch } from "../../server/src/logic/removal"
import { effectiveBp, instanceSymbolMarks } from "../../shared/rules"

const C001 = "BS50-001" // 冥界の恐竜人プシッタ（赤・コスト3・地竜）
const C002 = "BS50-002" // ゴッドシーカー 冥神官オヴィラ（赤・コスト3・地竜）
const C004 = "BS50-004" // 冥界の恐竜人ヴェロキック（赤・コスト4・天渡/地竜）
const C005 = "BS50-005" // 冥界の角竜人カスモ（赤・コスト4・地竜）
const C009 = "BS50-009" // 冥界の武者竜人クリョロ（赤・コスト6・地竜）
const C012 = "BS50-012" // 冥界の恐竜将軍アクロカント（赤・コスト8・天渡/地竜）
const C015 = "BS50-015" // 十式戦鬼・断蔵（紫・コスト1・天渡/魔影）
const C027 = "BS50-027" // 魔界騎士ベルゼハート（紫・コスト8・呪鬼/冥主）
const C037 = "BS50-037" // ヴィシュナーガ・シクシャー（白・コスト3・天渡/甲竜）
const CRV1 = "BS50-RV001" // 骸竜ゾン・サウル（赤・コスト3・天渡/地竜/無魔）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const TRASH_FREEZE = "BS34-055" // トラッシュ凍結（trashFrozen）
const KRISHNA = "BS49-X09" // 創界神クリシュナ（《神託》＋【転神：2】）
const MAKAI_HOST = "BS01-X02" // 魔界七将デスペラード（紫・コスト8・「魔界」）
const HEAVY_PURPLE = "BS12-030" // Lv1【重装甲：紫/緑】
const SUPER_PURPLE = "BS25-033" // 【超装甲：赤/紫】
const FULL_IMMUNE = "BS04-043" // 相手のスピリット/マジックの効果を受けない
const REMAIN_VANISH = "BS41-030" // 相手の効果で消滅/離れるとき残る
const CORE_FLOOR = "BS47-004" // coreFloorByCost（相手の効果でコア4未満にならない）
const YELLOW_COST2 = "BS02-054" // ポム（黄・コスト2・スピリット）
const LIFE_BURST = "BS14-020" // 【バースト：自分のライフ減少後】

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C001).name === "冥界の恐竜人プシッタ" && getCard(C001).family.includes("地竜"), "BS50-001")
    assert(getCard(C002).name === "ゴッドシーカー 冥神官オヴィラ" && getCard(C002).family.includes("地竜"), "BS50-002")
    assert(getCard(C004).name === "冥界の恐竜人ヴェロキック" && getCard(C004).family.includes("地竜"), "BS50-004")
    assert(getCard(C005).name === "冥界の角竜人カスモ" && getCard(C005).family.includes("地竜"), "BS50-005")
    assert(getCard(C009).name === "冥界の武者竜人クリョロ" && getCard(C009).family.includes("地竜"), "BS50-009")
    assert(getCard(C012).name === "冥界の恐竜将軍アクロカント" && getCard(C012).family.includes("地竜"), "BS50-012")
    assert(getCard(C015).name === "十式戦鬼・断蔵" && getCard(C015).cost === 1, "BS50-015")
    assert(getCard(C027).name === "魔界騎士ベルゼハート" && getCard(C027).cost === 8, "BS50-027")
    assert(getCard(C037).name === "ヴィシュナーガ・シクシャー" && getCard(C037).cost === 3, "BS50-037")
    assert(getCard(CRV1).name === "骸竜ゾン・サウル" && getCard(CRV1).family.includes("地竜"), "BS50-RV001")
    assert(getCard(KRISHNA).name === "創界神クリシュナ" && getCard(KRISHNA).nexusKind === "grandwalker", "KRISHNA")
    assert(getCard(MAKAI_HOST).name.includes("魔界") && getCard(MAKAI_HOST).cost >= 5, "MAKAI_HOST")
    assert(getCard(YELLOW_COST2).colors.includes("yellow") && getCard(YELLOW_COST2).cost === 2, "YELLOW_COST2")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. G50-1: destroyBpThresholdBonus.whileInTrash（動く／動かない） ===")
{
    const s = game("g50-1-work")
    const atk = putSpirit(s, "p1", C004, 1) // BP3000以下破壊
    const opp = putSpirit(s, "p2", VANILLA, 1)
    giveBp(s, opp, 4000 - effectiveBp(s, "p2", opp))
    assert(effectiveBp(s, "p2", opp) === 4000, "相手スピリットはBP4000")

    // 場にある間は whileInTrash は効かない
    putSpirit(s, "p1", C001, 1)
    assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, atk.cardId, atk) === 0, "場にあるBS50-001はwhileInTrashが効かない")
    assert(sharedDestroyBpThresholdBonusFor(s, "p1", "spirit", true, atk.cardId, atk) === 0, "shared側も場では0")

    // トラッシュに1枚あると +1000（BP4000を破壊できる）
    s.players.p1.trashCards.push(C001)
    assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, atk.cardId, atk) === 1000, "トラッシュ1枚で+1000")
    assert(sharedDestroyBpThresholdBonusFor(s, "p1", "spirit", true, atk.cardId, atk) === 1000, "shared側も+1000")
    // 非数値・地竜以外には効かない
    assert(destroyBpThresholdBonusFor(s, "p1", "spirit", false, atk.cardId, atk) === 0, "非数値のBP破壊には乗らない")
    const nonChiryuu = putSpirit(s, "p1", YELLOW_COST2, 1)
    assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, nonChiryuu.cardId, nonChiryuu) === 0, "地竜以外には乗らない")

    // 2枚トラッシュにあると +2000（重複する）
    s.players.p1.trashCards.push(C002)
    assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, atk.cardId, atk) === 2000, "トラッシュ2枚で+2000")

    // trashFrozen で止まっている間は効かない
    const freezer = putSpirit(s, "p2", TRASH_FREEZE, 1)
    assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, atk.cardId, atk) === 0, "trashFrozen中は0")
    assert(sharedDestroyBpThresholdBonusFor(s, "p1", "spirit", true, atk.cardId, atk) === 0, "shared側もtrashFrozen中は0")
    s.players.p2.field.spirits = s.players.p2.field.spirits.filter((x) => x.instanceId !== freezer.instanceId)

    // 実際にアタックしてBP5000（3000+2000）を破壊できる
    giveBp(s, opp, 1000) // BP5000
    assert(effectiveBp(s, "p2", opp) === 5000, "相手スピリットはBP5000")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "BS50-004でアタック")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "トラッシュ2枚の+2000でBP5000を破壊")
}

console.log("=== 2. G50-1: バースト効果への加算（Q7889）と BS50-012 ===")
{
    const s = game("g50-1-burst")
    s.players.p2.trashCards.push(C005) // 地竜のBP破壊上限 +1000
    placeBurst(s, "p2", C012) // BP5000以下3体破壊 → +1000でBP6000以下破壊
    const atk = putSpirit(s, "p1", VANILLA, 1)
    giveBp(s, atk, 6000 - effectiveBp(s, "p1", atk))
    assert(effectiveBp(s, "p1", atk) === 6000, "アタックする相手はBP6000")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    // バースト発動（非対話）
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === atk.instanceId), "バーストBP5000+1000でBP6000を破壊")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === C012), "BS50-012がバーストから無償召喚された")

    // BS50-012-e3: Lv2で相手ターン中、相手は手札のコスト2黄スピリットを召喚できない
    const sE3 = game("012-e3")
    putSpirit(sE3, "p2", C012, 3) // Lv2
    sE3.players.p1.hand.push(YELLOW_COST2)
    assert(handleAction(sE3, "p1", { type: "summon", handIndex: sE3.players.p1.hand.indexOf(YELLOW_COST2) }) !== null, "相手ターン中、手札の黄コスト2スピリットは召喚できない")
    // 自分のターンなら関係ない（p2ターンでp2の召喚はOK）
    sE3.turnPlayer = "p2"
    sE3.players.p2.hand.push(YELLOW_COST2)
    assert(handleAction(sE3, "p2", { type: "summon", handIndex: sE3.players.p2.hand.indexOf(YELLOW_COST2) }) === null, "自分の召喚は止められない")
}

console.log("=== 3. G50-2: onMilledFromDeck pay:'free'（創界神クリシュナ《神託》→BS50-037） ===")
{
    // 3a. 動く（非対話）：創界神クリシュナの配置時《神託》でBS50-037がトラッシュに置かれ、コストを支払わず召喚
    const s = game("g50-2-auto")
    s.players.p1.hand.push(KRISHNA)
    s.players.p1.deck.unshift(C037, VANILLA, VANILLA) // 上から3枚にC037を含める
    const handIdx = s.players.p1.hand.indexOf(KRISHNA)
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: handIdx }) === null, "創界神クリシュナを配置")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C037), "《神託》で落ちたBS50-037が無償召喚された")

    // 3b. 動く（対話）：確認を選んで召喚する（コスト0・コア選択で召喚）
    const s2 = game("g50-2-interactive", true)
    s2.players.p1.hand.push(KRISHNA)
    s2.players.p1.deck.unshift(C037, VANILLA, VANILLA)
    assert(handleAction(s2, "p1", { type: "setNexus", handIndex: s2.players.p1.hand.indexOf(KRISHNA) }) === null, "対話：クリシュナ配置")
    // 《神託》3枚破棄の確認→承諾、その後BS50-037の無償召喚確認→承諾、維持コア選択
    let guard = 0
    while (s2.pendingChoice && guard++ < 15) {
        const pc = s2.pendingChoice
        if (pc.kind === "option" && pc.options) {
            const yes = pc.options.find((o) => o.includes("召喚") || o.includes("置く") || o.includes("破棄") || o.includes("はい") || o.includes("行う")) ?? pc.options[0]!
            assert(handleAction(s2, pc.pid, { type: "resolveChoice", option: yes }) === null, `対話選択(${yes})`)
        } else if (pc.kind === "target" && pc.candidates.length > 0) {
            assert(handleAction(s2, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "対話コア選択")
        } else {
            break
        }
    }
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === C037), "対話モードでもBS50-037が無償召喚された")

    // 3c. 動かない：通常のデッキ破棄では召喚されない
    const s3 = game("g50-2-nomatch")
    const dummy = putSpirit(s3, "p1", VANILLA, 1)
    s3.players.p1.deck.unshift(C037)
    resolveAction(s3, "p1", dummy, { type: "discard", side: "own", from: "deck", count: 1 })
    assert(!s3.players.p1.field.spirits.some((x) => x.cardId === C037), "関係ない破棄ではBS50-037は召喚されない")
    assert(s3.players.p1.trashCards.includes(C037), "トラッシュに留まる")
}

console.log("=== 4. 部品3: removeCores.pierce（BS50-027 魔界騎士ベルゼハート） ===")
{
    // 4a. 動く：効果を受けない（BS04-043）とコア下限（BS47-004）を貫通して消滅させられる
    const s = game("pierce-work")
    const host = putSpirit(s, "p1", MAKAI_HOST, 1)
    const imm = putSpirit(s, "p2", FULL_IMMUNE, 1)
    const flr = putSpirit(s, "p2", CORE_FLOOR, 1) // coreFloorByCost floor:4
    const belz = putSpirit(s, "p1", C027, 1) // 魔界スピリット2体 → コア2個取り除く
    fireSummonTrigger(s, "p1", belz)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === imm.instanceId), "効果を受けないスピリットを貫通して消滅")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === flr.instanceId), "コア下限を貫通して消滅")
    assert(host.cores === 1, "自分の盤面は維持")

    // 4b. 動く（Q7924）：消滅後の「フィールドに残る」効果（BS41-030）は働く
    const s2 = game("pierce-remain")
    putSpirit(s2, "p1", MAKAI_HOST, 1)
    const rem = putSpirit(s2, "p2", REMAIN_VANISH, 1)
    const belz2 = putSpirit(s2, "p1", C027, 1)
    fireSummonTrigger(s2, "p1", belz2)
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === rem.instanceId), "消滅後のフィールドに残る効果は働く（Q7924）")

    // 4c. 動かない：【重装甲：紫】・【超装甲：紫】・【転神】中創界神ネクサスには防がれる／対象にならない
    const s3 = game("pierce-blocked")
    putSpirit(s3, "p1", MAKAI_HOST, 1)
    const hvy = putSpirit(s3, "p2", HEAVY_PURPLE, 2)
    const sup = putSpirit(s3, "p2", SUPER_PURPLE, 2)
    const gw = putGrandwalker(s3, "p2", KRISHNA, 3)
    gw.tenshin = { bp: 3000, until: "battle" } // 【転神】中
    const belz3 = putSpirit(s3, "p1", C027, 1)
    fireSummonTrigger(s3, "p1", belz3)
    assert(hvy.cores === 2, "【重装甲：紫】には防がれる")
    assert(sup.cores === 2, "【超装甲：紫】には防がれる")
    assert(gw.cores === 3, "【転神】中の創界神ネクサスは対象にならない")
}

console.log("=== 5. BS50-005: 同時破壊で1枚破棄→地竜すべて残る（Q7895） ===")
{
    const s = game("005-simultaneous")
    const kasmo = putSpirit(s, "p1", C005, 1)
    const buddy = putSpirit(s, "p1", C001, 1)
    s.players.p1.hand = [C004, YELLOW_COST2] // 地竜カード1枚＋非地竜1枚
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    destroyTargetsBatch(
        s,
        "p2",
        [
            { pid: "p1", instanceId: kasmo.instanceId },
            { pid: "p1", instanceId: buddy.instanceId },
        ],
        { sourcePid: "p2", sourceType: "spirit", sourceInstanceId: oppSrc.instanceId },
    )
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === kasmo.instanceId && x.isRested), "BS50-005が疲労状態で残る")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === buddy.instanceId && x.isRested), "同時に破壊されたもう1体の地竜も疲労状態で残る")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === YELLOW_COST2, "破棄は手札の地竜カード1枚だけ")
    assert(s.players.p1.trashCards.includes(C004), "破棄した地竜カードがトラッシュにある")

    // 対話：手札に地竜が2枚あるときは破棄する1枚を選び、選び終えたら2体とも疲労状態で残る。断れば2体とも破壊される
    for (const keep of [true, false]) {
        const si = game(`005-interactive-${keep}`, true)
        const ki = putSpirit(si, "p1", C005, 1)
        const bi = putSpirit(si, "p1", C001, 1)
        const gone = putSpirit(si, "p1", YELLOW_COST2, 1) // 地竜でないので残らない。続きが止まれば場に残ったままになる
        si.players.p1.hand = [C004, C002, YELLOW_COST2]
        const src = putSpirit(si, "p2", VANILLA, 1)
        destroyTargetsBatch(
            si,
            "p2",
            [ki, bi, gone].map((x) => ({ pid: "p1" as const, instanceId: x.instanceId })),
            { sourcePid: "p2", sourceType: "spirit", sourceInstanceId: src.instanceId },
        )
        const asked = si.pendingChoice
        assert(asked?.kind === "option" && asked.pid === "p1", "対話：残すかを持ち主に聞く")
        assert(handleAction(si, "p1", { type: "resolveChoice", option: asked!.options!.find((o) => (o === "残す") === keep)! }) === null, `対話：${keep ? "残す" : "残さない"}`)
        if (keep) {
            const pick = si.pendingChoice
            assert(pick?.pid === "p1", `対話：破棄する1枚を聞く（${pick?.kind}）`)
            assert(handleAction(si, "p1", { type: "resolveChoice", cardIndex: pick!.cardIndices!.find((i) => si.players.p1.hand[i] === C002)! }) === null, "対話：オヴィラを破棄")
        }
        assert(si.pendingChoice === null, "対話：選択が残っていない")
        const alive = si.players.p1.field.spirits
        assert(alive.map((x) => x.cardId).join() === (keep ? [C005, C001].join() : ""), `対話：${keep ? "地竜2体だけが残る" : "3体とも破壊された"}`)
        assert(alive.every((x) => x.isRested), "対話：残った2体は疲労状態")
        assert(si.players.p1.hand.length === (keep ? 2 : 3), "対話：破棄は残すときの1枚だけ")
    }

    // 手札に地竜が無いときは残らない
    const s2 = game("005-no-hand")
    const k2 = putSpirit(s2, "p1", C005, 1)
    const b2 = putSpirit(s2, "p1", C001, 1)
    s2.players.p1.hand = [YELLOW_COST2]
    const oppSrc2 = putSpirit(s2, "p2", VANILLA, 1)
    destroyTargetsBatch(
        s2,
        "p2",
        [
            { pid: "p1", instanceId: k2.instanceId },
            { pid: "p1", instanceId: b2.instanceId },
        ],
        { sourcePid: "p2", sourceType: "spirit", sourceInstanceId: oppSrc2.instanceId },
    )
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === k2.instanceId), "手札に地竜が無いので残らない（1体目）")
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === b2.instanceId), "手札に地竜が無いので残らない（2体目）")
}

console.log("=== 6. BS50-015: Lv2起動で黄シンボル+2→Lv1でもステップ中維持（Q7911）・バースト不可・同名ターン1 ===")
{
    const s = game("015-symbol")
    const d1 = putSpirit(s, "p1", C015, 2) // Lv2
    const d2 = putSpirit(s, "p1", C015, 2) // 同名2体目
    // ライフ減少バーストをセット（条件を満たすよう紫4枚をトラッシュに）
    s.players.p1.trashCards.push(C015, C015, C015, C015)
    placeBurst(s, "p1", LIFE_BURST)
    const lifeBefore = s.players.p1.life

    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: d1.instanceId, effectId: "BS50-015-e2" }) === null, "BS50-015 Lv2起動が成立")
    assert(s.players.p1.life === lifeBefore - 1, "ライフが1減った")
    assert(d1.cores === 3, "ライフのコア1個がこのスピリットに置かれた")
    assert(s.players.p1.burst !== null, "この効果で自分のバーストは発動できない")
    const yellowCount1 = instanceSymbolMarks(d1).filter((c) => c === "yellow").length
    assert(yellowCount1 === 2, "黄シンボルが2つ追加された")

    // コアを移して Lv1 にしても、メインステップの間は黄シンボル2つが減らない（Q7911）
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: d1.instanceId, direction: "remove" }) === null, "コアを1個リザーブへ")
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: d1.instanceId, direction: "remove" }) === null, "コアをもう1個リザーブへ移してLv1に")
    assert(d1.cores === 1, "Lv1（コア1個）になった")
    const yellowCountLv1 = instanceSymbolMarks(d1).filter((c) => c === "yellow").length
    assert(yellowCountLv1 === 2, "Lv1になってもメインステップ中は黄シンボル2つが残る（Q7911）")

    // 同名ターン1回なので2体目は起動できない
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: d2.instanceId, effectId: "BS50-015-e2" })
    assert(err !== null, "同名ターン1回のため2体目は起動できない")

    // アタックステップへ進むとステップ終了で黄シンボルは消える
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    const yellowAfterStep = instanceSymbolMarks(d1).filter((c) => c === "yellow").length
    assert(yellowAfterStep === 0, "ステップが変わると追加された黄シンボルは消える")
}

console.log("=== 7. BS50-027: 《煌臨》と Lv2-3 フラッシュ『このスピリットのアタック時』 ===")
{
    const s = game("027-kourin-and-flash")
    const host = putSpirit(s, "p1", MAKAI_HOST, 1) // コスト8・魔界
    s.players.p1.hand.push(C027)
    s.players.p1.soulCore = { zone: "reserve" }
    const oppGwLv2 = putGrandwalker(s, "p2", KRISHNA, 3) // Lv2（コア3個）
    const oppSp = putSpirit(s, "p2", VANILLA, 2)

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "魔界スピリットでアタック")
    // 相手がフラッシュパス → 自分のフラッシュで《煌臨》
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: s.players.p1.hand.indexOf(C027), targetInstanceId: host.instanceId }) === null,
        "BS50-027を《煌臨》",
    )
    const belz = s.players.p1.field.spirits.find((x) => x.cardId === C027)!
    assert(belz !== undefined, "BS50-027が場に出た")
    assert(oppSp.cores === 1, "煌臨時効果で相手のコア1個がリザーブへ")

    // Lv2にしてフラッシュ起動：相手のLv2創界神のコアすべてをボイドへ → 紫シンボル+1
    belz.cores = 3
    refreshLevelAsOverrides(s)
    // フラッシュをもう一度自分へ回す
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手フラッシュパス2")
    const purpleBefore = instanceSymbolMarks(belz).filter((c) => c === "purple").length
    const e3Err = handleAction(s, "p1", { type: "activateAbility", instanceId: belz.instanceId, effectId: "BS50-027-e3" })
    assert(e3Err === null, `BS50-027-e3フラッシュ起動 (${e3Err})`)
    assert(oppGwLv2.cores === 0, "相手のLv2創界神のコアすべてがボイドに置かれた")
    assert(instanceSymbolMarks(belz).filter((c) => c === "purple").length === purpleBefore + 1, "紫シンボルが1つ追加された")

    // Lv1創界神しか無いときは起動できない
    const s2 = game("027-flash-no-lv2")
    const belz2 = putSpirit(s2, "p1", C027, 3)
    putGrandwalker(s2, "p2", KRISHNA, 2) // Lv1（Lv2は3個）
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: belz2.instanceId }) === null, "アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: belz2.instanceId, effectId: "BS50-027-e3" }) !== null, "Lv2の相手創界神が無いので起動不可")
}

console.log("=== 8. 残りカード効果の発火確認（002・004・005・009・037・RV001） ===")
{
    // BS50-002: 召喚時オープン＋Lv2アタック時1ドロー
    const s1 = game("002-check")
    s1.players.p1.deck.unshift(VANILLA, C004, VANILLA) // C004は赤＋天渡
    const ov = putSpirit(s1, "p1", C002, 2)
    fireSummonTrigger(s1, "p1", ov)
    assert(s1.players.p1.hand.includes(C004), "BS50-002召喚時で赤・天渡を手札に加えた")
    const h1 = s1.players.p1.hand.length
    assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: ov.instanceId }) === null, "BS50-002アタック")
    assert(s1.players.p1.hand.length === h1 + 1, "BS50-002 Lv2アタック時1ドロー")

    // BS50-004: Lv2アタック時オープン3枚から地竜1枚手札
    const s2 = game("004-check")
    s2.players.p1.deck.unshift(YELLOW_COST2, C001, YELLOW_COST2)
    const velo = putSpirit(s2, "p1", C004, 2)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: velo.instanceId }) === null, "BS50-004 Lv2アタック")
    assert(s2.players.p1.hand.includes(C001), "BS50-004 Lv2アタック時オープンで地竜を手札へ")

    // BS50-005: Lv2アタック時1ドロー
    const s3 = game("005-draw")
    const kas = putSpirit(s3, "p1", C005, 3)
    const h3 = s3.players.p1.hand.length
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: kas.instanceId }) === null, "BS50-005 Lv2アタック")
    assert(s3.players.p1.hand.length === h3 + 1, "BS50-005 Lv2アタック時1ドロー")

    // BS50-009: Lv2アタック時BP10000以下破壊＋1ドロー
    const s4 = game("009-attack")
    const kryo = putSpirit(s4, "p1", C009, 3)
    const tgt = putSpirit(s4, "p2", VANILLA, 1)
    const h4 = s4.players.p1.hand.length
    assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: kryo.instanceId }) === null, "BS50-009 Lv2アタック")
    assert(!s4.players.p2.field.spirits.some((x) => x.instanceId === tgt.instanceId), "BS50-009アタック時で相手スピリット破壊")
    assert(s4.players.p1.hand.length === h4 + 1, "BS50-009アタック時で1ドロー")

    // BS50-037: takeOpponentExtraTurn＋Lv2【重装甲：赤/白】
    const s5 = game("037-check")
    const vish = putSpirit(s5, "p2", C037, 2)
    assert(spiritHasKeyword(s5, "p2", vish, "heavyArmor"), "BS50-037 Lv2は【重装甲：赤/白】を持つ")
    const p1Sp = putSpirit(s5, "p1", VANILLA, 1)
    resolveAction(s5, "p1", p1Sp, { type: "extraTurnAfterThis", sameTurn: "once" })
    assert(s5.extraTurns?.some((e) => e.pid === "p2") === true, "相手（p1）の追加ターンがp2のものに変わる")

    // BS50-RV001: 自分アタックステップ地竜/無魔BP+3000＋Lv3アタック時疲労破壊＆1ドロー
    const s6 = game("rv001-check")
    const zon = putSpirit(s6, "p1", CRV1, 4) // Lv3 (BP6000)
    const restedOpp = putSpirit(s6, "p2", VANILLA, 1)
    restedOpp.isRested = true
    assert(effectiveBp(s6, "p1", zon) === 6000, "メインステップはBP6000")
    const h6 = s6.players.p1.hand.length
    assert(handleAction(s6, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(effectiveBp(s6, "p1", zon) === 9000, "自分アタックステップ中は地竜/無魔BP+3000で9000")
    assert(handleAction(s6, "p1", { type: "attack", instanceId: zon.instanceId }) === null, "BS50-RV001 Lv3アタック")
    assert(!s6.players.p2.field.spirits.some((x) => x.instanceId === restedOpp.instanceId), "疲労状態のスピリット1体を破壊")
    assert(s6.players.p1.hand.length === h6 + 1, "1枚ドロー")
}

console.log("=== 9. 収録前の創界神アヌビス・ツクヨミを名指しする効果（仮カード） ===")
{
    const fakeGrandwalker = (cardId: string, name: string): string => {
        CARD_DB.set(cardId, { ...getCard(KRISHNA), cardId, name, effects: [] })
        return cardId
    }
    const ANUBIS = fakeGrandwalker("ZZ-ANUBIS", "創界神アヌビス")
    const TSUKUYOMI = fakeGrandwalker("ZZ-TSUKUYOMI", "創界神ツクヨミ")

    // トラッシュにある1枚ずつで、アヌビスと地竜のスピリットの上限が +1000
    for (const id of [C001, C002, C004, C005, C009, C012, CRV1]) {
        const s = game(`trash-bonus-${id}`)
        const anubis = putGrandwalker(s, "p1", ANUBIS, 3)
        const other = putGrandwalker(s, "p1", KRISHNA, 3)
        const chiryu = putSpirit(s, "p1", VANILLA, 1)
        s.players.p1.trashCards.push(id)
        assert(destroyBpThresholdBonusFor(s, "p1", "nexus", true, ANUBIS, anubis) === 1000, `${id}：トラッシュにあればアヌビスの上限+1000`)
        assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, chiryu.cardId, chiryu) === 1000, `${id}：トラッシュにあれば地竜の上限+1000`)
        assert(destroyBpThresholdBonusFor(s, "p1", "nexus", true, KRISHNA, other) === 0, `${id}：ほかの創界神ネクサスには乗らない`)
    }

    // BS50-001 e3：アタックステップの間だけ、場にいればアヌビスの上限 +3000
    const s1 = game("001-e3")
    const anubis1 = putGrandwalker(s1, "p1", ANUBIS, 3)
    putSpirit(s1, "p1", C001, 1)
    assert(destroyBpThresholdBonusFor(s1, "p1", "nexus", true, ANUBIS, anubis1) === 0, "001-e3：メインステップでは乗らない")
    s1.phase = "attack"
    assert(destroyBpThresholdBonusFor(s1, "p1", "nexus", true, ANUBIS, anubis1) === 3000, "001-e3：アタックステップなら+3000")

    // BS50-001 e2・BS50-015 e1：名指しの創界神の効果でトラッシュに置かれたら無償で召喚できる
    for (const [id, gwId, otherId] of [[C001, ANUBIS, TSUKUYOMI], [C015, TSUKUYOMI, ANUBIS]] as const) {
        for (const sourceId of [gwId, otherId]) {
            const s = game(`milled-${id}-${sourceId}`)
            const gw = putGrandwalker(s, "p1", sourceId, 3)
            s.players.p1.deck.unshift(id)
            resolveAction(s, "p1", gw, { type: "discard", side: "own", from: "deck", count: 1 })
            const summoned = s.players.p1.field.spirits.some((x) => x.cardId === id)
            assert(summoned === (sourceId === gwId), `${id}：${getCard(sourceId).name}の効果で破棄されたとき、召喚${sourceId === gwId ? "される" : "されない"}`)
        }
    }
}

console.log("すべてのチェックに合格しました 🎉（part2266）")
