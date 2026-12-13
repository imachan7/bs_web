// smoke パート1363（AI 戦術強化の回帰テスト：無駄マジック抑止・二部マッチング打点・Lv効果解禁コア配分・軽減連鎖展開・選択評価）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { decideAiAction } from "../../server/src/ai/index"
import { DEFAULT_POLICY, LEVEL_POLICY } from "../../server/src/ai/policy"

const DIAMOND = "BS07-076" // ダイヤモンドストライク（白・フラッシュ：武装1体を回復）
const CONSARD = "SJ13-13" // コンサード・キャノン（白・系統「武装」）
const ZEKKO = "SD06-016" // 絶甲氷盾（白・フラッシュ：バトル終了時にアタックステップ終了）
const TEMPEST = "BS01-122" // フレイムテンペスト（赤・フラッシュ：BP3000以下すべて破壊）
const LOBSTERK = "BS02-040" // ロブスターク（白・Lv1から【装甲：赤】・BP1000）
const CANCERD = "BS10-X03" // 巨蟹武神キャンサード（緑・光導・2体でないとブロックできない）
const ROKU = "BS01-002" // ロクケラトプス（赤・コスト1・赤軽減1・Lv1=1/Lv2=2/Lv3=3コア）
const HERA = "BS01-058" // ヘラクレス・ジオ（緑・3コア=Lv2 BP6000・5コア=Lv3 BP8000）
const JOKER = "BS01-022" // 大鎌フール・ジョーカー（紫・Lv1=1コアBP3000効果なし／Lv2=2コアBP4000『アタック時』効果解禁）
const SENJO = "BS01-098" // 燃えさかる戦場（赤ネクサス・コスト3・赤軽減2・Lv1=0コア／Lv2=2コア）
const GUARDNER = "BS09-011" // 盾騎士ガードナー（紫スピリット・コスト2・紫1赤1軽減・紫シンボル1）
const TAUROS = "BS01-013" // タウロスナイト（赤スピリット・コスト4・赤軽減2）
const ULT_SIEG = "SD19-X01" // アルティメット・ジークフリード（赤アルティメット・召喚条件：赤スピリット1体以上）

console.log("=== 前提: カードデータの機械確認 ===")
{
    assert(getCard(DIAMOND).name === "ダイヤモンドストライク" && getCard(DIAMOND).type === "magic", "DIAMOND確認")
    assert(getCard(CONSARD).name === "コンサード・キャノン" && getCard(CONSARD).family.includes("武装"), "CONSARD確認")
    assert(getCard(ZEKKO).name === "絶甲氷盾" && getCard(ZEKKO).type === "magic", "ZEKKO確認")
    assert(getCard(TEMPEST).name === "フレイムテンペスト" && getCard(TEMPEST).type === "magic", "TEMPEST確認")
    assert(getCard(LOBSTERK).name === "ロブスターク" && getCard(LOBSTERK).type === "spirit", "LOBSTERK確認")
    assert(getCard(CANCERD).name === "巨蟹武神キャンサード" && getCard(CANCERD).type === "spirit", "CANCERD確認")
    assert(getCard(JOKER).name === "大鎌フール・ジョーカー" && getCard(JOKER).levels[1]?.cores === 2, "JOKER確認")
    assert(getCard(SENJO).name === "燃えさかる戦場" && getCard(SENJO).type === "nexus", "SENJO確認")
    assert(getCard(GUARDNER).name === "盾騎士ガードナー" && getCard(GUARDNER).reduction.includes("red"), "GUARDNER確認")
    assert(getCard(TAUROS).name === "タウロスナイト" && getCard(TAUROS).cost === 4, "TAUROS確認")
    assert(getCard(ULT_SIEG).name === "アルティメット・ジークフリード" && getCard(ULT_SIEG).type === "ultimate", "ULT_SIEG確認")
}

function baseGame(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    runTurnStart(s)
    s.interactiveTargets = true
    s.turn = 4
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.deck = Array.from({ length: 30 }, () => ROKU)
        p.hand = []
        p.burst = null
        p.burstSet = false
        p.reserve = 6
        p.trashCores = 0
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
    }
    refreshLevelAsOverrides(s)
    return s
}

console.log("=== 1. 全員回復状態のメインステップで回復マジックを空撃ちしない ===")
{
    const s = baseGame("no-wasted-refresh")
    s.players.p1.field.spirits = [createInstance(CONSARD, 1, 5)]
    s.players.p1.hand = [DIAMOND]
    refreshLevelAsOverrides(s)
    assert(decideAiAction(s, "p1", new Set(), LEVEL_POLICY)?.action.type === "castMagic", "旧方針はメインで回復マジックを空撃ちする")
    assert(decideAiAction(s, "p1", new Set(), DEFAULT_POLICY)?.action.type === "nextPhase", "新既定は空撃ちせずアタックステップへ進む")
}

console.log("=== 2. 後続アタッカーがいない相手最終アタックに終了マジックを無駄撃ちしない ===")
{
    const makeBattle = (extraReadyOpp: boolean): GameState => {
        const s = baseGame("stop-flash-" + String(extraReadyOpp))
        s.turnPlayer = "p2"
        s.phase = "attack"
        s.players.p1.life = 4
        s.players.p1.reserve = 5
        s.players.p1.hand = [ZEKKO]
        const atk = createInstance(ROKU, 1, 2)
        s.players.p2.field.spirits = extraReadyOpp ? [atk, createInstance(ROKU, 1, 2)] : [atk]
        refreshLevelAsOverrides(s)
        assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "p2アタック成立")
        return s
    }
    const single = makeBattle(false)
    assert(decideAiAction(single, "p1", new Set(), LEVEL_POLICY)?.action.type === "castMagic", "旧方針は後続0体でも絶甲氷盾を撃つ")
    assert(decideAiAction(single, "p1", new Set(), DEFAULT_POLICY)?.action.type === "pass", "新既定は後続0体なら温存する")

    const multi = makeBattle(true)
    assert(decideAiAction(multi, "p1", new Set(), DEFAULT_POLICY)?.action.type === "castMagic", "後続の未疲労アタッカーがいれば絶甲氷盾を撃つ")
}

console.log("=== 3. 【装甲：赤】で防がれる相手しかいないときに赤の範囲破壊マジックを無駄撃ちしない ===")
{
    const s = baseGame("armor-filter")
    s.players.p1.reserve = 8
    // 自分は BP4000（焼かれない）、相手は BP1000 だが【装甲：赤】を持つロブスターク1体のみ
    s.players.p1.field.spirits = [createInstance(ROKU, 1, 3)]
    s.players.p1.hand = [TEMPEST]
    s.players.p2.field.spirits = [createInstance(LOBSTERK, 1, 1)]
    refreshLevelAsOverrides(s)
    assert(decideAiAction(s, "p1", new Set(), LEVEL_POLICY)?.action.type === "castMagic", "旧方針は装甲持ちしかいなくても撃つ")
    assert(decideAiAction(s, "p1", new Set(), DEFAULT_POLICY)?.action.type !== "castMagic", "新既定は耐性で防がれるだけなら撃たない")
}

console.log("=== 4. 2体ブロック要求による厳密リーサル計算（旧は返り討ちと誤認して止まる場面で詰め切る） ===")
{
    const s = baseGame("cancerd-lethal")
    s.phase = "attack"
    s.players.p1.life = 5
    s.players.p1.reserve = 0
    s.players.p2.reserve = 0
    s.players.p2.life = 2
    // p1: キャンサード2体（各BP6000・2体ブロック要求）＝合計2打点
    // p2: ヘラクレス・ジオ Lv3（5コア=BP8000）1体のみ → 1体ではブロック成立せず2点とも確定貫通してリーサル
    s.players.p1.field.spirits = [createInstance(CANCERD, 1, 1), createInstance(CANCERD, 1, 1)]
    s.players.p2.field.spirits = [createInstance(HERA, 1, 5)]
    refreshLevelAsOverrides(s)
    assert(decideAiAction(s, "p1", new Set(), LEVEL_POLICY)?.action.type === "endTurn", "旧方針はブロッカー1体とBP負けに惑わされて終了する")
    assert(decideAiAction(s, "p1", new Set(), DEFAULT_POLICY)?.action.type === "attack", "新既定は2体ブロック要求の確定貫通リーサルを読んでアタックする")
}

console.log("=== 5. Lvアップで『アタック時』効果が解禁される個体へ余剰コアを移してからアタックする ===")
{
    const s = baseGame("lv2-effect-unlock")
    s.players.p1.reserve = 0
    s.players.p2.reserve = 0
    const joker = createInstance(JOKER, 1, 1)
    const hera = createInstance(HERA, 1, 3)
    s.players.p1.field.spirits = [joker, hera]
    s.players.p2.field.spirits = [createInstance(ROKU, 1, 1)]
    refreshLevelAsOverrides(s)
    assert(decideAiAction(s, "p1", new Set(), LEVEL_POLICY)?.action.type === "nextPhase", "旧方針はBP勝敗数が変わらないためコアを移さない")
    for (let i = 0; i < 5 && s.phase === "main"; i++) {
        const m = decideAiAction(s, "p1", new Set(), DEFAULT_POLICY)!
        assert(handleAction(s, "p1", m.action) === null, `手を受理: ${m.reason}`)
    }
    assert(joker.cores === 2 && s.phase === "attack", `フール・ジョーカーがLv2(2コア)になってアタックステップへ進んだ（cores=${joker.cores}）`)
}

console.log("=== 6. 軽減シンボルを供給するネクサスを0コア先行配置して同ターンに他色スピリットも連鎖展開する ===")
{
    const runMain = (policy: typeof DEFAULT_POLICY): number => {
        const s = baseGame("chain-deploy")
        s.players.p1.reserve = 5
        // 空の場・リザーブ5：ガードナー（紫シンボル・赤軽減持ち）を先に出すと赤シンボルが増えず燃えさかる戦場（コスト3）が出せないが、
        // 燃えさかる戦場を0コア（コスト3）で先に配置すれば赤軽減が効いてガードナー（実効1+維持1=2コア）も同ターンに出し切れる
        s.players.p1.hand = [SENJO, GUARDNER]
        refreshLevelAsOverrides(s)
        for (let i = 0; i < 6 && s.phase === "main"; i++) {
            const m = decideAiAction(s, "p1", new Set(), policy)!
            assert(handleAction(s, "p1", m.action) === null, `手を受理: ${m.reason}`)
        }
        return s.players.p1.field.spirits.length + s.players.p1.field.nexuses.length
    }
    assert(runMain(LEVEL_POLICY) === 1, "旧方針はスピリットを先に出して軽減がつながらず1枚しか出せない")
    assert(runMain(DEFAULT_POLICY) === 2, "新既定は赤ネクサスを0コア先行配置して軽減をつなぎ2枚とも展開し切る")
}

console.log("=== 7. 選択待ち（味方回復は疲労した主力へ・手札からの召喚選択は高コスト主力へ） ===")
{
    const s = baseGame("choice-eval")
    const weak = createInstance(ROKU, 1, 1)
    const ace = createInstance(HERA, 1, 3)
    ace.isRested = true
    s.players.p1.field.spirits = [weak, ace]
    s.pendingChoice = {
        pid: "p1",
        kind: "target",
        prompt: "回復させる自分のスピリット1体を選んでください",
        candidates: [weak.instanceId, ace.instanceId],
        optional: false,
        action: { type: "refresh", count: 1 } as never,
    } as never
    const oldTarget = (decideAiAction(s, "p1", new Set(), LEVEL_POLICY)?.action as { instanceId?: string }).instanceId
    const newTarget = (decideAiAction(s, "p1", new Set(), DEFAULT_POLICY)?.action as { instanceId?: string }).instanceId
    assert(oldTarget === weak.instanceId, "旧方針は味方選択で常に弱い個体を選んでしまう")
    assert(newTarget === ace.instanceId, "新既定は味方へのプラス効果では疲労中の主力個体を選ぶ")

    s.pendingChoice = {
        pid: "p1",
        kind: "card",
        cardZone: "hand",
        cardOwner: "p1",
        cardIndices: [0, 1],
        prompt: "コストを支払わずに召喚するスピリットカードを選んでください",
        candidates: [],
        optional: false,
        action: { type: "summon", from: "hand" } as never,
    } as never
    s.players.p1.hand = [ROKU, TAUROS]
    const oldCard = (decideAiAction(s, "p1", new Set(), LEVEL_POLICY)?.action as { cardIndex?: number }).cardIndex
    const newCard = (decideAiAction(s, "p1", new Set(), DEFAULT_POLICY)?.action as { cardIndex?: number }).cardIndex
    assert(oldCard === 0, "旧方針は手札選択を常に破棄とみなして最軽量のコスト1を選ぶ")
    assert(newCard === 1, "新既定は召喚選択と判定して高コスト主力カードを選ぶ")
}

console.log("=== 8. アルティメットの召喚と『アタック時』効果持ち優先のアタック順序 ===")
{
    const s = baseGame("ultimate-and-order")
    s.players.p1.reserve = 6
    const redSeed = createInstance(ROKU, 1, 1) // 赤スピリット（召喚条件達成）
    s.players.p1.field.spirits = [redSeed]
    s.players.p1.hand = [ULT_SIEG]
    refreshLevelAsOverrides(s)

    const sumMove = decideAiAction(s, "p1", new Set(), DEFAULT_POLICY)!
    assert(sumMove.action.type === "summon", "手札のアルティメットを召喚する")
    assert(handleAction(s, "p1", sumMove.action) === null, "アルティメット召喚が受理される")
    assert(s.players.p1.field.ultimates.length === 1, "フィールドにアルティメットが出た")

    s.players.p1.field.ultimates = []
    const vanilla = createInstance(HERA, 1, 3) // BP6000 バニラ
    const jokerLv2 = createInstance(JOKER, 1, 2) // BP4000 アタック時破壊持ち
    s.players.p1.field.spirits = [vanilla, jokerLv2]
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    const oldFirst = (decideAiAction(s, "p1", new Set(), LEVEL_POLICY)?.action as { instanceId?: string }).instanceId
    const newFirst = (decideAiAction(s, "p1", new Set(), DEFAULT_POLICY)?.action as { instanceId?: string }).instanceId
    assert(oldFirst === vanilla.instanceId, "旧方針はBPが高いだけのバニラから殴る")
    assert(newFirst === jokerLv2.instanceId, "新既定は『アタック時』除去効果を持つ個体から先に殴って露払いする")
}

console.log("すべてのチェックに合格しました 🎉（part1385）")
