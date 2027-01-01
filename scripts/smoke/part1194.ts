// smoke パート1194（PROMO14 u05: P14-X01 合体できるブレイヴの色条件つき上限・P14-X07 コスト合計・P14-39 ヒット後の究極シンボル・P14-X02 究極シンボルの色。docs/design/PROMO14_PLAN_P14.md）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { scenario } from "./scenario"
import { attachBrave } from "../../server/src/logic/brave"
import { canCombineBraveCount } from "../../shared/summon"
import { countSymbols, instanceSymbolCount } from "../../shared/rules/symbols"
import { timedContentsFor } from "../../shared/rules/constraints"
import { countEffectCounter } from "../../server/src/logic/EffectModules"

const PENTAN = "P14-X01" // シャイニング・ペンタン・オーバーレイ（黄・コスト8）
const RED_BRAVE = "BS11-049" // ジャンビ・オレピス（赤）
const YELLOW_BRAVE = "BS11-057" // バタホルン（黄）
const WHITE_BRAVE = "BS11-055" // ジャノメ・シールダー（白）
const SIEGFRIED = "P14-X07" // 龍皇ジークフリード30（赤・コスト6）
const GODZILLA = "P14-43" // GODZILLA ゴジラ（赤・コスト8）
const GANDINOS = "P14-X04" // アルティメット・ガンディノス（赤・コスト7）
const HERO = "P14-X02" // アルティメット・ヒーロードラゴン（赤・コスト5）
const NOVA = "P14-39" // ハイパーノヴァ・ドラゴン（赤・コスト6）
const WALKURE = "P14-07" // アルティメット・ワルキューレ（白・コスト4）
const JEWEL = "P14-15" // アルティメット・ジュエルグα（緑・コスト5）
const COST3 = "BS01-008" // メタルバーン（コスト3）
const COST4 = "BS01-089" // デュアルキャノン・ベル（コスト4）
const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [[PENTAN, "シャイニング・ペンタン・オーバーレイ"], [RED_BRAVE, "ジャンビ・オレピス"], [YELLOW_BRAVE, "バタホルン"], [WHITE_BRAVE, "ジャノメ・シールダー"], [SIEGFRIED, "龍皇ジークフリード30"], [GODZILLA, "GODZILLA ゴジラ"], [GANDINOS, "アルティメット・ガンディノス"], [HERO, "アルティメット・ヒーロードラゴン"], [NOVA, "ハイパーノヴァ・ドラゴン"], [WALKURE, "アルティメット・ワルキューレ"], [VAN, "ロクケラトプス"]]
    for (const [id, n] of names) assert(getCard(id).name === n, `${id} は ${n}`)
    assert(getCard(RED_BRAVE).type === "brave" && getCard(RED_BRAVE).colors[0] === "red", "赤のブレイヴ")
    assert(getCard(YELLOW_BRAVE).colors[0] === "yellow" && getCard(WHITE_BRAVE).colors[0] === "white", "黄・白のブレイヴ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array.from({ length: 40 }, () => VAN)
    s.players.p2.deck = Array.from({ length: 40 }, () => VAN)
    return s
}

function host(s: GameState, cardId: string, braves: string[]) {
    const inst = createInstance(cardId, s.turn, 3)
    s.players.p1.field.spirits.push(inst)
    for (const b of braves) attachBrave(s, "p1", inst, createInstance(b, s.turn, 0))
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== X01-1 動く：ペンタンは赤/紫/黄のブレイヴ2つまでと合体できる ===")
{
    const s = game("x01-ok0")
    assert(canCombineBraveCount(s, "p1", host(s, PENTAN, []), WHITE_BRAVE), "ブレイヴ0個なら色を問わず1つ目は合体できる")
    const t = game("x01-ok1")
    assert(canCombineBraveCount(t, "p1", host(t, PENTAN, [RED_BRAVE]), YELLOW_BRAVE), "赤のブレイヴ1つの上に黄のブレイヴを合体できる")
}
console.log("=== X01-1 動かない：色が合わない・3つ目・ペンタン以外 ===")
{
    const a = game("x01-ng-white-new")
    assert(!canCombineBraveCount(a, "p1", host(a, PENTAN, [RED_BRAVE]), WHITE_BRAVE), "2つ目が白のブレイヴなら合体できない")
    const b = game("x01-ng-white-held")
    assert(!canCombineBraveCount(b, "p1", host(b, PENTAN, [WHITE_BRAVE]), YELLOW_BRAVE), "すでに白のブレイヴと合体していれば、黄を足せない（Q17918「いいえ、できません。」）")
    const c = game("x01-ng-three")
    assert(!canCombineBraveCount(c, "p1", host(c, PENTAN, [RED_BRAVE, YELLOW_BRAVE]), RED_BRAVE), "3つ目は合体できない")
    const d = game("x01-ng-other")
    assert(!canCombineBraveCount(d, "p1", host(d, GODZILLA, [RED_BRAVE]), YELLOW_BRAVE), "ペンタン以外のスピリットは2つ目を合体できない")
}

// ---- X07-2 コスト合計 ----
const WAL = "アルティメット・ワルキューレ"
const attackScene = (name: string, ultimates: { card: string; label?: string }[], godzillas: number, expect: string[]): void => {
    scenario({
        name,
        start: {
            phase: "attack",
            me: { spirits: [{ card: SIEGFRIED, label: "ジーク", cores: 5 }, ...Array.from({ length: godzillas }, (_, i) => ({ card: GODZILLA, label: `ゴジラ${i + 1}` }))], ultimates },
            opp: { ultimates: [{ card: WALKURE, label: WAL, cores: 1 }], spirits: [{ card: VAN, label: "相手バニラ" }] },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("ジーク") })
        },
        expect,
        ignore: /トラッシュのコア|疲労|^自分\.リザーブ|^相手\.リザーブ/,
        mirror: false,
    })
}
console.log("=== X07-2 動く：コスト合計30（6＋8×3）でBP30000以下の相手アルティメットを破壊。相手のスピリットは残る ===")
attackScene("x07-ok", [], 3, [`相手.${WAL}.場所: アルティメット → なし`, `相手.トラッシュ: なし → ${WAL}`])
console.log("=== X07-2 動かない：コスト合計29（6＋8×2＋アルティメット7）なら不発。アルティメットのコストも合計に入る ===")
attackScene("x07-ng-29", [{ card: GANDINOS, label: "ガンディノス" }], 2, [])
console.log("=== N3 コスト合計の数え方：スピリットとアルティメットの両方を数える ===")
{
    const s = game("x07-count")
    host(s, SIEGFRIED, [])
    s.players.p1.field.ultimates.push(createInstance(GANDINOS, s.turn, 1))
    host(s, GODZILLA, [])
    host(s, GODZILLA, [])
    host(s, VAN, [])
    assert(countEffectCounter(s, "p1", "p2", null, "ownSpiritsCostTotal") === 6 + 7 + 8 + 8 + 1, "コスト合計は30")
}

// ---- P14-39 ヒット後の究極シンボル・X02 究極シンボルの色 ----
const hitScene = (name: string, nova: boolean, deckTop: string, symbols: number): void => {
    scenario({
        name,
        start: {
            phase: "attack",
            me: { ultimates: [{ card: HERO, label: "ヒーロー", cores: 3 }], spirits: nova ? [{ card: NOVA, label: "ノヴァ" }] : [{ card: VAN }] },
            opp: { deck: [deckTop, ...Array.from({ length: 39 }, () => VAN)] },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("ヒーロー") })
            assert(instanceSymbolCount(t.inst("ヒーロー")) === symbols, `${name}: ヒーローのシンボル数は ${symbols}`)
        },
        expect: [],
        ignore: /.*/,
        mirror: false,
    })
}
console.log("=== 39-1 動く：コスト1の札でヒットしたアルティメットに究極シンボル1つ（ヒーローは Lv4・シンボル1→2） ===")
hitScene("p14-39-ok", true, VAN, 2)
console.log("=== 39-1 動かない：ノヴァがいない／ガード（コストが5以上でヒットしない） ===")
hitScene("p14-39-no-nova", false, VAN, 1)
hitScene("p14-39-guard", true, GODZILLA, 1)
console.log("=== X02-2 動く：Lv3 以上は自分の究極シンボルを赤のシンボルとしても数える。動かない：Lv が足りない／別のアルティメット ===")
{
    const s = game("x02-red")
    s.players.p1.field.ultimates.push(createInstance(HERO, s.turn, 1)) // Lv3
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["red"], true) === 1, "ヒーローの究極シンボルが赤として数えられる")
    const t = game("x02-white")
    t.players.p1.field.ultimates.push(createInstance(WALKURE, t.turn, 1))
    refreshLevelAsOverrides(t)
    assert(countSymbols(t.players.p1, ["red"], true) === 0, "ほかのアルティメットの究極シンボルは赤にならない")
}

// ---- 15-3 クリティカルヒット：相手にスピリットがいなくても、コスト3以下ならバースト封じは起きる ----
const critScene = (name: string, deckTop: string, locked: boolean): void => {
    scenario({
        name,
        start: { phase: "attack", me: { ultimates: [{ card: JEWEL, label: "ジュエル", cores: 3 }] }, opp: { deck: [deckTop, ...Array.from({ length: 39 }, () => VAN)] } },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("ジュエル") })
            assert(timedContentsFor(t.state, t.opp).some((c) => c.type === "battleLock" && c.lock === "burst") === locked, `${name}: 相手のバースト封じは ${locked}`)
        },
        expect: [],
        ignore: /.*/,
        mirror: false,
    })
}
console.log("=== 15-3 動く：コスト3の札でヒット（相手のスピリットがいなくても）。動かない：コスト4の札なら封じない／ガード ===")
critScene("p14-15-cost3", COST3, true)
critScene("p14-15-cost4", COST4, false)
critScene("p14-15-guard", GODZILLA, false)

console.log("すべてのチェックに合格しました 🎉（part1194）")
