// smoke パート2411（BS5253 u22：BS52-002・BS52-053・BS53-016・BS53-053 と不足部品3点。docs/design/BS5253_PLAN_basic.md）
import {
    assert,
    autoPickTarget,
    createGame,
    destroySpirit,
    effectiveCost,
    endTurn,
    getCard,
    handleAction,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { instColors, instHasColor } from "../../shared/rules/level"
import { summonPreludeSpecs } from "../../shared/rules/summonPrelude"
import { askFreeSummonPrelude } from "../../server/src/logic/summonPrelude"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { returnSpiritToHand } from "../../server/src/logic/bounce"

const BS52_002 = "BS52-002" // シールダー・ドラゴン（赤・スピリット・コスト3・起幻/戦竜）
const BS52_053 = "BS52-053" // 角仮面の巨人ドゥーガルド（青・スピリット・コスト4・起幻/闘神）
const BS53_016 = "BS53-016" // 吸血刃鬼シュレーダー（紫・スピリット・コスト4・起幻/夜族）
const BS53_053 = "BS53-053" // ドルイドの怪力神官ベルネリタ（黄・スピリット・コスト8・起幻/導魔）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000/3000/5000）
const BRAVE_C3 = "BS10-062" // 砲凰竜フェニック・キャノン（赤・ブレイヴ・合体条件コスト3以上）
const EXHAUST_MAGIC = "BS01-134" // 緑フラッシュ（相手のスピリット1体を疲労させる）
const COLOR_EXHAUST = "BS01-140" // バインディングウッズ（色宣言でその色のスピリットすべてを疲労）
const SILENT_WALL = "BS01-144" // サイレントウォール（フラッシュ：バトル終了時にアタックステップ終了）
const DOMA_C5 = "BS52-044" // 君想うトリックスター（黄・コスト5・起幻/導魔）
const DOMA_C7 = "BS17-045" // 黄玉の女王フェルネイト（黄・コスト7・導魔）
const NO_HAND_GAIN = "BS18-048" // 猛将レオニダース（効果で手札を増やせない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BS52_002).name === "シールダー・ドラゴン" && getCard(BS52_002).type === "spirit" && getCard(BS52_002).cost === 3, "BS52-002確認")
    assert(getCard(BS52_053).name === "角仮面の巨人ドゥーガルド" && getCard(BS52_053).type === "spirit" && getCard(BS52_053).cost === 4, "BS52-053確認")
    assert(getCard(BS53_016).name === "吸血刃鬼シュレーダー" && getCard(BS53_016).type === "spirit" && getCard(BS53_016).cost === 4, "BS53-016確認")
    assert(getCard(BS53_053).name === "ドルイドの怪力神官ベルネリタ" && getCard(BS53_053).type === "spirit" && getCard(BS53_053).cost === 8, "BS53-053確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(BRAVE_C3).name === "砲凰竜フェニック・キャノン" && getCard(BRAVE_C3).type === "brave", "BRAVE_C3確認")
    assert(getCard(EXHAUST_MAGIC).type === "magic", "EXHAUST_MAGIC確認")
    assert(getCard(COLOR_EXHAUST).name === "バインディングウッズ" && getCard(COLOR_EXHAUST).type === "magic", "COLOR_EXHAUST確認")
    assert(getCard(SILENT_WALL).name === "サイレントウォール" && getCard(SILENT_WALL).type === "magic", "SILENT_WALL確認")
    assert(getCard(DOMA_C5).name === "君想うトリックスター" && getCard(DOMA_C5).cost === 5, "DOMA_C5確認")
    assert(getCard(DOMA_C7).name === "黄玉の女王フェルネイト" && getCard(DOMA_C7).cost === 7, "DOMA_C7確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function drain(s: GameState, limit = 30): void {
    for (let i = 0; i < limit && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.options && pc.options.length > 0) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        else if (pc.kind === "card") handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        else if (pc.candidates.length > 0) {
            const picked = autoPickTarget(pc)
            handleAction(s, pc.pid, picked !== undefined ? { type: "resolveChoice", instanceId: picked } : { type: "resolveChoice" })
        } else handleAction(s, pc.pid, { type: "resolveChoice" })
    }
    assert(s.pendingChoice === null, `pendingChoice が残った: ${s.pendingChoice?.kind}`)
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 10 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err) throw new Error(`フラッシュを閉じられない: ${err}`)
    }
}

console.log("=== 1. BS52-002-e1a/e1b: アタック不可・相手の効果で疲労しない ===")
{
    const s = game("002-e1", false)
    const shielder = putOnField(s, "p1", BS52_002, 1)
    const ally = putOnField(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    const errAtk = handleAction(s, "p1", { type: "attack", instanceId: shielder.instanceId })
    assert(errAtk !== null, "BS52-002はアタックできない")

    // 相手ターン・アタック中のフラッシュで相手が疲労マジックを使ってもBS52-002は疲労しない
    endTurn(s)
    const oppAtk = putOnField(s, "p2", VANILLA, 1)
    s.players.p2.hand = [EXHAUST_MAGIC, EXHAUST_MAGIC]
    handleAction(s, "p2", { type: "nextPhase" })
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    // p1がフラッシュパス → p2がフラッシュでEXHAUST_MAGIC使用（対話でallyを選ぶ）
    s.interactiveTargets = true
    handleAction(s, "p1", { type: "pass" })
    const errMagic = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(errMagic === null, `相手疲労マジック使用: ${errMagic ?? ""}`)
    if (s.pendingChoice !== null && s.pendingChoice.kind === "target") {
        assert(s.pendingChoice.candidates.includes(ally.instanceId), `allyが疲労候補にある（${JSON.stringify(s.pendingChoice.candidates)}）`)
        handleAction(s, "p2", { type: "resolveChoice", instanceId: ally.instanceId })
    }
    drain(s)
    assert(!shielder.isRested, "BS52-002は疲労していない")
    assert(ally.isRested, `耐性のない味方は疲労する（isRested=${ally.isRested}）`)
    // BS52-002だけ回復状態のときにEXHAUST_MAGICを使ってもBS52-002は疲労しない
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    drain(s)
    assert(!shielder.isRested, "BS52-002は相手の効果で疲労しない")
}

console.log("=== 2. BS52-002-e2 モード1: ブロック時BP4000以下3体破壊 ===")
{
    const s = game("002-e2-m1", true)
    const shielder = putOnField(s, "p1", BS52_002, 1)
    endTurn(s)
    const atk = putOnField(s, "p2", VANILLA, 1) // BP1000
    const low1 = putOnField(s, "p2", VANILLA, 1) // BP1000
    const low2 = putOnField(s, "p2", VANILLA, 2) // BP3000
    const high = putOnField(s, "p2", VANILLA, 4) // Lv3 BP5000
    handleAction(s, "p2", { type: "nextPhase" })
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    closeFlash(s)
    const errBlk = handleAction(s, "p1", { type: "block", instanceId: shielder.instanceId })
    assert(errBlk === null, `ブロック宣言: ${errBlk ?? ""}`)
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "chooseActionModeが出る")
    const m1Opts = s.pendingChoice!.options!
    assert(m1Opts.length === 2, `2モード提示（${m1Opts.length}）`)
    handleAction(s, "p1", { type: "resolveChoice", option: m1Opts[0]! })
    drain(s)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === atk.instanceId), "BP1000が破壊された")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === low1.instanceId), "BP1000(2体目)が破壊された")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === low2.instanceId), "BP3000が破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === high.instanceId), "BP5000は残る")
}

console.log("=== 3. BS52-002-e2 モード2: 自身をゲームから除外し、このターンライフは1しか減らない（Q8171・合体ブレイヴ・非破壊） ===")
{
    const s = game("002-e2-m2", true)
    const shielder = putOnField(s, "p1", BS52_002, 2)
    // 合体ブレイヴを載せておく
    const brave = putOnField(s, "p1", BRAVE_C3, 1)
    const errComb = handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: shielder.instanceId })
    assert(errComb === null, `ブレイヴ合体: ${errComb ?? ""}`)
    endTurn(s)
    const atk1 = putOnField(s, "p2", VANILLA, 1)
    const atk2 = putOnField(s, "p2", VANILLA, 1)
    const atk3 = putOnField(s, "p2", VANILLA, 1)
    const atk4 = putOnField(s, "p2", VANILLA, 1)
    handleAction(s, "p2", { type: "nextPhase" })

    // まず1回ライフで受けて、効果発揮前にライフを1減らす（Q8171確認用：5→4）
    handleAction(s, "p2", { type: "attack", instanceId: atk1.instanceId })
    closeFlash(s)
    handleAction(s, "p1", { type: "takeLife" })
    assert(s.players.p1.life === 4, "事前ダメージでライフ4")

    // 2回目：BS52-002でブロック → モード2（自身を除外してライフガード）
    const reserveBefore = s.players.p1.reserve
    handleAction(s, "p2", { type: "attack", instanceId: atk2.instanceId })
    closeFlash(s)
    handleAction(s, "p1", { type: "block", instanceId: shielder.instanceId })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options!.length === 2, "モード選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
    // 合体ブレイヴを残すかどうかの選択が出たら処理（残さない＝除外へ or 残す）
    drain(s)

    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === shielder.instanceId), "BS52-002が場から離れた")
    assert(s.players.p1.excludedCards.includes(BS52_002), "BS52-002がゲームから除外された")
    assert(!s.players.p1.trashCards.includes(BS52_002), "トラッシュには行かない（非破壊）")
    assert(s.players.p1.reserve >= reserveBefore + 1, "載っていたコアはリザーブへ戻った")

    // ブロック後のフラッシュを閉じてバトル終了
    closeFlash(s)

    // 3回目：効果発揮後、1点目は減らされる（Q8171：4→3）
    handleAction(s, "p2", { type: "attack", instanceId: atk3.instanceId })
    closeFlash(s)
    handleAction(s, "p1", { type: "takeLife" })
    assert(s.players.p1.life === 3, `Q8171: 効果発揮後は1減る（実際${s.players.p1.life}）`)

    // 4回目：同じターン内の2点目は減らない（3のまま）
    handleAction(s, "p2", { type: "attack", instanceId: atk4.instanceId })
    closeFlash(s)
    handleAction(s, "p1", { type: "takeLife" })
    assert(s.players.p1.life === 3, `同じターン2点目は減らない（実際${s.players.p1.life}）`)
}

console.log("=== 4. BS52-002-e3: Lv2-3相手効果で離れるとき同じ状態で残る（破壊・バウンス可／消滅・Lv1・自効果不可、Q8172） ===")
{
    // (a) 相手効果で破壊 → 疲労状態のまま残る
    const s1 = game("002-e3-des", false)
    const sp1 = putOnField(s1, "p1", BS52_002, 2)
    sp1.isRested = true
    s1.currentEffectSource = { pid: "p2", type: "magic", colors: ["red"] }
    destroySpirit(s1, "p1", sp1.instanceId, "destroy", { sourcePid: "p2" })
    delete s1.currentEffectSource
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === sp1.instanceId), "Lv2は相手効果の破壊で残る")
    assert(sp1.isRested === true && sp1.cores === 2, "同じ状態（疲労・コア2）で残る")

    // (b) 相手効果で手札バウンス → 同じ状態で残る
    const s2 = game("002-e3-bnc", false)
    const sp2 = putOnField(s2, "p1", BS52_002, 2)
    sp2.isRested = true
    s2.currentEffectSource = { pid: "p2", type: "magic", colors: ["white"] }
    returnSpiritToHand(s2, "p1", sp2, "相手バウンス")
    delete s2.currentEffectSource
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === sp2.instanceId), "Lv2は相手効果のバウンスで残る")
    assert(sp2.isRested === true, "バウンス後も同じ状態で残る")

    // (c) 相手効果で消滅（コア0）→ 残れない（Q8172）
    const s3 = game("002-e3-van", false)
    const sp3 = putOnField(s3, "p1", BS52_002, 2)
    sp3.cores = 0
    s3.currentEffectSource = { pid: "p2", type: "magic", colors: ["purple"] }
    destroySpirit(s3, "p1", sp3.instanceId, "deplete", { sourcePid: "p2" })
    delete s3.currentEffectSource
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === sp3.instanceId), "Q8172: 消滅では残れない")

    // (d) Lv1は相手効果の破壊で残れない
    const s4 = game("002-e3-lv1", false)
    const sp4 = putOnField(s4, "p1", BS52_002, 1)
    s4.currentEffectSource = { pid: "p2", type: "magic", colors: ["red"] }
    destroySpirit(s4, "p1", sp4.instanceId, "destroy", { sourcePid: "p2" })
    delete s4.currentEffectSource
    assert(!s4.players.p1.field.spirits.some((x) => x.instanceId === sp4.instanceId), "Lv1は残れない")

    // (e) 自分の効果の破壊では残れない
    const s5 = game("002-e3-own", false)
    const sp5 = putOnField(s5, "p1", BS52_002, 2)
    s5.currentEffectSource = { pid: "p1", type: "magic", colors: ["red"] }
    destroySpirit(s5, "p1", sp5.instanceId, "destroy", { sourcePid: "p1" })
    delete s5.currentEffectSource
    assert(!s5.players.p1.field.spirits.some((x) => x.instanceId === sp5.instanceId), "自分の効果では残れない")
}

console.log("=== 5. BS52-053-e1: 選択肢片方のみのゲームに1回同名＋次ターンアタックステップ不可＋再召喚でドロー側使用可（Q8235） ===")
{
    // 条件未達（ライフ4）ではモード1のみ自動実行（ドロー3・破棄2）
    const sUnmet = game("053-unmet", true)
    sUnmet.players.p1.life = 4
    sUnmet.players.p1.trashCards = [BS52_053, BS52_053, BS52_053]
    sUnmet.players.p1.hand = [BS52_053]
    const errU = handleAction(sUnmet, "p1", { type: "summon", handIndex: 0 })
    assert(errU === null, `条件未達召喚: ${errU ?? ""}`)
    assert(sUnmet.pendingChoice?.kind !== "option", "ライフ4ではモード2が出ず選択待ちにならない")
    drain(sUnmet)
    assert(sUnmet.players.p1.hand.length === 1, `3ドロー2破棄で手札1枚（実際${sUnmet.players.p1.hand.length}）`)

    // 条件達成（ライフ3・青起幻スピリット3枚）でモード2使用 → 相手次ターンはアタックステップ不可
    const s = game("053-met", true)
    s.players.p1.life = 3
    s.players.p1.trashCards = [BS52_053, BS52_053, BS52_053]
    s.players.p1.hand = [BS52_053, BS52_053]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options!.length === 2, "条件達成で2モード提示")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
    drain(s)

    // 同名2体目を召喚 → モード2はゲームに1回済みなので出ず、モード1（3ドロー2破棄）が発揮できる（Q8235）
    const deckBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.pendingChoice?.kind !== "option", "Q8235: 2体目はモード2が出ない")
    drain(s)
    assert(s.players.p1.deck.length === deckBefore - 3, "Q8235: 2体目はモード1で3枚ドローできる")

    // 相手ターンへ進めると、メインステップの次がアタックステップではなくエンドステップ（ターン終了）になる
    endTurn(s)
    assert(s.turnPlayer === "p2" && s.phase === "main", `相手メインステップ（turnPlayer=${s.turnPlayer}, phase=${s.phase}）`)
    handleAction(s, "p2", { type: "nextPhase" })
    assert(s.phase !== "attack", `相手はアタックステップを行えない（実際phase=${s.phase}, turnPlayer=${s.turnPlayer}）`)
}

console.log("=== 6. BS53-016-e1a/e1b（ターン1共有）＋ e2（自分ターン色のみ無色・シンボル紫維持、Q8313） ===")
{
    const s = game("016-main", false)
    const opp = putOnField(s, "p2", VANILLA, 3)
    s.players.p1.hand = [BS53_016]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    const me = s.players.p1.field.spirits.find((sp) => sp.cardId === BS53_016)!
    assert(opp.cores === 2, `召喚時でコア1個リザーブ（3→2、実際${opp.cores}）`)

    // 同ターン中のアタック時はターン1共有なので発火しない
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(opp.cores === 2, `同ターンアタック時は発火しない（実際${opp.cores}）`)
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    // e2: Lv1では紫のまま
    assert(instHasColor(me, "purple"), "Lv1は紫のまま")

    // Lv2（コア2）にすると自分ターン中、色だけ無色・紫シンボル軽減は有効（Q8313）
    me.cores = 2
    refreshLevelAsOverrides(s)
    assert(instColors(me).length === 0, `Lv2自分ターンは色無色（${JSON.stringify(instColors(me))}）`)
    assert(!instHasColor(me, "purple"), "Lv2自分ターンは紫を持たない")
    assert(effectiveCost(s, "p1", getCard(BS53_016)) === 3, `Q8313: 紫シンボルでコスト4→3軽減（実際${effectiveCost(s, "p1", getCard(BS53_016))}）`)

    // 相手ターンになると紫に戻る
    endTurn(s)
    refreshLevelAsOverrides(s)
    assert(instHasColor(me, "purple"), "相手ターンは紫に戻る")

    // 次の自分ターンでアタック時が再び発火する
    endTurn(s)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(opp.cores === 1, `次ターンアタック時でコア1個リザーブ（2→1、実際${opp.cores}）`)
}

console.log("=== 7. BS53-053-e1: summonPrelude トラッシュ起幻3枚まで除外でコスト-1ずつ（Q8386・Q8387・UI/CPU） ===")
{
    const s = game("053-prelude", false)
    putOnField(s, "p1", DOMA_C5, 1)
    putOnField(s, "p1", DOMA_C5, 1) // 黄シンボル2個
    s.players.p1.trashCards = [BS52_002, BS52_053, BS53_016, VANILLA] // 起幻3枚 + 非起幻1枚
    s.players.p1.hand = [BS53_053]

    const specs = summonPreludeSpecs(s, "p1", BS53_053, { zone: "hand", index: 0 })
    assert(specs.length === 1 && specs[0]!.op === "moveCards", "summonPrelude spec が1件返る")
    assert(specs[0]!.candidateIds.length === 3, `起幻3枚のみ候補（実際${specs[0]!.candidateIds.length}）`)
    assert(specs[0]!.prompt.includes("除外"), `UI文言が除外になっている（${specs[0]!.prompt}）`)

    // CPU legalMoves：コア4（素のコスト6+配置1=7は払えないが、3枚除外でコスト3+配置1=4なら払える）で preludeTargets 付き召喚が出る
    s.players.p1.reserve = 4
    const moves = enumerateLegalMoves(s, "p1")
    assert(
        moves.some((m) => m.action.type === "summon" && m.action.handIndex === 0 && (m.action.preludeTargets?.length ?? 0) > 0),
        "CPU legalMoves に preludeTargets 付き召喚が含まれる",
    )
    s.players.p1.reserve = 12

    // 3枚除外して召喚：コスト8 - 3(除外) - 2(黄シンボル) = 3支払い ＋ 配置1コア = 4消費（Q8386）
    const resBefore = s.players.p1.reserve
    const errSum = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{ effectId: "BS53-053-e1", instanceIds: specs[0]!.candidateIds }],
    })
    assert(errSum === null, `BS53-053召喚: ${errSum ?? ""}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BS53_053), "BS53-053が召喚された")
    assert(s.players.p1.excludedCards.length === 3, `起幻3枚が除外された（実際${s.players.p1.excludedCards.length}）`)
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.trashCards[0] === VANILLA, "非起幻1枚はトラッシュに残る")
    assert(resBefore - s.players.p1.reserve === 4, `Q8386: コスト8-3-2=3＋配置1=4消費（実際${resBefore - s.players.p1.reserve}）`)

    // 非起幻カードを指定すると拒否される
    const sBad = game("053-prelude-bad", false)
    sBad.players.p1.trashCards = [VANILLA]
    sBad.players.p1.hand = [BS53_053]
    const errBad = handleAction(sBad, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{ effectId: "BS53-053-e1", instanceIds: ["trash:0"] }],
    })
    assert(errBad !== null, "非起幻カード指定は拒否される")

    // 手札増加禁止（BS18-048）が出ていても、除外なので問題なく候補が出る
    const sLock = game("053-prelude-lock", false)
    putOnField(sLock, "p2", NO_HAND_GAIN, 1)
    sLock.players.p1.trashCards = [BS52_002, BS52_053]
    sLock.players.p1.hand = [BS53_053]
    assert(summonPreludeSpecs(sLock, "p1", BS53_053, { zone: "hand", index: 0 }).length === 1, "手札増加禁止中でも除外preludeは有効")

    // ノーコスト召喚時はスキップ（Q8387）
    const freeRes = askFreeSummonPrelude(sLock, "p1", BS53_053, 0, { type: "summonFreeIndexInternal", zone: "hand", index: 0 })
    assert(freeRes.status === "proceed" && freeRes.preludeTargets === undefined, "Q8387: ノーコスト召喚時はskip")
}

console.log("=== 8. BS53-053-e2: 導魔コスト6/7/8が相手効果で破壊されたときトラッシュ導魔1枚手札戻しで回復残存 ===")
{
    const s = game("053-e2", false)
    putOnField(s, "p1", BS53_053, 1)
    const doma7 = putOnField(s, "p1", DOMA_C7, 1)
    const doma5 = putOnField(s, "p1", DOMA_C5, 1)
    doma7.isRested = true
    s.players.p1.trashCards = [DOMA_C5]
    s.players.p1.hand = []

    // コスト7導魔が相手効果で破壊 → トラッシュの導魔1枚を手札に戻して回復状態で残る
    s.currentEffectSource = { pid: "p2", type: "magic", colors: ["red"] }
    destroySpirit(s, "p1", doma7.instanceId, "destroy", { sourcePid: "p2" })
    delete s.currentEffectSource
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === doma7.instanceId), "コスト7導魔が残った")
    assert(!doma7.isRested, "回復状態で残る")
    assert(s.players.p1.hand.includes(DOMA_C5) && s.players.p1.trashCards.length === 0, "トラッシュの導魔1枚が手札に戻った")

    // コスト5導魔は対象外なので破壊される
    s.players.p1.trashCards = [DOMA_C7]
    s.currentEffectSource = { pid: "p2", type: "magic", colors: ["red"] }
    destroySpirit(s, "p1", doma5.instanceId, "destroy", { sourcePid: "p2" })
    delete s.currentEffectSource
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === doma5.instanceId), "コスト5導魔は対象外で破壊される")
}

console.log("=== 9. BS53-053-e3: Lv2-3自分アタックステップ、相手は効果でアタックステップ終了不可（Q8388） ===")
{
    // Lv2のときサイレントウォールを打たれてもアタックステップが終了しない
    const s = game("053-e3-lv2", false)
    const berne = putOnField(s, "p1", BS53_053, 2)
    s.players.p2.hand = [SILENT_WALL]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: berne.instanceId })
    const errWall = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(errWall === null, `サイレントウォール使用: ${errWall ?? ""}`)
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.phase === "attack" && s.turnPlayer === "p1", `Q8388: Lv2がいるとアタックステップが終了しない（phase=${s.phase}）`)

    // Lv1のときはサイレントウォールでアタックステップが終了する
    const s1 = game("053-e3-lv1", false)
    const berne1 = putOnField(s1, "p1", BS53_053, 1)
    s1.players.p2.hand = [SILENT_WALL]
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: berne1.instanceId })
    handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    closeFlash(s1)
    handleAction(s1, "p2", { type: "takeLife" })
    assert(s1.phase !== "attack", `Lv1ならアタックステップが終了する（phase=${s1.phase}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2411）")
