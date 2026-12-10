// smoke パート1307（#927：removeCores の target:"spread" 選択に進捗（coreSpread）を載せる）
//
// PendingChoice.coreSpread は表示専用のメタデータ：全体の個数・残り・取り元ごとに取った数。
// クライアントの内訳ドック（public/src/ui/coreSpreadDock.ts）がこれを見て描く。
// 検証すること：
//  - 合計2個以上の spread 選択でのみ coreSpread が付き、total／remaining／to が正しい
//  - 1個取るごとに picked が取り元ごとに積み上がり、remaining が減る
//  - 合計1個だけの spread 選択には付かない（従来どおり盤面クリックで即決）
//  - count:"all" では total／remaining が null（上限なし）
//  - 選ぶ本人には届き、相手視点ではマスクされる（maskPendingChoiceForOpponent）
import { act, assert, createGame, createInstance, getCard, resolveAction, runTurnStart, viewFor } from "./helpers"
import type { GameState } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { coreZoneChoiceId } from "../../shared/rules"

const BLOODY_RAIN = "BS02-094" // ブラッディレイン（相手はその中から2個をボイドに置く。part211 と同じ場面）
const VANILLA = "BS01-002" // ロクケラトプス（バニラ）
const AURA = "BS01-124" // イビルオーラ（直接アクションの発生源に使うだけ）

console.log("=== カードデータの機械確認（cardIdのズレ検出） ===")
{
    assert(getCard(BLOODY_RAIN).name === "ブラッディレイン", "BS02-094 はブラッディレイン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effects.length === 0, "BS01-002 はロクケラトプス（バニラ）")
    assert(getCard(AURA).name === "イビルオーラ", "BS01-124 はイビルオーラ")
}

function setup(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    runTurnStart(s)
    s.interactiveTargets = true
    s.players.p2.field.spirits = []
    s.players.p2.field.nexuses = []
    s.players.p2.field.spirits.push(createInstance(VANILLA, s.turn, 4))
    s.players.p2.reserve = 5
    s.players.p2.trashCores = 3
    return s
}

const bloodyRain = (getCard(BLOODY_RAIN).effects.find((e) => e.id === "BS02-094-e1") as { action: EffectAction }).action

console.log("=== 最初の選択に coreSpread が付く（全体2・残り2・内訳なし） ===")
{
    const s = setup("spread-progress-first")
    resolveAction(s, "p1", createInstance(BLOODY_RAIN, s.turn, 1), bloodyRain)
    const pc = s.pendingChoice
    assert(pc !== null && pc.pid === "p2", "選ぶのはコアを失う側（p2）")
    const cs = pc?.coreSpread
    assert(cs !== undefined, "合計2個の spread 選択には coreSpread が付く")
    assert(cs?.total === 2 && cs?.remaining === 2, "total=2・remaining=2")
    assert(cs?.to === "void", "行き先はボイド")
    assert(cs?.picked.length === 0, "まだ何も取っていないので内訳は空")
    assert((pc?.prompt ?? "").includes("（あと2個）"), "プロンプトの文面は従来どおり")
}

console.log("=== 取るごとに picked が積み上がり、remaining が減る ===")
{
    const s = setup("spread-progress-picks")
    resolveAction(s, "p1", createInstance(BLOODY_RAIN, s.turn, 1), bloodyRain)
    const spiritId = s.players.p2.field.spirits[0]!.instanceId
    assert(act(s, "p2", { type: "resolveChoice", instanceId: spiritId }) === null, "1個目はスピリットから取る")
    const cs = s.pendingChoice?.coreSpread
    assert(cs?.remaining === 1, "残りは1個")
    assert(cs?.picked.length === 1 && cs?.picked[0]?.id === spiritId && cs?.picked[0]?.count === 1, "内訳にスピリット×1が入る")
    assert(act(s, "p2", { type: "resolveChoice", instanceId: coreZoneChoiceId("reserve", "p2") }) === null, "2個目はリザーブから取る")
    assert(s.pendingChoice === null, "2個で止まる")
    assert(s.players.p2.reserve === 4, "リザーブは5→4")
}

console.log("=== 同じ取り元を続けて取ると count が増える（直接アクション・合計3） ===")
{
    const s = setup("spread-progress-same-source")
    const action: EffectAction = { type: "removeCores", side: "opponent", from: ["field", "reserve", "trash"], to: "void", target: "spread", count: 3 }
    resolveAction(s, "p1", createInstance(AURA, s.turn, 1), action)
    const reserveId = coreZoneChoiceId("reserve", "p2")
    assert(s.pendingChoice?.coreSpread?.total === 3 && s.pendingChoice?.coreSpread?.remaining === 3, "total=3・remaining=3")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: reserveId }) === null, "1個目はリザーブ")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: reserveId }) === null, "2個目もリザーブ")
    const cs = s.pendingChoice?.coreSpread
    assert(cs?.remaining === 1 && cs?.picked.length === 1 && cs?.picked[0]?.id === reserveId && cs?.picked[0]?.count === 2, "内訳はリザーブ×2にまとまる")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: coreZoneChoiceId("trash", "p2") }) === null, "3個目はトラッシュ")
    assert(s.pendingChoice === null, "3個で止まる")
    assert(s.players.p2.reserve === 3 && s.players.p2.trashCores === 2, "リザーブ5→3・トラッシュ3→2")
}

console.log("=== 合計1個だけの spread には coreSpread が付かない ===")
{
    const s = setup("spread-progress-single")
    const action: EffectAction = { type: "removeCores", side: "opponent", from: ["field", "reserve", "trash"], to: "void", target: "spread", count: 1 }
    resolveAction(s, "p1", createInstance(AURA, s.turn, 1), action)
    assert(s.pendingChoice !== null, "候補が複数あるので選択待ちにはなる")
    assert(s.pendingChoice?.coreSpread === undefined, "合計1個では coreSpread は付かない（従来どおり即決）")
}

console.log("=== count:\"all\" では total／remaining が null ===")
{
    const s = setup("spread-progress-all")
    const action: EffectAction = { type: "removeCores", side: "opponent", from: ["field", "reserve", "trash"], to: "void", target: "spread", count: "all" }
    resolveAction(s, "p1", createInstance(AURA, s.turn, 1), action)
    const cs = s.pendingChoice?.coreSpread
    assert(cs !== undefined && cs?.total === null && cs?.remaining === null, "上限なしは null で表す")
    // 候補が尽きるまで先頭を選び続けて終わること
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const first = s.pendingChoice.candidates[0]
        assert(first !== undefined, "候補がある")
        assert(act(s, "p1", { type: "resolveChoice", instanceId: first! }) === null, "選び続けられる")
    }
    assert(s.pendingChoice === null, "候補が尽きたら終わる")
}

console.log("=== 相手視点では coreSpread がマスクされる ===")
{
    const s = setup("spread-progress-mask")
    resolveAction(s, "p1", createInstance(BLOODY_RAIN, s.turn, 1), bloodyRain)
    assert(viewFor(s, "p2").pendingChoice?.coreSpread !== undefined, "選ぶ本人（p2）には進捗が届く")
    assert(viewFor(s, "p1").pendingChoice?.coreSpread === undefined, "相手（p1）には進捗が届かない")
}

console.log("すべてのチェックに合格しました 🎉（part1307）")
