// smoke パート2142（BS49 u04：F49-2・F49-14・F49-17・pierce(levelAs/destroy self) と 8枚）
import { handPlusTegamotoSizeOf, tegamotoSizeOf } from "../../shared/rules/symbols"
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    refreshSpirit,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { fireStepTriggers } from "../../server/src/logic/stepTriggers"
import { recordTimed } from "../../server/src/logic/state/continuous"

const C017 = "BS49-017" // ウェルシ・コブラ（紫・スピリット・コスト3・Lv2:3コア）
const C041 = "BS49-041" // 障壁のクリシュナーガ・サッタル（白・スピリット・コスト3・甲竜・Lv2:2コア）
const C044 = "BS49-044" // クリシュナーガ・ビース（白・スピリット・コスト4・甲竜・Lv2:3コア）
const C047 = "BS49-047" // クリシュナーガ・アルティース（白・スピリット・コスト6・甲竜・Lv2:2コア）
const C052 = "BS49-052" // 障壁の神華の妖精コリウス（黄・スピリット・コスト3・楽族・Lv2:2コア）
const C062 = "BS49-062" // 障壁の四ツ首龍ナミツヒメノハイドラ（青・スピリット・コスト3・Lv2:2コア）
const C075 = "BS49-075" // エジットの天使シャマエル（黄・アルティメット・コスト3・Lv4:2コア）
const CRV8 = "BS49-RV008" // 華黄の城門（黄・ネクサス・コスト3・Lv2:2コア）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const WHITE_ULT = "BS24-070" // アルティメット・フレイア（白・アルティメット・Lv3:1/Lv4:3/Lv5:5）
const GREEN_ULT = "BS24-067" // アルティメット・トレントン（緑・アルティメット・Lv3:1/Lv4:2/Lv5:5）
const COST4_SP = "BS48-006" // 獅子竜トゥリバンガ（赤・コスト4・スピリット）
const COST4_BRV = "BS47-087" // Z魔神（赤・コスト4・ブレイヴ）
const COST8_SP = "BS49-014" // 大凶龍ギガノマガツカミ（紫・コスト8・スピリット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C017).name === "ウェルシ・コブラ" && getCard(C017).type === "spirit", "C017")
    assert(getCard(C041).name === "障壁のクリシュナーガ・サッタル" && getCard(C041).type === "spirit", "C041")
    assert(getCard(C044).name === "クリシュナーガ・ビース" && getCard(C044).type === "spirit", "C044")
    assert(getCard(C047).name === "クリシュナーガ・アルティース" && getCard(C047).type === "spirit", "C047")
    assert(getCard(C052).name === "障壁の神華の妖精コリウス" && getCard(C052).type === "spirit", "C052")
    assert(getCard(C062).name === "障壁の四ツ首龍ナミツヒメノハイドラ" && getCard(C062).type === "spirit", "C062")
    assert(getCard(C075).name === "エジットの天使シャマエル" && getCard(C075).type === "ultimate", "C075")
    assert(getCard(CRV8).name === "華黄の城門" && getCard(CRV8).type === "nexus", "CRV8")
    assert(getCard(WHITE_ULT).type === "ultimate" && getCard(WHITE_ULT).colors.includes("white"), "WHITE_ULT")
    assert(getCard(GREEN_ULT).type === "ultimate" && getCard(GREEN_ULT).colors.includes("green"), "GREEN_ULT")
    assert(getCard(COST4_SP).type === "spirit" && getCard(COST4_SP).cost === 4, "COST4_SP")
    assert(getCard(COST4_BRV).type === "brave" && getCard(COST4_BRV).cost === 4, "COST4_BRV")
    assert(getCard(COST8_SP).type === "spirit" && getCard(COST8_SP).cost === 8, "COST8_SP")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS49-017 e1: 効果回復でライフ上限1（発揮前の減少は数えない Q7774）＆リフレッシュステップ不発 ===")
{
    const s = game("017-e1")
    s.turnPlayer = "p2"
    s.phase = "attack"
    putSpirit(s, "p1", C017, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    opp.isRested = true

    // 発揮前にライフを1減らす（5 → 4）
    resolveAction(s, "p2", opp, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p1.life === 4, "発揮前にライフが5→4へ減る")

    // リフレッシュステップ由来（sourceType: undefined）では発火しない
    refreshSpirit(s, "p2", opp, undefined)
    assert(s.timedEffects.length === 0, "リフレッシュステップ由来では017-e1は発火しない")

    // 効果で回復（sourceType: "spirit"）→ 017-e1 発火
    opp.isRested = true
    refreshSpirit(s, "p2", opp, "spirit")
    assert(s.timedEffects.length >= 1, "効果回復で017-e1が発火する")

    // 発揮後に1は減らされる（Q7774：4 → 3）、次の1は減らない（3 のまま）
    resolveAction(s, "p2", opp, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p1.life === 3, "Q7774: 発揮後に1は減らされる（4→3）")
    resolveAction(s, "p2", opp, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p1.life === 3, "Q7774: 発揮後2回目は減らない（3のまま）")
}

console.log("=== 2. BS49-017 e2a/e2b: Lv2で破壊・バウンス耐性／Lv1は防がない ===")
{
    const s = game("017-e2")
    const lv2 = putSpirit(s, "p1", C017, 3)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === lv2.instanceId), "Lv2は相手効果で破壊されない")
    resolveAction(s, "p2", opp, { type: "return", to: "hand", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === lv2.instanceId), "Lv2は相手効果で手札に戻らない")
    resolveAction(s, "p2", opp, { type: "return", to: "deckBottom", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === lv2.instanceId), "Lv2は相手効果でデッキに戻らない")

    // Lv1（コア1）は破壊される
    lv2.cores = 1
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === lv2.instanceId), "Lv1は相手効果で破壊される")
}

console.log("=== 3. BS49-041 e1/e2/e3: 疲労残存・attackedThisTurn絞り(F49-2)・手札+手元比較耐性(F49-17) ===")
{
    const s = game("041-e1")
    const me = putSpirit(s, "p1", C041, 2)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId) && me.isRested, "041-e1: 相手効果破壊で疲労状態で残る")
    me.isRested = false
    resolveAction(s, "p2", opp, { type: "return", to: "hand", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId) && me.isRested, "041-e1: 相手効果バウンスで疲労状態で残る")
}
{
    const s = game("041-e2")
    s.turnPlayer = "p2"
    s.phase = "attack"
    putSpirit(s, "p1", C041, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    opp.isRested = true

    // 未アタック個体の効果回復では発火しない（F49-2）
    refreshSpirit(s, "p2", opp, "spirit")
    assert(s.timedEffects.length === 0, "041-e2: 未アタック個体の効果回復では発火しない")

    // 発揮前にライフを1減らす（Q7809）
    resolveAction(s, "p2", opp, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p1.life === 4, "041-e2: 発揮前にライフ5→4")

    // このターンにアタックした個体が効果で回復 → お互いのライフ上限1
    opp.attackedThisTurn = true
    opp.isRested = true
    refreshSpirit(s, "p2", opp, "spirit")
    assert(s.timedEffects.length >= 2, "041-e2: アタック済み個体の効果回復でお互いのライフ上限1が積まれる")

    resolveAction(s, "p2", opp, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p1.life === 3, "Q7809: 発揮後1は減らされる（4→3）")
    resolveAction(s, "p2", opp, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p1.life === 3, "Q7809: 発揮後2回目は減らない")
}
{
    // 041-e3: 手札+手元の合計枚数が相手と同じか少ない間、手札は相手の効果を受けない
    const s = game("041-e3")
    const me = putSpirit(s, "p1", C041, 2) // Lv2
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [VANILLA, VANILLA]
    s.players.p1.tegamoto = [VANILLA] // 合計3
    s.players.p2.hand = [VANILLA, VANILLA]
    s.players.p2.tegamoto = [VANILLA] // 合計3（同じ）
    resolveAction(s, "p2", opp, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(s.players.p1.hand.length === 2, "041-e3: 手札+手元が相手と同じ(3<=3)なら手札は破棄されない")

    // 自分の方が多い（4 > 3）と手札耐性が外れる
    s.players.p1.hand.push(VANILLA) // 合計4
    resolveAction(s, "p2", opp, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(s.players.p1.hand.length === 2, "041-e3: 手札+手元が相手より多い(4>3)と破棄される")

    // Lv1 では同数でも手札耐性なし
    me.cores = 1
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", opp, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(s.players.p1.hand.length === 1, "041-e3: Lv1では同数でも手札耐性なし")
}

console.log("=== 4. BS49-044 e1/e2: アタック時バウンス後コア+1(F49-17)＆全甲竜で効果ライフ保護 ===")
{
    const s = game("044-e1-ok")
    const me = putSpirit(s, "p1", C044, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [VANILLA]
    s.players.p1.tegamoto = [VANILLA] // 合計2
    s.players.p2.hand = [VANILLA] // バウンス後 2 になり 2<=2 で成立
    s.players.p2.tegamoto = []
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "044-e1: 相手スピリットを手札に戻した")
    assert(me.cores === 2, "044-e1: バウンス後に手札+手元が相手以下(2<=2)なのでコア+1")
}
{
    const s = game("044-e1-ng")
    const me = putSpirit(s, "p1", C044, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA] // 合計3
    s.players.p1.tegamoto = []
    s.players.p2.hand = [VANILLA] // バウンス後 2 なので 3 > 2 で不成立
    s.players.p2.tegamoto = []
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(me.cores === 1, "044-e1: 手札+手元が相手より多い(3>2)のでコア増加なし")
}
{
    const s = game("044-e2")
    s.turnPlayer = "p2"
    s.phase = "attack"
    putSpirit(s, "p1", C044, 3) // Lv2 甲竜
    putNexus(s, "p1", CRV8, 0) // ネクサスがあってもスピリット/アルティメットはすべて甲竜
    const opp = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p1.life === 5, "044-e2: 全スピリット/アルティメットが甲竜(ネクサス有)なら相手効果でライフ減らない")

    // 甲竜以外のスピリットがいると減る
    putSpirit(s, "p1", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p1.life === 4, "044-e2: 甲竜以外がいると相手効果でライフが減る")
}

console.log("=== 5. BS49-047 e1/e2/e3: トラッシュ甲竜バースト耐性・バースト2択召喚・手札+手元比較耐性 ===")
{
    const s = game("047-e1")
    placeBurst(s, "p1", C047)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [C044] // 甲竜スピリットあり
    resolveAction(s, "p2", opp, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s.players.p1.burstSet, "047-e1: トラッシュに甲竜スピリットがあればセット中のバーストは破棄されない")

    s.players.p1.trashCards = [] // 甲竜なし
    resolveAction(s, "p2", opp, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(!s.players.p1.burstSet, "047-e1: トラッシュに甲竜スピリットがなければ破棄される")
}
{
    // 047-e2: バースト2択（モード0: 3体手札戻し / モード1: 1体デッキ下戻し）＋召喚
    const s1 = game("047-e2-m0", true)
    placeBurst(s1, "p1", C047)
    const opp1 = putSpirit(s1, "p2", VANILLA, 1)
    putSpirit(s1, "p2", VANILLA, 1)
    putSpirit(s1, "p2", VANILLA, 1)
    resolveAction(s1, "p2", opp1, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s1.pendingChoice?.kind === "option", "047-e2: バースト発動確認が出る")
    handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! }) // 発動
    assert(s1.pendingChoice?.kind === "option" && (s1.pendingChoice.options?.length ?? 0) >= 2, "047-e2: 2択の選択が出る")
    handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! }) // 3体手札戻し
    for (let i = 0; i < 10 && s1.pendingChoice; i++) {
        const pc = s1.pendingChoice
        if (pc.kind === "target") handleAction(s1, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else if (pc.kind === "option") handleAction(s1, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else handleAction(s1, pc.pid, { type: "resolveChoice" })
    }
    assert(s1.players.p2.field.spirits.length === 0, "047-e2(m0): 相手3体を手札に戻した")
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === C047), "047-e2(m0): 自身を無償召喚した")

    const s2 = game("047-e2-m1", true)
    placeBurst(s2, "p1", C047)
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    const deckBefore = s2.players.p2.deck.length
    resolveAction(s2, "p2", opp2, { type: "lifeCrush", count: 1, dest: "reserve" })
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! }) // 発動
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! }) // 1体デッキ下戻し
    for (let i = 0; i < 10 && s2.pendingChoice; i++) {
        const pc = s2.pendingChoice
        if (pc.kind === "target") handleAction(s2, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else if (pc.kind === "option") handleAction(s2, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else handleAction(s2, pc.pid, { type: "resolveChoice" })
    }
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.deck.length === deckBefore + 1, "047-e2(m1): 相手1体をデッキ下へ戻した")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === C047), "047-e2(m1): 自身を無償召喚した")
}
{
    // 047-e3: Lv2-3 で手札+手元≦相手なら相手効果を受けない
    const s = game("047-e3")
    const me = putSpirit(s, "p1", C047, 2) // Lv2
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [VANILLA]
    s.players.p1.tegamoto = [VANILLA] // 2
    s.players.p2.hand = [VANILLA, VANILLA] // 2
    s.players.p2.tegamoto = []
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "047-e3: 同数(2<=2)なら相手効果で破壊されない")

    s.players.p1.hand.push(VANILLA) // 3 > 2
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "047-e3: 多い(3>2)と破壊される")
}

console.log("=== 6. BS49-052 e1/e2/e3: 残存・ライフ上限1・白アルティメットLv3化(pierce Q7819) ===")
{
    const s = game("052-all")
    const me = putSpirit(s, "p1", C052, 2) // Lv2
    const opp = putSpirit(s, "p2", VANILLA, 1)
    const wUlt = putUltimate(s, "p2", WHITE_ULT, 5) // 素Lv5
    const gUlt = putUltimate(s, "p2", GREEN_ULT, 5) // 緑なので対象外

    // メインステップでは Lv5 のまま
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(currentLevel(wUlt).level === 5, "052-e3: メインステップではLv5のまま")

    // アタックステップで白アルティメットは Lv3 扱い、緑は Lv5 のまま
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(currentLevel(wUlt).level === 3, "052-e3: アタックステップで白アルティメットがLv3になる")
    assert(currentLevel(gUlt).level === 5, "052-e3: 緑アルティメットは対象外でLv5のまま")

    // 完全耐性（immune: spirit）を付けても pierce が貫通して Lv3 のまま（Q7819）
    recordTimed(s, { content: [{ type: "immune", against: ["spirit"] }], target: { kind: "instance", instanceId: wUlt.instanceId }, until: "turn", ownerPid: "p2" })
    refreshLevelAsOverrides(s)
    assert(currentLevel(wUlt).level === 3, "052-e3 Q7819: 【重装甲】/【超装甲】以外の耐性では防げずLv3になる")

    // 黄の【超装甲】を付けると防がれて Lv5 に戻る
    recordTimed(s, { content: [{ type: "keyword", keyword: "superArmor", colors: ["yellow"] }], target: { kind: "instance", instanceId: wUlt.instanceId }, until: "turn", ownerPid: "p2" })
    refreshLevelAsOverrides(s)
    assert(currentLevel(wUlt).level === 5, "052-e3: 黄の【超装甲】では防がれてLv5に戻る")

    // Lv1では働かない
    s.timedEffects = []
    me.cores = 1
    refreshLevelAsOverrides(s)
    assert(currentLevel(wUlt).level === 5, "052-e3: Lv1では働かない")

    // 052-e1 残存と 052-e2 効果回復も発火確認
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId) && me.isRested, "052-e1: 疲労状態で残る")
    opp.attackedThisTurn = true
    opp.isRested = true
    refreshSpirit(s, "p2", opp, "spirit")
    assert(s.timedEffects.length >= 2, "052-e2: アタック済み効果回復でライフ上限1が発火")
}

console.log("=== 7. BS49-062 e1/e2/e3: 残存・ライフ上限1・本来のコスト7以下(F49-14 Q7825/Q7826) ===")
{
    const s = game("062-all")
    const me = putSpirit(s, "p1", C062, 2) // Lv2
    // 本来のコスト4のスピリット + コスト4のブレイヴ合体（実効コスト8だが本来のコスト4<=7）
    const c4 = putSpirit(s, "p2", COST4_SP, 1)
    const brv = createInstance(COST4_BRV, s.turn, 0)
    s.players.p2.field.combinedBraves.push(brv)
    c4.braveRefs = [{ slot: "single", instanceId: brv.instanceId }]
    refreshLevelAsOverrides(s)

    resolveAction(s, "p2", c4, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p1.life === 5, "062-e3 Q7825: 本来のコスト4+ブレイヴ4の合体スピリット効果ではライフが減らない")

    // 本来のコスト8のスピリット効果では減る
    const c8 = putSpirit(s, "p2", COST8_SP, 1)
    resolveAction(s, "p2", c8, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p1.life === 4, "062-e3: 本来のコスト8のスピリット効果ではライフが減る")

    // マジック効果では減る（Q7826）
    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "magic")
    assert(s.players.p1.life === 3, "062-e3 Q7826: マジック効果ではライフが減る")

    // Lv1では本来のコスト4でも減る
    me.cores = 1
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", c4, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p1.life === 2, "062-e3: Lv1では減る")

    // 062-e1 残存・062-e2 効果回復も発火確認
    resolveAction(s, "p2", c8, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId) && me.isRested, "062-e1: 疲労状態で残る")
    s.phase = "attack"
    c8.attackedThisTurn = true
    c8.isRested = true
    refreshSpirit(s, "p2", c8, "spirit")
    assert(s.timedEffects.length >= 2, "062-e2: アタック済み効果回復でライフ上限1が発火")
}

console.log("=== 8. BS49-075 e1/e2: 相手手元ありで耐性(F49-17)・効果回復で手元破棄＆ライフ+1 ===")
{
    const s = game("075-all")
    const me = putUltimate(s, "p1", C075, 2) // Lv4
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p2.tegamoto = [VANILLA]

    // 相手の手元にカードがある間は相手の効果を受けない
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { kinds: ["spirit", "ultimate"] } })
    assert(s.players.p1.field.ultimates.some((x) => x.instanceId === me.instanceId), "075-e1: 相手手元1枚以上なら耐性あり")

    // 075-e2: 相手アタックステップに相手効果回復 → 相手手元1枚破棄＆ライフ+1
    s.turnPlayer = "p2"
    s.phase = "attack"
    opp.isRested = true
    refreshSpirit(s, "p2", opp, "spirit")
    assert(s.players.p2.tegamoto.length === 0, "075-e2: 相手の手元1枚を破棄した")
    assert(s.players.p1.life === 6, "075-e2: ボイドからコア1個を自分のライフに置いた")

    // 手元0枚になったので 075-e1 耐性が外れて破壊される
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { kinds: ["spirit", "ultimate"] } })
    assert(!s.players.p1.field.ultimates.some((x) => x.instanceId === me.instanceId), "075-e1: 相手手元0枚では耐性が外れて破壊される")
}

console.log("=== 9. BS49-RV008 e1/e2: 楽族手元置き1ドロー(任意断りあり)・効果回復貫通破壊(複数同時/Q22995) ===")
{
    // RV008-e1: 実行する場面
    const s1 = game("rv8-e1-yes")
    putNexus(s1, "p1", CRV8, 0)
    s1.players.p1.hand = [C052] // 楽族
    s1.players.p1.tegamoto = []
    s1.turnPlayer = "p1"
    s1.phase = "start"
    fireStepTriggers(s1, "start")
    assert(s1.players.p1.tegamoto.includes(C052) && s1.players.p1.hand.length === 1, "RV008-e1: 楽族を手元に置いて1ドロー")

    // RV008-e1: 任意を断る場面（interactive）
    const s2 = game("rv8-e1-no", true)
    putNexus(s2, "p1", CRV8, 0)
    s2.players.p1.hand = [C052]
    s2.players.p1.tegamoto = []
    s2.turnPlayer = "p1"
    s2.phase = "start"
    fireStepTriggers(s2, "start")
    assert(s2.pendingChoice?.kind === "option", "RV008-e1: 任意確認が出る")
    handleAction(s2, "p1", { type: "resolveChoice" }) // 断る
    assert(s2.players.p1.tegamoto.length === 0 && s2.players.p1.hand.length === 1 && s2.players.p1.hand[0] === C052, "RV008-e1: 断れば手元に置かずドローもしない")
}
{
    // RV008-e2: Lv2相手ターンに効果回復した赤/紫/白を貫通破壊（同時2体・破壊耐性貫通・残存は残る・黄重装甲/青単色は破壊されない）
    const s = game("rv8-e2")
    putNexus(s, "p1", CRV8, 2) // Lv2
    s.turnPlayer = "p2"
    s.phase = "main"
    const red1 = putSpirit(s, "p2", VANILLA, 1) // 赤
    const purpImmune = putSpirit(s, "p2", C017, 3) // 紫・Lv2で破壊されない（pierce で貫通破壊 Q22995）
    const whiteRemain = putSpirit(s, "p2", C041, 1) // 白・破壊された後フィールドに残る（Q22995）
    const redSuperArmor = putSpirit(s, "p2", VANILLA, 1) // 赤・黄の【超装甲】あり（防ぐ）
    recordTimed(s, { content: [{ type: "keyword", keyword: "superArmor", colors: ["yellow"] }], target: { kind: "instance", instanceId: redSuperArmor.instanceId }, until: "turn", ownerPid: "p2" })
    const blueSp = putSpirit(s, "p2", C062, 1) // 青（色対象外）
    for (const sp of [red1, purpImmune, whiteRemain, redSuperArmor, blueSp]) sp.isRested = true

    // リフレッシュステップ由来（sourceType: undefined）では破壊されない
    refreshSpirit(s, "p2", red1, undefined)
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === red1.instanceId), "RV008-e2: リフレッシュステップの回復では破壊されない")
    red1.isRested = true

    // 1回の効果（all: true）で全5体を同時回復 → 赤1と紫破壊耐性持ちは破壊、白残存は疲労で残る、黄超装甲と青はそのまま回復
    resolveAction(s, "p2", null, { type: "refresh", all: true }, undefined, ["red"], "magic")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === red1.instanceId), "RV008-e2: 効果回復した赤スピリットを破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === purpImmune.instanceId), "RV008-e2 Q22995: 破壊耐性持ち紫スピリットもpierceで貫通破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === whiteRemain.instanceId) && whiteRemain.isRested, "RV008-e2 Q22995: 残存効果持ちは破壊後に疲労状態で残る")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === redSuperArmor.instanceId) && !redSuperArmor.isRested, "RV008-e2: 黄の【超装甲】持ちは破壊されない")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === blueSp.instanceId) && !blueSp.isRested, "RV008-e2: 青単色は対象外で破壊されない")
}

console.log("=== 手元の枚数は裏向きのカードも数える（Q650） ===")
{
    const s = createGame("2142-face-down", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    const p = s.players.p1
    p.hand = [VANILLA]
    p.tegamoto = [VANILLA]
    p.tegamotoFaceDown = [VANILLA, VANILLA]
    assert(handPlusTegamotoSizeOf(p) === 4 && tegamotoSizeOf(p) === 3, "手札1＋表向き1＋裏向き2＝4、手元は3")
}

console.log("すべてのチェックに合格しました 🎉（part2142）")
