// smoke パート1219（BS26 u12：BS26-001・018・020・026・027・032 の挙動と処理順の確認）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    destroyTargetsBatch,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"

const C_001 = "BS26-001" // スターリー・リューマン
const C_005 = "BS26-005" // プレアデス・ロックドラゴン
const C_018 = "BS26-018" // 殻武人テンドウ
const C_020 = "BS26-020" // シルバ・ヤンマ
const C_026 = "BS26-026" // 運命姫神スクルド
const C_027 = "BS26-027" // 砲神機ヘイムキャノン
const C_032 = "BS26-032" // ラドン
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// テスト専用の偽カード（既存 cardId と重複しない ID）
const TEST_ULT_DRAGON = "TEST-U12-ULT-DRAGON" // 星竜のアルティメット（Uトリガー：ヒットで何も起きない）
const TEST_ULT_HIT_CRUSH = "TEST-U12-ULT-CRUSH" // アルティメット（Uトリガー：ヒットでライフ1個リザーブ）
const TEST_ULT_KAKUJIN = "TEST-U12-ULT-KAKUJIN" // 殻人のアルティメット
const TEST_GUARD_CARD = "TEST-U12-GUARD" // Uトリガーガード札

CARD_DB.set(TEST_ULT_DRAGON, {
    cardId: TEST_ULT_DRAGON,
    name: "テスト星竜アルティメット",
    type: "ultimate",
    colors: ["red"],
    cost: 6,
    reduction: ["red"],
    family: ["新生", "星竜"],
    levels: [{ level: 3, cores: 1, bp: 10000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "",
    limited: false,
    effect: "Uトリガー",
    effects: [
        {
            id: "TEST-U12-ULT-DRAGON-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: [3],
            optional: false,
            action: { type: "uTrigger", count: 1, hit: [] },
        },
    ],
})

CARD_DB.set(TEST_ULT_HIT_CRUSH, {
    cardId: TEST_ULT_HIT_CRUSH,
    name: "テストライフ減アルティメット",
    type: "ultimate",
    colors: ["white"],
    cost: 6,
    reduction: ["white"],
    family: ["新生"],
    levels: [{ level: 3, cores: 1, bp: 10000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "",
    limited: false,
    effect: "Uトリガーヒットでライフ1個",
    effects: [
        {
            id: "TEST-U12-ULT-CRUSH-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: [3],
            optional: false,
            action: { type: "uTrigger", count: 1, hit: [{ type: "lifeCrush", dest: "reserve", count: 1 }] },
        },
    ],
})

CARD_DB.set(TEST_ULT_KAKUJIN, {
    cardId: TEST_ULT_KAKUJIN,
    name: "テスト殻人アルティメット",
    type: "ultimate",
    colors: ["green"],
    cost: 6,
    reduction: ["green"],
    family: ["殻人"],
    levels: [{ level: 3, cores: 1, bp: 10000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "",
    limited: false,
    effect: "",
    effects: [],
})

CARD_DB.set(TEST_GUARD_CARD, {
    cardId: TEST_GUARD_CARD,
    name: "テストガード札",
    type: "spirit",
    colors: ["green"],
    cost: 9,
    reduction: [],
    family: ["怪虫"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["green"],
    flash: false,
    rarity: "",
    limited: false,
    effect: "Uトリガーガード",
    effects: [
        {
            id: "TEST-U12-GUARD-e1",
            kind: "uTriggerGuard",
            levels: null,
        },
    ],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C_001).name === "スターリー・リューマン" && getCard(C_001).type === "spirit", "001確認")
    assert(getCard(C_018).name === "殻武人テンドウ" && getCard(C_018).type === "spirit", "018確認")
    assert(getCard(C_020).name === "シルバ・ヤンマ" && getCard(C_020).type === "spirit", "020確認")
    assert(getCard(C_026).name === "運命姫神スクルド" && getCard(C_026).type === "spirit", "026確認")
    assert(getCard(C_027).name === "砲神機ヘイムキャノン" && getCard(C_027).type === "spirit", "027確認")
    assert(getCard(C_032).name === "ラドン" && getCard(C_032).type === "spirit", "032確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") {
        s.players[pid].field.ultimates.push(inst)
    } else {
        s.players[pid].field.spirits.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

// フラッシュタイミングを、優先権のある側の pass で閉じる（どちらが拒否されても次を試す）
function passFlash(s: GameState) {
    for (let i = 0; i < 4 && s.isFlashTiming && s.pendingChoice === null && !s.winner; i++) {
        if (handleAction(s, "p1", { type: "pass" }) !== null && handleAction(s, "p2", { type: "pass" }) !== null) break
    }
}

console.log("=== 1. BS26-001-1: 星竜スピリットのコアは0個にならない（アルティメット・非星竜は0個になる） ===")
{
    const s = game("001-1-ok")
    const ryuman = put(s, "p1", C_001, 2) // 星竜スピリット（本体）
    const nonDragon = put(s, "p1", VANILLA, 2) // 非星竜スピリット
    const ultDragon = put(s, "p1", TEST_ULT_DRAGON, 2) // 星竜アルティメット

    // 相手の効果によるコア除去（各個体から2個ずつ除去）
    resolveAction(s, "p2", null, { type: "removeCores", from: ["field"], count: 2, target: "all", filter: { kinds: ["spirit", "ultimate"] } })
    assert(ryuman.cores === 1, `星竜スピリットは1個残るはず（実際: ${ryuman.cores}）`)
    assert(!s.players.p1.field.spirits.includes(nonDragon), `非星竜スピリットは0個になり消滅する（実際: ${nonDragon.cores}）`)
    assert(!s.players.p1.field.ultimates.includes(ultDragon), `星竜アルティメットはスピリットでないため0個になり消滅する（実際: ${ultDragon.cores}）`)
}

console.log("=== 2. BS26-018-2: Lv2殻武人テンドウで殻人スピリットのコアは取り除けない（Lv1・殻人アルティメットは取れる） ===")
{
    const s = game("018-2-ok")
    const tendo = put(s, "p1", C_018, 2) // Lv2 (cores:2)
    const ultKaku = put(s, "p1", TEST_ULT_KAKUJIN, 2) // 殻人アルティメット
    resolveAction(s, "p2", null, { type: "removeCores", from: ["field"], count: 2, target: "all", filter: { kinds: ["spirit", "ultimate"] } })
    assert(tendo.cores === 2, `Lv2殻人スピリットは1個も取り除かれないはず（実際: ${tendo.cores}）`)
    assert(!s.players.p1.field.ultimates.includes(ultKaku), `殻人アルティメットはスピリットでないためコアを取られて消滅する（実際: ${ultKaku.cores}）`)

    // 動かない盤面: Lv1 のときは取り除かれる
    const s2 = game("018-2-ng")
    const tendoLv1 = put(s2, "p1", C_018, 1) // Lv1
    resolveAction(s2, "p2", null, { type: "removeCores", from: ["field"], count: 1, target: "all", filter: { kinds: ["spirit", "ultimate"] } })
    assert(!s2.players.p1.field.spirits.includes(tendoLv1), "Lv1テンドウはコアを取り除かれて消滅する")
}

console.log("=== 3. BS26-020-2: 相手の効果で破壊された殻人/刃虫が手札に戻りコア+1（バトル破壊は不可） ===")
{
    const s = game("020-2-ok")
    const yanma = put(s, "p1", C_020, 1)
    const resBefore = s.players.p1.reserve
    resolveAction(s, "p2", null, { type: "destroy", count: 1, all: true, filter: { maxBp: 10000 } })
    assert(!s.players.p1.field.spirits.includes(yanma), "場から離れている")
    assert(s.players.p1.hand.includes(C_020), "相手の効果で破壊され手札に戻る")
    assert(s.players.p1.reserve === resBefore + 1 + 1, `元コア1+ボイドコア1でリザーブが+2されるはず（前:${resBefore}, 後:${s.players.p1.reserve}）`)

    // 動かない盤面: バトルでの破壊では戻らない
    const s2 = game("020-2-ng")
    const yanma2 = put(s2, "p1", C_020, 1)
    const resBefore2 = s2.players.p1.reserve
    destroyTargetsBatch(s2, "p1", [{ pid: "p1", instanceId: yanma2.instanceId }], { sourcePid: "p2", battle: { attackerColors: ["red"] } })
    assert(!s2.players.p1.hand.includes(C_020), "バトル破壊では手札に戻らない")
    assert(s2.players.p1.trashCards.includes(C_020), "トラッシュへ行く")
    assert(s2.players.p1.reserve === resBefore2 + 1, "ボイドからコアは増えない")
}

console.log("=== 4. BS26-026-3: 運命姫神スクルドLv3（Uトリガーヒット後のアタックによるライフ減少で+1個 / ヒット効果のライフ減では不可） ===")
{
    // 動く盤面: TEST_ULT_DRAGON が Uトリガーヒット後、ブロックされずにアタックでライフを減らす
    const s = game("026-3-ok")
    put(s, "p1", C_026, 4) // Lv3 (cores:4)
    const ult = put(s, "p1", TEST_ULT_DRAGON, 1)
    const idle = put(s, "p1", TEST_ULT_KAKUJIN, 1) // アタックしていない自分のアルティメット（付与の対象外）
    s.players.p2.life = 5
    const oppResBefore = s.players.p2.reserve
    handleAction(s, "p1", { type: "nextPhase" }) // attack step
    const rAtk = handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    passFlash(s) // flash1
    // バトル中（ライフを受ける前）に付与を見る。バトルが終わると期間つきの付与は消える
    const grantedTo = (id: string) => s.timedEffects.some((te) => te.target.kind === "instance" && te.target.instanceId === id && te.content.some((c) => c.type === "grantTrigger"))
    assert(grantedTo(ult.instanceId), "アタックしたアルティメットに付与される")
    assert(!grantedTo(idle.instanceId), "アタックしていないアルティメットには付与されない（inBattle）")
    const rTake = takeLifeAndResolve(s, "p2")
    assert(rTake === null, `防御側がライフで受けられる（結果: ${rTake}）`)
    assert(s.players.p2.life === 3, `アタック1点+スクルド付与1点でライフは3になるはず（実際: ${s.players.p2.life}）`)
    assert(s.players.p2.reserve === oppResBefore + 2, "相手リザーブが+2される")

    // 動かない盤面: Uトリガーのヒット効果によるライフ減少では発火しない（Q4870）
    // TEST_ULT_HIT_CRUSH はアタック時にヒットするとヒット効果でライフ1点減らす。アタック自体はブロックさせる。
    const s2 = game("026-3-ng")
    put(s2, "p1", C_026, 4) // Lv3
    const ult2 = put(s2, "p1", TEST_ULT_HIT_CRUSH, 1)
    const blocker = put(s2, "p2", VANILLA, 1) // BP1000でブロックして破壊される
    s2.players.p2.life = 5
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: ult2.instanceId })
    // Uトリガーヒット効果のライフ減1点のみで、スクルドの追加ライフ減は起きないはず
    assert(s2.players.p2.life === 4, `Uトリガーヒット効果でのライフ減ではスクルド付与は発火しない（実際: ${s2.players.p2.life}）`)
    passFlash(s2)
    handleAction(s2, "p2", { type: "block", instanceId: blocker.instanceId })
    passFlash(s2)
    assert(s2.players.p2.life === 4, "ブロックされたのでアタックでのライフ減は無し")
}

console.log("=== 5. BS26-027-1: 砲神機ヘイムキャノン（Uトリガーガード時回復→アタック不可 / 回復状態なら起きない） ===")
{
    // 動く盤面: 疲労したアルティメットの Uトリガーがガードされたとき、回復してアタック不可になる
    const s = game("027-1-ok", true)
    put(s, "p1", C_027, 1)
    const ult = put(s, "p1", TEST_ULT_DRAGON, 1)
    s.players.p2.deck = [TEST_GUARD_CARD, ...s.players.p2.deck]
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    const rAtk2 = handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    // ガードされたとき任意確認が出るので発動する（option または confirm）
    if (s.pendingChoice && s.pendingChoice.kind === "option") {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options?.[0] ?? "発動する" })
    }
    assert(ult.isRested === false, "アルティメットが回復した")
    passFlash(s)
    if (s.battle) assert(takeLifeAndResolve(s, "p2") === null, "防御側はライフで受けられる")
    passFlash(s)
    // 同じターン中に再アタックしようとすると拒否される（cantAttack）
    const before = s.battle
    const rej = handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    assert(rej !== null && s.battle === before, "このターンはアタックできない")

    // 動かない盤面: 確認で断れば、回復もアタック不可も起きない
    const s2 = game("027-1-ng", true)
    put(s2, "p1", C_027, 1)
    const ult2 = put(s2, "p1", TEST_ULT_DRAGON, 1)
    s2.players.p2.deck = [TEST_GUARD_CARD, ...s2.players.p2.deck]
    handleAction(s2, "p1", { type: "nextPhase" }) // attack step
    const rAtk3 = handleAction(s2, "p1", { type: "attack", instanceId: ult2.instanceId })
    // 確認で断る（「回復させることができる」）。回復も、アタック不可も起きない
    if (s2.pendingChoice && s2.pendingChoice.kind === "option") {
        const rDecline = handleAction(s2, "p1", { type: "resolveChoice" })
        assert(rDecline === null && s2.pendingChoice === null, `確認を断れる（結果: ${rDecline}）`)
    }
    passFlash(s2)
    const cantAttack = s2.timedEffects.some((te) => te.target.kind === "instance" && te.target.instanceId === ult2.instanceId && te.content.some((c) => c.type === "cantAttack"))
    assert(!cantAttack, "確認で断ればアタック不可は付かない")
    assert(ult2.isRested === true, "断ったので回復していない")
}

console.log("=== 6. BS26-032-1: ラドン（相手の効果で手札に戻るとき星将スピリット無償召喚→召喚時発揮→ラドンは手札へ） ===")
{
    const s = game("032-1-ok")
    const radon = put(s, "p1", C_032, 1)
    const otherSeisho = put(s, "p1", C_005, 1) // 別の星将スピリット（005-1の対象）
    s.players.p1.hand.push(C_005) // 手札に星将スピリット（プレアデス・ロックドラゴン）
    s.players.p1.reserve = 5

    // 相手の効果でラドンを手札に戻す（BP3000以下でラドンだけを指定）
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { maxBp: 3000 } })
    assert(s.players.p1.hand.includes(C_032), "ラドン自身は手札に戻っている")
    const summonedSeisho = s.players.p1.field.spirits.find((sp) => sp.cardId === C_005 && sp.instanceId !== otherSeisho.instanceId)
    assert(summonedSeisho !== undefined, "手札の星将スピリットが無償召喚された")
    assert(s.players.p1.field.spirits.includes(otherSeisho) && s.timedEffects.some((te) => te.target.kind === "instance" && te.target.instanceId === otherSeisho.instanceId && te.content.some((c) => c.type === "symbolAdd" && c.color === "red")), "召喚された星将の召喚時効果で赤シンボルが追加されている")

    // 動かない盤面: 自分の効果で戻すときは発揮しない
    const s2 = game("032-1-ng")
    put(s2, "p1", C_032, 1)
    s2.players.p1.hand.push(C_005)
    resolveAction(s2, "p1", null, { type: "return", to: "hand", count: 1, side: "own" })
    assert(s2.players.p1.hand.includes(C_032), "ラドンは手札に戻った")
    assert(s2.players.p1.field.spirits.every((sp) => sp.cardId !== C_005), "自分の効果で戻しても星将は召喚されない")
}

console.log("すべてのチェックに合格しました 🎉（part1219）")
