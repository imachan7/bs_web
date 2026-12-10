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
//  - 自動選択の分岐でソウルコアの確認が出たとき、再開アクションにここまでの内訳（spreadPicked）が残る
import { act, assert, createGame, createInstance, enableSoulCore, getCard, resolveAction, runTurnStart, viewFor } from "./helpers"
import type { GameState } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { coreZoneChoiceId } from "../../shared/rules"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { spreadRowLabels } from "../../public/src/ui/coreSpreadDock"
import { setCardDb } from "../../public/src/renderer"
import { loadAllCards } from "../../data/loadCards"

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

console.log("=== 自動選択でソウルコアの確認が出たとき、再開アクションにここまでの内訳が残る（#928 レビュー指摘） ===")
{
    // 場面：リザーブから1個取った後、候補がソウルコアの載ったスピリット1体だけになり自動選択へ。
    // 自動選択の分岐でソウルコアの確認が出る。再開アクションには先に取ったリザーブ×1が残っていなければならない。
    // この形では答えた後は自動で取り切るため選択待ちは出ない（候補が増えることはない）ので、
    // 確認の待ちに載っている再開アクション自体を直接見る。
    const s = setup("spread-progress-soul-resume")
    enableSoulCore(s)
    const spirit = s.players.p2.field.spirits[0]!
    spirit.cores = 3
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: spirit.instanceId })
    s.players.p2.reserve = 1
    s.players.p2.trashCores = 0
    const spiritId = spirit.instanceId
    const action: EffectAction = { type: "removeCores", side: "opponent", from: ["field", "reserve"], to: "trash", target: "spread", count: 3 }
    resolveAction(s, "p1", createInstance(AURA, s.turn, 1), action)
    const reserveId = coreZoneChoiceId("reserve", "p2")
    assert(s.pendingChoice?.coreSpread?.total === 3 && s.pendingChoice?.coreSpread?.remaining === 3, "total=3・remaining=3")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: reserveId }) === null, "1個目はリザーブから取る")
    assert(s.players.p2.reserve === 0, "リザーブは1→0")
    // 候補がスピリット1つだけになり自動選択へ。ソウルコアの確認が出る
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option" && (pc.prompt ?? "").includes("[ソウルコア]"), "ソウルコアの確認が出る")
    const resumeAction = pc?.action as Extract<EffectAction, { type: "removeCores" }>
    assert(resumeAction.spreadPicked?.[reserveId] === 1, "再開アクションに先に取ったリザーブ×1が残る")
    assert(resumeAction.spreadPicked?.[spiritId] === undefined, "まだスピリットからは取っていない")
    assert(act(s, "p2", { type: "resolveChoice", option: "[ソウルコア]は残す" }) === null, "ソウルコアは残すと答える")
    assert(s.pendingChoice === null, "残りは自動でスピリットから取れて終わる")
    assert(s.players.p2.field.spirits[0]!.cores === 2, "スピリットは4→2（ソウルコアを除く通常コア2個）")
    assert(s.players.p2.reserve === 0 && s.players.p2.trashCores === 3, "リザーブ0・トラッシュ3")
}

console.log("=== 同名の取り元には場の並び位置が付く（#928 レビュー） ===")
{
    // spreadRowLabels は renderer の master（カード名）を使うので、smoke でもカード DB を入れる（part122 と同じ）
    setCardDb(loadAllCards())
    const s = setup("spread-progress-dup-names")
    // p2 の場：オードラン2体＋マッドーロ1体（レビューと同じ並び）。p1 の場にもオードラン2体（相手の場の表記確認用）
    const ODRAN = "SD06-001" // オードラン
    const MADURO = "BS17-010" // マッドーロ
    assert(getCard(ODRAN).name === "オードラン" && getCard(MADURO).name === "マッドーロ", "同名確認用のカード名")
    s.players.p2.field.spirits = []
    s.players.p2.field.spirits.push(createInstance(ODRAN, s.turn, 2), createInstance(ODRAN, s.turn, 2), createInstance(MADURO, s.turn, 2))
    s.players.p1.field.spirits = []
    s.players.p1.field.spirits.push(createInstance(ODRAN, s.turn, 2), createInstance(ODRAN, s.turn, 2))
    resolveAction(s, "p1", createInstance(BLOODY_RAIN, s.turn, 1), bloodyRain)
    const pc = s.pendingChoice
    assert(pc !== null && pc.pid === "p2", "選ぶのは p2")
    const labels = spreadRowLabels(viewFor(s, "p2"), pc?.candidates ?? [])
    const [od1, od2, md] = s.players.p2.field.spirits.map((sp) => labels.get(sp.instanceId))
    assert(od1 === "オードラン（左から1体目）", `同名1体目は位置付き：${od1}`)
    assert(od2 === "オードラン（左から2体目）", `同名2体目は位置付き：${od2}`)
    assert(md === "マッドーロ", `単独の名前には位置が付かない：${md}`)
    // 相手の場の同名は「相手の」付き
    const oppLabels = spreadRowLabels(viewFor(s, "p2"), s.players.p1.field.spirits.map((sp) => sp.instanceId))
    const [ood1, ood2] = s.players.p1.field.spirits.map((sp) => oppLabels.get(sp.instanceId))
    assert(ood1 === "相手のオードラン（左から1体目）", `相手の同名1体目：${ood1}`)
    assert(ood2 === "相手のオードラン（左から2体目）", `相手の同名2体目：${ood2}`)
}

console.log("すべてのチェックに合格しました 🎉（part1307）")
