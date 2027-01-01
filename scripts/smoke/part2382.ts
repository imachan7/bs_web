// smoke パート2382（転醒編 BS52・BS53 u03・u04・u05 の36枚・89エントリ。#2621 PR③）
// BS53-016・BS53-053 は既存部品不足のため未実装（PR本文参照）
// 参照：docs/design/BS5253_PLAN_basic.md、BS52_QA.md・BS53_QA.md
import {
    act,
    assert,
    createGame,
    declareBlock,
    enableSoulCore,
    effectiveBp,
    effectiveCost,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasFamily,
    takeLifeAndResolve,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { hasGlobalConstraint, hasHeavyArmorAgainst, instHasColor, timedAllFlashLocked } from "../../shared/rules"
import { cardFamilies } from "../../shared/rules/keywordState"
import { payAssistCandidates } from "../../shared/rules/activation"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GREEN_OPENER = "BS47-029" // ゴッドシーカー 天空鳥キジバトゥーラ（緑・召喚時オープン）
const DAN_GW = "BS48-SP01" // 馬神 弾（赤創界神）
const BLUE_NEXUS = "BS03-113" // 力奪う凱旋門（青ネクサス・コスト3）
const SHUKUN = "BS31-X01" // 戦国龍ソウルドラゴン（主君・コスト7）
const COST6 = "BS01-X01" // 龍皇ジークフリード（コスト6）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4）
const HEAVY_PURPLE = "BS13-030" // リーサルウェポンドラゴン（白・重装甲：紫）
const DIONYSUS = "BS51-X09" // 創界神ディオニュソス（紫創界神）
const LV1ZERO = "BSC17-X02" // 骸皇アルティメット・ギ・ガッシャ（無魔のLv1コスト0）

console.log("=== 前提: カードの機械確認 ===")
{
    const expect: [string, string, string][] = [
        ["BS52-RV001", "リザドエッジ", "spirit"], ["BS52-RV007", "選ばれし探索者アレックス", "spirit"],
        ["BS52-X02", "冥府骸騎士アジャクシオン", "spirit"], ["BS53-001", "フターゴリザード", "spirit"],
        ["BS53-003", "イグナイト・ドラゴン", "spirit"], ["BS53-005", "幻炎龍クリムゾン・ミラージュ", "spirit"],
        ["BS53-006", "ドラグノ重装兵", "spirit"], ["BS53-009", "機導大将軍ムラマサ・ドラゴン", "spirit"],
        ["BS53-013", "キャメロット・ナイトX", "spirit"], ["BS53-014", "パイオニア 吸血鬼アンジィ", "spirit"],
        ["BS53-015", "冥府術師ドミナス", "spirit"],
        ["BS53-019", "闇騎士ランスロットX", "spirit"], ["BS53-022", "竜騎士アルベール", "spirit"],
        ["BS53-023", "五線獣アルパスコア", "spirit"], ["BS53-024", "シールド・ビートル", "spirit"],
        ["BS53-026", "ラケット・ハミバ", "spirit"], ["BS53-036", "シールド・ラーテル", "spirit"],
        ["BS53-037", "ダイヤモンド・ベタ", "spirit"], ["BS53-039", "天照機巧・第六位イシコリドメ", "spirit"],
        ["BS53-047", "パイオニア 力天使ファナエル", "spirit"],
        ["BS53-055", "WBSレスラー クライド", "spirit"], ["BS53-060", "WBSレスラー シュリア", "spirit"],
        ["BS53-065", "龍の聖剣", "nexus"], ["BS53-067", "ネクサスハザード", "magic"],
        ["BS53-075", "ポムポムポムボム", "magic"], ["BS53-CP02", "「憂鬱の魔王」ベールフェゴル", "spirit"],
        ["BS53-CP04", "「百獣」ヴァイスレーベ", "spirit"], ["BS53-CP05", "「双龍頭領」アオバ", "spirit"],
        ["BS53-CP06", "「深海の主」アレシャンド", "spirit"], ["BS53-CP09", "アイリエッタ・ラッシュ", "nexus"],
        ["BS53-CP10", "アッシュ・クロード", "nexus"], ["BS53-CP11", "ノノイン・ニルオン", "nexus"],
        ["BS53-CP12", "ヒナリア・ダーケンド", "nexus"], ["BS53-RV005", "オリンピアの天使ファレグ", "spirit"],
        ["BS53-RV006", "帝釈天将インドラ", "spirit"], ["BS53-X04", "零騎女王クイン・フローレス", "spirit"],
    ]
    for (const [id, name, type] of expect) assert(getCard(id).name === name && getCard(id).type === type, `${id}は${name}`)
    assert(getCard(VANILLA).cost === 1 && getCard(GREEN_OPENER).colors.includes("green"), "補助カード確認")
    assert(getCard(ULTIMATE).type === "ultimate" && getCard(DIONYSUS).name === "創界神ディオニュソス", "アルティメット・ディオニュソス確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

// 選択待ちを肯定側で答え切る（希望の文言・対象を優先、それ以外は先頭）
function drain(s: GameState, prefer: string[] = []): void {
    for (let i = 0; i < 60 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        const numeric = pc.options?.filter((o) => /^\d+$/.test(o)).sort((a, b) => Number(b) - Number(a))[0]
        const option = prefer.map((p) => pc.options?.find((o) => o.includes(p))).find((o) => o !== undefined)
            ?? numeric
            ?? pc.options?.find((o) => !/しない|発揮しない|加えない/.test(o))
            ?? pc.options?.[0]
        if (option !== undefined) {
            if (handleAction(s, pc.pid, { type: "resolveChoice", option }) !== null) break
        } else if ((pc.candidates?.length ?? 0) > 0) {
            const unselected = pc.candidates!.filter((id) => !(pc.selectedIds ?? []).includes(id))
            if (pc.selectedIds !== undefined && unselected.length === 0) {
                if (handleAction(s, pc.pid, { type: "resolveChoice" }) !== null) break
                continue
            }
            const pool = pc.selectedIds !== undefined ? unselected : pc.candidates!
            const id = prefer.find((p) => pool.includes(p)) ?? pool[0]!
            if (handleAction(s, pc.pid, { type: "resolveChoice", instanceId: id }) !== null) break
        } else if (pc.cardIndices?.[0] !== undefined) {
            if (handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0] }) !== null) break
        } else if (handleAction(s, pc.pid, { type: "resolveChoice" }) !== null) break
    }
}
function fieldHas(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses, ...f.grandwalkers].some((x) => x.cardId === cardId)
}
function attackDeclare(s: GameState, pid: PlayerId, attacker: CardInstance): void {
    s.phase = "attack"
    s.turnPlayer = pid
    assert(act(s, pid, { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    drain(s)
}
function attackLife(s: GameState, pid: PlayerId, attacker: CardInstance): void {
    attackDeclare(s, pid, attacker)
    takeLifeAndResolve(s, pid === "p1" ? "p2" : "p1")
    drain(s)
}
function castFlash(s: GameState, cardId: string): void {
    const attacker = putOnField(s, "p1", VANILLA, 1)
    attackDeclare(s, "p1", attacker)
    if (s.priorityPlayer !== "p1") act(s, s.priorityPlayer, { type: "pass" })
    s.players.p1.hand = [cardId]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, `${cardId} フラッシュ使用`)
    drain(s)
}

console.log("=== BS52-RV001 Lv2自分のアタックステップ、起幻・赤が戻されるとき疲労で残る／破壊では残れない ===")
{
    const s = game("rv001", true)
    putOnField(s, "p1", "BS52-RV001", 2)
    const ally = putOnField(s, "p1", "BS53-001", 1)
    const opp = putOnField(s, "p2", VANILLA, 1)
    s.phase = "attack"
    resolveAction(s, "p2", opp, { type: "return", to: "hand", count: 1, filter: { family: "起幻" } })
    drain(s, ["残る", ally.instanceId])
    assert(fieldHas(s, "p1", "BS53-001") && ally.isRested, "RV001-e1: 疲労状態でフィールドに残る")
    const s2 = game("rv001-destroy", true)
    putOnField(s2, "p1", "BS52-RV001", 2)
    putOnField(s2, "p1", "BS53-001", 1)
    const opp2 = putOnField(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    const ally2 = s2.players.p1.field.spirits.find((x) => x.cardId === "BS53-001")!
    resolveAction(s2, "p2", opp2, { type: "destroy", count: 1, filter: { family: "起幻" } })
    drain(s2, [ally2.instanceId])
    assert(!fieldHas(s2, "p1", "BS53-001"), "RV001: 破壊では残れない")
}

console.log("=== BS52-RV007 セット/トラッシュ耐性／バースト召喚後バトル終了でアタックステップ終了／シンボル色／メイン起動（同名1回） ===")
{
    const s = game("rv007-trash", true)
    s.players.p1.trashCards = ["BS52-RV007"]
    const opp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "moveCards", from: "trash", side: "opponent", dest: "excluded", count: 1, pick: { name: "選ばれし探索者アレックス" } })
    drain(s)
    assert(s.players.p1.trashCards.includes("BS52-RV007"), "RV007-e2: トラッシュで一切の効果を受けない")
    const s2 = game("rv007-burst", true)
    placeBurst(s2, "p1", "BS52-RV007")
    const attacker = putOnField(s2, "p2", VANILLA, 1)
    attackDeclare(s2, "p2", attacker)
    takeLifeAndResolve(s2, "p1")
    drain(s2, ["発動する"])
    assert(fieldHas(s2, "p1", "BS52-RV007"), "RV007-e3: バーストで無償召喚")
    assert(s2.phase !== "attack", "RV007-e3: バトル終了でアタックステップが終わる")
    const inst = s2.players.p1.field.spirits.find((x) => x.cardId === "BS52-RV007")!
    assert(instanceSymbolCount(inst) === 1, "RV007-e4: シンボルの数は増えない")
    const s3 = game("rv007-act", true)
    const me = putOnField(s3, "p1", "BS52-RV007", 1)
    const me2 = putOnField(s3, "p1", "BS52-RV007", 1)
    assert(act(s3, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS52-RV007-e5" }) === null, "RV007-e5: メイン起動")
    drain(s3, ["ドロー"])
    assert(me.isRested && s3.players.p1.hand.length === 1, "RV007-e5: 疲労して1枚ドロー")
    const err = act(s3, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BS52-RV007-e5" })
    drain(s3)
    assert(err !== null || s3.players.p1.hand.length === 1, "RV007-e5: 同名2体目では同じターンに使えない（Q8259）")
}

console.log("=== BS52-X02 コア0で相手効果を受けない／アタック時回復／ブロック時無色で重装甲：紫を破壊 ===")
{
    const s = game("x02", true)
    putOnField(s, "p1", LV1ZERO, 1)
    const me = putOnField(s, "p1", "BS52-X02", 0)
    const opp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { kinds: ["spirit"], family: "無魔" } })
    drain(s)
    assert(fieldHas(s, "p1", "BS52-X02"), "X02-e1: コア0の間は相手の効果を受けない")
    attackDeclare(s, "p1", me)
    assert(!me.isRested, "X02-e2: コア0のアタック時に回復できる")
    takeLifeAndResolve(s, "p2")
    drain(s)
    const s2 = game("x02-block", true)
    const me2 = putOnField(s2, "p1", "BS52-X02", 1)
    const blocker = putOnField(s2, "p2", HEAVY_PURPLE, 1)
    assert(hasHeavyArmorAgainst(blocker, ["purple"], s2), "前提: ブロッカーは重装甲：紫")
    attackDeclare(s2, "p1", me2)
    assert(declareBlock(s2, "p2", blocker.instanceId) === null, "X02: ブロック宣言")
    drain(s2)
    assert(!fieldHas(s2, "p2", HEAVY_PURPLE), "X02-e3: 無色として扱い重装甲：紫のブロッカーを破壊")
    assert(instHasColor(me2, "purple"), "X02-e3: 解決後は紫に戻る（Q8262）")
    // 【連刃】で2体にブロックされても、破壊対象はブロックした相手に固定で選択余地は無い
    const s3 = game("x02-renjin", true)
    const me3 = putOnField(s3, "p1", "BS52-X02", 5)
    const b1 = putOnField(s3, "p2", VANILLA, 1)
    const b2 = putOnField(s3, "p2", VANILLA, 1)
    attackDeclare(s3, "p1", me3)
    s3.battle!.renjin = { sourceInstanceId: me3.instanceId, seq: 1, sourceColors: ["purple"] }
    assert(declareBlock(s3, "p2", b1.instanceId) === null, "X02: 1体目ブロック宣言")
    handleAction(s3, "p2", { type: "resolveChoice", instanceId: b2.instanceId })
    assert(s3.pendingChoice === null || (s3.pendingChoice.candidates ?? []).length === 0, "X02-e3: 破壊対象の選択は聞かれない")
    drain(s3)
    const remaining3 = s3.players.p2.field.spirits.map((x) => x.instanceId)
    assert(!remaining3.includes(b1.instanceId) && remaining3.includes(b2.instanceId), "X02-e3: イベント対象のブロッカーだけ破壊される")
    // アルティメットにブロックされたときは破壊しない（スピリットだけ）
    const s4 = game("x02-ult-block", true)
    const me4 = putOnField(s4, "p1", "BS52-X02", 5)
    const ultBlocker = putOnField(s4, "p2", ULTIMATE, 1)
    attackDeclare(s4, "p1", me4)
    assert(declareBlock(s4, "p2", ultBlocker.instanceId) === null, "X02: アルティメットでブロック宣言")
    drain(s4)
    assert(fieldHas(s4, "p2", ULTIMATE), "X02-e3: ブロックしたアルティメットは破壊しない")
}

console.log("=== BS53-001 Lv2自分のアタックステップ、醒皇すべてBP+5000 ===")
{
    const s = game("001")
    putOnField(s, "p1", "BS53-001", 2)
    const ally = putOnField(s, "p1", "BS53-X04", 1)
    const mainBp = effectiveBp(s, "p1", ally)
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", ally) === mainBp + 5000, "001-e1: アタックステップ中だけBP+5000")
}

console.log("=== BS53-003 アタック時、相手創界神のコア1個をボイドに置いてBP10000以下を破壊／創界神なしでは払えない ===")
{
    const s = game("003", true)
    const me = putOnField(s, "p1", "BS53-003", 1)
    const gw = putOnField(s, "p2", DAN_GW, 3)
    const target = putOnField(s, "p2", VANILLA, 1)
    attackDeclare(s, "p1", me)
    assert(!fieldHas(s, "p2", VANILLA) && gw.cores === 2, "003-e1: 創界神のコア1個をボイドに置いて破壊")
    takeLifeAndResolve(s, "p2")
    drain(s)
    const s2 = game("003-nogw", true)
    const me2 = putOnField(s2, "p1", "BS53-003", 1)
    putOnField(s2, "p2", VANILLA, 1)
    attackDeclare(s2, "p1", me2)
    assert(fieldHas(s2, "p2", VANILLA), "003: 相手創界神が無ければ破壊しない")
    takeLifeAndResolve(s2, "p2")
    drain(s2)
}

console.log("=== BS53-005 アタック時オープン起幻・赤1色につき破壊／Lv2相手ネクサス破壊でBP+3000 ===")
{
    const s = game("005", true)
    const me = putOnField(s, "p1", "BS53-005", 1)
    s.players.p1.deck.unshift("BS53-001", "BS52-RV001")
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1)
    attackDeclare(s, "p1", me)
    assert(s.players.p2.field.spirits.length === 0, "005-e1: 起幻・赤1色2枚で2体破壊")
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.length === 1, "005-e1: 1枚手札・1枚破棄")
    takeLifeAndResolve(s, "p2")
    drain(s)
    const s2 = game("005-lv2", true)
    const me2 = putOnField(s2, "p1", "BS53-005", 3)
    putOnField(s2, "p2", BLUE_NEXUS, 0)
    const before = effectiveBp(s2, "p1", me2)
    s2.players.p1.deck.unshift(VANILLA, VANILLA)
    attackDeclare(s2, "p1", me2)
    assert(!fieldHas(s2, "p2", BLUE_NEXUS), "005-e2: 相手ネクサス1つを破壊")
    assert(effectiveBp(s2, "p1", me2) === before + 3000, "005-e2: このバトルの間BP+3000")
    takeLifeAndResolve(s2, "p2")
    drain(s2)
}

console.log("=== BS53-006 相手アタック時デッキ1枚破棄でBP以下を破壊／Lv2ドラグノBP+3000 ===")
{
    const s = game("006", true)
    putOnField(s, "p1", "BS53-006", 1)
    const attacker = putOnField(s, "p2", VANILLA, 1)
    const deckBefore = s.players.p1.deck.length
    attackDeclare(s, "p2", attacker)
    assert(!fieldHas(s, "p2", VANILLA), "006-e1: BP以下のアタッカーを破壊")
    assert(s.players.p1.deck.length === deckBefore - 1, "006-e1: デッキを上から1枚破棄")
    const s2 = game("006-aura")
    const me2 = putOnField(s2, "p1", "BS53-006", 3)
    const mainBp = effectiveBp(s2, "p1", me2)
    s2.phase = "attack"
    s2.turnPlayer = "p2"
    refreshLevelAsOverrides(s2)
    assert(effectiveBp(s2, "p1", me2) === mainBp + 3000, "006-e2: お互いのアタックステップでドラグノBP+3000")
}

console.log("=== BS53-009 起導でSバースト発動＋バトル終了時主君ぶんライフ／Lv2セット＋回復（ターン1回） ===")
{
    const s = game("009", true)
    enableSoulCore(s)
    const me = putOnField(s, "p1", "BS53-009", 2)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: me.instanceId })
    placeBurst(s, "p1", "BS53-039")
    attackDeclare(s, "p1", me)
    assert(fieldHas(s, "p1", "BS53-039"), "009-e1: 起導でSバーストが発動し召喚される")
    takeLifeAndResolve(s, "p2")
    drain(s)
    assert(s.players.p2.life === 2, "009-e1: 白シンボル追加でアタック2＋主君1体ぶんライフが減る")
    const s2 = game("009-e2", true)
    const me2 = putOnField(s2, "p1", "BS53-009", 2)
    s2.players.p1.hand = ["BS53-019"]
    attackDeclare(s2, "p1", me2)
    assert(s2.players.p1.burst === "BS53-019", "009-e2: 手札のバーストをセットできる")
    assert(!me2.isRested, "009-e2: ターンに1回回復できる")
    takeLifeAndResolve(s2, "p2")
    drain(s2)
    attackDeclare(s2, "p1", me2)
    assert(me2.isRested, "009-e2: 同じターンの2回目のアタックでは回復しない")
    takeLifeAndResolve(s2, "p2")
    drain(s2)
}

console.log("=== BS53-013 不死：コスト6/8／手札から召喚でドロー、不死では引けない ===")
{
    const s = game("013-fushi", true)
    s.players.p1.trashCards = ["BS53-013"]
    const cost6 = putOnField(s, "p1", COST6, 1)
    const opp = putOnField(s, "p2", VANILLA, 1)
    s.phase = "attack"
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { cost: { min: 6, max: 6 } } })
    drain(s, ["召喚する"])
    assert(fieldHas(s, "p1", "BS53-013"), "013-e1: コスト6破壊で不死召喚")
    assert(s.players.p1.hand.length === 0, "013-e2: 不死召喚ではドローしない")
    const s2 = game("013-hand", true)
    s2.players.p1.hand = ["BS53-013"]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "013: 手札から通常召喚")
    drain(s2)
    assert(s2.players.p1.hand.length === 1, "013-e2: 手札から召喚していたら1枚ドロー")
}

console.log("=== BS53-014 召喚時オープン起幻・紫／Lv2相手創界神シンボル0 ===")
{
    const s = game("014", true)
    const me = putOnField(s, "p1", "BS53-014", 1)
    s.players.p1.deck.unshift("BS53-013", VANILLA, VANILLA)
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(s.players.p1.hand.includes("BS53-013") && s.players.p1.trashCards.length === 2, "014-e1: 起幻・紫を手札へ、残り破棄")
    // picks の2枠目に「パイオニア」を含む起幻・紫は入らない（枠が空ならその分は加えない）
    const s3 = game("014-pioneer", true)
    const me3 = putOnField(s3, "p1", "BS53-014", 1)
    s3.players.p1.deck.unshift("BS53-014", VANILLA, VANILLA)
    fireSummonTrigger(s3, "p1", me3)
    drain(s3)
    assert(s3.players.p1.hand.length === 0 && s3.players.p1.trashCards.length === 3, "014-e1: パイオニアを含む起幻・紫は手札に加えない")
    const s2 = game("014-lv2")
    putOnField(s2, "p1", "BS53-014", 2)
    const gw = putOnField(s2, "p2", DAN_GW, 0)
    assert(instanceSymbolCount(gw) === 0, "014-e2: Lv2で相手創界神シンボル0")
}

console.log("=== BS53-015 召喚時ディオニュソス回収／コア0アタックで相手コア1個リザーブ（重複しない） ===")
{
    const s = game("015", true)
    const me = putOnField(s, "p1", "BS53-015", 1)
    s.players.p1.trashCards = [DIONYSUS]
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(s.players.p1.hand.includes(DIONYSUS), "015-e1: トラッシュの創界神ディオニュソスを手札へ")
    const s2 = game("015-e2", true)
    putOnField(s2, "p1", "BS53-015", 1)
    putOnField(s2, "p1", "BS53-015", 1)
    putOnField(s2, "p1", LV1ZERO, 1)
    const attacker = putOnField(s2, "p1", "BS52-X02", 0)
    const target = putOnField(s2, "p2", VANILLA, 2)
    const reserveBefore = s2.players.p2.reserve
    attackDeclare(s2, "p1", attacker)
    assert(target.cores === 1 && s2.players.p2.reserve === reserveBefore + 1, "015-e2: 同名2体でも相手コア1個だけリザーブへ")
    takeLifeAndResolve(s2, "p2")
    drain(s2)
}

console.log("=== BS53-019 バースト回収＋召喚／不死コスト6／召喚・アタック時疲労コスト6以下破壊でドロー ===")
{
    const s = game("019-burst", true)
    placeBurst(s, "p1", "BS53-019")
    putOnField(s, "p1", VANILLA, 1)
    s.players.p1.trashCards = ["BS53-013"]
    const opp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    drain(s, ["発動する"])
    assert(s.players.p1.hand.includes("BS53-013"), "019-e1: トラッシュの紫カードを手札へ")
    assert(fieldHas(s, "p1", "BS53-019"), "019-e1: 効果発揮後コストを支払わずに召喚")
    const s2 = game("019-fushi", true)
    s2.players.p1.trashCards = ["BS53-019"]
    putOnField(s2, "p1", COST6, 1)
    const opp2 = putOnField(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    resolveAction(s2, "p2", opp2, { type: "destroy", count: 1, filter: { cost: { min: 6, max: 6 } } })
    drain(s2, ["召喚する"])
    assert(fieldHas(s2, "p1", "BS53-019"), "019-e2: コスト6破壊で不死召喚")
    const s3 = game("019-e3a", true)
    const me3 = putOnField(s3, "p1", "BS53-019", 1)
    const rested = putOnField(s3, "p2", VANILLA, 1)
    rested.isRested = true
    fireSummonTrigger(s3, "p1", me3)
    drain(s3)
    assert(!fieldHas(s3, "p2", VANILLA) && s3.players.p1.hand.length === 1, "019-e3a: 召喚時に破壊して1枚ドロー")
    const s4 = game("019-e3b", true)
    const me4 = putOnField(s4, "p1", "BS53-019", 1)
    const rested4 = putOnField(s4, "p2", VANILLA, 1)
    rested4.isRested = true
    attackDeclare(s4, "p1", me4)
    assert(!fieldHas(s4, "p2", VANILLA) && s4.players.p1.hand.length === 1, "019-e3b: アタック時に破壊して1枚ドロー")
    takeLifeAndResolve(s4, "p2")
    drain(s4)
}

console.log("=== BS53-022 召喚時竜騎士の体数ぶん相手全員コア除去／アタック時相手トラッシュコアをボイドへ ===")
{
    const s = game("022", true)
    putOnField(s, "p1", "BS53-022", 1)
    const me = putOnField(s, "p1", "BS53-022", 1)
    const t1 = putOnField(s, "p2", VANILLA, 3)
    const t2 = putOnField(s, "p2", VANILLA, 3)
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(t1.cores === 1 && t2.cores === 1, "022-e1: 竜騎士2体で相手全員のコア2個ずつリザーブへ")
    const s2 = game("022-e2", true)
    const me2 = putOnField(s2, "p1", "BS53-022", 3)
    s2.players.p2.trashCores = 2
    attackDeclare(s2, "p1", me2)
    assert(s2.players.p2.trashCores === 1, "022-e2: 相手トラッシュのコア1個をボイドへ")
    takeLifeAndResolve(s2, "p2")
    drain(s2)
}

console.log("=== BS53-023 オープンで手札へ／音速／相手破壊時手札の音速持ち無償召喚 ===")
{
    const s = game("023-open", true)
    const opener = putOnField(s, "p1", GREEN_OPENER, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p1.deck.unshift("BS53-023", "BS53-023", "BS53-023", VANILLA)
    fireSummonTrigger(s, "p1", opener)
    drain(s)
    assert(s.players.p1.hand.filter((c) => c === "BS53-023").length === 3, "023-e1: 手札4枚で3枚とも加えられる（Q8329）")
    const s2 = game("023-onsoku", true)
    putOnField(s2, "p1", DAN_GW, 4)
    const attacker = putOnField(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = ["BS53-023"]
    attackDeclare(s2, "p2", attacker)
    if (s2.priorityPlayer !== "p1") act(s2, s2.priorityPlayer, { type: "pass" })
    const err = handleAction(s2, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS53-023-e2" } })
    assert(err === null, `023-e2: 音速召喚が通る（${err ?? ""}）`)
    drain(s2)
    assert(fieldHas(s2, "p1", "BS53-023"), "023-e2: 場に出る")
    const s3 = game("023-e3", true)
    putOnField(s3, "p1", "BS53-023", 1)
    s3.players.p1.hand = ["BS53-023"]
    const opp3 = putOnField(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp3, { type: "destroy", count: 1, filter: { family: "遊精" } })
    drain(s3, ["召喚する"])
    assert(s3.players.p1.hand.length === 0 && fieldHas(s3, "p1", "BS53-023"), "023-e3: 手札の音速持ちを無償召喚")
}

console.log("=== BS53-024 破棄される前に召喚＋このターンデッキ破棄されない／破壊耐性／赤紫青の非スピリット効果でドロー不可 ===")
{
    const s = game("024-mill", true)
    s.players.p1.deck = [VANILLA, "BS53-024", VANILLA, VANILLA, VANILLA, ...Array.from({ length: 35 }, () => VANILLA)]
    const opp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "discard", from: "deck", side: "opponent", count: 5 })
    drain(s, ["召喚する"])
    assert(fieldHas(s, "p1", "BS53-024"), "024-e1: トラッシュに置かれる前に無償召喚")
    assert(s.players.p1.trashCards.length === 1, "024-e1: 即時にデッキが破棄されなくなり残りは止まる（Q8331）")
    const opp2 = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp2, { type: "destroy", count: 1, filter: { family: "刃虫" } })
    drain(s)
    assert(fieldHas(s, "p1", "BS53-024"), "024-e2a: 相手の効果で破壊されない")
    const s2 = game("024-draw", true)
    putOnField(s2, "p1", "BS53-024", 1)
    const redNexus = putOnField(s2, "p1", DAN_GW, 0)
    resolveAction(s2, "p1", redNexus, { type: "draw", count: 1 })
    drain(s2)
    assert(s2.players.p1.hand.length === 0, "024-e2b: 赤の創界神ネクサスの効果ではドローできない（Q8334）")
    const redSpirit = putOnField(s2, "p1", VANILLA, 1)
    resolveAction(s2, "p1", redSpirit, { type: "draw", count: 1 })
    drain(s2)
    assert(s2.players.p1.hand.length === 1, "024-e2b: 赤のスピリットの効果ではドローできる")
}

console.log("=== BS53-026 神速／相手ターン、相手のアルティメット・コスト3スピリットは疲労状態で召喚 ===")
{
    const s = game("026-soku", true)
    const attacker = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BS53-026"]
    attackDeclare(s, "p2", attacker)
    if (s.priorityPlayer !== "p1") act(s, s.priorityPlayer, { type: "pass" })
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "soku" } })
    assert(err === null, `026-e1: 神速召喚が通る（${err ?? ""}）`)
    drain(s)
    assert(fieldHas(s, "p1", "BS53-026"), "026-e1: 場に出る")
    const s2 = game("026-e2", true)
    putOnField(s2, "p1", "BS53-026", 1)
    s2.turnPlayer = "p2"
    putOnField(s2, "p2", VANILLA, 1)
    s2.players.p2.hand = ["BS53-013", "BS01-012", ULTIMATE]
    assert(act(s2, "p2", { type: "summon", handIndex: 0 }) === null, "026: 相手がコスト3を召喚")
    drain(s2)
    const summoned3 = s2.players.p2.field.spirits.find((x) => x.cardId === "BS53-013")!
    assert(summoned3.isRested, "026-e2b: コスト3スピリットは疲労状態で召喚")
    assert(hasGlobalConstraint(s2, "summonExhausted", (e) => e.id === "BS53-026-e2b"), "026-e2b: コスト3スピリット向け制約が有効")
    assert(act(s2, "p2", { type: "summon", handIndex: 0 }) === null, "026: 相手がコスト4を召喚")
    drain(s2)
    const summoned4 = s2.players.p2.field.spirits.find((x) => x.cardId === "BS01-012")!
    assert(!summoned4.isRested, "026-e2b: コスト4スピリットには効かず回復状態で召喚")
    assert(act(s2, "p2", { type: "summon", handIndex: 0 }) === null, "026: 相手がアルティメットを召喚")
    drain(s2)
    const ult = s2.players.p2.field.ultimates.find((x) => x.cardId === ULTIMATE)!
    assert(ult.isRested, "026-e2a: アルティメットは疲労状態で召喚")
    assert(hasGlobalConstraint(s2, "summonExhausted", (e) => e.id === "BS53-026-e2a"), "026-e2a: アルティメット向け制約が有効")
}

console.log("=== BS53-036 破棄される前に召喚＋このターンデッキ破棄されない／破壊耐性／自分のデッキは破棄されない ===")
{
    const s = game("036-mill", true)
    s.players.p1.deck = ["BS53-036", VANILLA, VANILLA, VANILLA, ...Array.from({ length: 36 }, () => VANILLA)]
    const opp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "discard", from: "deck", side: "opponent", count: 4 })
    drain(s, ["召喚する"])
    assert(fieldHas(s, "p1", "BS53-036"), "036-e1: トラッシュに置かれる前に無償召喚")
    assert(s.players.p1.trashCards.length === 0, "036-e1: このターンの間デッキは破棄されない")
    const opp2 = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp2, { type: "destroy", count: 1, filter: { family: "機獣" } })
    drain(s)
    assert(fieldHas(s, "p1", "BS53-036"), "036-e2a: 相手の効果で破壊されない")
    const deckBefore = s.players.p1.deck.length
    const own = putOnField(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", own, { type: "discard", from: "deck", side: "own", count: 2 })
    drain(s)
    assert(s.players.p1.deck.length === deckBefore, "036-e2b: 自分の効果でもデッキは破棄されない")
}

console.log("=== BS53-037 重装甲：赤/青／手札5枚以下で手札耐性／相手コスト5以下アタックで回復＋コア ===")
{
    const s = game("037", true)
    const me = putOnField(s, "p1", "BS53-037", 3)
    assert(hasHeavyArmorAgainst(me, ["red"], s) && hasHeavyArmorAgainst(me, ["blue"], s), "037-e1: 重装甲：赤/青")
    assert(!hasHeavyArmorAgainst(me, ["purple"], s), "037-e1: 紫には装甲なし")
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const opp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "discard", from: "hand", side: "opponent", count: 1 })
    drain(s)
    assert(s.players.p1.hand.length === 5, "037-e2: 手札5枚以下では相手の手札破棄を受けない")
    s.players.p1.hand.push(VANILLA)
    resolveAction(s, "p2", opp, { type: "discard", from: "hand", side: "opponent", count: 1 })
    drain(s)
    assert(s.players.p1.hand.length === 5, "037-e2: 手札6枚では受ける")
    const s2 = game("037-e3", true)
    const me2 = putOnField(s2, "p1", "BS53-037", 2)
    me2.isRested = true
    const attacker = putOnField(s2, "p2", VANILLA, 1)
    attackDeclare(s2, "p2", attacker)
    assert(!me2.isRested && me2.cores === 3, "037-e3: 回復し、ボイドからコア1個置ける")
    takeLifeAndResolve(s2, "p1")
    drain(s2)
}

console.log("=== BS53-039 Sバースト（相手の手札が増えた後）＋召喚／召喚時コア1個 ===")
{
    const s = game("039-burst", true)
    placeBurst(s, "p1", "BS53-039")
    const shukun = putOnField(s, "p1", SHUKUN, 1)
    const opp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "draw", count: 1 })
    drain(s, ["発動する"])
    assert(fieldHas(s, "p1", "BS53-039"), "039-e1: Sバースト発揮後コストを支払わずに召喚")
    const opp2 = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp2, { type: "destroy", count: 1, filter: { family: "主君" } })
    drain(s)
    assert(fieldHas(s, "p1", SHUKUN), "039-e1: このターンの間主君は相手によって破壊されない")
    const s2 = game("039-e2", true)
    const me2 = putOnField(s2, "p1", "BS53-039", 1)
    const ally = putOnField(s2, "p1", VANILLA, 1)
    fireSummonTrigger(s2, "p1", me2)
    drain(s2, [ally.instanceId])
    assert(ally.cores === 2 || me2.cores === 2, "039-e2: ボイドからコア1個を自分のスピリットに置く")
}

console.log("=== BS53-047 召喚時オープン起幻・黄／Lv2相手創界神シンボル0 ===")
{
    const s = game("047", true)
    const me = putOnField(s, "p1", "BS53-047", 1)
    s.players.p1.deck.unshift("BS53-RV005", VANILLA, VANILLA)
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(s.players.p1.hand.includes("BS53-RV005") && s.players.p1.trashCards.length === 2, "047-e1: 起幻・黄を手札へ、残り破棄")
    const s3 = game("047-pioneer", true)
    const me3 = putOnField(s3, "p1", "BS53-047", 1)
    s3.players.p1.deck.unshift("BS53-047", VANILLA, VANILLA)
    fireSummonTrigger(s3, "p1", me3)
    drain(s3)
    assert(s3.players.p1.hand.length === 0 && s3.players.p1.trashCards.length === 3, "047-e1: パイオニアを含む起幻・黄は手札に加えない")
    const s2 = game("047-lv2")
    putOnField(s2, "p1", "BS53-047", 2)
    const gw = putOnField(s2, "p2", DAN_GW, 0)
    assert(instanceSymbolCount(gw) === 0, "047-e2: Lv2で相手創界神シンボル0")
}

console.log("=== BS53-055 召喚/アタック時2枚ドローしてWBS1枚破棄／WBSが手札破棄で残る ===")
{
    const s = game("055-summon", true)
    const me = putOnField(s, "p1", "BS53-055", 1)
    s.players.p1.hand = ["BS53-060", VANILLA]
    fireSummonTrigger(s, "p1", me)
    drain(s, ["WBS"])
    assert(s.players.p1.trashCards.includes("BS53-060"), "055-e1a: WBSスピリット1枚だけ破棄（Q8394）")
    assert(s.players.p1.hand.length === 3, "055-e1a: 2枚ドローして1枚破棄")
    const s2 = game("055-attack", true)
    const me2 = putOnField(s2, "p1", "BS53-055", 1)
    s2.players.p1.hand = [VANILLA, VANILLA]
    attackDeclare(s2, "p1", me2)
    assert(s2.players.p1.hand.length === 2, "055-e1b: アタック時に2枚引いて2枚破棄")
    takeLifeAndResolve(s2, "p2")
    drain(s2)
    const s3 = game("055-revive", true)
    putOnField(s3, "p1", "BS53-055", 1)
    const ally = putOnField(s3, "p1", "BS53-060", 1)
    s3.players.p1.hand = [VANILLA]
    const opp = putOnField(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "シュリア" } })
    drain(s3, ["残る"])
    assert(fieldHas(s3, "p1", "BS53-060") && ally.isRested, "055-e2: 手札1枚破棄で疲労状態で残る")
    assert(s3.players.p1.hand.length === 0, "055-e2: 手札1枚を破棄")
    // Q8396: Lv2「海帝国の秘宝」の下では WBS は破棄できず、WBS を含まない手札1枚を破棄する
    const s4 = game("055-qa8396", true)
    putOnField(s4, "p1", "BS28-071", 1)
    const me4 = putOnField(s4, "p1", "BS53-055", 1)
    s4.players.p1.hand = ["BS53-060", VANILLA]
    attackDeclare(s4, "p1", me4)
    assert(s4.players.p1.hand.includes("BS53-060"), "Q8396: WBSカードは破棄されない")
    assert(s4.players.p1.trashCards.length === 1 && !s4.players.p1.trashCards.includes("BS53-060"), "Q8396: WBSを含まない手札1枚だけ破棄")
    takeLifeAndResolve(s4, "p2")
    drain(s4)
    // Q8396: 手札が WBS カードだけなら、手札すべてを公開して破棄しない
    const s5 = game("055-qa8396-only-wbs", true)
    putOnField(s5, "p1", "BS28-071", 1)
    const me5 = putOnField(s5, "p1", "BS53-055", 1)
    s5.players.p1.hand = ["BS53-060"]
    s5.players.p1.deck.unshift("BS53-060", "BS53-055")
    attackDeclare(s5, "p1", me5)
    assert(s5.players.p1.hand.length === 3 && s5.players.p1.trashCards.length === 0, "Q8396: WBSしか無ければ破棄しない")
    takeLifeAndResolve(s5, "p2")
    drain(s5)
}

console.log("=== BS53-060 召喚時手札破棄ぶんコスト6以下破壊／アタック・破壊時手元WBSを2コスト召喚 ===")
{
    const s = game("060-summon", true)
    const me = putOnField(s, "p1", "BS53-060", 1)
    s.players.p1.hand = [VANILLA, VANILLA]
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1)
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(s.players.p2.field.spirits.length === 0, "060-e1: 2枚破棄して2体破壊")
    const s2 = game("060-attack", true)
    const me2 = putOnField(s2, "p1", "BS53-060", 3)
    s2.players.p1.tegamoto = ["BS53-055"]
    const reserveBefore = s2.players.p1.reserve
    attackDeclare(s2, "p1", me2)
    assert(fieldHas(s2, "p1", "BS53-055"), "060-e2a: 手元のWBSを召喚")
    assert(reserveBefore - s2.players.p1.reserve === 3, "060-e2a: 2コスト＋維持コア1を支払う")
    takeLifeAndResolve(s2, "p2")
    drain(s2)
    const s3 = game("060-destroy", true)
    putOnField(s3, "p1", "BS53-060", 3)
    s3.players.p1.tegamoto = ["BS53-055"]
    const opp = putOnField(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "シュリア" } })
    drain(s3, ["召喚する"])
    assert(fieldHas(s3, "p1", "BS53-055"), "060-e2b: 破壊時に手元のWBSを2コスト召喚")
}

console.log("=== BS53-065 起幻＋魔影コスト3以上アタックでドロー／Lv2赤紫が手札破棄で残る ===")
{
    const s = game("065", true)
    putOnField(s, "p1", "BS53-065", 0)
    const attacker = putOnField(s, "p1", "BS53-013", 1)
    attackDeclare(s, "p1", attacker)
    assert(s.players.p1.hand.length === 1, "065-e1: 起幻と魔影を持つコスト3のアタックで1枚ドロー")
    takeLifeAndResolve(s, "p2")
    drain(s)
    const s2 = game("065-revive", true)
    putOnField(s2, "p1", "BS53-065", 2)
    const ally = putOnField(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [VANILLA]
    const opp = putOnField(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1, filter: { color: "red" } })
    drain(s2, ["残る"])
    assert(fieldHas(s2, "p1", VANILLA) && ally.isRested, "065-e2: 赤のスピリットが疲労状態で残る")
}

console.log("=== BS53-067 起幻を持つマジック／相手ネクサス3つで2つ破壊＋ドロー、2つでは1つ ===")
{
    const s = game("067", true)
    assert(cardFamilies(s, "p1", getCard("BS53-067")).includes("起幻"), "067-e1: このマジックは起幻を持つ")
    putOnField(s, "p2", BLUE_NEXUS, 0)
    putOnField(s, "p2", BLUE_NEXUS, 0)
    putOnField(s, "p2", BLUE_NEXUS, 0)
    castFlash(s, "BS53-067")
    assert(s.players.p2.field.nexuses.length === 1, "067-e2: 相手ネクサス3つで2つ破壊（Q25707）")
    assert(s.players.p1.hand.length === 1, "067-e2: デッキから1枚ドロー")
    assert(spiritHasFamily(s, "p1", s.players.p1.field.spirits[0]!, "起幻") === false, "067-e1: 味方スピリットに起幻は付かない")
    const s2 = game("067-two", true)
    putOnField(s2, "p2", BLUE_NEXUS, 0)
    putOnField(s2, "p2", BLUE_NEXUS, 0)
    castFlash(s2, "BS53-067")
    assert(s2.players.p2.field.nexuses.length === 1, "067-e2: 相手ネクサス2つでは1つだけ破壊")
}

console.log("=== BS53-075 起幻を持つマジック／起幻合計4つで相手アルティメット2体をデッキ下へ ===")
{
    const s = game("075", true)
    assert(cardFamilies(s, "p1", getCard("BS53-075")).includes("起幻"), "075-e1: このマジックは起幻を持つ")
    putOnField(s, "p1", "BS53-001", 1)
    putOnField(s, "p1", "BS53-003", 1)
    putOnField(s, "p1", "BS53-005", 1)
    putOnField(s, "p1", "BS53-013", 1)
    putOnField(s, "p2", ULTIMATE, 1)
    putOnField(s, "p2", ULTIMATE, 1)
    castFlash(s, "BS53-075")
    assert(!fieldHas(s, "p2", ULTIMATE), "075-e2: 起幻合計4つでアルティメット2体をデッキの下へ")
    const s2 = game("075-one", true)
    putOnField(s2, "p1", "BS53-001", 1)
    putOnField(s2, "p2", ULTIMATE, 1)
    castFlash(s2, "BS53-075")
    assert(fieldHas(s2, "p2", ULTIMATE), "075-e2: 起幻合計1つでは戻さない")
}

console.log("=== BS53-CP02 相手手札/手元スピリットコスト+3（重複しない）／アタック時トラッシュ紫1色を2コスト召喚（召喚時なし） ===")
{
    const s = game("cp02-cost")
    putOnField(s, "p1", "BS53-CP02", 1)
    putOnField(s, "p1", "BS53-CP02", 1)
    const base = getCard("BS53-013").cost
    assert(effectiveCost(s, "p2", getCard("BS53-013")) === base + 3, "CP02-e1: 同名2体でも+3だけ")
    const s2 = game("cp02-attack", true)
    const me = putOnField(s2, "p1", "BS53-CP02", 3)
    s2.players.p1.trashCards = ["BS53-014"]
    s2.players.p1.deck.unshift(VANILLA, VANILLA, VANILLA)
    const reserveBefore = s2.players.p1.reserve
    attackDeclare(s2, "p1", me)
    assert(fieldHas(s2, "p1", "BS53-014"), "CP02-e2: トラッシュの紫1色スピリットを召喚")
    assert(reserveBefore - s2.players.p1.reserve === 3, "CP02-e2: 2コスト＋維持コア1を支払う")
    assert(s2.players.p1.hand.length === 0, "CP02-e2: 召喚時効果は発揮されない")
    takeLifeAndResolve(s2, "p2")
    drain(s2)
}

console.log("=== BS53-CP04 相手は可能ならブロック／BP比べで破壊したらライフ＋相手ネクサス全部デッキ下 ===")
{
    const s = game("cp04-block", true)
    const me = putOnField(s, "p1", "BS53-CP04", 1)
    const blocker = putOnField(s, "p2", VANILLA, 1)
    attackDeclare(s, "p1", me)
    const err = takeLifeAndResolve(s, "p2")
    drain(s)
    assert(err !== null, "CP04-e1: 回復状態の相手スピリットがいるのにライフで受けられない")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "CP04-e1: ブロックできる")
    drain(s)
    const s2 = game("cp04-win", true)
    const me2 = putOnField(s2, "p1", "BS53-CP04", 3)
    const blocker2 = putOnField(s2, "p2", VANILLA, 1)
    putOnField(s2, "p2", BLUE_NEXUS, 0)
    attackDeclare(s2, "p1", me2)
    assert(declareBlock(s2, "p2", blocker2.instanceId) === null, "CP04: ブロック宣言")
    while (s2.isFlashTiming && s2.battle) {
        if (act(s2, s2.priorityPlayer, { type: "pass" }) !== null) break
        drain(s2)
    }
    drain(s2)
    assert(!fieldHas(s2, "p2", VANILLA), "CP04-e2: BPを比べ相手スピリットだけ破壊")
    assert(s2.players.p2.life === 4, "CP04-e2: 相手ライフのコア1個をトラッシュへ")
    assert(!fieldHas(s2, "p2", BLUE_NEXUS), "CP04-e2: 相手ネクサスすべてをデッキの下へ")
    // Q8472: 【重装甲：白】だけならブロックしなくてよい（BS14-035 ラクーンガード Lv2【重装甲：白】）
    assert(getCard("BS14-035").name === "ラクーンガード", "前提: BS14-035はラクーンガード")
    const s3 = game("cp04-qa8472", true)
    const me3 = putOnField(s3, "p1", "BS53-CP04", 1)
    putOnField(s3, "p2", "BS14-035", 2)
    attackDeclare(s3, "p1", me3)
    assert(takeLifeAndResolve(s3, "p2") === null, "Q8472: 重装甲：白だけならライフで受けられる")
    drain(s3)
    assert(s3.players.p2.life === 4, "Q8472: ライフが減る")
    // Q8472: 効果を受けるスピリットが1体でもいれば、どれかでブロックしなければならない
    const s4 = game("cp04-qa8472-mixed", true)
    const me4 = putOnField(s4, "p1", "BS53-CP04", 1)
    putOnField(s4, "p2", "BS14-035", 2)
    const blocker4 = putOnField(s4, "p2", VANILLA, 1)
    attackDeclare(s4, "p1", me4)
    assert(takeLifeAndResolve(s4, "p2") !== null, "Q8472: 効果を受けるスピリットがいればライフで受けられない")
    assert(declareBlock(s4, "p2", blocker4.instanceId) === null, "Q8472: 効果を受けるスピリットでブロックできる")
    drain(s4)
}

console.log("=== BS53-CP05 召喚時オープン黄1色2枚まで／フラッシュ黄1色召喚で回復 ===")
{
    const s = game("cp05-summon", true)
    const me = putOnField(s, "p1", "BS53-CP05", 1)
    s.players.p1.deck.unshift("BS53-047", "BS53-RV005", VANILLA, VANILLA)
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(s.players.p1.hand.length === 2, "CP05-e1: 黄1色スピリット2枚を手札へ")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === VANILLA, "CP05-e1: 残りはデッキの下へ")
    const s2 = game("cp05-flash", true)
    const me2 = putOnField(s2, "p1", "BS53-CP05", 2)
    attackDeclare(s2, "p1", me2)
    if (s2.priorityPlayer !== "p1") act(s2, s2.priorityPlayer, { type: "pass" })
    s2.players.p1.hand = ["BS53-047"]
    assert(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BS53-CP05-e2" }) === null, "CP05-e2: フラッシュ起動")
    drain(s2)
    assert(fieldHas(s2, "p1", "BS53-047") && !me2.isRested, "CP05-e2: 黄1色を召喚して回復")
    takeLifeAndResolve(s2, "p2")
    drain(s2)
    // 黄1色スピリットが手札に無ければ使えず、回復もしない
    const s3 = game("cp05-no-yellow", true)
    const me3 = putOnField(s3, "p1", "BS53-CP05", 2)
    attackDeclare(s3, "p1", me3)
    if (s3.priorityPlayer !== "p1") act(s3, s3.priorityPlayer, { type: "pass" })
    s3.players.p1.hand = [VANILLA]
    const err3 = act(s3, "p1", { type: "activateAbility", instanceId: me3.instanceId, effectId: "BS53-CP05-e2" })
    drain(s3)
    assert(err3 !== null && me3.isRested && !fieldHas(s3, "p1", VANILLA), "CP05-e2: 黄1色が無ければ使えず回復しない")
    takeLifeAndResolve(s3, "p2")
    drain(s3)
    // 召喚コスト＋維持コアが足りなければ使えず、回復もしない
    const s4 = game("cp05-no-cores", true)
    const me4 = putOnField(s4, "p1", "BS53-CP05", 2)
    s4.players.p1.reserve = 0
    attackDeclare(s4, "p1", me4)
    if (s4.priorityPlayer !== "p1") act(s4, s4.priorityPlayer, { type: "pass" })
    s4.players.p1.hand = ["BS53-047"]
    const err4 = act(s4, "p1", { type: "activateAbility", instanceId: me4.instanceId, effectId: "BS53-CP05-e2" })
    drain(s4)
    assert(err4 !== null && me4.isRested && !fieldHas(s4, "p1", "BS53-047"), "CP05-e2: コスト不足では使えず回復しない")
    takeLifeAndResolve(s4, "p2")
    drain(s4)
    // Q8473: 支払いで Lv1 になっても回復する（BS02-051 チュンポポ：黄1色・コスト1）
    assert(getCard("BS02-051").name === "チュンポポ" && getCard("BS02-051").colors.length === 1, "前提: BS02-051は黄1色")
    const s5 = game("cp05-qa8473", true)
    const me5 = putOnField(s5, "p1", "BS53-CP05", 2)
    s5.players.p1.reserve = 1
    attackDeclare(s5, "p1", me5)
    if (s5.priorityPlayer !== "p1") act(s5, s5.priorityPlayer, { type: "pass" })
    s5.players.p1.hand = ["BS02-051"]
    assert(act(s5, "p1", { type: "activateAbility", instanceId: me5.instanceId, effectId: "BS53-CP05-e2" }) === null, "Q8473: フラッシュ起動")
    drain(s5)
    assert(fieldHas(s5, "p1", "BS02-051"), "Q8473: 黄1色を召喚する")
    assert(me5.cores === 1 && !me5.isRested, "Q8473: 支払いでLv1になっても回復する")
    takeLifeAndResolve(s5, "p2")
    drain(s5)
}

console.log("=== BS53-CP06 召喚時コア2個をボイドに置いて手札・手元から召喚（召喚時なし）／アタック時手元へ ===")
{
    const s = game("cp06-summon", true)
    const me = putOnField(s, "p1", "BS53-CP06", 1)
    s.players.p1.hand = ["BS53-014"]
    s.players.p1.tegamoto = ["BS53-047"]
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(fieldHas(s, "p1", "BS53-014") && fieldHas(s, "p1", "BS53-047"), "CP06-e1: 手札と手元から1枚ずつ無償召喚")
    assert(s.players.p1.hand.length === 0, "CP06-e1: 召喚時効果は発揮されない")
    const s2 = game("cp06-attack", true)
    const me2 = putOnField(s2, "p1", "BS53-CP06", 3)
    putOnField(s2, "p2", VANILLA, 1)
    attackDeclare(s2, "p1", me2)
    assert(!fieldHas(s2, "p2", VANILLA) && s2.players.p2.tegamoto.includes(VANILLA), "CP06-e2: 相手スピリット1体を手元に置く")
    takeLifeAndResolve(s2, "p2")
    drain(s2)
    // [ソウルコア]しか無ければコストを払えず、召喚もしない
    const s3 = game("cp06-soul-only", true)
    enableSoulCore(s3)
    const me3 = putOnField(s3, "p1", "BS53-CP06", 1)
    moveSoulCore(s3.players.p1, { zone: "instance", instanceId: me3.instanceId })
    me3.cores = 1
    s3.players.p1.reserve = 0
    s3.players.p1.hand = ["BS53-014"]
    fireSummonTrigger(s3, "p1", me3)
    drain(s3)
    assert(!fieldHas(s3, "p1", "BS53-014") && s3.players.p1.hand.includes("BS53-014"), "CP06-e1: ソウルコアしか無ければ召喚しない")
    assert(s3.players.p1.soulCore?.zone === "instance", "CP06-e1: ソウルコアはボイドに置かれない")
    // 通常コアと混ざっていても、コストとして置くのは通常コアだけ
    const s4 = game("cp06-soul-mixed", true)
    enableSoulCore(s4)
    const me4 = putOnField(s4, "p1", "BS53-CP06", 2)
    moveSoulCore(s4.players.p1, { zone: "instance", instanceId: me4.instanceId })
    me4.cores = 2
    s4.players.p1.reserve = 10
    s4.players.p1.hand = ["BS53-014", "BS53-047"]
    fireSummonTrigger(s4, "p1", me4)
    drain(s4, [me4.instanceId])
    assert(s4.players.p1.hand.length === 0, "CP06-e1: 通常コア2個ぶん召喚する")
    assert(me4.cores === 1 && s4.players.p1.soulCore?.zone === "instance", "CP06-e1: ソウルコアは残る")
}

console.log("=== BS53-CP09 神技3でライフ回復／CP09＋CP10神域でミニオン召喚4コスト分、同名2つは1回だけ ===")
{
    const s = game("cp09-skill", true)
    const gw = putOnField(s, "p1", "BS53-CP09", 3)
    s.players.p1.trashCores = 1
    const attacker = putOnField(s, "p1", VANILLA, 1)
    attackDeclare(s, "p1", attacker)
    if (s.priorityPlayer !== "p1") act(s, s.priorityPlayer, { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS53-CP09-e1" }) === null, "CP09-e1: 神技起動")
    drain(s)
    assert(s.players.p1.life === 6 && gw.cores === 0, "CP09-e1: コア3個をボイドに置いてライフに1個置く")
    takeLifeAndResolve(s, "p2")
    drain(s)
    const s2 = game("cp09cp10-domain", true)
    const gw9 = putOnField(s2, "p1", "BS53-CP09", 3)
    const gw10 = putOnField(s2, "p1", "BS53-CP10", 3)
    const cands = payAssistCandidates(s2, "p1", { cardId: "BS53-CP04", flash: false })
    assert(cands.length === 2, "CP09-e2/CP10-e2: 両方の神域が候補に出る")
    s2.players.p1.hand = ["BS53-CP04"]
    const reserveBefore = s2.players.p1.reserve
    const err = handleAction(s2, "p1", {
        type: "summon",
        handIndex: 0,
        shinsokuAssistInstanceIds: [gw9.instanceId, gw10.instanceId],
    })
    assert(err === null, `CP09-e2/CP10-e2: 両方疲労させて召喚が通る（${err ?? ""}）`)
    drain(s2)
    assert(gw9.isRested && gw10.isRested, "CP09-e2/CP10-e2: 両方疲労する（Q23144）")
    assert(reserveBefore - s2.players.p1.reserve === 5, "CP09-e2/CP10-e2: コスト8-4=4＋維持コア1を支払う")
    const s3 = game("cp09-domain-once", true)
    const gw9a = putOnField(s3, "p1", "BS53-CP09", 3)
    const gw9b = putOnField(s3, "p1", "BS53-CP09", 3)
    s3.players.p1.hand = ["BS53-CP04"]
    const err3 = handleAction(s3, "p1", {
        type: "summon",
        handIndex: 0,
        shinsokuAssistInstanceIds: [gw9a.instanceId, gw9b.instanceId],
    })
    assert(err3 !== null, "CP09-e2: 同名2つを両方疲労させては召喚できない（Q23143）")
    const reserveBefore3 = s3.players.p1.reserve
    assert(handleAction(s3, "p1", {
        type: "summon",
        handIndex: 0,
        shinsokuAssistInstanceIds: [gw9a.instanceId],
    }) === null, "CP09-e2: 同名のうち1つだけなら召喚できる")
    drain(s3)
    assert(gw9a.isRested && !gw9b.isRested, "CP09-e2: 疲労するのは1つだけ")
    assert(reserveBefore3 - s3.players.p1.reserve === 7, "CP09-e2: 割引は2コスト分だけ")
}

console.log("=== BS53-CP10 神技5でコスト7以下をデッキ下へ ===")
{
    const s = game("cp10-skill", true)
    const gw = putOnField(s, "p1", "BS53-CP10", 5)
    putOnField(s, "p2", VANILLA, 1)
    const attacker = putOnField(s, "p1", VANILLA, 1)
    attackDeclare(s, "p1", attacker)
    if (s.priorityPlayer !== "p1") act(s, s.priorityPlayer, { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS53-CP10-e1" }) === null, "CP10-e1: 神技起動")
    drain(s)
    assert(!fieldHas(s, "p2", VANILLA) && gw.cores === 0, "CP10-e1: コア5個をボイドに置いてデッキの下へ")
    takeLifeAndResolve(s, "p2")
    drain(s)
}

console.log("=== BS53-CP11 神技4で回復／神域：Lv1からブロックされず、ミニオンはLv2からもブロックされない ===")
{
    const s = game("cp11-skill", true)
    const gw = putOnField(s, "p1", "BS53-CP11", 4)
    const ally = putOnField(s, "p1", VANILLA, 1)
    ally.isRested = true
    const attacker = putOnField(s, "p1", VANILLA, 1)
    attackDeclare(s, "p1", attacker)
    if (s.priorityPlayer !== "p1") act(s, s.priorityPlayer, { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS53-CP11-e1" }) === null, "CP11-e1: 神技起動")
    drain(s, [ally.instanceId])
    assert(!ally.isRested && gw.cores === 0, "CP11-e1: コア4個をボイドに置いて回復させる")
    takeLifeAndResolve(s, "p2")
    drain(s)
    const s2 = game("cp11-domain", true)
    putOnField(s2, "p1", "BS53-CP11", 3)
    const attacker2 = putOnField(s2, "p1", VANILLA, 1)
    const blockerLv1 = putOnField(s2, "p2", VANILLA, 1)
    attackDeclare(s2, "p1", attacker2)
    const err = declareBlock(s2, "p2", blockerLv1.instanceId)
    drain(s2)
    assert(err !== null, "CP11-e2a: Lv1の相手スピリットからブロックされない")
    takeLifeAndResolve(s2, "p2")
    drain(s2)
    const s3 = game("cp11-domain-minion", true)
    putOnField(s3, "p1", "BS53-CP11", 3)
    const minion = putOnField(s3, "p1", "BS53-CP04", 1)
    const blockerLv2 = putOnField(s3, "p2", VANILLA, 2)
    attackDeclare(s3, "p1", minion)
    const err3 = declareBlock(s3, "p2", blockerLv2.instanceId)
    drain(s3)
    assert(err3 !== null, "CP11-e2b: ミニオンはLv2の相手スピリットからもブロックされない")
    takeLifeAndResolve(s3, "p2")
    drain(s3)
}

console.log("=== BS53-CP12 神技4でコスト6以下アタックのライフを守る／神域：ミニオンはトラッシュ、それ以外はリザーブ ===")
{
    const s = game("cp12-skill", true)
    const gw = putOnField(s, "p1", "BS53-CP12", 4)
    const attacker = putOnField(s, "p2", COST6, 1)
    attackDeclare(s, "p2", attacker)
    if (s.priorityPlayer !== "p1") act(s, s.priorityPlayer, { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS53-CP12-e1" }) === null, "CP12-e1: 神技起動")
    drain(s)
    takeLifeAndResolve(s, "p1")
    drain(s)
    assert(s.players.p1.life === 5, "CP12-e1: コスト6以下のアタックではライフは減らない")
    // コスト6以下のアルティメットのアタックには効かない（スピリットだけ）
    const sUlt = game("cp12-ult", true)
    const gwUlt = putOnField(sUlt, "p1", "BS53-CP12", 4)
    const ultAttacker = putOnField(sUlt, "p2", ULTIMATE, 1)
    assert(getCard(ULTIMATE).cost <= 6, "前提: アルティメットはコスト6以下")
    attackDeclare(sUlt, "p2", ultAttacker)
    if (sUlt.priorityPlayer !== "p1") act(sUlt, sUlt.priorityPlayer, { type: "pass" })
    assert(act(sUlt, "p1", { type: "activateAbility", instanceId: gwUlt.instanceId, effectId: "BS53-CP12-e1" }) === null, "CP12-e1: 神技起動（対アルティメット）")
    drain(sUlt)
    takeLifeAndResolve(sUlt, "p1")
    drain(sUlt)
    assert(sUlt.players.p1.life === 4, "CP12-e1: コスト6以下アルティメットのアタックではライフが減る")
    const s2 = game("cp12-domain", true)
    putOnField(s2, "p1", "BS53-CP12", 4)
    const attacker2 = putOnField(s2, "p1", VANILLA, 1)
    const target = putOnField(s2, "p2", VANILLA, 2)
    const reserveBefore = s2.players.p2.reserve
    attackDeclare(s2, "p1", attacker2)
    assert(target.cores === 1 && s2.players.p2.reserve === reserveBefore + 1, "CP12-e2a: ミニオンでないアタックではリザーブへ")
    takeLifeAndResolve(s2, "p2")
    drain(s2)
    const s3 = game("cp12-domain-minion", true)
    putOnField(s3, "p1", "BS53-CP12", 4)
    const minion = putOnField(s3, "p1", "BS53-CP04", 1)
    const target3 = putOnField(s3, "p2", VANILLA, 2)
    const trashBefore = s3.players.p2.trashCores
    attackDeclare(s3, "p1", minion)
    assert(target3.cores === 1 && s3.players.p2.trashCores === trashBefore + 1, "CP12-e2b: ミニオンのアタックではトラッシュへ")
    takeLifeAndResolve(s3, "p2")
    drain(s3)
}

console.log("=== BS53-RV005 召喚時起幻の体数ぶんブロック不可／聖命でライフ+1 ===")
{
    const s = game("rv005-summon", true)
    putOnField(s, "p1", "BS53-001", 1)
    putOnField(s, "p1", "BS53-003", 1)
    const me = putOnField(s, "p1", "BS53-RV005", 1)
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1)
    fireSummonTrigger(s, "p1", me)
    drain(s)
    const attacker = s.players.p1.field.spirits[0]!
    attackDeclare(s, "p1", attacker)
    const blocker = s.players.p2.field.spirits[0]!
    const err = declareBlock(s, "p2", blocker.instanceId)
    drain(s)
    assert(err !== null, "RV005-e1: 起幻3体で相手スピリット3体がブロックできない")
    takeLifeAndResolve(s, "p2")
    drain(s)
    const s2 = game("rv005-seimei", true)
    const me2 = putOnField(s2, "p1", "BS53-RV005", 2)
    s2.players.p1.life = 4
    attackLife(s2, "p1", me2)
    assert(s2.players.p1.life === 5, "RV005-e2b: 聖命でボイドからコア1個をライフへ")
    assert(s2.players.p2.life === 4, "RV005-e2a: アタックで相手ライフが減る")
}

console.log("=== BS53-RV006 手元起幻＋闘神でコスト-2ずつ／召喚時コスト合計10まで破壊／アタック時破壊でライフ ===")
{
    const s = game("rv006-cost")
    s.players.p1.tegamoto = ["BS53-055", "BS53-060", "BS53-001"]
    assert(effectiveCost(s, "p1", getCard("BS53-RV006")) === 8, "RV006-e1: 起幻と闘神の両方を持つ2枚でコスト-4")
    const s2 = game("rv006-summon", true)
    const me = putOnField(s2, "p1", "BS53-RV006", 1)
    putOnField(s2, "p2", "BS01-012", 1)
    putOnField(s2, "p2", COST6, 1)
    putOnField(s2, "p2", VANILLA, 1)
    fireSummonTrigger(s2, "p1", me)
    drain(s2)
    assert(s2.players.p2.field.spirits.length === 1, "RV006-e2: コスト合計10まで好きなだけ破壊")
    const s3 = game("rv006-attack", true)
    const me3 = putOnField(s3, "p1", "BS53-RV006", 3)
    putOnField(s3, "p2", VANILLA, 1)
    attackDeclare(s3, "p1", me3)
    assert(!fieldHas(s3, "p2", VANILLA), "RV006-e3: コスト以下の相手スピリット1体を破壊")
    assert(s3.players.p2.life === 4, "RV006-e3: 相手ライフのコア1個をリザーブへ")
    takeLifeAndResolve(s3, "p2")
    drain(s3)
}

console.log("=== BS53-X04 戻らない／手札耐性＋フラッシュ無償召喚でそのターン耐性／アタック・ブロック時BP+5000＋回復 ===")
{
    const s = game("x04-return", true)
    putOnField(s, "p1", "BS53-X04", 1)
    const opp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "return", to: "hand", count: 1, filter: { family: "醒皇" } })
    drain(s)
    assert(fieldHas(s, "p1", "BS53-X04"), "X04-e1: 手札に戻す効果では戻らない")
    const s2 = game("x04-hand", true)
    s2.players.p1.hand = ["BS53-X04"]
    const opp2 = putOnField(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2, { type: "discard", from: "hand", side: "opponent", count: 1 })
    drain(s2)
    assert(s2.players.p1.hand.includes("BS53-X04"), "X04-e2a: 手札にあるこのカードは相手の効果を受けない（Q8428）")
    const s3 = game("x04-flash", true)
    s3.players.p1.trashCards = ["BS53-036", "BS53-036", "BS53-037"]
    s3.players.p1.hand = ["BS53-X04"]
    const attacker = putOnField(s3, "p2", VANILLA, 1)
    attackDeclare(s3, "p2", attacker)
    if (s3.priorityPlayer !== "p1") act(s3, s3.priorityPlayer, { type: "pass" })
    const err = handleAction(s3, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS53-X04-e2b" } })
    assert(err === null, `X04-e2b: フラッシュ無償召喚が通る（${err ?? ""}）`)
    drain(s3)
    assert(fieldHas(s3, "p1", "BS53-X04"), "X04-e2b: 場に出る")
    const opp3 = putOnField(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp3, { type: "destroy", count: 1, filter: { family: "醒皇" } })
    drain(s3)
    assert(fieldHas(s3, "p1", "BS53-X04"), "X04-e2b: このターンの間相手の効果を受けない")
    const s4 = game("x04-attack", true)
    const me4 = putOnField(s4, "p1", "BS53-X04", 3)
    const before = effectiveBp(s4, "p1", me4)
    attackDeclare(s4, "p1", me4)
    assert(effectiveBp(s4, "p1", me4) === before + 5000, "X04-e3a: アタック時BP+5000")
    assert(!me4.isRested, "X04-e3a: ターンに1回回復できる")
    takeLifeAndResolve(s4, "p2")
    drain(s4)
    const s5 = game("x04-block", true)
    const me5 = putOnField(s5, "p1", "BS53-X04", 3)
    const before5 = effectiveBp(s5, "p1", me5)
    const attacker5 = putOnField(s5, "p2", VANILLA, 1)
    attackDeclare(s5, "p2", attacker5)
    assert(declareBlock(s5, "p1", me5.instanceId) === null, "X04: ブロック宣言")
    drain(s5)
    assert(effectiveBp(s5, "p1", me5) === before5 + 5000 || !fieldHas(s5, "p2", VANILLA), "X04-e3b: ブロック時BP+5000")
    // Q8429: 煌臨元になっているとき、煌臨したスピリットが手札に戻ると X04 は戻らず破棄される
    const s6 = game("x04-qa8429", true)
    const host6 = putOnField(s6, "p1", VANILLA, 1)
    host6.kourinOrigins = ["BS53-X04"]
    const opp6 = putOnField(s6, "p2", VANILLA, 1)
    resolveAction(s6, "p2", opp6, { type: "return", to: "hand", count: 1, filter: { nameContains: "ロクケラトプス" } })
    drain(s6)
    assert(s6.players.p1.hand.includes(VANILLA), "Q8429: 煌臨したスピリットは手札に戻る")
    assert(!s6.players.p1.hand.includes("BS53-X04") && s6.players.p1.trashCards.includes("BS53-X04"), "Q8429: 煌臨元のX04は戻らず破棄される")
    // Q8430: 「フラッシュ効果を使えない」の下でもフラッシュタイミングで召喚できる
    const s7 = game("x04-qa8430", true)
    s7.players.p1.trashCards = ["BS53-036", "BS53-036", "BS53-037"]
    s7.players.p1.hand = ["BS53-X04"]
    const attacker7 = putOnField(s7, "p2", VANILLA, 1)
    attackDeclare(s7, "p2", attacker7)
    resolveAction(s7, "p2", attacker7, { type: "timedEffect", duration: "battle", side: "opponent", content: [{ type: "battleLock", lock: "allFlash" }] })
    drain(s7)
    if (s7.priorityPlayer !== "p1") act(s7, s7.priorityPlayer, { type: "pass" })
    assert(timedAllFlashLocked(s7, "p1"), "Q8430前提: フラッシュ効果を使えない状態")
    const x04Option = handUsageOptions(s7, "p1", 0).find((o) => o.kind === "summon" && o.action.type === "summon" && o.action.mode?.kind === "flashSummon" && o.action.mode.effectId === "BS53-X04-e2b")
    assert(x04Option !== undefined && x04Option.denial === null && (x04Option.usable || x04Option.usableField), "Q8430: 画面の一覧でも召喚できる")
    const err7 = handleAction(s7, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS53-X04-e2b" } })
    assert(err7 === null, `Q8430: フラッシュ効果を使えない下でも召喚できる（${err7 ?? ""}）`)
    drain(s7)
    assert(fieldHas(s7, "p1", "BS53-X04"), "Q8430: 場に出る")
    takeLifeAndResolve(s7, "p1")
    drain(s7)
    // Q8430 の裏側：見出しに「フラッシュ」があるフラッシュ召喚は「フラッシュ効果を使えない」で止まる
    // （【音速】BS52-020 と見出しだけの BS51-074。サーバー判定と画面の一覧の両方）
    for (const [cardId, effectId, setup] of [
        ["BS52-020", "BS52-020-e2", (_s: GameState) => {}],
        ["BS51-074", "BS51-074-e1", (s: GameState) => { putOnField(s, "p2", GREEN_OPENER, 1) }],
    ] as [string, string, (s: GameState) => void][]) {
        const open = game(`flash-effect-open-${cardId}`, true)
        open.players.p1.hand = [cardId]
        setup(open)
        const openAttacker = putOnField(open, "p2", VANILLA, 1)
        attackDeclare(open, "p2", openAttacker)
        if (open.priorityPlayer !== "p1") act(open, open.priorityPlayer, { type: "pass" })
        const openErr = handleAction(open, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId } })
        assert(openErr === null, `${cardId}前提: 封じられていなければフラッシュ召喚できる（${openErr ?? ""}）`)
        drain(open)
        const locked = game(`flash-effect-locked-${cardId}`, true)
        locked.players.p1.hand = [cardId]
        setup(locked)
        const lockedAttacker = putOnField(locked, "p2", VANILLA, 1)
        attackDeclare(locked, "p2", lockedAttacker)
        resolveAction(locked, "p2", lockedAttacker, { type: "timedEffect", duration: "battle", side: "opponent", content: [{ type: "battleLock", lock: "allFlash" }] })
        drain(locked)
        if (locked.priorityPlayer !== "p1") act(locked, locked.priorityPlayer, { type: "pass" })
        assert(timedAllFlashLocked(locked, "p1"), `${cardId}前提: フラッシュ効果を使えない状態`)
        const lockedOption = handUsageOptions(locked, "p1", 0).find((o) => o.kind === "summon" && o.action.type === "summon" && o.action.mode?.kind === "flashSummon" && o.action.mode.effectId === effectId)
        assert(lockedOption !== undefined && lockedOption.denial !== null && !lockedOption.usable && !lockedOption.usableField, `${cardId}: 画面の一覧でも召喚できない`)
        const lockedErr = handleAction(locked, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId } })
        assert(lockedErr !== null, `${cardId}: フラッシュ効果を使えない下では召喚できない`)
        assert(locked.players.p1.hand.includes(cardId), `${cardId}: 手札に残る`)
    }
    // 同型：トラッシュのフラッシュ召喚も見出しで分かれる（CB10-067 は見出し無しで止まらない／BSC20-006 は見出しありで止まる）
    const trashOpen = game("flash-trash-cb10-067", true)
    const ghost = putOnField(trashOpen, "p1", "SD42-CP01", 1)
    const trashOpp = putOnField(trashOpen, "p2", VANILLA, 1)
    trashOpen.players.p1.trashCards = ["CB10-067"]
    attackDeclare(trashOpen, "p1", ghost)
    resolveAction(trashOpen, "p2", trashOpp, { type: "timedEffect", duration: "battle", side: "opponent", content: [{ type: "battleLock", lock: "allFlash" }] })
    drain(trashOpen)
    if (trashOpen.priorityPlayer !== "p1") act(trashOpen, trashOpen.priorityPlayer, { type: "pass" })
    assert(timedAllFlashLocked(trashOpen, "p1"), "CB10-067前提: フラッシュ効果を使えない状態")
    const trashErr = handleAction(trashOpen, "p1", { type: "summonFromTrash", trashIndex: 0 })
    assert(trashErr === null, `CB10-067: 見出しが無いのでフラッシュ効果を使えない下でも召喚できる（${trashErr ?? ""}）`)
    drain(trashOpen)
    assert(fieldHas(trashOpen, "p1", "CB10-067"), "CB10-067: 場に出る")
    const trashLocked = game("flash-trash-bsc20-006", true)
    const trashAttacker = putOnField(trashLocked, "p1", VANILLA, 1)
    const trashOpp2 = putOnField(trashLocked, "p2", VANILLA, 1)
    trashLocked.players.p1.trashCards = ["BSC20-006"]
    attackDeclare(trashLocked, "p1", trashAttacker)
    resolveAction(trashLocked, "p2", trashOpp2, { type: "timedEffect", duration: "battle", side: "opponent", content: [{ type: "battleLock", lock: "allFlash" }] })
    drain(trashLocked)
    if (trashLocked.priorityPlayer !== "p1") act(trashLocked, trashLocked.priorityPlayer, { type: "pass" })
    assert(timedAllFlashLocked(trashLocked, "p1"), "BSC20-006前提: フラッシュ効果を使えない状態")
    const trashLockedErr = handleAction(trashLocked, "p1", { type: "summonFromTrash", trashIndex: 0 })
    assert(trashLockedErr !== null, "BSC20-006: 見出しがあるのでフラッシュ効果を使えない下では召喚できない")
    assert(trashLocked.players.p1.trashCards.includes("BSC20-006"), "BSC20-006: トラッシュに残る")
    // Q8431: 「相手のスピリットすべては効果を発揮できない」の下では耐性が発揮しない
    const s8 = game("x04-qa8431", true)
    s8.players.p1.trashCards = ["BS53-036", "BS53-036", "BS53-037"]
    s8.players.p1.hand = ["BS53-X04"]
    const ally8 = putOnField(s8, "p1", VANILLA, 1)
    const attacker8 = putOnField(s8, "p2", VANILLA, 1)
    resolveAction(s8, "p2", attacker8, { type: "timedEffect", duration: "turn", side: "opponent", all: true, content: [{ type: "effectsDisabled" }] })
    drain(s8)
    refreshLevelAsOverrides(s8)
    assert(ally8.timedEffectsDisabled === true, "Q8431前提: 自分のスピリットの効果が発揮できない状態")
    attackDeclare(s8, "p2", attacker8)
    if (s8.priorityPlayer !== "p1") act(s8, s8.priorityPlayer, { type: "pass" })
    const err8 = handleAction(s8, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS53-X04-e2b" } })
    assert(err8 === null, `Q8431: 召喚自体はできる（${err8 ?? ""}）`)
    drain(s8)
    assert(fieldHas(s8, "p1", "BS53-X04"), "Q8431: 場に出る")
    const opp8 = putOnField(s8, "p2", VANILLA, 1)
    resolveAction(s8, "p2", opp8, { type: "destroy", count: 1, filter: { family: "醒皇" } })
    drain(s8)
    assert(!fieldHas(s8, "p1", "BS53-X04"), "Q8431: このターンの耐性は発揮せず破壊される")
    takeLifeAndResolve(s8, "p1")
    drain(s8)
    // Q27201: 「防げない」戻し効果でも X04 は戻らない（戻らない効果自体は無効にできない）
    const s9 = game("x04-qa27201", true)
    putOnField(s9, "p1", "BS53-X04", 1)
    const vanilla9 = putOnField(s9, "p1", VANILLA, 1)
    const opp9 = putOnField(s9, "p2", VANILLA, 1)
    resolveAction(s9, "p2", opp9, { type: "return", to: "hand", count: 1, pierce: { stoppedOnlyBy: [] }, filter: { nameContains: "ロクケラトプス" } })
    drain(s9, [vanilla9.instanceId])
    assert(s9.players.p1.hand.includes(VANILLA), "Q27201前提: 防げない戻しで通常のスピリットは戻る")
    resolveAction(s9, "p2", opp9, { type: "return", to: "hand", count: 1, pierce: { stoppedOnlyBy: [] }, filter: { family: "醒皇" } })
    drain(s9)
    assert(fieldHas(s9, "p1", "BS53-X04") && !s9.players.p1.hand.includes("BS53-X04"), "Q27201: 防げない戻しでもX04は手札に戻らない")
}

console.log("すべてのチェックに合格しました 🎉（part2382）")
