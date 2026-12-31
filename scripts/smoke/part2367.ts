// smoke パート2367（超煌臨編：スピリットカードをフィールドに置く仕組み kimeraCards と SJ19-03 創界神カオス 1/2）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState } from "./helpers"
import { viewFor } from "../../server/src/logic/GameState"
import { restartGame } from "../../server/src/logic/gameRestart"
import { applyDebugBoard } from "../../server/src/logic/debugBoard"
import { countCards } from "./countCards"
import { effectiveCost, ownFieldSymbolColors } from "../../shared/cost"
import { effectSources } from "../../server/src/logic/EffectModules"

const CHAOS = "SJ19-03" // 創界神カオス（6色・コスト3・Lv1:0 / Lv2:4）
const SAGIT = "BS38-RVX01" // 光龍騎神サジット・アポロドラゴン（赤1色・コスト8・神皇/光導/星竜）
const GEIL = "BS35-X03" // 酉の十二神皇ゲイル・フェニックス（緑1色・コスト7・神皇/爪鳥）
const CANCERD = "BS38-RVX03" // 巨蟹武神キャンサード（緑1色・コスト6・神皇/光導/殻人）
const APOLLO_WURM = "BS44-X01" // 太陽神星龍アポロヴルム（赤1色・コスト7・化神/星竜）
const SIEGWURM_LIFE = "BS41-CP04" // 雷皇龍ジークヴルム（赤1色・印刷コスト6・星竜/古竜・ライフと同じコストにする）
const AURELIUS = "BS36-X01" // 五賢龍帝アウレリウス（赤/紫2色・コスト12・龍帝/古竜）
const TURBULENCE = "BS37-012" // 庚の加速龍タービュランス（赤1色・コスト8・古竜・召喚時に手元のアクセル持ち召喚）
const RISING_APOLLO = "BS11-X01" // 太陽神龍ライジング・アポロドラゴン（赤1色・コスト7・星竜・常時：星竜すべて指定アタック可）
const COMET_WYRM = "BS11-002" // コメットワイアーム（赤1色・コスト2・星竜/翼竜）
const FENRIG = "BS43-X04" // 闇輝石六将 機械獣神フェンリグ（白・コスト6・Sバースト）
const GOKUMAZAN = "BS42-X03" // 闇輝石六将 百刀武神ゴクマザン（緑・コスト7・Lv2【闇奥義・地獄】）
const VANILLA_RED = "BS01-002" // ロクケラトプス（赤1色・コスト1・バニラ）
const VANILLA_GREEN = "BS01-065" // スタッグビートル（緑1色・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CHAOS).name === "創界神カオス" && getCard(CHAOS).nexusKind === "grandwalker", "創界神カオス")
    assert(getCard(SAGIT).colors.length === 1 && getCard(SAGIT).colors[0] === "red" && getCard(SAGIT).cost === 8, "サジットは赤1色コスト8")
    assert(getCard(GEIL).colors.length === 1 && getCard(GEIL).colors[0] === "green" && getCard(GEIL).cost === 7, "ゲイルは緑1色コスト7")
    assert(getCard(CANCERD).cost === 6 && getCard(CANCERD).family.includes("光導"), "キャンサードはコスト6・光導")
    assert(getCard(APOLLO_WURM).cost === 7 && !getCard(APOLLO_WURM).family.includes("光導") && !getCard(APOLLO_WURM).family.includes("神皇"), "アポロヴルムはコスト7・非光導/神皇")
    assert(getCard(SIEGWURM_LIFE).colors.length === 1 && getCard(SIEGWURM_LIFE).colors[0] === "red" && getCard(SIEGWURM_LIFE).cost === 6, "雷皇龍ジークヴルムは赤1色・印刷コスト6")
    assert(getCard(AURELIUS).colors.length === 2 && getCard(AURELIUS).cost === 12, "アウレリウスは2色コスト12")
    assert(getCard(TURBULENCE).colors.length === 1 && getCard(TURBULENCE).colors[0] === "red" && getCard(TURBULENCE).cost === 8, "タービュランスは赤1色コスト8")
    assert(getCard(RISING_APOLLO).colors.length === 1 && getCard(RISING_APOLLO).colors[0] === "red" && getCard(RISING_APOLLO).cost === 7, "ライジングアポロは赤1色コスト7")
    assert(getCard(FENRIG).name === "闇輝石六将 機械獣神フェンリグ", "フェンリグ")
    assert(getCard(GOKUMAZAN).name === "闇輝石六将 百刀武神ゴクマザン", "ゴクマザン")
}

function makeChaosGame(seed: string, chaosCores = 2, interactive = true): { s: GameState; chaos: CardInstance } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: { [VANILLA_RED]: 20 }, p2: { [VANILLA_RED]: 20 } })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = []
    s.players.p1.reserve = 10
    s.players.p2.hand = []
    s.players.p2.reserve = 10
    const chaos = createInstance(CHAOS, 1, chaosCores)
    s.players.p1.field.grandwalkers.push(chaos)
    return { s, chaos }
}

console.log("=== 1. 置く：条件一致で置いてリザーブ+1／今のコスト6以下は不可／ターン1回／2色不可 ===")
{
    // 1-a: 赤1色コスト8（サジット）を対話で選んで置く → kimeraCards に入りリザーブ+1、保存則一致
    const { s, chaos } = makeChaosGame("place-ok", 2, true)
    s.players.p1.hand = [SAGIT, GEIL]
    const beforeTotal = countCards(s)
    const beforeReserve = s.players.p1.reserve

    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: chaos.instanceId, effectId: "SJ19-03-e1" })
    assert(err === null, `SJ19-03-e1 起動成功（${err ?? "OK"}）`)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "手札選択待ちが出る")
    assert(s.pendingChoice!.cardIndices?.length === 2, "赤1色と緑1色の2枚が候補に出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "サジットを選ぶ")
    assert(s.pendingChoice === null, "解決完了")
    assert(s.players.p1.kimeraCards.length === 1 && s.players.p1.kimeraCards[0] === SAGIT, "kimeraCards にサジットが入った")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === GEIL, "手札からサジットが減った")
    assert(s.players.p1.reserve === beforeReserve + 1, "リザーブにコア1個増えた")
    assert(countCards(s) === beforeTotal, "カード保存則が保たれている")

    // 1-b: 相手視点（viewFor）でも置いたカードが公開で見える
    const oppView = viewFor(s, { kind: "player", pid: "p2" })
    const ownView = viewFor(s, { kind: "player", pid: "p1" })
    assert(oppView.players.p1.kimeraCards.length === 1 && oppView.players.p1.kimeraCards[0] === SAGIT, "相手視点の viewFor でも kimeraCards が見える")
    assert(ownView.players.p1.kimeraCards.length === 1 && ownView.players.p1.kimeraCards[0] === SAGIT, "自分視点の viewFor でも kimeraCards が見える")

    // 1-c: ターンに1回（手札にゲイルが残っていても同ターン2回目は不可）
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: chaos.instanceId, effectId: "SJ19-03-e1" })
    assert(err2 !== null, "同ターン2回目は起動できない")
}
{
    // 1-d: 印刷コスト6（キャンサード）は置けない
    const { s, chaos } = makeChaosGame("place-cost6", 2, true)
    s.players.p1.hand = [CANCERD]
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: chaos.instanceId, effectId: "SJ19-03-e1" })
    assert(err !== null, "印刷コスト6のカードは置けない")
    assert(s.players.p1.kimeraCards.length === 0, "kimeraCards は空のまま")
}
{
    // 1-e: Q24428 今のコストで見る（BS41-CP04 雷皇龍ジークヴルム：ライフ5→コスト5で不可／ライフ7→コスト7で可）
    const { s, chaos } = makeChaosGame("place-current-cost", 2, true)
    s.players.p1.hand = [SIEGWURM_LIFE]
    s.players.p1.life = 5
    const errLow = handleAction(s, "p1", { type: "activateAbility", instanceId: chaos.instanceId, effectId: "SJ19-03-e1" })
    assert(errLow !== null, "今のコストが5（6以下）なら置けない")
    s.players.p1.life = 7
    const errHigh = handleAction(s, "p1", { type: "activateAbility", instanceId: chaos.instanceId, effectId: "SJ19-03-e1" })
    assert(errHigh === null, `今のコストが7以上なら置ける（${errHigh ?? "OK"}）`)
    if (s.pendingChoice) assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "選択")
    assert(s.players.p1.kimeraCards.length === 1 && s.players.p1.kimeraCards[0] === SIEGWURM_LIFE, "今のコスト7のジークヴルムが置かれた")
}
{
    // 1-f: 2色のカード（アウレリウス：赤/紫・コスト12・古竜）は置けない
    const { s, chaos } = makeChaosGame("place-2color", 2, true)
    s.players.p1.hand = [AURELIUS]
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: chaos.instanceId, effectId: "SJ19-03-e1" })
    assert(err !== null, "2色カード（赤/紫）は置けない")
    assert(s.players.p1.kimeraCards.length === 0, "kimeraCards は空のまま")
}

console.log("=== 2. 置いた後：軽減・シンボル・スピリット数・コア配置・召喚・効果に入らない ===")
{
    const { s, chaos } = makeChaosGame("after-place", 2, false)
    s.players.p1.hand = [SAGIT]
    const symbolsBefore = ownFieldSymbolColors(s, "p1")
    const costBefore = effectiveCost(s, "p1", getCard(APOLLO_WURM))

    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: chaos.instanceId, effectId: "SJ19-03-e1" }) === null, "サジットを置く")
    assert(s.players.p1.kimeraCards[0] === SAGIT, "kimeraCards に入った")

    // 軽減シンボルが増えない・フィールドシンボルが増えない
    const symbolsAfter = ownFieldSymbolColors(s, "p1")
    const costAfter = effectiveCost(s, "p1", getCard(APOLLO_WURM))
    assert(symbolsAfter.size === symbolsBefore.size, "フィールドのシンボル数が増えない")
    assert(costAfter === costBefore, `軽減が増えない（前=${costBefore} 後=${costAfter}）`)

    // スピリットの場に入らない・効果発生源に入らない
    assert(s.players.p1.field.spirits.length === 0, "スピリットの数に入らない")
    assert(!effectSources(s, "p1").some((src) => src.cardId === SAGIT), "effectSources に入らない")

    // コアを置けない（kimeraCards に instanceId が無く、存在しない ID への moveCore は拒否）
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: "kimera:0", direction: "add" }) !== null, "kimeraCards にコアを置けない")

    // 召喚できない（Q24429・Q24430：手札が空なので召喚不可）
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) !== null, "置いたカードは召喚できない")
}

console.log("=== 3. 置いたカードの効果（『召喚時』・常時）が働かない ===")
{
    // 3-a: 『召喚時』効果（BS37-012 タービュランス：召喚時に手元のアクセル持ちを召喚）が働かない
    const { s, chaos } = makeChaosGame("no-summon-effect", 2, true)
    s.players.p1.hand = [TURBULENCE]
    s.players.p1.tegamoto = [TURBULENCE]
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: chaos.instanceId, effectId: "SJ19-03-e1" }) === null, "タービュランスを置く")
    if (s.pendingChoice) assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "選択")
    assert(s.pendingChoice === null, "召喚時効果の選択が出ない")
    assert(s.players.p1.field.spirits.length === 0, "手元のアクセル持ちが召喚されない")
    assert(s.players.p1.kimeraCards[0] === TURBULENCE, "タービュランスは kimeraCards にある")
}
{
    // 3-b: 常時効果（BS11-X01 ライジング・アポロドラゴン：自分のアタックステップに星竜すべてが指定アタック可能）が働かない
    const { s, chaos } = makeChaosGame("no-continuous-effect", 2, false)
    s.players.p1.hand = [RISING_APOLLO]
    const starDragon = putOnField(s, "p1", COMET_WYRM, 1)
    const oppSpirit = putOnField(s, "p2", VANILLA_RED, 1)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: chaos.instanceId, effectId: "SJ19-03-e1" }) === null, "ライジングアポロを置く")
    assert(s.players.p1.kimeraCards[0] === RISING_APOLLO, "ライジングアポロが kimeraCards にある")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    const directErr = handleAction(s, "p1", { type: "attack", instanceId: starDragon.instanceId, targetSpiritInstanceId: oppSpirit.instanceId })
    assert(directErr !== null, "kimeraCards の常時効果（指定アタック付与）は働かない")
}

console.log("=== 4. フェンリグ（BS43-X04）：残せる／選ばなければデッキ下へ／同名2枚から1枚だけ残せる ===")
{
    const setupFenrig = (seed: string, kimera: string[]): { s: GameState; sp: CardInstance } => {
        const s = createGame(seed, { p1: "P1", p2: "P2" }, { p1: { [VANILLA_RED]: 10 }, p2: { [VANILLA_RED]: 10 } })
        s.interactiveTargets = true
        s.phase = "main"
        s.turnPlayer = "p2"
        s.players.p1.burst = FENRIG
        s.players.p1.reserve = 6
        s.players.p2.reserve = 10
        s.players.p2.deck = Array.from({ length: 8 }, () => VANILLA_RED)
        const sp = putOnField(s, "p2", VANILLA_RED, 1)
        s.players.p2.hand = [VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED] // 1枚引いて6枚
        s.players.p2.kimeraCards = [...kimera]
        return { s, sp }
    }
    const triggerFenrigToKeep = (s: GameState): void => {
        resolveAction(s, "p2", null, { type: "draw", count: 1 })
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "Sバースト確認")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "Sバースト発動")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "コア1個で召喚")
        assert(s.pendingChoice !== null && s.pendingChoice.keepZonePick !== undefined, "残す4枚の指定待ち")
    }

    // 4-a: 置いたカードを選んで残せる
    {
        const { s, sp } = setupFenrig("fenrig-keep", [SAGIT])
        triggerFenrigToKeep(s)
        assert(s.pendingChoice!.keepZonePick!.kimeraIndices.length === 1, "kimeraCards 1枚が候補に入る")
        const p1View = viewFor(s, { kind: "player", pid: "p1" })
        const kimeraCardEntry = (p1View.cardPick?.cards ?? []).find((c) => c.key === "kimera:0")
        assert(kimeraCardEntry !== undefined && kimeraCardEntry.cardId === SAGIT, "cardPick に kimera:0 が公開で並ぶ")

        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "スピリット指定")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "kimera:0" }) === null, "kimera:0 を指定")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:0" }) === null, "手札0指定")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:1" }) === null, "手札1指定")
        assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "順番選択待ち")
        assert(!s.pendingChoice!.orderPick!.keys.includes("kimera:0"), "残した kimera:0 は戻す一覧にない")
        assert(handleAction(s, "p1", { type: "resolveChoice", order: s.pendingChoice!.orderPick!.keys }) === null, "順番確定")
        assert(s.players.p2.kimeraCards.length === 1 && s.players.p2.kimeraCards[0] === SAGIT, "kimeraCards のサジットが残った")
    }

    // 4-b: 選ばなければデッキの下に戻り、kimeraCards から消える
    {
        const { s, sp } = setupFenrig("fenrig-return", [SAGIT])
        triggerFenrigToKeep(s)
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "スピリット指定")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:0" }) === null, "手札0指定")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:1" }) === null, "手札1指定")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:2" }) === null, "手札2指定")
        assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "順番選択待ち")
        const keys = s.pendingChoice!.orderPick!.keys
        assert(keys.includes("kimera:0"), "選ばなかった kimera:0 が戻す一覧にある")
        const order = [...keys.filter((k) => k !== "kimera:0"), "kimera:0"] // 一番下へ
        assert(handleAction(s, "p1", { type: "resolveChoice", order }) === null, "順番確定")
        assert(s.players.p2.kimeraCards.length === 0, "kimeraCards から消えた")
        assert(s.players.p2.deck[s.players.p2.deck.length - 1] === SAGIT, "サジットがデッキの下に戻った")
    }

    // 4-c: 同じカード2枚のうち1枚だけ選んで残せる
    {
        const { s, sp } = setupFenrig("fenrig-dup", [SAGIT, SAGIT])
        triggerFenrigToKeep(s)
        assert(s.pendingChoice!.keepZonePick!.kimeraIndices.length === 2, "同名2枚が別々に候補に入る")
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "スピリット指定")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "kimera:0" }) === null, "1枚目だけ指定")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:0" }) === null, "手札0指定")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:1" }) === null, "手札1指定")
        assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "順番選択待ち")
        const keys = s.pendingChoice!.orderPick!.keys
        assert(!keys.includes("kimera:0") && keys.includes("kimera:1"), "選んでいない2枚目だけが戻す一覧にある")
        const order = [...keys.filter((k) => k !== "kimera:1"), "kimera:1"]
        assert(handleAction(s, "p1", { type: "resolveChoice", order }) === null, "順番確定")
        assert(s.players.p2.kimeraCards.length === 1 && s.players.p2.kimeraCards[0] === SAGIT, "1枚だけ kimeraCards に残った")
        assert(s.players.p2.deck[s.players.p2.deck.length - 1] === SAGIT, "もう1枚はデッキの下に戻った")
    }
}

console.log("=== 5. ゴクマザン（BS42-X03）：緑1色で条件成立／赤1色で条件崩壊 ===")
{
    const runGokumazanCheck = (seed: string, trashCount: number, kimera: string[]): boolean => {
        const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: { [VANILLA_GREEN]: 10 }, p2: { [VANILLA_RED]: 10 } })
        s.turn = 3
        s.turnPlayer = "p2" // 相手ターン（ゴクマザンの【闇奥義・地獄】は相手ターン）
        s.phase = "start"
        // p1 に Lv2 ゴクマザン（コア3個）＋トラッシュに緑カード trashCount 枚＋kimeraCards
        putOnField(s, "p1", GOKUMAZAN, 3)
        s.players.p1.trashCards = Array.from({ length: trashCount }, () => VANILLA_GREEN)
        s.players.p1.kimeraCards = [...kimera]
        // p2 のスピリットを疲労状態で置く
        const oppSp = putOnField(s, "p2", VANILLA_RED, 1)
        oppSp.isRested = true
        runTurnStart(s) // リフレッシュステップを実行
        return !oppSp.isRested // true = 回復した（条件不成立）、false = 回復できなかった（条件成立）
    }

    // 場1（ゴクマザン）＋トラッシュ3＝4枚（kimera なし）→ 条件不成立で回復する
    assert(runGokumazanCheck("goku-4", 3, []) === true, "緑4枚では【闇奥義・地獄】不成立で回復する")
    // 場1＋トラッシュ3＋kimera(緑1色 ゲイル)1＝5枚 → 条件成立で回復できない
    assert(runGokumazanCheck("goku-5-green", 3, [GEIL]) === false, "緑1色を kimeraCards に置くと5枚になり条件成立で回復不可")
    // 場1＋トラッシュ4＋kimera(赤1色 サジット)1＝6枚だが赤が混ざる → 条件崩壊で回復する
    assert(runGokumazanCheck("goku-red-break", 4, [SAGIT]) === true, "赤1色を kimeraCards に置くと緑のみ条件が崩れ回復する")
}

console.log("=== 6. SJ19-03-e2（Lv2【神域】）：光導/神皇コスト7以上召喚で相手コア2個トラッシュ／コスト6不可 ===")
{
    // 6-a: 光導/神皇・コスト8（サジット）召喚で相手スピリットのコア2個がトラッシュへ
    const { s } = makeChaosGame("domain-ok", 4, false) // Lv2 はコア4
    s.players.p1.hand = [SAGIT]
    s.players.p1.reserve = 12
    const opp = putOnField(s, "p2", VANILLA_RED, 3)
    const beforeTrash = s.players.p2.trashCores
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "サジットを召喚")
    assert(opp.cores === 1, `相手スピリットのコアが2個減って1個（実際=${opp.cores}）`)
    assert(s.players.p2.trashCores === beforeTrash + 2, `相手トラッシュにコア2個（実際=${s.players.p2.trashCores - beforeTrash}）`)
}
{
    // 6-b: 光導/神皇でもコスト6（キャンサード）では働かない
    const { s } = makeChaosGame("domain-cost6", 4, false)
    s.players.p1.hand = [CANCERD]
    s.players.p1.reserve = 10
    const opp = putOnField(s, "p2", VANILLA_RED, 3)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "キャンサードを召喚")
    assert(opp.cores === 3, "コスト6では神域が働かない")
}
{
    // 6-c: コスト7でも光導/神皇でないスピリット（アポロヴルム）では働かない
    const { s } = makeChaosGame("domain-other-family", 4, false)
    s.players.p1.hand = [APOLLO_WURM]
    s.players.p1.reserve = 10
    const opp = putOnField(s, "p2", VANILLA_RED, 3)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "アポロヴルムを召喚")
    assert(opp.cores === 3, "光導/神皇でないコスト7では神域が働かない")
}
{
    // 6-d: カオスが Lv1（コア3）のときはコスト8の光導/神皇でも働かない
    const { s } = makeChaosGame("domain-lv1", 3, false)
    s.players.p1.hand = [SAGIT]
    s.players.p1.reserve = 12
    const opp = putOnField(s, "p2", VANILLA_RED, 3)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "サジットを召喚")
    assert(opp.cores === 3, "Lv1では神域が働かない")
}

console.log("=== 7. ゲームやり直し（restartGame）と点検用盤面（debugBoard） ===")
{
    const { s } = makeChaosGame("restart-debug", 2, false)
    s.players.p1.kimeraCards = [SAGIT, GEIL]
    const before = countCards(s)
    restartGame(s)
    assert(s.players.p1.kimeraCards.length === 0, "restartGame で kimeraCards が空になる")
    assert(countCards(s) === before, "restartGame 後もカード保存則が一致")

    const err = applyDebugBoard(s, { players: { p1: { kimeraCards: [SAGIT] } } })
    assert(err === null, `debugBoard で kimeraCards を設定できる（${err ?? "OK"}）`)
    assert(s.players.p1.kimeraCards.length === 1 && s.players.p1.kimeraCards[0] === SAGIT, "debugBoard の kimeraCards が反映された")
}

console.log("すべてのチェックに合格しました 🎉（part2367）")
