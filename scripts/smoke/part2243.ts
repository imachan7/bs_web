// smoke パート2243（CB10 u12：ブレイヴ5枚 CB10-066〜070・F1012-19 deckSourceFilter.cardNameIncludes・F1012-20 flashSummonFromTrash ownBattler/normal・F1012-21 combineLimit.braveNameContains）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    refreshSpirit,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { separateBravesOverLimit } from "../../server/src/logic/braveConditionGate"
import { matchesDeckEffectSource } from "../../server/src/logic/deckSourceMatch"
import { instanceSymbolCount } from "../../shared/rules"
import { braveCombineCandidates, braveExchangeTargets, isHostBravesOverLimit } from "../../shared/summon"

const KUNAI = "CB10-066" // カブトクナイガン（ブレイヴ・赤・コスト4・合体条件：仮面）
const GANGAN = "CB10-067" // ガンガンセイバー（ブレイヴ・紫・コスト4・合体条件：仮面＆魔影）
const CLAW = "CB10-068" // クローモジュール（ブレイヴ・白・コスト3・合体条件：仮面＆武装）
const CHAINSAW = "CB10-069" // チェーンソーモジュール（ブレイヴ・白・コスト4・合体条件：仮面＆武装）
const HOPPING = "CB10-070" // ホッピングモジュール（ブレイヴ・白・コスト4・合体条件：仮面＆武装）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SHURIKABUTO = "BS31-031" // 甲蛾忍シュリカブト（緑・コスト4・アタック時ソウルコアをリザーブに置いてデッキ上1枚オープン）
const DECADE_KABUTO = "SD42-008" // ディケイドカブト（赤・コスト5・系統：仮面）
const GHOST = "SD42-CP01" // 仮面ライダーゴースト オレ魂（赤・コスト3・系統：仮面/魔影）
const FOURZE = "SD42-CP04" // 仮面ライダーフォーゼ ベースステイツ（赤・コスト5・系統：仮面/武装・Lv1 BP5000）
const FOURZE2 = "CB09-047" // 仮面ライダーフォーゼ ベースステイツ ［2］（白・コスト3・召喚時デッキ上4枚オープン）
const WOZ_CHANGE = "CB08-002" // 仮面ライダーウォズ フューチャーリング クイズ（赤・【チェンジ】コスト6以下の仮面と入れ替え）
const FLARE_MAGIC = "CB05-059" // アルティメットフレア（マジック・フラッシュで相手1体破壊後にデッキ上3枚オープン）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KUNAI).name === "カブトクナイガン" && getCard(KUNAI).type === "brave", "KUNAIはカブトクナイガン")
    assert(getCard(GANGAN).name === "ガンガンセイバー" && getCard(GANGAN).type === "brave", "GANGANはガンガンセイバー")
    assert(getCard(CLAW).name === "クローモジュール" && getCard(CLAW).type === "brave", "CLAWはクローモジュール")
    assert(getCard(CHAINSAW).name === "チェーンソーモジュール" && getCard(CHAINSAW).type === "brave", "CHAINSAWはチェーンソーモジュール")
    assert(getCard(HOPPING).name === "ホッピングモジュール" && getCard(HOPPING).type === "brave", "HOPPINGはホッピングモジュール")
    assert(getCard(SHURIKABUTO).name === "甲蛾忍シュリカブト" && getCard(SHURIKABUTO).type === "spirit", "SHURIKABUTOは甲蛾忍シュリカブト")
    assert(getCard(DECADE_KABUTO).name === "ディケイドカブト" && getCard(DECADE_KABUTO).family.includes("仮面"), "DECADE_KABUTOは仮面")
    assert(getCard(GHOST).name === "仮面ライダーゴースト オレ魂" && getCard(GHOST).cost === 3, "GHOSTはコスト3")
    assert(getCard(FOURZE).name === "仮面ライダーフォーゼ ベースステイツ" && getCard(FOURZE).family.includes("武装"), "FOURZEは仮面＆武装")
    assert(getCard(FOURZE2).deckName === "仮面ライダーフォーゼ ベースステイツ ［2］", "FOURZE2はフォーゼ［2］")
    assert(getCard(WOZ_CHANGE).name === "仮面ライダーウォズ フューチャーリング クイズ", "WOZ_CHANGEはウォズ")
    assert(getCard(FLARE_MAGIC).name === "アルティメットフレア" && getCard(FLARE_MAGIC).type === "magic", "FLARE_MAGICはマジック")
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `closeFlash pass成功: ${err ?? "ok"}`)
    }
}

function answerChoice(s: GameState, pid: PlayerId, idx = 0): string | null {
    const ch = s.pendingChoice
    if (!ch) return "選択待ちがありません"
    if (ch.kind === "option" && ch.options && ch.options[idx] !== undefined) {
        return handleAction(s, pid, { type: "resolveChoice", option: ch.options[idx] })
    }
    if (ch.candidates.length > 0 && ch.candidates[idx] !== undefined) {
        return handleAction(s, pid, { type: "resolveChoice", instanceId: ch.candidates[idx] })
    }
    return handleAction(s, pid, { type: "resolveChoice", option: idx === 0 ? "yes" : "no" })
}

console.log("=== 1. CB10-066 カブトクナイガン：F1012-19 openedBy（自分のスピリットの「カブト」の効果） ===")
{
    // 1a. 動く：自分の「カブト」を含むスピリット（甲蛾忍シュリカブト）のアタック時オープンで手札に加えられる（対話あり）
    const s = game("066-open-ok", true)
    const kabuto = put(s, "p1", SHURIKABUTO, 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: kabuto.instanceId }
    s.players.p1.hand = []
    s.players.p1.deck.unshift(KUNAI) // デッキトップにカブトクナイガン
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "1a: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: kabuto.instanceId }) === null, "1a: シュリカブトでアタック")
    // シュリカブトの任意効果に「発揮する」
    assert(s.pendingChoice !== null, "1a: 任意効果の選択待ち")
    assert(answerChoice(s, "p1", 0) === null, "1a: シュリカブト効果発揮")
    // カブトクナイガンの openedBy 選択待ちが出る
    assert(s.pendingChoice !== null, "1a: カブトクナイガン手札回収の選択待ちが出る")
    assert(answerChoice(s, "p1", 0) === null, "1a: 手札に加えるを選択")
    assert(s.players.p1.hand.includes(KUNAI), "1a: 自分のスピリットの「カブト」の効果でオープンされたら手札に加わる")

    // 1b. 動かない：「カブト」でない自分のスピリット（フォーゼ［2］）の召喚時オープンでは手札に加わらない
    const s2 = game("066-open-other-spirit", false)
    s2.players.p1.hand = [FOURZE2]
    s2.players.p1.deck.unshift(KUNAI, VANILLA, VANILLA, VANILLA)
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "1b: フォーゼ［2］召喚")
    assert(!s2.players.p1.hand.includes(KUNAI), "1b: 「カブト」でないスピリットの効果ではカブトクナイガンは手札に加わらない")

    // 1c. 動かない：自分のマジック（アルティメットフレア）の効果でオープンされても手札に加わらない
    const s3 = game("066-open-magic", false)
    put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [FLARE_MAGIC]
    s3.players.p1.deck.unshift(KUNAI, VANILLA, VANILLA)
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "1c: アタックステップへ")
    const atk = put(s3, "p1", VANILLA, 1)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "1c: アタック宣言")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "1c: p2フラッシュパス")
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "1c: マジック使用")
    assert(!s3.players.p1.hand.includes(KUNAI), "1c: マジックの効果でオープンされてもカブトクナイガンは手札に加わらない")

    // 1d. 動かない：相手の「カブト」スピリットの効果では一致しない（deckSourceMatch 直接検証）
    const s4 = game("066-open-opp", false)
    const oppKabuto = put(s4, "p2", SHURIKABUTO, 1)
    const ownKabuto = put(s4, "p1", SHURIKABUTO, 1)
    const filter = { side: "own" as const, cardType: "spirit" as const, cardNameIncludes: "カブト" }
    assert(
        matchesDeckEffectSource(s4, "p1", filter, { actorPid: "p1", instance: ownKabuto, cardId: SHURIKABUTO, type: "spirit" }),
        "1d: 自分のカブトスピリットは一致",
    )
    assert(
        !matchesDeckEffectSource(s4, "p1", filter, { actorPid: "p2", instance: oppKabuto, cardId: SHURIKABUTO, type: "spirit" }),
        "1d: 相手のカブトスピリットは不一致",
    )
}

console.log("=== 2. CB10-066 カブトクナイガン：合体条件・アタック時コア選択・カブト合体中シンボル追加 ===")
{
    // 2a. 合体条件：仮面のみ合体可（ロクケラトプス不可）
    const s0 = game("066-cond")
    const kabuto = put(s0, "p1", DECADE_KABUTO, 1)
    const nonKamen = put(s0, "p1", VANILLA, 1)
    const cands = braveCombineCandidates(s0, "p1", KUNAI)
    assert(cands.includes(kabuto.instanceId), "2a: 系統「仮面」のスピリットには合体できる")
    assert(!cands.includes(nonKamen.instanceId), "2a: 系統「仮面」を持たないスピリットには合体できない")

    // 2b. 対話あり：[ソウルコア]とトラッシュ通常コア2個のどちらかを選べる＋カブト合体中シンボル+1
    const s1 = game("066-atk-soul", true)
    const host1 = put(s1, "p1", DECADE_KABUTO, 1)
    attachBrave(s1, "p1", host1, createInstance(KUNAI, s1.turn, 0))
    s1.players.p1.soulCore = { zone: "reserve" }
    s1.players.p1.trashCores = 3
    assert(instanceSymbolCount(host1) === 1, "2b: アタック前のシンボルは1")
    assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "2b: アタックステップへ")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: host1.instanceId }) === null, "2b: アタック宣言")
    assert(instanceSymbolCount(host1) === 2, "2b: カブトとの合体中アタック時は赤シンボルが+1され合計2")
    // 任意効果の発動確認に「発動する」
    assert(s1.pendingChoice !== null, "2b: 任意効果の発動確認が出る")
    assert(answerChoice(s1, "p1", 0) === null, "2b: 効果を発動する")
    // ソウルコアとトラッシュ2個の2択が出る
    assert(s1.pendingChoice !== null && (s1.pendingChoice.options?.length ?? 0) === 2, `2b: ソウルコアとトラッシュ2個の選択肢が出る (opts=${JSON.stringify(s1.pendingChoice?.options)})`)
    assert(answerChoice(s1, "p1", 0) === null, "2b: 0番（ソウルコアを置く）を選択")
    const sc1 = s1.players.p1.soulCore as GameState["players"]["p1"]["soulCore"]
    assert(sc1?.zone === "instance" && sc1.instanceId === host1.instanceId, "2b: リザーブのソウルコアがスピリットに置かれた")

    // 2c. 2択のもう一方（トラッシュ通常コア2個）を選ぶ＋カブトでないスピリットではシンボルが増えない
    const s2 = game("066-atk-trash", true)
    const host2 = put(s2, "p1", GHOST, 1) // 仮面＆魔影だが「カブト」ではない
    attachBrave(s2, "p1", host2, createInstance(KUNAI, s2.turn, 0))
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.players.p1.trashCores = 3
    const coresBefore = host2.cores
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "2c: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "2c: アタック宣言")
    assert(instanceSymbolCount(host2) === 1, "2c: 「カブト」でないスピリットとの合体中はシンボルが増えない（1のまま）")
    assert(s2.pendingChoice !== null, "2c: 任意効果の発動確認が出る")
    assert(answerChoice(s2, "p1", 0) === null, "2c: 効果を発動する")
    assert(s2.pendingChoice !== null && (s2.pendingChoice.options?.length ?? 0) === 2, `2c: ソウルコアとトラッシュ2個の選択肢が出る (opts=${JSON.stringify(s2.pendingChoice?.options)})`)
    assert(answerChoice(s2, "p1", 1) === null, "2c: 1番（トラッシュの通常コア2個）を選択")
    let g2 = 0
    while (s2.pendingChoice !== null && g2++ < 6) {
        assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: host2.instanceId }) === null, "2c: 置き先スピリットを選択")
    }
    assert(host2.cores === coresBefore + 2 && s2.players.p1.trashCores === 1, `2c: トラッシュからコア2個が置かれた (cores=${host2.cores}, trashCores=${s2.players.p1.trashCores})`)
}

console.log("=== 3. CB10-067 ガンガンセイバー：F1012-20 flashSummonFromTrash（アタック/ブロック中・通常コスト） ===")
{
    // 3a. 動く：「ゴースト」がアタック中のフラッシュで通常コスト（ソウルコア無しでも）で召喚できる
    const s = game("067-flash-atk")
    const ghost = put(s, "p1", GHOST, 1)
    s.players.p1.trashCards = [GANGAN]
    s.players.p1.soulCore = { zone: "trash" } // ソウルコア無しでも通常コストで払えることの確認
    s.players.p1.reserve = 5 // コスト4 + 維持コア1
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "3a: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: ghost.instanceId }) === null, "3a: ゴーストでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "3a: p2パスでp1優先権へ")
    const v1 = viewFor(s, { kind: "player", pid: "p1" })
    assert(v1.trashSummonable?.includes(0) === true, "3a: アタック中のフラッシュで view.trashSummonable に載る")
    assert(handleAction(s, "p1", { type: "summonFromTrash", trashIndex: 0 }) === null, "3a: トラッシュから通常コストで召喚成功")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GANGAN), "3a: ガンガンセイバーが場に出た")
    assert(s.players.p1.reserve === 0, "3a: コスト4＋維持コア1の計5コアを消費")

    // 3b. 動く：「ゴースト」がブロック中のフラッシュでも召喚できる
    const s2 = game("067-flash-blk")
    const oppAtk = put(s2, "p2", VANILLA, 1)
    const ghost2 = put(s2, "p1", GHOST, 1)
    s2.players.p1.trashCards = [GANGAN]
    s2.players.p1.soulCore = { zone: "trash" }
    s2.players.p1.reserve = 5
    // p2のターンにしてアタック→p1がゴーストでブロック
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    assert(handleAction(s2, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "3b: p2アタック")
    closeFlash(s2)
    assert(handleAction(s2, "p1", { type: "block", instanceId: ghost2.instanceId }) === null, "3b: p1ゴーストでブロック")
    const v2 = viewFor(s2, { kind: "player", pid: "p1" })
    assert(v2.trashSummonable?.includes(0) === true, "3b: ブロック中のフラッシュで view.trashSummonable に載る")
    assert(handleAction(s2, "p1", { type: "summonFromTrash", trashIndex: 0 }) === null, "3b: ブロック中にトラッシュから召喚成功")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === GANGAN), "3b: ガンガンセイバーが場に出た")

    // 3c. 動かない：コストが払えないと出せない
    const s3 = game("067-flash-nocore")
    const ghost3 = put(s3, "p1", GHOST, 1)
    s3.players.p1.trashCards = [GANGAN]
    s3.players.p1.soulCore = { zone: "trash" }
    s3.players.p1.reserve = 3 // コスト4+維持1=5に足りない
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "3c: アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: ghost3.instanceId }) === null, "3c: ゴーストでアタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "3c: p2パス")
    const v3 = viewFor(s3, { kind: "player", pid: "p1" })
    assert(!(v3.trashSummonable?.includes(0) ?? false), "3c: コスト不足では trashSummonable に載らない")
    assert(handleAction(s3, "p1", { type: "summonFromTrash", trashIndex: 0 }) !== null, "3c: コスト不足では召喚できない")

    // 3d. 動かない：「ゴースト」がバトルしていない（他のスピリットがアタック中）と出せない
    const s4 = game("067-flash-other")
    put(s4, "p1", GHOST, 1) // 場にはいるがバトルしていない
    const other = put(s4, "p1", DECADE_KABUTO, 1)
    s4.players.p1.trashCards = [GANGAN]
    s4.players.p1.reserve = 10
    assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "3d: アタックステップへ")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: other.instanceId }) === null, "3d: ゴースト以外でアタック")
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "3d: p2パス")
    const v4 = viewFor(s4, { kind: "player", pid: "p1" })
    assert(!(v4.trashSummonable?.includes(0) ?? false), "3d: ゴースト以外がバトル中では trashSummonable に載らない")
    assert(handleAction(s4, "p1", { type: "summonFromTrash", trashIndex: 0 }) !== null, "3d: ゴースト以外がバトル中では召喚できない")
}

console.log("=== 4. CB10-067 ガンガンセイバー：合体条件・【チェンジ】コスト0・アタック時コア移動ドロー（ターン1） ===")
{
    // 4a. 合体条件：仮面＆魔影
    const s0 = game("067-cond")
    const ghost = put(s0, "p1", GHOST, 1) // 仮面＆魔影
    const kabuto = put(s0, "p1", DECADE_KABUTO, 1) // 仮面のみ
    const cands = braveCombineCandidates(s0, "p1", GANGAN)
    assert(cands.includes(ghost.instanceId), "4a: 仮面＆魔影のゴーストには合体できる")
    assert(!cands.includes(kabuto.instanceId), "4a: 仮面のみのディケイドカブトには合体できない")

    // 4b. 【チェンジ】の入れ替え先コスト判定でこのブレイヴをコスト0にする
    const s1 = game("067-change-ok")
    const host1 = put(s1, "p1", GHOST, 2) // コスト3 + ガンガンセイバー4 = 合計7だが、チェンジ時はコスト3扱い（コスト6以下）
    attachBrave(s1, "p1", host1, createInstance(GANGAN, s1.turn, 0))
    s1.players.p1.hand = [WOZ_CHANGE]
    assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "4b: アタックステップへ")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: host1.instanceId }) === null, "4b: アタック")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "4b: p2パス")
    assert(handleAction(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-002-e1" }) === null, "4b: 【チェンジ】使用")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === WOZ_CHANGE), "4b: ガンガンセイバーをコスト0扱いでコスト6以下の【チェンジ】入れ替え成功")

    // 4c. 動かない：別ブレイヴ（コスト4）合体時は合計コスト7のためコスト6以下の【チェンジ】で入れ替えられない
    const s2 = game("067-change-ng")
    const host2 = put(s2, "p1", GHOST, 2) // コスト3 + カブトクナイガン4 = 合計7
    attachBrave(s2, "p1", host2, createInstance(KUNAI, s2.turn, 0))
    s2.players.p1.hand = [WOZ_CHANGE]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "4c: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "4c: アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "4c: p2パス")
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-002-e1" }) === null, "4c: 【チェンジ】使用")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === WOZ_CHANGE), "4c: コスト7のままではコスト6以下の【チェンジ】で入れ替えられない")

    // 4d. アタック時：相手スピリット2体ならコア1個移動して1ドロー・同ターン2回目は発動しない
    const s3 = game("067-atk-draw")
    const host3 = put(s3, "p1", GHOST, 2)
    attachBrave(s3, "p1", host3, createInstance(GANGAN, s3.turn, 0))
    const oppA = put(s3, "p2", VANILLA, 2)
    const oppB = put(s3, "p2", VANILLA, 2)
    s3.players.p1.hand = []
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "4d: アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: host3.instanceId }) === null, "4d: 1回目アタック")
    assert(s3.players.p1.hand.length === 1, "4d: コア移動して1枚ドロー")
    assert((oppA.cores === 1 && oppB.cores === 3) || (oppA.cores === 3 && oppB.cores === 1), "4d: 相手スピリット間でコア1個移動")
    // バトル終了して回復させ、同ターン2回目アタック（ターンに1回のためドローしない）
    closeFlash(s3)
    assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "4d: ライフで受けてバトル終了")
    refreshSpirit(s3, "p1", host3)
    const handBefore2 = s3.players.p1.hand.length
    assert(handleAction(s3, "p1", { type: "attack", instanceId: host3.instanceId }) === null, "4d: 2回目アタック")
    assert(s3.players.p1.hand.length === handBefore2, "4d: ターンに1回のため2回目はドローしない")

    // 4e. 動かない：相手スピリットが1体だけなら移動できず、ドローもしない
    const s4 = game("067-atk-one-opp")
    const host4 = put(s4, "p1", GHOST, 2)
    attachBrave(s4, "p1", host4, createInstance(GANGAN, s4.turn, 0))
    const oppOnly = put(s4, "p2", VANILLA, 2)
    s4.players.p1.hand = []
    assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "4e: アタックステップへ")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: host4.instanceId }) === null, "4e: アタック")
    assert(s4.players.p1.hand.length === 0 && oppOnly.cores === 2, "4e: 相手スピリット1体だけでは移動できずドローもしない")
}

console.log("=== 5. CB10-068〜070 モジュール：F1012-21 combineLimit（4つまで・同名可・非モジュール不可・交換1つずつ・上限喪失） ===")
{
    // 5a. 4つまで（同名2枚含む）合体でき、5つ目は不可・非モジュールは2つ目に不可
    const s = game("mod-4limit")
    const host = put(s, "p1", FOURZE, 2) // 仮面＆武装
    const nonBusou = put(s, "p1", DECADE_KABUTO, 1) // 仮面のみ（武装なし）
    assert(braveCombineCandidates(s, "p1", CLAW).includes(host.instanceId), "5a: 仮面＆武装には合体できる")
    assert(!braveCombineCandidates(s, "p1", CLAW).includes(nonBusou.instanceId), "5a: 武装なしには合体できない")

    // 1つ目：CB10-068 クローモジュール
    attachBrave(s, "p1", host, createInstance(CLAW, s.turn, 0))
    // 非モジュール（カブトクナイガン：合体条件は仮面なので合体条件自体は満たす）は2つ目に不可
    assert(!braveCombineCandidates(s, "p1", KUNAI).includes(host.instanceId), "5a: 「モジュール」合体中に非モジュールは2つ目に付けられない")
    // 2つ目：同名 CB10-068 クローモジュール（同名重複可）
    assert(braveCombineCandidates(s, "p1", CLAW).includes(host.instanceId), "5a: 同じ「モジュール」を2枚目に付けられる")
    attachBrave(s, "p1", host, createInstance(CLAW, s.turn, 0))
    // 3つ目：CB10-069 チェーンソーモジュール
    assert(braveCombineCandidates(s, "p1", CHAINSAW).includes(host.instanceId), "5a: 3つ目のモジュールを付けられる")
    attachBrave(s, "p1", host, createInstance(CHAINSAW, s.turn, 0))
    // 4つ目：CB10-070 ホッピングモジュール
    assert(braveCombineCandidates(s, "p1", HOPPING).includes(host.instanceId), "5a: 4つ目のモジュールを付けられる")
    attachBrave(s, "p1", host, createInstance(HOPPING, s.turn, 0))
    assert((host.braveRefs ?? []).length === 4, "5a: 4つ合体している")
    // 5つ目は付けられない
    assert(!braveCombineCandidates(s, "p1", CLAW).includes(host.instanceId), "5a: 5つ目のモジュールは付けられない")

    // 5b. 非モジュールが先に付いているとき、「モジュール」を2つ目に付けられない
    const s2 = game("mod-non-first")
    const host2 = put(s2, "p1", FOURZE, 2)
    attachBrave(s2, "p1", host2, createInstance(KUNAI, s2.turn, 0))
    assert(!braveCombineCandidates(s2, "p1", CLAW).includes(host2.instanceId), "5b: 非モジュールが先に付いていると「モジュール」は2つ目に付けられない")

    // 5c. Q21063：「交換」は1つずつ（2つ同時交換はできない）
    const s3 = game("mod-exchange")
    const hostA = put(s3, "p1", FOURZE, 2)
    const hostB = put(s3, "p1", FOURZE, 2)
    const b1 = createInstance(CLAW, s3.turn, 0)
    const b2 = createInstance(CHAINSAW, s3.turn, 0)
    attachBrave(s3, "p1", hostA, b1)
    attachBrave(s3, "p1", hostA, b2)
    assert(braveExchangeTargets(s3, "p1", b1.instanceId).includes(hostB.instanceId), "5c: 1つずつ交換（移動）できる")
    assert(handleAction(s3, "p1", { type: "exchangeBrave", braveInstanceId: b1.instanceId, toInstanceId: hostB.instanceId }) === null, "5c: 1つ目を交換成功")
    assert((hostA.braveRefs ?? []).length === 1 && (hostB.braveRefs ?? []).length === 1, "5c: 1回の交換で1つだけ移る")

    // 5d. Q21066：上限の効果を失ったとき（対話ありで1つ残して他を分離）
    const s4 = game("mod-lose-limit", true)
    const host4 = put(s4, "p1", FOURZE, 2)
    const m1 = createInstance(CLAW, s4.turn, 0)
    const m2 = createInstance(CHAINSAW, s4.turn, 0)
    const m3 = createInstance(HOPPING, s4.turn, 0)
    attachBrave(s4, "p1", host4, m1)
    attachBrave(s4, "p1", host4, m2)
    attachBrave(s4, "p1", host4, m3)
    assert(!isHostBravesOverLimit(s4, "p1", host4), "5d: 効果が有効な間は上限内")
    // ホストが効果を失う（合体中ブレイヴの効果も失う）
    s4.timedEffects.push({
        target: { kind: "instance", instanceId: host4.instanceId },
        until: "turn",
        content: [{ type: "effectsDisabled" }],
        ownerPid: "p2",
        sourceType: "magic",
    })
    refreshLevelAsOverrides(s4)
    assert(isHostBravesOverLimit(s4, "p1", host4), "5d: 効果を失うと上限超過になる")
    separateBravesOverLimit(s4)
    // 3つ→2つ→1つと持ち主が分離するブレイヴを選んで1つだけ残る
    assert(s4.pendingChoice !== null, "5d: 対話モードで分離するブレイヴの選択が出る")
    let guard = 0
    while (s4.pendingChoice !== null && guard++ < 10) {
        // option: 0 で分離するブレイヴを選び、残す/トラッシュの選択が出たら 0（残す）を選ぶ
        assert(answerChoice(s4, "p1", 0) === null, "5d: 選択に回答")
    }
    assert((host4.braveRefs ?? []).length === 1, `5d: 上限喪失後は1つだけ残る（残り=${(host4.braveRefs ?? []).length}）`)

    // 5e. 残りのモジュールが上限を与えていれば分離しない
    const s5 = game("mod-detach-one")
    const host5 = put(s5, "p1", FOURZE, 2)
    const d1 = createInstance(CLAW, s5.turn, 0)
    const d2 = createInstance(CHAINSAW, s5.turn, 0)
    const d3 = createInstance(HOPPING, s5.turn, 0)
    attachBrave(s5, "p1", host5, d1)
    attachBrave(s5, "p1", host5, d2)
    attachBrave(s5, "p1", host5, d3)
    assert(handleAction(s5, "p1", { type: "detachBrave", braveInstanceId: d1.instanceId }) === null, "5e: 1つ分離しても残りのモジュールが上限を与えている")
    separateBravesOverLimit(s5)
    assert((host5.braveRefs ?? []).length === 2, "5e: 残りの2つ（069・070）が上限を与えているため分離されない")

    // 5f. 上限を与えていたブレイヴが分離され、残りの2つが上限を与えていなければ1つにする
    const s6 = game("mod-detach-no-limit")
    const host6 = put(s6, "p1", FOURZE, 2)
    const e1 = createInstance(CLAW, s6.turn, 0)
    const e2 = createInstance(KUNAI, s6.turn, 0)
    const e3 = createInstance(KUNAI, s6.turn, 0)
    attachBrave(s6, "p1", host6, e1)
    attachBrave(s6, "p1", host6, e2)
    attachBrave(s6, "p1", host6, e3)
    assert(handleAction(s6, "p1", { type: "detachBrave", braveInstanceId: e1.instanceId }) === null, "5f: 上限を与えていたe1を分離")
    separateBravesOverLimit(s6)
    assert((host6.braveRefs ?? []).length === 1, `5f: 残り2つが上限を与えていないため1つに減る（残り=${(host6.braveRefs ?? []).length}）`)
}

console.log("=== 6. CB10-068 クローモジュール：ブロック時BP比べ相手だけ破壊でライフ1個（相打ちは不発） ===")
{
    // 6a. 動く：BP比べで相手スピリットだけを破壊したとき、相手のライフ1個をリザーブへ
    const s = game("068-block-win")
    const host = put(s, "p1", FOURZE, 1) // Lv1 BP5000 + クローモジュール4000 = 9000
    attachBrave(s, "p1", host, createInstance(CLAW, s.turn, 0))
    const oppAtk = put(s, "p2", VANILLA, 1) // BP1000
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppLifeBefore = s.players.p2.life
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "6a: p2アタック")
    closeFlash(s)
    assert(handleAction(s, "p1", { type: "block", instanceId: host.instanceId }) === null, "6a: p1ブロック")
    closeFlash(s)
    assert(s.players.p2.life === oppLifeBefore - 1, "6a: BP比べで相手だけ破壊して相手ライフが1減った")

    // 6b. 動かない：相打ち（同じBP9000）のときは068の効果は出ない
    const s2 = game("068-block-tie")
    const host2 = put(s2, "p1", FOURZE, 1) // BP9000
    attachBrave(s2, "p1", host2, createInstance(CLAW, s2.turn, 0))
    const oppAtk2 = put(s2, "p2", FOURZE, 1) // BP9000
    attachBrave(s2, "p2", oppAtk2, createInstance(CLAW, s2.turn, 0))
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    const oppLifeBefore2 = s2.players.p2.life
    assert(handleAction(s2, "p2", { type: "attack", instanceId: oppAtk2.instanceId }) === null, "6b: p2アタック")
    closeFlash(s2)
    assert(handleAction(s2, "p1", { type: "block", instanceId: host2.instanceId }) === null, "6b: p1ブロック")
    closeFlash(s2)
    assert(s2.players.p2.life === oppLifeBefore2, "6b: 相打ちでは068の効果は出ず相手ライフは減らない")
}

console.log("=== 7. CB10-069 チェーンソーモジュール：召喚時バウンス＋ボイドからコア1個 ===")
{
    // 7a. 動く：相手スピリット1体を手札に戻し、ボイドからコア1個をリザーブに置く
    const s = game("069-summon")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CHAINSAW]
    s.players.p1.reserve = 10
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "7a: チェーンソーモジュール召喚")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "7a: 相手スピリットが場から離れた")
    assert(s.players.p2.hand.includes(VANILLA), "7a: 相手スピリットが手札に戻った")
    // コスト4 + 維持コア1 = 5消費、ボイドから+1 → 10 - 5 + 1 = 6
    assert(s.players.p1.reserve === 6, `7a: ボイドからコア1個がリザーブに置かれた (reserve=${s.players.p1.reserve})`)

    // 7b. 相手スピリットがいなくてもボイドからコア1個は置かれる
    const s2 = game("069-summon-no-opp")
    s2.players.p1.hand = [CHAINSAW]
    s2.players.p1.reserve = 10
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "7b: 相手スピリットなしで召喚")
    assert(s2.players.p1.reserve === 6, `7b: 戻せなくてもボイドからコア1個は置かれる (reserve=${s2.players.p1.reserve})`)
}

console.log("=== 8. CB10-070 ホッピングモジュール：アタック/ブロック時バトル終了時にターン1回回復 ===")
{
    const s = game("070-refresh")
    const host = put(s, "p1", FOURZE, 2)
    attachBrave(s, "p1", host, createInstance(HOPPING, s.turn, 0))
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "8: アタックステップへ")
    // 1回目アタック → バトル終了時に回復
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "8: 1回目アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "8: 1回目ライフ受け")
    assert(!host.isRested, "8: 1回目のバトル終了時に回復する")
    // 2回目アタック → 同じターンの2回目のバトル終了時は回復しない
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "8: 2回目アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "8: 2回目ライフ受け")
    assert(host.isRested, "8: 同じターンの2回目のバトル終了時には回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part2243）")
