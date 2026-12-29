// smoke パート2217（BS49-084 天霊王杖ウアス・セプター / WSB-11。docs/design/WAVE1_SAGA_BS49_PLAN.md・WAVE1_SAGA_BS49_PARTS.md・BS49_QA.md Q20691〜Q20694）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { viewFor } from "../../server/src/logic/GameState"
import { effectiveCost, ownFieldSymbolColors } from "../../shared/cost"
import {
    boardResistanceAgainst,
    countSymbols,
    instBaseCost,
    instColors,
    instHasColor,
    instanceSymbolCount,
    matchesBraveCondition,
    matchesNexusBraveCondition,
    ownFieldOnlySymbolColor,
    ownFieldSymbolsOnly,
    ownSymbolColorCount,
} from "../../shared/rules"

const WAS = "BS49-084" // 天霊王杖ウアス・セプター（黄・ブレイヴ・コスト5・神話ブレイヴ）
const ULT_YELLOW = "BS24-073" // アルティメット・ソフィア（黄・アルティメット・コスト6・Lv3でアタック時なし）
const ULT_GREEN = "BS24-067" // アルティメット・トレントン（緑・アルティメット・コスト7・Lv3でアタック時なし）
const ULT_LOW = "BS28-053" // アルティメット・アサシン・ドラゴン（赤・アルティメット・コスト3）
const GW_ISIS = "BS45-X08" // 創界神イシス（黄・創界神・エジット・コスト2）
const GW_OSIRIS = "BS44-X08" // 創界神オシリス（紫・創界神・エジット・コスト2・神シンボルのみ）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（赤・創界神・オリン・コスト2）
const BRAVE_6COLOR = "SD48-X02" // 創界神ネクサス合体中【神域】シンボル6色扱い（赤・神話ブレイヴ）
const SPIRIT_COST5_YG = "BS49-058" // 神華の妖精リム・ゴールド（黄・スピリット・コスト5・軽減[黄][黄][神]）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WAS).name === "天霊王杖ウアス・セプター" && getCard(WAS).type === "brave" && getCard(WAS).cost === 5, "BS49-084 確認")
    assert(getCard(ULT_YELLOW).type === "ultimate" && getCard(ULT_YELLOW).cost === 6 && getCard(ULT_YELLOW).colors.join(",") === "yellow", "BS24-073 確認")
    assert(getCard(ULT_GREEN).type === "ultimate" && getCard(ULT_GREEN).cost === 7 && getCard(ULT_GREEN).colors.join(",") === "green", "BS24-067 確認")
    assert(getCard(ULT_LOW).type === "ultimate" && getCard(ULT_LOW).cost === 3, "BS28-053 確認")
    assert(getCard(GW_ISIS).name === "創界神イシス" && getCard(GW_ISIS).family.includes("エジット") && getCard(GW_ISIS).cost === 2, "BS45-X08 確認")
    assert(getCard(GW_OSIRIS).name === "創界神オシリス" && getCard(GW_OSIRIS).colors.join(",") === "purple", "BS44-X08 確認")
    assert(getCard(GW_APOLLO).name === "創界神アポローン" && !getCard(GW_APOLLO).family.includes("エジット"), "BS44-X07 確認")
    assert(getCard(BRAVE_6COLOR).type === "brave" && getCard(BRAVE_6COLOR).braveKind === "saga", "SD48-X02 確認")
    assert(getCard(SPIRIT_COST5_YG).cost === 5 && getCard(SPIRIT_COST5_YG).reduction.join(",") === "yellow,yellow,god", "BS49-058 確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, brave: ReturnType<typeof createInstance>): void {
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
}

console.log("=== 1. 合体条件（コスト5以上アルティメット / エジット＆創界神ネクサス） ===")
{
    const s = game("2217-cond")
    const uOk = createInstance(ULT_YELLOW, 1, 1)
    const uLow = createInstance(ULT_LOW, 1, 1)
    const sp = createInstance(SPIRIT_COST5_YG, 1, 1)
    const gwOk = createInstance(GW_ISIS, 1, 1)
    const gwNg = createInstance(GW_APOLLO, 1, 1)
    s.players.p1.field.ultimates.push(uOk, uLow)
    s.players.p1.field.spirits.push(sp)
    s.players.p1.field.grandwalkers.push(gwOk, gwNg)
    refreshLevelAsOverrides(s)

    assert(matchesBraveCondition(s, "p1", uOk, WAS), "動く：コスト6アルティメットとは合体できる")
    assert(!matchesBraveCondition(s, "p1", uLow, WAS), "動かない：コスト3アルティメットとは合体できない")
    assert(!matchesBraveCondition(s, "p1", sp, WAS), "動かない：通常スピリットとは合体できない")
    assert(matchesNexusBraveCondition(s, "p1", gwOk, WAS), "動く：エジットを持つ創界神ネクサスとは合体できる")
    assert(!matchesNexusBraveCondition(s, "p1", gwNg, WAS), "動かない：エジットを持たない創界神ネクサスとは合体できない")
}

console.log("=== 2. BS49-084-e1: 合体中はコスト0（アルティメット/創界神どちらも・非合体はコスト5） ===")
{
    const s = game("2217-e1")
    const braveSp = createInstance(WAS, 1, 1)
    s.players.p1.field.spirits.push(braveSp)
    refreshLevelAsOverrides(s)
    assert(instBaseCost(braveSp) === 5, `動かない：スピリット状態では元のコスト5（実際=${instBaseCost(braveSp)}）`)

    const ult = createInstance(ULT_YELLOW, 1, 1)
    const braveU = createInstance(WAS, 1, 0)
    s.players.p1.field.ultimates.push(ult)
    combine(s, "p1", ult, braveU)
    assert(instBaseCost(ult) === 6, `動く(アルティメット合体中)：コスト6+0=6（実際=${instBaseCost(ult)}）`)

    const gw = createInstance(GW_ISIS, 1, 1)
    const braveG = createInstance(WAS, 1, 0)
    s.players.p1.field.grandwalkers.push(gw)
    combine(s, "p1", gw, braveG)
    assert(instBaseCost(gw) === 2, `動く(創界神合体中)：コスト2+0=2（実際=${instBaseCost(gw)}）`)
}

console.log("=== 3. BS49-084-e2: 黄1色アルティメット合体中アタック時（任意ライフ1ボイド→バトル中完全耐性） ===")
{
    // 動く：黄1色アルティメット＋対話ありで承認 → ライフ-1＆完全耐性
    const s = game("2217-e2-ok", true)
    s.phase = "attack"
    const ult = createInstance(ULT_YELLOW, 1, 1)
    const brave = createInstance(WAS, 1, 0)
    s.players.p1.field.ultimates.push(ult)
    combine(s, "p1", ult, brave)
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    assert(atkErr === null, `アタック宣言が成立する（err=${atkErr}）`)
    assert(s.pendingChoice !== null, "動く：黄1色＆ライフありなら確認が出る")
    const lifeBefore = s.players.p1.life
    const ansErr = handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(ansErr === null, `確認への応答が成立する（err=${ansErr}）`)
    assert(s.players.p1.life === lifeBefore - 1, `ライフが1減ってボイドへ置かれた（${lifeBefore} -> ${s.players.p1.life}）`)
    const immune = boardResistanceAgainst(s, "p1", ult, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["red"] })
    assert(immune !== null, "動く：このバトル中相手の効果を受けない")

    // 動く（辞退）：任意なので断れる
    const sDecline = game("2217-e2-decline", true)
    sDecline.phase = "attack"
    const ultD = createInstance(ULT_YELLOW, 1, 1)
    const braveD = createInstance(WAS, 1, 0)
    sDecline.players.p1.field.ultimates.push(ultD)
    combine(sDecline, "p1", ultD, braveD)
    assert(handleAction(sDecline, "p1", { type: "attack", instanceId: ultD.instanceId }) === null, "辞退テスト：アタック成立")
    assert(sDecline.pendingChoice !== null, "辞退テスト：確認が出る")
    assert(handleAction(sDecline, "p1", { type: "resolveChoice" }) === null, "辞退の応答が成立する")
    assert(sDecline.players.p1.life === 5, "辞退したらライフは減らない")
    assert(
        boardResistanceAgainst(sDecline, "p1", ultD, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["red"] }) === null,
        "辞退したら耐性は付かない",
    )

    // 動かない（混色アルティメット：緑＋黄）
    const sMulti = game("2217-e2-multi", true)
    sMulti.phase = "attack"
    const ultG = createInstance(ULT_GREEN, 1, 1)
    const braveG = createInstance(WAS, 1, 0)
    sMulti.players.p1.field.ultimates.push(ultG)
    combine(sMulti, "p1", ultG, braveG)
    assert(handleAction(sMulti, "p1", { type: "attack", instanceId: ultG.instanceId }) === null, "混色テスト：アタック成立")
    assert(sMulti.pendingChoice === null, "動かない：緑＋黄の混色アルティメットでは聞かれない")
    assert(sMulti.players.p1.life === 5, "動かない：ライフも減らない")
    assert(
        boardResistanceAgainst(sMulti, "p1", ultG, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["red"] }) === null,
        "動かない：耐性も付かない",
    )

    // 動かない（ライフ不足：0個では聞かれない）
    const sNoLife = game("2217-e2-nolife", true)
    sNoLife.phase = "attack"
    sNoLife.players.p1.life = 0
    const ultN = createInstance(ULT_YELLOW, 1, 1)
    const braveN = createInstance(WAS, 1, 0)
    sNoLife.players.p1.field.ultimates.push(ultN)
    combine(sNoLife, "p1", ultN, braveN)
    assert(handleAction(sNoLife, "p1", { type: "attack", instanceId: ultN.instanceId }) === null, "ライフ0テスト：アタック成立")
    assert(sNoLife.pendingChoice === null, "動かない：ライフが足りないときは聞かない")
    assert(
        boardResistanceAgainst(sNoLife, "p1", ultN, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["red"] }) === null,
        "動かない：ライフ不足では耐性も付かない",
    )
}

console.log("=== 4. BS49-084-e3 (WSB-11): 相手創界神のシンボル黄固定・色変更不可・お互いのシンボル扱い ===")
{
    const s = game("2217-e3")
    const myGw = createInstance(GW_OSIRIS, 1, 1)
    const was = createInstance(WAS, 1, 0)
    const oppGw = createInstance(GW_OSIRIS, 1, 1)
    s.players.p1.field.grandwalkers.push(myGw)
    s.players.p2.field.grandwalkers.push(oppGw)
    combine(s, "p1", myGw, was)

    // Q20691: 相手の紫創界神ネクサスのカードの色は変わらない
    assert(instHasColor(oppGw, "purple") && !instHasColor(oppGw, "yellow") && instColors(oppGw).join(",") === "purple", "Q20691: 相手創界神のカード色は紫のまま")

    // Q20692・Q20693: 相手創界神のシンボルは黄に置換され、神軽減不可・お互いの黄シンボルとして数える
    // p1 側：自分の創界神オシリス(神1)+合体ウアス(黄1)＋相手の創界神オシリス(共有黄1) ＝ 黄2・神1
    assert(countSymbols(s.players.p1, ["yellow"]) === 2, `Q20692: p1の黄シンボルは2（実際=${countSymbols(s.players.p1, ["yellow"])}）`)
    assert(countSymbols(s.players.p1, ["god"]) === 1, `p1の神シンボルは自分のオシリスの1のみ（実際=${countSymbols(s.players.p1, ["god"])}）`)
    // p2 側：相手の創界神オシリス(黄1に置換、神0)
    assert(countSymbols(s.players.p2, ["yellow"]) === 1, `Q20693: p2の黄シンボルは1（実際=${countSymbols(s.players.p2, ["yellow"])}）`)
    assert(countSymbols(s.players.p2, ["god"]) === 0, `Q20693: p2の神シンボルは0（実際=${countSymbols(s.players.p2, ["god"])}）`)

    // 軽減計算とサーバー/クライアント一致（audit:parity 相当）
    const cardYG = getCard(SPIRIT_COST5_YG) // コスト5・軽減[黄][黄][神]
    const srvCostP1 = effectiveCost(s, "p1", cardYG) // 5 - 黄2 - 神1 = 2
    const cliCostP1 = effectiveCost(viewFor(s, { kind: "player", pid: "p1" }), "p1", cardYG)
    assert(srvCostP1 === 2 && cliCostP1 === 2, `Q20692+parity: p1コスト=${srvCostP1}/画面=${cliCostP1}（期待2）`)

    const srvCostP2 = effectiveCost(s, "p2", cardYG) // 5 - 黄1 - 神0 = 4
    const cliCostP2 = effectiveCost(viewFor(s, { kind: "player", pid: "p2" }), "p2", cardYG)
    assert(srvCostP2 === 4 && cliCostP2 === 4, `Q20693+parity: p2コスト=${srvCostP2}/画面=${cliCostP2}（期待4）`)

    // 条件・色数集計も1か所の関数で揃う
    assert(ownFieldOnlySymbolColor(s, "p2", "yellow"), "p2は黄シンボルのみと判定される")
    assert(!ownFieldSymbolsOnly(s, "p2", ["god"]), "p2は神シンボルのみではない")
    assert(ownFieldSymbolsOnly(s, "p1", ["yellow", "purple", "god"]), "p1は黄・紫・神シンボルのみ（オシリスの紫/神＋ウアスと共有の黄）")
    assert(!ownFieldSymbolsOnly(s, "p1", ["purple", "god"]), "p1に黄シンボルが含まれている")
    assert(ownSymbolColorCount(s.players.p2) === 1, "p2のシンボル色数は1")
    assert(ownFieldSymbolColors(s, "p2").has("yellow") && ownFieldSymbolColors(s, "p2").size === 1, "ownFieldSymbolColors(p2) も黄のみ")

    // Q20694: 他の効果で色は変わらない（「6色としても扱う」追加が後でも先でも同じ結果）
    const oppBrave = createInstance(BRAVE_6COLOR, 1, 0) // 赤シンボル1つ＋【神域】シンボル6色扱い
    combine(s, "p2", oppGw, oppBrave)
    assert(instanceSymbolCount(oppGw) === 2, `相手創界神+神話ブレイヴのシンボル数は2（実際=${instanceSymbolCount(oppGw)}）`)
    assert(countSymbols(s.players.p2, ["yellow"]) === 2, `Q20694(後追加): p2の黄シンボルは2（実際=${countSymbols(s.players.p2, ["yellow"])}）`)
    assert(countSymbols(s.players.p2, ["red"]) === 0, `Q20694(後追加): p2の赤シンボルは0（実際=${countSymbols(s.players.p2, ["red"])}）`)
    assert(countSymbols(s.players.p2, ["god"]) === 0, `Q20694(後追加): p2の神シンボルは0`)
    assert(countSymbols(s.players.p1, ["yellow"]) === 3, `Q20694(後追加): p1の黄シンボルは自分1+共有2=3（実際=${countSymbols(s.players.p1, ["yellow"])}）`)
    assert(countSymbols(s.players.p1, ["red"]) === 0, `Q20694(後追加): p1の赤シンボルは0`)
    assert(ownFieldSymbolColors(s, "p2").size === 1 && ownFieldSymbolColors(s, "p2").has("yellow"), "Q20694: ownFieldSymbolColors にも赤が漏れない")

    // 逆順（色追加が先、ウアス合体が後）でも同じ結果
    const sRev = game("2217-e3-rev")
    const oppGwR = createInstance(GW_OSIRIS, 1, 1)
    const oppBraveR = createInstance(BRAVE_6COLOR, 1, 0)
    sRev.players.p2.field.grandwalkers.push(oppGwR)
    combine(sRev, "p2", oppGwR, oppBraveR)
    assert(countSymbols(sRev.players.p2, ["red"]) === 2, "ウアス合体前：p2は赤シンボル2つとして数えられる")
    const myGwR = createInstance(GW_OSIRIS, 1, 1)
    const wasR = createInstance(WAS, 1, 0)
    sRev.players.p1.field.grandwalkers.push(myGwR)
    combine(sRev, "p1", myGwR, wasR)
    assert(countSymbols(sRev.players.p2, ["red"]) === 0 && countSymbols(sRev.players.p2, ["yellow"]) === 2, "Q20694(先追加): ウアス合体後は黄2・赤0")
    assert(countSymbols(sRev.players.p1, ["yellow"]) === 3 && countSymbols(sRev.players.p1, ["red"]) === 0, "Q20694(先追加): p1も黄3・赤0")

    // 動かない：ブレイヴが離れたら元の色に戻る
    myGw.braveRefs = []
    s.players.p1.field.combinedBraves = []
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p2, ["god"]) === 1, `離脱後：p2の神シンボルが1に戻る（実際=${countSymbols(s.players.p2, ["god"])}）`)
    assert(countSymbols(s.players.p2, ["red"]) === 2, `離脱後：p2の6色扱いが復活し赤2（実際=${countSymbols(s.players.p2, ["red"])}）`)
    assert(countSymbols(s.players.p1, ["yellow"]) === 0, `離脱後：p1の共有黄シンボルが消える（実際=${countSymbols(s.players.p1, ["yellow"])}）`)

    // 動かない：アルティメットと合体中は【神域】が働かない
    const sUlt = game("2217-e3-ult")
    const ult = createInstance(ULT_YELLOW, 1, 3)
    const wasU = createInstance(WAS, 1, 0)
    const oppGwU = createInstance(GW_OSIRIS, 1, 1)
    sUlt.players.p1.field.ultimates.push(ult)
    sUlt.players.p2.field.grandwalkers.push(oppGwU)
    combine(sUlt, "p1", ult, wasU)
    assert(countSymbols(sUlt.players.p2, ["god"]) === 1 && countSymbols(sUlt.players.p2, ["yellow"]) === 0, "動かない：アルティメット合体中は相手創界神のシンボルを変えない")
}

console.log("=== 5. シンボルの数え方をまとめた影響：ダブルハートと2色のシンボル・究極としても扱うシンボル ===")
{
    const s = game("double-heart-two-colors")
    const two = createInstance("BS49-038", s.turn, 1) // 重殻騎士ガンゾウム（緑・白のシンボル）
    s.players.p1.field.spirits.push(two)
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["green"]) === 1 && countSymbols(s.players.p1, ["white"]) === 1, "使う前：緑1・白1")
    resolveAction(s, "p1", null, { type: "timedEffect", content: [{ type: "symbolAdd" }], duration: "turn", side: "own" }, two.instanceId, undefined, "magic")
    assert(countSymbols(s.players.p1, ["green"]) === 2, "増えた1つは緑としても数える")
    assert(countSymbols(s.players.p1, ["white"]) === 2, "増えた1つは白としても数える")
    assert(countSymbols(s.players.p1, ["green", "white"]) === 3, "合計は3つ")

    const sGod = game("only-yellow-god")
    sGod.players.p1.field.grandwalkers.push(createInstance(GW_OSIRIS, sGod.turn, 0))
    refreshLevelAsOverrides(sGod)
    assert(ownFieldSymbolsOnly(sGod, "p1", ["purple", "god"]), "神と紫だけなら成立する")
    const sUltAs = game("also-ultimate")
    sUltAs.players.p1.field.grandwalkers.push(createInstance(GW_ISIS, sUltAs.turn, 1))
    refreshLevelAsOverrides(sUltAs)
    assert(!ownFieldSymbolsOnly(sUltAs, "p1", ["yellow", "god"]), "Q7494：究極としても扱うイシスがあれば「黄/神シンボルしかない」は成立しない")
}

console.log("すべてのチェックに合格しました 🎉（part2217）")
